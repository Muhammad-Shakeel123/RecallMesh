export function findDuplicateEvidenceIds(records) {
  if (!Array.isArray(records)) {
    throw new TypeError("Evidence records must be an array.");
  }

  const counts = new Map();

  for (const record of records) {
    const evidenceId = record?.evidenceId;

    if (
      typeof evidenceId !== "string" ||
      evidenceId.trim().length === 0
    ) {
      continue;
    }

    counts.set(evidenceId, (counts.get(evidenceId) ?? 0) + 1);
  }

  return new Set(
    [...counts]
      .filter(([, count]) => count > 1)
      .map(([evidenceId]) => evidenceId)
  );
}