# RecallMesh Partner Evidence Contract



**Version:** 1.0  

**Status:** Approved - 2026-12-25
**Scope:** Manufacturer, Distributor and Retailer partner evidence  

**Purpose:** Define a consistent, traceable and safety-conscious structure for evidence exchanged across RecallMesh partner agents.



---



## 1. Purpose and design principles



This contract defines how partner evidence is represented, classified, searched and retrieved across RecallMesh.



The contract is designed to:



- Preserve original evidence and its identifiers.

- Make evidence provenance and synthetic status explicit.

- Represent product, item, lot, shipment and quantity information without inventing relationships.

- Preserve uncertainty, missing information and conflicting records.

- Support deterministic evidence reconciliation.

- Keep all recall decisions under human control.



### Core principles



1. **Preserve source data:** Normalization must not overwrite or discard original records.

2. **No invented relationships:** Shared identifiers alone do not establish a verified relationship.

3. **Explicit provenance:** Public-source evidence and synthetic demonstration records must remain distinguishable.

4. **No false precision:** Unknown values must not be converted to zero or inferred values.

5. **Human decision authority:** Evidence matching does not constitute a recall decision or authorization to act.



---



## 2. Normalized evidence envelope



The proposed normalized envelope is:



```json

{

  "contractVersion": "1.0",

  "evidenceId": "original-record-id",

  "organization": "organization-name",

  "organizationRole": "Manufacturer",

  "recordType": "public_recall_notice",

  "provenance": "PUBLIC_PRIMARY_SOURCE",

  "synthetic": false,

  "sourceReference": null,

  "sourceDate": null,

  "retrievedAt": null,

  "identifiers": {

    "productFamily": null,

    "itemNumbers": \[],

    "lotIdentifiers": \[],

    "shipmentReferences": \[]

  },

  "relationships": \[],

  "quantities": \[],

  "limitations": \[],

  "originalRecord": {}

}

```



The envelope is a proposed additive representation. `originalRecord` retains the source record without semantic alteration.



### Field definitions



| Field | Meaning |

|---|---|

| `contractVersion` | Contract version used to interpret the envelope. |

| `evidenceId` | Stable evidence identifier, mapped to the original `recordId` where available. |

| `organization` | Partner organization associated with the evidence. |

| `organizationRole` | `Manufacturer`, `Distributor` or `Retailer`. |

| `recordType` | Original evidence record type. |

| `provenance` | Origin and evidence classification. |

| `synthetic` | Explicit indication that the record is synthetic demonstration data. |

| `sourceReference` | Source URL, document reference or other available source identifier. |

| `sourceDate` | Date stated by the source, if available. |

| `retrievedAt` | Time the evidence was retrieved by the system, if recorded. |

| `identifiers` | Product, item, lot and shipment identifiers explicitly present in the record. |

| `relationships` | Explicitly supported relationships between entities or records. |

| `quantities` | Quantities retaining their original meaning, unit and state. |

| `limitations` | Known gaps, ambiguities and restrictions on interpretation. |

| `originalRecord` | Unmodified original record. |



Optional values that are unavailable must remain `null`, empty or explicitly unspecified as appropriate. Missing information must never be represented as a factual zero.

The `identifiers` object is required. Adapters emit `productFamily`, `itemNumbers`, `lotIdentifiers` and `shipmentReferences`; `productFamily` may be `null`, and the three arrays may be empty. Consumers may omit an unavailable identifier member for backward compatibility. When present, `productFamily` must be a non-empty string or `null`, and array members must be non-empty strings. An adapter must reject a malformed supplied identifier rather than silently omit it, while retaining the source in `originalRecord`.

Additional identifier members are permitted for additive compatibility. When present, each must be a non-empty string, `null`, or an array of non-empty strings; empty arrays are allowed. Sparse arrays and malformed values are rejected.



---



## 3. Provenance and classification



The contract recognizes these provenance values:



| Value | Meaning |

|---|---|

| `PUBLIC_PRIMARY_SOURCE` | Evidence obtained from an identifiable public primary source. |

| `SYNTHETIC_DEMO_DATA` | Invented data used for demonstration or testing. |

| `UNKNOWN` | Origin cannot currently be established. |



`UNKNOWN` must only be used when the origin is genuinely unknown. It must not replace an available source classification.



### Classification rules



- Every evidence record must carry its own provenance classification.

- Organization-level classification is useful context but does not replace record-level provenance.

- `synthetic: true` must be used for synthetic demonstration records.

- A synthetic record must never be presented as a verified commercial, shipment or inventory record.
- A synthetic envelope must not contain nested evidence labeled `PUBLIC_PRIMARY_SOURCE` or nested evidence marked `VERIFIED`.
- A nested quantity or relationship may be `VERIFIED` only when the enclosing envelope is `PUBLIC_PRIMARY_SOURCE` and the nested quantity provenance or relationship basis is also `PUBLIC_PRIMARY_SOURCE`. An `UNKNOWN` envelope cannot contain `VERIFIED` nested quantities or relationships, even when the nested item is independently labeled as public. Independently classified nested evidence may remain `UNVERIFIED`, `CONFLICTING` or `UNKNOWN`.
- A public source does not automatically verify associations added by a demonstration dataset.
- Source dates and system retrieval timestamps are separate fields and must never be conflated.

