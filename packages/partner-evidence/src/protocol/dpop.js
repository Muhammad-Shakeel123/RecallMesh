import { decodeBase64Url, parseCompactJws, sha256Base64Url, verifyEd25519 } from "./jws.js";
import { createJwkThumbprint } from "./grant.js";

const DPOP_HEADERS = new Set(["typ", "alg", "jwk"]);
const DPOP_CLAIMS = new Set(["jti", "htm", "htu", "iat", "nonce", "ath"]);
const PUBLIC_JWK_MEMBERS = new Set(["kty", "crv", "x"]);
const ENDPOINTS = new Set(["device_authorization", "token", "collection"]);
const PARTNERS = new Set(["manufacturer", "distributor", "retailer"]);
const UNRESERVED = /^[A-Za-z0-9\-._~]$/;
const MAX_CLOCK_SKEW_SECONDS = 60;
const MAX_PROOF_RETENTION_SECONDS = 60;
const MAX_PROVIDER_TIMEOUT_MS = 1000;
const PROVIDER_TIMEOUT = Symbol("provider-timeout");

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

function validJwk(jwk) {
  if (!exactKeys(jwk, PUBLIC_JWK_MEMBERS)) return false;
  if (jwk.kty !== "OKP" || jwk.crv !== "Ed25519" || typeof jwk.x !== "string") return false;
  try {
    return decodeBase64Url(jwk.x, "DPoP JWK x", 32).byteLength === 32;
  } catch {
    return false;
  }
}

function validNonce(value) {
  return typeof value === "string" && value.length >= 16 && value.length <= 512 &&
    /^[A-Za-z0-9_-]+$/.test(value) && value.length % 4 !== 1;
}

function validJti(value) {
  // This checks canonical representation and size only. The client MUST fill
  // these bytes from a cryptographically secure random generator.
  if (typeof value !== "string") return false;
  try {
    const bytes = decodeBase64Url(value, "DPoP jti", 64);
    return bytes.byteLength >= 12 && bytes.byteLength <= 64;
  } catch {
    return false;
  }
}

function normalizePercentEncoding(path) {
  return path.replace(/%([0-9A-Fa-f]{2})/g, (match, hex) => {
    const character = String.fromCharCode(Number.parseInt(hex, 16));
    return UNRESERVED.test(character) ? character : `%${hex.toUpperCase()}`;
  });
}

/** RFC 9449 comparison profile: syntax-normalize URI, remove query/fragment. */
export function normalizeDpopHtu(value, { proofClaim = false } = {}) {
  if (typeof value !== "string" || value.length === 0 || value.length > 4096) {
    throw new TypeError("DPoP htu must be a bounded absolute URI.");
  }
  if (/[\u0000-\u0020\u007f\\]/.test(value) || /%(?![0-9A-Fa-f]{2})/.test(value)) {
    throw new TypeError("DPoP htu contains invalid URI characters or percent encoding.");
  }
  const url = new URL(value);
  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password) {
    throw new TypeError("DPoP htu must use HTTP(S) and contain no user information.");
  }
  if (proofClaim && /[?#]/.test(value)) {
    throw new TypeError("DPoP htu claim must omit query and fragment.");
  }
  const scheme = url.protocol.toLowerCase();
  const hostname = url.hostname.toLowerCase();
  let port = url.port;
  if ((scheme === "https:" && port === "443") || (scheme === "http:" && port === "80")) port = "";
  const path = normalizePercentEncoding(url.pathname || "/");
  return `${scheme}//${hostname}${port ? `:${port}` : ""}${path}`;
}

function denial(status) {
  return Object.freeze({ status });
}

function callProviderWithDeadline(operation, timeoutMs) {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(PROVIDER_TIMEOUT), timeoutMs);
  });
  const call = Promise.resolve().then(operation);
  return Promise.race([call, timeout]).finally(() => clearTimeout(timer));
}

function validExpected(expected) {
  return ownObject(expected) && typeof expected.method === "string" && /^[A-Z]+$/.test(expected.method) &&
    typeof expected.url === "string" && PARTNERS.has(expected.partnerId) &&
    ENDPOINTS.has(expected.endpoint) && typeof expected.authorizationId === "string" &&
    expected.authorizationId.length > 0 && typeof expected.confirmationJkt === "string" &&
    expected.confirmationJkt.length === 43 && Number.isSafeInteger(expected.nowSeconds);
}

/**
 * replayState.consumeDpopProof must be a single atomic operation: match and
 * consume the endpoint/authorization/key-bound server nonce and reject or
 * consume the proof JTI in the same transaction. This package supplies no
 * persistent implementation; the `atomic` capability is a provider contract.
 */
