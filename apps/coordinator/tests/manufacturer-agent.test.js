import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import { prepareManufacturerEvidenceReview } from "../src/agents/manufacturer-agent.js";

const dataset = JSON.parse(
  await readFile(
    new URL("../../manufacturer/site/data/evidence.json", import.meta.url),
    "utf8"
  )
);

test("Manufacturer Agent processes all supplied Manufacturer records", () => {
  const result = prepareManufacturerEvidenceReview(structuredClone(dataset));

  assert.equal(result.partner.role, "Manufacturer");
  assert.equal(result.evidenceRecords.length, dataset.records.length);
  assert.ok(result.evidenceRecords.some(
    (record) => record.evidenceId === "CPSC-26-490"
  ));
});

test("Manufacturer Agent preserves CPSC item-to-lot limitations", () => {
  const result = prepareManufacturerEvidenceReview(structuredClone(dataset));
  const limitations = result.evidenceRecords.flatMap(
    (record) => record.limitations
  );

  assert.ok(limitations.some((item) => item.includes("CPSC does not publish an item-to-lot pairing")));
});

test("Manufacturer Agent routes evidence through human review", () => {
  const result = prepareManufacturerEvidenceReview(structuredClone(dataset));

  assert.equal(result.incidentReview.workflowStatus, "HUMAN_REVIEW_REQUIRED");
  assert.equal(result.evidenceReview.assessmentStatus, "HUMAN_REVIEW_REQUIRED");
});

test("Manufacturer Agent rejects a dataset with the wrong partner role", () => {
  const invalidDataset = structuredClone(dataset);
  invalidDataset.role = "Retailer";

  assert.throws(
    () => prepareManufacturerEvidenceReview(invalidDataset),
    /Invalid Manufacturer evidence dataset/
  );
});

test("Manufacturer Agent does not mutate the source dataset", () => {
  const input = structuredClone(dataset);
  const original = structuredClone(input);

  prepareManufacturerEvidenceReview(input);

  assert.deepEqual(input, original);
});
