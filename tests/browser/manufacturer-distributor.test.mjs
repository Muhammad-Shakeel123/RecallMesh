import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const manufacturerOrigin = "https://recallmesh-manufacturer.pages.dev";
const distributorOrigin = "https://recallmesh-distributor.pages.dev";
const retailerOrigin = "https://recallmesh-retailer.pages.dev";
const syntheticKey = "SYNTHETIC-PEER-BYOK-SENTINEL-NOT-A-REAL-KEY";
const privateSentinel = "SYNTHETIC-PRIVATE-CONTEXT-SENTINEL";
const corsArtifacts = new Map([
  [distributorOrigin, new Set([
    "/agent-manifest.json",
    "/distributor.network.json",
    "/links.json",
    "/retailer.network.json",
  ])],
  [retailerOrigin, new Set([
    "/agent-manifest.json",
    "/retailer.network.json",
    "/links.json",
  ])],
]);
const sites = new Map([
  ["recallmesh-manufacturer.pages.dev", path.join(root, "apps", "manufacturer", "site")],
  ["recallmesh-distributor.pages.dev", path.join(root, "apps", "distributor", "site")],
  ["recallmesh-retailer.pages.dev", path.join(root, "apps", "retailer", "site")],
]);
let browser;

function contentType(file) {
  return ({
    ".css": "text/css",
    ".html": "text/html",
    ".js": "text/javascript",
    ".json": "application/json",
    ".mjs": "text/javascript",
    ".txt": "text/plain",
  })[path.extname(file)] || "application/octet-stream";
}

