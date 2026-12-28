import test from "node:test";
import assert from "node:assert/strict";

import { adaptManufacturerEvidence } from "../src/adapters/manufacturer.js";
import { validateEvidenceEnvelope } from "../src/validate.js";

const dataset = {
  role: "Manufacturer",
  organization: "DemoWorks Manufacturing",
  records: [
    {
      recordId: "CPSC-26-490",
      source: "CPSC Recall 26-490",
      provenance: "PUBLIC_PRIMARY_SOURCE",
      recordType: "public_recall_notice",
      synthetic: false,
      sourceDate: "2026-05-14",
      recallQuantity: 25235,
      productFamily: "Guidecraft Kitchen Helper Towers",
      itemNumbers: ["G97323", "G97324"],
      lotNumbers: ["C1022", "D1022"],
      itemLotMapping: "NOT_PUBLISHED_BY_CPSC",
      summary: "No item-to-lot pairing is published.",
    },
    {
      recordId: "SYN-MFG-001",
      provenance: "SYNTHETIC_DEMO_DATA",
      recordType: "demonstration_lot_register",
      synthetic: true,
      lotIdentifiers: ["C1022", "D1022"],
      productionQuantities: "UNKNOWN",
      itemNumberMapping: null,
      summary: "Synthetic demonstration index only.",
    },
  ],
};

test("creates separate envelopes for Manufacturer records", () => {
  const result = adaptManufacturerEvidence(dataset);

  assert.equal(result.length, 2);
  assert.equal(result[0].evidenceId, "CPSC-26-490");
  assert.equal(result[1].evidenceId, "SYN-MFG-001");
});

test("preserves public source provenance", () => {
  const [publicEvidence] = adaptManufacturerEvidence(dataset);

  assert.equal(publicEvidence.synthetic, false);
  assert.equal(publicEvidence.provenance, "PUBLIC_PRIMARY_SOURCE");
});

test("maps the source citation to contract sourceReference and preserves originalRecord", () => {
  const [publicEvidence] = adaptManufacturerEvidence(dataset);

  assert.equal(publicEvidence.sourceReference, "CPSC Recall 26-490");
  assert.equal(publicEvidence.originalRecord.source, "CPSC Recall 26-490");
});

test("does not invent item-to-lot relationships", () => {
  const [publicEvidence] = adaptManufacturerEvidence(dataset);

  assert.deepEqual(publicEvidence.relationships, []);
  assert.equal(publicEvidence.identifiers.itemNumbers.length, 2);
  assert.equal(publicEvidence.identifiers.lotIdentifiers.length, 2);
});

test("preserves recall quantity as a distinct quantity type", () => {
  const [publicEvidence] = adaptManufacturerEvidence(dataset);

  assert.equal(publicEvidence.quantities[0].quantityType, "recallQuantity");
  assert.equal(publicEvidence.quantities[0].value, 25235);
  assert.equal(publicEvidence.quantities[0].verificationStatus, "UNKNOWN");
});

test("preserves unknown synthetic production quantity", () => {
  const [, syntheticEvidence] = adaptManufacturerEvidence(dataset);

  assert.equal(syntheticEvidence.synthetic, true);
  assert.equal(syntheticEvidence.quantities[0].value, null);
  assert.equal(syntheticEvidence.quantities[0].quantityType, "productionQuantity");
});

test("all adapted envelopes pass structural validation", () => {
  const result = adaptManufacturerEvidence(dataset);

  for (const envelope of result) {
    assert.deepEqual(validateEvidenceEnvelope(envelope), {
      valid: true,
      errors: [],
    });
  }
});

test("rejects a dataset with the wrong partner role", () => {
  assert.throws(
    () => adaptManufacturerEvidence({ ...dataset, role: "Retailer" }),
    /Invalid Manufacturer evidence dataset/
  );
});

test("rejects malformed source item numbers without mutating the record", () => {
  const malformedDataset = structuredClone(dataset);
  malformedDataset.records[0].itemNumbers = "G97323";
  const before = structuredClone(malformedDataset);

  assert.throws(
    () => adaptManufacturerEvidence(malformedDataset),
    /identifiers\.itemNumbers must be an array/
  );
  assert.deepEqual(malformedDataset, before);
});
