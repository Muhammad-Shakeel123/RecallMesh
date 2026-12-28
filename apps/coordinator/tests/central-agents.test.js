import test from "node:test";
import assert from "node:assert/strict";

import { prepareIncidentReview } from "../src/agents/incident-orchestrator.js";
import { prepareEvidenceReview } from "../src/agents/evidence-analyst.js";
import { buildIncidentReport } from "../src/incident-report.js";

test("Incident Orchestrator prepares a human-review incident package", () => {
  const result = prepareIncidentReview([]);

  assert.equal(result.workflowStatus, "HUMAN_REVIEW_REQUIRED");
  assert.equal(result.report.reportType, "INCIDENT_EVIDENCE_REPORT");
  assert.equal(result.report.decisionStatus, "HUMAN_REVIEW_REQUIRED");
});

test("Evidence Analyst prepares a review from a valid incident report", () => {
  const report = buildIncidentReport([]);
  const result = prepareEvidenceReview(report);

  assert.equal(result.assessmentStatus, "HUMAN_REVIEW_REQUIRED");
  assert.deepEqual(result.summary, report.summary);
  assert.deepEqual(result.candidateMatches, []);
  assert.deepEqual(result.unresolvedEvidence, []);
  assert.deepEqual(result.rejectedEvidence, []);
});

test("Evidence Analyst preserves candidate and unresolved evidence", () => {
  const report = {
    reportType: "INCIDENT_EVIDENCE_REPORT",
    summary: { evidence: {}, candidates: 1, unresolved: 1, rejected: 0 },
    candidateMatches: [{ candidateId: "CAND-001", status: "UNVERIFIED" }],
    unresolvedEvidence: [{ identifierValue: "LOT-001" }],
    rejectedEvidence: [],
    limitations: ["Human review required."],
  };

  const result = prepareEvidenceReview(report);

  assert.equal(result.candidateMatches[0].status, "UNVERIFIED");
  assert.equal(result.unresolvedEvidence[0].identifierValue, "LOT-001");
});

test("Evidence Analyst rejects invalid reports", () => {
  assert.throws(
    () => prepareEvidenceReview(null),
    /valid incident evidence report/i
  );

  assert.throws(
    () => prepareEvidenceReview({ reportType: "OTHER" }),
    /valid incident evidence report/i
  );
});

test("Agent preparation does not mutate original evidence", () => {
  const records = [];
  const original = structuredClone(records);

  prepareIncidentReview(records);

  assert.deepEqual(records, original);
});
