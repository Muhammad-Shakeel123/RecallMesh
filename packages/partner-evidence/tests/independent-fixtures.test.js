import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { adaptManufacturerEvidence } from "../src/adapters/manufacturer.js";
import { adaptDistributorEvidence } from "../src/adapters/distributor.js";
import { adaptRetailerEvidence } from "../src/adapters/retailer.js";
import { validateEvidenceEnvelope } from "../src/validate.js";

const loadFixture = (name) =>
  JSON.parse(
    readFileSync(new URL(`./fixtures/independent/${name}.json`, import.meta.url), "utf8")
  );

const manufacturer = loadFixture("manufacturer");
const distributor = loadFixture("distributor");
const retailer = loadFixture("retailer");

test("independent fixtures adapt into structurally valid envelopes", () => {
  const results = [
    ...adaptManufacturerEvidence(manufacturer),
    ...adaptDistributorEvidence(distributor),
    ...adaptRetailerEvidence(retailer),
  ];

  assert.equal(results.length, 3);

  for (const envelope of results) {
    assert.deepEqual(validateEvidenceEnvelope(envelope), {
      valid: true,
      errors: [],
    });
  }
});

test("all independent fixture records preserve synthetic provenance", () => {
  const results = [
    ...adaptManufacturerEvidence(manufacturer),
    ...adaptDistributorEvidence(distributor),
    ...adaptRetailerEvidence(retailer),
  ];

  for (const envelope of results) {
    assert.equal(envelope.synthetic, true);
    assert.equal(envelope.provenance, "SYNTHETIC_DEMO_DATA");
  }
});

test("manufacturer identifiers remain independent without inferred relationships", () => {
  const [envelope] = adaptManufacturerEvidence(manufacturer);

  assert.deepEqual(envelope.identifiers.itemNumbers, [
    "SYN-ITEM-001",
    "SYN-ITEM-002",
  ]);
  assert.deepEqual(envelope.identifiers.lotIdentifiers, ["SYN-LOT-001"]);
  assert.deepEqual(envelope.relationships, []);
});

test("unknown manufacturer production quantity remains null and UNKNOWN", () => {
  const [envelope] = adaptManufacturerEvidence(manufacturer);
  const quantity = envelope.quantities.find(
    (item) => item.quantityType === "productionQuantity"
  );

  assert.ok(quantity);
  assert.equal(quantity.value, null);
  assert.equal(quantity.verificationStatus, "UNKNOWN");
});

test("distributor shipment quantity retains its meaning and unverified status", () => {
  const [envelope] = adaptDistributorEvidence(distributor);
  const [quantity] = envelope.quantities;

  assert.equal(quantity.quantityType, "quantityShipped");
  assert.equal(quantity.value, 120);
  assert.equal(quantity.unit, "units");
  assert.equal(quantity.verificationStatus, "UNVERIFIED");
  assert.deepEqual(envelope.identifiers.lotIdentifiers, ["SYN-LOT-001"]);
  assert.deepEqual(envelope.identifiers.shipmentReferences, ["SYN-SHIP-001"]);
  assert.deepEqual(envelope.relationships, []);
});

test("retailer received, sold and held quantities remain separate", () => {
  const [envelope] = adaptRetailerEvidence(retailer);

  assert.deepEqual(
    envelope.quantities.map(({ quantityType, value, verificationStatus }) => ({
      quantityType,
      value,
      verificationStatus,
    })),
    [
      {
        quantityType: "quantityReceived",
        value: 120,
        verificationStatus: "UNVERIFIED",
      },
      {
        quantityType: "quantitySold",
        value: 35,
        verificationStatus: "UNVERIFIED",
      },
      {
        quantityType: "quantityHeld",
        value: 85,
        verificationStatus: "UNVERIFIED",
      },
    ]
  );
});

test("matching synthetic identifiers do not create verified relationships", () => {
  const envelopes = [
    ...adaptManufacturerEvidence(manufacturer),
    ...adaptDistributorEvidence(distributor),
    ...adaptRetailerEvidence(retailer),
  ];

  for (const envelope of envelopes) {
    assert.equal(envelope.relationships.some(
      (relationship) => relationship.status === "VERIFIED"
    ), false);
  }

  assert.deepEqual(
    envelopes[1].identifiers.lotIdentifiers,
    envelopes[2].identifiers.lotIdentifiers
  );
});

test("adapters do not mutate independently authored fixture datasets", () => {
  const inputs = [
    manufacturer,
    distributor,
    retailer,
  ];
  const before = structuredClone(inputs);

  adaptManufacturerEvidence(manufacturer);
  adaptDistributorEvidence(distributor);
  adaptRetailerEvidence(retailer);

  assert.deepEqual(inputs, before);
});
