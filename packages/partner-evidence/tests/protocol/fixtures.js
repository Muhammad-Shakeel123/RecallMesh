import { createHash, webcrypto } from "node:crypto";
import { digestScope } from "../../src/protocol/scope.js";

export const crypto = webcrypto;

export function encodeBase64Url(value) {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  return Buffer.from(bytes).toString("base64url");
}

export async function makeKeyPair() {
  return crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
}

export async function exportPublicJwk(keyPair) {
  const jwk = await crypto.subtle.exportKey("jwk", keyPair.publicKey);
  return { kty: jwk.kty, crv: jwk.crv, x: jwk.x };
}

export async function signCompactJws(keyPair, header, payload) {
  const encodedHeader = encodeBase64Url(JSON.stringify(header));
  const encodedPayload = encodeBase64Url(JSON.stringify(payload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = await crypto.subtle.sign(
    { name: "Ed25519" },
    keyPair.privateKey,
    new TextEncoder().encode(signingInput),
  );
  return `${signingInput}.${encodeBase64Url(new Uint8Array(signature))}`;
}

export function sha256Base64Url(value) {
  return createHash("sha256").update(value).digest("base64url");
}

export async function scopeDigest() {
  return digestScope(expectedContext.scope, crypto);
}

export const expectedContext = Object.freeze({
  issuer: "https://manufacturer.example.test",
  audience: "urn:recallmesh:coordinator:local:test-session-001",
  partnerId: "manufacturer",
  incidentId: "INC-2026-0042",
  purpose: "recall-evidence-review",
  requestNonce: "coordinator-request-nonce-001",
  scope: {
    schemaVersion: "recallmesh.scope.v1",
    partnerId: "manufacturer",
    operation: "get",
    recordIds: ["CPSC-26-490"],
    maxRecords: 1,
  },
});

export function grantClaims(overrides = {}) {
  return {
    iss: expectedContext.issuer,
    aud: expectedContext.audience,
    partner_id: expectedContext.partnerId,
    incident_id: expectedContext.incidentId,
    purpose: expectedContext.purpose,
    scope_digest: "scope-digest-placeholder",
    request_nonce: expectedContext.requestNonce,
    jti: "grant-jti-001",
    iat: 1_800_000_000,
    nbf: 1_800_000_000,
    exp: 1_800_000_240,
    cnf: { jkt: "confirmation-thumbprint-placeholder" },
    ...overrides,
  };
}

export const grantHeader = Object.freeze({
  typ: "recallmesh-grant+jwt",
  alg: "EdDSA",
  kid: "mfg-signing-2026-01",
});

export function grantKeyRecord(jwk, overrides = {}) {
  return {
    issuer: expectedContext.issuer,
    partnerId: expectedContext.partnerId,
    kid: grantHeader.kid,
    jwk,
    fingerprint: "fingerprint-placeholder",
    revoked: false,
    ...overrides,
  };
}

export function dpopPayload(overrides = {}) {
  return {
    jti: encodeBase64Url(new Uint8Array(12).fill(7)),
    htm: "POST",
    htu: "https://manufacturer.example.test/api/evidence/collect",
    iat: 1_800_000_000,
    nonce: "server-dpop-nonce-collection-001",
    ...overrides,
  };
}

export const dpopHeader = Object.freeze({
  typ: "dpop+jwt",
  alg: "EdDSA",
});
