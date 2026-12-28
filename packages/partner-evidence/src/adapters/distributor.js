import { normalizeEvidence } from "../normalize.js";

export function adaptDistributorEvidence(dataset) {
  if (
    !dataset ||
    dataset.role !== "Distributor" ||
    !Array.isArray(dataset.records)
  ) {
    throw new TypeError("Invalid Distributor evidence dataset.");
  }

  return dataset.records.map((record) => {
    const limitations = [record.summary].filter(Boolean);

    if (record.movementStatus === "SYNTHETIC_EXAMPLE_ONLY") {
      limitations.push(
        "Movement status is a synthetic example only; no real shipment movement is verified."
      );
    }

    limitations.push(
      "Lot, shipment, destination and quantity associations are not verified real-world records."
    );

    const quantities = [];

    if (typeof record.quantity === "number") {
      quantities.push({
        quantityId: `${record.recordId}-SHIPPED`,
        quantityType: "quantityShipped",
        value: record.quantity,
        unit: record.quantityUnit ?? "unspecified",
        state: record.quantityState ?? "UNKNOWN",
        associatedIdentifiers: {
          lotIdentifier: record.lotIdentifier ?? null,
          shipmentReference: record.shipmentReference ?? null,
        },
        evidenceId: record.recordId,
        provenance: record.provenance,
        verificationStatus: "UNVERIFIED",
        limitations: [
          "Quantity comes from synthetic demonstration data and is not a verified real-world shipment quantity.",
        ],
      });
    }

    return normalizeEvidence({
      evidenceId: record.recordId,
      organization: dataset.organization,
      organizationRole: dataset.role,
      recordType: record.recordType,
      provenance: record.provenance,
      synthetic: record.synthetic,
      identifiers: {
        productFamily: record.productFamily ?? null,
        itemNumbers: [],
        lotIdentifiers: record.lotIdentifier === null ||
          record.lotIdentifier === undefined
          ? []
          : [record.lotIdentifier],
        shipmentReferences: record.shipmentReference === null ||
          record.shipmentReference === undefined
          ? []
          : [record.shipmentReference],
      },
      relationships: [],
      quantities,
      limitations,
      originalRecord: record,
    });
  });
}