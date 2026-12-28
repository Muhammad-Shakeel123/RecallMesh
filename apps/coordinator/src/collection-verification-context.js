import { normalizeScope } from "@recallmesh/partner-evidence";

const PARTNER_IDS = Object.freeze(["manufacturer", "distributor", "retailer"]);
const ENDPOINTS = new Set(["device_authorization", "token", "collection"]);
const PURPOSE = "recall-evidence-review";

function requireText(value, label, maxLength = 512) {
  if (typeof value !== "string" || value.length === 0 || value.length > maxLength) {
    throw new TypeError(`${label} must be a non-empty string.`);
  }
  return value;
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Build inputs for the existing grant verifier and partner-side DPoP verifier. */
export function buildPartnerVerificationContext(input, partnerRegistry) {
  if (!isObject(input) || !isObject(partnerRegistry)) {
    throw new TypeError("Collection verification input and partner registry are required.");
  }
  const { partnerId } = input;
  if (!PARTNER_IDS.includes(partnerId)) throw new TypeError("Unsupported partnerId.");

  const partner = partnerRegistry[partnerId];
  if (!isObject(partner) || !isObject(partner.trustedKey)) {
    throw new TypeError(`Trusted configuration for ${partnerId} is required.`);
  }
  const issuer = requireText(partner.issuer, "Partner issuer");
  if (partner.trustedKey.issuer !== issuer || partner.trustedKey.partnerId !== partnerId) {
    throw new TypeError("Trusted key issuer and partner binding do not match the registry entry.");
  }
  if (input.purpose !== PURPOSE) throw new TypeError("Unsupported collection purpose.");
  const scope = normalizeScope(input.scope);
  if (scope.partnerId !== partnerId) throw new TypeError("Scope partnerId does not match the trusted partner.");

  const audience = requireText(input.audience, "Coordinator audience");
  const incidentId = requireText(input.incidentId, "Incident ID");
  const requestNonce = requireText(input.requestNonce, "Grant request nonce");
  const confirmationJkt = requireText(input.confirmationJkt, "Confirmation JWK thumbprint", 128);
  const authorizationId = requireText(input.authorizationId, "Authorization ID");
  if (!Number.isSafeInteger(input.nowSeconds)) throw new TypeError("nowSeconds must be an integer.");
  if (!ENDPOINTS.has(input.endpoint)) throw new TypeError("Unsupported DPoP endpoint.");

  const endpoint = partner.dpopEndpoints?.[input.endpoint];
  if (!isObject(endpoint) || typeof endpoint.method !== "string" || !/^[A-Z]+$/.test(endpoint.method)) {
    throw new TypeError("Configured DPoP method and endpoint are required.");
  }
  if (typeof endpoint.url !== "string") throw new TypeError("Configured DPoP URL is required.");
  const endpointUrl = new URL(endpoint.url);
  if (endpointUrl.protocol !== "https:" || endpointUrl.username || endpointUrl.password ||
      endpointUrl.search !== "" || endpointUrl.hash !== "" || /[?#]$/.test(endpoint.url)) {
    throw new TypeError("Configured DPoP URL must be an HTTPS endpoint without query or fragment.");
  }

  const grantExpected = {
    issuer,
    audience,
    partnerId,
    incidentId,
    purpose: PURPOSE,
    scope,
    requestNonce,
    confirmationJkt,
    nowSeconds: input.nowSeconds,
  };
  const dpopExpected = {
    method: endpoint.method,
    url: endpointUrl.href,
    partnerId,
    endpoint: input.endpoint,
    authorizationId,
    confirmationJkt,
    nowSeconds: input.nowSeconds,
  };
  if (input.accessToken !== undefined) {
    dpopExpected.accessToken = requireText(input.accessToken, "Access token");
  }

  return Object.freeze({
    partnerId,
    trustedKey: partner.trustedKey,
    grantExpected: Object.freeze(grantExpected),
    dpopExpected: Object.freeze(dpopExpected),
    dpopVerification: "NOT_PERFORMED",
    transportIntegrity: "NOT_VERIFIED",
  });
}
