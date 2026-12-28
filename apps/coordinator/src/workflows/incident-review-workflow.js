import { prepareMultiPartnerEvidenceReview } from "../agents/multi-partner-orchestrator.js";
import { reviewEvidence } from "@recallmesh/decision-engine";

const REQUIRED_PARTNERS = [
  ["manufacturer", "Manufacturer"],
  ["distributor", "Distributor"],
  ["retailer", "Retailer"],
];

function validateWorkflowDatasets(datasets) {
  if (!datasets || typeof datasets !== "object" || Array.isArray(datasets)) {
    throw new TypeError("A valid partner datasets object is required.");
  }

  for (const [key, expectedRole] of REQUIRED_PARTNERS) {
    const dataset = datasets[key];

    if (!dataset || typeof dataset !== "object" || Array.isArray(dataset)) {
      throw new TypeError(`A valid ${expectedRole} dataset is required.`);
    }

    if (dataset.role !== expectedRole) {
      throw new TypeError(`${expectedRole} dataset must have role "${expectedRole}".`);
    }

    if (!Array.isArray(dataset.records) || dataset.records.length === 0) {
      throw new TypeError(`${expectedRole} dataset must contain at least one evidence record.`);
    }

    if (dataset.records.some(
      (record) => !record || typeof record !== "object" || Array.isArray(record)
    )) {
      throw new TypeError(`${expectedRole} dataset contains a malformed evidence record.`);
    }
  }
}

/**
 * Prepares a unified multi-partner incident review.
 * Deterministic, read-only and strictly human-review oriented.
 */
export function prepareIncidentReviewWorkflow(datasets) {
  validateWorkflowDatasets(datasets);

  const review = prepareMultiPartnerEvidenceReview(datasets);
  const decisionReview = reviewEvidence(review.evidenceRecords);

  return {
    workflowType: "MULTI_PARTNER_INCIDENT_REVIEW",
    workflowVersion: "1.0",
    workflowStatus: review.incidentReview.workflowStatus,
    partnerCount: review.partnerCount,
    evidenceCount: review.evidenceRecords.length,
    evidenceRecords: review.evidenceRecords,
    incidentReview: review.incidentReview,
    evidenceReview: review.evidenceReview,
    decisionReview,
  };
}
