import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerActions } from "../evidence-actions.js";

const dataset = JSON.parse(
  readFileSync(new URL("../data/evidence.json", import.meta.url), "utf8")
);

test("retailer dataset has valid structure and unique record IDs", () => {
  assert.equal(dataset.schemaVersion, 1);
  assert.equal(dataset.organization, "Maple Demo Retail");
  assert.equal(dataset.role, "Retailer");
  assert.ok(Array.isArray(dataset.records));
  assert.equal(new Set(dataset.records.map((r) => r.recordId)).size, dataset.records.length);
});

test("all retailer records preserve synthetic and unverified provenance", () => {
  for (const record of dataset.records) {
    assert.equal(record.provenance, "SYNTHETIC_DEMO_DATA");
    assert.equal(record.synthetic, true);
    assert.equal(record.lotReferenceStatus, "SYNTHETIC_UNVERIFIED_ASSOCIATION");
    assert.ok(record.shipmentReference);
    assert.ok(record.lotIdentifier);
    assert.ok(record.summary.toLowerCase().includes("invent"));
  }
});

test("retailer received, sold and held quantities reconcile", () => {
  for (const record of dataset.records) {
    assert.ok(Number.isInteger(record.quantityReceived));
    assert.ok(Number.isInteger(record.quantitySold));
    assert.ok(Number.isInteger(record.quantityHeld));
    assert.ok(record.quantityReceived >= 0);
    assert.ok(record.quantitySold >= 0);
    assert.ok(record.quantityHeld >= 0);
    assert.equal(
      record.quantityReceived,
      record.quantitySold + record.quantityHeld
    );
    assert.equal(record.quantityUnit, "units");
  }
});
test("retailer search trims queries and preserves synthetic provenance", async () => {
  const actions = [];
  await registerActions({ register: (action) => actions.push(action) });
  const search = actions.find((action) => action.name === "search_recall_evidence");
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({ ok: true, json: async () => dataset });
    const result = await search.execute({ query: "  " + dataset.records[0].recordId + "  " });
    assert.equal(result.resultCount, 1);
    assert.equal(result.records[0].provenance, "SYNTHETIC_DEMO_DATA");
    assert.equal(result.records[0].synthetic, true);
    assert.equal(result.records[0].lotReferenceStatus, "SYNTHETIC_UNVERIFIED_ASSOCIATION");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("retailer search rejects empty and whitespace-only queries", async () => {
  const actions = [];
  await registerActions({ register: (action) => actions.push(action) });
  const search = actions.find((action) => action.name === "search_recall_evidence");
  await assert.rejects(() => search.execute({ query: "" }), /non-empty query/i);
  await assert.rejects(() => search.execute({ query: "   " }), /non-empty query/i);
});

test("retailer search validates result limits", async () => {
  const actions = [];
  await registerActions({ register: (action) => actions.push(action) });
  const search = actions.find((action) => action.name === "search_recall_evidence");
  await assert.rejects(() => search.execute({ query: "shipment", limit: 0 }), /limit/i);
  await assert.rejects(() => search.execute({ query: "shipment", limit: 51 }), /limit/i);
});