If `originalRecord` supplies `provenance` or `synthetic`, each supplied value must exactly match the normalized envelope. The validator rejects contradictions and does not rewrite, omit or upgrade source-record fields.



---



## 4. Identifier semantics



Identifiers must be preserved exactly as supplied by their source.



Recognized identifier categories include:



- Product family

- Item or product number

- Lot or batch identifier

- Shipment reference

- Original evidence record ID



An identifier's presence does not establish a relationship with another identifier.



### Manufacturer-specific restriction



The current CPSC Recall 26-490 evidence lists item numbers and lot identifiers but does not publish their item-to-lot pairing.



Therefore:



- Preserve the item numbers and lot identifiers independently.

- Preserve the original `itemLotMapping` limitation.

- Do not generate item-to-lot relationships.

- Do not treat a matching lot identifier in synthetic partner records as independent verification of a manufacturer association.



---



## 5. Relationship representation



Relationships must be explicit and traceable.



Proposed relationship structure:



All relationship instances must follow the normalized structure defined in Section 5.1.

Supported relationship types may include `shipment_to_destination` and `lot_associated_with_shipment`, but each relationship must be supported by traceable evidence and retain its actual verification status.



### Relationship status



- `VERIFIED`: Supported by adequate identifiable evidence.

- `UNVERIFIED`: Suggested or represented, but not independently established.

- `CONFLICTING`: Available evidence disagrees.

- `UNKNOWN`: Insufficient information to establish status.



A relationship must not be marked `VERIFIED` merely because two records contain the same lot identifier, shipment reference or product description.

A relationship with `SYNTHETIC_DEMO_DATA` or `UNKNOWN` basis must not be marked `VERIFIED`.
Relationship provenance must be preserved independently from the provenance of the records it connects.
The enclosing-envelope restriction in Section 3 applies in addition to this relationship-basis rule.



---

### 5.1 Normalized relationship schema

Every normalized relationship must preserve its endpoints, evidence basis and verification status.

Proposed structure:

```json
{
  "relationshipId": "REL-001",
  "relationshipType": "lot_associated_with_shipment",
  "from": {
    "identifierType": "lotIdentifier",
    "identifierValue": "C1022",
    "evidenceId": "SYN-DIST-001"
  },
  "to": {
    "identifierType": "shipmentReference",
    "identifierValue": "SYN-SHIP-001",
    "evidenceId": "SYN-RET-001"
  },
  "basis": "SYNTHETIC_DEMO_DATA",
  "status": "UNVERIFIED",
  "supportingEvidenceIds": [
    "SYN-DIST-001",
    "SYN-RET-001"
  ],
  "limitations": [
    "Association is synthetic and has not been independently verified."
  ]
}
```
## 6. Quantity semantics



Quantities must retain their business meaning.



Recognized quantity types include:



| Quantity type | Meaning |

|---|---|

| `recallQuantity` | Quantity stated in a recall notice. |

| `quantityShipped` | Quantity recorded as shipped. |

| `quantityReceived` | Quantity recorded as received. |

| `quantitySold` | Quantity recorded as sold. |

| `quantityHeld` | Quantity recorded as held or retained. |



A quantity entry should preserve:



- Quantity type

- Numeric value, when supplied

- Unit

- Associated product, lot or shipment identifier, if explicitly established

- Source evidence ID

- Provenance

- Verification status



Quantities must not be combined into a generic total without preserving their meaning and source.



A numerical relationship that balances arithmetically does not establish that the underlying commercial records are authentic.



---

### 6.1 Normalized quantity schema

Every normalized quantity must preserve its business meaning, unit, evidence source and verification status.

Proposed structure:

```json
{
  "quantityId": "QTY-001",
  "quantityType": "quantityShipped",
  "value": 120,
  "unit": "units",
  "state": "SHIPPED",
  "associatedIdentifiers": {
    "productFamily": null,
    "itemNumber": null,
    "lotIdentifier": "C1022",
    "shipmentReference": "SYN-SHIP-001"
  },
  "evidenceId": "SYN-DIST-001",
  "provenance": "SYNTHETIC_DEMO_DATA",
  "verificationStatus": "UNVERIFIED",
  "limitations": [
    "Quantity and shipment association are synthetic demonstration data."
  ]
}
```
### 6.2 Quantity verification status

Every normalized quantity must use one of the following verification statuses:

| Status | Meaning |
|---|---|
| `VERIFIED` | The quantity is supported by adequate, traceable evidence within its stated scope. |
| `UNVERIFIED` | The quantity is recorded but has not been independently established. |
| `CONFLICTING` | Available evidence contains conflicting quantity information. |
| `UNKNOWN` | There is insufficient information to determine verification status. |

#### Verification rules