async function createPortalPage() {
  const context = await browser.newContext();
  const requests = [];
  const pageErrors = [];
  await context.addInitScript((sentinel) => {
    sessionStorage.setItem("nsweb-byok-tab-key", sentinel);
    sessionStorage.setItem("nsweb-byok-key", sentinel);
    sessionStorage.setItem("nsweb-byok-model", "");
    sessionStorage.setItem("nsweb-byok-router", "");
    window.__interopMessages = [];
    const original = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function (...args) {
      try {
        window.__interopMessages.push(JSON.stringify(args[0]));
      } catch {}
      return Reflect.apply(original, this, args);
    };
  }, syntheticKey);
  await context.route("**/*", async (route) => {
    const requestUrl = new URL(route.request().url());
    const siteRoot = sites.get(requestUrl.hostname);
    const request = {
      origin: requestUrl.origin,
      url: requestUrl.href,
      method: route.request().method(),
      headers: route.request().headers(),
      body: route.request().postData() || "",
    };
    requests.push(request);
    const pathname = decodeURIComponent(requestUrl.pathname);
    const corsPaths = corsArtifacts.get(requestUrl.origin);
    if (!siteRoot || request.method !== "GET") {
      if (request.method === "OPTIONS" && siteRoot
        && corsPaths?.has(pathname)) {
        await route.fulfill({
          status: 204,
          headers: { "access-control-allow-origin": "*" },
          body: "",
        });
        return;
      }
      await route.abort();
      return;
    }

    const file = path.resolve(siteRoot, `.${pathname === "/" ? "/index.html" : pathname}`);
    if (file !== siteRoot && !file.startsWith(`${siteRoot}${path.sep}`)) {
      await route.fulfill({ status: 403, body: "Forbidden" });
      return;
    }
    try {
      const body = await readFile(file);
      const headers = {
        "cache-control": "no-store",
        "content-type": contentType(file),
      };
      if (corsPaths?.has(pathname)) {
        headers["access-control-allow-origin"] = "*";
      }
      await route.fulfill({
        status: 200,
        headers,
        body,
      });
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      await route.fulfill({ status: 404, body: "Not found" });
    }
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto(manufacturerOrigin, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__nsweb?.engine?.top, null, { timeout: 20_000 });
  const engineState = await page.evaluate(async () => {
    const engine = window.__nsweb.engine;
    const { LlmClient } = await import("./runtime/llm.js");
    const browserMockCompletion = LlmClient.prototype.chat;
    const selectedPeers = new Set();
    LlmClient.prototype.chat = function (options) {
      const request = [...(options.messages || [])].reverse()
        .find((message) => message?.role === "user")?.content || "";
      const distributorTool = options.tools?.find((tool) => tool.function?.name === "distributor");
      const retailerTool = options.tools?.find((tool) => tool.function?.name === "retailer");
      const selected = distributorTool && /linked Distributor/i.test(String(request))
        ? ["distributor", distributorTool]
        : retailerTool && /linked Retailer/i.test(String(request))
          ? ["retailer", retailerTool]
          : null;
      if (selected && !selectedPeers.has(selected[0])) {
        selectedPeers.add(selected[0]);
        return Promise.resolve({
          content: "",
          toolCalls: [{
            id: "call_distributor_peer",
            type: "function",
            function: {
              name: selected[1].function.name,
              arguments: JSON.stringify({
                request: "Find synthetic distributor shipment evidence and ask the linked Retailer about synthetic inventory evidence.",
              }),
            },
          }],
          finishReason: "tool_calls",
          usage: null,
          model: "neuro-san-mock-browser",
        });
      }
      return browserMockCompletion.call(this, {
        ...options,
        tools: (options.tools || []).filter((tool) => tool.function?.name !== "render_cruse"),
      });
    };
    engine.userRouter = {
      baseUrl: "browser://mock",
      mock: true,
      publisherFunded: false,
    };
    engine.top.llm = new LlmClient({
      baseUrl: "browser://mock",
      apiKey: engine.byokKey,
      trace: engine.trace,
      mock: true,
      publisherFunded: false,
    });
    engine.mockLLM = true;
    return {
      byokKey: engine.byokKey,
      router: engine.userRouter.baseUrl,
      network: engine.top.network.name,
      peerToolAvailable: engine.top.network.getAgentSpec(
        engine.top.network.findFrontMan(),
      )?.tools?.includes("distributor") || false,
    };
  });
  assert.equal(engineState.byokKey, syntheticKey);
  assert.equal(engineState.router, "browser://mock");
  assert.equal(engineState.network, "manufacturer");
  assert.equal(engineState.peerToolAvailable, true);
  return { context, page, requests, pageErrors };
}

async function startTurn(page, query) {
  await page.evaluate(({ text, privateValue }) => {
    const engine = window.__nsweb.engine;
    window.__peerRunResult = undefined;
    window.__peerRunError = undefined;
    engine.runTurn(text, { slyData: { privateContextSentinel: privateValue } }).then(
      (result) => { window.__peerRunResult = result.text; },
      (error) => { window.__peerRunError = String(error.message || error); },
    );
  }, { text: query, privateValue: privateSentinel });
}

before(async () => {
  browser = await chromium.launch({ channel: "chrome", headless: true });
});

after(async () => {
  await browser?.close();
});

test("Manufacturer runs Distributor and Retailer in sequence with separate consent and isolated context", async () => {
  const { context, page, requests, pageErrors } = await createPortalPage();
  try {
    await startTurn(
      page,
      "Ask the linked Distributor for shipment evidence, then ask it to retrieve the linked Retailer inventory evidence.",
    );
    const consent = page.locator(".ns-consent").filter({ hasText: distributorOrigin });
    await consent.waitFor({ state: "visible", timeout: 20_000 });
    assert.match(await consent.innerText(), /Run the named peer network/i);
    assert.equal(requests.some((request) =>
      [distributorOrigin, retailerOrigin].includes(request.origin)), false,
    "neither peer origin may be contacted before the first consent");

    await consent.locator("button[data-d='allow']").click();
    const retailerConsent = page.locator(".ns-consent").filter({ hasText: retailerOrigin });
    await retailerConsent.waitFor({ state: "visible", timeout: 30_000 });
    assert(requests.some((request) => request.origin === distributorOrigin));
    assert.equal(requests.some((request) => request.origin === retailerOrigin), false,
      "Retailer must not be contacted before its separate consent");
    assert.match(await retailerConsent.innerText(), /Run the named peer network/i);
    await retailerConsent.locator("button[data-d='allow']").click();
    await page.waitForFunction(
      () => window.__peerRunResult !== undefined || window.__peerRunError !== undefined,
      null,
      { timeout: 60_000 },
    );
    const result = await page.evaluate(() => ({
      text: window.__peerRunResult,
      error: window.__peerRunError,
      key: window.__nsweb.engine.byokKey,
      router: window.__nsweb.engine.userRouter.baseUrl,
      trace: window.__nsweb.engine.trace.events.map(({ kind, phase, origin, toolNames, routerHost }) =>
        ({ kind, phase, origin, toolNames, routerHost })),
      peerRouter: window.__nsweb.engine.registry.get(
        "https://recallmesh-distributor.pages.dev",
        "distributor",
      )?.llm.baseUrl,
      retailerRouter: window.__nsweb.engine.registry.get(
        "https://recallmesh-retailer.pages.dev",
        "retailer",
      )?.llm.baseUrl,
      bridgeMessages: window.__interopMessages,
    }));

    assert.equal(result.error, undefined);
    assert.match(
      result.text,
      /SYNTHETIC_DEMO_DATA/,
      JSON.stringify({
        trace: result.trace,
        peerRequests: requests.filter((request) => request.origin === distributorOrigin)
          .map(({ url, method }) => ({ url, method })),
      }),
    );
    assert.equal(result.key, syntheticKey);
    assert.equal(result.router, "browser://mock");
    assert.equal(result.peerRouter, "browser://mock");
    assert.equal(result.retailerRouter, "browser://mock");
    for (const path of [
      "/agent-manifest.json",
      "/distributor.network.json",
      "/links.json",
      "/bridge/action-bridge.html",
      "/data/evidence.json",
    ]) {
      assert(requests.some((request) =>
        request.origin === distributorOrigin && new URL(request.url).pathname === path),
      `Distributor artifact/action request missing: ${path}`);
    }
    for (const path of [
      "/agent-manifest.json",
      "/retailer.network.json",
      "/links.json",
      "/bridge/action-bridge.html",
      "/data/evidence.json",
    ]) {
      assert(requests.some((request) =>
        request.origin === retailerOrigin && new URL(request.url).pathname === path),
      `Retailer artifact/action request missing: ${path}`);
    }
    const peerRequests = requests.filter((request) =>
      [distributorOrigin, retailerOrigin].includes(request.origin));
    assert.equal(requests.every((request) =>
      [manufacturerOrigin, distributorOrigin, retailerOrigin].includes(request.origin)), true,
    "all browser traffic must remain inside the local fixture origins");
    assert(peerRequests.every((request) => request.method === "GET"));
    assert(peerRequests.every((request) => request.headers.authorization === undefined));
    assert(peerRequests.every((request) => request.headers.cookie === undefined));
    assert.doesNotMatch(
      JSON.stringify(peerRequests),
      /SYNTHETIC-(?:PEER-BYOK|PRIVATE-CONTEXT)-SENTINEL/,
    );
    const bridgeMessages = result.bridgeMessages.map((message) => JSON.parse(message));
    assert.doesNotMatch(
      JSON.stringify({ peerRequests, bridgeMessages }),
      /browser:\/\/mock|SYNTHETIC-(?:PEER-BYOK|PRIVATE-CONTEXT)-SENTINEL/,
    );
    const executions = bridgeMessages.filter((message) => message.type === "execute");
    assert.equal(executions.length, 4);
    assert.deepEqual(executions.map((message) => message.slyData), [{}, {}, {}, {}]);
    assert.doesNotMatch(JSON.stringify(bridgeMessages), /SYNTHETIC-(?:PEER-BYOK|PRIVATE-CONTEXT)-SENTINEL/);
    assert(result.trace.some((event) => event.kind === "model_call"
      && event.origin === "recallmesh-distributor.pages.dev"
      && event.routerHost === "mock"));
    assert(result.trace.some((event) => event.kind === "model_call"
      && event.origin === "recallmesh-retailer.pages.dev"
      && event.routerHost === "mock"));

    for (const origin of [distributorOrigin, retailerOrigin]) {
      const response = await page.goto(origin, { waitUntil: "domcontentloaded" });
      assert.equal(response?.status(), 200);
      await page.waitForFunction(() => window.__nsweb?.engine?.top
        && document.querySelector("#record-count")?.textContent !== "—"
        && document.querySelector("#dataset-class")?.textContent !== "—");
      const portal = await page.evaluate(() => ({
        records: document.querySelector("#record-count").textContent,
        classification: document.querySelector("#dataset-class").textContent,
      }));
      assert(Number(portal.records) > 0);
      assert.match(portal.classification, /SYNTHETIC_DEMO_DATA/);
    }
    assert(requests.every((request) =>
      [manufacturerOrigin, distributorOrigin, retailerOrigin].includes(request.origin)));
    assert.deepEqual(pageErrors, []);
  } finally {
    await context.close();
  }
});

test("declining Manufacturer-to-Distributor consent prevents all peer contact", async () => {
  const { context, page, requests, pageErrors } = await createPortalPage();
  try {
    await page.locator("#ns-input").fill("Ask the linked Distributor about shipment evidence.");
    await page.locator("#ns-send").click();
    const consent = page.locator(".ns-consent").filter({ hasText: distributorOrigin });
    await consent.waitFor({ state: "visible", timeout: 20_000 });
    assert.equal(requests.some((request) => request.origin === distributorOrigin), false);
    await consent.locator("button[data-d='decline']").click();
    await page.waitForFunction(
      () => [...document.querySelectorAll(".ns-msg.bot")]
        .some((bubble) => /declined/i.test(bubble.innerText)),
      null,
      { timeout: 30_000 },
    );
    const result = await page.evaluate(() => ({
      loadedPeer: window.__nsweb.engine.registry.get(
        "https://recallmesh-distributor.pages.dev",
        "distributor",
      ) !== undefined,
    }));
    assert.match(await page.locator(".ns-msg.bot").last().innerText(), /declined/i);
    assert.equal(result.loadedPeer, false);
    assert.equal(requests.some((request) => request.origin === distributorOrigin), false);
    assert(requests.every((request) =>
      [manufacturerOrigin, distributorOrigin, retailerOrigin].includes(request.origin)));
    assert.deepEqual(pageErrors, []);
  } finally {
    await context.close();
  }
});

test("declining the separate Retailer consent prevents every Retailer request", async () => {
  const { context, page, requests, pageErrors } = await createPortalPage();
  try {
    await page.locator("#ns-input").fill(
      "Ask the linked Distributor for shipment evidence, then ask it to retrieve linked Retailer inventory evidence.",
    );
    await page.locator("#ns-send").click();
    const distributorConsent = page.locator(".ns-consent").filter({ hasText: distributorOrigin });
    await distributorConsent.waitFor({ state: "visible", timeout: 20_000 });
    assert.equal(requests.some((request) =>
      [distributorOrigin, retailerOrigin].includes(request.origin)), false);
    await distributorConsent.locator("button[data-d='allow']").click();

    const retailerConsent = page.locator(".ns-consent").filter({ hasText: retailerOrigin });
    await retailerConsent.waitFor({ state: "visible", timeout: 30_000 });
    assert(requests.some((request) => request.origin === distributorOrigin));
    assert.equal(requests.some((request) => request.origin === retailerOrigin), false);
    await retailerConsent.locator("button[data-d='decline']").click();
    await page.waitForFunction(
      () => [...document.querySelectorAll(".ns-msg.bot")]
        .some((bubble) => /declined/i.test(bubble.innerText)),
      null,
      { timeout: 30_000 },
    );
    const registry = await page.evaluate(() => ({
      distributorLoaded: window.__nsweb.engine.registry.get(
        "https://recallmesh-distributor.pages.dev",
        "distributor",
      ) !== undefined,
      retailerLoaded: window.__nsweb.engine.registry.get(
        "https://recallmesh-retailer.pages.dev",
        "retailer",
      ) !== undefined,
    }));
    assert.equal(registry.distributorLoaded, true);
    assert.equal(registry.retailerLoaded, false);
    assert.equal(requests.some((request) => request.origin === retailerOrigin), false);
    assert(requests.every((request) =>
      [manufacturerOrigin, distributorOrigin].includes(request.origin)));
    assert.deepEqual(pageErrors, []);
  } finally {
    await context.close();
  }
});
