import test from "node:test";
import assert from "node:assert/strict";

import { intakeEvidence } from "../src/evidence-intake.js";

const validEvidence = {
  contractVersion: "1.0",
  evidenceId: "TEST-001",
  organization: "Demo Manufacturer",
  organizationRole: "Manufacturer",
  recordType: "test_record",
  provenance: "PUBLIC_PRIMARY_SOURCE",
  synthetic: false,
  identifiers: {},
  relationships: [],
  quantities: [],
  limitations: [],
  originalRecord: {},
};

test("accepts structurally valid evidence", () => {
  const result = intakeEvidence(validEvidence);

  assert.equal(result.accepted, true);
  assert.equal(result.evidence, validEvidence);
  assert.deepEqual(result.errors, []);
});

test("rejects invalid evidence", () => {
  const invalidEvidence = {
    ...validEvidence,
    contractVersion: "9.0",
  };

  const result = intakeEvidence(invalidEvidence);

  assert.equal(result.accepted, false);
  assert.equal(result.evidence, null);
  assert.ok(result.errors.length > 0);
});

test("does not mutate accepted evidence", () => {
  const original = structuredClone(validEvidence);

  intakeEvidence(validEvidence);

  assert.deepEqual(validEvidence, original);
});
