import test from "node:test";
import assert from "node:assert/strict";

import { buildPartnerVerificationContext } from "../src/collection-verification-context.js";

const scope = {
  schemaVersion: "recallmesh.scope.v1",
  partnerId: "manufacturer",
  operation: "get",
  recordIds: ["MFG-001"],
  maxRecords: 1,
};

const trustedKey = {
  issuer: "https://manufacturer.example.test",
  partnerId: "manufacturer",
  kid: "mfg-2026-01",
  jwk: { kty: "OKP", crv: "Ed25519", x: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" },
  fingerprint: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  revoked: false,
};

const registry = {
  manufacturer: {
    issuer: trustedKey.issuer,
    trustedKey,
    dpopEndpoints: {
      device_authorization: { method: "POST", url: "https://manufacturer.example.test/api/device" },
      token: { method: "POST", url: "https://manufacturer.example.test/api/token" },
      collection: { method: "POST", url: "https://manufacturer.example.test/api/evidence/collect" },
    },
  },
};

function input(overrides = {}) {
  return {
    partnerId: "manufacturer",
    incidentId: "INC-42",
    purpose: "recall-evidence-review",
    audience: "urn:recallmesh:coordinator:local:session-1",
    scope,
    requestNonce: "request-nonce-001",
    confirmationJkt: "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
    authorizationId: "auth-001",
    endpoint: "collection",
    nowSeconds: 1_800_000_030,
    ...overrides,
  };
}

test("builds grant and DPoP contexts from trusted partner configuration", () => {
  const context = buildPartnerVerificationContext(input(), registry);

  assert.equal(context.partnerId, "manufacturer");
  assert.equal(context.trustedKey, trustedKey);
  assert.deepEqual(context.grantExpected, {
    issuer: trustedKey.issuer,
    audience: "urn:recallmesh:coordinator:local:session-1",
    partnerId: "manufacturer",
    incidentId: "INC-42",
    purpose: "recall-evidence-review",
    scope,
    requestNonce: "request-nonce-001",
    confirmationJkt: "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
    nowSeconds: 1_800_000_030,
  });
  assert.deepEqual(context.dpopExpected, {
    method: "POST",
    url: "https://manufacturer.example.test/api/evidence/collect",
    partnerId: "manufacturer",
    endpoint: "collection",
    authorizationId: "auth-001",
    confirmationJkt: "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
    nowSeconds: 1_800_000_030,
  });
  assert.equal(Object.hasOwn(context.dpopExpected, "nonce"), false);
});

test("prepares endpoint-specific DPoP context without claiming proof verification", () => {
  const context = buildPartnerVerificationContext(input({ endpoint: "token" }), registry);
  assert.equal(context.dpopExpected.endpoint, "token");
  assert.equal(context.dpopExpected.url, registry.manufacturer.dpopEndpoints.token.url);
  assert.equal(context.dpopVerification, "NOT_PERFORMED");
  assert.equal(context.transportIntegrity, "NOT_VERIFIED");
});

test("rejects unknown partners, scope mismatch, and invalid partner registry bindings", () => {
  assert.throws(() => buildPartnerVerificationContext(input({ partnerId: "unknown" }), registry));
  assert.throws(() => buildPartnerVerificationContext(input({
    scope: { ...scope, partnerId: "retailer" },
  }), registry));
  assert.throws(() => buildPartnerVerificationContext(input(), {
    manufacturer: {
      ...registry.manufacturer,
      issuer: "https://other.example.test",
    },
  }));
  assert.throws(() => buildPartnerVerificationContext(input({ endpoint: "other" }), registry));
});

test("rejects non-HTTPS or missing configured endpoints", () => {
  const badScheme = structuredClone(registry);
  badScheme.manufacturer.dpopEndpoints.collection.url = "http://manufacturer.example.test/api/evidence/collect";
  assert.throws(() => buildPartnerVerificationContext(input(), badScheme));

  const missingEndpoint = structuredClone(registry);
  delete missingEndpoint.manufacturer.dpopEndpoints.collection;
  assert.throws(() => buildPartnerVerificationContext(input(), missingEndpoint));
});
