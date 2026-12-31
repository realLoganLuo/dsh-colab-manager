# DSH Colab Manager (`dsh-colab-manager`)

**English** | [简体中文](README.zh-CN.md)

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)
[![DSH](https://img.shields.io/badge/DeepSeek%20Harness-%3E%3D%200.2.2--rc.1-4d6bfe)](https://github.com/deepseek-ai/deepseek-harness)
[![Release](https://img.shields.io/github/v/release/realLoganLuo/dsh-colab-manager)](https://github.com/realLoganLuo/dsh-colab-manager/releases/latest)

A native, open-source **Google Colab GPU Resource Manager** plugin for [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness).

Check remaining **Compute Units**, see which GPUs actually have **live capacity** via on-demand or scheduled probing, allocate/connect/release runtimes safely, monitor GPU telemetry, and pinpoint 8-layer Colab / model proxy failures — right inside the DSH right sidebar.

---

## Key Features

- **Native Right-Sidebar Entry**: Registers in DSH's official `sidebarRightTabs` (`order: 40`, directly below **Browser** and above **More Tools**) with a live connection badge.
- **Toggleable Bottom Status Pill**: Compact status indicator in `conversation.input.dock` (`A100 · 02:35:21 · 128.5 CU` or `Colab · Disconnected`). Click to jump straight into the panel, or hide it in Settings.
- **Live Compute Units & Honest Provenance**: Every metric is labeled **Official Live**, **Runtime Sampled**, **Local Estimate**, **Manual Input**, or **Unavailable** — never coercing unknown/omitted fields into fake `0`s.
- **GPU Availability Probing (On-Demand + Scheduled)**:
  - Check **all target GPUs** sequentially or click **Probe** on a single card to test real capacity (Google Colab provides no read-only stock API, so each probe calls `colab new` once and **immediately releases** the VM if allocated).
  - Dual-shape cards like **`A100`** display separate **Standard (40 GB)** and **High-RAM (80 GB)** status badges.
  - Optional **auto-check scheduler** (`10 / 15 / 30 / 60` min) runs only when authenticated, idle, and zero cloud runtimes are active.
- **Instant `No Capacity` Feedback (`HTTP 503` / `412`)**: Disables hidden CLI backoff retries so capacity failures return in ~30–40s instead of hanging for 3+ minutes, immediately marking that GPU card **No Capacity** with timestamp and HTTP code.
- **Safe Runtime Lifecycle**:
  - **One-Click Allocate & Connect**: Shows cost warning and GPU summary; auto-generates session names (`dsh-cm-<gpu>-xxxx`) with a live elapsed timer and Cancel button.
  - **Disconnect vs. Terminate**: **Disconnect** only detaches the local client (with an explicit ongoing-billing warning). **Terminate & Release** requires a destructive confirmation modal.
- **Read-Only Telemetry & 8-Layer Diagnostics**: Separates Google Auth, Quota, Runtime Allocation, GPU Runtime, Local Client, Model Loading, Model Inference Proxy (`HTTP 502`, `colab_proxy_error`, `Connection was lost`), and DSH Provider Config.
- **Strict Security & Compliance**: Uses only the official `google-colab-cli` OAuth2 (OS Keychain) / ADC flow. Zero cookie scraping, zero token exposure to the UI, zero keep-alive hacks, zero telemetry, and zero accidental GCP billing.
- **Full Bilingual UI (`en-US` / `zh-CN`) & Dark/Light Mode**: Built strictly with DSH `--dsw-*` design tokens and linear SVG icons.

---

## 5-Minute Quick Start

### 1. Install `google-colab-cli` and sign in once

Live Colab data and GPU controls require Google's official CLI:

```bash
uv tool install google-colab-cli
# or: pip install google-colab-cli

# Sign in via official Google OAuth2 in your browser
colab sessions
```

> Don't have `google-colab-cli` yet? The plugin still opens cleanly in **Guided Setup** + **Offline Manual Estimator** mode with direct links to official Colab web pages.

### 2. Install the plugin into DeepSeek Harness

**Option A — Install from GitHub Release (recommended)**

Download `dsh-colab-manager-0.1.0.tgz` from [Releases](https://github.com/realLoganLuo/dsh-colab-manager/releases/latest), then run:

- **macOS:**
  ```bash
  "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
    plugin --profile desktop add ~/Downloads/dsh-colab-manager-0.1.0.tgz
  ```
- **Linux / Windows:** Use your installed `dsh` CLI binary with the same `plugin --profile desktop add <path-to-tgz>` arguments.

**Option B — Build from source**

```bash
git clone https://github.com/realLoganLuo/dsh-colab-manager.git
cd dsh-colab-manager
npm run pack:release
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
  plugin --profile desktop add ./dist/dsh-colab-manager-0.1.0.tgz
```

### 3. Restart DeepSeek Harness & open the panel

1. Fully quit and restart **DeepSeek Harness**.
2. Open any conversation session.
3. In the right sidebar **Start** view, click **Colab Manager** (directly below **Browser** and above **More Tools**).
4. Click **Check Availability** (or **Probe** on any card) to see which GPUs currently have capacity, then click **Allocate & Connect** on an **Available** card.

> Upgrading later? Run `dsh plugin --profile desktop remove dsh-colab-manager` before `add` to avoid stale pnpm tarball caching. See [docs/INSTALLATION.md](docs/INSTALLATION.md) for details.

---

## Supported Accelerators Reference

| Code | Model | VRAM | High-RAM Option | Typical Est. Rate |
|---|---|---|---|---|
| `H100` | NVIDIA H100 (Hopper) | 80 GB HBM3 | Fixed High-RAM | ~15–20 CU/h |
| `G4` | NVIDIA RTX PRO 6000 (Blackwell) | 96 GB GDDR7 | Fixed High-RAM | ~8–10 CU/h |
| `A100` | NVIDIA A100 (Ampere) | 40 GB / 80 GB HBM2e | Selectable (Standard / High-RAM) | ~5.4–8.5 CU/h |
| `L4` | NVIDIA L4 (Ada Lovelace) | 24 GB GDDR6 | Fixed High-RAM | ~1.7–2.4 CU/h |
| `T4` | NVIDIA Tesla T4 (Turing) | 16 GB GDDR6 | Selectable (Standard / High-RAM) | ~1.2–1.7 CU/h |
| `V6E1` / `V5E1` | Cloud TPU v6e-1 / v5e-1 | TPU | Fixed High-RAM | Dynamic |
| `CPU` | Standard CPU | System RAM | Selectable | ~0.07–0.24 CU/h |

> Rates are **local approximations** shown only while idle (`0.00 CU/h`). Actual Google Colab billing rates vary dynamically.

---

## Documentation

| Topic | English | 简体中文 |
|---|---|---|
| Installation, Upgrade & Uninstall | [INSTALLATION.md](docs/INSTALLATION.md) | [INSTALLATION.zh-CN.md](docs/INSTALLATION.zh-CN.md) |
| Complete User Guide & Tutorials | [USER_GUIDE.md](docs/USER_GUIDE.md) | [USER_GUIDE.zh-CN.md](docs/USER_GUIDE.zh-CN.md) |
| Troubleshooting (`503` / `502` / `412` / `401`) | [TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) | [TROUBLESHOOTING.zh-CN.md](docs/TROUBLESHOOTING.zh-CN.md) |
| Architecture Overview | [ARCHITECTURE.md](docs/ARCHITECTURE.md) | — |
| Feasibility & Capability Matrix | [FEASIBILITY.md](docs/FEASIBILITY.md) | — |
| Google & DSH Compliance Policy | [COMPLIANCE.md](docs/COMPLIANCE.md) | — |
| Known Limitations | [KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) | — |
| Development & Testing Guide | [DEVELOPMENT.md](docs/DEVELOPMENT.md) | — |

## Contributing & Security

- Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md).
- Read our privacy guarantees in [PRIVACY.md](PRIVACY.md) and report vulnerabilities via [SECURITY.md](SECURITY.md).

## License

[Apache-2.0](LICENSE)
