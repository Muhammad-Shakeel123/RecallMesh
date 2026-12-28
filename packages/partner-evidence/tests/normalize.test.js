import test from "node:test";
import assert from "node:assert/strict";

import { normalizeEvidence } from "../src/normalize.js";

function validInput() {
  return {
    evidenceId: "EVID-001",
    organization: "Example Manufacturer",
    organizationRole: "Manufacturer",
    recordType: "public_recall_notice",
    provenance: "PUBLIC_PRIMARY_SOURCE",
    synthetic: false,
    identifiers: {
      productFamily: "Example Product",
      itemNumbers: ["ITEM-001"],
      lotIdentifiers: ["LOT-001"],
      shipmentReferences: [],
    },
    relationships: [],
    quantities: [],
    limitations: [],
    originalRecord: {
      recordId: "SOURCE-001",
    },
  };
}

test("creates a contract version 1.0 envelope", () => {
  const result = normalizeEvidence(validInput());

  assert.equal(result.contractVersion, "1.0");
  assert.equal(result.evidenceId, "EVID-001");
});

test("preserves original evidence fields", () => {
  const result = normalizeEvidence(validInput());

  assert.equal(result.organizationRole, "Manufacturer");
  assert.equal(result.provenance, "PUBLIC_PRIMARY_SOURCE");
  assert.equal(result.synthetic, false);
});

test("does not mutate the original input", () => {
  const input = validInput();
  const original = structuredClone(input);

  normalizeEvidence(input);

  assert.deepEqual(input, original);
});

test("rejects contradictory originalRecord metadata without rewriting it", () => {
  const input = validInput();
  input.originalRecord.provenance = "UNKNOWN";
  const original = structuredClone(input);

  assert.throws(
    () => normalizeEvidence(input),
    /originalRecord\.provenance must match/
  );
  assert.deepEqual(input, original);
});

test("creates independent copies of nested data", () => {
  const input = validInput();
  const result = normalizeEvidence(input);

  result.identifiers.itemNumbers.push("ITEM-002");

  assert.deepEqual(input.identifiers.itemNumbers, ["ITEM-001"]);
});

test("rejects missing required fields", () => {
  const input = validInput();
  delete input.provenance;

  assert.throws(
    () => normalizeEvidence(input),
    /Missing required input field: provenance/
  );
});

test("rejects malformed quantity collections", () => {
  const input = validInput();
  input.quantities = {};

  assert.throws(
    () => normalizeEvidence(input),
    /quantities must be an array/
  );
});