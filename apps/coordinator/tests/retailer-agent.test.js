import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { prepareRetailerEvidenceReview } from "../src/agents/retailer-agent.js";

const dataset = JSON.parse(
  await readFile(
    new URL("../../retailer/site/data/evidence.json", import.meta.url),
    "utf8"
  )
);

test("Retailer Agent processes all supplied Retailer records", () => {
  const result = prepareRetailerEvidenceReview(dataset);

  assert.equal(result.partner.role, "Retailer");
  assert.equal(result.evidenceRecords.length, dataset.records.length);
  assert.ok(result.evidenceRecords.length > 0);
});

test("Retailer Agent preserves received, sold and held quantities separately", () => {
  const result = prepareRetailerEvidenceReview(dataset);

  for (const record of result.evidenceRecords) {
    const original = dataset.records.find(
      (item) => item.recordId === record.evidenceId
    );

    assert.ok(original, `Missing source record for ${record.evidenceId}`);

    const quantities = Object.fromEntries(
      record.quantities.map((quantity) => [
        quantity.quantityType,
        quantity,
      ])
    );

    assert.equal(quantities.quantityReceived.value, original.quantityReceived ?? null);
    assert.equal(quantities.quantitySold.value, original.quantitySold ?? null);
    assert.equal(quantities.quantityHeld.value, original.quantityHeld ?? null);

    for (const quantity of Object.values(quantities)) {
      assert.equal(quantity.verificationStatus, "UNVERIFIED");
      assert.equal(quantity.provenance, "SYNTHETIC_DEMO_DATA");
    }
  }
});

test("Retailer Agent preserves synthetic provenance and lot-association limitations", () => {
  const result = prepareRetailerEvidenceReview(dataset);
  const evidenceText = JSON.stringify(result.evidenceRecords);

  assert.match(evidenceText, /SYNTHETIC/i);
  assert.match(evidenceText, /SYNTHETIC_UNVERIFIED_ASSOCIATION/);
});

test("Retailer Agent routes evidence through human review", () => {
  const result = prepareRetailerEvidenceReview(dataset);

  assert.equal(result.incidentReview.workflowStatus, "HUMAN_REVIEW_REQUIRED");
  assert.equal(result.incidentReview.report.decisionStatus, "HUMAN_REVIEW_REQUIRED");
  assert.equal(result.evidenceReview.assessmentStatus, "HUMAN_REVIEW_REQUIRED");
});

test("Retailer Agent rejects a dataset with the wrong partner role", () => {
  const invalidDataset = {
    ...dataset,
    role: "Distributor",
  };

  assert.throws(
    () => prepareRetailerEvidenceReview(invalidDataset),
    TypeError
  );
});

test("Retailer Agent does not mutate the source dataset", () => {
  const original = structuredClone(dataset);

  prepareRetailerEvidenceReview(dataset);

  assert.deepEqual(dataset, original);
});

