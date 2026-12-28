import {
  validateEvidenceEnvelope,
} from "@recallmesh/partner-evidence";

/**
 * Read-only evidence intake.
 * Invalid evidence is rejected; valid evidence is returned unchanged.
 * This module does not make recall decisions or execute actions.
 */
export function intakeEvidence(evidence) {
  const validation = validateEvidenceEnvelope(evidence);

  if (!validation.valid) {
    return {
      accepted: false,
      evidence: null,
      errors: validation.errors,
    };
  }

  return {
    accepted: true,
    evidence,
    errors: [],
  };
}
