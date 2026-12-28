import { intakeEvidence } from "./evidence-intake.js";
import { findDuplicateEvidenceIds } from "./duplicate-evidence-ids.js";

const PARTNER_ROLES = new Set([
  "Manufacturer",
  "Distributor",
  "Retailer",
]);

/**
 * Finds exact cross-partner lot identifier matches.
 *
 * Candidate matches are not verified relationships.
 * Original evidence is never modified.
 */
export function reconcileEvidence(records) {
  if (!Array.isArray(records)) {
    throw new TypeError("Evidence records must be an array.");
  }
  const duplicateEvidenceIds = findDuplicateEvidenceIds(records);


  const accepted = [];
  const rejected = [];

  for (const record of records) {
    const result = intakeEvidence(record);
    const duplicate = duplicateEvidenceIds.has(record?.evidenceId);

    if (duplicate) {
      const errors = [
        ...result.errors,
        "Duplicate evidenceId; all records sharing this ID are rejected.",
      ];

      rejected.push({
        evidenceId:
          typeof record?.evidenceId === "string"
            ? record.evidenceId
            : null,
        errors,
      });
      continue;
    }

    if (!result.accepted) {
      rejected.push({
        evidenceId:
          typeof record?.evidenceId === "string"
            ? record.evidenceId
            : null,
        errors: result.errors,
      });
      continue;
    }

    if (!PARTNER_ROLES.has(record.organizationRole)) {
      rejected.push({
        evidenceId: record.evidenceId,
        errors: ["Unsupported partner role."],
      });
      continue;
    }

    accepted.push(record);
  }

  const indexed = new Map();

  for (const record of accepted) {
    const lotIdentifiers = [...new Set(record.identifiers.lotIdentifiers ?? [])];

    for (const lotIdentifier of lotIdentifiers) {
      if (
        typeof lotIdentifier !== "string" ||
        lotIdentifier.length === 0
      ) {
        continue;
      }

      if (!indexed.has(lotIdentifier)) {
        indexed.set(lotIdentifier, []);
      }

      indexed.get(lotIdentifier).push(record);
    }
  }

  const candidates = [];

  for (const [lotIdentifier, matchingRecords] of indexed) {
    for (let i = 0; i < matchingRecords.length; i += 1) {
      for (let j = i + 1; j < matchingRecords.length; j += 1) {
        const from = matchingRecords[i];
        const to = matchingRecords[j];

        if (from.organizationRole === to.organizationRole) {
          continue;
        }

        const evidenceIds = [from.evidenceId, to.evidenceId].sort();

        candidates.push({
          candidateId: `LOT-MATCH-${encodeURIComponent(lotIdentifier)}-${evidenceIds.join("--")}`,
          matchType: "exact_lot_identifier_match",
          identifierType: "lotIdentifier",
          identifierValue: lotIdentifier,
          evidenceIds,
          partnerRoles: [
            from.organizationRole,
            to.organizationRole,
          ],
          basis: "EXACT_IDENTIFIER_MATCH",
          status: "UNVERIFIED",
          limitations: [
            "An exact identifier match is a candidate match, not proof of a real-world relationship.",
            "Partner records and their commercial associations have not been independently verified by this matching process.",
            ...(from.synthetic || to.synthetic
              ? [
                  "At least one matching record is synthetic demonstration evidence; the match does not independently establish manufacturer association."
                ]
              : []),
            ...(from.provenance === "PUBLIC_PRIMARY_SOURCE" ||
            to.provenance === "PUBLIC_PRIMARY_SOURCE"
              ? [
                  "The public source's lot identifiers do not establish item-to-lot pairing; no such mapping is inferred."
                ]
              : [])
          ],
          evidenceProvenance: [
            {
              evidenceId: from.evidenceId,
              organizationRole: from.organizationRole,
              provenance: from.provenance,
              synthetic: from.synthetic
            },
            {
              evidenceId: to.evidenceId,
              organizationRole: to.organizationRole,
              provenance: to.provenance,
              synthetic: to.synthetic
            }
          ],
        });

      }
    }
  }

  const unresolved = [];

  for (const record of accepted) {
    const lotIdentifiers = [...new Set(record.identifiers.lotIdentifiers ?? [])];

    for (const lotIdentifier of lotIdentifiers) {
      const hasCrossPartnerMatch = candidates.some(
        (candidate) =>
          candidate.identifierValue === lotIdentifier &&
          candidate.evidenceIds.includes(record.evidenceId)
      );

      if (!hasCrossPartnerMatch) {
        unresolved.push({
          evidenceId: record.evidenceId,
          organizationRole: record.organizationRole,
          identifierType: "lotIdentifier",
          identifierValue: lotIdentifier,
          reason: "No exact cross-partner lot identifier match was found.",
        });
      }
    }
  }

  return {
    candidates,
    unresolved,
    rejected,
    summary: {
      received: records.length,
      accepted: accepted.length,
      rejected: rejected.length,
      candidates: candidates.length,
      unresolved: unresolved.length,
    },
  };
}

