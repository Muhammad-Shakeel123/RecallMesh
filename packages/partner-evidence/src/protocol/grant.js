import { canonicalizeJcs, digestScope } from "./scope.js";
import { decodeBase64Url, parseCompactJws, sha256Base64Url, verifyEd25519 } from "./jws.js";

const GRANT_HEADERS = new Set(["typ", "alg", "kid"]);
const GRANT_CLAIMS = new Set([
  "iss", "aud", "partner_id", "incident_id", "purpose", "scope_digest",
  "request_nonce", "jti", "iat", "nbf", "exp", "cnf",
]);
const CNF_CLAIMS = new Set(["jkt"]);
const PUBLIC_JWK_MEMBERS = new Set(["kty", "crv", "x"]);
const KEY_RECORD_MEMBERS = new Set(["issuer", "partnerId", "kid", "jwk", "fingerprint", "revoked"]);
const PARTNERS = new Set(["manufacturer", "distributor", "retailer"]);
const FINGERPRINT_DOMAIN = "RecallMesh Partner Signing Key Fingerprint v1\n";
const MAX_GRANT_LIFETIME_SECONDS = 300;
const MAX_CLOCK_SKEW_SECONDS = 60;

function ownObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

function exactKeys(value, allowed, required = allowed) {
  if (!ownObject(value)) return false;
  const keys = Reflect.ownKeys(value);
  return keys.every((key) => typeof key === "string" && allowed.has(key)) &&
    [...required].every((key) => Object.hasOwn(value, key));
}

function validText(value, maxLength = 512) {
  return typeof value === "string" && value.length > 0 && value.length <= maxLength;
}

function validJwk(jwk) {
  if (!exactKeys(jwk, PUBLIC_JWK_MEMBERS) || jwk.kty !== "OKP" || jwk.crv !== "Ed25519" ||
      typeof jwk.x !== "string") return false;
  try {
    return decodeBase64Url(jwk.x, "Ed25519 JWK x", 32).byteLength === 32;
  } catch {
    return false;
  }
}

function validDigest(value) {
  if (typeof value !== "string") return false;
  try {
    return decodeBase64Url(value, "SHA-256 digest", 32).byteLength === 32;
  } catch {
    return false;
  }
}

function result(status) {
  return Object.freeze({ status });
}

export async function createJwkThumbprint(jwk, cryptoImpl = globalThis.crypto) {
  if (!validJwk(jwk)) throw new TypeError("Public Ed25519 JWK is invalid.");
  return sha256Base64Url(new TextEncoder().encode(canonicalizeJcs({
    crv: jwk.crv,
    kty: jwk.kty,
    x: jwk.x,
  })), cryptoImpl);
}

/**
 * RecallMesh enrollment fingerprint. Input is UTF-8 of the domain separator
 * followed by JCS({issuer, partnerId, kid, publicKey:{crv,kty,x}}), SHA-256,
 * unpadded base64url. It is deliberately distinct from RFC 7638 JWK thumbprints.
 */
export async function createKeyFingerprint(keyRecord, cryptoImpl = globalThis.crypto) {
  if (!ownObject(keyRecord) || !validText(keyRecord.issuer) || !PARTNERS.has(keyRecord.partnerId) ||
      !validText(keyRecord.kid, 128) || !validJwk(keyRecord.jwk)) {
    throw new TypeError("Trusted key record is invalid.");
  }
  const input = FINGERPRINT_DOMAIN + canonicalizeJcs({
    issuer: keyRecord.issuer,
    partnerId: keyRecord.partnerId,
    kid: keyRecord.kid,
    publicKey: { crv: keyRecord.jwk.crv, kty: keyRecord.jwk.kty, x: keyRecord.jwk.x },
  });
  return sha256Base64Url(new TextEncoder().encode(input), cryptoImpl);
}

function validTimeClaims(claims, expected, nowSeconds, skewSeconds, maxLifetimeSeconds) {
  const { iat, nbf, exp } = claims;
  if (![iat, nbf, exp].every(Number.isSafeInteger)) return false;
  return iat <= nowSeconds + skewSeconds &&
    nbf <= nowSeconds + skewSeconds &&
    exp > nowSeconds &&
    iat <= nbf && nbf < exp &&
    exp - iat <= maxLifetimeSeconds;
}

