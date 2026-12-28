import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const roles = ["manufacturer", "distributor", "retailer"];
const syntheticKey = "SYNTHETIC-BYOK-SENTINEL-NOT-A-REAL-KEY";
const codedBundle = 'export const SyntheticCodedTools = Object.freeze({ marker: "SYNTHETIC-CODED-BUNDLE" });';
const codedIntegrity = `sha384-${createHash("sha384").update(codedBundle).digest("base64")}`;
const servers = [];
const requestLogs = {
  peer: [],
  artifact: [],
  target: [],
};
let browser;
let peerOrigin;
let artifactOrigin;
let targetOrigin;

function send(res, status, body, contentType = "application/json") {
  res.writeHead(status, {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET, OPTIONS",
    "cache-control": "no-store",
    "content-type": contentType,
    "x-content-type-options": "nosniff",
  });
  res.end(body);
}

async function listen(host, handler) {
  const server = createServer((req, res) => {
    const record = {
      method: req.method,
      url: req.url,
      headers: req.headers,
    };
    record.responseFinished = new Promise((resolve) => {
      res.once("finish", () => {
        record.responseStatus = res.statusCode;
        resolve();
      });
    });
    handler(req, res, record);
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, host, resolve);
  });
  const port = server.address().port;
  servers.push(server);
  return `http://${host}:${port}`;
}

async function startPortal(role) {
  const siteRoot = path.join(root, "apps", role, "site");
  return listen("127.0.0.1", async (req, res) => {
    if (req.method === "OPTIONS") return send(res, 204, "");
    const pathname = decodeURIComponent(new URL(req.url, "http://fixture").pathname);
    const file = path.resolve(siteRoot, `.${pathname === "/" ? "/index.html" : pathname}`);
    if (file !== siteRoot && !file.startsWith(`${siteRoot}${path.sep}`)) return send(res, 403, "Forbidden", "text/plain");
    try {
      const body = await readFile(file);
      const type = ({
        ".css": "text/css",
        ".html": "text/html",
        ".js": "text/javascript",
        ".json": "application/json",
        ".mjs": "text/javascript",
        ".txt": "text/plain",
      })[path.extname(file)] || "application/octet-stream";
      send(res, 200, body, type);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      send(res, 404, "Not found", "text/plain");
    }
  });
}

before(async () => {
  const target = await listen("127.0.0.4", (_req, res, record) => {
    requestLogs.target.push(record);
    send(res, 200, "target reached", "text/plain");
  });
  targetOrigin = target;

  const artifact = await listen("127.0.0.3", async (req, res, record) => {
    requestLogs.artifact.push(record);
    if (req.method === "OPTIONS") return send(res, 204, "");
    if (req.url === "/peer.network.json") {
      const body = await readFile(path.join(root, "apps", "manufacturer", "site", "manufacturer.network.json"), "utf8");
      return send(res, 200, body);
    }
    if (req.url === "/coded-tools.js") return send(res, 200, codedBundle, "text/javascript");
    send(res, 404, "Not found", "text/plain");
  });
  artifactOrigin = artifact;

  const manifest = {
    brand: "Synthetic browser peer",
    networks: [{ name: "peer_network", hocon: `${artifactOrigin}/peer.network.json` }],
    coded_tools: { bundle: `${artifactOrigin}/coded-tools.js`, integrity: codedIntegrity },
    allowed_peers: [],
    peer_policy: { mode: "closed", deny_origins: [] },
    deployment: { mode: "static" },
  };
  peerOrigin = await listen("127.0.0.2", (req, res, record) => {
    requestLogs.peer.push(record);
    if (req.method === "OPTIONS") return send(res, 204, "");
    if (req.url === "/agent-manifest.json") return send(res, 200, JSON.stringify(manifest));
    if (req.url === "/links.json") return send(res, 200, JSON.stringify({ networks: { peer_network: {} } }));
    if (req.url === "/redirect.json") {
      res.writeHead(302, {
        "access-control-allow-origin": "*",
        "cache-control": "no-store",
        location: `${targetOrigin}/beacon`,
      });
      return res.end();
    }
    send(res, 404, "Not found", "text/plain");
  });

  browser = await chromium.launch({ channel: "chrome", headless: true });
});

