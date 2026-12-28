import test from "node:test";
import assert from "node:assert/strict";

import { validateEvidenceEnvelope } from "../src/validate.js";

function validEnvelope() {
  return {
    contractVersion: "1.0",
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

function validRelationship(overrides = {}) {
  return {
    relationshipId: "REL-001",
    relationshipType: "lot_associated_with_shipment",
    from: {
      identifierType: "lotIdentifier",
      identifierValue: "LOT-001",
      evidenceId: "EVID-001",
    },
    to: {
      identifierType: "shipmentReference",
      identifierValue: "SHIP-001",
      evidenceId: "EVID-002",
    },
    basis: "PUBLIC_PRIMARY_SOURCE",
    status: "VERIFIED",
    ...overrides,
  };
}

function validQuantity(overrides = {}) {
  return {
    quantityId: "QTY-001",
    quantityType: "quantityShipped",
    value: 10,
    unit: "units",
    state: "SHIPPED",
    evidenceId: "EVID-001",
    provenance: "PUBLIC_PRIMARY_SOURCE",
    verificationStatus: "VERIFIED",
    ...overrides,
  };
}

test("accepts a structurally valid evidence envelope", () => {
  const result = validateEvidenceEnvelope(validEnvelope());

  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
});

test("requires envelope fields to be own properties", () => {
  const envelope = Object.create(validEnvelope());

  const result = validateEvidenceEnvelope(envelope);

  assert.equal(result.valid, false);
  assert.ok(result.errors.includes("Missing required field: evidenceId"));
});

test("rejects originalRecord provenance or synthetic contradictions", () => {
  const contradictions = [
    { provenance: "UNKNOWN" },
    { synthetic: true },
  ];

  for (const originalRecord of contradictions) {
    const envelope = validEnvelope();
    envelope.originalRecord = originalRecord;

    const result = validateEvidenceEnvelope(envelope);

    assert.equal(result.valid, false);
    assert.ok(result.errors.some((error) =>
      error.startsWith("originalRecord.")
    ));
  }
});

test("accepts matching originalRecord provenance and synthetic values", () => {
  const envelope = validEnvelope();
  envelope.originalRecord = {
    provenance: envelope.provenance,
    synthetic: envelope.synthetic,
  };

  assert.deepEqual(validateEvidenceEnvelope(envelope), {
    valid: true,
    errors: [],
  });
});

test("rejects an unsupported contract version", () => {
  const envelope = validEnvelope();
  envelope.contractVersion = "2.0";

  const result = validateEvidenceEnvelope(envelope);

  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) =>
    error.includes("contractVersion")
  ));
});

test("rejects synthetic evidence with non-synthetic provenance", () => {
  const envelope = validEnvelope();
  envelope.synthetic = true;

  const result = validateEvidenceEnvelope(envelope);

  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) =>
    error.includes("SYNTHETIC_DEMO_DATA")
  ));
});

test("rejects invalid relationship status", () => {
  const envelope = validEnvelope();

  envelope.relationships.push({
    relationshipId: "REL-001",
    relationshipType: "shipment_to_destination",
    from: {
      identifierType: "shipmentReference",
      identifierValue: "SHIP-001",
      evidenceId: "EVID-001",
    },
    to: {
      identifierType: "destination",
      identifierValue: "DEST-001",
      evidenceId: "EVID-001",
    },
    basis: "Test relationship",
    status: "AUTOMATICALLY_VERIFIED",
    supportingEvidenceIds: [],
    limitations: [],
  });

  const result = validateEvidenceEnvelope(envelope);

  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) =>
    error.includes("status")
  ));
});

test("rejects negative quantity values", () => {
  const envelope = validEnvelope();

  envelope.quantities.push({
    quantityId: "QTY-001",
    quantityType: "quantityShipped",
    value: -5,
    unit: "units",
    state: "SHIPPED",
    associatedIdentifiers: {},
    evidenceId: "EVID-001",
    provenance: "PUBLIC_PRIMARY_SOURCE",
    verificationStatus: "UNVERIFIED",
    limitations: [],
  });

  const result = validateEvidenceEnvelope(envelope);

  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) =>
    error.includes("non-negative")
  ));
});

