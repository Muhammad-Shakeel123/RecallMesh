import { adaptManufacturerEvidence } from "@recallmesh/partner-evidence";
import { prepareIncidentReview } from "./incident-orchestrator.js";
import { prepareEvidenceReview } from "./evidence-analyst.js";

/**
 * Deterministic Manufacturer evidence integration.
 * Accepts a supplied dataset; does not fetch remote data or execute actions.
 */
export function prepareManufacturerEvidenceReview(dataset) {
  const evidenceRecords = adaptManufacturerEvidence(dataset);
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
