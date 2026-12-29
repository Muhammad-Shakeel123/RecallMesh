import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { registerActions } from "../evidence-actions.js";

const manufacturerOrigin = "https://recallmesh-manufacturer.pages.dev";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../");

test("only the Manufacturer origin receives bridge access to Distributor read actions", async () => {
  const definitions = [];
  await registerActions({ register: (definition) => definitions.push(definition) });

  assert.deepEqual(
    definitions.map(({ name, effect, availability, callerOrigins }) => ({
      name,
      effect,
      availability,
      callerOrigins,
    })),
    [
      {
        name: "search_recall_evidence",
        effect: "read",
        availability: "bridge",
        callerOrigins: [manufacturerOrigin],
      },
      {
        name: "get_recall_evidence",
        effect: "read",
        availability: "bridge",
        callerOrigins: [manufacturerOrigin],
      },
    ],
  );

  const bridgeManifest = JSON.parse(readFileSync(
    path.join(root, "apps/distributor/site/bridge/agent-manifest.json"),
    "utf8",
  ));
  assert.equal(bridgeManifest.actions.module, "../evidence-actions.js");
  assert.deepEqual(bridgeManifest.actions.callerOrigins, [manufacturerOrigin]);

  const headerRules = readFileSync(
    path.join(root, "apps/distributor/site/_headers"),
    "utf8",
  );
  const corsPaths = headerRules.split(/\r?\n\r?\n/)
    .filter((block) => /Access-Control-Allow-Origin:/i.test(block))
    .map((block) => block.split(/\r?\n/)[0]);
  assert.deepEqual(corsPaths.sort(), [
    "/agent-manifest.json",
    "/distributor.network.json",
    "/links.json",
    "/retailer.network.json",
  ]);
});
