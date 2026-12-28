import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { adaptManufacturerEvidence } from "../src/adapters/manufacturer.js";
import { adaptDistributorEvidence } from "../src/adapters/distributor.js";
import { adaptRetailerEvidence } from "../src/adapters/retailer.js";
import { validateEvidenceEnvelope } from "../src/validate.js";

function loadDataset(path) {
  return JSON.parse(
    readFileSync(new URL(path, import.meta.url), "utf8")
  );
}

const manufacturer = adaptManufacturerEvidence(
  loadDataset("../../../apps/manufacturer/site/data/evidence.json")
);

const distributor = adaptDistributorEvidence(
  loadDataset("../../../apps/distributor/site/data/evidence.json")
);

const retailer = adaptRetailerEvidence(
  loadDataset("../../../apps/retailer/site/data/evidence.json")
);

test("loads all original Manufacturer records", () => {
  assert.equal(manufacturer.length, 2);
  assert.equal(manufacturer[0].evidenceId, "CPSC-26-490");
  assert.equal(manufacturer[1].evidenceId, "SYN-MFG-001");
});

test("preserves actual CPSC item and lot identifiers", () => {
  const evidence = manufacturer[0];

  assert.equal(evidence.identifiers.itemNumbers.length, 13);
  assert.equal(evidence.identifiers.lotIdentifiers.length, 20);
  assert.deepEqual(evidence.relationships, []);
});

test("preserves actual Manufacturer provenance and unknown production quantity", () => {
  assert.equal(manufacturer[0].provenance, "PUBLIC_PRIMARY_SOURCE");
  assert.equal(manufacturer[1].synthetic, true);
  assert.equal(manufacturer[1].quantities[0].value, null);
});

test("loads all original Distributor records as synthetic", () => {
  assert.equal(distributor.length, 2);

  for (const evidence of distributor) {
    assert.equal(evidence.synthetic, true);
    assert.equal(evidence.provenance, "SYNTHETIC_DEMO_DATA");
    assert.deepEqual(evidence.relationships, []);
  }
});

test("preserves actual Distributor quantities", () => {
  assert.equal(distributor[0].quantities[0].value, 120);
  assert.equal(distributor[1].quantities[0].value, 75);
});

test("loads all original Retailer records", () => {
  assert.equal(retailer.length, 2);

  for (const evidence of retailer) {
    assert.equal(evidence.synthetic, true);
    assert.equal(evidence.quantities.length, 3);
    assert.deepEqual(evidence.relationships, []);
  }
});

test("preserves all actual Retailer quantity distinctions", () => {
  assert.deepEqual(
    retailer[0].quantities.map((quantity) => [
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

test("every envelope from all three real datasets passes validation", () => {
  const allEvidence = [
    ...manufacturer,
    ...distributor,
    ...retailer,
  ];

  assert.equal(allEvidence.length, 6);

  for (const evidence of allEvidence) {
    assert.deepEqual(validateEvidenceEnvelope(evidence), {
      valid: true,
      errors: [],
    });
  }
});