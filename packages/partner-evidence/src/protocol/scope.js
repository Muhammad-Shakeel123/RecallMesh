const PARTNER_FIELDS = Object.freeze({
  manufacturer: new Set([
    "productFamily",
    "itemNumbers",
    "lotIdentifiers",
  ]),
  distributor: new Set([
    "productFamily",
    "lotIdentifiers",
    "shipmentReferences",
  ]),
  retailer: new Set([
    "lotIdentifiers",
    "shipmentReferences",
  ]),
});

const SCOPE_PROPERTIES = new Set([
  "schemaVersion",
  "partnerId",
  "operation",
  "recordIds",
  "identifierFilters",
  "maxRecords",
]);

const IDENTIFIER_FILTERS = new Set([
  "productFamily",
  "itemNumbers",
  "lotIdentifiers",
  "shipmentReferences",
]);

function isPlainObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function assertUnicodeScalarString(value, label) {
  if (typeof value !== "string") {
    throw new TypeError(`${label} must be a string.`);
  }

  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) {
        throw new TypeError(`${label} contains an unpaired Unicode surrogate.`);
      }
      index += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      throw new TypeError(`${label} contains an unpaired Unicode surrogate.`);
    }
  }
}

function compareCodePoints(left, right) {
  const leftPoints = Array.from(left, (character) => character.codePointAt(0));
  const rightPoints = Array.from(right, (character) => character.codePointAt(0));
  const length = Math.min(leftPoints.length, rightPoints.length);

  for (let index = 0; index < length; index += 1) {
    if (leftPoints[index] !== rightPoints[index]) {
      return leftPoints[index] - rightPoints[index];
    }
  }

  return leftPoints.length - rightPoints.length;
}

function normalizeStringArray(value, label) {
  if (!Array.isArray(value) || value.length === 0) {
    throw new TypeError(`${label} must be a non-empty array of strings.`);
  }
  if (Object.getPrototypeOf(value) !== Array.prototype) {
    throw new TypeError(`${label} must be a standard JSON array.`);
  }

  const keys = Reflect.ownKeys(value);
  for (const key of keys) {
    if (key === "length") continue;
    if (typeof key !== "string" || !/^(0|[1-9]\d*)$/.test(key) || Number(key) >= value.length) {
      throw new TypeError(`${label} must not contain extra properties.`);
    }
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor.enumerable || !Object.hasOwn(descriptor, "value")) {
      throw new TypeError(`${label} entries must be enumerable data properties.`);
    }
  }

  const result = [];
  for (let index = 0; index < value.length; index += 1) {
    if (!Object.hasOwn(value, index)) throw new TypeError(`${label} must not contain holes.`);
    const entry = value[index];
    assertUnicodeScalarString(entry, `${label}[${index}]`);
    if (entry.length === 0) {
      throw new TypeError(`${label}[${index}] must not be empty.`);
    }
    result.push(entry);
  }

  if (new Set(result).size !== result.length) {
    throw new TypeError(`${label} must not contain duplicate values.`);
  }

  return result.sort(compareCodePoints);
}

/**
 * Parse JSON while rejecting duplicate object keys, including escaped aliases
 * such as "a" and "\\u0061". The returned value is ordinary JSON data.
 */
