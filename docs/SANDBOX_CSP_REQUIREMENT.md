# Sandbox Content Security Policy Requirement



Status: LOCAL CONFIGURATION PRESENT - LOCAL WORKER-LEVEL BROWSER EVIDENCE EXISTS - DEPLOYED ENFORCEMENT UNVERIFIED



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



Local `_headers` configuration is present in each of the three partner site directories for `runtime/sandbox-worker.js`. Local worker-level browser evidence exists. These facts do not prove that a hosting provider applies the headers or that the deployed response enforces them.

Before public release:



- Verify the actual HTTP response headers for each deployed worker.

- Verify the required CSP directives are present and effective.

- Verify the worker refuses execution when the CSP header is absent.

- Verify normal sandbox behavior when the required header is present.



## Deployment Constraint



The repository contains local static `_headers` rules for the three partner websites. Public hosting configuration and deployed response behavior remain unverified; confirm that the selected host interprets and serves these rules as intended.



The host must be verified to apply the existing response-header configuration through the

selected hosting platform or server configuration.



Do not modify the pinned Agentify runtime to work around missing

hosting headers.



## Current Limitations



- This requirement is derived from upstream conformance behavior.

- Deployed hosting-level CSP enforcement has not been verified.

- No live deployment or external security test is authorized by

  recording this requirement.



Evidence informs decisions. Humans authorize actions.

