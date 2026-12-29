# Security Policy

## Reporting a Vulnerability

Please report security issues privately through repository security advisories before public disclosure. Do not post OAuth tokens, access keys, or private logs in public issues.

## Security Architecture

- **No Shell Execution**: All subprocess invocations use `spawn(..., { shell: false })` with strict allowlists (`H100`, `G4`, `A100`, `L4`, `T4`, `V6E1`, `V5E1`, `CPU`) and regex validation for session names and endpoints.
- **Zero UI Credential Exposure**: OAuth and runtime proxy bearer tokens stay inside the local CLI keyring / host bridge and are never serialized to the renderer.
- **DSH Owner Auth Fence**: All `/api/dsh-colab-manager/*` routes are registered through DSH's `ctx.connection.fetch.register`, enforcing owner-only admission and trusted-origin verification.
- **Log Redaction**: Diagnostic outputs strip Bearer tokens, Google OAuth `ya29.*` strings, and credential key-value pairs before display or clipboard copy.
- **Safe Destructive Boundaries**: Runtime termination requires explicit user confirmation; retries never automatically duplicate paid `createRuntime` or `terminateRuntime` operations.
