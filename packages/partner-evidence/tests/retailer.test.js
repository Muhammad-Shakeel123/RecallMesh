import test from "node:test";
import assert from "node:assert/strict";

import { adaptRetailerEvidence } from "../src/adapters/retailer.js";
import { validateEvidenceEnvelope } from "../src/validate.js";

const dataset = {
  role: "Retailer",
  organization: "Maple Demo Retail",
  records: [
    {
      recordId: "SYN-RET-001",
      summary: "Synthetic retailer demonstration record.",
      quantitySold: 30,
      lotReferenceStatus: "SYNTHETIC_UNVERIFIED_ASSOCIATION",
      lotIdentifier: "C1022",
      quantityHeld: 90,
      synthetic: true,
      shipmentReference: "SYN-SHIP-001",
      quantityUnit: "units",
      provenance: "SYNTHETIC_DEMO_DATA",
      recordType: "retail_inventory_demo",
      quantityReceived: 120,
    },
    {
      recordId: "SYN-RET-002",
      summary: "Synthetic retailer demonstration record.",
      quantitySold: 20,
      lotReferenceStatus: "SYNTHETIC_UNVERIFIED_ASSOCIATION",
      lotIdentifier: "A1023",
      quantityHeld: 55,
      synthetic: true,
      shipmentReference: "SYN-SHIP-002",
      quantityUnit: "units",
      provenance: "SYNTHETIC_DEMO_DATA",
      recordType: "retail_inventory_demo",
      quantityReceived: 75,
    },
  ],
};

test("creates separate envelopes for Retailer records", () => {
  const result = adaptRetailerEvidence(dataset);

  assert.equal(result.length, 2);
  assert.equal(result[0].evidenceId, "SYN-RET-001");
  assert.equal(result[1].evidenceId, "SYN-RET-002");
});

test("preserves synthetic provenance", () => {
  const result = adaptRetailerEvidence(dataset);

  for (const envelope of result) {
    assert.equal(envelope.synthetic, true);
    assert.equal(envelope.provenance, "SYNTHETIC_DEMO_DATA");
  }
});

test("preserves received, sold and held quantities separately", () => {
  const [envelope] = adaptRetailerEvidence(dataset);

  assert.deepEqual(
    envelope.quantities.map((quantity) => [
      quantity.quantityType,
      quantity.value,
    ]),
    [
      ["quantityReceived", 120],
      ["quantitySold", 30],
      ["quantityHeld", 90],
    ]
  );
});

test("keeps all synthetic quantity verification unverified", () => {
  const result = adaptRetailerEvidence(dataset);

  for (const envelope of result) {
    for (const quantity of envelope.quantities) {
      assert.equal(quantity.verificationStatus, "UNVERIFIED");
    }
  }
});

test("does not invent verified lot or shipment relationships", () => {
  const [envelope] = adaptRetailerEvidence(dataset);

  assert.deepEqual(envelope.relationships, []);
  assert.deepEqual(envelope.identifiers.lotIdentifiers, ["C1022"]);
  assert.deepEqual(
    envelope.identifiers.shipmentReferences,
    ["SYN-SHIP-001"]
  );
});

test("all adapted envelopes pass structural validation", () => {
  const result = adaptRetailerEvidence(dataset);

  for (const envelope of result) {
    assert.deepEqual(validateEvidenceEnvelope(envelope), {
      valid: true,
      errors: [],
    });
  }
});

test("rejects a dataset with the wrong partner role", () => {
  assert.throws(
    () => adaptRetailerEvidence({ ...dataset, role: "Distributor" }),
    /Invalid Retailer evidence dataset/
  );
});

test("rejects malformed source shipment references instead of omitting them", () => {
  const malformedDataset = structuredClone(dataset);
  malformedDataset.records[0].shipmentReference = 42;

  assert.throws(
    () => adaptRetailerEvidence(malformedDataset),
    /identifiers\.shipmentReferences\[0\] must be a non-empty string/
  );
});