export async function verifyDpopProof(compact, expected, replayState, options = {}) {
  let parsed;
  try {
    parsed = parseCompactJws(compact);
  } catch {
    return denial("malformed");
  }

  try {
    const header = parsed.protectedHeader;
    if (!exactKeys(header, DPOP_HEADERS) || header.typ !== "dpop+jwt" || header.alg !== "EdDSA") {
      return denial("unsupported");
    }
    if (!validJwk(header.jwk)) return denial("malformed");
    const claims = parsed.payload;
    const requiredClaims = new Set(["jti", "htm", "htu", "iat", "nonce"]);
    if (expected?.accessToken !== undefined) requiredClaims.add("ath");
    if (!exactKeys(claims, DPOP_CLAIMS, requiredClaims)) return denial("unsupported");
    if (expected?.accessToken === undefined && Object.hasOwn(claims, "ath")) return denial("unsupported");
    if (!validExpected(expected)) return denial("malformed");
    if (!validJti(claims.jti)) return denial("malformed");
    if (!validNonce(claims.nonce)) return denial("malformed");
    if (!Number.isSafeInteger(claims.iat)) return denial("malformed");
    const clockSkewSeconds = options.clockSkewSeconds ?? 60;
    const proofLifetimeSeconds = options.proofLifetimeSeconds ?? 60;
    const providerTimeoutMs = options.providerTimeoutMs ?? MAX_PROVIDER_TIMEOUT_MS;
    if (!Number.isSafeInteger(clockSkewSeconds) || clockSkewSeconds < 0 ||
        !Number.isSafeInteger(proofLifetimeSeconds) || proofLifetimeSeconds < 1 ||
        !Number.isSafeInteger(providerTimeoutMs) || providerTimeoutMs < 1) return denial("malformed");
    if (clockSkewSeconds > MAX_CLOCK_SKEW_SECONDS ||
        proofLifetimeSeconds > MAX_PROOF_RETENTION_SECONDS ||
        providerTimeoutMs > MAX_PROVIDER_TIMEOUT_MS) return denial("policy_violation");
    if (Math.abs(expected.nowSeconds - claims.iat) > clockSkewSeconds) {
      return denial("expired");
    }
    if (claims.htm !== expected.method) return denial("claim_mismatch");

    let proofHtu;
    let requestHtu;
    try {
      proofHtu = normalizeDpopHtu(claims.htu, { proofClaim: true });
      requestHtu = normalizeDpopHtu(expected.url);
    } catch {
      return denial("claim_mismatch");
    }
    if (proofHtu !== requestHtu) return denial("claim_mismatch");

    const cryptoImpl = options.crypto ?? globalThis.crypto;
    let keyThumbprint;
    let signatureValid;
    try {
      keyThumbprint = await createJwkThumbprint(header.jwk, cryptoImpl);
      signatureValid = await verifyEd25519(parsed, header.jwk, cryptoImpl);
    } catch {
      return denial("verification_error");
    }
    if (!signatureValid) return denial("invalid_signature");
    if (keyThumbprint !== expected.confirmationJkt) return denial("claim_mismatch");

    if (expected.accessToken !== undefined) {
      if (typeof expected.accessToken !== "string" || expected.accessToken.length === 0 ||
          /[^\x00-\x7f]/.test(expected.accessToken)) {
        return denial("malformed");
      }
      let expectedAth;
      try {
        expectedAth = await sha256Base64Url(new TextEncoder().encode(expected.accessToken), cryptoImpl);
      } catch {
        return denial("verification_error");
      }
      if (claims.ath !== expectedAth) return denial("claim_mismatch");
    }

    if (!replayState || replayState.atomic !== true ||
        typeof replayState.consumeDpopProof !== "function") return denial("state_unavailable");

    let replayResult;
    try {
      // A timeout does not cancel the provider operation. The proof is denied
      // and must not be retried; the caller must obtain a fresh nonce and proof.
      replayResult = await callProviderWithDeadline(() => replayState.consumeDpopProof({
          partnerId: expected.partnerId,
          endpoint: expected.endpoint,
          authorizationId: expected.authorizationId,
          nonce: claims.nonce,
          proofJti: claims.jti,
          keyThumbprint,
          now: expected.nowSeconds,
          expiresAt: claims.iat + proofLifetimeSeconds,
        }), providerTimeoutMs);
    } catch {
      return denial("state_unavailable");
    }
    if (replayResult === PROVIDER_TIMEOUT) {
      return Object.freeze({
        status: "state_timeout",
        indeterminate: true,
        retryWithFreshNonce: true,
      });
    }
    if (replayResult !== "consumed") {
      return denial(replayResult === "nonce_replay" || replayResult === "proof_replay"
        ? "replay"
        : "nonce_mismatch");
    }
    return Object.freeze({ status: "valid", keyThumbprint });
  } catch {
    return denial("verification_error");
  }
}
