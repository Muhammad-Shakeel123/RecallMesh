import test from "node:test";
import assert from "node:assert/strict";
import { canonicalizeJcs } from "../../src/protocol/scope.js";

import {
  crypto,
  expectedContext,
  exportPublicJwk,
  grantClaims,
  grantHeader,
  grantKeyRecord,
  makeKeyPair,
  signCompactJws,
  scopeDigest as getScopeDigest,
  sha256Base64Url,
} from "./fixtures.js";

async function fixture(overrides = {}) {
  const keys = await makeKeyPair();
  const publicJwk = await exportPublicJwk(keys);
  const { createKeyFingerprint, createJwkThumbprint, verifyGrant } =
    await import("../../src/protocol/grant.js");
  const thumbprint = await createJwkThumbprint(publicJwk, crypto);
  const scopeDigest = await getScopeDigest();
  const claims = grantClaims({
    scope_digest: scopeDigest,
    cnf: { jkt: thumbprint },
    ...overrides.claims,
  });
  const key = grantKeyRecord(publicJwk, overrides.key);
  key.fingerprint = overrides.key?.fingerprint ?? await createKeyFingerprint(key, crypto);
  const token = await signCompactJws(keys, overrides.header ?? grantHeader, claims);
  const result = await verifyGrant(token, {
    ...expectedContext,
    scopeDigest,
    confirmationJkt: thumbprint,
    nowSeconds: 1_800_000_030,
  }, key, { crypto });
  return { result, token, key, claims, publicJwk, keys, verifyGrant, createKeyFingerprint };
}

test("verifies a correctly signed, context-bound grant", async () => {
  const { result } = await fixture();
  assert.equal(result.status, "valid");
});

test("grant key fingerprint is domain-separated from RFC 7638 thumbprint", async () => {
  const { key, createKeyFingerprint } = await fixture();
  const { createJwkThumbprint } = await import("../../src/protocol/grant.js");
  const expectedFingerprint = sha256Base64Url(
    `RecallMesh Partner Signing Key Fingerprint v1\n${canonicalizeJcs({
      issuer: key.issuer,
      partnerId: key.partnerId,
      kid: key.kid,
      publicKey: { crv: key.jwk.crv, kty: key.jwk.kty, x: key.jwk.x },
    })}`,
  );
  const expectedThumbprint = sha256Base64Url(canonicalizeJcs({
    crv: key.jwk.crv,
    kty: key.jwk.kty,
    x: key.jwk.x,
  }));
  assert.equal(await createKeyFingerprint(key, crypto), expectedFingerprint);
  assert.equal(await createJwkThumbprint(key.jwk, crypto), expectedThumbprint);
  assert.notEqual(key.fingerprint, await createJwkThumbprint(key.jwk, crypto));
});

test("rejects unsupported grant header and claim properties", async () => {
  const { result: headerResult } = await fixture({ header: { ...grantHeader, crit: ["x"] } });
  const { result: claimResult } = await fixture({ claims: { extra: true } });
  const { result: cnfResult } = await fixture({ claims: { cnf: { jkt: "x", jwk: {} } } });

  assert.equal(headerResult.status, "unsupported");
  assert.equal(claimResult.status, "unsupported");
  assert.equal(cnfResult.status, "unsupported");
});

test("rejects every grant context mismatch and invalid time boundary", async () => {
  const mutations = [
    { claims: { iss: "https://other.example.test" } },
    { claims: { aud: "urn:wrong" } },
    { claims: { partner_id: "retailer" } },
    { claims: { incident_id: "INC-OTHER" } },
    { claims: { purpose: "inventory-change" } },
    { claims: { scope_digest: "wrong" } },
    { claims: { request_nonce: "wrong" } },
    { claims: { jti: "" } },
    { claims: { iat: 1_800_000_100 } },
    { claims: { nbf: 1_800_000_100 } },
    { claims: { exp: 1_800_000_020 } },
    { claims: { iat: 1_800_000_000, exp: 1_800_000_400 } },
    { claims: { cnf: { jkt: "wrong" } } },
  ];

  for (const mutation of mutations) {
    const { result } = await fixture(mutation);
    assert.notEqual(result.status, "valid", JSON.stringify(mutation));
  }
});

