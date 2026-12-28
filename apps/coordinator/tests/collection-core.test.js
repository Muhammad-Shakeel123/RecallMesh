import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";

import { processPartnerCollectionResponses } from "../src/collection-core.js";
import { buildPartnerVerificationContext } from "../src/collection-verification-context.js";
import { createKeyFingerprint, digestScope } from "@recallmesh/partner-evidence";

const partnerIds = ["manufacturer", "distributor", "retailer"];
const roleByPartner = {
  manufacturer: "Manufacturer",
  distributor: "Distributor",
  retailer: "Retailer",
};

function scopeFor(partnerId) {
  return {
    schemaVersion: "recallmesh.scope.v1",
    partnerId,
    operation: "get",
    recordIds: [`${partnerId.toUpperCase()}-1`],
    maxRecords: 1,
  };
}

function evidence(partnerId, evidenceId, extra = {}) {
  return {
    contractVersion: "1.0",
    evidenceId,
    organization: `${roleByPartner[partnerId]} Example`,
    organizationRole: roleByPartner[partnerId],
    recordType: "public_recall_notice",
    provenance: partnerId === "manufacturer" ? "PUBLIC_PRIMARY_SOURCE" : "SYNTHETIC_DEMO_DATA",
    synthetic: partnerId !== "manufacturer",
    identifiers: { productFamily: "Widget", itemNumbers: [], lotIdentifiers: ["LOT-1"], shipmentReferences: [] },
    relationships: [],
    quantities: [],
    limitations: [],
    originalRecord: { recordId: evidenceId, untouched: true },
    ...extra,
  };
}

async function setupPartner(partnerId) {
  const pair = await webcrypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const exported = await webcrypto.subtle.exportKey("jwk", pair.publicKey);
  const issuer = `https://${partnerId}.example.test`;
  const trustedKey = {
    issuer,
    partnerId,
    kid: `${partnerId}-test-key-1`,
    jwk: { kty: exported.kty, crv: exported.crv, x: exported.x },
    fingerprint: "",
    revoked: false,
  };
  trustedKey.fingerprint = await createKeyFingerprint(trustedKey, webcrypto);
  const scope = scopeFor(partnerId);
  const nowSeconds = Math.floor(Date.now() / 1000);
  const input = {
    partnerId,
    incidentId: "INC-COLLECTION-1",
    purpose: "recall-evidence-review",
    audience: "urn:recallmesh:coordinator:local:test-session",
    scope,
    requestNonce: `request-${partnerId}-nonce`,
    confirmationJkt: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    authorizationId: `auth-${partnerId}`,
    endpoint: "collection",
    nowSeconds,
  };
  const registry = {
    [partnerId]: {
      issuer,
      trustedKey,
      dpopEndpoints: {
        collection: { method: "POST", url: `${issuer}/api/evidence/collect` },
      },
    },
  };
  const context = buildPartnerVerificationContext(input, registry);
  const claims = {
    iss: issuer,
    aud: input.audience,
    partner_id: partnerId,
    incident_id: input.incidentId,
    purpose: input.purpose,
    scope_digest: await digestScope(scope, webcrypto),
    request_nonce: input.requestNonce,
    jti: `grant-${partnerId}`,
    iat: nowSeconds,
    nbf: nowSeconds,
    exp: nowSeconds + 240,
    cnf: { jkt: input.confirmationJkt },
  };
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const protectedHeader = encode({ typ: "recallmesh-grant+jwt", alg: "EdDSA", kid: trustedKey.kid });
  const payload = encode(claims);
  const signingInput = `${protectedHeader}.${payload}`;
  const signature = await webcrypto.subtle.sign(
    { name: "Ed25519" }, pair.privateKey, new TextEncoder().encode(signingInput),
  );
  const grantJws = `${signingInput}.${Buffer.from(signature).toString("base64url")}`;
  return { context, grantJws };
}

async function allContexts() {
  const result = {};
  for (const partnerId of partnerIds) result[partnerId] = await setupPartner(partnerId);
  return result;
}

test("reports success, empty, failed, and unavailable partners independently", async () => {
  const contexts = await allContexts();
  const result = await processPartnerCollectionResponses({
    verificationContexts: Object.fromEntries(partnerIds.map((id) => [id, contexts[id].context])),
    responses: {
      manufacturer: { status: "received", grantJws: contexts.manufacturer.grantJws, complete: true, records: [evidence("manufacturer", "M-1")] },
      distributor: { status: "received", grantJws: contexts.distributor.grantJws, complete: true, records: [] },
      retailer: { status: "unavailable" },
    },
  });

  assert.deepEqual(result.partnerOutcomes.map((item) => [item.partnerId, item.status]), [
    ["manufacturer", "success"], ["distributor", "empty"], ["retailer", "unavailable"],
  ]);
  assert.equal(result.collectionStatus, "partial");
  assert.equal(result.summary.emptyPartners, 1);
  assert.equal(result.summary.unavailablePartners, 1);
  assert.equal(result.transportIntegrity, "NOT_VERIFIED");
  assert.equal(result.dpopVerification, "NOT_PERFORMED");
});

test("distinguishes empty from missing or incomplete records and rejects invalid grants", async () => {
  const contexts = await allContexts();
  const result = await processPartnerCollectionResponses({
    verificationContexts: Object.fromEntries(partnerIds.map((id) => [id, contexts[id].context])),
    responses: {
      manufacturer: { status: "received", grantJws: contexts.manufacturer.grantJws, complete: true, records: [] },
      distributor: { status: "received", grantJws: contexts.distributor.grantJws, complete: true },
      retailer: { status: "received", grantJws: "broken.jwt.token", complete: true, records: [] },
    },
  });

  assert.deepEqual(result.partnerOutcomes.map((item) => item.status), ["empty", "incomplete", "failed"]);
});

