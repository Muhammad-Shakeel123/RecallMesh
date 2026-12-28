import { intakeEvidence } from "./evidence-intake.js";
import { findDuplicateEvidenceIds } from "./duplicate-evidence-ids.js";

const PARTNER_ROLES = [
  "Manufacturer",
  "Distributor",
  "Retailer",
];

/**
 * Groups valid evidence by partner role.
 * Keeps rejected records separate with their validation errors.
 *
 * Read-only: does not mutate evidence or infer relationships.
 */
export function aggregateEvidence(records) {
  if (!Array.isArray(records)) {
    throw new TypeError("Evidence records must be an array.");
  }
  const duplicateEvidenceIds = findDuplicateEvidenceIds(records);


  const byRole = {
    Manufacturer: [],
    Distributor: [],
    Retailer: [],
  };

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
        record,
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
        record,
        errors: result.errors,
      });
      continue;
    }

    const role = record.organizationRole;

    if (!PARTNER_ROLES.includes(role)) {
      rejected.push({
        evidenceId: record.evidenceId,
        record,
        errors: ["Unsupported partner role."],
      });
      continue;
    }

    byRole[role].push(record);
  }

  return {
    byRole,
    rejected,
    totals: {
      received: records.length,
      accepted:
        byRole.Manufacturer.length +
        byRole.Distributor.length +
        byRole.Retailer.length,
      rejected: rejected.length,
    },
  };
}