export function parseJsonStrict(text) {
  if (typeof text !== "string") {
    throw new TypeError("JSON input must be a string.");
  }
  if (new TextEncoder().encode(text).byteLength > 16 * 1024) {
    throw new TypeError("JSON input exceeds the 16 KiB limit.");
  }

  let index = 0;
  const length = text.length;

  function skipWhitespace() {
    while (index < length && /[\u0020\u0009\u000a\u000d]/.test(text[index])) {
      index += 1;
    }
  }

  function parseString() {
    const start = index;
    if (text[index] !== '"') throw new SyntaxError("Expected a JSON string.");
    index += 1;

    while (index < length) {
      const character = text[index];
      if (character === '"') {
        index += 1;
        return JSON.parse(text.slice(start, index));
      }
      if (character === "\\") {
        index += 1;
        if (index >= length) throw new SyntaxError("Invalid JSON escape.");
        index += 1;
      } else {
        if (character.charCodeAt(0) < 0x20) {
          throw new SyntaxError("Unescaped control character in JSON string.");
        }
        index += 1;
      }
    }

    throw new SyntaxError("Unterminated JSON string.");
  }

  function parseValue(depth = 0) {
    if (depth > 32) throw new SyntaxError("JSON nesting exceeds the maximum depth.");
    skipWhitespace();
    const character = text[index];

    if (character === '"') return parseString();

    if (character === "{") {
      index += 1;
      skipWhitespace();
      const result = Object.create(null);
      const keys = new Set();
      if (text[index] === "}") {
        index += 1;
        return result;
      }

      while (index < length) {
        skipWhitespace();
        const key = parseString();
        if (keys.has(key)) {
          throw new SyntaxError(`Duplicate JSON object key: ${key}`);
        }
        keys.add(key);
        skipWhitespace();
        if (text[index] !== ":") throw new SyntaxError("Expected ':' in JSON object.");
        index += 1;
        result[key] = parseValue(depth + 1);
        skipWhitespace();
        if (text[index] === "}") {
          index += 1;
          return result;
        }
        if (text[index] !== ",") throw new SyntaxError("Expected ',' in JSON object.");
        index += 1;
      }
      throw new SyntaxError("Unterminated JSON object.");
    }

    if (character === "[") {
      index += 1;
      skipWhitespace();
      const result = [];
      if (text[index] === "]") {
        index += 1;
        return result;
      }

      while (index < length) {
        result.push(parseValue(depth + 1));
        skipWhitespace();
        if (text[index] === "]") {
          index += 1;
          return result;
        }
        if (text[index] !== ",") throw new SyntaxError("Expected ',' in JSON array.");
        index += 1;
      }
      throw new SyntaxError("Unterminated JSON array.");
    }

    for (const [literal, value] of [["true", true], ["false", false], ["null", null]]) {
      if (text.startsWith(literal, index)) {
        index += literal.length;
        return value;
      }
    }

    const number = text.slice(index).match(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/);
    if (number) {
      index += number[0].length;
      const value = Number(number[0]);
      if (!Number.isFinite(value)) throw new SyntaxError("JSON number is not finite.");
      return value;
    }

    throw new SyntaxError("Invalid JSON value.");
  }

  const result = parseValue();
  skipWhitespace();
  if (index !== length) throw new SyntaxError("Unexpected trailing JSON content.");
  return result;
}

