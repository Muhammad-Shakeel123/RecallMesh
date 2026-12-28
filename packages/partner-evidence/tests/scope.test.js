import test from "node:test";
import assert from "node:assert/strict";

import {
  canonicalizeJcs,
  digestScope,
  filterPartnerRecords,
  normalizeScope,
  parseJsonStrict,
  scopeMatchesRecord,
} from "../src/index.js";

const manufacturerRecords = [
  {
    recordId: "CPSC-26-490",
    productFamily: "Guidecraft Kitchen Helper Towers",
    itemNumbers: ["G97323", "G97324"],
    lotNumbers: ["C1022", "D1022"],
    provenance: "PUBLIC_PRIMARY_SOURCE",
    synthetic: false,
    itemLotMapping: "NOT_PUBLISHED_BY_CPSC",
  },
  {
    recordId: "SYN-MFG-001",
    lotIdentifiers: ["C1022", "D1022"],
    provenance: "SYNTHETIC_DEMO_DATA",
    synthetic: true,
    productionQuantities: "UNKNOWN",
  },
];

const distributorRecords = [
  {
    recordId: "SYN-DIST-001",
    productFamily: "Guidecraft Kitchen Helper Towers",
    lotIdentifier: "C1022",
    shipmentReference: "SYN-SHIP-001",
    provenance: "SYNTHETIC_DEMO_DATA",
    synthetic: true,
  },
];

const retailerRecords = [
  {
    recordId: "SYN-RET-001",
    lotIdentifier: "C1022",
    shipmentReference: "SYN-SHIP-001",
    quantityReceived: 120,
    quantitySold: 30,
    quantityHeld: 90,
    provenance: "SYNTHETIC_DEMO_DATA",
    synthetic: true,
  },
];

function getScope(partnerId, recordIds, extra = {}) {
  return {
    schemaVersion: "recallmesh.scope.v1",
    partnerId,
    operation: "get",
    recordIds,
    maxRecords: 50,
    ...extra,
  };
}

function searchScope(partnerId, identifierFilters, extra = {}) {
  return {
    schemaVersion: "recallmesh.scope.v1",
    partnerId,
    operation: "search",
    identifierFilters,
    maxRecords: 50,
    ...extra,
  };
}

test("accepts get scopes with explicit record IDs", () => {
  assert.deepEqual(
    normalizeScope(getScope("manufacturer", ["CPSC-26-490"])),
    getScope("manufacturer", ["CPSC-26-490"]),
  );
});

test("accepts search scopes with exact identifier filters", () => {
  assert.deepEqual(
    normalizeScope(searchScope("manufacturer", { lotIdentifiers: ["C1022"] })),
    searchScope("manufacturer", { lotIdentifiers: ["C1022"] }),
  );
});

test("rejects unknown scope and filter properties", () => {
  assert.throws(() => normalizeScope({
    ...getScope("manufacturer", ["CPSC-26-490"]),
    arbitrary: "field",
  }), /unknown scope property/i);

  assert.throws(() => normalizeScope(searchScope("manufacturer", {
    lotIdentifiers: ["C1022"],
    destination: ["somewhere"],
  })), /unsupported identifier filter/i);
});

test("rejects wrong types, empty filters, and unsupported operations", () => {
  assert.throws(() => normalizeScope(getScope("manufacturer", [])), /non-empty/i);
  assert.throws(() => normalizeScope(getScope("manufacturer", "CPSC-26-490")), /array/i);
  assert.throws(() => normalizeScope({ ...getScope("manufacturer", ["R-1"]), maxRecords: "10" }), /integer/i);
  assert.throws(() => normalizeScope({ ...getScope("manufacturer", ["R-1"]), operation: "delete" }), /unsupported operation/i);
  assert.throws(() => normalizeScope({
    schemaVersion: "recallmesh.scope.v1",
    partnerId: "manufacturer",
    operation: "search",
    identifierFilters: {},
    maxRecords: 10,
  }), /at least one/i);
});

test("rejects duplicate filter values and preserves identifier spelling", () => {
  assert.throws(() => normalizeScope(searchScope("manufacturer", {
    lotIdentifiers: ["C1022", "C1022"],
  })), /duplicate/i);

  const scope = normalizeScope(searchScope("manufacturer", {
    lotIdentifiers: ["c1022"],
  }));
  assert.deepEqual(scope.identifierFilters.lotIdentifiers, ["c1022"]);
});

test("strict JSON parsing rejects duplicate object keys", () => {
  assert.throws(
    () => parseJsonStrict('{"operation":"get","operation":"search"}'),
    /duplicate JSON object key/i,
  );
  assert.throws(
    () => parseJsonStrict('{"a":1,"\\u0061":2}'),
    /duplicate JSON object key/i,
  );
});

