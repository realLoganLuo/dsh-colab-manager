# Changelog

All notable changes to **DSH Colab Manager** are documented in this file.

## [0.1.0] - 2026-12-29

### Added
- Official DeepSeek Harness plugin package (`DshPackageManifest` v1) with right-sidebar Start Guide card (`order: 40`, directly below Browser and above More Tools) featuring live connection status badge.
- Native DSH `--dsw-*` token UI with Dark/Light theme adaptation, responsive narrow-pane layout, keyboard accessibility, and Chinese (`zh-CN`) / English (`en-US`) localization.
- `ColabProvider` abstraction with `ColabCliProvider` (real official `google-colab-cli` integration) and gated `MockColabProvider` (test/sandbox scenarios).
- Live Compute Units balance, consumption rate, active runtime count, eligible GPU/TPU discovery, and transparent remaining-time estimation with provenance badges and manual local fallback estimator.
- Full Runtime lifecycle separation: Connect (attach or create with cost warning), Disconnect (detach client only with billing reminder), Reconnect (attach existing first), Terminate & Release (dangerous confirmation modal), and Switch GPU safety check.
- Read-only GPU monitoring (on-demand / low-frequency when visible and kernel IDLE, never used as keep-alive).
- Multi-session management distinguishing plugin-managed vs. external runtimes.
- Optional non-invasive `LocalModelServiceAdapter` separating 8 diagnostic layers (`Colab bootstrap failed`, `RuntimeError: Connection was lost`, `colab_proxy_error`, `HTTP 502`, `Connection timeout`, `HTTP 412`).
- Toggleable bottom status bar pill via official `conversation.input.dock` slot and `ctx.shortcuts` command registration.
- Plugin settings panel, multi-account cache isolation, secure log redaction, comprehensive unit/integration test suite, bundle auditor, and Codex Computer Use acceptance handoff documentation.
