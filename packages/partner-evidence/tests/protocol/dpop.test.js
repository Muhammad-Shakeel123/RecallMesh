import test from "node:test";
import assert from "node:assert/strict";

import {
  crypto,
  dpopHeader,
  dpopPayload,
  encodeBase64Url,
  exportPublicJwk,
  makeKeyPair,
  sha256Base64Url,
  signCompactJws,
} from "./fixtures.js";

function stateProvider(expectedBindings = {}, overrides = {}) {
  const calls = [];
  const consumedNonces = new Set();
  const consumedProofs = new Set();
  const binding = {
    partnerId: "manufacturer",
    endpoint: "collection",
    authorizationId: "auth-001",
    nonce: "server-dpop-nonce-collection-001",
    ...expectedBindings,
  };
  return {
    atomic: true,
    calls,
    async consumeDpopProof(input) {
      calls.push(["proof", input]);
      if (input.partnerId !== binding.partnerId || input.endpoint !== binding.endpoint ||
          input.authorizationId !== binding.authorizationId || input.nonce !== binding.nonce ||
          input.keyThumbprint !== binding.keyThumbprint) return "mismatch";
      const nonceKey = `${input.partnerId}|${input.endpoint}|${input.authorizationId}|${input.keyThumbprint}|${input.nonce}`;
      const proofKey = `${input.partnerId}|${input.endpoint}|${input.authorizationId}|${input.keyThumbprint}|${input.proofJti}`;
      if (consumedNonces.has(nonceKey)) return "nonce_replay";
      if (consumedProofs.has(proofKey)) return "proof_replay";
      consumedNonces.add(nonceKey);
      consumedProofs.add(proofKey);
      return "consumed";
    },
    ...overrides,
  };
}

async function proofFixture({ payload = {}, headerExtra = {}, state, stateBindings = {}, expected = {}, options = {} } = {}) {
  const keys = await makeKeyPair();
  const jwk = await exportPublicJwk(keys);
  const { verifyDpopProof } = await import("../../src/protocol/dpop.js");
  const { createJwkThumbprint } = await import("../../src/protocol/grant.js");
  const jkt = await createJwkThumbprint(jwk, crypto);
  const replayState = state === undefined ? stateProvider({
    partnerId: expected.partnerId ?? "manufacturer",
    endpoint: expected.endpoint ?? "collection",
    authorizationId: expected.authorizationId ?? "auth-001",
    nonce: payload.nonce ?? "server-dpop-nonce-collection-001",
    keyThumbprint: jkt,
    ...stateBindings,
  }) : state;
  const token = await signCompactJws(
    keys,
    { ...dpopHeader, jwk, ...headerExtra },
    dpopPayload(payload),
  );
  const result = await verifyDpopProof(token, {
    method: "POST",
    url: "https://manufacturer.example.test/api/evidence/collect?view=summary#ignored",
    partnerId: "manufacturer",
    endpoint: "collection",
    authorizationId: "auth-001",
    confirmationJkt: jkt,
    nowSeconds: 1_800_000_030,
    ...expected,
  }, replayState, { crypto, ...options });
  return { result, state: replayState, jkt, token, keys, jwk, verifyDpopProof };
}

test("valid DPoP atomically consumes endpoint-bound nonce and proof JTI", async () => {
  const { result, state, jkt } = await proofFixture();
  assert.equal(result.status, "valid");
  assert.deepEqual(state.calls.map(([kind]) => kind), ["proof"]);
  assert.equal(state.calls[0][1].endpoint, "collection");
  assert.equal(state.calls[0][1].authorizationId, "auth-001");
  assert.equal(state.calls[0][1].proofJti.length > 0, true);
  assert.equal(state.calls[0][1].partnerId, "manufacturer");
  assert.equal(state.calls[0][1].nonce, "server-dpop-nonce-collection-001");
  assert.equal(state.calls[0][1].keyThumbprint, jkt);
});

test("requires a fresh endpoint-specific nonce for device, token, and collection phases", async () => {
  for (const endpoint of ["device_authorization", "token", "collection"]) {
    const nonce = `server-dpop-nonce-${endpoint}-001`;
    const { result } = await proofFixture({
      payload: { nonce },
      expected: { endpoint },
      stateBindings: { endpoint, nonce },
    });
    assert.equal(result.status, "valid", endpoint);
  }
});