test("normalizes scope arrays deterministically before JCS", () => {
  const left = searchScope("manufacturer", {
    itemNumbers: ["G97324", "G97323"],
    lotIdentifiers: ["D1022", "C1022"],
  }, { recordIds: ["R-2", "R-1"] });
  const right = searchScope("manufacturer", {
    lotIdentifiers: ["C1022", "D1022"],
    itemNumbers: ["G97323", "G97324"],
  }, { recordIds: ["R-1", "R-2"] });

  assert.deepEqual(normalizeScope(left), normalizeScope(right));
  assert.equal(canonicalizeJcs(["z", "a"]), '["z","a"]');
});

test("matches exact source fields for each partner", () => {
  assert.equal(scopeMatchesRecord(manufacturerRecords[0], getScope("manufacturer", ["CPSC-26-490"])), true);
  assert.equal(scopeMatchesRecord(manufacturerRecords[1], searchScope("manufacturer", { lotIdentifiers: ["C1022"] })), true);
  assert.equal(scopeMatchesRecord(distributorRecords[0], searchScope("distributor", {
    productFamily: ["Guidecraft Kitchen Helper Towers"],
    shipmentReferences: ["SYN-SHIP-001"],
  })), true);
  assert.equal(scopeMatchesRecord(retailerRecords[0], searchScope("retailer", {
    lotIdentifiers: ["C1022"],
    shipmentReferences: ["SYN-SHIP-001"],
  })), true);
});

test("matching is exact and case-sensitive", () => {
  const exact = searchScope("manufacturer", { itemNumbers: ["G97323"] });
  const differentCase = searchScope("manufacturer", { itemNumbers: ["g97323"] });

  assert.equal(scopeMatchesRecord(manufacturerRecords[0], exact), true);
  assert.equal(scopeMatchesRecord(manufacturerRecords[0], differentCase), false);
  assert.equal(scopeMatchesRecord(manufacturerRecords[0], getScope("manufacturer", [" cpsc-26-490"])), false);
});

test("rejects partner-specific unsupported source mappings", () => {
  assert.throws(() => normalizeScope(searchScope("retailer", {
    itemNumbers: ["G97323"],
  })), /unsupported.*retailer/i);
  assert.throws(() => normalizeScope(searchScope("distributor", {
    itemNumbers: ["G97323"],
  })), /unsupported.*distributor/i);
});

test("filters return original records without mutation or provenance changes", () => {
  const before = structuredClone(manufacturerRecords);
  const result = filterPartnerRecords(
    "manufacturer",
    manufacturerRecords,
    searchScope("manufacturer", { lotIdentifiers: ["C1022"] }),
  );

  assert.equal(result.totalMatches, 2);
  assert.equal(result.truncated, false);
  assert.equal(result.records[0], manufacturerRecords[0]);
  assert.deepEqual(result.records.map((record) => [record.provenance, record.synthetic]), [
    ["PUBLIC_PRIMARY_SOURCE", false],
    ["SYNTHETIC_DEMO_DATA", true],
  ]);
  assert.deepEqual(manufacturerRecords, before);
  assert.equal(manufacturerRecords[0].itemLotMapping, "NOT_PUBLISHED_BY_CPSC");
  assert.equal(manufacturerRecords[1].productionQuantities, "UNKNOWN");
});

test("enforces maxRecords without changing original order or records", () => {
  const scope = searchScope("manufacturer", { lotIdentifiers: ["C1022"] }, { maxRecords: 1 });
  const result = filterPartnerRecords("manufacturer", manufacturerRecords, scope);

  assert.equal(result.totalMatches, 2);
  assert.equal(result.truncated, true);
  assert.deepEqual(result.records, [manufacturerRecords[0]]);
});

test("produces stable JCS bytes and SHA-256 scope digest vector", async () => {
  const scope = searchScope("manufacturer", {
    lotIdentifiers: ["Z-9", "A-1"],
  }, { recordIds: ["R-2", "R-1"], maxRecords: 10 });
  const normalized = normalizeScope(scope);

  assert.equal(
    canonicalizeJcs(normalized),
    '{"identifierFilters":{"lotIdentifiers":["A-1","Z-9"]},"maxRecords":10,"operation":"search","partnerId":"manufacturer","recordIds":["R-1","R-2"],"schemaVersion":"recallmesh.scope.v1"}',
  );
  assert.equal(await digestScope(scope), "SomJVjUUYXYqSIO8-67CsxgSS93faMGmaWWXxjDbxEc");
});

test("matches the RFC 8785 primitive serialization example", () => {
  const value = {
    numbers: [333333333.33333329, 1e30, 4.50, 2e-3, 1e-27],
    string: "€$\u000f\nA'B\"\\\\\"/",
    literals: [null, true, false],
  };
  const expected = String.raw`{"literals":[null,true,false],"numbers":[333333333.3333333,1e+30,4.5,0.002,1e-27],"string":"€$\u000f\nA'B\"\\\\\"/"}`;

  assert.equal(canonicalizeJcs(value), expected);
});

