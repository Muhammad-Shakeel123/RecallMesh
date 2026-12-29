# RecallMesh — Stage 1: Freeze Inputs

Status: CLOSED / APPROVED
Purpose: Record approved project inputs before implementation.
No implementation or deployment is authorized by this document.

## 1. Project identity and purpose

RecallMesh is an evidence-backed recall coordination demonstration for independent organizations.

The system coordinates recall evidence and reconciliation while keeping decisions under human control.

Demonstration case:
Guidecraft Kitchen Helper Towers — CPSC Recall 26-490.

Authentic facts must come from the CPSC primary source.
Downstream manufacturer, distributor, retailer, shipment, inventory, and customer records not established by the recall notice must be labelled SYNTHETIC_DEMO_DATA.

Never invent item-to-lot mappings.

## 2. Approved website architecture

Three independent partner websites represent separate organizational boundaries:

1. DemoWorks Manufacturing
2. Northstar Demo Distribution
3. Maple Demo Retail

The Coordinator is a local/backend orchestration package and CLI. It is not a fourth website.

## 3. Agent inventory

1. Incident Orchestrator
2. Evidence Analyst
3. Manufacturer Agent
4. Distributor Agent
5. Retailer Agent

Agent responsibilities and permissions must follow the approved persona and permission decisions. Do not grant additional authority by assumption.

## 4. Technical reference baseline

MVP specification:
- Profile: 0.2
- Commit: fd872b9221aeb8ff762b75a5badbf84b23c133cc

Official Agentic Web tooling:
- Release: 0.2.3
- Commit: 0cd82ff6903be79df42efbabe1b42741f71594b

Reference repository:
The local upstream checkout, outside this repository.

The official bundled browser runtime must remain unchanged.
Apache 2.0 license notices must be preserved.
SHA-256 integrity verification is required.

These references are pinned inputs, not permission to modify the upstream repository.

## 5. Approved technical direction

The recorded project direction includes:

- Browser-based Open Agentic Web runtime.
- Public JSON agent-network definitions.
- Independent partner discovery.
- Typed, read-only partner capabilities.
- Official CPSC API for recall-source information.
- Deterministic JavaScript matching and reconciliation.
- Structured, source-backed evidence and reports.
- Optional browser-runtime inference/BYOK.

Implementation details must not be invented where the approved design is incomplete.

Package management and dependency policy:

- Package manager: npm.
- Workspace management: npm Workspaces.
- Minimum Node.js version: >=22, aligned with the upstream skill requirement.
- Dependency versions must be deliberately selected and reproducible.
- Generate package-lock.json when the first actual dependency is added.
- Commit the lockfile to Git to preserve reproducible installations.
- Avoid unnecessary dependencies and premature installations.

## 6. Human control and safety boundaries

The project must not:

- Make autonomous recall decisions.
- Mutate real inventory.
- Send real notifications.
- Submit regulatory filings.
- Execute real-world containment actions.

Local simulated receipt is permitted only after explicit human approval.

Unknown, incomplete, and conflicting evidence must remain visible.

Synthetic demonstration data must never be represented as authentic recall evidence.

## 7. Previously completed planning

- Phase 0, Steps 1–10: complete and frozen.
- Phase 1, Steps 11–12: approved and frozen.
- Phase 1, Step 13: Evidence Schema approval remains unconfirmed; do not treat it as frozen.
- Phases 2 and 3: complete and frozen.
- Step 42: CONDITIONAL GO.
- Mandatory prerequisites 1–5: closed with documented conditions.

Prerequisite 5 did not authorize live deployment.

## 8. Outstanding limitations

The following remain limitations, not silently satisfied requirements:

- Independent test fixture provenance and independent expected-result validation.
- Deployed browser security enforcement and hosting headers.
- Live partner data integration and real-provider model access.
- Full public HTTPS/Stage 1 conformance, including DNS/hosting configuration and browser-level verification.
- First-party RecallMesh contributions are covered by the root Apache-2.0 `LICENSE`; copied runtime components retain their applicable Apache-2.0 licenses, nsdeploy attribution, and other third-party notices and obligations.

