import { parseJsonStrict } from "./scope.js";

const MAX_COMPACT_BYTES = 24 * 1024;
const MAX_HEADER_BYTES = 4 * 1024;
const MAX_PAYLOAD_BYTES = 16 * 1024;
const BASE64URL = /^[A-Za-z0-9_-]+$/;

function decodeSegment(segment, label, maxBytes) {
  if (typeof segment !== "string" || segment.length === 0 || !BASE64URL.test(segment)) {
    throw new TypeError(`${label} is not canonical base64url.`);
  }
  if (segment.length % 4 === 1) throw new TypeError(`${label} has an invalid base64url length.`);
  const padded = segment.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat((4 - (segment.length % 4)) % 4);
  let binary;
  if (typeof atob === "function") {
    binary = atob(padded);
  } else {
    throw new Error("Base64 decoding is unavailable.");
  }
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  if (bytes.byteLength > maxBytes || encodeBase64Url(bytes) !== segment) {
    throw new TypeError(`${label} is oversized or noncanonical.`);
  }
  return bytes;
}

export function encodeBase64Url(value) {
  const bytes = value instanceof Uint8Array ? value : new Uint8Array(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export function decodeBase64Url(value, label = "value", maxBytes = MAX_PAYLOAD_BYTES) {
  return decodeSegment(value, label, maxBytes);
}

function parseJsonSegment(bytes, label) {
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new TypeError(`${label} is not valid UTF-8.`);
  }
  const parsed = parseJsonStrict(text);
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new TypeError(`${label} must be a JSON object.`);
  }
  return parsed;
}

export function parseCompactJws(compact) {
  if (typeof compact !== "string" || compact.length === 0 || compact.length > MAX_COMPACT_BYTES) {
    throw new TypeError("Compact JWS is missing or oversized.");
  }
  const parts = compact.split(".");
  if (parts.length !== 3 || parts.some((part) => part.length === 0)) {
    throw new TypeError("Compact JWS must contain exactly three non-empty segments.");
  }

  const protectedHeaderBytes = decodeSegment(parts[0], "JWS protected header", MAX_HEADER_BYTES);
  const payloadBytes = decodeSegment(parts[1], "JWS payload", MAX_PAYLOAD_BYTES);
  const signature = decodeSegment(parts[2], "JWS signature", 128);
  if (signature.byteLength !== 64) throw new TypeError("Ed25519 signature must be 64 bytes.");

  return {
    protectedHeader: parseJsonSegment(protectedHeaderBytes, "JWS protected header"),
    payload: parseJsonSegment(payloadBytes, "JWS payload"),
    signature,
    signingInput: `${parts[0]}.${parts[1]}`,
  };
}

export async function verifyEd25519(parsed, publicJwk, cryptoImpl = globalThis.crypto) {
  if (typeof cryptoImpl?.subtle?.importKey !== "function" ||
      typeof cryptoImpl?.subtle?.verify !== "function") {
    throw new Error("Web Crypto Ed25519 verification is unavailable.");
  }
  const key = await cryptoImpl.subtle.importKey(
    "jwk",
    publicJwk,
    { name: "Ed25519" },
    false,
    ["verify"],
  );
  return cryptoImpl.subtle.verify(
    { name: "Ed25519" },
    key,
    parsed.signature,
    new TextEncoder().encode(parsed.signingInput),
  );
}

export async function sha256Base64Url(bytes, cryptoImpl = globalThis.crypto) {
  if (typeof cryptoImpl?.subtle?.digest !== "function") {
    throw new Error("Web Crypto SHA-256 is unavailable.");
  }
  return encodeBase64Url(new Uint8Array(await cryptoImpl.subtle.digest("SHA-256", bytes)));
}
