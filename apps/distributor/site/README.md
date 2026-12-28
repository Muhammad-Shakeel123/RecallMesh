# Northstar Demo Distribution — Shipment Evidence Site

A read-only synthetic demonstration partner site for RecallMesh.

## Evidence dataset

The site loads data/evidence.json.

The dataset contains two synthetic shipment demonstration records.

## Provenance and limitations

- Every shipment record is labelled SYNTHETIC_DEMO_DATA.
- Shipment references, destinations, lot associations and quantities are invented demonstration data.
- Lot identifiers are references to identifiers listed in the CPSC recall notice; their association with these shipments is not verified.
- Quantity state is explicitly recorded and must not be interpreted as received, sold or remaining inventory.
- No actual distributor or commercial shipment records are represented.
- The site is read-only and does not modify shipment records.

## Local validation

From the RecallMesh repository root, run:

node --test apps/distributor/site/tests/evidence.test.mjs
