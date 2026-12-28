import { adaptDistributorEvidence } from "@recallmesh/partner-evidence";
import { prepareIncidentReview } from "./incident-orchestrator.js";
import { prepareEvidenceReview } from "./evidence-analyst.js";

/**
 * Deterministic Distributor evidence integration.
 * Accepts a supplied dataset; does not fetch remote data or execute actions.
 */
export function prepareDistributorEvidenceReview(dataset) {
  const evidenceRecords = adaptDistributorEvidence(dataset);
  const incidentReview = prepareIncidentReview(evidenceRecords);
  const evidenceReview = prepareEvidenceReview(incidentReview.report);

  return {
    partner: {
      organization: dataset.organization,
      role: dataset.role,
    },
    evidenceRecords,
    incidentReview,
    evidenceReview,
  };
}
