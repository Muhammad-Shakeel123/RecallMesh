import test from "node:test";
import { registerActions } from "../evidence-actions.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const dataset = JSON.parse(
  readFileSync(new URL("../data/evidence.json", import.meta.url), "utf8")
);

test("manufacturer dataset has valid structure and unique record IDs", () => {
  assert.equal(dataset.schemaVersion, 1);
  assert.equal(dataset.organization, "DemoWorks Manufacturing");
  assert.equal(dataset.role, "Manufacturer");
  assert.ok(Array.isArray(dataset.records));
  assert.equal(new Set(dataset.records.map((r) => r.recordId)).size, dataset.records.length);
});

test("CPSC recall evidence remains attributed to its public source", () => {
  const record = dataset.records.find((r) => r.recordId === "CPSC-26-490");
  assert.ok(record);
  assert.equal(record.provenance, "PUBLIC_PRIMARY_SOURCE");
  assert.equal(record.synthetic, false);
  assert.equal(record.source, "U.S. Consumer Product Safety Commission — Recall 26-490");
  assert.equal(record.itemNumbers.length, 13);
  assert.equal(record.lotNumbers.length, 20);
  assert.equal(record.itemLotMapping, "NOT_PUBLISHED_BY_CPSC");
});

test("synthetic manufacturer register does not invent production quantities or item-lot mappings", () => {
  const record = dataset.records.find((r) => r.recordId === "SYN-MFG-001");
  assert.ok(record);
  assert.equal(record.provenance, "SYNTHETIC_DEMO_DATA");
  assert.equal(record.synthetic, true);
  assert.equal(record.productionQuantities, "UNKNOWN");
  assert.equal(record.itemNumberMapping, null);
});
test("public and synthetic manufacturer evidence retain independent classifications", () => {
  const publicRecord = dataset.records.find((r) => r.recordId === "CPSC-26-490");
  const syntheticRecord = dataset.records.find((r) => r.recordId === "SYN-MFG-001");

  assert.equal(dataset.classification, "PUBLIC_SOURCE_AND_SYNTHETIC_DEMO");

  assert.equal(publicRecord.synthetic, false);
  assert.equal(publicRecord.provenance, "PUBLIC_PRIMARY_SOURCE");

  assert.equal(syntheticRecord.synthetic, true);
  assert.equal(syntheticRecord.provenance, "SYNTHETIC_DEMO_DATA");

  assert.notEqual(publicRecord.provenance, syntheticRecord.provenance);
});

test("manufacturer search rejects invalid input before fetching evidence", async () => {
  const registered = new Map();
  await registerActions({ register: (action) => registered.set(action.name, action) });
  const search = registered.get("search_recall_evidence");
  const originalFetch = globalThis.fetch;
  let fetchCount = 0;
  globalThis.fetch = async () => {
    fetchCount++;
    return { ok: true, json: async () => dataset };
  };

  try {
    await assert.rejects(() => search.execute({ query: "   " }), /query/i);
    await assert.rejects(
      () => search.execute({ query: "shipment", limit: 0 }),
      /limit/i
    );
    assert.equal(fetchCount, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("manufacturer search trims queries and preserves evidence provenance", async () => {
  const registered = new Map();
  await registerActions({ register: (action) => registered.set(action.name, action) });
  const search = registered.get("search_recall_evidence");
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, json: async () => dataset });
  const result = await search.execute({ query: "  CPSC-26-490  " });
  globalThis.fetch = originalFetch;
  assert.equal(result.resultCount, 1);
  assert.equal(result.records[0].provenance, "PUBLIC_PRIMARY_SOURCE");
  assert.equal(result.records[0].synthetic, false);
});

test("manufacturer search rejects empty and whitespace-only queries", async () => {
  const registered = new Map();
  await registerActions({ register: (action) => registered.set(action.name, action) });
  const search = registered.get("search_recall_evidence");
  await assert.rejects(() => search.execute({ query: "" }), /query/i);
  await assert.rejects(() => search.execute({ query: "   " }), /query/i);
});