test("validates envelope roles against trusted source and preserves rejected records", async () => {
  const contexts = await allContexts();
  const badRole = evidence("manufacturer", "M-BAD", { organizationRole: "Retailer" });
  const invalid = { evidenceId: null, organizationRole: "Manufacturer", provenance: "UNKNOWN" };
  const result = await processPartnerCollectionResponses({
    verificationContexts: Object.fromEntries(partnerIds.map((id) => [id, contexts[id].context])),
    responses: {
      manufacturer: { status: "received", grantJws: contexts.manufacturer.grantJws, complete: true, records: [badRole, invalid] },
      distributor: { status: "unavailable" },
      retailer: { status: "unavailable" },
    },
  });

  assert.equal(result.partnerOutcomes[0].status, "incomplete");
  assert.equal(result.eligibleEvidence.length, 0);
  assert.equal(result.rejectedEvidence.length, 2);
  assert.equal(result.rejectedEvidence[0].partnerId, "manufacturer");
  assert.equal(result.rejectedEvidence.find((item) => item.record === invalid).evidenceId, null);
});

test("excludes all conflict members before reconciliation and Decision Engine review", async () => {
  const contexts = await allContexts();
  const manufacturerRecord = evidence("manufacturer", "COLLIDE-1");
  const conflictingManufacturer = evidence("manufacturer", "COLLIDE-1", {
    originalRecord: { recordId: "COLLIDE-1", changed: true },
  });
  const retailerRecord = evidence("retailer", "COLLIDE-1");
  const distributorRecord = evidence("distributor", "D-1");
  const before = structuredClone([manufacturerRecord, conflictingManufacturer, retailerRecord, distributorRecord]);
  const result = await processPartnerCollectionResponses({
    verificationContexts: Object.fromEntries(partnerIds.map((id) => [id, contexts[id].context])),
    responses: {
      manufacturer: { status: "received", grantJws: contexts.manufacturer.grantJws, complete: true, records: [manufacturerRecord, conflictingManufacturer] },
      distributor: { status: "received", grantJws: contexts.distributor.grantJws, complete: true, records: [distributorRecord] },
      retailer: { status: "received", grantJws: contexts.retailer.grantJws, complete: true, records: [retailerRecord] },
    },
  });

  assert.equal(result.conflictGroups.length, 1);
  assert.equal(result.conflictGroups[0].kind, "CROSS_PARTNER_ID_COLLISION");
  assert.deepEqual(result.eligibleEvidence.map((entry) => entry.evidenceId), ["D-1"]);
  assert.equal(result.decisionReview.evidenceCount, 1);
  assert.equal(result.decisionReview.decisionStatus, "HUMAN_REVIEW_REQUIRED");
  assert.equal(result.incidentReport.decisionStatus, "HUMAN_REVIEW_REQUIRED");
  assert.deepEqual([manufacturerRecord, conflictingManufacturer, retailerRecord, distributorRecord], before);
});

test("does not reconcile a valid record whose ID conflicts with a rejected source record", async () => {
  const contexts = await allContexts();
  const validRecord = evidence("manufacturer", "MIXED-CONFLICT");
  const invalidRecord = { evidenceId: "MIXED-CONFLICT", organizationRole: "Manufacturer" };
  const result = await processPartnerCollectionResponses({
    verificationContexts: Object.fromEntries(partnerIds.map((id) => [id, contexts[id].context])),
    responses: {
      manufacturer: { status: "received", grantJws: contexts.manufacturer.grantJws, complete: true, records: [validRecord, invalidRecord] },
      distributor: { status: "unavailable" },
      retailer: { status: "unavailable" },
    },
  });

  assert.equal(result.conflictGroups.length, 1);
  assert.equal(result.conflictGroups[0].kind, "SAME_PARTNER_CONFLICT");
  assert.equal(result.eligibleEvidence.length, 0);
});

test("preserves source provenance and emits deterministic partner summary order", async () => {
  const contexts = await allContexts();
  const publicRecord = evidence("manufacturer", "M-PUBLIC");
  const syntheticRecord = evidence("retailer", "R-SYNTH");
  const result = await processPartnerCollectionResponses({
    verificationContexts: Object.fromEntries(partnerIds.map((id) => [id, contexts[id].context])),
    responses: {
      retailer: { status: "received", grantJws: contexts.retailer.grantJws, complete: true, records: [syntheticRecord] },
      manufacturer: { status: "received", grantJws: contexts.manufacturer.grantJws, complete: true, records: [publicRecord] },
      distributor: { status: "failed", errorCode: "PARTNER_REJECTED", records: [evidence("distributor", "D-FAILED")] },
    },
  });

  assert.deepEqual(result.partnerOutcomes.map((item) => item.partnerId), partnerIds);
  assert.equal(result.eligibleEvidence[0], publicRecord);
  assert.equal(result.eligibleEvidence[0].provenance, "PUBLIC_PRIMARY_SOURCE");
  assert.equal(result.eligibleEvidence[1], syntheticRecord);
  assert.equal(result.eligibleEvidence[1].provenance, "SYNTHETIC_DEMO_DATA");
  assert.equal(result.partnerOutcomes[1].status, "failed");
  assert.equal(result.rejectedEvidence.some((item) => item.evidenceId === "D-FAILED"), true);
  assert.equal(result.decisionReview.decisionStatus, "HUMAN_REVIEW_REQUIRED");
});
