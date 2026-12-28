import {
  verifyGrant,
} from "@recallmesh/partner-evidence";
import { reviewEvidence } from "@recallmesh/decision-engine";
import { buildIncidentReport } from "./incident-report.js";
import { intakeEvidence } from "./evidence-intake.js";
import { classifyCollectionDuplicates } from "./collection-conflicts.js";

const PARTNERS = Object.freeze([
  ["manufacturer", "Manufacturer"],
  ["distributor", "Distributor"],
  ["retailer", "Retailer"],
]);
const PARTNER_IDS = new Set(PARTNERS.map(([partnerId]) => partnerId));

function evidenceIdOf(record) {
  return typeof record?.evidenceId === "string" ? record.evidenceId : null;
}

function outcome(partnerId, status, details = {}) {
  return {
    partnerId,
    status,
    transportIntegrity: "NOT_VERIFIED",
    dpopVerification: "NOT_PERFORMED",
    grantVerification: "NOT_ATTEMPTED",
    recordsReceived: 0,
    recordsAccepted: 0,
    recordsRejected: 0,
    ...details,
  };
}

function rejectedEntry(partnerId, record, reason) {
  return {
    partnerId,
    evidenceId: evidenceIdOf(record),
    record: record ?? null,
    reason,
  };
}

function sanitizeErrorCode(value, fallback) {
  return typeof value === "string" && /^[A-Z0-9_]{1,64}$/.test(value) ? value : fallback;
}

function determineCollectionStatus(outcomes) {
  if (outcomes.every((item) => item.status === "success" || item.status === "empty")) return "complete";
  if (outcomes.every((item) => item.status === "failed" || item.status === "unavailable")) return "failed";
  return "partial";
}

