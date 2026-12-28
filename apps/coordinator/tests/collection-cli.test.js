import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { webcrypto } from "node:crypto";

import { runCollectionCli } from "../src/collection-cli.js";
import { createKeyFingerprint, digestScope } from "@recallmesh/partner-evidence";

const partners = ["manufacturer", "distributor", "retailer"];
const roles = { manufacturer: "Manufacturer", distributor: "Distributor", retailer: "Retailer" };

function scope(partnerId) {
  return {
    schemaVersion: "recallmesh.scope.v1",
    partnerId,
    operation: "get",
    recordIds: [`${partnerId}-record-1`],
    maxRecords: 1,
  };
}

function record(partnerId, evidenceId) {
  return {
    contractVersion: "1.0",
    evidenceId,
    organization: `${roles[partnerId]} Example`,
    organizationRole: roles[partnerId],
    recordType: "public_recall_notice",
    provenance: partnerId === "manufacturer" ? "PUBLIC_PRIMARY_SOURCE" : "SYNTHETIC_DEMO_DATA",
    synthetic: partnerId !== "manufacturer",
    identifiers: { productFamily: "Widget", itemNumbers: [], lotIdentifiers: [], shipmentReferences: [] },
    relationships: [],
    quantities: [],
    limitations: [],
    originalRecord: { recordId: evidenceId },
  };
}

async function createInput(responseOverrides = {}, contextOverrides = {}) {
  const partnerRegistry = {};
  const verificationInputs = {};
  const responses = {};
  for (const partnerId of partners) {
    const pair = await webcrypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
    const publicKey = await webcrypto.subtle.exportKey("jwk", pair.publicKey);
    const issuer = `https://${partnerId}.example.test`;
    const trustedKey = {
      issuer,
      partnerId,
      kid: `${partnerId}-test-key`,
      jwk: { kty: publicKey.kty, crv: publicKey.crv, x: publicKey.x },
      fingerprint: "",
      revoked: false,
    };
    trustedKey.fingerprint = await createKeyFingerprint(trustedKey, webcrypto);
    const currentTime = Math.floor(Date.now() / 1000);
    const input = {
      partnerId,
      incidentId: "INC-CLI-1",
      purpose: "recall-evidence-review",
      audience: "urn:recallmesh:coordinator:local:cli-test",
      scope: scope(partnerId),
      requestNonce: `request-${partnerId}-1`,
      confirmationJkt: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      authorizationId: `authorization-${partnerId}-1`,
      endpoint: "collection",
      nowSeconds: currentTime,
      ...contextOverrides[partnerId],
    };
    const claims = {
      iss: issuer,
      aud: input.audience,
      partner_id: partnerId,
      incident_id: input.incidentId,
      purpose: input.purpose,
      scope_digest: await digestScope(input.scope, webcrypto),
      request_nonce: input.requestNonce,
      jti: `grant-${partnerId}-1`,
      iat: currentTime,
      nbf: currentTime,
      exp: currentTime + 180,
      cnf: { jkt: input.confirmationJkt },
    };
    const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const signingInput = `${encode({ typ: "recallmesh-grant+jwt", alg: "EdDSA", kid: trustedKey.kid })}.${encode(claims)}`;
    const signature = await webcrypto.subtle.sign(
      { name: "Ed25519" }, pair.privateKey, new TextEncoder().encode(signingInput),
    );
    const grantJws = `${signingInput}.${Buffer.from(signature).toString("base64url")}`;
    partnerRegistry[partnerId] = {
      issuer,
      trustedKey,
      dpopEndpoints: { collection: { method: "POST", url: `${issuer}/api/evidence/collect` } },
    };
    verificationInputs[partnerId] = input;
    responses[partnerId] = {
      status: "received",
      grantJws,
      complete: true,
      records: [record(partnerId, `${partnerId}-record-1`)],
    };
  }
  return { partnerRegistry, verificationInputs, responses: { ...responses, ...responseOverrides } };
}