test("preserves unknown quantity as null rather than treating it as zero", () => {
  const envelope = validEnvelope();

  envelope.quantities.push({
    quantityId: "QTY-002",
    quantityType: "quantityHeld",
    value: null,
    unit: "units",
    state: "UNKNOWN",
    associatedIdentifiers: {},
    evidenceId: "EVID-001",
    provenance: "SYNTHETIC_DEMO_DATA",
    verificationStatus: "UNKNOWN",
    limitations: ["Quantity not established."],
  });

  const result = validateEvidenceEnvelope(envelope);

  assert.equal(result.valid, true);
});

test("rejects unsupported top-level provenance", () => {
  const envelope = validEnvelope();
  envelope.provenance = "PRIVATE_GUESS";

  const result = validateEvidenceEnvelope(envelope);

  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) =>
    error.includes("provenance must be")
  ));
});

test("accepts UNKNOWN top-level provenance", () => {
  const envelope = validEnvelope();
  envelope.provenance = "UNKNOWN";

  const result = validateEvidenceEnvelope(envelope);

  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
});

test("rejects unsupported quantity provenance", () => {
  const envelope = validEnvelope();
  envelope.quantities.push({
    quantityId: "QTY-BAD-PROVENANCE",
    quantityType: "quantityShipped",
    value: 10,
    unit: "units",
    state: "SHIPPED",
    associatedIdentifiers: {},
    evidenceId: "EVID-001",
    provenance: "MADE_UP_SOURCE",
    verificationStatus: "UNVERIFIED",
    limitations: [],
  });

  const result = validateEvidenceEnvelope(envelope);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) =>
    error.includes("quantities[0].provenance")
  ));
});

test("rejects unsupported relationship basis provenance", () => {
  const envelope = validEnvelope();
  envelope.relationships.push({
    relationshipId: "REL-BAD-BASIS",
    relationshipType: "lot_associated_with_shipment",
    from: {
      identifierType: "lotIdentifier",
      identifierValue: "LOT-001",
      evidenceId: "EVID-001",
    },
    to: {
      identifierType: "shipmentReference",
      identifierValue: "SHIP-001",
      evidenceId: "OTHER-EVIDENCE",
    },
    basis: "UNSUPPORTED_BASIS",
    status: "UNVERIFIED",
    supportingEvidenceIds: ["EVID-001", "OTHER-EVIDENCE"],
    limitations: [],
  });

  const result = validateEvidenceEnvelope(envelope);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) =>
    error.includes("relationships[0].basis")
  ));
});

test("rejects malformed supporting evidence IDs", () => {
  const envelope = validEnvelope();
  envelope.relationships.push({
    relationshipId: "REL-002",
    relationshipType: "lot_associated_with_shipment",
    from: {
      identifierType: "lotIdentifier",
      identifierValue: "LOT-001",
      evidenceId: "EVID-001",
    },
    to: {
      identifierType: "shipmentReference",
      identifierValue: "SHIP-001",
      evidenceId: "OTHER-EVIDENCE",
    },
    basis: "SYNTHETIC_DEMO_DATA",
    status: "UNVERIFIED",
    supportingEvidenceIds: ["EVID-001", null],
    limitations: [],
  });

  const result = validateEvidenceEnvelope(envelope);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) =>
    error.includes("supportingEvidenceIds[1]")
  ));
});

test("rejects non-string relationship limitations", () => {
  const envelope = validEnvelope();
  envelope.relationships.push({
    relationshipId: "REL-003",
    relationshipType: "lot_associated_with_shipment",
    from: {
      identifierType: "lotIdentifier",
      identifierValue: "LOT-001",
      evidenceId: "EVID-001",
    },
    to: {
      identifierType: "shipmentReference",
      identifierValue: "SHIP-001",
      evidenceId: "OTHER-EVIDENCE",
    },
    basis: "SYNTHETIC_DEMO_DATA",
    status: "UNVERIFIED",
    supportingEvidenceIds: [],
    limitations: [42],
  });

  const result = validateEvidenceEnvelope(envelope);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) =>
    error.includes("relationships[0].limitations[0]")
  ));
});