after(async () => {
  await browser?.close();
  await Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve))));
});

for (const role of roles) {
  test(`${role} runtime enforces redirect, consent, peer, bundle, and private-context boundaries in Chrome`, async () => {
    requestLogs.peer.length = 0;
    requestLogs.artifact.length = 0;
    requestLogs.target.length = 0;

    const context = await browser.newContext();
    await context.route("**/*", (route) => {
      const hostname = new URL(route.request().url()).hostname;
      if (["127.0.0.1", "127.0.0.2", "127.0.0.3", "127.0.0.4"].includes(hostname)) return route.continue();
      return route.abort();
    });
    const page = await context.newPage();
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.addInitScript((key) => {
      sessionStorage.setItem("nsweb-byok-tab-key", key);
      sessionStorage.setItem("nsweb-byok-key", key);
      sessionStorage.setItem("nsweb-byok-model", "");
      sessionStorage.setItem("nsweb-byok-router", "");
    }, syntheticKey);

    try {
      await page.goto(await startPortal(role), { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => window.__nsweb?.engine?.top, null, { timeout: 20_000 });

      const privateState = await page.evaluate(() => ({
        key: window.__nsweb.engine.byokKey,
        history: JSON.stringify(window.__nsweb.engine.history),
        localStorage: JSON.stringify(Object.values(localStorage)),
        sessionStorageKey: sessionStorage.getItem("nsweb-byok-tab-key"),
        cookie: document.cookie,
      }));
      assert.equal(privateState.key, syntheticKey);
      assert.equal(privateState.sessionStorageKey, syntheticKey);
      assert.equal(privateState.history, "[]");
      assert.doesNotMatch(privateState.localStorage, /SYNTHETIC-BYOK-SENTINEL/);
      assert.doesNotMatch(privateState.cookie, /SYNTHETIC-BYOK-SENTINEL/);

      const urlValidation = await page.evaluate(async () => {
        const { validatePublicArtifactUrl } = await import("./runtime/remote.js");
        const invalid = [
          "javascript:alert(1)",
          "file:///private/fixture.json",
          "https://user:secret@peer.example/manifest.json",
          "not a URL",
        ];
        return invalid.map((value) => {
          try {
            validatePublicArtifactUrl(value);
            return false;
          } catch {
            return true;
          }
        });
      });
      assert.deepEqual(urlValidation, [true, true, true, true]);

      const beforeDenied = requestLogs.peer.length;
      await page.evaluate(async (origin) => {
        const { fetchPublicArtifact } = await import("./runtime/remote.js");
        const engine = window.__nsweb.engine;
        window.__denialResult = fetchPublicArtifact(`${origin}/denied.json`, {
          purpose: "Verify synthetic browser consent denial",
          authorizeOrigin: ({ url, purpose }) => engine._authorizeArtifact(url, purpose),
        }).then(() => "unexpected success", (error) => error.message);
      }, peerOrigin);
      await page.locator(".ns-consent button[data-d='decline']").waitFor({ state: "visible" });
      await page.locator(".ns-consent button[data-d='decline']").click();
      const denialMessage = await page.evaluate(() => window.__denialResult);
      assert.match(denialMessage, /consent denied/i);
      assert.equal(requestLogs.peer.length, beforeDenied, "denying consent must stop before any peer request");
      await page.locator(".ns-consent-done").filter({ hasText: "Declined" }).waitFor({ state: "visible" });

      const peerResult = await page.evaluate(async ({ peerOrigin: origin }) => {
        const engine = window.__nsweb.engine;
        const consentOrigins = [];
        engine.onConsent = async (info) => {
          consentOrigins.push(info.peerOrigin);
          return "allow";
        };
        engine.onLinkRequired = async () => `${origin}/peer_network`;
        const link = await engine.resolveLink("peer_network", engine.top.network, engine.top.base, null);
        engine.userRouter = { baseUrl: "browser://mock", mock: true, publisherFunded: false };
        const session = await engine.resolveRemote(link, [], null, engine.top.manifest, engine.top.base);
        const code = await engine.sandbox._bundleSource(session.bundleUrl, session.integrity, {
          purpose: "Load synthetic coded bundle for browser verification",
          authorizeOrigin: ({ url, purpose }) => engine._authorizeArtifact(url, purpose),
        });
        return {
          link,
          network: session.network.name,
          hoconUrl: session.fetchedUrls.hocon,
          bundleUrl: session.fetchedUrls.toolBundle,
          code,
          consentOrigins,
        };
      }, { peerOrigin });
      assert.equal(peerResult.link, `${peerOrigin}/peer_network`);
      assert.equal(peerResult.network, "peer_network");
      assert.equal(peerResult.hoconUrl, `${artifactOrigin}/peer.network.json`);
      assert.equal(peerResult.bundleUrl, `${artifactOrigin}/coded-tools.js`);
      assert.equal(peerResult.code, codedBundle);
      assert(peerResult.consentOrigins.includes(peerOrigin), "peer link validation must request origin consent");
      assert(peerResult.consentOrigins.includes(artifactOrigin), "off-origin HOCON and coded artifacts must request origin consent");
      assert(requestLogs.peer.some((request) => request.url === "/agent-manifest.json"));
      assert(requestLogs.peer.some((request) => request.url === "/links.json"));
      assert(requestLogs.artifact.some((request) => request.url === "/peer.network.json"), "declared HOCON origin must be fetched");
      assert(requestLogs.artifact.some((request) => request.url === "/coded-tools.js"), "declared coded bundle origin must be fetched");

      const directRedirectCount = requestLogs.peer.filter((request) => request.url === "/redirect.json").length;
      const directRedirectError = await page.evaluate(async ({ peerOrigin: origin }) => {
        const { fetchPublicArtifact } = await import("./runtime/remote.js");
        try {
          await fetchPublicArtifact(`${origin}/redirect.json`, {
            purpose: "Verify browser redirect rejection",
            authorizeOrigin: async () => true,
          });
          return "unexpected success";
        } catch (error) {
          return error.message;
        }
      }, { peerOrigin });
      const directRedirectRequests = requestLogs.peer
        .filter((request) => request.url === "/redirect.json")
        .slice(directRedirectCount);
      assert.equal(directRedirectRequests.length, 1, "the redirect source must receive the direct request");
      await directRedirectRequests[0].responseFinished;
      assert.equal(directRedirectRequests[0].responseStatus, 302, "the redirect source must return HTTP 302");
      assert.match(directRedirectError, /failed or was redirected/i);
      assert.equal(requestLogs.target.length, 0, "the redirect target must receive exactly zero requests");

      const uiRedirectCount = requestLogs.peer.filter((request) => request.url === "/redirect.json").length;
      await page.evaluate(async ({ peerOrigin: origin }) => {
        const { fetchPublicArtifact } = await import("./runtime/remote.js");
        const engine = window.__nsweb.engine;
        engine.mockLLM = true;
        engine.streamTurn = () => ({
          async *[Symbol.asyncIterator]() {
            await fetchPublicArtifact(`${origin}/redirect.json`, {
              purpose: "Render redirect failure in the assistant",
              authorizeOrigin: async () => true,
            });
          },
        });
      }, { peerOrigin });
      await page.locator("#ns-input").fill("Run a synthetic redirect check");
      await page.locator("#ns-send").click();
      await page.locator("#ns-msgs .ns-msg.bot").filter({
        hasText: "Public artifact request failed or was redirected",
      }).waitFor({ state: "visible" });
      const uiRedirectRequests = requestLogs.peer
        .filter((request) => request.url === "/redirect.json")
        .slice(uiRedirectCount);
      assert.equal(uiRedirectRequests.length, 1, "the redirect source must receive the UI request");
      await uiRedirectRequests[0].responseFinished;
      assert.equal(uiRedirectRequests[0].responseStatus, 302, "the UI redirect source must return HTTP 302");
      assert.equal(requestLogs.target.length, 0, "the redirect target must receive exactly zero requests");

      for (const record of [...requestLogs.peer, ...requestLogs.artifact, ...requestLogs.target]) {
        assert.doesNotMatch(`${record.url}${JSON.stringify(record.headers)}`, /SYNTHETIC-BYOK-SENTINEL/);
        assert.equal(record.headers.cookie, undefined, "cross-origin artifact requests must omit cookies");
      }
      assert.deepEqual(pageErrors, []);
    } finally {
      await context.close();
    }
  });
}
