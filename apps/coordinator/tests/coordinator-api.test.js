import test from "node:test";
import assert from "node:assert/strict";

import {
  intakeEvidence,
  aggregateEvidence,
  reconcileEvidence,
  buildIncidentReport,
} from "@recallmesh/coordinator";

test("Coordinator exposes all supported public API functions", () => {
  assert.equal(typeof intakeEvidence, "function");
  assert.equal(typeof aggregateEvidence, "function");
  assert.equal(typeof reconcileEvidence, "function");
  assert.equal(typeof buildIncidentReport, "function");
});

test("public API builds a human-review incident report", () => {
  const report = buildIncidentReport([]);

  assert.equal(report.reportType, "INCIDENT_EVIDENCE_REPORT");
  assert.equal(report.decisionStatus, "HUMAN_REVIEW_REQUIRED");
  assert.deepEqual(report.summary.evidence, {
    received: 0,
    accepted: 0,
    rejected: 0,
  });
  assert.equal(report.candidateMatches.length, 0);
  assert.equal(report.unresolvedEvidence.length, 0);
});
