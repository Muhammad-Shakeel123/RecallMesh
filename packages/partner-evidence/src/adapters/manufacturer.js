import { normalizeEvidence } from "../normalize.js";

export function adaptManufacturerEvidence(dataset) {
  if (
    !dataset ||
    dataset.role !== "Manufacturer" ||
    !Array.isArray(dataset.records)
  ) {
    throw new TypeError("Invalid Manufacturer evidence dataset.");
  }

  return dataset.records.map((record) => {
    const limitations = [record.summary].filter(Boolean);

    if (record.itemLotMapping === "NOT_PUBLISHED_BY_CPSC") {
      limitations.push(
        "CPSC does not publish an item-to-lot pairing. No relationship is inferred."
      );
    }

    if (record.itemNumberMapping === null) {
      limitations.push(
        "Item-number mapping is unknown. No item-to-lot relationship is asserted."
      );
    }

    const lotIdentifiers =
      record.lotNumbers ?? record.lotIdentifiers ?? [];

    const itemNumbers = record.itemNumbers ?? [];

    const quantities = [];

    if (typeof record.recallQuantity === "number") {
      quantities.push({
        quantityId: `${record.recordId}-RECALL`,
        quantityType: "recallQuantity",
        value: record.recallQuantity,
        unit: "unspecified",
        state: "REPORTED",
        associatedIdentifiers: {},
        evidenceId: record.recordId,
        provenance: record.provenance,
        verificationStatus: "UNKNOWN",
        limitations: [
          "Source-reported recall quantity. Unit and lot-level allocation are not established by this adapter.",
        ],
      });
    }

    if (record.productionQuantities === "UNKNOWN") {
      quantities.push({
        quantityId: `${record.recordId}-PRODUCTION`,
        quantityType: "productionQuantity",
        value: null,
        unit: "unspecified",
        state: "UNKNOWN",
        associatedIdentifiers: {},
        evidenceId: record.recordId,
        provenance: record.provenance,
        verificationStatus: "UNKNOWN",
        limitations: [
          "Production quantity is explicitly unknown in the source record.",
        ],
      });
    }

    const envelope = normalizeEvidence({
      evidenceId: record.recordId,
      organization: dataset.organization,
      organizationRole: dataset.role,
      recordType: record.recordType,
      provenance: record.provenance,
      synthetic: record.synthetic,
      identifiers: {
        productFamily: record.productFamily ?? null,
        itemNumbers,
        lotIdentifiers,
        shipmentReferences: [],
      },
      relationships: [],
      quantities,
      limitations,
      originalRecord: record,
    });

    envelope.sourceReference = record.sourceReference ?? record.source ?? null;
    envelope.sourceDate = record.sourceDate ?? null;
    envelope.retrievedAt = null;

    return envelope;
  });
}
