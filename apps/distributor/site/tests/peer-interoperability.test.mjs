import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  AgentNetwork,
  allowedDownstreamSly,
  filterSlyData,
  validateNetwork,
} from "../runtime/kernel.js";
import { Engine, manifestAllowsPeer } from "../runtime/engine.js";
import { parseHocon } from "../runtime/hocon.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../");
const distributorOrigin = "https://recallmesh-distributor.pages.dev";
const retailerOrigin = "https://recallmesh-retailer.pages.dev";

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
  const engine = new Engine({ originUrl: distributorOrigin });
  engine.top = {
    base: distributorOrigin,
    manifest: readJson("apps/distributor/site/agent-manifest.json"),
  };
  engine.userRouter = {
    baseUrl: "browser://mock",
    mock: true,
    publisherFunded: false,
  };
  return engine;
}

test("Distributor publishes one consent-gated Retailer link with a valid network", () => {
  const manifest = readJson("apps/distributor/site/agent-manifest.json");
  const links = readJson("apps/distributor/site/links.json");
  const networkJson = readJson("apps/distributor/site/distributor.network.json");
  const networkHocon = parseHocon(
    readFileSync(path.join(root, "apps/distributor/site/distributor.hocon"), "utf8"),
  );
  const jsonNetwork = new AgentNetwork(networkJson, "distributor");
  const network = new AgentNetwork(networkHocon, "distributor");
  const front = network.getAgentSpec(network.findFrontMan());
  const jsonFront = jsonNetwork.getAgentSpec(jsonNetwork.findFrontMan());

  assert.deepEqual(validateNetwork(jsonNetwork).errors, []);
  assert.deepEqual(jsonFront.tools, front.tools);
  assert.equal(jsonFront.instructions, front.instructions);
  assert.deepEqual([...jsonNetwork.linkSlots], [...network.linkSlots]);
  assert.deepEqual(jsonNetwork.linkLabels, network.linkLabels);
  assert.deepEqual(manifest.allowed_peers, [retailerOrigin]);
  assert.equal(manifest.peer_policy.mode, "closed");
  assert.equal(links.networks.distributor.retailer, `${retailerOrigin}/retailer`);
  assert.deepEqual(network.linkSlots, new Set(["retailer"]));
  assert(front.tools.includes("retailer"));
  assert.equal(manifestAllowsPeer(`${retailerOrigin}/retailer`, manifest), true);
  assert.equal(manifestAllowsPeer("https://unlisted.example/retailer", manifest), false);
});

test("Distributor does not forward private context to Retailer by default", () => {
  const network = new AgentNetwork(
    readJson("apps/distributor/site/distributor.network.json"),
    "distributor",
  );
  const front = network.getAgentSpec(network.findFrontMan());
  const privateData = { privateContextSentinel: "SYNTHETIC-PRIVATE-CONTEXT" };

  assert.equal(allowedDownstreamSly(front), null);
  assert.deepEqual(filterSlyData(privateData, allowedDownstreamSly(front) || []), {});
});

test("an origin outside Distributor's exact peer allowlist is rejected before fetch", async () => {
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
        "https://unlisted.example/retailer",
        [],
        null,
        engine.top.manifest,
        distributorOrigin,
      ),
      /not in distributor's allowed_peers/i,
    );
    assert.equal(fetchCount, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("a missing exact Retailer network fails without selecting another network", async () => {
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
        `${retailerOrigin}/retailer`,
        [],
        null,
        engine.top.manifest,
        distributorOrigin,
        { origin: retailerOrigin, purpose: "Run the named Retailer network" },
      ),
      /No published network named 'retailer'/,
    );
    assert.deepEqual(requests, [`${retailerOrigin}/agent-manifest.json`]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("an invalid Retailer network is rejected before a peer session is created", async () => {
  const engine = makeEngine();
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url) => {
    const requestUrl = String(url);
    requests.push(requestUrl);
    if (requestUrl.endsWith("/agent-manifest.json")) {
      return mockResponse(requestUrl, {
        networks: [{ name: "retailer", hocon: "./retailer.network.json" }],
      });
    }
    if (requestUrl.endsWith("/retailer.network.json")) {
      return mockResponse(requestUrl, { tools: [] });
    }
    if (requestUrl.endsWith("/links.json")) return mockResponse(requestUrl, {}, 404);
    throw new Error(`Unexpected fixture request: ${requestUrl}`);
  };

  try {
    await assert.rejects(
      engine.resolveRemote(
        `${retailerOrigin}/retailer`,
        [],
        null,
        engine.top.manifest,
        distributorOrigin,
        { origin: retailerOrigin, purpose: "Run the named Retailer network" },
      ),
      /failed validation/,
    );
    assert.deepEqual(requests, [
      `${retailerOrigin}/agent-manifest.json`,
      `${retailerOrigin}/retailer.network.json`,
      `${retailerOrigin}/links.json`,
    ]);
    assert.equal(engine.registry.get(retailerOrigin, "retailer"), undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
