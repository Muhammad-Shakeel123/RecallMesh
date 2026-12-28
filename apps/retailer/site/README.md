# Maple Demo Retail — Inventory Evidence Site

A read-only synthetic demonstration partner site for RecallMesh.

## Evidence dataset

The site loads data/evidence.json.

The dataset contains two synthetic retail inventory demonstration records.

## Provenance and limitations

- Every record is labelled SYNTHETIC_DEMO_DATA.
- Shipment references, lot associations, received quantities, sold quantities and held quantities are invented demonstration data.
- Lot associations are explicitly marked SYNTHETIC_UNVERIFIED_ASSOCIATION.
- Received quantity is reconciled as sold quantity plus held quantity in the demonstration records.
- This arithmetic validates only the synthetic example; it does not establish actual commercial inventory.
- No real retailer, customer, sale or inventory records are represented.
- The site is read-only and does not modify inventory.

## Local validation

From the RecallMesh repository root, run:

node --test apps/retailer/site/tests/evidence.test.mjs
