import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { prepareIncidentReviewWorkflow } from "../src/workflows/incident-review-workflow.js";

const base = "apps";

const datasets = {
  manufacturer: JSON.parse(fs.readFileSync(`${base}/manufacturer/site/data/evidence.json`, "utf8")),
  distributor: JSON.parse(fs.readFileSync(`${base}/distributor/site/data/evidence.json`, "utf8")),
  retailer: JSON.parse(fs.readFileSync(`${base}/retailer/site/data/evidence.json`, "utf8")),
};

test("Workflow prepares a unified review from all three partners", () => {
  const result = prepareIncidentReviewWorkflow(datasets);

  assert.equal(result.workflowType, "MULTI_PARTNER_INCIDENT_REVIEW");
  assert.equal(result.workflowVersion, "1.0");
  assert.equal(result.partnerCount, 3);
  assert.equal(result.evidenceCount, 6);
  assert.equal(result.evidenceRecords.length, 6);
});

test("Workflow preserves human-review status", () => {
  const result = prepareIncidentReviewWorkflow(datasets);

  assert.equal(result.workflowStatus, "HUMAN_REVIEW_REQUIRED");
  assert.equal(result.incidentReview.workflowStatus, "HUMAN_REVIEW_REQUIRED");
  assert.equal(result.evidenceReview.assessmentStatus, "HUMAN_REVIEW_REQUIRED");
});

test("Workflow preserves partner roles", () => {
  const result = prepareIncidentReviewWorkflow(datasets);

  assert.deepEqual(
    [...new Set(result.evidenceRecords.map((record) => record.organizationRole))].sort(),
    ["Distributor", "Manufacturer", "Retailer"]
  );
});

test("Workflow rejects missing partner datasets", () => {
  assert.throws(
    () => prepareIncidentReviewWorkflow({ manufacturer: datasets.manufacturer }),
    /valid Distributor dataset is required/
  );
});

test("Workflow does not mutate source datasets", () => {
  const before = structuredClone(datasets);

  prepareIncidentReviewWorkflow(datasets);

  assert.deepEqual(datasets, before);
});


test("Workflow rejects a non-object datasets input", () => {
  assert.throws(
    () => prepareIncidentReviewWorkflow(null),
    /valid partner datasets object/
  );
});

test("Workflow rejects an empty partner evidence list", () => {
  const invalid = structuredClone(datasets);
  invalid.distributor.records = [];

  assert.throws(
    () => prepareIncidentReviewWorkflow(invalid),
    /Distributor dataset must contain at least one evidence record/
  );
});

test("Workflow rejects a malformed partner record", () => {
  const invalid = structuredClone(datasets);
  invalid.retailer.records[0] = null;

  assert.throws(
    () => prepareIncidentReviewWorkflow(invalid),
    /Retailer dataset contains a malformed evidence record/
  );
});

test("Workflow rejects a partner role mismatch at its input boundary", () => {
  const invalid = structuredClone(datasets);
  invalid.manufacturer.role = "Retailer";

  assert.throws(
    () => prepareIncidentReviewWorkflow(invalid),
    /Manufacturer dataset must have role/
  );
});


test("Workflow exposes the decision-engine review for all six partner records", () => {
  const result = prepareIncidentReviewWorkflow(datasets);

  assert.equal(result.decisionReview.engineVersion, "1.0.0");
  assert.equal(result.decisionReview.decisionStatus, "HUMAN_REVIEW_REQUIRED");
  assert.equal(result.decisionReview.evidenceCount, 6);
  assert.equal(result.decisionReview.validEvidenceCount, 6);
  assert.equal(result.decisionReview.invalidEvidenceCount, 0);
  assert.equal(result.decisionReview.hasErrors, false);
});

test("Workflow decision review flags synthetic evidence", () => {
  const result = prepareIncidentReviewWorkflow(datasets);

  assert.ok(
    result.decisionReview.findings.some(
      (finding) => finding.code === "SYNTHETIC_EVIDENCE"
    )
  );
});

test("Workflow keeps reconciliation candidates separate and unverified", () => {
  const result = prepareIncidentReviewWorkflow(datasets);

  assert.equal(result.evidenceReview.candidateMatches.length, 10);

  for (const candidate of result.evidenceReview.candidateMatches) {
    assert.equal(candidate.status, "UNVERIFIED");
  }

  assert.equal(result.decisionReview.decisionStatus, "HUMAN_REVIEW_REQUIRED");
});

test("Workflow does not invent relationships absent from partner evidence", () => {
  const result = prepareIncidentReviewWorkflow(datasets);

  assert.equal(result.decisionReview.decisionStatus, "HUMAN_REVIEW_REQUIRED");

  assert.equal(
    result.decisionReview.findings.some(
      (finding) => finding.code === "RELATIONSHIP_UNVERIFIED"
    ),
    false
  );
});
