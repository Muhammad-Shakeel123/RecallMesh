import { normalizeEvidence } from "../normalize.js";

export function adaptRetailerEvidence(dataset) {
  if (
    !dataset ||
    dataset.role !== "Retailer" ||
    !Array.isArray(dataset.records)
  ) {
    throw new TypeError("Invalid Retailer evidence dataset.");
  }

  return dataset.records.map((record) => {
    const limitations = [record.summary].filter(Boolean);

    if (
      record.lotReferenceStatus ===
      "SYNTHETIC_UNVERIFIED_ASSOCIATION"
    ) {
      limitations.push(
        "Lot association is a synthetic unverified association, not a verified commercial relationship."
      );
    }

    limitations.push(
      "Shipment reference and all inventory quantities originate from synthetic demonstration data."
    );

    const associatedIdentifiers = {
      lotIdentifier: record.lotIdentifier ?? null,
      shipmentReference: record.shipmentReference ?? null,
    };

    const quantityDefinitions = [
      ["quantityReceived", record.quantityReceived],
      ["quantitySold", record.quantitySold],
      ["quantityHeld", record.quantityHeld],
    ];

    const quantities = quantityDefinitions.map(
      ([quantityType, value]) => ({
        quantityId: `${record.recordId}-${quantityType}`,
        quantityType,
        value: typeof value === "number" ? value : null,
        unit: record.quantityUnit ?? "unspecified",
        state: "REPORTED",
        associatedIdentifiers,
        evidenceId: record.recordId,
        provenance: record.provenance,
        verificationStatus: "UNVERIFIED",
        limitations: [
          "This quantity is from synthetic demonstration data and is not a verified real-world inventory figure.",
        ],
      })
    );

    return normalizeEvidence({
      evidenceId: record.recordId,
      organization: dataset.organization,
      organizationRole: dataset.role,
      recordType: record.recordType,
      provenance: record.provenance,
      synthetic: record.synthetic,
      identifiers: {
        productFamily: null,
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