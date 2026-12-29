# DSH Colab Manager (`dsh-colab-manager`)

[简体中文](README.zh-CN.md) | English

A production-ready, open-source **Google Colab GPU Resource Manager** plugin for [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness).

Inspect your remaining Compute Units, discover eligible GPUs/TPUs, estimate remaining runtime transparently, safely manage Runtime lifecycle (**Connect**, **Disconnect**, **Reconnect**, **Terminate & Release**, **Switch GPU**), monitor GPU telemetry, and diagnose 8-layer Colab / local model proxy failures — all natively inside DeepSeek Harness.

## Highlights

- **Native Right-Sidebar Entry**: Mounted via DSH's official `sidebarRightTabs` (`order: 40`, directly below **Browser** and above **More Tools**) with a custom `sidebar.right.tab.guide.entry` card showing a linear GPU icon, title, subtitle, and live connection status badge.
- **DSH-Native Theme & Controls**: Styled strictly with `--dsw-*` design tokens for automatic Dark/Light mode, narrow-pane responsiveness, keyboard accessibility, and zero emoji icons.
- **Toggleable Bottom Status Pill**: Registered into the official multi-plugin `conversation.input.dock` slot (`A100 · 02:35:21 · 128.5 CU` / `Colab · Disconnected`) — clickable to open the panel and toggleable in Settings.
- **Strict Policy & Security Compliance**: Uses only the official `google-colab-cli` OAuth2 (OS Keychain) / ADC flow. Zero browser cookie scraping, zero token exposure to the UI, zero keep-alive hacks, and zero unintended GCP billing.
- **Honest Data Provenance**: Every metric distinguishes **Official Live**, **Runtime Sampled**, **Local Estimate**, **Manual Input**, or **Unavailable** — never coercing unknown values to `0`.
- **Safe Runtime Boundaries**: **Disconnect** detaches only the local client (with an explicit billing warning); **Terminate & Release** requires a destructive confirmation modal showing GPU, Runtime ID, uptime, and external/BUSY task warnings.
- **8-Layer Connection & Proxy Diagnostics**: Isolates Google Auth, Quota, Runtime Allocation, GPU Runtime, Local Client, Model Loading, Model Inference Proxy (`HTTP 502`, `Colab bootstrap failed`, `colab_proxy_error`, `RuntimeError: Connection was lost`), and DSH Provider Config.

## Quick Installation

See [docs/INSTALLATION.md](docs/INSTALLATION.md) for full install, upgrade, uninstall, and rollback steps.

```bash
# Install from packaged tarball into DSH desktop profile
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" plugin --profile desktop add ./dist/dsh-colab-manager-0.1.0.tgz
```

### Prerequisite for Live Colab Data
Install Google's official Colab CLI (`google-colab-cli`) and sign in once via OAuth2:
```bash
uv tool install google-colab-cli
colab sessions
```
If `google-colab-cli` is not installed, the plugin still opens cleanly with a Guided Setup card, official Colab web links, and an optional local Manual Estimator mode.

## Documentation

- [Technical Feasibility & Capability Matrix](docs/FEASIBILITY.md)
- [Architecture Overview](docs/ARCHITECTURE.md)
- [Google & DSH Compliance Policy](docs/COMPLIANCE.md)
- [Installation, Uninstall & Rollback](docs/INSTALLATION.md)
- [Development & Testing Guide](docs/DEVELOPMENT.md)
- [Troubleshooting (HTTP 502 / Bootstrap / Connection Lost)](docs/TROUBLESHOOTING.md)
- [Known Limitations](docs/KNOWN_LIMITATIONS.md)
- [Codex Computer Use Acceptance Prompt](docs/CODEX_ACCEPTANCE_PROMPT.md)

## License

[Apache-2.0](LICENSE)
