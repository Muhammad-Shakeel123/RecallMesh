import test from "node:test";
import assert from "node:assert/strict";

import { classifyCollectionDuplicates } from "../src/collection-conflicts.js";

function record(evidenceId, extra = {}) {
  return {
    contractVersion: "1.0",
    evidenceId,
    organization: "Example",
    organizationRole: "Manufacturer",
    recordType: "public_recall_notice",
    provenance: "PUBLIC_PRIMARY_SOURCE",
    synthetic: false,
    identifiers: { productFamily: "Widget", itemNumbers: [], lotIdentifiers: ["LOT-1"], shipmentReferences: [] },
    relationships: [],
    quantities: [],
    limitations: [],
    originalRecord: { recordId: evidenceId, values: ["a", "b"] },
    ...extra,
  };
}

test("coalesces JCS-identical records only within the same partner", () => {
  const original = record("E-1");
  const reorderedKeys = Object.fromEntries(Object.entries(original).reverse());
  const entries = classifyCollectionDuplicates([
    { partnerId: "manufacturer", record: original },
    { partnerId: "manufacturer", record: reorderedKeys },
  ]);

  assert.equal(entries.eligibleRecords.length, 1);
  assert.equal(entries.eligibleRecords[0].record, original);
  assert.equal(entries.coalescedDuplicates[0].duplicateCount, 1);
  assert.equal(entries.conflictGroups.length, 0);
});

test("array order remains significant and conflicting same-partner originals stay visible", () => {
  const left = record("E-2");
  const right = record("E-2", { originalRecord: { recordId: "E-2", values: ["b", "a"] } });
  const result = classifyCollectionDuplicates([
    { partnerId: "manufacturer", record: left },
    { partnerId: "manufacturer", record: right },
  ]);

  assert.equal(result.eligibleRecords.length, 0);
  assert.equal(result.conflictGroups.length, 1);
  assert.equal(result.conflictGroups[0].kind, "SAME_PARTNER_CONFLICT");
  assert.deepEqual(result.conflictGroups[0].records.map((entry) => entry.record).sort((a, b) =>
    JSON.stringify(a).localeCompare(JSON.stringify(b))), [left, right].sort((a, b) =>
    JSON.stringify(a).localeCompare(JSON.stringify(b))));
});

test("cross-partner ID collisions are never coalesced, even for identical records", () => {
  const shared = record("E-3");
  const result = classifyCollectionDuplicates([
    { partnerId: "retailer", record: structuredClone(shared) },
    { partnerId: "manufacturer", record: shared },
  ]);

  assert.equal(result.eligibleRecords.length, 0);
  assert.equal(result.coalescedDuplicates.length, 0);
  assert.equal(result.conflictGroups[0].kind, "CROSS_PARTNER_ID_COLLISION");
  assert.deepEqual(result.conflictGroups[0].records.map((entry) => entry.partnerId), ["manufacturer", "retailer"]);
});

test("conflict IDs are deterministic and missing IDs remain unidentified without invention", () => {
  const entries = [
    { partnerId: "manufacturer", record: record("E-4", { originalRecord: { value: 1 } }) },
    { partnerId: "manufacturer", record: record("E-4", { originalRecord: { value: 2 } }) },
    { partnerId: "retailer", record: { ...record("unused"), evidenceId: null } },
  ];
  const first = classifyCollectionDuplicates(entries);
  const second = classifyCollectionDuplicates([...entries].reverse());

  assert.equal(first.conflictGroups[0].groupId, second.conflictGroups[0].groupId);
  assert.equal(first.unidentifiedRecords.length, 1);
  assert.equal(first.unidentifiedRecords[0].record.evidenceId, null);
  assert.equal(first.eligibleRecords.length, 0);
});