- `VERIFIED` does not automatically establish real-world inventory or commercial authenticity.
- Synthetic demonstration quantities must remain classified as synthetic, even if their internal structure or arithmetic is validated.

- A quantity with `SYNTHETIC_DEMO_DATA` or `UNKNOWN` provenance must not be marked `VERIFIED`.
- A quantity cannot be marked `VERIFIED` inside an `UNKNOWN` envelope, even if its own provenance is public.
- Verification of a numeric value does not automatically verify its associated lot, shipment or destination.
- Conflicting quantities must remain visible; do not silently select one value.
- Missing evidence must never be interpreted as confirmation.
- Verification status must remain traceable to supporting evidence.

## 7. Partner-specific interpretation



### Manufacturer



The current manufacturer dataset contains public primary-source recall evidence and synthetic demonstration records.



Requirements:



- Preserve the CPSC source reference and source date.

- Preserve published item numbers and lot identifiers independently.

- Retain the explicit limitation that item-to-lot mapping is not published by CPSC.

- Do not infer product-to-lot mappings from list position or ordering.

- Clearly identify any synthetic manufacturer-side demonstration records.



### Distributor



The current distributor dataset is classified as synthetic demonstration data.



Requirements:



- Shipment references, destinations, lot associations and quantities remain synthetic.

- Do not represent demonstration shipments as verified real-world distribution activity.

- Preserve the original record ID and movement status.

- Any relationship to manufacturer or retailer evidence must retain its synthetic or unverified status.



### Retailer



The current retailer dataset is classified as synthetic demonstration data.



Requirements:



- Inventory, shipment links, lot associations and quantities remain synthetic.

- Preserve received, sold and held quantities as separate semantic values.

- Do not represent arithmetic consistency as verification of actual stock.

- Do not present synthetic inventory as a real-world containment confirmation.



---



## 8. Search and retrieval response requirements



The existing partner evidence actions expose:



- `search_recall_evidence`

- `get_recall_evidence`



Their current organization-level response envelope should remain compatible while the evidence contract evolves.



Responses must:



1. Identify the organization and partner role.

2. Preserve the organization-level classification.

3. Preserve each returned record's original ID and record type.

4. Preserve record-level provenance and synthetic status.

5. Return source limitations with the relevant record.

6. Avoid silently converting uncertain relationships into confirmed matches.

7. Keep retrieval read-only.



Search results are candidate evidence, not proof of a verified match.



Retrieval must return the original evidence faithfully, subject to documented result limits.



---



## 9. Deterministic reconciliation safeguards



The contract supports deterministic reconciliation but does not authorize assumptions.



- Exact identifier matches may be reported as candidate matches.

- Conflicting identifiers must remain visible.

- Missing identifiers must not be reconstructed by guesswork.

- Synthetic associations must remain explicitly synthetic.

- Public-source limitations must travel with the evidence.

- Matching output must distinguish confirmed facts, candidate matches and unresolved relationships.

- An LLM may help explain evidence but must not independently determine batch identity or override deterministic evidence constraints.



---



## 10. Safety and operational boundaries



This contract does not authorize:



- Autonomous recall decisions.

- Autonomous approval or rejection of containment actions.

- Real-world inventory changes.

- Shipment cancellation or modification.

- Customer or partner notifications.

- External filings or regulatory submissions.

- Treating synthetic demonstration data as verified commercial evidence.



All consequential decisions remain subject to authorized human review.



Partner evidence actions remain read-only.



---



## 11. Compatibility and evolution



Contract adoption should be additive and backward-conscious.



- Preserve existing source record fields and identifiers.

- Do not silently rename or reinterpret existing fields.

- Introduce normalized fields without destroying original data.

- Document any future breaking changes with a contract version change.

- Keep the three partner datasets and their evidence classifications independently traceable.

- Test each partner's search and retrieval behavior against the same contract expectations.



The proposed contract does not itself implement runtime normalization or change partner action behavior.



---



## 12. Current evidence limitations



The current demonstration environment contains:



- Authentic public primary-source recall evidence from CPSC.

- Synthetic manufacturer demonstration records.

- Synthetic distributor records.

- Synthetic retailer records.



It does not contain independently verified real-world downstream shipment and retailer inventory records.



Consequently, end-to-end downstream traceability is demonstrated structurally, not established as a verified real-world supply-chain reconstruction.



---



## 13. Approval status

**Status: Approved — 2026-12-25**

This document establishes the approved Partner Evidence Contract v1.0 for RecallMesh Manufacturer, Distributor and Retailer evidence.

Approval establishes the evidence representation, provenance, relationship, quantity and interpretation rules.

Implementation status (non-normative; this note does not amend the approved v1.0 contract or its requirements): Contract normalization and validation, partner adapters, strict scope filtering, deterministic reconciliation, and the Coordinator collection and human-review core have local implementations and automated tests. This does not establish live cross-site collection, deployed behavior, or public deployment conformance.

This approval does not authorize live deployment, real-world inventory changes, autonomous recall decisions or external notifications.

**RecallMesh principle: Evidence informs decisions. Humans authorize actions.**
