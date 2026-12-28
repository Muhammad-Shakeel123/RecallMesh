export { normalizeEvidence } from "./normalize.js";
export { validateEvidenceEnvelope } from "./validate.js";

export { adaptManufacturerEvidence } from "./adapters/manufacturer.js";
export { adaptDistributorEvidence } from "./adapters/distributor.js";
export { adaptRetailerEvidence } from "./adapters/retailer.js";

export {
  canonicalizeJcs,
  digestScope,
  filterPartnerRecords,
  normalizeScope,
  parseJsonStrict,
  scopeMatchesRecord,
} from "./protocol/scope.js";

export {
  createJwkThumbprint,
  createKeyFingerprint,
  verifyGrant,
} from "./protocol/grant.js";
export { normalizeDpopHtu, verifyDpopProof } from "./protocol/dpop.js";
