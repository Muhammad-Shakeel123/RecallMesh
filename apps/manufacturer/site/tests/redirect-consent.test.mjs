import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { fetchPublicArtifact, validatePublicArtifactUrl } from "../runtime/remote.js";
import { Engine } from "../runtime/engine.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../");
const roles = ["manufacturer", "distributor", "retailer"];

test("all portal redirect-sensitive runtime copies remain byte-identical", () => {
  for (const file of ["remote.js", "engine.js", "runner.js", "sandbox.js", "ui.js"]) {
    const contents = roles.map((role) => readFileSync(path.join(root, "apps", role, "site", "runtime", file)));
    for (const copy of contents.slice(1)) assert.deepEqual(copy, contents[0], `${file} drifted between portal copies`);
  }
});

test("public artifact URLs accept HTTP(S) and reject URL credentials or unsupported schemes", () => {
  assert.equal(validatePublicArtifactUrl("https://peer.example/agent-manifest.json").origin, "https://peer.example");
  assert.equal(validatePublicArtifactUrl("http://127.0.0.1:8787/network.json").origin, "http://127.0.0.1:8787");
  for (const url of ["javascript:alert(1)", "file:///tmp/manifest.json", "https://user:pass@peer.example/manifest.json", "not a URL"]) {
    assert.throws(() => validatePublicArtifactUrl(url));
  }
});

test("artifact consent is resolved before a credential-free, redirect-error fetch", async () => {
  const calls = [];
  const order = [];
  const response = { ok: true, status: 200, url: "https://peer.example/network.json", text: async () => "{}" };
  const result = await fetchPublicArtifact("https://peer.example/network.json", {
    purpose: "Load the named peer network",
    authorizeOrigin: async ({ origin, purpose }) => {
      order.push("consent");
      assert.equal(origin, "https://peer.example");
      assert.equal(purpose, "Load the named peer network");
      return true;
    },
    fetchImpl: async (url, options) => {
      order.push("fetch");
      calls.push({ url, options });
      return response;
    },
  });

  assert.equal(result, response);
  assert.deepEqual(order, ["consent", "fetch"]);
  assert.equal(calls[0].options.redirect, "error");
  assert.equal(calls[0].options.credentials, "omit");
  assert.equal(calls[0].options.headers, undefined);
});

test("denied consent, HTTP failures, and mismatched final origins fail closed", async () => {
  let fetchCount = 0;
  await assert.rejects(fetchPublicArtifact("https://peer.example/network.json", {
    purpose: "Load network",
    authorizeOrigin: async () => false,
    fetchImpl: async () => { fetchCount++; throw new Error("must not fetch after denial"); },
  }), /consent/i);
  assert.equal(fetchCount, 0);

  const authorized = async () => true;
  await assert.rejects(fetchPublicArtifact("https://peer.example/network.json", {
    purpose: "Load network", authorizeOrigin: authorized,
    fetchImpl: async () => ({ ok: false, status: 503, url: "https://peer.example/network.json" }),
  }), /503/);
  await assert.rejects(fetchPublicArtifact("https://peer.example/network.json", {
    purpose: "Load network", authorizeOrigin: authorized,
    fetchImpl: async () => ({ ok: true, status: 200, url: "https://other.example/network.json" }),
  }), /origin/i);
});

test("third-party consent fails closed without UI and scopes remembered approval by purpose", async () => {
  const engine = new Engine({ originUrl: "https://caller.example" });
  const info = { kind: "network", peerOrigin: "https://peer.example", purpose: "Run network peer", requestText: "Run network peer" };
  assert.equal(await engine.requestConsent(info, {}), "decline");

  let prompts = 0;
  engine.onConsent = async () => { prompts++; return "allow"; };
  const composition = {};
  assert.equal(await engine.requestConsent(info, composition), "allow");
  assert.equal(await engine.requestConsent(info, composition), "allow");
  assert.equal(prompts, 2, "a one-time network approval must not silently authorize a second contact");

  const artifactInfo = { kind: "artifact", peerOrigin: "https://artifact.example", purpose: "Load a declared network definition", requestText: "Load a declared network definition" };
  assert.equal(await engine.requestConsent(artifactInfo, composition), "allow");
  assert.equal(await engine.requestConsent(artifactInfo, composition), "allow");
  assert.equal(prompts, 3, "one artifact-purpose approval can cover the related operation in this composition");
  assert.equal(await engine.requestConsent({ ...artifactInfo, purpose: "Load a different artifact" }, composition), "allow");
  assert.equal(prompts, 4, "a different purpose requires a separate approval");
});

test("peer-link and direct-peer URL paths reject embedded credentials before network access", async () => {
  const engine = new Engine({ originUrl: "https://caller.example" });
  let prompts = 0;
  engine.onConsent = async () => { prompts++; return "allow"; };
  await assert.rejects(engine._normalizeLinkTarget("peer", "https://user:secret@peer.example/network"), /credentials/i);
  await assert.rejects(engine.resolveRemote("https://user:secret@peer.example/network", [], null, {}, "https://caller.example"), /credentials/i);
  assert.equal(prompts, 0);
});

test("an absolute network-definition origin gets its own purpose consent before fetch", async () => {
  const engine = new Engine({ originUrl: "https://caller.example" });
  engine.userRouter = { baseUrl: "https://router.example/v1", mock: false, publisherFunded: false };
  let fetchCount = 0;
  let consentInfo;
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async () => { fetchCount++; throw new Error("must not fetch after consent denial"); };
  engine.onConsent = async (info) => { consentInfo = info; return "decline"; };
  try {
    await assert.rejects(engine._compile("https://peer.example", { llm_router: {} }, {
      name: "peer_network",
      hocon: "https://artifacts.example/peer.network.json",
    }, {
      purpose: "Run the named peer network https://peer.example/peer_network for this request",
      authorizeOrigin: ({ url, purpose }) => engine._authorizeArtifact(url, purpose),
    }), /consent denied/i);
  } finally {
    globalThis.fetch = oldFetch;
  }
  assert.equal(fetchCount, 0);
  assert.equal(consentInfo.peerOrigin, "https://artifacts.example");
  assert.match(consentInfo.purpose, /network definition/i);
});
