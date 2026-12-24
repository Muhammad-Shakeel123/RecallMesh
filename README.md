# RecallMesh

Evidence-backed recall coordination across independent organizations.

## Project purpose

RecallMesh demonstrates how independent organizations can coordinate a product-recall incident using source-backed evidence, interoperable agents, deterministic reconciliation, and human review.

## Demonstration case

Guidecraft Kitchen Helper Towers — CPSC Recall 26-490.

## Architecture

Four independent websites:
1. RecallMesh Coordinator
2. DemoWorks Manufacturing
3. Northstar Demo Distribution
4. Maple Demo Retail

Five agents:
1. Incident Orchestrator
2. Evidence Analyst
3. Manufacturer Agent
4. Distributor Agent
5. Retailer Agent

## Safety boundaries

- Human decisions remain mandatory.
- No autonomous recall decisions.
- No real inventory mutations.
- No real notifications or regulatory filings.
- Local simulated receipt only, subject to human approval.
- Preserve unknown, incomplete, and conflicting evidence.
- Clearly label synthetic demonstration data.

## Reference repositories

Official upstream reference:
`../upstream/agentic-web`

RecallMesh application workspace:
This repository.

See `docs/INPUT_FREEZE.md` for approved baselines, constraints, and pending decisions.

## Original Master Plan context

The original Complete Project Master Plan describes five user groups:

- Product safety investigator — understands recall scope.
- Manufacturer incident team — identifies affected production batches.
- Distributor operations team — traces shipments and destinations.
- Retail compliance team — identifies remaining inventory.
- Incident coordinator — reconciles evidence and prepares an action plan.

### Original agent responsibilities

The original plan names the five agents as:

1. Incident Orchestrator — manages the investigation.
2. Evidence Analyst — reviews and reconciles evidence.
3. Production Records Agent — provides manufacturer lot evidence.
4. Shipment Records Agent — provides distributor movement evidence.
5. Inventory Records Agent — provides retailer stock and sales evidence.

The current project inventory uses the names Manufacturer Agent, Distributor Agent, and Retailer Agent for the final three roles. Their exact naming/mapping is recorded as an open documentation decision; the names are not silently treated as formally reconciled.

### Evidence and reconciliation principles

- Preserve source record identifiers, organization, product identifiers, lot/batch, quantities and units, source timestamps, retrieval timestamps, source revision, matching method, status, and explanation where available.
- The evidence schema remains a proposal pending formal approval.
- Deterministic code, not an LLM, decides identifier and batch matches.
- Preserve meaningful identifier characters and documented manufacturer cross-references.
- Keep produced, shipped, received, sold, returned, held, and unknown quantities distinct.
- Never silently alter source quantities or hide discrepancies.
- No matching record is not proof that a product is safe.

### Product experience

The original plan describes six principal screens:

1. Incident overview.
2. Organization discovery and consent.
3. Evidence collection.
4. Reconciliation workspace.
5. Incident report.
6. Human review and simulated action confirmation.

These are planning requirements, not claims that the screens have been implemented.

See `docs/INPUT_FREEZE.md` for the historical plan details, current roadmap distinction, pending decisions, and acceptance checklist.