/** RFC 8785 JCS serialization for JSON-compatible values. Array order is kept. */
export function canonicalizeJcs(value) {
  const ancestors = new Set();

  function serialize(item) {
    if (item === null) return "null";
    if (typeof item === "string") {
      assertUnicodeScalarString(item, "JCS string");
      return JSON.stringify(item);
    }
    if (typeof item === "boolean") return item ? "true" : "false";
    if (typeof item === "number") {
      if (!Number.isFinite(item)) throw new TypeError("JCS numbers must be finite.");
      return JSON.stringify(item);
    }
    if (typeof item !== "object") {
      throw new TypeError("JCS input must contain only JSON-compatible values.");
    }
    if (ancestors.has(item)) throw new TypeError("JCS input must not contain cycles.");
    ancestors.add(item);

    let serialized;
    if (Array.isArray(item)) {
      if (Object.getPrototypeOf(item) !== Array.prototype) {
        throw new TypeError("JCS arrays must use the standard Array prototype.");
      }
      for (const key of Reflect.ownKeys(item)) {
        if (key === "length") continue;
        if (typeof key !== "string" || !/^(0|[1-9]\d*)$/.test(key) || Number(key) >= item.length) {
          throw new TypeError("JCS arrays must not contain extra properties.");
        }
      }
      const parts = [];
      for (let index = 0; index < item.length; index += 1) {
        if (!Object.hasOwn(item, index)) {
          throw new TypeError("JCS arrays must not contain holes.");
        }
        const descriptor = Object.getOwnPropertyDescriptor(item, String(index));
        if (!descriptor.enumerable || !Object.hasOwn(descriptor, "value")) {
          throw new TypeError("JCS array entries must be enumerable data properties.");
        }
        parts.push(serialize(item[index]));
      }
      serialized = `[${parts.join(",")}]`;
    } else {
      if (!isPlainObject(item)) throw new TypeError("JCS objects must be plain objects.");
      const ownKeys = Reflect.ownKeys(item);
      if (ownKeys.some((key) => typeof key !== "string")) {
        throw new TypeError("JCS objects must not contain symbol properties.");
      }
      for (const key of ownKeys) {
        const descriptor = Object.getOwnPropertyDescriptor(item, key);
        if (!descriptor.enumerable || !Object.hasOwn(descriptor, "value")) {
          throw new TypeError("JCS properties must be enumerable data properties.");
        }
      }
      const keys = ownKeys.sort();
      const parts = keys.map((key) => {
        assertUnicodeScalarString(key, "JCS property name");
        return `${JSON.stringify(key)}:${serialize(item[key])}`;
      });
      serialized = `{${parts.join(",")}}`;
    }

    ancestors.delete(item);
    return serialized;
  }

  return serialize(value);
}

/** Validate scope and normalize set-like arrays without changing source strings. */
export function normalizeScope(input) {
  if (!isPlainObject(input)) throw new TypeError("Scope must be a plain object.");

  for (const key of Reflect.ownKeys(input)) {
    if (typeof key !== "string" || !SCOPE_PROPERTIES.has(key)) {
      throw new TypeError(`Unknown scope property: ${String(key)}`);
    }
    const descriptor = Object.getOwnPropertyDescriptor(input, key);
    if (!descriptor.enumerable || !Object.hasOwn(descriptor, "value")) {
      throw new TypeError(`Scope property ${key} must be an enumerable data property.`);
    }
  }

  if (input.schemaVersion !== "recallmesh.scope.v1") {
    throw new TypeError("schemaVersion must be recallmesh.scope.v1.");
  }
  if (!Object.hasOwn(PARTNER_FIELDS, input.partnerId)) {
    throw new TypeError("partnerId must be manufacturer, distributor, or retailer.");
  }
  if (input.operation !== "get" && input.operation !== "search") {
    throw new TypeError("Unsupported operation.");
  }
  if (!Number.isInteger(input.maxRecords) || input.maxRecords < 1 || input.maxRecords > 50) {
    throw new TypeError("maxRecords must be an integer from 1 through 50.");
  }

  let recordIds;
  if (Object.hasOwn(input, "recordIds")) {
    recordIds = normalizeStringArray(input.recordIds, "recordIds");
  }

  let identifierFilters;
  if (Object.hasOwn(input, "identifierFilters")) {
    const filters = input.identifierFilters;
    if (!isPlainObject(filters)) throw new TypeError("identifierFilters must be an object.");

    const ownFilterKeys = Reflect.ownKeys(filters);
    if (ownFilterKeys.some((key) => typeof key !== "string")) {
      throw new TypeError("identifierFilters must not contain symbol properties.");
    }
    for (const key of ownFilterKeys) {
      const descriptor = Object.getOwnPropertyDescriptor(filters, key);
      if (!descriptor.enumerable || !Object.hasOwn(descriptor, "value")) {
        throw new TypeError(`Identifier filter ${key} must be an enumerable data property.`);
      }
    }

    const filterKeys = ownFilterKeys;
    if (filterKeys.length === 0) throw new TypeError("identifierFilters must contain at least one filter.");
    identifierFilters = {};
    for (const filterName of filterKeys.sort()) {
      if (!IDENTIFIER_FILTERS.has(filterName)) {
        throw new TypeError(`Unsupported identifier filter: ${filterName}`);
      }
      if (!PARTNER_FIELDS[input.partnerId].has(filterName)) {
        throw new TypeError(`Unsupported ${filterName} filter for ${input.partnerId}.`);
      }
      identifierFilters[filterName] = normalizeStringArray(
        filters[filterName],
        `identifierFilters.${filterName}`,
      );
    }
  }

  if (input.operation === "get" && !recordIds) {
    throw new TypeError("get operation requires non-empty recordIds.");
  }
  if (input.operation === "search" && !identifierFilters) {
    throw new TypeError("search operation requires at least one exact identifier filter.");
  }

  const result = {
    schemaVersion: input.schemaVersion,
    partnerId: input.partnerId,
    operation: input.operation,
  };
  if (recordIds) result.recordIds = recordIds;
  if (identifierFilters) result.identifierFilters = identifierFilters;
  result.maxRecords = input.maxRecords;
  return result;
}

