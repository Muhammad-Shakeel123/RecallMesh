# Sandbox Content Security Policy Requirement



Status: LOCAL CONFIGURATION AND WORKER-LEVEL BROWSER EVIDENCE PRESENT - CSP HEADER OBSERVED 2026-12-28 - CURRENT DEPLOYMENT ENFORCEMENT UNVERIFIED



## Background



Upstream Agentify conformance testing verifies that the sandbox worker

must be served with its required Content-Security-Policy (CSP) header.



The positive control confirms that the coded tool can execute when the

required header is present.



The negative control removes the worker's CSP header. The sandbox must

then refuse untrusted tool execution. The page must not report the

coded tool as grounded.



## RecallMesh Requirement



1. The sandbox worker response must include the required CSP header.

2. Missing or ineffective CSP must fail closed.

3. Untrusted coded tool execution must be refused when the security

   policy cannot be enforced.

4. A successful page load must never be treated as proof that sandbox

   execution is secure.

5. Apply the requirement consistently to all three independently

   deployed websites.



## Verification Required



Local `_headers` configuration is present in each of the three partner site directories for `runtime/sandbox-worker.js`. Local worker-level browser evidence exists. A static HTTP check on 2026-12-28 observed the configured CSP header for all three deployed worker URLs. That check predates the 2026-12-29 deployment; the latest deployment's response headers and browser enforcement have not been verified. Header presence alone does not prove effective enforcement.

To verify the current deployment:



- Verify the actual HTTP response headers for each deployed worker.

- Verify the required CSP directives are present and effective.

- Verify the worker refuses execution when the CSP header is absent.

- Verify normal sandbox behavior when the required header is present.



## Deployment Constraint



The repository contains local static `_headers` rules for the three partner websites. The 2026-12-28 HTTP check showed these headers were served before the 2026-12-29 deployment. Confirm that the current deployment still serves the rules and that the browser enforces them as intended.



The host must be verified to apply the existing response-header configuration through the

selected hosting platform or server configuration.



Do not modify the pinned Agentify runtime to work around missing

hosting headers.



## Current Limitations



- This requirement is derived from upstream conformance behavior.

- Deployed hosting-level CSP enforcement has not been verified.

- Recording this requirement does not itself authorize a deployment or
  external security test.



Evidence informs decisions. Humans authorize actions.

