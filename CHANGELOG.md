# Changelog

All notable changes to **DSH Colab Manager** are documented in this file.

## [0.1.0] - 2026-12-31

### Added
- Official DeepSeek Harness plugin package (`DshPackageManifest` v1) with right-sidebar Start Guide card (`order: 40`, directly below Browser and above More Tools) featuring a live connection status badge.
- Native DSH `--dsw-*` token UI with Dark/Light theme adaptation, responsive narrow-pane layout, keyboard accessibility, and Chinese (`zh-CN`) / English (`en-US`) localization.
- `ColabProvider` abstraction with `ColabCliProvider` (official `google-colab-cli` integration) and gated `MockColabProvider` (test/sandbox scenarios).
- Live Compute Units balance, consumption rate, active runtime count, eligible GPU/TPU discovery, and transparent remaining-time estimation with provenance badges and manual local fallback estimator.
- On-demand & opt-in **scheduled GPU availability probing** (`/api/dsh-colab-manager/availability/{probe,stop,status}`): sequential single-shot capacity checks with automatic immediate VM release when allocated, per-account persistent results (30-minute freshness window), dual-shape `A100` Standard vs. High-RAM badges, and configurable intervals (`10 / 15 / 30 / 60` min) that automatically pause while any cloud runtime is active.
- Full Runtime lifecycle separation: Connect (attach or one-click allocate with cost warning), Disconnect (detach client only with billing reminder), Reconnect (attach existing first), Terminate & Release (dangerous confirmation modal), and Switch GPU safety check.
- Read-only GPU monitoring (on-demand / low-frequency when visible and kernel `IDLE`, never used as keep-alive).
- Multi-session management distinguishing plugin-managed vs. external runtimes.
- Optional non-invasive `LocalModelServiceAdapter` separating 8 diagnostic layers (`Colab bootstrap failed`, `RuntimeError: Connection was lost`, `colab_proxy_error`, `HTTP 502`, `HTTP 503`, `HTTP 412`, `Connection timeout`).
- Toggleable bottom status bar pill via official `conversation.input.dock` slot and `ctx.shortcuts` command registration.
- Plugin settings panel, multi-account cache isolation, secure log redaction, comprehensive unit/integration test suite (16 tests), bundle security auditor, and full bilingual (English + 简体中文) user & installation guides.

### Fixed
- Disabled hidden `google-colab-cli` retry backoff on runtime creation (`COLAB_CLI_ASSIGN_RETRIES=0`) so `HTTP 503` / capacity failures fail fast (~30–40s) instead of hanging for 3+ minutes and reporting a misleading 150s timeout.
- Immediate `NO_CAPACITY` card state update, modal close, top warning banner, and scroll-to-diagnostic feedback on `HTTP 503` / `HTTP 412` allocation failures.
- Aligned `H100` and `G4` as fixed High-RAM (`HIGH_MEM_ONLY`) across `estimator.ts`, `provider.ts`, and `colab_bridge.py`, and made `colab_bridge.py` compatible with both `HIGH_MEM_MACHINES` and `HIGH_MEM_ONLY_ACCELERATORS`.
- Removed the redundant optional session name input from the Create Runtime modal so users can confirm allocation in one click (session name auto-generated as `dsh-cm-<gpu>-xxxx`).
- Added live elapsed-seconds progress banner and cancel support to both Create Runtime and Switch GPU modals.
- Fixed Settings `draft` state not syncing when parent `settings` prop updates.
- Paired primary buttons with `--dsw-alias-label-primary-foreground` for proper Dark/Light mode contrast.
