import {
  adaptManufacturerEvidence,
  adaptDistributorEvidence,
  adaptRetailerEvidence,
} from "@recallmesh/partner-evidence";
import { prepareIncidentReview } from "./incident-orchestrator.js";
import { prepareEvidenceReview } from "./evidence-analyst.js";

/**
 * Combines supplied datasets from all three partner roles.
 * Deterministic and read-only. No remote fetching or operational actions.
 */
export function prepareMultiPartnerEvidenceReview(datasets) {
  if (
    !datasets ||
    typeof datasets !== "object" ||
    !datasets.manufacturer ||
    !datasets.distributor ||
    !datasets.retailer
  ) {
    throw new TypeError(
      "Manufacturer, Distributor and Retailer datasets are all required."
    );
  }

  const evidenceRecords = [
    ...adaptManufacturerEvidence(datasets.manufacturer),
    ...adaptDistributorEvidence(datasets.distributor),
    ...adaptRetailerEvidence(datasets.retailer),
  ];

  const incidentReview = prepareIncidentReview(evidenceRecords);
  const evidenceReview = prepareEvidenceReview(incidentReview.report);

  return {
    partnerCount: 3,
    evidenceRecords,
    incidentReview,
    evidenceReview,
  };
}