test("enforces grant clock-skew and expiry boundaries", async () => {
  const validAtBoundary = await fixture({ claims: {
    iat: 1_800_000_090,
    nbf: 1_800_000_090,
    exp: 1_800_000_240,
  } });
  const invalidJustPastBoundary = await fixture({ claims: {
    iat: 1_800_000_091,
    nbf: 1_800_000_091,
    exp: 1_800_000_240,
  } });
  const expiredAtBoundary = await fixture({ claims: { exp: 1_800_000_030 } });
  const expiresAfterNow = await fixture({ claims: { exp: 1_800_000_031 } });

  assert.equal(validAtBoundary.result.status, "valid");
  assert.equal(invalidJustPastBoundary.result.status, "expired");
  assert.equal(expiredAtBoundary.result.status, "expired");
  assert.equal(expiresAfterNow.result.status, "valid");
});

test("rejects grant options above hard lifetime and clock-skew limits", async () => {
  const { token, key, claims, verifyGrant } = await fixture();
  const expected = {
    ...expectedContext,
    scopeDigest: await getScopeDigest(),
    confirmationJkt: claims.cnf.jkt,
    nowSeconds: 1_800_000_030,
  };

  const atLifetimeLimit = await fixture({ claims: {
    iat: 1_800_000_000,
    nbf: 1_800_000_000,
    exp: 1_800_000_300,
  } });
  const overLifetimeLimit = await fixture({ claims: {
    iat: 1_800_000_000,
    nbf: 1_800_000_000,
    exp: 1_800_000_301,
  } });
  assert.equal(atLifetimeLimit.result.status, "valid");
  assert.equal(overLifetimeLimit.result.status, "expired");

  for (const options of [
    { maxLifetimeSeconds: 301 },
    { clockSkewSeconds: 61 },
  ]) {
    const result = await verifyGrant(token, expected, key, { crypto, ...options });
    assert.equal(result.status, "policy_violation", JSON.stringify(options));
  }

  const exactOptions = await verifyGrant(token, expected, key, {
    crypto,
    maxLifetimeSeconds: 300,
    clockSkewSeconds: 60,
  });
  assert.equal(exactOptions.status, "valid");
});

test("rejects untrusted, revoked, fingerprint-mismatched, or bad-signature keys", async () => {
  const { result: unknown } = await fixture({ key: { kid: "unknown" } });
  const { result: revoked } = await fixture({ key: { revoked: true } });
  const { result: fingerprint } = await fixture({ key: { fingerprint: "not-a-fingerprint" } });

  const valid = await fixture();
  const parts = valid.token.split(".");
  const changedSignature = Buffer.from(parts[2], "base64url");
  changedSignature[0] ^= 1;
  const changed = `${parts[0]}.${parts[1]}.${changedSignature.toString("base64url")}`;
  const badSignature = await valid.verifyGrant(changed, {
    ...expectedContext,
    scopeDigest: await getScopeDigest(),
    confirmationJkt: valid.claims.cnf.jkt,
    nowSeconds: 1_800_000_030,
  }, valid.key, { crypto });

  assert.equal(unknown.status, "untrusted_key");
  assert.equal(revoked.status, "untrusted_key");
  assert.equal(fingerprint.status, "untrusted_key");
  assert.equal(badSignature.status, "invalid_signature");
});

test("unexpected parser and cryptographic exceptions become denials", async () => {
  const { token, key, claims } = await fixture();
  const { verifyGrant } = await import("../../src/protocol/grant.js");
  const failed = await verifyGrant(token, {
    ...expectedContext,
    scopeDigest: await getScopeDigest(),
    confirmationJkt: claims.cnf.jkt,
    nowSeconds: 1_800_000_030,
  }, key, {
    crypto: { subtle: {
      digest: crypto.subtle.digest.bind(crypto.subtle),
      importKey: async () => { throw new Error("private detail"); },
    } },
  });
  assert.equal(failed.status, "verification_error");
  assert.equal(JSON.stringify(failed).includes("private detail"), false);
});
