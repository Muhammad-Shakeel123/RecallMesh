// remote.js — the RemoteNetworkLoader intrinsic: fetch a peer origin's published
// Changed by agentic-web. See README.md in this folder for what changed.
// agent network (manifest + HOCON + coded-tool bundle) and make it runnable
// locally. This is the "fetch-and-run-locally" cross-origin composition model:
// there is no agent server — the caller's browser runs the peer's published files.

export function validatePublicArtifactUrl(value) {
  let url;
  try { url = value instanceof URL ? new URL(value.href) : new URL(String(value)); }
  catch { throw new Error("Invalid public artifact URL."); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("Public artifact URLs must use HTTP(S) and contain no embedded credentials.");
  }
  return url;
}

// Public artifacts are fetched without cookies or authorization headers. Redirects
// are rejected because browser fetch cannot expose a redirect target before following
// it, which would make destination consent arrive too late.
export async function fetchPublicArtifact(value, { purpose, authorizeOrigin, fetchImpl = globalThis.fetch } = {}) {
  const url = validatePublicArtifactUrl(value);
  if (typeof purpose !== "string" || !purpose.trim()) throw new Error("A public artifact purpose is required.");
  if (typeof authorizeOrigin !== "function") throw new Error("Origin consent is required before fetching a public artifact.");
  const authorized = await authorizeOrigin({ origin: url.origin, purpose: purpose.trim(), url: url.href });
  if (authorized !== true) throw new Error(`Consent denied for ${url.origin}: ${purpose.trim()}`);

  let response;
  try {
    response = await fetchImpl(url.href, { credentials: "omit", redirect: "error", cache: "no-store" });
  } catch {
    throw new Error(`Public artifact request failed or was redirected: ${url.origin}`);
  }
  if (!response?.ok) {
    const error = new Error(`Public artifact request failed with HTTP ${response?.status ?? "unknown"}: ${url.origin}`);
    error.code = "ARTIFACT_HTTP_ERROR";
    error.status = response?.status;
    throw error;
  }
  let responseUrl;
  try { responseUrl = validatePublicArtifactUrl(response.url); }
  catch { throw new Error(`Public artifact response has no valid final URL: ${url.origin}`); }
  if (responseUrl.origin !== url.origin) throw new Error(`Public artifact response origin changed from ${url.origin} to ${responseUrl.origin}.`);
  return response;
}

export async function fetchManifest(originUrl, options = {}) {
  const base = originUrl.replace(/\/$/, "");
  const url = `${base}/agent-manifest.json`;
  const resp = await fetchPublicArtifact(url, { ...options, purpose: options.purpose || "Load the agent manifest" });
  const manifest = await resp.json();
  return { manifest, base, url };
}

export async function fetchText(url, options = {}) {
  const resp = await fetchPublicArtifact(url, { ...options, purpose: options.purpose || "Load the published network definition" });
  return resp.text();
}

// Resolve a relative path against an origin base.
export function resolveUrl(base, path) {
  if (/^https?:\/\//i.test(path)) return path;
  return base.replace(/\/$/, "") + (path.startsWith("/") ? path : "/" + path);
}

// Caches compiled peer sessions and enforces cycle + depth limits across hops.
export class RemoteRegistry {
  constructor({ maxDepth = 5, trace } = {}) {
    this.maxDepth = maxDepth;
    this.trace = trace;
    this.cache = new Map(); // key: `${origin}::${agentName}` -> Session
  }

  /**
   * Build the key for one network: the folder it is served from, then its name. The
   * cache, the cycle check and the engine's call chain all use this key.
   *
   * :param folder: The folder that holds the network's agent-manifest.json, with no "/"
   *     at the end.
   * :param name: The network name.
   * :return: The key.
   */
  static keyOf(folder, name) {
    return `${folder}::${name}`;
  }

  /**
   * Find the network that a partner address points to. A relative address, such as
   * "/other_network", is read the way a browser reads a link on the site of the network
   * that lists it. So in a partner network, it points to the partner's site.
   *
   * :param ref: The address, such as https://partner.example/tours/tours_network.
   * :param base: The folder of the network that lists ref, with no "/" at the end.
   * :return: The network's folder, its name (the last path segment, decoded) and its key.
   * :raises TypeError: When ref and base do not make a valid URL.
   */
  static peerOf(ref, base) {
    const target = new URL(ref, `${base}/`);
    const folder = new URL("./", target).href.replace(/\/$/, "");
    const name = RemoteRegistry.decodedSegment(target.pathname.split("/").filter(Boolean).pop());
    return {
      folder: folder,
      name: name,
      key: RemoteRegistry.keyOf(folder, name),
    };
  }

  /**
   * Undo the URL's percent-encoding of a path segment. The URL parser turns "my net" into
   * "my%20net", but the manifest lists the network as "my net".
   *
   * :param segment: The path segment, or undefined when the path has none.
   * :return: The decoded segment. A segment that is not valid encoding, such as "100%",
   *     and undefined come back unchanged.
   */
  static decodedSegment(segment) {
    if (segment === undefined) return segment;
    try {
      return decodeURIComponent(segment);
    } catch {
      return segment;
    }
  }

  cacheKey(origin, agentName) {
    return RemoteRegistry.keyOf(origin, agentName);
  }

  get(origin, agentName) {
    return this.cache.get(this.cacheKey(origin, agentName));
  }

  set(origin, agentName, session) {
    this.cache.set(this.cacheKey(origin, agentName), session);
  }

  checkCycle(chain, origin, agentName) {
    const key = this.cacheKey(origin, agentName);
    if (chain.includes(key)) {
      const error = new Error(`composition cycle detected: ${[...chain, key].join(" -> ")}`);
      error.code = "COMPOSITION_CYCLE";
      throw error;
    }
    if (chain.length >= this.maxDepth) {
      const error = new Error(`composition depth limit (${this.maxDepth}) exceeded`);
      error.code = "COMPOSITION_DEPTH";
      throw error;
    }
  }
}
