# Development & Testing Guide

## Prerequisites
- **Node.js**: `>= 22.19.0` (tested on `24.15.0` / DSH bundled `24.22.3`)
- **Bun**: `>= 1.3` (used by `scripts/build.mjs` to bundle Host ESM and Client CJS `__ModuleLoader__` modules)
- **Python 3**: for `py_compile` verification and optional live `google-colab-cli` bridge testing

## Repository Commands

```bash
# Build Host (`lib/index.js`, `lib/index.d.ts`) and Client (`lib/client.js`)
npm run build

# Static checks (no `any`, no personal paths/emails/secrets, no emoji UI icons, Python syntax check)
npm run lint

# Run unit tests (quota math, state machines, error taxonomy, retries, privacy, i18n, field presence)
npm run test:unit

# Run integration & mock provider tests (all 12 scenarios, Cordis host routes, __ModuleLoader__ client mount)
npm run test:integration

# Run complete verification suite (build + static checks + all tests + bundle security audit)
npm run verify

# Build distributable tarball into dist/dsh-colab-manager-0.1.0.tgz
npm run pack:release
```

## Enabling Mock Scenarios During Local Development / Safe Error UI Testing

Mock mode is **strictly disabled by default** in production builds. To test error states (`bootstrap_502`, `auth_expired`, `allocation_failed`, `zero_balance`, `incomplete_data`, etc.) safely without disrupting your real Google account or network:

1. Pass `{ allowMockMode: true }` in your dev profile's `cordis.patch.yml` override for `dsh-colab-manager` (or set `DSH_COLAB_ALLOW_MOCK=1` when launching a dedicated dev DSH instance).
2. Switch scenarios via `POST api/dsh-colab-manager/mock/scenario` with `{"scenario": "<id>"}` (or `{"scenario": null}` to return to live mode).
3. Available scenarios: `healthy`, `zero_balance`, `no_gpus`, `connected_gpu`, `allocation_failed`, `runtime_reclaimed`, `auth_expired`, `multi_runtime`, `network_error`, `bootstrap_502`, `incomplete_data`, `unsupported_capability`.

## Packaging Checklist Before Any Public Release
1. Run `npm run verify` and confirm 100% pass.
2. Run `npm run pack:release` and inspect tarball contents with `tar -tzf dist/dsh-colab-manager-0.1.0.tgz`.
3. Verify `scripts/audit-bundle.mjs` reports zero secrets, zero personal paths, and valid DSH client externals (`react`, `react/jsx-runtime`, `react-dom` only).
4. Complete real-desktop Codex Computer Use acceptance (`docs/CODEX_ACCEPTANCE_PROMPT.md`).
