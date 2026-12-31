# DSH Colab Manager (`dsh-colab-manager`)

**English** | [简体中文](README.zh-CN.md)

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)
[![DSH](https://img.shields.io/badge/DeepSeek%20Harness-%3E%3D%200.2.2--rc.1-4d6bfe)](https://github.com/deepseek-ai/deepseek-harness)
[![Release](https://img.shields.io/github/v/release/realLoganLuo/dsh-colab-manager)](https://github.com/realLoganLuo/dsh-colab-manager/releases/latest)

A native, open-source **Google Colab GPU Resource Manager** plugin for [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness).

Check remaining **Compute Units**, see which GPUs actually have **live capacity**, **auto-claim scarce GPUs via Waitlist** (with a top-right countdown popup and 20-minute auto-release so you never waste credits), allocate/connect/release runtimes safely, monitor GPU telemetry, and pinpoint 8-layer Colab / model proxy failures — right inside the DSH right sidebar.

<p align="center">
  <img src="docs/images/hero-overview-en.png" alt="DSH Colab Manager overview, dual-shape GPU availability badges, live telemetry, sidebar entry, and bottom status pill" width="100%" />
</p>
<p align="center"><sub>Real UI screenshots rendered with sanitized demo data (<code>v0.1.0</code> / <code>v0.2.0</code>).</sub></p>

---

## No Coding Needed: Paste This Prompt Into Any AI Assistant

Copy the box below and paste it into **DeepSeek Harness**, **Antigravity**, **Claude Code**, **Codex**, **Cursor**, or **ChatGPT** — it installs everything for you step-by-step:

```text
Please help me install (or upgrade) the DeepSeek Harness plugin "dsh-colab-manager" from GitHub Releases on my computer. I am a complete beginner, so explain each step simply and only ask me when I need to sign in or restart an app.

Do these steps one by one:
1. Detect my operating system (macOS, Windows, or Linux).
2. Check if Python 3.12+ and Google's official `google-colab-cli` (`colab` command) are installed.
   - On macOS or Linux: if missing, install it with `uv tool install google-colab-cli` (or `pip install google-colab-cli`).
   - On native Windows: note that official `google-colab-cli` targets Linux/macOS (not native Windows). Ask me if I want to use WSL2 (Ubuntu) for live Colab controls, or skip the CLI and use the plugin's Offline / Manual Estimator mode.
3. If `colab` is available, run `colab sessions` (or guide me to run it) and pause so I can finish signing into my own Google account in the web browser.
4. Download the latest release tarball (`dsh-colab-manager-*.tgz`, currently `dsh-colab-manager-0.2.0.tgz`) from:
   https://github.com/realLoganLuo/dsh-colab-manager/releases/latest
5. Find the `dsh` CLI binary bundled with DeepSeek Harness (never modify files inside the app installation folder):
   - macOS: `/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh` (or `~/Applications/...`, or `which dsh`)
   - Windows: `%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd` (use `dsh.cmd`, NOT `DeepSeek Harness.exe`; fallback: `where.exe dsh` or search `$env:LOCALAPPDATA\Programs` and `$env:ProgramFiles` for `dsh.cmd`)
   - Linux: `which dsh` first (prefer the app's "Manage dsh Command…" menu for AppImage); for `.deb`/`.rpm`/AUR also check `/opt/DeepSeek Harness/resources/runtime/cli/bin/dsh` or search `/opt`, `/usr/lib`, `/usr/local`, `$HOME` for executable `dsh`.
6. If `dsh-colab-manager` is already installed, remove the old version first to avoid stale cache:
   `dsh plugin --profile desktop remove dsh-colab-manager`
   Then install the downloaded `.tgz`:
   `dsh plugin --profile desktop add <path-to-downloaded-tgz>`
7. Verify that `~/.dsh/profiles/desktop/package.json` (on Windows: `%USERPROFILE%\.dsh\profiles\desktop\package.json`) lists `"dsh-colab-manager"` under both `dependencies` and `dsh.profile.bundles`.
8. Tell me to completely quit and restart DeepSeek Harness, and show me where to find "Colab Manager" (right sidebar Start view, directly below Browser).
```

---

## Key Features

- **GPU Waitlist / Auto-Claim (`v0.2.0` New!)**: Polls your selected GPUs every **5 minutes** (configurable) until capacity opens up, immediately claims & attaches the runtime, pops up a **global top-right notification toast** with a live countdown (even if the sidebar is closed), lets you click **Use Now (Keep GPU)** to cancel auto-release, or **automatically releases & returns the GPU after 20 minutes** if unused so Compute Units aren't wasted.
- **Native Right-Sidebar Entry**: Registers in DSH's official `sidebarRightTabs` (`order: 40`, directly below **Browser** and above **More Tools**) with a live connection badge.
- **Toggleable Bottom Status Pill**: Compact status indicator in `conversation.input.dock` (`G4 · 01:18:43 · 520.5 CU` or `Colab · Disconnected`). Click to jump straight into the panel, or hide it in Settings.
- **Live Compute Units & Honest Provenance**: Every metric is labeled **Official Live**, **Runtime Sampled**, **Local Estimate**, **Manual Input**, or **Unavailable** — never coercing unknown/omitted fields into fake `0`s.
- **GPU Availability Probing (On-Demand + Scheduled)**: Check all target GPUs sequentially or click **Probe** on a single card (allocates once and **immediately releases** the test VM). Dual-shape cards like **`A100`** display separate **Standard (40 GB)** and **High-RAM (80 GB)** badges.
- **Instant `No Capacity` Feedback (`HTTP 503` / `412`)**: Disables hidden CLI backoff retries so capacity failures return in ~30–40s instead of hanging for 3+ minutes.
- **Safe Runtime Lifecycle**: One-click **Allocate & Connect** with auto-generated session names (`dsh-cm-<gpu>-xxxx`). **Disconnect** only detaches locally (with billing warning). **Terminate & Release** requires destructive confirmation.
- **Read-Only Telemetry & 8-Layer Diagnostics**: Separates Google Auth, Quota, Runtime Allocation, GPU Runtime, Local Client, Model Loading, Model Inference Proxy (`HTTP 502`, `colab_proxy_error`), and DSH Provider Config.
- **Strict Security & Compliance**: Official `google-colab-cli` OAuth2 (OS Keychain) / ADC only. Zero cookie scraping, zero token exposure, zero keep-alive hacks, zero telemetry.
- **Full Bilingual UI (`en-US` / `zh-CN`) & Dark/Light Mode**: Built strictly with DSH `--dsw-*` tokens and linear SVG icons.

---

## 5-Minute Beginner Quick Start (macOS / Windows / Linux)

First, download **`dsh-colab-manager-0.2.0.tgz`** from [Releases](https://github.com/realLoganLuo/dsh-colab-manager/releases/latest) into your **Downloads** folder (**do not unzip it**).

### 1. Install `google-colab-cli` and sign in once (requires Python >= 3.12)

- **macOS / Linux / WSL2:**
  ```bash
  uv tool install google-colab-cli
  # or: pip install google-colab-cli

  # Sign in once via official Google OAuth2 in your browser
  colab sessions
  ```
- **Windows:** Official `google-colab-cli` targets **Linux and macOS** (not native Windows). Use **WSL2 (Ubuntu)** above for live controls, or skip this step and use the plugin's **Offline / Manual Estimator** mode.

### 2. Install into DeepSeek Harness Desktop

- **macOS (Terminal):**
  ```bash
  "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
    plugin --profile desktop add ~/Downloads/dsh-colab-manager-0.2.0.tgz
  ```
- **Windows (PowerShell — use `dsh.cmd`, NOT `DeepSeek Harness.exe`):**
  ```powershell
  & "$env:LOCALAPPDATA\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd" `
    plugin --profile desktop add "$HOME\Downloads\dsh-colab-manager-0.2.0.tgz"
  ```
- **Linux (Bash — AppImage users: click *Manage dsh Command…* in the app menu first):**
  ```bash
  dsh plugin --profile desktop add ~/Downloads/dsh-colab-manager-0.2.0.tgz
  ```
  *(For `.deb`/`.rpm`/AUR installs, check `/opt/DeepSeek Harness/resources/runtime/cli/bin/dsh` or auto-discover with `which dsh || find /opt /usr/lib /usr/local "$HOME" -maxdepth 6 -name dsh -type f -executable 2>/dev/null`.)*

### 3. Restart DeepSeek Harness & open the panel

1. **Completely quit and restart** DeepSeek Harness.
2. Open any conversation session.
3. In the right sidebar **Start** view, click **Colab Manager** (directly below **Browser** and above **More Tools**).

> Upgrading? Always run `dsh plugin --profile desktop remove dsh-colab-manager` before `add`. Full beginner guide with auto-discovery commands & rollback: [docs/INSTALLATION.md](docs/INSTALLATION.md).

---

## Visual Walkthrough (5 Steps)

### Step 1 · Check Compute Units & Real GPU Capacity

Open **Colab Manager** from the right sidebar or bottom status pill to see live **Compute Units**, burn rate, and each card's real probed status (see hero image at top): green **Available**, amber **No Capacity**, and dual-shape inline badges on **`A100`**.

### Step 2 · Waitlist Scarce GPUs (Auto-Claim + 20-Min Auto-Release)

No capacity right now? Open **GPU Waitlist (Auto-Claim)** in **Overview & GPUs** (or click **Waitlist** on any GPU card). It polls every **5 minutes** (configurable). The moment a GPU frees up, it claims the VM and pops up a **top-right notification toast** with a live countdown — click **Use Now (Keep GPU)** to cancel auto-release, or **Release Now** anytime. If unused after **20 minutes**, it **automatically returns the GPU** so credits aren't wasted.

<p align="center">
  <img src="docs/images/waitlist-toast-en.png" alt="GPU Waitlist card and global top-right Claimed notification toast with 19:42 countdown and Use Now / Release Now buttons" width="100%" />
</p>

### Step 3 · One-Click Allocate & Connect

Click **Allocate & Connect** on any **Available** card. Session names (`dsh-cm-<gpu>-xxxx`) are generated automatically, and `HTTP 503` fails fast in ~30–40s instead of hanging for minutes.

<p align="center">
  <img src="docs/images/create-modal-en.png" alt="Confirm New Colab Runtime modal with zero manual fields" width="440" />
</p>

### Step 4 · Monitor Telemetry, Release Safely & Diagnose Issues

Use **Overview & GPUs** for read-only telemetry (VRAM, GPU %, temp/power, CPU/RAM/Disk, uptime) and **Sessions & Diagnostics** for the **8-layer health matrix** and redacted `HTTP 503` / `502` cards:

> [!IMPORTANT]
> **Disconnect** only detaches the local plugin client — the remote VM **keeps billing**. Click **Terminate & Release** (destructive confirmation) to stop billing immediately.

<p align="center">
  <img src="docs/images/diagnostics-en.png" alt="Sessions, 8-layer connection diagnostics, and redacted HTTP 503 error card" width="460" />
</p>

### Step 5 · Turn On Scheduled Background Probing (Optional)

In **Settings → Scheduled GPU Availability Probe**, enable background checks (`10 / 15 / 30 / 60 min`) and select your target GPUs. Probes skip automatically whenever a runtime is active or unauthenticated, and immediately release any test VM.

<p align="center">
  <img src="docs/images/settings-probe-en.png" alt="Scheduled GPU Availability Probe settings" width="460" />
</p>

---

## Safe Open-Weight Models — Quick Recommendation Table

All links below are **verified live** (`HTTP 200`, non-gated, **weights-only `.gguf` / `.safetensors`** — zero `.pkl`/`.bin` pickle files). For full safety explanations, local Mac/NVIDIA tables, and `llama.cpp` flags, see **[docs/MODELS.md](docs/MODELS.md)**.

| Hardware Tier | Best Fit Models | Recommended Quant |
|---|---|---|
| **Colab T4 (16 GB)** / 16 GB Mac / 8–16 GB NVIDIA | [Qwen3.5 9B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3.5-9B-abliterated-GGUF) · [Gemma 4 12B Abliterated](https://huggingface.co/huihui-ai/Huihui-gemma-4-12B-it-qat-q4_0-unquantized-abliterated-GGUF) | `Q4_K_M` (5.24 GiB) / `Q4_K` (6.87 GiB) |
| **Colab L4 (24 GB)** / 24–32 GB Mac / RTX 3090–4090 | [Qwen3 14B Abliterated](https://huggingface.co/bartowski/huihui-ai_Qwen3-14B-abliterated-GGUF) · [Qwen3.5 27B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3.5-27B-abliterated-GGUF) | `Q8_0` (14.62 GiB) / `Q4_K_M` (15.40 GiB) |
| **Colab A100 (40 GB)** / 36–48 GB Mac | [AtomicChat Qwen4 35B-A3B Uncensored](https://huggingface.co/AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF) · [Qwen3-Coder 30B-A3B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3-Coder-30B-A3B-Instruct-abliterated-i1-GGUF) | `AD-IQ4_XS` (33.00 GiB) / `i1-Q4_K_M` (17.28 GiB) |
| **Colab A100 80 GB / H100 80 GB / G4 96 GB** / 64 GB+ Mac | [AtomicChat Qwen4 35B-A3B Uncensored](https://huggingface.co/AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF) · [Llama 3.3 70B Abliterated](https://huggingface.co/bartowski/Llama-3.3-70B-Instruct-abliterated-GGUF) | `Q8_0` (55.88 GiB, 128K–192K ctx) / `Q4_K_M`–`Q6_K` |

> **Responsible use:** Uncensored/abliterated models are listed strictly for lawful research, creative writing, red-teaming, and private local inference. Always comply with local laws and Google Colab ToS/AUP.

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
| Installation, Upgrade & Uninstall (macOS / Win / Linux) | [INSTALLATION.md](docs/INSTALLATION.md) | [INSTALLATION.zh-CN.md](docs/INSTALLATION.zh-CN.md) |
| Complete User Guide & Waitlist Tutorial | [USER_GUIDE.md](docs/USER_GUIDE.md) | [USER_GUIDE.zh-CN.md](docs/USER_GUIDE.zh-CN.md) |
| Safe Open-Weight Models & Hardware Guide | [MODELS.md](docs/MODELS.md) | [MODELS.zh-CN.md](docs/MODELS.zh-CN.md) |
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
