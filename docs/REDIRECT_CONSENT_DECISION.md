# Redirect Consent Decision

## Decision

RecallMesh's static browser runtimes reject redirects while fetching public agent artifacts. Manifest, network-definition, peer `links.json`, and optional coded-tool bundle requests use `redirect: "error"`, omit credentials, validate HTTP(S) URLs, reject embedded URL credentials, and verify that a successful response URL has the requested origin.

Before the first request to an origin, the runtime requires an in-memory approval scoped to that exact origin and purpose. A peer-call approval covers the named peer network and its artifacts at that origin for the current operation. An artifact declared at another origin requires a separate approval before its first request. No new approval is persisted to browser storage.

## Profile 0.2 interpretation

The frozen MVP Profile 0.2 §3.2 describes normal browser redirect following and says a fetched network definition need not finish on the manifest origin. Section 5 requires a redirect to a different origin to be treated as a new destination and checked under the consent policy.

Browser `fetch` cannot reveal a redirect target before following it. The default `follow` mode may contact a redirected origin before JavaScript receives a `Response`; `Response.url` exposes the final URL only afterward. The `manual` mode does not provide page JavaScript a readable redirect `Location`. Therefore a static browser runtime cannot both follow arbitrary redirects and ask for consent before contacting every new origin in the chain.

`redirect: "error"` is the selected fail-closed interpretation of this tension. It rejects same-origin redirects as well as cross-origin redirects. Publishers and users must use canonical, nonredirecting artifact URLs. This is a deliberate compatibility limitation and is **not** evidence of unrestricted §3.2 redirect compatibility. It prioritizes §5's pre-contact consent boundary. The frozen specification itself is not changed by this implementation note.

## Boundaries

- Existing exact network-name matching and per-hop peer authorization remain in force.
- Static peer policies remain closed; user approval does not modify manifest policy.
- Public artifact fetches send no cookies or authorization headers and do not forward private context.
- Consent is origin-and-purpose scoped and held in runtime memory only.
- Redirect, CORS, HTTP, malformed-URL, unavailable-origin, or consent failures remain failures; they do not produce a loaded network.
- Browser integration tests must prove that redirect targets received zero requests before the fix is considered verified.

## Local browser verification record (2026-12-28)

**Result:** PASS for the local redirect-security browser checks only.

The browser suite ran in the installed Google Chrome against the Manufacturer, Distributor, and Retailer runtime copies: **3 passed**. Synthetic HTTP fixture servers bound to loopback addresses only; external requests were blocked. No real API keys or provider calls were used.

The tests recorded each redirect-source request and its completed response status. Both direct artifact fetching and visible assistant failure handling received HTTP 302 from the redirect source, rejected the redirect, and recorded exactly zero requests to the redirect target. Consent denial was resolved before any peer-origin request. The peer-link path was validated; an off-origin HOCON artifact passed the runtime consent hook and was fetched; and the coded bundle was fetched with its declared integrity verified. A synthetic BYOK sentinel remained in tab-local/in-memory context and was absent from local storage, cookies, history, and recorded cross-origin requests.

Associated local verification:

- `npm test`: **228 passed**.
- `npm run test:browser`: **3 passed** in installed Google Chrome.
- JavaScript syntax checks: **315 files passed**.
- `git diff --check`: passed for tracked changes; this untracked document also has no trailing whitespace.
- Runtime-copy parity: **39/39 files identical** across the three partner portals.

These results use local synthetic fixtures only. They do not test deployed partner origins or other browser engines. The browser test does not execute a full LLM prompt/turn, execute the fetched coded tool in the sandbox worker, or verify cross-tab BYOK behavior. Bundle integrity verification is not sandbox-execution evidence.

This supplemental result does not amend or upgrade the P3/P5 entries in the [Stage 1 evidence record](STAGE1_CONFORMANCE_EVIDENCE.md), and it does not establish complete Stage 1 conformance. It does not claim unrestricted redirect compatibility: the runtime continues to reject redirects, including same-origin redirects.