test("requires an atomic replay provider and both replay checks", async () => {
  for (const state of [null, {}, { atomic: false }, stateProvider({}, { consumeDpopProof: undefined }),
    stateProvider({}, { consumeDpopProof: async () => { throw new Error("state secret"); } })]) {
    const { result } = await proofFixture({ state });
    assert.equal(result.status, "state_unavailable");
  }
});

test("rejects wrong method, URI, key binding, nonce, and endpoint context", async () => {
  const mutations = [
    { payload: { htm: "GET" } },
    { payload: { htu: "https://manufacturer.example.test/api/evidence/other" } },
    { payload: { nonce: "wrong" }, stateBindings: { nonce: "server-dpop-nonce-collection-001" } },
    { expected: { confirmationJkt: "wrong" } },
    { expected: { endpoint: "token" }, stateBindings: { endpoint: "collection" } },
    { expected: { authorizationId: "auth-other" }, stateBindings: { authorizationId: "auth-001" } },
  ];
  for (const mutation of mutations) {
    const { result } = await proofFixture(mutation);
    assert.notEqual(result.status, "valid", JSON.stringify(mutation));
  }
});

test("interface contract rejects mismatched replay binding values", async () => {
  for (const stateBindings of [
    { partnerId: "retailer" },
    { endpoint: "token" },
    { authorizationId: "other-auth" },
    { nonce: "other-server-nonce-123" },
    { keyThumbprint: "other-thumbprint" },
  ]) {
    const { result } = await proofFixture({ stateBindings });
    assert.equal(result.status, "nonce_mismatch", JSON.stringify(stateBindings));
  }
});

test("rejects DPoP header and claim extensions", async () => {
  const { result: header } = await proofFixture({ headerExtra: { crit: ["x"] } });
  const { result: b64 } = await proofFixture({ headerExtra: { b64: false } });
  const { result: claim } = await proofFixture({ payload: { extra: true } });
  assert.equal(header.status, "unsupported");
  assert.equal(b64.status, "unsupported");
  assert.equal(claim.status, "unsupported");
});

test("rejects private or malformed DPoP JWK members", async () => {
  const { result } = await proofFixture({ headerExtra: { jwk: { d: "private-test-material" } } });
  const { result: malformed } = await proofFixture({ headerExtra: { jwk: { kty: "OKP", crv: "Ed25519", x: "not-a-key" } } });
  assert.equal(result.status, "malformed");
  assert.equal(malformed.status, "malformed");
});

test("enforces JTI canonical base64url and at least 96 represented bits", async () => {
  for (const jti of ["short", "AAAAAAAAAAAAAAA=", "AAAAAAAAAAAAAAA", "AAAAAAAAAAAAAAAAA"]) {
    const { result } = await proofFixture({ payload: { jti } });
    assert.notEqual(result.status, "valid");
  }
});

test("uses RFC 9449 htu comparison: ignores request query/fragment and normalizes URI syntax", async () => {
  const equalVectors = [
    ["https://MANUFACTURER.example.test:443/a/../api/%65vidence/collect", "https://manufacturer.example.test/api/evidence/collect"],
    ["https://manufacturer.example.test/api/%7eevidence/collect", "https://manufacturer.example.test/api/~evidence/collect"],
    ["https://manufacturer.example.test/api/evidence/collect?x=1#f", "https://manufacturer.example.test/api/evidence/collect"],
    ["https://manufacturer.example.test/api/evidence/collect?", "https://manufacturer.example.test/api/evidence/collect"],
    ["https://manufacturer.example.test/api/evidence/collect#", "https://manufacturer.example.test/api/evidence/collect"],
  ];
  for (const [requestUrl, proofUrl] of equalVectors) {
    const { result } = await proofFixture({
      payload: { htu: proofUrl },
      expected: { url: requestUrl },
    });
    assert.equal(result.status, "valid");
  }

  const unequalVectors = [
    "http://manufacturer.example.test/api/evidence/collect",
    "https://retailer.example.test/api/evidence/collect",
    "https://manufacturer.example.test:444/api/evidence/collect",
    "https://manufacturer.example.test/api/evidence/collect/",
    "https://manufacturer.example.test/api/evidence%2Fcollect",
    "https://manufacturer.example.test/api/evidence/collect\\other",
    " https://manufacturer.example.test/api/evidence/collect",
  ];
  for (const proofUrl of unequalVectors) {
    const { result } = await proofFixture({ payload: { htu: proofUrl } });
    assert.notEqual(result.status, "valid");
  }

  const { result: claimQuery } = await proofFixture({
    payload: { htu: "https://manufacturer.example.test/api/evidence/collect?x=1" },
  });
  assert.equal(claimQuery.status, "claim_mismatch");
  for (const htu of [
    "https://manufacturer.example.test/api/evidence/collect?",
    "https://manufacturer.example.test/api/evidence/collect#",
  ]) {
    const { result } = await proofFixture({ payload: { htu } });
    assert.equal(result.status, "claim_mismatch");
  }
});

