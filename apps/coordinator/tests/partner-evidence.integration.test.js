import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  adaptManufacturerEvidence,
  adaptDistributorEvidence,
  adaptRetailerEvidence,
} from "@recallmesh/partner-evidence";

import { intakeEvidence } from "../src/evidence-intake.js";
import { reconcileEvidence } from "../src/reconciliation.js";

function loadDataset(path) {
  return JSON.parse(
    readFileSync(new URL(path, import.meta.url), "utf8")
  );
}

const manufacturer = adaptManufacturerEvidence(
  loadDataset("../../manufacturer/site/data/evidence.json")
);

const distributor = adaptDistributorEvidence(
  loadDataset("../../distributor/site/data/evidence.json")
);

const retailer = adaptRetailerEvidence(
  loadDataset("../../retailer/site/data/evidence.json")
);

const allEvidence = [
  ...manufacturer,
  ...distributor,
  ...retailer,
];

test("Coordinator accepts all six records from the three partner datasets", () => {
  assert.equal(allEvidence.length, 6);

  for (const evidence of allEvidence) {
    const result = intakeEvidence(evidence);

    assert.equal(result.accepted, true, evidence.evidenceId);
    assert.deepEqual(result.errors, []);
    assert.equal(result.evidence, evidence);
  }
});

test("Coordinator preserves Manufacturer public and synthetic provenance", () => {
  assert.equal(manufacturer[0].provenance, "PUBLIC_PRIMARY_SOURCE");
  assert.equal(manufacturer[0].synthetic, false);

  assert.equal(manufacturer[1].provenance, "SYNTHETIC_DEMO_DATA");
  assert.equal(manufacturer[1].synthetic, true);
});

test("Coordinator preserves synthetic Distributor and Retailer evidence", () => {
  for (const evidence of [...distributor, ...retailer]) {
    assert.equal(evidence.provenance, "SYNTHETIC_DEMO_DATA");
    assert.equal(evidence.synthetic, true);

    const result = intakeEvidence(evidence);
    assert.equal(result.accepted, true);
  }
});

test("Coordinator does not mutate partner evidence during intake", () => {
  for (const evidence of allEvidence) {
    const original = structuredClone(evidence);

    intakeEvidence(evidence);

    assert.deepEqual(evidence, original);
  }
});


test("reconciles actual partner datasets without inventing verified relationships", () => {
  const result = reconcileEvidence(allEvidence);
  const knownEvidenceIds = new Set(
    allEvidence.map((record) => record.evidenceId)
  );

  assert.equal(result.summary.received, 6);
  assert.equal(result.summary.accepted, 6);
  assert.equal(result.summary.rejected, 0);

  for (const candidate of result.candidates) {
    assert.equal(candidate.status, "UNVERIFIED");
    assert.equal(candidate.matchType, "exact_lot_identifier_match");
    assert.equal(candidate.basis, "EXACT_IDENTIFIER_MATCH");
    assert.equal(candidate.identifierType, "lotIdentifier");
    assert.equal(candidate.evidenceIds.length, 2);

    for (const evidenceId of candidate.evidenceIds) {
      assert.equal(knownEvidenceIds.has(evidenceId), true);
    }

    assert.notEqual(
      candidate.partnerRoles[0],
      candidate.partnerRoles[1]
    );
  }
});

test("does not infer CPSC item-to-lot relationships during reconciliation", () => {
  const result = reconcileEvidence(allEvidence);
  const publicManufacturerRecord = manufacturer.find(
    (record) => record.provenance === "PUBLIC_PRIMARY_SOURCE"
  );

  assert.ok(publicManufacturerRecord);
  assert.ok(
    publicManufacturerRecord.limitations.some(
      (limitation) => limitation.includes("No relationship is inferred")
    )
  );

  for (const candidate of result.candidates) {
    assert.equal(candidate.identifierType, "lotIdentifier");
  }

  assert.deepEqual(publicManufacturerRecord.relationships, []);
});

test("preserves original partner evidence during reconciliation", () => {
  const original = structuredClone(allEvidence);

  reconcileEvidence(allEvidence);

  assert.deepEqual(allEvidence, original);
});

test("reports synthetic partner matches as unverified candidates", () => {
  const result = reconcileEvidence(allEvidence);

  for (const candidate of result.candidates) {
    const sources = candidate.evidenceIds.map(
      (id) => allEvidence.find((record) => record.evidenceId === id)
    );

    if (sources.some((record) => record.synthetic)) {
      assert.equal(candidate.status, "UNVERIFIED");
      assert.ok(
        candidate.limitations.some((text) =>
          text.includes("not proof of a real-world relationship")
        )
      );
    }
  }
});

test("reports evidence provenance and source-specific candidate limitations", () => {
  const result = reconcileEvidence(allEvidence);

  const publicSyntheticCandidate = result.candidates.find((candidate) => {
    const sources = candidate.evidenceIds.map((id) =>
      allEvidence.find((record) => record.evidenceId === id)
    );

    return (
      sources.some((record) => record.provenance === "PUBLIC_PRIMARY_SOURCE") &&
      sources.some((record) => record.synthetic)
    );
  });

  assert.ok(publicSyntheticCandidate, "Expected a public-to-synthetic candidate");

  assert.equal(publicSyntheticCandidate.status, "UNVERIFIED");
  assert.equal(publicSyntheticCandidate.evidenceProvenance.length, 2);

  for (const source of publicSyntheticCandidate.evidenceProvenance) {
    const original = allEvidence.find(
      (record) => record.evidenceId === source.evidenceId
    );

    assert.ok(original);
    assert.equal(source.organizationRole, original.organizationRole);
    assert.equal(source.provenance, original.provenance);
    assert.equal(source.synthetic, original.synthetic);
  }

  assert.ok(
    publicSyntheticCandidate.limitations.some((text) =>
      text.includes("synthetic demonstration evidence")
    )
  );

  assert.ok(
    publicSyntheticCandidate.limitations.some((text) =>
      text.includes("item-to-lot pairing")
    )
  );
});
