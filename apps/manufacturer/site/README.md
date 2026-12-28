# DemoWorks Manufacturing — Recall Evidence Site

A read-only demonstration partner site for RecallMesh.

## Evidence dataset

The site loads data/evidence.json.

- CPSC-26-490: public primary-source recall information attributed to the U.S. Consumer Product Safety Commission, Recall 26-490.
- SYN-MFG-001: synthetic demonstration lot register. No actual production quantities or item-to-lot mappings are asserted.

## Source boundaries

The CPSC record lists 13 item numbers and 20 lot identifiers. The notice does not publish an item-to-lot mapping. This limitation is preserved as NOT_PUBLISHED_BY_CPSC.

The synthetic register is not an actual manufacturer production record. Its lot identifiers are included for demonstration only.

## Limitations

- Read-only evidence presentation.
- No production quantities are asserted.
- No item-to-lot mapping is inferred.
- Unknown information remains unknown.
- Synthetic records must not be treated as verified commercial evidence.

## Local validation

From the RecallMesh repository root, run:

node --test apps/manufacturer/site/tests/evidence.test.mjs
