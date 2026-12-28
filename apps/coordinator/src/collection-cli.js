#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { buildPartnerVerificationContext } from "./collection-verification-context.js";
import { processPartnerCollectionResponses } from "./collection-core.js";

const PARTNER_IDS = new Set(["manufacturer", "distributor", "retailer"]);
const RESPONSE_STATUSES = new Set(["received", "failed", "unavailable"]);
const USAGE = "Usage: recallmesh-collect <input.json>\n       recallmesh-collect --help\n";

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function write(stream, value) {
  stream.write(value);
}

function validateInputShape(input) {
  if (!isObject(input)) throw new TypeError("Input must be a JSON object.");
  const allowed = new Set(["partnerRegistry", "verificationInputs", "responses"]);
  if (Object.keys(input).some((key) => !allowed.has(key)) ||
      !isObject(input.partnerRegistry) || !isObject(input.verificationInputs) || !isObject(input.responses)) {
    throw new TypeError("Input must contain only partnerRegistry, verificationInputs, and responses objects.");
  }
  for (const [name, entries] of Object.entries({
    partnerRegistry: input.partnerRegistry,
    verificationInputs: input.verificationInputs,
    responses: input.responses,
  })) {
    if (Object.keys(entries).some((partnerId) => !PARTNER_IDS.has(partnerId))) {
      throw new TypeError(`${name} contains an unsupported partner ID.`);
    }
  }
  for (const [partnerId, response] of Object.entries(input.responses)) {
    if (!isObject(response) || !RESPONSE_STATUSES.has(response.status)) {
      throw new TypeError(`Response for ${partnerId} has an unsupported structure or status.`);
    }
    if (response.status === "received" && !input.verificationInputs[partnerId]) {
      throw new TypeError(`Received response for ${partnerId} requires trusted verification configuration.`);
    }
  }
  for (const partnerId of Object.keys(input.verificationInputs)) {
    if (!input.partnerRegistry[partnerId]) {
      throw new TypeError(`Verification input for ${partnerId} has no trusted registry entry.`);
    }
  }
}

function buildContexts(input) {
  const contexts = {};
  for (const [partnerId, verificationInput] of Object.entries(input.verificationInputs)) {
    if (!isObject(verificationInput) || verificationInput.partnerId !== partnerId) {
      throw new TypeError(`Verification input for ${partnerId} has an invalid partner binding.`);
    }
    contexts[partnerId] = buildPartnerVerificationContext(
      verificationInput,
      { [partnerId]: input.partnerRegistry[partnerId] },
    );
  }
  return contexts;
}

/** Run the local-only CLI. Streams are injectable for tests; no network APIs are used. */
export async function runCollectionCli(args, io = { stdout: process.stdout, stderr: process.stderr }) {
  if (!Array.isArray(args) || !io?.stdout || !io?.stderr) return 3;
  if (args.length === 1 && (args[0] === "--help" || args[0] === "-h")) {
    write(io.stdout, USAGE);
    return 0;
  }
  if (args.length !== 1 || typeof args[0] !== "string" || args[0].startsWith("-")) {
    write(io.stderr, USAGE);
    return 3;
  }

  let rawInput;
  try {
    rawInput = await readFile(args[0], "utf8");
  } catch {
    write(io.stderr, "Unable to read the local input file.\n");
    return 3;
  }

  let input;
  try {
    input = JSON.parse(rawInput);
  } catch {
    write(io.stderr, "Input file must contain valid JSON.\n");
    return 3;
  }

  let contexts;
  try {
    validateInputShape(input);
    contexts = buildContexts(input);
  } catch {
    write(io.stderr, "Invalid input or trusted partner configuration.\n");
    return 3;
  }

  try {
    const result = await processPartnerCollectionResponses({
      responses: input.responses,
      verificationContexts: contexts,
    });
    write(io.stdout, `${JSON.stringify(result, null, 2)}\n`);
    return result.collectionStatus === "complete" ? 0 : 2;
  } catch {
    write(io.stderr, "Collection processing failed unexpectedly.\n");
    return 4;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await runCollectionCli(process.argv.slice(2));
}
