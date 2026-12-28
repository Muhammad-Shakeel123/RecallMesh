const ROLES = new Set([
  "Manufacturer",
  "Distributor",
  "Retailer",
]);

const PROVENANCE_VALUES = new Set([
  "PUBLIC_PRIMARY_SOURCE",
  "SYNTHETIC_DEMO_DATA",
  "UNKNOWN",
]);
const VERIFICATION_STATUSES = new Set([
  "VERIFIED",
  "UNVERIFIED",
  "CONFLICTING",
  "UNKNOWN",
]);
const IDENTIFIER_ARRAY_FIELDS = [
  "itemNumbers",
  "lotIdentifiers",
  "shipmentReferences",
];

const REQUIRED_ENVELOPE_FIELDS = [
  "contractVersion",
  "evidenceId",
  "organization",
  "organizationRole",
  "recordType",
  "provenance",
  "synthetic",
  "identifiers",
  "relationships",
  "quantities",
  "limitations",
  "originalRecord",
];

function isObject(value) {
  return value !== null &&
    typeof value === "object" &&
    !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === "string" &&
    value.trim().length > 0;
}

function validateIdentifierArray(values, path, errors) {
  for (let index = 0; index < values.length; index += 1) {
    if (!Object.hasOwn(values, index)) {
      errors.push(`${path}[${index}] must be present.`);
    } else if (!isNonEmptyString(values[index])) {
      errors.push(`${path}[${index}] must be a non-empty string.`);
    }
  }
}

