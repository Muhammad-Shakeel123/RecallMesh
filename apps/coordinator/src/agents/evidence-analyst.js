/**
 * Evidence Analyst
 *
 * Prepares evidence and uncertainty information for human review.
 * Does not verify real-world relationships or determine recall scope.
 */
export function prepareEvidenceReview(report) {
  if (
    !report ||
    report.reportType !== "INCIDENT_EVIDENCE_REPORT" ||
    !report.summary ||
    !Array.isArray(report.candidateMatches) ||
    !Array.isArray(report.unresolvedEvidence) ||
    !Array.isArray(report.rejectedEvidence) ||
    !Array.isArray(report.limitations)
  ) {
    throw new TypeError("A valid incident evidence report is required.");
  }

  return {
    assessmentStatus: "HUMAN_REVIEW_REQUIRED",
    summary: report.summary,
    candidateMatches: report.candidateMatches,
    unresolvedEvidence: report.unresolvedEvidence,
    rejectedEvidence: report.rejectedEvidence,
    limitations: report.limitations,
  };
}
