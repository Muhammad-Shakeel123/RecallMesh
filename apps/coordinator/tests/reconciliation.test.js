import test from "node:test";
import assert from "node:assert/strict";
import { reconcileEvidence } from "../src/reconciliation.js";

function evidence(evidenceId, role, lotIdentifiers) {
  return {
    contractVersion: "1.0",
    evidenceId,
    organization: `${role} Demo`,
    organizationRole: role,
    recordType: "test_record",
    provenance: "SYNTHETIC_DEMO_DATA",
    synthetic: true,
    identifiers: {
      productFamily: "Test Product",
      itemNumbers: [],
      lotIdentifiers,
      shipmentReferences: [],
    },
    relationships: [],
    quantities: [],
    limitations: [],
    originalRecord: { evidenceId, lotIdentifiers },
  };
}

test("creates an unverified candidate for an exact cross-partner lot match", () => {
  const result = reconcileEvidence([
    evidence("MFG-1", "Manufacturer", ["LOT-100"]),
    evidence("DIST-1", "Distributor", ["LOT-100"]),
  ]);

  assert.equal(result.candidates.length, 1);

  const candidate = result.candidates[0];

  assert.equal(candidate.matchType, "exact_lot_identifier_match");
  assert.equal(candidate.identifierValue, "LOT-100");
  assert.equal(candidate.status, "UNVERIFIED");
  assert.deepEqual(candidate.evidenceIds, ["DIST-1", "MFG-1"]);
  assert.equal(candidate.basis, "EXACT_IDENTIFIER_MATCH");
});

test("does not create candidates between records of the same partner role", () => {
  const result = reconcileEvidence([
    evidence("DIST-1", "Distributor", ["LOT-100"]),
    evidence("DIST-2", "Distributor", ["LOT-100"]),
  ]);

  assert.equal(result.candidates.length, 0);
  assert.equal(result.unresolved.length, 2);
});

test("keeps unmatched lot identifiers unresolved", () => {
  const result = reconcileEvidence([
    evidence("MFG-1", "Manufacturer", ["LOT-100"]),
    evidence("RET-1", "Retailer", ["LOT-200"]),
  ]);

  assert.equal(result.candidates.length, 0);
  assert.equal(result.unresolved.length, 2);
});

test("rejects invalid evidence without stopping reconciliation", () => {
  const result = reconcileEvidence([
    evidence("MFG-1", "Manufacturer", ["LOT-100"]),
    { evidenceId: "INVALID-1" },
  ]);

  assert.equal(result.accepted, undefined);
  assert.equal(result.rejected.length, 1);
  assert.equal(result.rejected[0].evidenceId, "INVALID-1");
});

test("does not mutate input evidence", () => {
  const records = [
    evidence("MFG-1", "Manufacturer", ["LOT-100"]),
    evidence("DIST-1", "Distributor", ["LOT-100"]),
  ];

  const original = structuredClone(records);

  reconcileEvidence(records);

  assert.deepEqual(records, original);
});

test("creates distinct candidate IDs for different lot identifiers", () => {
  const result = reconcileEvidence([
    evidence("MFG-1", "Manufacturer", ["LOT-100", "LOT-200"]),
    evidence("DIST-1", "Distributor", ["LOT-100", "LOT-200"]),
  ]);

  assert.equal(result.candidates.length, 2);
  assert.notEqual(
    result.candidates[0].candidateId,
    result.candidates[1].candidateId
  );
});

test("rejects non-array input", () => {
  assert.throws(
    () => reconcileEvidence({}),
    /Evidence records must be an array/
  );
});

test("rejects all duplicate IDs before candidate generation", () => {
  const result = reconcileEvidence([
    evidence("DUPLICATE-001", "Manufacturer", ["LOT-100"]),
    evidence("DUPLICATE-001", "Distributor", ["LOT-100"]),
    evidence("RET-1", "Retailer", ["LOT-100"]),
  ]);

  assert.equal(result.rejected.length, 2);
  assert.equal(result.candidates.length, 0);
  assert.equal(result.unresolved.length, 1);

  assert.ok(result.rejected.every((item) =>
    item.errors.some((error) => error.includes("Duplicate evidenceId"))
  ));
});

test("rejects valid and invalid records sharing an ID and preserves validation errors", () => {
  const result = reconcileEvidence([
    evidence("DUPLICATE-002", "Manufacturer", ["LOT-200"]),
    { evidenceId: "DUPLICATE-002" },
    evidence("DIST-2", "Distributor", ["LOT-200"]),
  ]);

  assert.equal(result.rejected.length, 2);
  assert.equal(result.candidates.length, 0);
  assert.equal(result.unresolved.length, 1);

  const invalidDuplicate = result.rejected.find((item) =>
    item.evidenceId === "DUPLICATE-002" &&
    item.errors.some((error) => error.includes("Missing required field"))
  );

  assert.ok(invalidDuplicate);
  assert.ok(invalidDuplicate.errors.some((error) =>
    error.includes("Duplicate evidenceId")
  ));
  assert.ok(invalidDuplicate.errors.some((error) =>
    error.includes("Missing required field")
  ));
});