export function validateEvidenceEnvelope(envelope) {
  const errors = [];

  if (!isObject(envelope)) {
    return {
      valid: false,
      errors: ["Evidence envelope must be an object."],
    };
  }
  const isSyntheticEnvelope =
    envelope.synthetic === true ||
    envelope.provenance === "SYNTHETIC_DEMO_DATA";

  for (const field of REQUIRED_ENVELOPE_FIELDS) {
    if (!Object.hasOwn(envelope, field)) {
      errors.push(`Missing required field: ${field}`);
    }
  }

  if (envelope.contractVersion !== "1.0") {
    errors.push("contractVersion must be 1.0.");
  }

  for (const field of [
    "evidenceId",
    "organization",
    "recordType",
    "provenance",
  ]) {
    if (!isNonEmptyString(envelope[field])) {
      errors.push(`${field} must be a non-empty string.`);
    }
  }

  if (
    isNonEmptyString(envelope.provenance) &&
    !PROVENANCE_VALUES.has(envelope.provenance)
  ) {
    errors.push("provenance must be PUBLIC_PRIMARY_SOURCE, SYNTHETIC_DEMO_DATA or UNKNOWN.");
  }
  if (!ROLES.has(envelope.organizationRole)) {
    errors.push("organizationRole must be Manufacturer, Distributor or Retailer.");
  }

  if (typeof envelope.synthetic !== "boolean") {
    errors.push("synthetic must be a boolean.");
  }

  if (
    envelope.synthetic === true &&
    envelope.provenance !== "SYNTHETIC_DEMO_DATA"
  ) {
    errors.push(
      "Synthetic evidence must retain SYNTHETIC_DEMO_DATA provenance."
    );
  }

  if (
    envelope.synthetic === false &&
    envelope.provenance === "SYNTHETIC_DEMO_DATA"
  ) {
    errors.push(
      "Synthetic provenance cannot be represented as non-synthetic evidence."
    );
  }

  if (!isObject(envelope.identifiers)) {
    errors.push("identifiers must be an object.");
  } else {
    if (
      Object.hasOwn(envelope.identifiers, "productFamily") &&
      envelope.identifiers.productFamily !== null &&
      !isNonEmptyString(envelope.identifiers.productFamily)
    ) {
      errors.push("identifiers.productFamily must be a non-empty string or null.");
    }

    for (const field of IDENTIFIER_ARRAY_FIELDS) {
      if (!Object.hasOwn(envelope.identifiers, field)) continue;
      const values = envelope.identifiers[field];
      if (!Array.isArray(values)) {
        errors.push(`identifiers.${field} must be an array.`);
        continue;
      }

      validateIdentifierArray(values, `identifiers.${field}`, errors);
    }

    for (const [field, value] of Object.entries(envelope.identifiers)) {
      if (
        field === "productFamily" ||
        IDENTIFIER_ARRAY_FIELDS.includes(field)
      ) {
        continue;
      }

      if (value === null || isNonEmptyString(value)) continue;

      if (Array.isArray(value)) {
        validateIdentifierArray(value, `identifiers.${field}`, errors);
      } else {
        errors.push(
          `identifiers.${field} must be a non-empty string, an array of non-empty strings or null.`
        );
      }
    }
  }

  for (const field of ["relationships", "quantities", "limitations"]) {
    if (!Array.isArray(envelope[field])) {
      errors.push(`${field} must be an array.`);
    }
  }

  if (!isObject(envelope.originalRecord)) {
    errors.push("originalRecord must be an object.");
  } else {
    for (const field of ["provenance", "synthetic"]) {
      if (
        Object.hasOwn(envelope.originalRecord, field) &&
        envelope.originalRecord[field] !== envelope[field]
      ) {
        errors.push(
          `originalRecord.${field} must match the normalized envelope.`
        );
      }
    }
  }

  if (Array.isArray(envelope.relationships)) {
    envelope.relationships.forEach((relationship, index) => {
      const prefix = `relationships[${index}]`;

      if (!isObject(relationship)) {
        errors.push(`${prefix} must be an object.`);
        return;
      }

      for (const field of [
        "relationshipId",
        "relationshipType",
        "basis",
        "status",
      ]) {
        if (!isNonEmptyString(relationship[field])) {
          errors.push(`${prefix}.${field} must be a non-empty string.`);
        }
      }

      for (const endpointName of ["from", "to"]) {
        const endpoint = relationship[endpointName];

        if (!isObject(endpoint)) {
          errors.push(`${prefix}.${endpointName} must be an object.`);
          continue;
        }

        for (const field of [
          "identifierType",
          "identifierValue",
          "evidenceId",
        ]) {
          if (!isNonEmptyString(endpoint[field])) {
            errors.push(
              `${prefix}.${endpointName}.${field} must be a non-empty string.`
            );
          }
        }
      }

      if (
        isNonEmptyString(relationship.basis) &&
        !PROVENANCE_VALUES.has(relationship.basis)
      ) {
        errors.push(
          `${prefix}.basis must be PUBLIC_PRIMARY_SOURCE, SYNTHETIC_DEMO_DATA or UNKNOWN.`
        );
      }

      if (!VERIFICATION_STATUSES.has(relationship.status)) {
        errors.push(`${prefix}.status has an unsupported value.`);
      }

      if (
        isSyntheticEnvelope &&
        relationship.basis === "PUBLIC_PRIMARY_SOURCE"
      ) {
        errors.push(
          `${prefix}.basis cannot be PUBLIC_PRIMARY_SOURCE in a synthetic envelope.`
        );
      }

      if (
        relationship.status === "VERIFIED" &&
        (
          isSyntheticEnvelope ||
          envelope.provenance === "UNKNOWN" ||
          relationship.basis !== "PUBLIC_PRIMARY_SOURCE"
        )
      ) {
        errors.push(
          `${prefix}.status cannot be VERIFIED for synthetic, unknown-envelope or non-public provenance.`
        );
      }

      if (
        relationship.supportingEvidenceIds !== undefined &&
        !Array.isArray(relationship.supportingEvidenceIds)
      ) {
        errors.push(
          `${prefix}.supportingEvidenceIds must be an array.`
        );
      }

      if (Array.isArray(relationship.supportingEvidenceIds)) {
        relationship.supportingEvidenceIds.forEach((evidenceId, idIndex) => {
          if (!isNonEmptyString(evidenceId)) {
            errors.push(
              `${prefix}.supportingEvidenceIds[${idIndex}] must be a non-empty string.`
            );
          }
        });
      }

      if (
        relationship.limitations !== undefined &&
        !Array.isArray(relationship.limitations)
      ) {
        errors.push(`${prefix}.limitations must be an array.`);
      }

      if (Array.isArray(relationship.limitations)) {
        relationship.limitations.forEach((limitation, limitationIndex) => {
          if (typeof limitation !== "string") {
            errors.push(
              `${prefix}.limitations[${limitationIndex}] must be a string.`
            );
          }
        });
      }
    });
  }

  if (Array.isArray(envelope.quantities)) {
    envelope.quantities.forEach((quantity, index) => {
      const prefix = `quantities[${index}]`;

      if (!isObject(quantity)) {
        errors.push(`${prefix} must be an object.`);
        return;
      }

      for (const field of [
        "quantityId",
        "quantityType",
        "unit",
        "state",
        "evidenceId",
        "provenance",
        "verificationStatus",
      ]) {
        if (!isNonEmptyString(quantity[field])) {
          errors.push(`${prefix}.${field} must be a non-empty string.`);
        }
      }

      if (
        isNonEmptyString(quantity.provenance) &&
        !PROVENANCE_VALUES.has(quantity.provenance)
      ) {
        errors.push(
          `${prefix}.provenance must be PUBLIC_PRIMARY_SOURCE, SYNTHETIC_DEMO_DATA or UNKNOWN.`
        );
      }

      if (
        isSyntheticEnvelope &&
        quantity.provenance === "PUBLIC_PRIMARY_SOURCE"
      ) {
        errors.push(
          `${prefix}.provenance cannot be PUBLIC_PRIMARY_SOURCE in a synthetic envelope.`
        );
      }

      if (
        quantity.value !== null &&
        (
          typeof quantity.value !== "number" ||
          !Number.isFinite(quantity.value) ||
          quantity.value < 0
        )
      ) {
        errors.push(`${prefix}.value must be a non-negative number or null.`);
      }

      if (
        !VERIFICATION_STATUSES.has(quantity.verificationStatus)
      ) {
        errors.push(
          `${prefix}.verificationStatus has an unsupported value.`
        );
      }

      if (
        quantity.verificationStatus === "VERIFIED" &&
        (
          isSyntheticEnvelope ||
          envelope.provenance === "UNKNOWN" ||
          quantity.provenance !== "PUBLIC_PRIMARY_SOURCE"
        )
      ) {
        errors.push(
          `${prefix}.verificationStatus cannot be VERIFIED for synthetic, unknown-envelope or non-public provenance.`
        );
      }

      if (
        quantity.associatedIdentifiers !== undefined &&
        !isObject(quantity.associatedIdentifiers)
      ) {
        errors.push(
          `${prefix}.associatedIdentifiers must be an object.`
        );
      }

      if (isObject(quantity.associatedIdentifiers)) {
        for (const [identifierName, identifierValue] of
          Object.entries(quantity.associatedIdentifiers)) {
          if (
            identifierValue !== null &&
            !isNonEmptyString(identifierValue)
          ) {
            errors.push(
              `${prefix}.associatedIdentifiers.${identifierName} must be a non-empty string or null.`
            );
          }
        }
      }

      if (
        quantity.limitations !== undefined &&
        !Array.isArray(quantity.limitations)
      ) {
        errors.push(`${prefix}.limitations must be an array.`);
      }

      if (Array.isArray(quantity.limitations)) {
        quantity.limitations.forEach((limitation, limitationIndex) => {
          if (typeof limitation !== "string") {
            errors.push(
              `${prefix}.limitations[${limitationIndex}] must be a string.`
            );
          }
        });
      }
    });
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}