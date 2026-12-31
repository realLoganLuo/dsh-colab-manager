# Compliance Policy (Google Colab, Gemini & DeepSeek Harness)

This document details how **DSH Colab Manager** (`dsh-colab-manager`) enforces Google Terms of Service, Google Colab usage policies, Google API Services User Data Policy, and DeepSeek Harness plugin specifications.

## 1. Google & Colab Policy Compliance

1. **Official Authentication Only**
   - Uses official `google-colab-cli` OAuth2 InstalledAppFlow (stored in OS Keychain via `keyring`) or Google Application Default Credentials (`gcloud auth application-default login`).
   - Never reads, extracts, or imports browser cookies or browser session databases.
   - Never simulates Google login pages or bypasses CAPTCHA, 2FA, or risk checks.
2. **Strict Token & PII Isolation**
   - OAuth access tokens, refresh tokens, client secrets, and Colab `runtimeProxyInfo.token` values never leave the local Node/Python host process.
   - HTTP/IPC responses to the DSH UI strictly exclude all secret fields.
   - Logs and error diagnostics pass through `redactSensitiveText()` to strip `Bearer ...`, `ya29.*`, `access_token`, `refresh_token`, and `client_secret` patterns.
   - User emails are masked in the UI by default (e.g., `a***z@example.com`).
3. **Consumer Entitlements vs. Google Cloud Billing**
   - Uses only personal Google Colab entitlements (Free / Pro / Pro+ / Google AI Ultra) via `google-colab-cli`.
   - Never creates Google Cloud projects, never enables paid GCP APIs, and never incurs Google Cloud Compute Engine / Colab Enterprise charges.
4. **No Anti-Abuse / Keep-Alive Circumvention**
   - Zero background keep-alive pings, zero synthetic notebook clicks, and zero idle-timeout bypass mechanisms.
   - GPU metrics collection is disabled for `BUSY` kernels, pauses when the panel is hidden/closed, respects rate limits, and is strictly read-only.
   - Runtime **Disconnect** (detach local client) and **Terminate & Release** (stop remote VM) are strictly separated, with explicit billing warnings and a destructive confirmation modal.
5. **Honest Data Representation**
   - Every displayed metric distinguishes its provenance: **Official Live** (`official_live`), **Runtime Sampled** (`runtime_sampled`), **Local Estimate** (`local_estimate`), or **Manual Input** (`manual_input`).
   - Unknown or omitted API fields are never fabricated or coerced to `0`.
   - Dynamic CU/hr rates and non-guaranteed GPU inventory are clearly disclosed per the official [Google Colab FAQ](https://research.google.com/colaboratory/faq.html).

## 2. DeepSeek Harness Plugin Specification Compliance

- Standard `DshPackageManifest` (`manifestVersion: 1`) with `dsh.bundle.patch`, `dsh.client`, `icon.svg`, and `locale/{zh,en}.json`.
- Zero modification to `/Applications/DeepSeek Harness.app`, its ASAR archive, or its macOS code signature.
- Carrier-neutral host routes registered exclusively via `ctx.connection.fetch.register('/api/dsh-colab-manager/...')`, protected by DSH's `owner` principal authentication and origin-trust fence.
- Official UI slots only: `sidebarRightTabs`, `sidebar.right.tab.guide.entry`, `sidebar.right.pane.tab`, `sidebar.right.pane.tab.title`, `conversation.input.dock`, and `shortcuts`.
- Full cleanup on plugin unload/reload via `ctx.effect()`.
