import { canonicalizeJcs } from "@recallmesh/partner-evidence";

const PARTNER_ORDER = Object.freeze(["manufacturer", "distributor", "retailer"]);
const PARTNER_RANK = new Map(PARTNER_ORDER.map((partnerId, index) => [partnerId, index]));

function compareStrings(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function entryComparator(left, right) {
  const rankDifference = (PARTNER_RANK.get(left.partnerId) ?? Number.MAX_SAFE_INTEGER) -
    (PARTNER_RANK.get(right.partnerId) ?? Number.MAX_SAFE_INTEGER);
  if (rankDifference !== 0) return rankDifference;
  return compareStrings(left.canonical, right.canonical);
}

function stableGroupId(kind, evidenceId) {
  let encodedId;
  try {
    encodedId = encodeURIComponent(evidenceId);
  } catch {
    encodedId = Array.from({ length: evidenceId.length }, (_, index) =>
      evidenceId.charCodeAt(index).toString(16).padStart(4, "0"),
    ).join("-");
  }
  return `COLLECTION-CONFLICT-${kind}-${encodedId}`;
}

/** Classify collisions while retaining source records unchanged. */
export function classifyCollectionDuplicates(entries) {
  if (!Array.isArray(entries)) throw new TypeError("Collection entries must be an array.");

  const groups = new Map();
  const unidentifiedRecords = [];
  const indexed = entries.map((entry, inputIndex) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry) ||
        !PARTNER_RANK.has(entry.partnerId) || !entry.record || typeof entry.record !== "object" ||
        Array.isArray(entry.record)) {
      throw new TypeError("Each collection entry requires a known partner and record object.");
    }
    const evidenceId = entry.record.evidenceId;
    if (typeof evidenceId !== "string" || evidenceId.trim().length === 0) {
      unidentifiedRecords.push({ partnerId: entry.partnerId, record: entry.record });
      return null;
    }

    let canonical;
    try {
      canonical = canonicalizeJcs(entry.record);
    } catch {
      canonical = `!unserializable:${inputIndex}`;
    }
    const indexedEntry = { partnerId: entry.partnerId, record: entry.record, evidenceId, canonical, inputIndex };
    if (!groups.has(evidenceId)) groups.set(evidenceId, []);
    groups.get(evidenceId).push(indexedEntry);
    return indexedEntry;
  }).filter(Boolean);

  const eligibleRecords = [];
  const conflictGroups = [];
  const coalescedDuplicates = [];

  for (const [evidenceId, group] of [...groups].sort(([left], [right]) => compareStrings(left, right))) {
    const partnerIds = [...new Set(group.map((entry) => entry.partnerId))].sort(
      (left, right) => PARTNER_RANK.get(left) - PARTNER_RANK.get(right),
    );
    if (partnerIds.length > 1) {
      conflictGroups.push({
        groupId: stableGroupId("CROSS_PARTNER_ID_COLLISION", evidenceId),
        evidenceId,
        kind: "CROSS_PARTNER_ID_COLLISION",
        partnerIds,
        records: [...group].sort(entryComparator).map(({ partnerId, record }) => ({ partnerId, record })),
      });
      continue;
    }

    const distinctRecords = new Set(group.map((entry) => entry.canonical));
    if (distinctRecords.size > 1) {
      conflictGroups.push({
        groupId: stableGroupId("SAME_PARTNER_CONFLICT", evidenceId),
        evidenceId,
        kind: "SAME_PARTNER_CONFLICT",
        partnerIds,
        records: [...group].sort(entryComparator).map(({ partnerId, record }) => ({ partnerId, record })),
      });
      continue;
    }

    const first = [...group].sort((left, right) => left.inputIndex - right.inputIndex)[0];
    eligibleRecords.push({ partnerId: first.partnerId, record: first.record });
    if (group.length > 1) {
      coalescedDuplicates.push({
        partnerId: first.partnerId,
        evidenceId,
        duplicateCount: group.length - 1,
      });
    }
  }

  const partnerRank = (entry) => PARTNER_RANK.get(entry.partnerId);
  eligibleRecords.sort((left, right) => partnerRank(left) - partnerRank(right));
  unidentifiedRecords.sort((left, right) => partnerRank(left) - partnerRank(right));
  return {
    eligibleRecords,
    conflictGroups,
    coalescedDuplicates,
    unidentifiedRecords,
  };
}
