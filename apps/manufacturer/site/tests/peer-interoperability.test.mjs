import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { AgentNetwork, allowedDownstreamSly, filterSlyData, validateNetwork } from "../runtime/kernel.js";
import { Engine, manifestAllowsPeer } from "../runtime/engine.js";
import { parseHocon } from "../runtime/hocon.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../");
const manufacturerOrigin = "https://recallmesh-manufacturer.pages.dev";
const distributorOrigin = "https://recallmesh-distributor.pages.dev";

function readJson(file) {
  return JSON.parse(readFileSync(path.join(root, file), "utf8"));
}

function mockResponse(url, body, status = 200) {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    url,
    text: async () => text,
    json: async () => JSON.parse(text),
  };
}

function makeEngine() {
  const engine = new Engine({ originUrl: manufacturerOrigin });
  engine.top = {
    base: manufacturerOrigin,
    manifest: readJson("apps/manufacturer/site/agent-manifest.json"),
  };
  engine.userRouter = {
    baseUrl: "browser://mock",
    mock: true,
    publisherFunded: false,
  };
  return engine;
}

test("Manufacturer publishes one consent-gated named Distributor link with a valid network", () => {
  const manifest = readJson("apps/manufacturer/site/agent-manifest.json");
  const links = readJson("apps/manufacturer/site/links.json");
  const networkJson = readJson("apps/manufacturer/site/manufacturer.network.json");
  const networkHocon = parseHocon(
    readFileSync(path.join(root, "apps/manufacturer/site/manufacturer.hocon"), "utf8"),
  );
  const jsonNetwork = new AgentNetwork(networkJson, "manufacturer");
  const network = new AgentNetwork(networkHocon, "manufacturer");
  const front = network.getAgentSpec(network.findFrontMan());
  const jsonFront = jsonNetwork.getAgentSpec(jsonNetwork.findFrontMan());

  assert.deepEqual(validateNetwork(jsonNetwork).errors, []);
  assert.deepEqual(jsonFront.tools, front.tools);
  assert.deepEqual([...jsonNetwork.linkSlots], [...network.linkSlots]);
  assert.deepEqual(manifest.allowed_peers, [distributorOrigin]);
  assert.equal(manifest.peer_policy.mode, "closed");
  assert.equal(links.networks.manufacturer.distributor, `${distributorOrigin}/distributor`);
  assert.deepEqual(network.linkSlots, new Set(["distributor"]));
  assert(front.tools.includes("distributor"));
  assert.equal(manifestAllowsPeer(`${distributorOrigin}/distributor`, manifest), true);
  assert.equal(manifestAllowsPeer("https://unlisted.example/distributor", manifest), false);
});

test("private context is deny-by-default for the Manufacturer-to-Distributor handoff", () => {
  const network = new AgentNetwork(readJson("apps/manufacturer/site/manufacturer.network.json"), "manufacturer");
  const front = network.getAgentSpec(network.findFrontMan());
  const privateData = { privateContextSentinel: "SYNTHETIC-PRIVATE-CONTEXT" };

  assert.equal(allowedDownstreamSly(front), null);
  assert.deepEqual(filterSlyData(privateData, allowedDownstreamSly(front) || []), {});
});

test("an origin outside the exact peer allowlist is rejected before any fetch", async () => {
  const engine = makeEngine();
  const originalFetch = globalThis.fetch;
  let fetchCount = 0;
  globalThis.fetch = async () => {
    fetchCount += 1;
    throw new Error("unexpected network access");
  };

  try {
    await assert.rejects(
      engine.resolveRemote(
        "https://unlisted.example/distributor",
        [],
        null,
        engine.top.manifest,
        manufacturerOrigin,
      ),
      /not in manufacturer's allowed_peers/i,
    );
    assert.equal(fetchCount, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("a missing exact peer network fails without falling back to another manifest entry", async () => {
  const engine = makeEngine();
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url) => {
    requests.push(String(url));
    return mockResponse(String(url), {
      networks: [{ name: "different_network", hocon: "./different.network.json" }],
    });
  };

  try {
    await assert.rejects(
      engine.resolveRemote(
        `${distributorOrigin}/distributor`,
        [],
        null,
        engine.top.manifest,
        manufacturerOrigin,
        { origin: distributorOrigin, purpose: "Run the named Distributor network" },
      ),
      /No published network named 'distributor'/,
    );
    assert.deepEqual(requests, [`${distributorOrigin}/agent-manifest.json`]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("an invalid peer network is rejected before a peer session is created", async () => {
  const engine = makeEngine();
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url) => {
    const requestUrl = String(url);
    requests.push(requestUrl);
    if (requestUrl.endsWith("/agent-manifest.json")) {
      return mockResponse(requestUrl, {
        networks: [{ name: "distributor", hocon: "./distributor.network.json" }],
      });
    }
    if (requestUrl.endsWith("/distributor.network.json")) {
      return mockResponse(requestUrl, { tools: [] });
    }
    if (requestUrl.endsWith("/links.json")) return mockResponse(requestUrl, {}, 404);
    throw new Error(`Unexpected fixture request: ${requestUrl}`);
  };

  try {
    await assert.rejects(
      engine.resolveRemote(
        `${distributorOrigin}/distributor`,
        [],
        null,
        engine.top.manifest,
        manufacturerOrigin,
        { origin: distributorOrigin, purpose: "Run the named Distributor network" },
      ),
      /failed validation/,
    );
    assert.deepEqual(requests, [
      `${distributorOrigin}/agent-manifest.json`,
      `${distributorOrigin}/distributor.network.json`,
      `${distributorOrigin}/links.json`,
    ]);
    assert.equal(engine.registry.get(distributorOrigin, "distributor"), undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
