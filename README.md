# RecallMesh — Context before containment.

RecallMesh is a human-led product-recall evidence demonstration for the [Cognizant Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/). It shows how evidence from independent organizations can be kept attributable, checked for conflicts, and prepared for review without letting an agent make a recall decision.

## Live Demonstration

RecallMesh has three independent public partner portals. The Coordinator is local/backend software and a CLI, not a fourth website.

- **Manufacturer — DemoWorks Manufacturing:** Public CPSC notice evidence and a separate synthetic lot-register example; initiates the consent-gated Distributor search. [Portal](https://recallmesh-manufacturer.pages.dev/) · [Agent manifest](https://recallmesh-manufacturer.pages.dev/agent-manifest.json) · [Network JSON](https://recallmesh-manufacturer.pages.dev/manufacturer.network.json) · [nsDeploy discovery](https://recallmesh-manufacturer.pages.dev/.well-known/nsdeploy.json) · [agent discovery](https://recallmesh-manufacturer.pages.dev/.well-known/nsdeploy-agent.json) · [MCP metadata](https://recallmesh-manufacturer.pages.dev/agent-mcp.json)
- **Distributor — Northstar Demo Distribution:** Synthetic shipment evidence; can make a separate consent-gated request to the Retailer network. [Portal](https://recallmesh-distributor.pages.dev/) · [Agent manifest](https://recallmesh-distributor.pages.dev/agent-manifest.json) · [Network JSON](https://recallmesh-distributor.pages.dev/distributor.network.json) · [nsDeploy discovery](https://recallmesh-distributor.pages.dev/.well-known/nsdeploy.json) · [agent discovery](https://recallmesh-distributor.pages.dev/.well-known/nsdeploy-agent.json) · [MCP metadata](https://recallmesh-distributor.pages.dev/agent-mcp.json)
- **Retailer — Maple Demo Retail:** Synthetic product, goods-receipt, sales, and held-inventory evidence. [Portal](https://recallmesh-retailer.pages.dev/) · [Agent manifest](https://recallmesh-retailer.pages.dev/agent-manifest.json) · [Network JSON](https://recallmesh-retailer.pages.dev/retailer.network.json) · [nsDeploy discovery](https://recallmesh-retailer.pages.dev/.well-known/nsdeploy.json) · [agent discovery](https://recallmesh-retailer.pages.dev/.well-known/nsdeploy-agent.json) · [MCP metadata](https://recallmesh-retailer.pages.dev/agent-mcp.json)

The Manufacturer portal separates public CPSC recall evidence from its synthetic lot-register example. The Distributor provides synthetic shipment evidence, and the Retailer provides synthetic product, goods-receipt, sales, and held-inventory evidence. These records do not represent real company activity. The CPSC notice lists item numbers and lot identifiers but does not publish their item-to-lot mapping; RecallMesh does not infer or invent that relationship.

**Verified live browser demonstration (2026-12-29):** Manufacturer initiated a peer interaction with the deployed Distributor. The runtime displayed the Distributor origin and the user explicitly approved the one-time request. Distributor's read-only evidence search returned no matching records for `CPSC-26-490` in its synthetic Northstar Demo Distribution dataset. From Distributor, a separate runtime consent prompt displayed the Retailer network endpoint, and the user explicitly approved that one-time request. Retailer's read-only search across product records, goods receipt, sales, and held inventory returned no matches for `CPSC-26-490`; all four results were labelled `SYNTHETIC_DEMO_DATA`. No operational changes occurred.

These are no-match results in the stated demonstration datasets only. They do not establish that real shipments, sales, inventory, or recall exposure do not exist. Public CPSC evidence remains distinct from synthetic partner evidence, and the CPSC notice does not publish an item-number-to-lot mapping. RecallMesh does not infer that mapping. The portals expose read-only evidence capabilities; the Coordinator remains local/backend CLI software that processes supplied response JSON and does not collect from the live portals. Conflicts remain visible and require human review. No autonomous recall decisions or operational actions are performed.

> **Public artifact check (2026-12-28):** each portal, manifest, declared network JSON, discovery JSON, MCP metadata, evidence file, browser-runtime asset, and worker URL responded over HTTPS; public JSON parsed successfully. The manifest and network responses allowed cross-origin reads. Each sandbox-worker response served the configured CSP. These HTTP and artifact checks do not establish a complete public Stage 1 conformance result.

> **Deployment and source-parity check (2026-12-29):** a deployment verification recorded the three portals deployed from commit `9e55906623b99d420b602491a7cdc1480a96fccd`, successful HTTPS responses, and runtime assets matching that commit. This is artifact-parity evidence for that check only; it does not establish browser-level redirect rejection, CSP enforcement, or full public Stage 1 conformance. The 2026-12-28 response-header observations predate that deployment, and no post-deployment CSP-header recheck is recorded here.

> **Stage 1 evidence:** local scripted conformance remains PASS (3/3), as recorded in [the evidence record](docs/STAGE1_CONFORMANCE_EVIDENCE.md). Full public Stage 1 conformance is **NOT VERIFIED**: Manufacturer's earlier public checker run marked P2 INFO/SKIPPED, and no public checker results are recorded for Distributor or Retailer.

## The problem and the demonstration

Recall investigations can involve evidence held by manufacturers, distributors, and retailers. Identifiers may overlap, records may disagree, and an absent record does not establish that a product is safe. RecallMesh demonstrates an evidence workflow that preserves those limits and leaves consequential decisions to people. It is designed for product-safety investigators and incident coordinators working with manufacturer, distributor, and retail evidence teams; it does not claim adoption by those organizations.

The demonstration uses [Guidecraft Kitchen Helper Towers, CPSC Recall 26-490](https://www.cpsc.gov/Recalls/2026/Guidecraft-Childrens-Standing-Towers-Recalled-Due-to-Risk-of-Serious-Injury-from-Fall-Hazard). The Manufacturer portal includes a public-source recall notice record and a separate synthetic lot-register example. Distributor and Retailer records are synthetic. The CPSC notice lists item numbers and lot identifiers but does not publish their item-to-lot pairing; RecallMesh does not invent that mapping.

## What is implemented

### Three partner websites

The repository contains three independent browser-based partner portals:

1. **Manufacturer** — DemoWorks Manufacturing
2. **Distributor** — Northstar Demo Distribution
3. **Retailer** — Maple Demo Retail

Each portal has a browser agent runtime, a role-specific manifest and network configuration, and read-only evidence tools for searching and retrieving records from that portal. Each exposes one front agent. In the deployed demonstration, Manufacturer invoked the named Distributor network, and Distributor invoked the named Retailer network; each hop displayed its own explicit, one-time consent prompt before the approved peer interaction. The observed read-only searches returned no matching `CPSC-26-490` records in the synthetic partner datasets. This demonstrates those live read-only peer paths, not complete Profile 0.2 conformance, production security, or real-world evidence coverage. Local Chrome fixture tests separately exercise both consent prompts, peer networks, bridged reads, caller-router preservation, and empty private context using synthetic sentinels without calling a model provider. These local tests do not establish security properties of the deployed runtime.

### Coordinator is local/backend software

The Coordinator is a local/backend orchestration package and CLI. It is **not a fourth website**. The current CLI accepts a local JSON file of trusted partner configuration and partner responses. It does not discover partners or retrieve responses from the three websites over a network.

The local collection core verifies signed grants using the Partner Evidence package, classifies each partner outcome, preserves source records and provenance, coalesces semantically identical same-partner records, and exposes same-partner conflicts and cross-partner ID collisions. Every member of a conflict group is excluded from eligible reconciliation input. The result keeps `HUMAN_REVIEW_REQUIRED`; it does not decide whether to recall a product or perform an operational action.

## Architecture and evidence journey

```mermaid
flowchart LR
  M[Manufacturer portal\nread-only evidence]
  D[Distributor portal\nsynthetic read-only evidence]
  R[Retailer portal\nsynthetic read-only evidence]
  M -. "named Distributor; one-time user consent" .-> D
  D -. "named Retailer; separate one-time user consent" .-> R
  I[Locally supplied response JSON] --> C[Coordinator CLI]
  C --> G[Partner Evidence\nscope and grant checks]
  G --> K[Collection Core\noutcomes, duplicates, conflicts]
  K --> E[Decision Engine\nreview findings]
  E --> H[Review report\nHUMAN_REVIEW_REQUIRED]
```

The diagram shows the live-demonstrated, read-only browser interaction chain separately from the Coordinator. The CLI processes local inputs and has no live network-collection connection to the portals. The live chain demonstrates only the named, consented searches described above; it does not represent autonomous decisions or operational actions.

The reusable [Partner Evidence Contract v1.0](docs/PARTNER_EVIDENCE_CONTRACT.md) defines normalized evidence and provenance. Its implemented scope utilities validate partner-specific filters, perform exact matching, normalize designated arrays before [RFC 8785 JSON Canonicalization Scheme](https://www.rfc-editor.org/rfc/rfc8785), and calculate a SHA-256 scope digest. The normative contract remains v1.0; the documentation distinguishes requirements from current implementation status.

Grant verification checks a signed grant against caller-provided expected context and trusted key configuration. DPoP primitives exist in the Partner Evidence package, but the Coordinator collection path only prepares DPoP verification context: `dpopVerification` is `NOT_PERFORMED`. Collection transport integrity is `NOT_VERIFIED`. The local demo does not provide partner consent, HTTP response authentication, or production replay protection.

## Run locally

### Requirements

- Node.js 22 or newer
- npm included with Node.js

### Install workspace links

From the repository root:

```sh
npm ci
```

The project uses npm workspaces for the Coordinator, three partner portals, Partner Evidence, and Decision Engine. No additional dependency is required by the documented demo.

### Run the test suite

```sh
npm test
npm run test:browser
```

The root `npm test` command runs the active Node test suites for the Coordinator, Partner Evidence, Decision Engine, and all three partner sites. The most recent run passed **261 tests**. These include protocol, contract, scope, site-evidence, CLI, Coordinator collection/workflow, and focused peer-policy tests.

`npm run test:browser` runs six Chrome tests: redirect-security checks against all three local portal runtime copies and the Manufacturer-to-Distributor-to-Retailer interoperability flow; the peer test also smoke-loads all three portal pages. Redirect tests use loopback-only HTTP fixtures; the peer test serves local portal files at fixture origins, permits CORS only for each peer's declared public artifacts, and aborts all other traffic. It verifies separate consent and zero Retailer requests after denial, and uses synthetic BYOK/private-context sentinels without calling an LLM provider. These browser tests are separate from Stage 1 browser-based scripted checking. Local checker results and their limits are documented in the [Stage 1 evidence record](docs/STAGE1_CONFORMANCE_EVIDENCE.md). The 2026-12-29 deployment/source-parity check reported matching deployed runtime assets for that published commit, superseding the earlier 2026-12-28 `remote.js` source-drift finding. Artifact parity does not verify deployed browser redirect behavior or CSP enforcement; local browser tests exercise local copies only. The live read-only peer searches described above are separate evidence and do not establish full conformance or security. Tests also do not prove real partner integration.

### Run the offline collection demo

From the repository root:

```sh
node apps/coordinator/demo/run-demo.js
```

The command prints a JSON collection report and exits with **code 2** because the fixture intentionally contains incomplete partner responses. Expected outcomes are Manufacturer `incomplete`, Distributor `success`, and Retailer `incomplete`. The summary has 9 records received, 3 eligible records, 1 rejected record, 2 conflict groups, 1 coalesced duplicate, and 4 unresolved entries. The conflict groups remain visible and excluded from eligible reconciliation input. The report retains `HUMAN_REVIEW_REQUIRED`, `transportIntegrity: "NOT_VERIFIED"`, and `dpopVerification: "NOT_PERFORMED"`.

Every partner evidence record used by this demo is marked `SYNTHETIC_DEMO_DATA` (`synthetic: true`). The temporary CLI input contains synthetic response records, public signing keys, signed grants, partner registry and endpoint configuration, verification contexts, and the DPoP confirmation-key thumbprint. Private key material is not serialized into that input or printed; JavaScript does not guarantee memory clearing. The temporary input is removed after execution. The demo is offline and does not modify portal data. See [demo instructions and limitations](apps/coordinator/demo/README.md).

## Verification Snapshot

The published repository snapshot was verified through a fresh-clone workflow and automated checks.

| Verification | Result |
|---|---:|
| Fresh-clone installation (`npm ci --ignore-scripts`) | PASS |
| Node.js automated tests (`npm test`) | 261 passed, 0 failed |
| Chrome browser tests (`npm run test:browser`) | 6 passed, 0 failed |
| JavaScript syntax checks | 189 files passed |
| Runtime-copy parity | 40/40 files matched |
| Git patch and whitespace checks (`git diff --check`) | PASS |
| Required demo, component and license files | 13/13 present |
| License and notice files | 8/8 present |
| Credential-shaped secret scan | No matches found |

**Verification snapshot:** `e6b4481098ed2aa3bb11dc26a704b7c4d6b27f36`

These results describe repository and local test verification only. They do not establish complete public Stage 1 conformance, deployed runtime security, production interoperability, or real-world partner integration. See the Stage 1 evidence and security limitations below.
## Challenge evidence

The challenge's Stage 1 is a conformance pass/fail gate. Stage 2 lists four equally weighted judging criteria; the matrix below maps current evidence to those criteria. It is an evidence map, not a score prediction.

| Stage 2 criterion | Official weighting | RecallMesh evidence and current boundary |
| --- | ---: | --- |
| **Technological Implementation** | Equal | Three partner manifests, network configurations, browser runtimes, and read-only tools; Partner Evidence contract, grant/scope primitives, collection core, and local CLI. Local evidence: [grant verifier](packages/partner-evidence/src/protocol/grant.js) and [grant tests](packages/partner-evidence/tests/protocol/grant.test.js), [scope tests](packages/partner-evidence/tests/scope.test.js), and [collection-core tests](apps/coordinator/tests/collection-core.test.js). These tests support specific behaviors; they do not establish public conformance. |
| **Design** | Equal | Three role-specific portals support a live-demonstrated Manufacturer → Distributor → Retailer read-only interaction, with a separate explicit consent gate at each hop, alongside deterministic local collection and a review-oriented report. Conflict and incomplete states remain visible. The live searches returned no matching demonstration records and caused no operational changes. Inspect each [Manufacturer portal and guide](apps/manufacturer/site/README.md), [UI](apps/manufacturer/site/index.html), and [tests](apps/manufacturer/site/tests/evidence.test.mjs); [Distributor portal and guide](apps/distributor/site/README.md), [UI](apps/distributor/site/index.html), and [tests](apps/distributor/site/tests/evidence.test.mjs); [Retailer portal and guide](apps/retailer/site/README.md), [UI](apps/retailer/site/index.html), and [tests](apps/retailer/site/tests/evidence.test.mjs). |
| **Potential Impact** | Equal | The demo addresses recall evidence provenance, conflicting records, and uncertainty using a CPSC recall scenario. Evidence: [Manufacturer source data](apps/manufacturer/site/data/evidence.json), [synthetic demo fixtures](apps/coordinator/demo/fixtures/manufacturer.json), [Distributor fixture](apps/coordinator/demo/fixtures/distributor.json), [Retailer fixture](apps/coordinator/demo/fixtures/retailer.json), and [demo guide](apps/coordinator/demo/README.md). The [CPSC notice](https://www.cpsc.gov/Recalls/2026/Guidecraft-Childrens-Standing-Towers-Recalled-Due-to-Risk-of-Serious-Injury-from-Fall-Hazard) is the public-source reference. The live demonstration returned no matches only in the synthetic partner datasets; it does not establish real shipments, inventory, sales, or recall exposure. No operational outcome is demonstrated. |
| **Quality of the Idea** | Equal | The project explores an evidence-first, human-authorized use of browser agents for multi-organization recall review. The live read-only peer searches demonstrate a constrained public interaction for the named paths, not complete interoperability, production security, or real-world partner collaboration. Evidence: [Partner Evidence Contract](docs/PARTNER_EVIDENCE_CONTRACT.md), [Decision Engine review implementation](packages/decision-engine/src/review.js) and [review tests](packages/decision-engine/tests/review.test.js), plus [Coordinator orchestration](apps/coordinator/src/agents/multi-partner-orchestrator.js) and [orchestration tests](apps/coordinator/tests/multi-partner-orchestrator.test.js). |

## Open Agentic Web Challenge

The [official rules](https://cognizant-agenticweb.devpost.com/rules) require a working public open agentic website, a public network JSON, browser runtime, and interaction interface. They also require a project description, a public YouTube demonstration video under two minutes showing the project in a browser and the entrant explaining it, and one or more screenshots. The rules say judging is Stage 1 pass/fail followed by four equally weighted Stage 2 criteria.

The specification frozen for this project is **MVP Profile 0.2**, dated 2026-11-06, commit [`fd872b9221aeb8ff762b75a5badbf84b23c133cc`](https://github.com/cognizant-ai-labs/agentic-web/blob/fd872b9221aeb8ff762b75a5badbf84b23c133cc/docs/worldwide_agentic_web_mvp_spec.md), recorded in [Input Freeze](docs/INPUT_FREEZE.md). This pinned snapshot is used here instead of the evolving upstream `main` branch. The [pinned official tooling reference](https://github.com/cognizant-ai-labs/agentic-web/tree/0cd82ff6903be79df42efbabe1b42741f71594b) is Agentic Web release 0.2.3.

### Stage 1 evidence and submission checklist

**Local scripted result:** PASS, 3/3 portals, using local staging and a scripted model. The evidence record says P2 real-model requests were skipped. **Complete public Stage 1 result:** NOT VERIFIED. Static public checks below do not establish that the complete official conformance check passed.

| Requirement or evidence | Status | Evidence and boundary |
| --- | --- | --- |
| Public HTTPS portal URLs and public network JSON | **PASS (availability only)** | All three live roots, manifests, declared network files, discovery files, and MCP metadata returned HTTP 200 on 2026-12-28; the JSON parsed. This is not a browser conformance result. |
| Browser runtime assets and interaction interface | **PARTIALLY VERIFIED (limited live workflow)** | On 2026-12-29, a live browser session exercised the named Manufacturer → Distributor → Retailer read-only search paths with separate explicit consent at each hop. This limited demonstration does not verify all browser behavior or complete conformance. |
| Cross-origin access to public manifest/network | **PASS (headers observed; limited live invocation demonstrated)** | Public manifest/network responses returned `Access-Control-Allow-Origin: *` on 2026-12-28. The 2026-12-29 live browser demonstration exercised the two named consented peer paths. The wildcard response header does not establish action authorization, rejection of unauthorized callers, or complete CORS security. |
| Public worker CSP header | **PASS (historical header observation)** | The 2026-12-28 check, before the 2026-12-29 deployment, observed `default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'` on each `/runtime/sandbox-worker.js` response. A post-deployment header recheck and deployed fail-closed behavior under a missing/ineffective header are not recorded. |
| Complete official public Stage 1 checker for all portals | **NOT VERIFIED** | Manufacturer's earlier public checker run marked P2 INFO/SKIPPED; Distributor and Retailer have no recorded public checker results. The 2026-12-29 live peer-search demonstration is separate from the official checker and does not establish real-model inference or checker P2 evidence. |
| Official video and screenshots | **MISSING / pending submission** | The rules require a public YouTube video under two minutes showing the project in a browser and the entrant explaining it, plus one or more screenshots. These materials are not linked here. |

**Live interoperability evidence (2026-12-29):** the deployed Manufacturer → Distributor and Distributor → Retailer browser workflows each showed a separate one-time consent prompt and, after explicit approval, completed a read-only evidence search against the named public peer. The Distributor returned no match for `CPSC-26-490` in its synthetic dataset. The Retailer returned no match across product, goods-receipt, sales, and held-inventory categories, with results labelled `SYNTHETIC_DEMO_DATA`. No operational changes occurred. These observations establish successful execution of those specific live search paths only. Public Stage 1 remains **NOT VERIFIED**; this is not a claim of complete Profile 0.2 conformance, complete interoperability, production security, DPoP, transport authentication, runtime CSP enforcement, or worker isolation. The live evidence does not establish real-provider/model inference, deny-consent behavior on the deployed portals, unauthorized-origin rejection, BYOK/private-context isolation in the deployed runtime, cycles, or over-budget handling. Local Chrome fixture tests cover some of those behaviors only in their local test setup.

## Security, privacy, and limits

- **Human authority:** agents and the Coordinator do not approve or reject recalls, change inventory, send notifications, or file reports. Human review remains required.
- **Partner boundaries:** the live demonstration exercised two named peer interactions after separate explicit consent. This does not verify that denied consent causes zero requests on the deployed sites, that unauthorized origins are rejected in all deployed paths, or that every policy is default-deny in practice. The peer declarations and bridge scopes are configuration evidence, not a production security audit. The Coordinator still has no live network-collection path.
- **DPoP and replay:** Coordinator DPoP proof verification is `NOT_PERFORMED`. No production or distributed replay-state provider is implemented. Test fakes do not establish atomic persistence.
- **Transport:** local response processing does not authenticate a remote transport or signed response envelope; `transportIntegrity` is `NOT_VERIFIED`.
- **Evidence:** synthetic data is identified as such. The demo does not establish actual commercial shipments, inventory, production quantities, or item-to-lot mappings. Unknown remains unknown.
- **Browser keys (BYOK):** the browser runtime uses `localStorage` and `sessionStorage` for user-provided model-provider key/profile data; applicable loopback setups also mirror a profile in a cookie. These are browser storage mechanisms, not secure-vault storage, and same-origin scripts may access browser storage. Do not place keys in repository files, command arguments, issues, or logs. Remove saved profiles when no longer needed.
- **Public hosting and browser isolation:** all three deployed `/runtime/sandbox-worker.js` responses served the configured CSP header in static HTTP checks on 2026-12-28. A served header does not prove browser enforcement or fail-closed behavior when it is absent or ineffective. Runtime CSP enforcement and worker isolation remain unverified.
- **Grant keys:** the offline demo generates ephemeral key pairs in memory. It does not enroll real partner keys or fetch a live JWKS. JavaScript memory clearing is not guaranteed.

## Licensing, attribution, and project policies

The root project includes the Apache License 2.0 for first-party RecallMesh contributions; see [LICENSE](LICENSE) and [NOTICE](NOTICE). Each copied browser runtime also includes its own Apache-2.0 license and source/change notes in its runtime directory; the runtime notes identify the upstream [nsdeploy browser runtime](https://github.com/cognizant-ai-lab/nsdeploy) and the copied revision. See the [Manufacturer runtime attribution and change notes](apps/manufacturer/site/runtime/README.md) and the corresponding Distributor and Retailer runtime directories before redistributing runtime code. The challenge reference is the [frozen MVP Profile 0.2 specification](https://github.com/cognizant-ai-labs/agentic-web/blob/fd872b9221aeb8ff762b75a5badbf84b23c133cc/docs/worldwide_agentic_web_mvp_spec.md), not the evolving `main` branch. Preserve applicable source and third-party notices.

No repository-specific `CONTRIBUTING.md` or `SECURITY.md` policy is currently present. For a proposed code contribution, preserve the documented evidence and human-review boundaries, run `npm test` and `git diff --check`, and describe what implementation or test supports each claim. Do not disclose credentials or private security details in a public issue or pull request. The current project constraints and evidence status are recorded in [Input Freeze](docs/INPUT_FREEZE.md), [Partner Evidence Contract](docs/PARTNER_EVIDENCE_CONTRACT.md), [Stage 1 evidence](docs/STAGE1_CONFORMANCE_EVIDENCE.md), and [independent test fixtures](docs/INDEPENDENT_TEST_FIXTURES.md).

## Current status

RecallMesh is publicly deployed. On 2026-12-29, a live browser demonstration completed two consent-controlled, read-only peer searches across Manufacturer → Distributor → Retailer; both downstream searches returned no matching records in their synthetic datasets. This limited evidence does not establish real-world recall exposure or its absence, complete Agentic Web interoperability, production security, or full Profile 0.2 conformance. Public Stage 1 remains **NOT VERIFIED**. Remaining work includes the complete public conformance evidence and required public video and screenshots. The Coordinator remains local/backend CLI software, not a fourth website, and does not perform live portal collection. Human approval remains required; no autonomous recall decisions or inventory mutations occur.
