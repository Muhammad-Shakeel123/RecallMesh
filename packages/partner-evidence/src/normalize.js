import { validateEvidenceEnvelope } from "./validate.js";

const REQUIRED_FIELDS = [
  "evidenceId",
  "organization",
  "organizationRole",
  "recordType",
  "provenance",
  "synthetic",
  "identifiers",
  "relationships",
  "quantities",
  "limitations",
  "originalRecord",
];

function isObject(value) {
  return value !== null &&
    typeof value === "object" &&
    !Array.isArray(value);
}

export function normalizeEvidence(input) {
  if (!isObject(input)) {
    throw new TypeError("Evidence input must be an object.");
  }

  for (const field of REQUIRED_FIELDS) {
    if (!Object.hasOwn(input, field)) {
      throw new TypeError(`Missing required input field: ${field}`);
    }
  }

  if (!isObject(input.identifiers)) {
    throw new TypeError("identifiers must be an object.");
  }

  if (!Array.isArray(input.relationships)) {
    throw new TypeError("relationships must be an array.");
  }

  if (!Array.isArray(input.quantities)) {
    throw new TypeError("quantities must be an array.");
  }

  if (!Array.isArray(input.limitations)) {
    throw new TypeError("limitations must be an array.");
  }

  if (!isObject(input.originalRecord)) {
    throw new TypeError("originalRecord must be an object.");
  }

  const envelope = {
    contractVersion: "1.0",
    evidenceId: input.evidenceId,
    organization: input.organization,
    organizationRole: input.organizationRole,
    recordType: input.recordType,
    provenance: input.provenance,
    synthetic: input.synthetic,

    identifiers: structuredClone(input.identifiers),
    relationships: structuredClone(input.relationships),
    quantities: structuredClone(input.quantities),
    limitations: structuredClone(input.limitations),
    originalRecord: structuredClone(input.originalRecord),
  };

  const validation = validateEvidenceEnvelope(envelope);
  if (!validation.valid) {
    throw new TypeError(
      `Normalized evidence is invalid: ${validation.errors.join(" ")}`
    );
  }

  return envelope;
}