test("DPoP server nonce never substitutes for grant request nonce", async () => {
  const { result } = await proofFixture({ payload: { nonce: "coordinator-request-nonce-001" } });
  assert.notEqual(result.status, "valid");
});

test("resource proof requires matching access-token hash", async () => {
  const accessToken = "opaque-test-token";
  const correctAth = sha256Base64Url(accessToken);
  const { result: valid } = await proofFixture({
    payload: { ath: correctAth },
    expected: { accessToken },
  });
  const { result: invalid } = await proofFixture({
    payload: { ath: "wrong" },
    expected: { accessToken },
  });
  const { result: missing } = await proofFixture({ expected: { accessToken } });
  assert.equal(valid.status, "valid");
  assert.notEqual(invalid.status, "valid");
  assert.notEqual(missing.status, "valid");
});

test("failed replay results deny and state errors do not leak details", async () => {
  const replay = stateProvider({}, { consumeDpopProof: async () => "proof_replay" });
  const { result } = await proofFixture({ state: replay });
  assert.equal(result.status, "replay");

  const broken = stateProvider({}, { consumeDpopProof: async () => { throw new Error("secret-state-value"); } });
  const failed = await proofFixture({ state: broken });
  assert.equal(failed.result.status, "state_unavailable");
  assert.equal(JSON.stringify(failed.result).includes("secret-state-value"), false);

  const nonceReplay = stateProvider({}, { consumeDpopProof: async () => "nonce_replay" });
  const replayedNonce = await proofFixture({ state: nonceReplay });
  assert.equal(replayedNonce.result.status, "replay");
});

test("enforces the exact DPoP issued-at boundary", async () => {
  for (const [offset, expectedStatus] of [[60, "valid"], [-60, "valid"], [61, "expired"], [-61, "expired"]]) {
    const { result } = await proofFixture({ payload: { iat: 1_800_000_030 + offset } });
    assert.equal(result.status, expectedStatus);
  }
});

test("rejects DPoP options above hard skew and proof-retention limits", async () => {
  const { result: exact } = await proofFixture({ options: {
    clockSkewSeconds: 60,
    proofLifetimeSeconds: 60,
    providerTimeoutMs: 1000,
  } });
  const { result: wideSkew } = await proofFixture({ options: { clockSkewSeconds: 61 } });
  const { result: wideRetention } = await proofFixture({ options: { proofLifetimeSeconds: 61 } });
  const { result: wideProviderTimeout } = await proofFixture({ options: { providerTimeoutMs: 1001 } });

  assert.equal(exact.status, "valid");
  assert.equal(wideSkew.status, "policy_violation");
  assert.equal(wideRetention.status, "policy_violation");
  assert.equal(wideProviderTimeout.status, "policy_violation");
});

test("provider timeout denies with an indeterminate outcome and does not retry", { timeout: 100 }, async () => {
  let calls = 0;
  const neverSettles = {
    atomic: true,
    consumeDpopProof() {
      calls += 1;
      return new Promise(() => {});
    },
  };
  const { result } = await proofFixture({
    state: neverSettles,
    options: { providerTimeoutMs: 5 },
  });
  assert.deepEqual(result, {
    status: "state_timeout",
    indeterminate: true,
    retryWithFreshNonce: true,
  });
  assert.equal(calls, 1);
});

