import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { aggregateEvidence } from "../src/evidence-aggregation.js";
import {
  adaptManufacturerEvidence,
  adaptDistributorEvidence,
  adaptRetailerEvidence,
} from "@recallmesh/partner-evidence";

function loadDataset(path) {
  return JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
}

const records = [
  ...adaptManufacturerEvidence(loadDataset("../../manufacturer/site/data/evidence.json")),
  ...adaptDistributorEvidence(loadDataset("../../distributor/site/data/evidence.json")),
  ...adaptRetailerEvidence(loadDataset("../../retailer/site/data/evidence.json")),
];

test("groups all six valid records by partner role", () => {
  const result = aggregateEvidence(records);

  assert.equal(result.byRole.Manufacturer.length, 2);
  assert.equal(result.byRole.Distributor.length, 2);
  assert.equal(result.byRole.Retailer.length, 2);
  assert.deepEqual(result.totals, {
    received: 6,
    accepted: 6,
    rejected: 0,
  });
});

test("preserves original evidence records", () => {
  const original = structuredClone(records);

  aggregateEvidence(records);

  assert.deepEqual(records, original);
});

test("separates invalid evidence with validation errors", () => {
  const invalid = { evidenceId: "INVALID-001" };
  const result = aggregateEvidence([...records, invalid]);

  assert.equal(result.totals.received, 7);
  assert.equal(result.totals.accepted, 6);
  assert.equal(result.totals.rejected, 1);
  assert.equal(result.rejected[0].evidenceId, "INVALID-001");
  assert.ok(result.rejected[0].errors.length > 0);
});

test("rejects unsupported partner roles from aggregation", () => {
  const unsupported = {
    ...records[0],
    evidenceId: "UNSUPPORTED-001",
    organizationRole: "Unknown",
  };

  const result = aggregateEvidence([...records, unsupported]);

  assert.equal(result.totals.accepted, 6);
  assert.equal(result.totals.rejected, 1);
  assert.deepEqual(result.rejected[0].errors, [
    "organizationRole must be Manufacturer, Distributor or Retailer.",
  ]);
});

test("rejects non-array input", () => {
  assert.throws(
    () => aggregateEvidence(null),
    TypeError
  );
});

test("rejects every record sharing a duplicate evidence ID", () => {
  const first = structuredClone(records[0]);
  const second = structuredClone(records[1]);

  first.evidenceId = "DUPLICATE-001";
  second.evidenceId = "DUPLICATE-001";

  const result = aggregateEvidence([first, second]);

  assert.equal(result.totals.received, 2);
  assert.equal(result.totals.accepted, 0);
  assert.equal(result.totals.rejected, 2);

  assert.equal(result.byRole.Manufacturer.length, 0);
  assert.equal(result.byRole.Distributor.length, 0);
  assert.equal(result.byRole.Retailer.length, 0);

  assert.ok(result.rejected.every((item) =>
    item.errors.some((error) => error.includes("Duplicate evidenceId"))
  ));
});