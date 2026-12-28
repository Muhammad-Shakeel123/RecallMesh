import test from "node:test";
import assert from "node:assert/strict";

import { crypto, encodeBase64Url, makeKeyPair, signCompactJws } from "./fixtures.js";

test("strict JWS parser accepts a valid three-segment compact token", async () => {
  const { parseCompactJws } = await import("../../src/protocol/jws.js");
  const keys = await makeKeyPair();
  const token = await signCompactJws(keys, { typ: "test", alg: "EdDSA" }, { value: 1 });

  const parsed = parseCompactJws(token);
  assert.deepEqual({ ...parsed.protectedHeader }, { typ: "test", alg: "EdDSA" });
  assert.deepEqual({ ...parsed.payload }, { value: 1 });
  assert.equal(parsed.signature.byteLength, 64);
});

test("strict JWS parser rejects malformed compact encodings and duplicate keys", async () => {
  const { parseCompactJws } = await import("../../src/protocol/jws.js");

  for (const token of ["a.b", "a.b.c.d", ".a.b", "a=.b.c", "a.b.!", "eyJhIjoxLCJhIjoyfQ.e30.AA"]) {
    assert.throws(() => parseCompactJws(token));
  }

  const keys = await makeKeyPair();
  const header = encodeBase64Url('{"typ":"test","alg":"EdDSA"}');
  const payload = encodeBase64Url('{"claim":1,"claim":2}');
  const input = `${header}.${payload}`;
  const signature = await crypto.subtle.sign(
    { name: "Ed25519" }, keys.privateKey, new TextEncoder().encode(input),
  );
  assert.throws(() => parseCompactJws(`${input}.${encodeBase64Url(new Uint8Array(signature))}`), /duplicate/i);
});

test("JWS parser rejects oversized and unsupported JSON structures", async () => {
  const { parseCompactJws } = await import("../../src/protocol/jws.js");
  const long = Buffer.from(JSON.stringify({ data: "x".repeat(17_000) })).toString("base64url");

  assert.throws(() => parseCompactJws(`e30.${long}.AA`));
});