/** Process supplied partner responses. This function performs no network or actions. */
export async function processPartnerCollectionResponses({ responses = {}, verificationContexts = {} } = {}) {
  if (!responses || typeof responses !== "object" || Array.isArray(responses) ||
      !verificationContexts || typeof verificationContexts !== "object" || Array.isArray(verificationContexts)) {
    throw new TypeError("Partner responses and verification contexts must be objects.");
  }
  for (const key of Object.keys(responses)) {
    if (!PARTNER_IDS.has(key)) throw new TypeError(`Unsupported partner response key: ${key}`);
  }
  for (const key of Object.keys(verificationContexts)) {
    if (!PARTNER_IDS.has(key)) throw new TypeError(`Unsupported verification context key: ${key}`);
  }

  const partnerOutcomes = [];
  const acceptedEntries = [];
  const rejectedEvidence = [];
  const receivedStates = new Map();

  for (const [partnerId, expectedRole] of PARTNERS) {
    const response = responses[partnerId];
    const context = verificationContexts[partnerId];
    if (!response) {
      partnerOutcomes.push(outcome(partnerId, "unavailable", { errorCode: "NO_RESPONSE" }));
      continue;
    }
    if (response.status === "unavailable") {
      partnerOutcomes.push(outcome(partnerId, "unavailable", {
        errorCode: sanitizeErrorCode(response.errorCode, "PARTNER_UNAVAILABLE"),
      }));
      continue;
    }
    if (response.status === "failed") {
      const records = Array.isArray(response.records) ? response.records : [];
      for (const record of records) rejectedEvidence.push(
        rejectedEntry(partnerId, record, "PARTNER_RESPONSE_FAILED"),
      );
      partnerOutcomes.push(outcome(partnerId, "failed", {
        errorCode: sanitizeErrorCode(response.errorCode, "PARTNER_FAILED"),
        recordsReceived: records.length,
        recordsRejected: records.length,
      }));
      continue;
    }
    if (response.status !== "received") {
      const records = Array.isArray(response.records) ? response.records : [];
      for (const record of records) rejectedEvidence.push(
        rejectedEntry(partnerId, record, "INVALID_RESPONSE_STATUS"),
      );
      partnerOutcomes.push(outcome(partnerId, "failed", {
        errorCode: "INVALID_RESPONSE_STATUS",
        recordsReceived: records.length,
        recordsRejected: records.length,
      }));
      continue;
    }

    if (!context || context.partnerId !== partnerId || !context.grantExpected || !context.trustedKey) {
      partnerOutcomes.push(outcome(partnerId, "failed", { errorCode: "VERIFICATION_CONTEXT_MISSING" }));
      if (Array.isArray(response.records)) {
        for (const record of response.records) rejectedEvidence.push(
          rejectedEntry(partnerId, record, "VERIFICATION_CONTEXT_MISSING"),
        );
      }
      continue;
    }

    let grantResult;
    try {
      grantResult = await verifyGrant(response.grantJws, context.grantExpected, context.trustedKey);
    } catch {
      grantResult = { status: "verification_error" };
    }
    if (grantResult.status !== "valid") {
      const records = Array.isArray(response.records) ? response.records : [];
      for (const record of records) rejectedEvidence.push(
        rejectedEntry(partnerId, record, "GRANT_VERIFICATION_FAILED"),
      );
      partnerOutcomes.push(outcome(partnerId, "failed", {
        grantVerification: grantResult.status,
        recordsReceived: records.length,
        recordsRejected: records.length,
        errorCode: "GRANT_VERIFICATION_FAILED",
      }));
      continue;
    }

    if (!Array.isArray(response.records)) {
      partnerOutcomes.push(outcome(partnerId, "incomplete", {
        grantVerification: "valid",
        errorCode: "RECORDS_MISSING_OR_INVALID",
      }));
      continue;
    }

    const currentOutcome = outcome(partnerId, "incomplete", {
      grantVerification: "valid",
      recordsReceived: response.records.length,
    });
    receivedStates.set(partnerId, { responseComplete: response.complete === true, currentOutcome });
    for (const record of response.records) {
      if (!record || typeof record !== "object" || Array.isArray(record)) {
        rejectedEvidence.push(rejectedEntry(partnerId, record, "INVALID_EVIDENCE_ENVELOPE"));
        currentOutcome.recordsRejected += 1;
        continue;
      }
      acceptedEntries.push({ partnerId, record });
    }
    partnerOutcomes.push(currentOutcome);
  }

  const duplicateResult = classifyCollectionDuplicates(acceptedEntries);
  const conflictCounts = new Map();
  for (const group of duplicateResult.conflictGroups) {
    for (const item of group.records) {
      conflictCounts.set(item.partnerId, (conflictCounts.get(item.partnerId) ?? 0) + 1);
    }
  }
  for (const item of duplicateResult.unidentifiedRecords) {
    rejectedEvidence.push(rejectedEntry(item.partnerId, item.record, "MISSING_OR_INVALID_EVIDENCE_ID"));
    const state = receivedStates.get(item.partnerId);
    if (state) state.currentOutcome.recordsRejected += 1;
  }

  const eligibleEvidence = [];
  const acceptedCounts = new Map();
  for (const entry of duplicateResult.eligibleRecords) {
    const validation = intakeEvidence(entry.record);
    let rejectionReason;
    if (!validation.accepted) rejectionReason = "INVALID_EVIDENCE_ENVELOPE";
    else {
      const expectedRole = PARTNERS.find(([partnerId]) => partnerId === entry.partnerId)?.[1];
      if (entry.record.organizationRole !== expectedRole) rejectionReason = "PARTNER_ROLE_MISMATCH";
    }
    if (rejectionReason) {
      rejectedEvidence.push(rejectedEntry(entry.partnerId, entry.record, rejectionReason));
      const state = receivedStates.get(entry.partnerId);
      if (state) state.currentOutcome.recordsRejected += 1;
      continue;
    }
    eligibleEvidence.push(entry.record);
    acceptedCounts.set(entry.partnerId, (acceptedCounts.get(entry.partnerId) ?? 0) + 1);
  }

  for (const [partnerId, state] of receivedStates) {
    const currentOutcome = state.currentOutcome;
    currentOutcome.recordsAccepted = acceptedCounts.get(partnerId) ?? 0;
    const conflicts = conflictCounts.get(partnerId) ?? 0;
    if (!state.responseComplete || currentOutcome.recordsRejected > 0 || conflicts > 0) {
      currentOutcome.status = "incomplete";
      if (!state.responseComplete) currentOutcome.errorCode = "COMPLETION_NOT_ASSERTED";
      else if (currentOutcome.recordsRejected > 0) currentOutcome.errorCode = "RECORD_VALIDATION_FAILED";
      else currentOutcome.errorCode = "EVIDENCE_ID_CONFLICT";
    } else if (currentOutcome.recordsReceived === 0) {
      currentOutcome.status = "empty";
    } else {
      currentOutcome.status = "success";
    }
  }
  const conflictUnresolved = duplicateResult.conflictGroups.map((group) => ({
    type: "evidence_conflict",
    groupId: group.groupId,
    evidenceId: group.evidenceId,
    partnerIds: group.partnerIds,
    reason: group.kind,
  }));
  const rejectedUnresolved = rejectedEvidence.map((item) => ({
    type: "rejected_evidence",
    partnerId: item.partnerId,
    evidenceId: item.evidenceId,
    reason: item.reason,
  }));
  const unidentifiedUnresolved = duplicateResult.unidentifiedRecords.map((entry) => ({
    type: "unidentified_evidence",
    partnerId: entry.partnerId,
    evidenceId: evidenceIdOf(entry.record),
    reason: "MISSING_OR_INVALID_EVIDENCE_ID",
  }));

  const incidentReport = buildIncidentReport(eligibleEvidence);
  const decisionReview = reviewEvidence(eligibleEvidence);
  const unresolvedEvidence = [
    ...incidentReport.unresolvedEvidence,
    ...conflictUnresolved,
    ...rejectedUnresolved,
    ...unidentifiedUnresolved,
  ];
  const summary = {
    partnerCount: PARTNERS.length,
    successPartners: partnerOutcomes.filter((item) => item.status === "success").length,
    emptyPartners: partnerOutcomes.filter((item) => item.status === "empty").length,
    failedPartners: partnerOutcomes.filter((item) => item.status === "failed").length,
    unavailablePartners: partnerOutcomes.filter((item) => item.status === "unavailable").length,
    incompletePartners: partnerOutcomes.filter((item) => item.status === "incomplete").length,
    recordsReceived: partnerOutcomes.reduce((sum, item) => sum + item.recordsReceived, 0),
    recordsEligible: eligibleEvidence.length,
    recordsRejected: rejectedEvidence.length,
    conflictGroups: duplicateResult.conflictGroups.length,
    coalescedDuplicates: duplicateResult.coalescedDuplicates.reduce(
      (sum, item) => sum + item.duplicateCount,
      0,
    ),
    unresolvedEvidence: unresolvedEvidence.length,
  };

  return {
    collectionStatus: determineCollectionStatus(partnerOutcomes),
    transportIntegrity: "NOT_VERIFIED",
    dpopVerification: "NOT_PERFORMED",
    partnerOutcomes,
    summary,
    eligibleEvidence,
    rejectedEvidence,
    conflictGroups: duplicateResult.conflictGroups,
    coalescedDuplicates: duplicateResult.coalescedDuplicates,
    unresolvedEvidence,
    incidentReport,
    decisionReview,
  };
}
