import { validateEvidenceEnvelope } from "@recallmesh/partner-evidence";

const REVIEW_STATUSES = new Set([
  "UNVERIFIED",
  "UNKNOWN",
  "CONFLICTING",
]);

function finding(code, severity, evidenceId, message) {
  return { code, severity, evidenceId, message };
}

export function reviewEvidence(envelopes) {
  if (!Array.isArray(envelopes)) {
    throw new TypeError("Evidence input must be an array.");
  }

  const findings = [];
  const seenIds = new Set();
  let validEvidenceCount = 0;

  for (const envelope of envelopes) {
    const evidenceId =
      typeof envelope?.evidenceId === "string"
        ? envelope.evidenceId
        : null;

    if (evidenceId && seenIds.has(evidenceId)) {
      findings.push(finding(
        "DUPLICATE_EVIDENCE_ID",
        "CONFLICT",
        evidenceId,
        "Multiple evidence envelopes use the same evidenceId."
      ));
    }

    if (evidenceId) {
      seenIds.add(evidenceId);
    }

    const validation = validateEvidenceEnvelope(envelope);

    if (!validation.valid) {
      findings.push(finding(
        "INVALID_EVIDENCE_ENVELOPE",
        "ERROR",
        evidenceId,
        validation.errors.join(" ")
      ));
      continue;
    }

    validEvidenceCount++;

    if (envelope.synthetic) {
      findings.push(finding(
        "SYNTHETIC_EVIDENCE",
        "WARNING",
        evidenceId,
        "This evidence is synthetic demonstration data, not authenticated partner evidence."
      ));
    }

    if (envelope.provenance === "UNKNOWN") {
      findings.push(finding(
        "PROVENANCE_UNKNOWN",
        "REVIEW",
        evidenceId,
        "Evidence provenance is unknown and requires human review."
      ));
    }

    if (envelope.limitations.length > 0) {
      findings.push(finding(
        "EVIDENCE_LIMITATIONS_PRESENT",
        "WARNING",
        evidenceId,
        "The evidence contains documented limitations that require reviewer attention."
      ));
    }

    for (const relationship of envelope.relationships) {
      if (!REVIEW_STATUSES.has(relationship.status)) {
        continue;
      }

      const severity =
        relationship.status === "CONFLICTING" ? "CONFLICT" : "REVIEW";

      findings.push(finding(
        `RELATIONSHIP_${relationship.status}`,
        severity,
        evidenceId,
        `Relationship ${relationship.relationshipId} has status ${relationship.status}.`
      ));
    }

    for (const quantity of envelope.quantities) {
      if (!REVIEW_STATUSES.has(quantity.verificationStatus)) {
        continue;
      }

      const severity =
        quantity.verificationStatus === "CONFLICTING"
          ? "CONFLICT"
          : "REVIEW";

      findings.push(finding(
        `QUANTITY_${quantity.verificationStatus}`,
        severity,
        evidenceId,
        `Quantity ${quantity.quantityId} has verification status ${quantity.verificationStatus}.`
      ));
    }
  }

  const hasErrors = findings.some((item) => item.severity === "ERROR");
  const hasConflicts = findings.some((item) => item.severity === "CONFLICT");

  return {
    engineVersion: "1.0.0",
    decisionStatus: "HUMAN_REVIEW_REQUIRED",
    evidenceCount: envelopes.length,
    validEvidenceCount,
    invalidEvidenceCount: envelopes.length - validEvidenceCount,
    hasErrors,
    hasConflicts,
    findings,
  };
}
