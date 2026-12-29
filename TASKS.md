# TASKS — DSH Colab Manager (`dsh-colab-manager` v0.1.0)

Last updated: 2026-12-29

## Status Legend
- `[x]` Completed & verified
- `[-]` In progress
- `[ ]` Pending
- `[!]` Waiting for independent actor (Codex Computer Use)

## Phase 1 — Technical Research & Feasibility
- [x] Inspect installed DeepSeek Harness Desktop (`0.4.0-rc.1`), official plugin manifest (`DshPackageManifest` v1), Cordis host/client lifecycle, `ctx.connection.fetch.register`, `window.__ModuleLoader__`, and all official UI slots (`sidebarRightTabs`, `sidebar.right.tab.guide.entry`, `sidebar.right.pane.tab`, `sidebar.right.pane.tab.title`, `conversation.input.dock`, `shortcuts`).
- [x] Inspect official `google-colab-cli` (`0.8.1`) authentication (`oauth2` via OS keyring / `adc`), live `ccu-info` schema, `assignments` / `assign` / `unassign` / `url` / `restart-kernel`, and Google Colab / Google AI Ultra official policies.
- [x] Inspect existing local `colab-qwen4` model proxy (`host.mjs`, `settings.json`, redacted `proxy.log`) to map all 8 diagnostic layers (`Colab bootstrap failed`, `RuntimeError: Connection was lost`, `colab_proxy_error`, `HTTP 502`, `Connection timeout`, `412 Allocation refused`).
- [x] Verify Antigravity <-> Codex Computer Use boundary (Codex Computer Use requires Codex Desktop App runtime IPC env vars; handoff via complete self-contained prompt & acceptance package).
- [x] Author `docs/FEASIBILITY.md` with complete Technical Capability Matrix and official references.

## Phase 2 — Architecture & Host Backend
- [x] Implement domain models, 8-layer state machine, quota/remaining-time estimator, error taxonomy, retry policy, and PII/token redactor (`src/shared/`).
- [x] Implement official `google-colab-cli` Python bridge (`scripts/colab_bridge.py`) with strict zero-token-exposure guarantee, real read-only metrics sampling on IDLE sessions, and faithful field-presence preservation.
- [x] Implement `ColabProvider` abstraction (`ColabCliProvider` + gated 12-scenario `MockColabProvider`), optional non-invasive `LocalModelServiceAdapter`, persistent multi-account state store, and DSH Host Cordis plugin (`src/host/`, `src/index.ts`).

## Phase 3 — Native DSH Client UI
- [x] Implement i18n (`zh-CN` / `en-US` with full key parity), strict `hasOwn` field-presence renderer (`无字段` vs `暂不可获取` vs `0`), DSH token-native stylesheet (`--dsw-*`, Dark/Light responsive, zero emojis).
- [x] Implement custom `sidebar.right.tab.guide.entry` card (`order: 40`, directly below 浏览器 / above 更多工具, with linear GPU icon, title, subtitle, and right-aligned live connection status pill).
- [x] Implement main `ColabManagerPanel` (top toolbar, account & quota with manual fallback estimator, current runtime + telemetry, GPU list with Connect/Disconnect/Reconnect/Terminate/Switch flows, dangerous action confirmation modals, multi-session & 8-layer diagnostics, settings, onboarding wizard).
- [x] Implement compact `conversation.input.dock` bottom status bar pill (clickable to open panel, hover summary, toggleable in Settings) and `ctx.shortcuts` registration.

## Phase 4 — Verification, Packaging & Local Install
- [x] Implement build script (`scripts/build.mjs`), static/lint/portability checker (`scripts/check.mjs`), bundle & secret/PII auditor (`scripts/audit-bundle.mjs`).
- [x] Write comprehensive unit tests (`tests/unit-core.test.mjs`) and integration/mock tests (`tests/integration-host-client.test.mjs`) — 15/15 PASS.
- [x] Run full verification pipeline (`npm run verify`) + live read-only Colab bridge probe + build release tarball (`dist/dsh-colab-manager-0.1.0.tgz`).
- [x] Install `dsh-colab-manager` into local DSH `desktop` profile via official `dsh plugin --profile desktop add` and verify clean manifest/compatibility validation.

## Phase 5 — Documentation & Codex Computer Use Handoff
- [x] Write `README.md`, `README.zh-CN.md`, `AGENTS.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `SECURITY.md`, `PRIVACY.md`, `LICENSE`, `docs/ARCHITECTURE.md`, `docs/FEASIBILITY.md`, `docs/DEVELOPMENT.md`, `docs/INSTALLATION.md`, `docs/COMPLIANCE.md`, `docs/TROUBLESHOOTING.md`, `docs/KNOWN_LIMITATIONS.md`, `docs/TEST_ENVIRONMENT.md`, `docs/ACCEPTANCE_CHECKLIST.md`, `docs/ACCEPTANCE_REPORT_TEMPLATE.md`, `docs/CODEX_ACCEPTANCE_PROMPT.md`.
- [x] Create clean local Git commit(s) (no remote push).
- [!] Hand off `docs/CODEX_ACCEPTANCE_PROMPT.md` to user for independent Codex Computer Use desktop acceptance; read `docs/acceptance/ACCEPTANCE_REPORT.md` & `acceptance-result.json` afterward to close any findings in `docs/acceptance/FIX_LOG.md`.
