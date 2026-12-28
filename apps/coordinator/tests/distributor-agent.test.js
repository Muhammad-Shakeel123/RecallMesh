import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { prepareDistributorEvidenceReview } from "../src/agents/distributor-agent.js";

const dataset = JSON.parse(
  await readFile(
    new URL("../../distributor/site/data/evidence.json", import.meta.url),
    "utf8"
  )
);

test("Distributor Agent processes all supplied Distributor records", () => {
  const result = prepareDistributorEvidenceReview(dataset);

  assert.equal(result.partner.role, "Distributor");
  assert.equal(result.evidenceRecords.length, dataset.records.length);
  assert.ok(result.evidenceRecords.length > 0);
});

test("Distributor Agent preserves synthetic evidence provenance and limitations", () => {
  const result = prepareDistributorEvidenceReview(dataset);
  const evidenceText = JSON.stringify(result.evidenceRecords);

  assert.match(evidenceText, /SYNTHETIC/i);
  assert.match(evidenceText, /SYNTHETIC_EXAMPLE_ONLY/);
});

test("Distributor Agent routes evidence through human review", () => {
  const result = prepareDistributorEvidenceReview(dataset);

  assert.equal(result.incidentReview.workflowStatus, "HUMAN_REVIEW_REQUIRED");
  assert.equal(result.incidentReview.report.decisionStatus, "HUMAN_REVIEW_REQUIRED");
  assert.equal(result.evidenceReview.assessmentStatus, "HUMAN_REVIEW_REQUIRED");
});

test("Distributor Agent rejects a dataset with the wrong partner role", () => {
  const invalidDataset = {
    ...dataset,
    role: "Manufacturer",
  };

  assert.throws(
    () => prepareDistributorEvidenceReview(invalidDataset),
    TypeError
  );
});

test("Distributor Agent does not mutate the source dataset", () => {
  const original = structuredClone(dataset);

  prepareDistributorEvidenceReview(dataset);

  assert.deepEqual(dataset, original);
});
