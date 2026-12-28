import test from "node:test";
import assert from "node:assert/strict";

import { adaptDistributorEvidence } from "../src/adapters/distributor.js";
import { validateEvidenceEnvelope } from "../src/validate.js";

const dataset = {
  role: "Distributor",
  organization: "Northstar Demo Distribution",
  records: [
    {
      recordId: "SYN-DIST-001",
      provenance: "SYNTHETIC_DEMO_DATA",
      recordType: "demonstration_shipment",
      synthetic: true,
      lotIdentifier: "C1022",
      shipmentReference: "SYN-SHIP-001",
      destination: "Synthetic Demo Retail Location A",
      quantity: 120,
      quantityUnit: "units",
      quantityState: "SHIPPED",
      movementStatus: "SYNTHETIC_EXAMPLE_ONLY",
      productFamily: "Guidecraft Kitchen Helper Towers",
      summary: "Invented demonstration shipment.",
    },
    {
      recordId: "SYN-DIST-002",
      provenance: "SYNTHETIC_DEMO_DATA",
      recordType: "demonstration_shipment",
      synthetic: true,
      lotIdentifier: "A1023",
      shipmentReference: "SYN-SHIP-002",
      destination: "Synthetic Demo Retail Location B",
      quantity: 75,
      quantityUnit: "units",
      quantityState: "SHIPPED",
      movementStatus: "SYNTHETIC_EXAMPLE_ONLY",
      productFamily: "Guidecraft Kitchen Helper Towers",
      summary: "Invented demonstration shipment.",
    },
  ],
};

test("creates separate envelopes for Distributor records", () => {
  const result = adaptDistributorEvidence(dataset);

  assert.equal(result.length, 2);
  assert.equal(result[0].evidenceId, "SYN-DIST-001");
  assert.equal(result[1].evidenceId, "SYN-DIST-002");
});

test("preserves synthetic provenance", () => {
  const result = adaptDistributorEvidence(dataset);

  for (const envelope of result) {
    assert.equal(envelope.synthetic, true);
    assert.equal(envelope.provenance, "SYNTHETIC_DEMO_DATA");
  }
});

test("maps quantity to quantityShipped without changing its value", () => {
  const result = adaptDistributorEvidence(dataset);

  assert.equal(result[0].quantities[0].quantityType, "quantityShipped");
  assert.equal(result[0].quantities[0].value, 120);
  assert.equal(result[0].quantities[0].unit, "units");
  assert.equal(result[0].quantities[0].state, "SHIPPED");
});

test("does not invent verified shipment relationships", () => {
  const result = adaptDistributorEvidence(dataset);

  for (const envelope of result) {
    assert.deepEqual(envelope.relationships, []);
    assert.equal(
      envelope.quantities[0].verificationStatus,
      "UNVERIFIED"
    );
  }
});

test("preserves lot and shipment identifiers", () => {
  const [envelope] = adaptDistributorEvidence(dataset);

  assert.deepEqual(envelope.identifiers.lotIdentifiers, ["C1022"]);
  assert.deepEqual(
    envelope.identifiers.shipmentReferences,
    ["SYN-SHIP-001"]
  );
});

test("all adapted envelopes pass structural validation", () => {
  const result = adaptDistributorEvidence(dataset);

  for (const envelope of result) {
    assert.deepEqual(validateEvidenceEnvelope(envelope), {
      valid: true,
      errors: [],
    });
  }
});

test("rejects a dataset with the wrong partner role", () => {
  assert.throws(
    () => adaptDistributorEvidence({ ...dataset, role: "Manufacturer" }),
    /Invalid Distributor evidence dataset/
  );
});

test("rejects malformed source lot identifiers instead of omitting them", () => {
  const malformedDataset = structuredClone(dataset);
  malformedDataset.records[0].lotIdentifier = 123;

  assert.throws(
    () => adaptDistributorEvidence(malformedDataset),
    /identifiers\.lotIdentifiers\[0\] must be a non-empty string/
  );
});