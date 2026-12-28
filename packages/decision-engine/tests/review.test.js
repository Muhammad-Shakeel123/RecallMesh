import test from "node:test";
import assert from "node:assert/strict";
import { reviewEvidence } from "../src/index.js";

function makeEvidence(overrides = {}) {
  return {
    contractVersion: "1.0",
    evidenceId: "E-001",
    organization: "Demo Manufacturer",
    organizationRole: "Manufacturer",
    recordType: "recall_notice",
    provenance: "PUBLIC_PRIMARY_SOURCE",
    synthetic: false,
    identifiers: {
      productFamily: "Example Product",
      itemNumbers: ["ITEM-1"],
      lotIdentifiers: [],
      shipmentReferences: [],
    },
    relationships: [],
    quantities: [],
    limitations: [],
    originalRecord: {},
    ...overrides,
  };
}

test("returns human review status for valid evidence", () => {
  const result = reviewEvidence([makeEvidence()]);

  assert.equal(result.decisionStatus, "HUMAN_REVIEW_REQUIRED");
  assert.equal(result.validEvidenceCount, 1);
  assert.equal(result.invalidEvidenceCount, 0);
  assert.equal(result.hasErrors, false);
});

test("reports invalid evidence envelopes", () => {
  const result = reviewEvidence([
    makeEvidence({ contractVersion: "2.0" }),
  ]);

  assert.equal(result.invalidEvidenceCount, 1);
  assert.equal(result.hasErrors, true);
  assert.ok(
    result.findings.some(
      (item) => item.code === "INVALID_EVIDENCE_ENVELOPE"
    )
  );
});

test("reports duplicate evidence identifiers", () => {
  const result = reviewEvidence([
    makeEvidence(),
    makeEvidence({ organization: "Another Organization" }),
  ]);

  assert.ok(
    result.findings.some(
      (item) => item.code === "DUPLICATE_EVIDENCE_ID"
    )
  );
  assert.equal(result.hasConflicts, true);
});

test("flags unverified relationships without upgrading their status", () => {
  const relationship = {
    relationshipId: "REL-1",
    relationshipType: "shipment_to_destination",
    basis: "PUBLIC_PRIMARY_SOURCE",
    status: "UNVERIFIED",
    from: {
      identifierType: "shipmentReference",
      identifierValue: "SHIP-1",
      evidenceId: "E-001",
    },
    to: {
      identifierType: "destination",
      identifierValue: "STORE-1",
      evidenceId: "E-001",
    },
  };

  const result = reviewEvidence([
    makeEvidence({ relationships: [relationship] }),
  ]);

  assert.ok(
    result.findings.some(
      (item) => item.code === "RELATIONSHIP_UNVERIFIED"
    )
  );
  assert.equal(result.hasConflicts, false);
});

test("flags explicitly conflicting quantities", () => {
  const quantity = {
    quantityId: "Q-1",
    quantityType: "quantityHeld",
    value: 10,
    unit: "units",
    state: "held",
    evidenceId: "E-001",
    provenance: "PUBLIC_PRIMARY_SOURCE",
    verificationStatus: "CONFLICTING",
  };

  const result = reviewEvidence([
    makeEvidence({ quantities: [quantity] }),
  ]);

  assert.equal(result.hasConflicts, true);
  assert.ok(
    result.findings.some(
      (item) => item.code === "QUANTITY_CONFLICTING"
    )
  );
});

test("clearly flags synthetic evidence", () => {
  const result = reviewEvidence([
    makeEvidence({
      synthetic: true,
      provenance: "SYNTHETIC_DEMO_DATA",
    }),
  ]);

  assert.ok(
    result.findings.some(
      (item) => item.code === "SYNTHETIC_EVIDENCE"
    )
  );
});

test("flags unknown provenance and nested unknown statuses for human review", () => {
  const result = reviewEvidence([
    makeEvidence({
      provenance: "UNKNOWN",
      relationships: [{
        relationshipId: "REL-UNKNOWN",
        relationshipType: "shipment_to_destination",
        basis: "UNKNOWN",
        status: "UNKNOWN",
        from: {
          identifierType: "shipmentReference",
          identifierValue: "SHIP-1",
          evidenceId: "E-001",
        },
        to: {
          identifierType: "destination",
          identifierValue: "STORE-1",
          evidenceId: "E-001",
        },
      }],
      quantities: [{
        quantityId: "QTY-UNKNOWN",
        quantityType: "quantityHeld",
        value: null,
        unit: "units",
        state: "UNKNOWN",
        evidenceId: "E-001",
        provenance: "UNKNOWN",
        verificationStatus: "UNKNOWN",
      }],
    }),
  ]);

  assert.equal(result.validEvidenceCount, 1);
  assert.equal(result.invalidEvidenceCount, 0);
  assert.equal(result.decisionStatus, "HUMAN_REVIEW_REQUIRED");
  assert.equal(result.hasErrors, false);
  assert.equal(result.hasConflicts, false);
  assert.ok(result.findings.some((item) =>
    item.code === "PROVENANCE_UNKNOWN" && item.severity === "REVIEW"
  ));
  assert.ok(result.findings.some((item) =>
    item.code === "RELATIONSHIP_UNKNOWN"
  ));
  assert.ok(result.findings.some((item) =>
    item.code === "QUANTITY_UNKNOWN"
  ));
});

test("rejects non-array input", () => {
  assert.throws(
    () => reviewEvidence({}),
    { message: "Evidence input must be an array." }
  );
});