The Manufacturer, Distributor, and Retailer portal sites are deployed over HTTPS: [Manufacturer](https://recallmesh-manufacturer.pages.dev/), [Distributor](https://recallmesh-distributor.pages.dev/), and [Retailer](https://recallmesh-retailer.pages.dev/). Full public HTTPS/Stage 1 conformance and deployed browser-security enforcement remain NOT VERIFIED.

After this freeze, a local-only Manufacturer-to-Distributor-to-Retailer peer prototype was implemented and exercised in Chrome against local portal fixtures. Each hop uses a distinct exact-origin allowlist and requires separate consent before peer contact. Distributor and Retailer expose only their read-only evidence actions to the initiating Manufacturer browser origin. The test uses synthetic BYOK/private-context sentinels, preserves the caller's mock router, and makes no provider or live-portal requests; denying Retailer consent results in zero Retailer requests. This status note does not amend the freeze decisions, establish live partner integration, or verify deployed/public interoperability; no portal deployment was performed.

## 9. Repository separation

RecallMesh workspace:
The local RecallMesh checkout.

Official upstream reference:
The local upstream checkout, outside this repository.

Temporary audit snapshot:
The temporary audit snapshot, outside this repository.

The temporary snapshot is audit material, not the permanent application workspace.

The upstream checkout is an external reference and must not be reset, cleaned, or modified as part of this project.

## 10. Freeze rules

- Preserve approved decisions and their history.
- Do not repeat completed or frozen phases.
- Mark unapproved proposals as pending.
- Record assumptions and unknowns explicitly.
- Read-only inspection comes before changes.
- Obtain explicit approval before edits, installations, builds, network activity, or deployment.
- Never claim tests or live verification that were not performed.

## 11. Stage 1 exit criteria

The freeze-inputs phase recorded at the top of this document remains CLOSED / APPROVED. Separately, local scripted Stage 1 conformance is documented as PASS for 3/3 partner portals in `docs/STAGE1_CONFORMANCE_EVIDENCE.md`. Public HTTPS conformance remains NOT VERIFIED.

This document records the current known baseline. It does not independently approve unresolved Phase 1 decisions.

## 12. Original Master Plan — historical planning record

The original Complete Project Master Plan is retained as a historical source of product intent and requirements. Its original Phase 0–8 / 97-step work breakdown is not the current implementation-stage roadmap.

The later approved project status and nine implementation stages in this document take precedence wherever the two planning structures differ. Completed phases and closed prerequisites must not be reopened merely to reproduce the historical plan.

The original plan identifies these user groups:

- Product safety investigator — understand recall scope.
- Manufacturer incident team — identify affected production batches.
- Distributor operations team — trace shipments and destinations.
- Retail compliance team — identify remaining inventory.
- Incident coordinator — reconcile evidence and prepare an action plan.

RecallMesh is not a legal authority, regulator, or automated recall enforcement system.

## 13. Original agent responsibilities and naming distinction

The original Master Plan assigns these responsibilities:

| Organization | Original agent name | Responsibility |
|---|---|---|
| Coordinator | Incident Orchestrator | Manages the investigation |
| Coordinator | Evidence Analyst | Reviews and reconciles results |
| Manufacturer | Production Records Agent | Provides lot and production evidence |
| Distributor | Shipment Records Agent | Provides shipment and movement evidence |
| Retailer | Inventory Records Agent | Provides stock and sales evidence |

The current approved inventory recorded earlier in this document names the final three agents Manufacturer Agent, Distributor Agent, and Retailer Agent.

This is a naming discrepancy between the historical source and current documentation. Do not silently rename agents or assume an exact mapping beyond the corresponding organization and broad responsibility. Record any formal naming resolution as a separate decision.

The original plan requires clear agent responsibilities, JSON Schema inputs, predictable structured outputs, evidence-grounded factual claims, visible conflicts, and untrusted treatment of peer instructions/results.

A complete detailed permission matrix is not established by the historical role descriptions alone. Do not invent additional permissions or authority. The approved read-only partner boundary and explicit human approval requirements remain controlling.

## 14. Evidence schema — original proposal, approval pending

The original Master Plan proposes the following evidence record fields:

- Evidence ID.
- Organization.
- Source record ID.
- Product identifier, such as model, GTIN, or another supported identifier.
- Lot/batch.
- Quantity and unit, if available.
- Evidence timestamp, when stated by the source.
- Retrieved timestamp.
- Source version or revision.
- Matching method: exact, partial, cross-reference, or unmatched.
- Status: confirmed, possible, no match, or unknown.
- Explanation for the assigned classification.

**Status: PROPOSED — NOT FORMALLY APPROVED.**

Phase 1 Step 13 Evidence Schema approval remains unconfirmed. This list documents the original proposal; it does not freeze a schema or authorize implementation.

The original plan describes these evidence states:

- Confirmed affected.
- Possible match.
- No matching record — not proof of safety.
- Unknown/incomplete — missing, conflicting, inaccessible, or insufficient evidence.

## 15. Deterministic matching and quantity reconciliation principles

The original plan requires:

- Normalize identifiers without discarding meaningful characters.
- Compare exact product identifiers.
- Compare lot/batch identifiers.
- Apply only documented manufacturer cross-references.
- Detect date or serial-range mismatches.
- Preserve conflicting records.
- Explain every match and non-match.
- Do not let an LLM decide whether two batches are identical.
- Keep produced, shipped, received, sold, returned, held, and unknown quantities separate.
- Never silently change source quantities.
- Expose discrepancies and request investigation where evidence is insufficient.

These are design requirements, not evidence that matching or reconciliation code has been implemented or tested.

## 16. Original product experience and safety requirements

The original plan identifies six screens:

1. Incident overview — investigation creation, public recall search/selection, selected product and notice, source authority/link, and status.
2. Organization discovery — partner networks, destination origin, purpose, and consent before third-party contact.
3. Evidence collection — organization response, source record, product/lot, quantities, timestamps, and missing/conflicting evidence.
4. Reconciliation workspace — batch matching, shipment relationships, destination traceability, quantity discrepancies, unresolved evidence, and explanations.
5. Incident report — recall summary, affected lots, destinations, remaining inventory, discrepancies, unknown quantities, evidence references, and proposed next steps.
6. Human review — review proposed action, confirm or reject/revise a simulated containment receipt, and show the final result with evidence.

The original plan also calls for responsive and accessible design, visible evidence outside chat, honest uncertainty, no exaggerated AI confidence, and no fabricated real-time status.

Partner operations remain read-only. The only contemplated write is a coordinator-owned simulated containment receipt after explicit human confirmation. No real inventory mutation, customer notification, order, or regulatory submission is authorized.

## 17. Original Master Plan — Stage 1 acceptance checklist

The original Master Plan lists the following Stage 1 requirements. They are acceptance criteria, not verified passes:

1. Public HTTPS website without mandatory sign-in.
2. `agent-manifest.json`.
3. Resolved Neuro SAN-compatible JSON network.
4. Browser runtime executes the network in a normal browser.
5. Visible chat or equivalent interaction.
6. Grounded local capability returning verifiable data.
7. Internal agent delegation.
8. Peer discovery from another origin.
9. Peer network actually executes in the caller's browser.
10. Consent before unauthorized contact, showing destination and purpose.
11. CORS for public artifacts.
12. Valid inference route or BYOK.
13. Key isolation: peers cannot receive the caller's key or replace the router.
14. Private context blocked by default across boundaries.
15. Execution limits and safe failure for invalid networks.
16. Honest error propagation and partial-result handling.
17. Action confirmation.
18. An unknown outcome after a possible write is not falsely reported as success.
19. Public judge access.

Each requirement needs appropriate implementation and verification evidence before it can be called satisfied. Existing conditional prerequisite closures and static source inspections do not establish live browser or deployment compliance.

## 18. Current implementation roadmap — controlling status

The current implementation roadmap consists of nine stages:

1. Freeze inputs.
2. Monorepo foundation.
3. Partner websites.
4. Coordinator local/backend orchestration package and CLI.
5. Deterministic engines.
6. Integrate five agents.
7. Full testing.
8. Deploy the three partner websites.
9. Final submission readiness review.

Local scripted Stage 1 conformance is documented as PASS for 3/3 portals. The three partner websites are deployed over HTTPS; full public HTTPS/Stage 1 conformance remains NOT VERIFIED. This status does not reopen the closed freeze-inputs phase or alter historical approvals.

## 19. Original Master Plan — testing and submission intent

The original plan calls for unit, schema, website, browser, peer, security, failure, conformance, and judge-simulation testing.

Its end-to-end scenario includes a public recall notice, coordinator investigation, user-approved partner contact, manufacturer lot evidence, distributor shipment evidence, retailer inventory evidence, deterministic reconciliation, a deliberate discrepancy, an evidence-backed report, human review, and a traceable simulated receipt. It also calls for a partner-unavailable scenario.

The original judging framework identifies four equally weighted categories: Technological Implementation, Design, Potential Impact, and Quality of the Idea.

These are intended evaluation and testing goals, not claims of completed verification or achieved judging results.
