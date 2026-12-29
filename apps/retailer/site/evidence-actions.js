let snapshotPromise;

async function loadEvidence() {
  if (!snapshotPromise) {
    snapshotPromise = fetch(new URL("./data/evidence.json", import.meta.url), { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error("Evidence dataset unavailable.");
        return response.json();
      })
      .then((data) => {
        if (!data || !Array.isArray(data.records)) throw new Error("Invalid evidence dataset.");
        return data;
      });
  }
  return snapshotPromise;
}

export async function registerActions(actions) {
  actions.register({
    name: "search_recall_evidence",
    description: "Search this organization evidence records. Preserve source provenance and synthetic classifications.",
    effect: "read",
    availability: "bridge",
    callerOrigins: [
      "https://recallmesh-manufacturer.pages.dev",
      "https://recallmesh-distributor.pages.dev"
    ],
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["query"],
      properties: {
        query: { type: "string", minLength: 1 },
        limit: { type: "integer", minimum: 1, maximum: 50 }
      }
    },
    execute: async (args = {}) => {
      const query = typeof args.query === "string" ? args.query.trim().toLowerCase() : "";
      if (!query) throw new Error("A non-empty query is required.");

      const limit = args.limit ?? 10;
      if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
        throw new Error("Limit must be an integer between 1 and 50.");
      }

      const data = await loadEvidence();
      const matches = data.records.filter((record) => JSON.stringify(record).toLowerCase().includes(query));
      return { organization: data.organization, role: data.role, classification: data.classification, resultCount: matches.length, records: matches.slice(0, limit) };
    }
  });
  actions.register({
    name: "get_recall_evidence",
    description: "Retrieve evidence records by optional record ID. Returns at most 50 records.",
    effect: "read",
    availability: "bridge",
    callerOrigins: [
      "https://recallmesh-manufacturer.pages.dev",
      "https://recallmesh-distributor.pages.dev"
    ],
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        recordId: { type: "string", minLength: 1 }
      }
    },
    execute: async (args = {}) => {
      const data = await loadEvidence();
      const records = args.recordId ? data.records.filter((record) => record.recordId === args.recordId) : data.records;
      return { organization: data.organization, role: data.role, classification: data.classification, resultCount: records.length, records: records.slice(0, 50) };
    }
  });
}
