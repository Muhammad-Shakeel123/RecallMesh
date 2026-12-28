import { buildIncidentReport } from "../incident-report.js";

/**
 * Incident Orchestrator
 *
 * Prepares an incident review package from partner evidence.
 * Does not authorize decisions, notifications, or operational actions.
 */
export function prepareIncidentReview(records) {
  const report = buildIncidentReport(records);

  return {
    workflowStatus: "HUMAN_REVIEW_REQUIRED",
    report,
  };
}