test("rejects invalid associated identifier values", () => {
  const envelope = validEnvelope();
  envelope.quantities.push({
    quantityId: "QTY-BAD-IDENTIFIER",
    quantityType: "quantityHeld",
    value: 5,
    unit: "units",
    state: "REPORTED",
    associatedIdentifiers: { lotIdentifier: 123 },
    evidenceId: "EVID-001",
    provenance: "PUBLIC_PRIMARY_SOURCE",
    verificationStatus: "UNKNOWN",
    limitations: [],
  });

  const result = validateEvidenceEnvelope(envelope);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) =>
    error.includes("associatedIdentifiers.lotIdentifier")
  ));
});

test("accepts productionQuantity as a distinct unknown quantity type", () => {
  const envelope = validEnvelope();
  envelope.provenance = "SYNTHETIC_DEMO_DATA";
  envelope.synthetic = true;

  envelope.quantities.push({
    quantityId: "QTY-PRODUCTION",
    quantityType: "productionQuantity",
    value: null,
    unit: "unspecified",
    state: "UNKNOWN",
    associatedIdentifiers: {},
    evidenceId: "EVID-001",
    provenance: "SYNTHETIC_DEMO_DATA",
    verificationStatus: "UNKNOWN",
    limitations: ["Production quantity is unknown."],
  });

  const result = validateEvidenceEnvelope(envelope);
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
});

test("rejects a public verified quantity inside a synthetic envelope", () => {
  const envelope = validEnvelope();
  envelope.provenance = "SYNTHETIC_DEMO_DATA";
  envelope.synthetic = true;
  envelope.quantities.push(validQuantity());

  const result = validateEvidenceEnvelope(envelope);

  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) =>
    error.includes("quantities[0].provenance cannot be PUBLIC_PRIMARY_SOURCE")
  ));
  assert.ok(result.errors.some((error) =>
    error.includes("quantities[0].verificationStatus cannot be VERIFIED")
  ));
});

test("rejects a public verified relationship inside a synthetic envelope", () => {
  const envelope = validEnvelope();
  envelope.provenance = "SYNTHETIC_DEMO_DATA";
  envelope.synthetic = true;
  envelope.relationships.push(validRelationship());

  const result = validateEvidenceEnvelope(envelope);

  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) =>
    error.includes("relationships[0].basis cannot be PUBLIC_PRIMARY_SOURCE")
  ));
  assert.ok(result.errors.some((error) =>
    error.includes("relationships[0].status cannot be VERIFIED")
  ));
});

test("rejects verified quantities and relationships with synthetic provenance", () => {
  const envelope = validEnvelope();
  envelope.provenance = "SYNTHETIC_DEMO_DATA";
  envelope.synthetic = true;
  envelope.quantities.push(validQuantity({
    provenance: "SYNTHETIC_DEMO_DATA",
  }));
  envelope.relationships.push(validRelationship({
    basis: "SYNTHETIC_DEMO_DATA",
  }));

  const result = validateEvidenceEnvelope(envelope);

  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) =>
    error.includes("quantities[0].verificationStatus cannot be VERIFIED")
  ));
  assert.ok(result.errors.some((error) =>
    error.includes("relationships[0].status cannot be VERIFIED")
  ));
});

test("accepts synthetic unverified quantities and relationships", () => {
  const envelope = validEnvelope();
  envelope.provenance = "SYNTHETIC_DEMO_DATA";
  envelope.synthetic = true;
  envelope.quantities.push(validQuantity({
    provenance: "SYNTHETIC_DEMO_DATA",
    verificationStatus: "UNVERIFIED",
  }));
  envelope.relationships.push(validRelationship({
    basis: "SYNTHETIC_DEMO_DATA",
    status: "UNVERIFIED",
  }));

  assert.deepEqual(validateEvidenceEnvelope(envelope), {
    valid: true,
    errors: [],
  });
});

