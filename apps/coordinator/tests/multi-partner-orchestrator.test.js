import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { prepareMultiPartnerEvidenceReview } from "../src/agents/multi-partner-orchestrator.js";

async function loadDataset(path) {
  return JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));
}

const datasets = {
  manufacturer: await loadDataset("../../manufacturer/site/data/evidence.json"),
  distributor: await loadDataset("../../distributor/site/data/evidence.json"),
  retailer: await loadDataset("../../retailer/site/data/evidence.json"),
};

test("Multi-Partner Orchestrator processes all three partner datasets", () => {
  const result = prepareMultiPartnerEvidenceReview(datasets);

  assert.equal(result.partnerCount, 3);
  assert.equal(result.evidenceRecords.length, 6);
  assert.equal(result.incidentReview.report.summary.evidence.received, 6);
});

test("Multi-Partner Orchestrator preserves all partner roles", () => {
  const result = prepareMultiPartnerEvidenceReview(datasets);

  const roles = new Set(
    result.evidenceRecords.map((record) => record.organizationRole)
  );

  assert.deepEqual([...roles].sort(), [
    "Distributor",
    "Manufacturer",
    "Retailer",
  ]);
});

test("Multi-Partner Orchestrator preserves provenance and limitations", () => {
  const result = prepareMultiPartnerEvidenceReview(datasets);
  const records = result.evidenceRecords;

  assert.ok(records.some((record) => record.provenance === "PUBLIC_PRIMARY_SOURCE"));
  assert.ok(records.some((record) => record.provenance === "SYNTHETIC_DEMO_DATA"));

  assert.ok(
    records.every((record) => Array.isArray(record.limitations))
  );
});

test("Multi-Partner Orchestrator requires human review", () => {
  const result = prepareMultiPartnerEvidenceReview(datasets);

  assert.equal(result.incidentReview.workflowStatus, "HUMAN_REVIEW_REQUIRED");
  assert.equal(result.incidentReview.report.decisionStatus, "HUMAN_REVIEW_REQUIRED");
  assert.equal(result.evidenceReview.assessmentStatus, "HUMAN_REVIEW_REQUIRED");
});

test("Multi-Partner Orchestrator rejects missing partner datasets", () => {
  assert.throws(
    () => prepareMultiPartnerEvidenceReview({
      manufacturer: datasets.manufacturer,
      distributor: datasets.distributor,
    }),
    TypeError
  );
});

test("Multi-Partner Orchestrator rejects a dataset with the wrong role", () => {
  const invalidDatasets = {
    ...datasets,
    retailer: {
      ...datasets.retailer,
      role: "Distributor",
    },
  };

  assert.throws(
    () => prepareMultiPartnerEvidenceReview(invalidDatasets),
    TypeError
  );
});

test("Multi-Partner Orchestrator does not mutate source datasets", () => {
  const original = structuredClone(datasets);

  prepareMultiPartnerEvidenceReview(datasets);

  assert.deepEqual(datasets, original);
});