const ORIGINAL_RECORD_MAPPINGS = Object.freeze({
  manufacturer: Object.freeze({
    recordIds: "recordId",
    productFamily: "productFamily",
    itemNumbers: "itemNumbers",
    lotIdentifiers: Object.freeze(["lotNumbers", "lotIdentifiers"]),
  }),
  distributor: Object.freeze({
    recordIds: "recordId",
    productFamily: "productFamily",
    lotIdentifiers: "lotIdentifier",
    shipmentReferences: "shipmentReference",
  }),
  retailer: Object.freeze({
    recordIds: "recordId",
    lotIdentifiers: "lotIdentifier",
    shipmentReferences: "shipmentReference",
  }),
});

function mappedValue(record, mapping) {
  if (Array.isArray(mapping)) {
    for (const property of mapping) {
      const value = record[property];
      if (value !== null && value !== undefined) return value;
    }
    return undefined;
  }
  return record[mapping];
}

function fieldMatches(record, mapping, expectedValues) {
  const actual = mappedValue(record, mapping);
  if (Array.isArray(actual)) return actual.some((value) => expectedValues.includes(value));
  return expectedValues.includes(actual);
}

function matchesNormalizedScope(record, scope) {
  if (!record || typeof record !== "object" || Array.isArray(record)) return false;

  const mapping = ORIGINAL_RECORD_MAPPINGS[scope.partnerId];
  if (scope.recordIds && !fieldMatches(record, mapping.recordIds, scope.recordIds)) {
    return false;
  }

  for (const [filterName, values] of Object.entries(scope.identifierFilters ?? {})) {
    if (!fieldMatches(record, mapping[filterName], values)) return false;
  }

  return true;
}

export function scopeMatchesRecord(record, scopeInput) {
  const scope = normalizeScope(scopeInput);
  return matchesNormalizedScope(record, scope);
}

export function filterPartnerRecords(partnerId, records, scopeInput) {
  if (!Array.isArray(records)) throw new TypeError("Partner records must be an array.");
  const scope = normalizeScope(scopeInput);
  if (scope.partnerId !== partnerId) throw new TypeError("Scope partnerId does not match requested partner.");

  const matches = records.filter((record) => matchesNormalizedScope(record, scope));
  return {
    records: matches.slice(0, scope.maxRecords),
    totalMatches: matches.length,
    truncated: matches.length > scope.maxRecords,
  };
}

export async function digestScope(scopeInput, cryptoImpl = globalThis.crypto) {
  const scope = normalizeScope(scopeInput);
  if (typeof cryptoImpl?.subtle?.digest !== "function") {
    throw new Error("A Web Crypto implementation with SHA-256 support is required.");
  }

  const digest = await cryptoImpl.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(canonicalizeJcs(scope)),
  );
  const bytes = new Uint8Array(digest);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}
