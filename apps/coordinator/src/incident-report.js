import { aggregateEvidence } from "./evidence-aggregation.js";
import { reconcileEvidence } from "./reconciliation.js";

/**
 * Builds a read-only incident evidence report.
 *
 * This report organizes evidence and candidate matches.
 * It does not determine recall scope, authorize actions,
 * or establish verified real-world relationships.
 */
export function buildIncidentReport(records) {
  if (!Array.isArray(records)) {
    throw new TypeError("Evidence records must be an array.");
  }

  const aggregation = aggregateEvidence(records);
  const reconciliation = reconcileEvidence(records);

  return {
    reportType: "INCIDENT_EVIDENCE_REPORT",
    reportVersion: "1.0",
    decisionStatus: "HUMAN_REVIEW_REQUIRED",

    summary: {
      evidence: aggregation.totals,
      candidates: reconciliation.candidates.length,
      unresolved: reconciliation.unresolved.length,
      rejected: aggregation.rejected.length,
    },

    partnerEvidence: aggregation.byRole,

    candidateMatches: reconciliation.candidates,

    unresolvedEvidence: reconciliation.unresolved,

    rejectedEvidence: aggregation.rejected,

    limitations: [
      "Candidate matches are not verified real-world relationships.",
      "Synthetic demonstration evidence is not independent proof of partner association.",
      "Public CPSC item and lot identifiers are not treated as item-to-lot mappings.",
      "Unresolved identifiers must not be interpreted as proof of absence.",
      "This report does not determine affected recall scope or authorize operational actions.",
      "A human reviewer must assess the available evidence before any decision."
    ],
  };
}