async function withInputFile(input, run) {
  const directory = await mkdtemp(join(tmpdir(), "recallmesh-cli-test-"));
  const path = join(directory, "input.json");
  try {
    await writeFile(path, typeof input === "string" ? input : JSON.stringify(input), "utf8");
    return await run(path);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function capture() {
  let stdout = "";
  let stderr = "";
  return {
    io: { stdout: { write: (value) => { stdout += value; } }, stderr: { write: (value) => { stderr += value; } } },
    get stdout() { return stdout; },
    get stderr() { return stderr; },
  };
}

test("prints help to stdout without requiring an input file", async () => {
  const output = capture();
  const code = await runCollectionCli(["--help"], output.io);
  assert.equal(code, 0);
  assert.match(output.stdout, /Usage:/);
  assert.equal(output.stderr, "");
});

test("valid complete input emits machine-readable review JSON and exits zero", async () => {
  const input = await createInput();
  await withInputFile(input, async (path) => {
    const output = capture();
    const code = await runCollectionCli([path], output.io);
    assert.equal(code, 0);
    assert.equal(output.stderr, "");
    const result = JSON.parse(output.stdout);
    assert.equal(result.collectionStatus, "complete");
    assert.equal(result.transportIntegrity, "NOT_VERIFIED");
    assert.equal(result.dpopVerification, "NOT_PERFORMED");
    assert.equal(result.decisionReview.decisionStatus, "HUMAN_REVIEW_REQUIRED");
  });
});

test("valid empty response exits zero while preserving the empty outcome", async () => {
  const input = await createInput();
  input.responses.manufacturer.records = [];
  await withInputFile(input, async (path) => {
    const output = capture();
    const code = await runCollectionCli([path], output.io);
    assert.equal(code, 0);
    assert.equal(JSON.parse(output.stdout).partnerOutcomes[0].status, "empty");
  });
});

test("partial and failed collection exit two and retain rejected records and conflicts", async () => {
  const input = await createInput({
    distributor: { status: "failed", errorCode: "PARTNER_FAILED", records: [record("distributor", "D-REJECTED")] },
    retailer: { status: "unavailable" },
  });
  await withInputFile(input, async (path) => {
    const output = capture();
    assert.equal(await runCollectionCli([path], output.io), 2);
    const result = JSON.parse(output.stdout);
    assert.equal(result.partnerOutcomes[1].status, "failed");
    assert.equal(result.partnerOutcomes[2].status, "unavailable");
    assert.equal(result.rejectedEvidence.some((entry) => entry.evidenceId === "D-REJECTED"), true);
  });

  const conflictInput = await createInput();
  conflictInput.responses.retailer.records = [record("retailer", "manufacturer-record-1")];
  await withInputFile(conflictInput, async (path) => {
    const output = capture();
    assert.equal(await runCollectionCli([path], output.io), 2);
    const result = JSON.parse(output.stdout);
    assert.equal(result.conflictGroups.length, 1);
    assert.equal(result.summary.conflictGroups, 1);
  });
});

test("malformed JSON, invalid configuration, and usage errors exit three safely", async () => {
  await withInputFile("{", async (path) => {
    const output = capture();
    assert.equal(await runCollectionCli([path], output.io), 3);
    assert.match(output.stderr, /valid JSON/);
    assert.equal(output.stdout, "");
  });
  const input = await createInput();
  input.partnerRegistry.manufacturer.issuer = "https://forged.example.test";
  await withInputFile(input, async (path) => {
    const output = capture();
    assert.equal(await runCollectionCli([path], output.io), 3);
    assert.match(output.stderr, /Invalid input or trusted partner configuration/);
    assert.doesNotMatch(output.stderr, /AAAAAAAA|PRIVATE|grant-/);
  });
  const output = capture();
  assert.equal(await runCollectionCli([], output.io), 3);
  assert.match(output.stderr, /Usage:/);
});

test("invalid grants are reported by the core as failed collection with exit two", async () => {
  const input = await createInput({
    manufacturer: { status: "received", grantJws: "not-a-valid-grant", complete: true, records: [] },
  });
  await withInputFile(input, async (path) => {
    const output = capture();
    assert.equal(await runCollectionCli([path], output.io), 2);
    assert.equal(JSON.parse(output.stdout).partnerOutcomes[0].status, "failed");
  });
});

test("identical input produces deterministic JSON and the CLI never writes to its input", async () => {
  const input = await createInput();
  await withInputFile(input, async (path) => {
    const before = await readFile(path, "utf8");
    const first = capture();
    const second = capture();
    assert.equal(await runCollectionCli([path], first.io), 0);
    assert.equal(await runCollectionCli([path], second.io), 0);
    assert.equal(first.stdout, second.stdout);
    assert.equal(await readFile(path, "utf8"), before);
  });
});
