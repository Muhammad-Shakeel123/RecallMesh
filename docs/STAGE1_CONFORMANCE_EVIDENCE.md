# Stage 1 Conformance Evidence Record

**Status:** SCRIPTED CONFORMANCE — PASS (3/3 LOCAL STAGING PORTALS)  
**Checker:** Cognizant Agentic Web `check_site.mjs`  
**Checker version:** 1.0.0  
**Chrome:** 159.0.8154.113  
**Execution mode:** `--local-site --scripted-only`  
**Scope:** Local staging only; no public deployment verification.

## 1. Results

| Portal | Local staging URL | Result | Checked at |
|---|---|---|---|
| Manufacturer | `http://127.0.0.1:8891/` | PASS | 2026-12-26T23:09:44.423Z |
| Distributor | `http://127.0.0.1:8892/` | PASS | Exact timestamp not retained in shared output |
| Retailer | `http://127.0.0.1:8893/` | PASS | 2026-12-26T23:11:05.935Z |

All three checker summaries reported that the files and page met the Stage 1 criteria under scripted testing.

## 2. Verified checks

Across all three portals:

- S1: Agent manifest discoverable.
- M1–M5: Manifest structure, CORS, network declaration, router and peer policy accepted.
- L1: Public links JSON readable.
- N1–N12: Network file readable and parseable; front agent, instructions and tool references accepted.
- F1: Checker found no API key in the three files it inspected.
- R1: Reference runtime loaded the network and started at its front agent.
- P1: Scripted page interaction completed; five model requests were simulated and the requested tool executed.
- P3: Grounded evidence retrieval capability was offered, called and returned a result.
- P5: No partner contact was configured for this test.
- P6: The check's visitor key was sent only to the configured model router, `api.otari.ai`.

## 3. Informational findings and limitations

- S2: Local testing used HTTP. Published sites must use HTTPS.
- P2: Real model request was skipped because `--scripted-only` was used. Real model acceptance remains unverified.
- P4: No callable action was marked irreversible, so the checker had no irreversible-action confirmation to test.
- Each portal exposes one agent. The checker notes that Stage 1 accepts one agent, although the broader specification asks for a two-agent network.
- The checker used the reference runtime's layout and a scripted model substitute.
- F1 inspected only three files per portal; it is not a comprehensive secret audit.
- Local staging results do not establish public hosting, public HTTPS, or public deployment conformance.

## 4. Safety and deployment boundary

This record documents local staging checks only.

No public deployment, live model request, repository commit, push, or production change is authorized or implied by this result.

Partner peer policy remains closed. No partner access or cross-site delegation is claimed.

## 5. Overall assessment

**Local scripted Stage 1 conformance: PASS — 3/3 portals.**

**Public release readiness: NOT CLEARED.**

Remaining verification includes public HTTPS and hosting checks, plus a real-model test when a fresh key is configured directly in the browser. Never place API keys in this document, chat, logs, or repository.

---

*Evidence record based on the checker outputs captured on 2026-12-26. Preserve the original JSON reports separately if available.*