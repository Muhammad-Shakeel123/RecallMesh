# Local deterministic collection demo

This offline demo exercises the existing Coordinator Collection Core and CLI with three independent partner response fixtures. **Every partner record in these fixtures is synthetic demonstration data** (`SYNTHETIC_DEMO_DATA`); none is an authentic partner response. It does not contact a partner or change partner-site data.

## Run it

From the repository root:

```sh
node apps/coordinator/demo/run-demo.js
```

The demo prints one machine-readable JSON result to stdout and exits with code `2`, because the collection is partial. A valid grant is verified for each partner; the Retailer fixture explicitly marks its response incomplete, and the Manufacturer has conflict and rejected evidence.

## Expected result

- Manufacturer: `incomplete` — one same-partner duplicate pair coalesces, one same-partner conflict group remains, one cross-partner collision member remains, and one record without an evidence ID is rejected.
- Distributor: `success` — one complete, valid synthetic record is accepted.
- Retailer: `incomplete` — includes the other cross-partner collision member and does not assert completion.
- Collection status: `partial`.
- Summary counts: 3 partners, 1 success, 2 incomplete, 9 records received, 3 eligible, 1 rejected, 2 conflict groups, 1 coalesced duplicate, and 4 unresolved entries (including the rejected missing-ID record's unidentified entry).
- Both conflict groups remain visible and all their members are excluded from eligible evidence, reconciliation and Decision Engine input.
- Final review posture: `HUMAN_REVIEW_REQUIRED`.
- `transportIntegrity` is `NOT_VERIFIED`; the existing Core field `dpopVerification` is `NOT_PERFORMED`.

All fixture evidence has `provenance: "SYNTHETIC_DEMO_DATA"` and `synthetic: true`. The demo uses fictional identifiers, empty item/lot/shipment arrays and no relationship assertions. It does not represent CPSC records or imply item-to-lot mappings. Public-source evidence is distinguishable by `PUBLIC_PRIMARY_SOURCE` provenance and `synthetic: false`; no public-source evidence is included in this demo.

## Ephemeral signing material

Each run creates fresh in-memory Ed25519 signing and DPoP key pairs through the existing safe protocol test helper. It signs short-lived grants using the existing grant claim format, pins the generated public signing key in the local input, and computes a real DPoP confirmation-key thumbprint. Private keys are not written or printed; JavaScript does not guarantee memory clearing. The generated CLI input exists only in a unique operating-system temporary directory and is removed by the runner after the CLI returns.

The CLI prepares DPoP context but does not verify a DPoP proof. This demo does not provide replay protection, transport authentication, partner consent, live partner collection or autonomous recall actions.
