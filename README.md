<div align="center">

<img src="icon.svg" alt="DSH Colab Manager" width="68" height="68" />

# DSH Colab Manager

**Native Google Colab GPU resource manager for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness).**

Live Compute Units · Honest GPU availability probing · 5-min auto-claim waitlist with 20-min auto-release · 8-layer diagnostics

[![CI](https://github.com/realLoganLuo/dsh-colab-manager/actions/workflows/ci.yml/badge.svg)](https://github.com/realLoganLuo/dsh-colab-manager/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/realLoganLuo/dsh-colab-manager?color=4d6bfe)](https://github.com/realLoganLuo/dsh-colab-manager/releases/latest)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)
[![DSH](https://img.shields.io/badge/DeepSeek%20Harness-%3E%3D%200.2.2--rc.1-1f232b)](https://github.com/deepseek-ai/deepseek-harness)

**English** · [简体中文](README.zh-CN.md) · [Quick Start](#quick-start) · [User Guide](docs/USER_GUIDE.md) · [Models](docs/MODELS.md) · [Architecture](docs/ARCHITECTURE.md)

</div>

<p align="center">
  <img src="docs/images/hero-overview-en.png" alt="DSH Colab Manager overview, dual-shape GPU availability badges, live telemetry, sidebar entry, and bottom status pill" width="100%" />
</p>
<p align="center"><sub>Real UI rendered with sanitized demo data (<code>v0.2.0</code>).</sub></p>

---

## Why DSH Colab Manager?

| Pain Point | How This Plugin Solves It |
|---|---|
| `colab new` hangs 3+ min retrying on `HTTP 503` | Disables hidden CLI retries — returns **No Capacity** in ~30–40s with HTTP code & timestamp |
| Manually refreshing for scarce `G4` / `A100` / `H100` | **Waitlist** polls every **5 min**, claims the first open slot, and pops up a global top-right countdown toast |
| Leaving a claimed GPU idle and burning Compute Units | **Auto-releases after 20 min** unless you click **Use Now (Keep GPU)**; destructive confirm on manual release |
| Guessing `A100` 40 GB vs 80 GB stock or seeing fake `0`s | Dual-shape inline badges + strict provenance tags (**Official Live / Local Estimate / Unavailable**) |
| Blindly guessing whether auth, Colab, or proxy failed | **8-layer health matrix** isolates Auth, Quota, Allocation, GPU Runtime, Client Link, Model Proxy (`502`), and DSH config |

---

## GPU Waitlist — Claim Scarce Cards Without Babysitting

Select your target GPUs (`G4`, `A100 High-RAM`, `A100 Standard`, `H100`, `L4`, `T4`) and start the waitlist. The plugin checks capacity every **5 minutes**, attaches the first available VM, and alerts you with a **top-right countdown toast** even when the sidebar is closed. Click **Use Now (Keep GPU)** to cancel auto-release, or **Release Now** anytime — if ignored for **20 minutes**, the VM is automatically terminated so credits aren't wasted.

<p align="center">
  <img src="docs/images/waitlist-toast-en.png" alt="GPU Waitlist card and global top-right Claimed notification toast with 19:42 countdown and Use Now / Release Now buttons" width="100%" />
</p>

---

## Quick Start

<details>
<summary><b>Zero-code install: paste 1 sentence into any AI assistant</b></summary>

Copy this into **DeepSeek Harness**, **Antigravity**, **Claude Code**, **Codex**, **Cursor**, or **ChatGPT**:

```text
Read https://github.com/realLoganLuo/dsh-colab-manager/blob/main/docs/INSTALLATION.md and install (or upgrade) the latest dsh-colab-manager plugin into DeepSeek Harness on my computer. I am a beginner—only pause when I need to sign in to Google in the browser or restart the app.
```

</details>

### 3-Step Manual Install

Download **`dsh-colab-manager-0.2.0.tgz`** from [Releases](https://github.com/realLoganLuo/dsh-colab-manager/releases/latest) (**do not unzip**), then:

1. **Install & sign in with `google-colab-cli`** *(Python `>= 3.12`; macOS / Linux / WSL2)*:
   ```bash
   uv tool install google-colab-cli && colab sessions
   ```
   <sub>Native Windows is not officially supported by `google-colab-cli` — use **WSL2 (Ubuntu)** above, or skip this step for **Offline / Manual Estimator** mode.</sub>

2. **Install into DeepSeek Harness Desktop:**
   - **macOS (Terminal):**
     ```bash
     "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
       plugin --profile desktop add ~/Downloads/dsh-colab-manager-0.2.0.tgz
     ```
   - **Windows (PowerShell — use `dsh.cmd`, not `DeepSeek Harness.exe`):**
     ```powershell
     & "$env:LOCALAPPDATA\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd" `
       plugin --profile desktop add "$HOME\Downloads\dsh-colab-manager-0.2.0.tgz"
     ```
   - **Linux (Bash — AppImage: click *Manage dsh Command…* in app menu first):**
     ```bash
     dsh plugin --profile desktop add ~/Downloads/dsh-colab-manager-0.2.0.tgz
     ```

3. **Restart DeepSeek Harness**, open any session, and click **Colab Manager** in the right sidebar (**Start** view, below **Browser**).

> Upgrading? Run `dsh plugin --profile desktop remove dsh-colab-manager` before `add`. Full cross-OS guide, auto-discovery commands & rollback: **[docs/INSTALLATION.md](docs/INSTALLATION.md)**.

---

## Interface Gallery

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/images/create-modal-en.png" alt="One-click Allocate & Connect confirmation modal" width="100%" /><br/><sub><b>One-Click Allocate</b><br/>Auto-generated session names, fast <code>HTTP 503</code> feedback</sub></td>
    <td align="center" width="33%"><img src="docs/images/diagnostics-en.png" alt="Sessions and 8-layer connection diagnostics" width="100%" /><br/><sub><b>8-Layer Diagnostics</b><br/>Isolates Colab vs. proxy failures with redacted log copy</sub></td>
    <td align="center" width="33%"><img src="docs/images/settings-probe-en.png" alt="Scheduled GPU Availability Probe settings" width="100%" /><br/><sub><b>Scheduled Probing</b><br/>Opt-in 10–60 min checks when idle &amp; unattached</sub></td>
  </tr>
</table>

> [!IMPORTANT]
> **Disconnect** only detaches the local plugin client — the remote VM **keeps billing**. Click **Terminate & Release** (with destructive confirmation) to stop billing immediately.

---

## How It Works & Security

```mermaid
flowchart LR
  UI["DSH Sidebar & Top-Right Toast"] <-->|RPC / Events| Host["Cordis Host<br/>(Waitlist · 20m Auto-Release)"]
  Host <-->|OAuth2 · OS Keychain| CLI["google-colab-cli"]
  CLI <-->|Official API| Colab["Google Colab GPU VM"]
```

- **Official auth only:** Uses `google-colab-cli` OAuth2 (OS Keychain) or ADC — zero browser cookie scraping, zero token exposure to the UI.
- **No keep-alive hacks:** Read-only GPU telemetry runs only on demand or safe visible intervals while `IDLE`.
- **Zero telemetry:** Local-first storage, redacted diagnostic logs, no accidental GCP billing.

---

## Recommended Open-Weight Models by GPU Tier

All repositories below were verified live (`HTTP 200`, non-gated, **weights-only `.gguf` / `.safetensors`** — zero `.pkl`/`.bin` pickle files). See **[docs/MODELS.md](docs/MODELS.md)** for full local Mac/NVIDIA tables, format safety guidance, and `llama.cpp` flags.

| Hardware Tier | Recommended Models | Quantization |
|---|---|---|
| **Colab T4 (16 GB)** · 16 GB Mac · 8–16 GB GPU | [Qwen3.5 9B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3.5-9B-abliterated-GGUF) · [Gemma 4 12B Abliterated](https://huggingface.co/huihui-ai/Huihui-gemma-4-12B-it-qat-q4_0-unquantized-abliterated-GGUF) | `Q4_K_M` (5.24 GiB) / `Q4_K` (6.87 GiB) |
| **Colab L4 (24 GB)** · 24–32 GB Mac · RTX 3090–4090 | [Qwen3 14B Abliterated](https://huggingface.co/bartowski/huihui-ai_Qwen3-14B-abliterated-GGUF) · [Qwen3.5 27B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3.5-27B-abliterated-GGUF) | `Q8_0` (14.62 GiB) / `Q4_K_M` (15.40 GiB) |
| **Colab A100 (40 GB)** · 36–48 GB Mac | [AtomicChat Qwen4 35B-A3B](https://huggingface.co/AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF) · [Qwen3-Coder 30B-A3B](https://huggingface.co/mradermacher/Huihui-Qwen3-Coder-30B-A3B-Instruct-abliterated-i1-GGUF) | `AD-IQ4_XS` (33.00 GiB) / `i1-Q4_K_M` (17.28 GiB) |
| **Colab A100 80 GB · H100 · G4 96 GB** · 64 GB+ Mac | [AtomicChat Qwen4 35B-A3B](https://huggingface.co/AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF) · [Llama 3.3 70B Abliterated](https://huggingface.co/bartowski/Llama-3.3-70B-Instruct-abliterated-GGUF) | `Q8_0` (55.88 GiB, 128K–192K ctx) / `Q4_K_M`–`Q6_K` |

<sub>Listed strictly for lawful research, creative writing, red-teaming, and private local inference. Comply with local laws and Google Colab ToS/AUP.</sub>

---

## Supported Accelerators

| Code | Model | VRAM | High-RAM | Est. Rate (Idle Ref.) |
|---|---|---|---|---|
| `H100` | NVIDIA H100 (Hopper) | 80 GB HBM3 | Fixed | ~15–20 CU/h |
| `G4` | NVIDIA RTX PRO 6000 (Blackwell) | 96 GB GDDR7 | Fixed | ~8–10 CU/h |
| `A100` | NVIDIA A100 (Ampere) | 40 / 80 GB HBM2e | Selectable | ~5.4–8.5 CU/h |
| `L4` | NVIDIA L4 (Ada Lovelace) | 24 GB GDDR6 | Fixed | ~1.7–2.4 CU/h |
| `T4` | NVIDIA Tesla T4 (Turing) | 16 GB GDDR6 | Selectable | ~1.2–1.7 CU/h |
| `V6E1` / `V5E1` | Cloud TPU v6e-1 / v5e-1 | TPU | Fixed | Dynamic |
| `CPU` | Standard CPU | System RAM | Selectable | ~0.07–0.24 CU/h |

<sub>Rates are local approximations shown only while idle (`0.00 CU/h`). Actual Google Colab billing rates vary dynamically.</sub>

---

## Documentation

| Topic | English | 简体中文 |
|---|---|---|
| Installation, Upgrade & Uninstall (macOS / Win / Linux) | [INSTALLATION.md](docs/INSTALLATION.md) | [INSTALLATION.zh-CN.md](docs/INSTALLATION.zh-CN.md) |
| User Guide & Waitlist Tutorial | [USER_GUIDE.md](docs/USER_GUIDE.md) | [USER_GUIDE.zh-CN.md](docs/USER_GUIDE.zh-CN.md) |
| Open-Weight Models & Hardware Matrix | [MODELS.md](docs/MODELS.md) | [MODELS.zh-CN.md](docs/MODELS.zh-CN.md) |
| Troubleshooting (`503` / `502` / `412` / `401`) | [TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) | [TROUBLESHOOTING.zh-CN.md](docs/TROUBLESHOOTING.zh-CN.md) |
| Architecture · Feasibility · Compliance · Limits · Dev | [ARCH](docs/ARCHITECTURE.md) · [FEAS](docs/FEASIBILITY.md) · [COMP](docs/COMPLIANCE.md) · [LIMITS](docs/KNOWN_LIMITATIONS.md) · [DEV](docs/DEVELOPMENT.md) | — |

## License & Security

[Apache-2.0](LICENSE) · [CONTRIBUTING.md](CONTRIBUTING.md) · [PRIVACY.md](PRIVACY.md) · [SECURITY.md](SECURITY.md)