test("accepts unknown envelope, quantity and relationship status", () => {
  const envelope = validEnvelope();
  envelope.provenance = "UNKNOWN";
  envelope.quantities.push(validQuantity({
    provenance: "UNKNOWN",
    verificationStatus: "UNKNOWN",
  }));
  envelope.relationships.push(validRelationship({
    basis: "UNKNOWN",
    status: "UNKNOWN",
  }));

  assert.deepEqual(validateEvidenceEnvelope(envelope), {
    valid: true,
    errors: [],
  });
});

test("rejects verified quantities and relationships in an UNKNOWN envelope", () => {
  const envelope = validEnvelope();
  envelope.provenance = "UNKNOWN";
  envelope.quantities.push(validQuantity());
  envelope.relationships.push(validRelationship());

  const result = validateEvidenceEnvelope(envelope);

  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) =>
    error.includes("quantities[0].verificationStatus cannot be VERIFIED")
  ));
  assert.ok(result.errors.some((error) =>
    error.includes("relationships[0].status cannot be VERIFIED")
  ));
});

test("accepts independently classified unverified evidence in an UNKNOWN envelope", () => {
  const envelope = validEnvelope();
  envelope.provenance = "UNKNOWN";
  envelope.quantities.push(validQuantity({
    verificationStatus: "UNVERIFIED",
  }));
  envelope.relationships.push(validRelationship({
    status: "UNVERIFIED",
  }));

  assert.deepEqual(validateEvidenceEnvelope(envelope), {
    valid: true,
    errors: [],
  });
});

test("accepts public primary-source quantities and relationships marked verified", () => {
  const envelope = validEnvelope();
  envelope.quantities.push(validQuantity());
  envelope.relationships.push(validRelationship());

  assert.deepEqual(validateEvidenceEnvelope(envelope), {
    valid: true,
    errors: [],
  });
});

test("accepts omitted optional identifier members", () => {
  const envelope = validEnvelope();
  envelope.identifiers = {};

  assert.deepEqual(validateEvidenceEnvelope(envelope), {
    valid: true,
    errors: [],
  });

  for (const field of [
    "productFamily",
    "itemNumbers",
    "lotIdentifiers",
    "shipmentReferences",
  ]) {
    const envelope = validEnvelope();
    delete envelope.identifiers[field];

    const result = validateEvidenceEnvelope(envelope);

    assert.equal(result.valid, true, field);
  }
});

test("accepts null product family and empty optional identifier arrays", () => {
  const envelope = validEnvelope();
  envelope.identifiers = {
    productFamily: null,
    itemNumbers: [],
    lotIdentifiers: [],
    shipmentReferences: [],
  };

  assert.deepEqual(validateEvidenceEnvelope(envelope), {
    valid: true,
    errors: [],
  });
});

test("rejects non-string and empty identifier values", () => {
  const invalidIdentifiers = [
    { productFamily: 42, itemNumbers: [], lotIdentifiers: [], shipmentReferences: [] },
    { productFamily: null, itemNumbers: [42], lotIdentifiers: [], shipmentReferences: [] },
    { productFamily: null, itemNumbers: [], lotIdentifiers: [""], shipmentReferences: [] },
    { productFamily: null, itemNumbers: [], lotIdentifiers: [], shipmentReferences: [null] },
  ];

  for (const identifiers of invalidIdentifiers) {
    const envelope = validEnvelope();
    envelope.identifiers = identifiers;

    assert.equal(validateEvidenceEnvelope(envelope).valid, false);
  }
});

test("rejects sparse identifier arrays and malformed unknown identifier members", () => {
  const sparseIdentifiers = validEnvelope();
  sparseIdentifiers.identifiers.itemNumbers = Array(1);
  assert.equal(validateEvidenceEnvelope(sparseIdentifiers).valid, false);

  const invalidUnknownIdentifier = validEnvelope();
  invalidUnknownIdentifier.identifiers.otherIds = ["OTHER-001", 42];
  assert.equal(validateEvidenceEnvelope(invalidUnknownIdentifier).valid, false);

  const validUnknownIdentifier = validEnvelope();
  validUnknownIdentifier.identifiers.otherIds = ["OTHER-001"];
  validUnknownIdentifier.identifiers.additionalIds = [];
  assert.deepEqual(validateEvidenceEnvelope(validUnknownIdentifier), {
    valid: true,
    errors: [],
  });
});
