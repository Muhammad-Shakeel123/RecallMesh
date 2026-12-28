import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  adaptManufacturerEvidence,
  adaptDistributorEvidence,
  adaptRetailerEvidence,
} from "@recallmesh/partner-evidence";

import { buildIncidentReport } from "../src/incident-report.js";

function loadDataset(path) {
  return JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
}

const records = [
  ...adaptManufacturerEvidence(loadDataset("../../manufacturer/site/data/evidence.json")),
  ...adaptDistributorEvidence(loadDataset("../../distributor/site/data/evidence.json")),
  ...adaptRetailerEvidence(loadDataset("../../retailer/site/data/evidence.json")),
];

test("builds an incident evidence report from all partner datasets", () => {
  const report = buildIncidentReport(records);

  assert.equal(report.reportType, "INCIDENT_EVIDENCE_REPORT");
  assert.equal(report.reportVersion, "1.0");
  assert.equal(report.decisionStatus, "HUMAN_REVIEW_REQUIRED");

  assert.deepEqual(report.summary.evidence, {
    received: 6,
    accepted: 6,
    rejected: 0,
  });

  assert.equal(report.summary.candidates, 10);
  assert.equal(report.summary.unresolved, 36);
  assert.equal(report.summary.rejected, 0);
});

test("groups report evidence by partner role", () => {
  const report = buildIncidentReport(records);

  assert.equal(report.partnerEvidence.Manufacturer.length, 2);
  assert.equal(report.partnerEvidence.Distributor.length, 2);
  assert.equal(report.partnerEvidence.Retailer.length, 2);
});

test("preserves unverified candidate status and evidence provenance", () => {
  const report = buildIncidentReport(records);

  assert.equal(report.candidateMatches.length, 10);

  for (const candidate of report.candidateMatches) {
    assert.equal(candidate.status, "UNVERIFIED");
    assert.equal(candidate.evidenceProvenance.length, 2);
  }
});

test("keeps rejected evidence separate from accepted partner evidence", () => {
  const invalid = { evidenceId: "INVALID-REPORT-001" };
  const report = buildIncidentReport([...records, invalid]);

  assert.equal(report.summary.evidence.received, 7);
  assert.equal(report.summary.evidence.accepted, 6);
  assert.equal(report.summary.evidence.rejected, 1);
  assert.equal(report.rejectedEvidence.length, 1);
  assert.equal(report.rejectedEvidence[0].evidenceId, "INVALID-REPORT-001");
});

test("includes explicit evidence and human-review limitations", () => {
  const report = buildIncidentReport(records);

  assert.ok(report.limitations.some((text) =>
    text.includes("not verified real-world relationships")
  ));

  assert.ok(report.limitations.some((text) =>
    text.includes("human reviewer")
  ));
});

test("does not mutate original evidence records", () => {
  const original = structuredClone(records);

  buildIncidentReport(records);

  assert.deepEqual(records, original);
});

test("rejects non-array input", () => {
  assert.throws(
    () => buildIncidentReport(null),
    TypeError
  );
});