export async function verifyGrant(compact, expected, trustedKey, options = {}) {
  let parsed;
  try {
    parsed = parseCompactJws(compact);
  } catch {
    return result("malformed");
  }

  try {
    const header = parsed.protectedHeader;
    if (!exactKeys(header, GRANT_HEADERS) || header.typ !== "recallmesh-grant+jwt" ||
        header.alg !== "EdDSA" || !validText(header.kid, 128)) return result("unsupported");
    const claims = parsed.payload;
    if (!exactKeys(claims, GRANT_CLAIMS) || !exactKeys(claims.cnf, CNF_CLAIMS)) {
      return result("unsupported");
    }

    if (!exactKeys(trustedKey, KEY_RECORD_MEMBERS) || trustedKey.revoked !== false ||
        !validText(trustedKey.issuer) || !PARTNERS.has(trustedKey.partnerId) ||
        !validText(trustedKey.kid, 128) || !validJwk(trustedKey.jwk) ||
        !validDigest(trustedKey.fingerprint) || header.kid !== trustedKey.kid ||
        trustedKey.issuer !== claims.iss || trustedKey.partnerId !== claims.partner_id) {
      return result("untrusted_key");
    }

    const cryptoImpl = options.crypto ?? globalThis.crypto;
    let enrolledFingerprint;
    try {
      enrolledFingerprint = await createKeyFingerprint(trustedKey, cryptoImpl);
    } catch {
      return result("untrusted_key");
    }
    if (enrolledFingerprint !== trustedKey.fingerprint) return result("untrusted_key");

    let signatureValid;
    try {
      signatureValid = await verifyEd25519(parsed, trustedKey.jwk, cryptoImpl);
    } catch {
      return result("verification_error");
    }
    if (!signatureValid) return result("invalid_signature");

    const nowSeconds = expected?.nowSeconds ?? Math.floor(Date.now() / 1000);
    const skewSeconds = options.clockSkewSeconds ?? MAX_CLOCK_SKEW_SECONDS;
    const maxLifetimeSeconds = options.maxLifetimeSeconds ?? MAX_GRANT_LIFETIME_SECONDS;
    if (!Number.isSafeInteger(nowSeconds) || !Number.isSafeInteger(skewSeconds) || skewSeconds < 0 ||
        !Number.isSafeInteger(maxLifetimeSeconds) || maxLifetimeSeconds < 1) return result("malformed");
    if (skewSeconds > MAX_CLOCK_SKEW_SECONDS || maxLifetimeSeconds > MAX_GRANT_LIFETIME_SECONDS) {
      return result("policy_violation");
    }
    if (!validTimeClaims(claims, expected, nowSeconds, skewSeconds, maxLifetimeSeconds)) {
      return result("expired");
    }

    let calculatedScopeDigest;
    try {
      if (!expected || !expected.scope) return result("claim_mismatch");
      calculatedScopeDigest = await digestScope(expected.scope, cryptoImpl);
    } catch {
      return result("claim_mismatch");
    }
    const requiredContext = [
      [claims.iss, expected.issuer],
      [claims.aud, expected.audience],
      [claims.partner_id, expected.partnerId],
      [claims.incident_id, expected.incidentId],
      [claims.purpose, expected.purpose],
      [claims.scope_digest, calculatedScopeDigest],
      [claims.request_nonce, expected.requestNonce],
      [claims.cnf.jkt, expected.confirmationJkt],
    ];
    if (requiredContext.some(([actual, wanted]) => !validText(wanted) || actual !== wanted) ||
        !validText(claims.jti, 256) || !PARTNERS.has(claims.partner_id) ||
        !validDigest(claims.scope_digest) || !validDigest(claims.cnf.jkt) ||
        !validText(claims.request_nonce, 512) || !validText(claims.incident_id) ||
        claims.purpose !== "recall-evidence-review") {
      return result("claim_mismatch");
    }
    if (expected.scopeDigest !== undefined && expected.scopeDigest !== calculatedScopeDigest) {
      return result("claim_mismatch");
    }
    return Object.freeze({ status: "valid", claims: Object.freeze({ ...claims, cnf: Object.freeze({ ...claims.cnf }) }) });
  } catch {
    return result("verification_error");
  }
}
