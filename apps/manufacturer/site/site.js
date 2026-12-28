import { startAssistant } from "./assistant-mount.js";
const statusNode = document.querySelector("#status");
const recordsNode = document.querySelector("#records");
const searchNode = document.querySelector("#search");

function makeCell(value) {
  const node = document.createElement("td");
  node.textContent = value == null ? "Unknown / not provided" : String(value);
  return node;
}

function render(dataset, query = "") {
  const q = query.trim().toLowerCase();
  const records = dataset.records.filter(record =>
    JSON.stringify(record).toLowerCase().includes(q)
  );

  recordsNode.replaceChildren();

  for (const record of records) {
    const row = document.createElement("tr");
    row.append(makeCell(record.recordId), makeCell(record.recordType));

    const provenanceCell = document.createElement("td");
    const badge = document.createElement("span");
    badge.className = "provenance" +
      (record.provenance === "SYNTHETIC_DEMO_DATA" ? " synthetic" : "");
    badge.textContent = record.provenance || "UNSPECIFIED";
    provenanceCell.append(badge);

    row.append(provenanceCell, makeCell(record.summary));
    recordsNode.append(row);
  }

  statusNode.textContent =
    `${records.length} of ${dataset.records.length} records shown.`;
}

async function start() {
  try {
    const response = await fetch("./data/evidence.json");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const dataset = await response.json();

    if (!Array.isArray(dataset.records)) {
      throw new Error("Invalid evidence dataset: records must be an array.");
    }

    document.querySelector("#organization").textContent =
      dataset.organization || "Unknown organization";
    document.querySelector("#record-count").textContent =
      String(dataset.records.length);
    document.querySelector("#dataset-class").textContent =
      dataset.classification || "Unspecified";

    searchNode.addEventListener("input", () =>
      render(dataset, searchNode.value)
    );

    render(dataset);
  } catch (error) {
    statusNode.textContent =
      "Evidence could not be loaded. No evidence has been changed.";
    console.error(error);
  }
}

start();
void startAssistant();
