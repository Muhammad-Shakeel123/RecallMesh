#!/usr/bin/env node

import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createJwkThumbprint,
  createKeyFingerprint,
  digestScope,
} from "@recallmesh/partner-evidence";
import { runCollectionCli } from "../src/collection-cli.js";
import {
  crypto,
  exportPublicJwk,
  makeKeyPair,
  signCompactJws,
} from "../../../packages/partner-evidence/tests/protocol/fixtures.js";

const PARTNERS = ["manufacturer", "distributor", "retailer"];
const PURPOSE = "recall-evidence-review";
const FIXTURE_DIRECTORY = join(dirname(fileURLToPath(import.meta.url)), "fixtures");

function scopeFor(partnerId, records) {
  return {
    schemaVersion: "recallmesh.scope.v1",
    partnerId,
    operation: "get",
    recordIds: [...new Set(records.map((record) => record.evidenceId).filter(
      (evidenceId) => typeof evidenceId === "string" && evidenceId.length > 0,
    ))].sort(),
    maxRecords: records.length,
  };
}

async function buildDemoInput() {
  const partnerRegistry = {};
  const verificationInputs = {};
  const responses = {};
  const nowSeconds = Math.floor(Date.now() / 1000);

  for (const partnerId of PARTNERS) {
    const response = JSON.parse(await readFile(join(FIXTURE_DIRECTORY, `${partnerId}.json`), "utf8"));
    const issuer = `https://${partnerId}.demo.recallmesh.invalid`;
    const signingPair = await makeKeyPair();
    const publicJwk = await exportPublicJwk(signingPair);
    const kid = `demo-${partnerId}-ephemeral`;
    const trustedKey = { issuer, partnerId, kid, jwk: publicJwk, fingerprint: "", revoked: false };
    trustedKey.fingerprint = await createKeyFingerprint(trustedKey, crypto);

    const dpopPair = await makeKeyPair();
    const confirmationJkt = await createJwkThumbprint(await exportPublicJwk(dpopPair), crypto);
    const scope = scopeFor(partnerId, response.records);
    const verificationInput = {
      partnerId,
      incidentId: "INC-SYNTHETIC-DEMO-001",
      purpose: PURPOSE,
      audience: "urn:recallmesh:coordinator:local:phase4-demo",
      scope,
      requestNonce: `demo-request-${partnerId}-001`,
      confirmationJkt,
      authorizationId: `demo-authorization-${partnerId}-001`,
      endpoint: "collection",
      nowSeconds,
    };
    const claims = {
      iss: issuer,
      aud: verificationInput.audience,
      partner_id: partnerId,
      incident_id: verificationInput.incidentId,
      purpose: PURPOSE,
      scope_digest: await digestScope(scope, crypto),
      request_nonce: verificationInput.requestNonce,
      jti: `demo-grant-${partnerId}-001`,
      iat: nowSeconds,
      nbf: nowSeconds,
      exp: nowSeconds + 240,
      cnf: { jkt: confirmationJkt },
    };
    const grantJws = await signCompactJws(signingPair, {
      typ: "recallmesh-grant+jwt",
      alg: "EdDSA",
      kid,
    }, claims);

    partnerRegistry[partnerId] = {
      issuer,
      trustedKey,
      dpopEndpoints: {
        collection: { method: "POST", url: `${issuer}/api/evidence/collect` },
      },
    };
    verificationInputs[partnerId] = verificationInput;
    responses[partnerId] = { ...response, grantJws };

  }

  return { partnerRegistry, verificationInputs, responses };
}

async function main() {
  const temporaryDirectory = await mkdtemp(join(tmpdir(), "recallmesh-phase4-demo-"));
  try {
    const inputPath = join(temporaryDirectory, "collection-input.json");
    await writeFile(inputPath, JSON.stringify(await buildDemoInput()), { encoding: "utf8", flag: "wx" });
    return await runCollectionCli([inputPath]);
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
}

process.exitCode = await main();
