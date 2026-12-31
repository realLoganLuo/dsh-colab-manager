# User Guide & Tutorials

**English** | [简体中文](USER_GUIDE.zh-CN.md)

## 1. Where to Find Colab Manager

- **Right Sidebar Start View**: Open any conversation session — the right sidebar appears per session. Click **Colab Manager** (`Colab 资源管理`), located directly below **Browser** and above **More Tools**.
- **Bottom Status Bar Pill**: Shown in the composer dock (`conversation.input.dock`) inside active conversations. Hover to inspect balance/rate/GPU; click to open the panel. You can toggle it off in **Settings**.
- **Command / Shortcut**: Registered as `colab.manager.open` (`Open Colab Manager`).

<p align="center">
  <img src="images/hero-overview-en.png" alt="Overview, GPU availability probing, live telemetry, sidebar entry card, and bottom status pill" width="100%" />
</p>

## 2. Understanding Account, Compute Units & Data Provenance

Every metric displays an honest provenance tag so you always know where a number came from:

| Tag | Meaning |
|---|---|
| **Official Live** (`official_live`) | Returned live from Google Colab's `/tun/m/ccu-info` endpoint (`currentBalance`, `consumptionRateHourly`, `assignmentsCount`). |
| **Runtime Sampled** (`runtime_sampled`) | Sampled read-only from `nvidia-smi` / `/proc/meminfo` on an explicitly selected `IDLE` session. |
| **Local Estimate** (`local_estimate`) | Rough per-GPU hourly burn-rate approximation shown while idle (`0.00 CU/h`). Not guaranteed by Google. |
| **Manual Input** (`manual_input`) | Values you optionally annotated in **Settings** (e.g., subscription label, cycle grant). |
| **Unavailable** / **`无字段`** | Field is not provided by Google's consumer API or omitted in the response — never coerced to `0`. |

## 3. GPU Availability Probing (Find Cards With Real Stock Fast)

Google Colab does not expose a read-only stock/inventory endpoint, so high-end GPUs (`G4`, `A100`, `H100`) frequently return `HTTP 503` during peak hours.

### How probing works
- When you click **Check Availability** (all configured targets sequentially) or **Probe** on a single GPU card, the plugin runs `colab new` once with hidden CLI retries disabled (`COLAB_CLI_ASSIGN_RETRIES=0`).
- If Google rejects the request (`HTTP 503` / `412` / timeout), the card is immediately marked **No Capacity** with timestamp and HTTP code.
- If Google allocates a VM (stock is available!), the plugin **immediately runs `colab stop`** (up to 2 retries) to release the probe VM and marks the card **Available** (green badge).

### Dual-shape cards (`A100`, `T4`)
- `H100`, `G4`, `L4`, `V5E1`, and `V6E1` are **Fixed High-RAM** (no shape toggle shown).
- `A100` (40 GB Standard vs. 80 GB High-RAM) and `T4` support both shapes. After probing, compact inline tags show the status of **both Standard and High-RAM**, and toggling the **High-RAM** checkbox updates the card header badge to match the selected shape.

### Enabling Scheduled Auto-Check (Opt-In)
1. Switch to the **Settings** tab.
2. Scroll to **Scheduled GPU Availability Probe**.
3. Toggle **Enable periodic background GPU capacity check**.
4. Choose interval: **`10 / 15 / 30 / 60` minutes**.
5. Check the exact targets you care about (e.g., `G4`, `A100:hm`, `A100`).
6. Click **Save Settings**.

Safety rules for scheduled probing:
- **Disabled by default** for fresh installs.
- Automatically **skips** whenever any cloud runtime is already active, unauthenticated, or another operation is in progress.
- Probe results stay cached per account for **30 minutes** so you can spot green **Available** cards at a glance.

<p align="center">
  <img src="images/settings-probe-en.png" alt="Scheduled GPU Availability Probe settings" width="460" />
</p>

## 4. Runtime Lifecycle Operations

| Action | What It Does | Billing Impact |
|---|---|---|
| **Allocate & Connect** | Opens a compact confirmation modal showing GPU, VRAM, High-RAM shape, and cost warning. Auto-generates session name (`dsh-cm-<gpu>-xxxx`), shows a live elapsed timer and **Cancel** button, and fails fast (~30–40s) on `HTTP 503` with **No Capacity** feedback. | Starts billing if allocation succeeds. |
| **Connect Existing** | Attaches this plugin to an already-running cloud runtime (e.g., created in Colab web or by another tool). | No duplicate runtime created. |
| **Disconnect** | Detaches **only the local plugin client**. Remote VM stays alive so ongoing jobs are not killed. | **Continues billing!** Explicit warning displayed. |
| **Reconnect** | Reattaches to an existing live runtime first; never allocates a new GPU blindly. | No duplicate runtime created. |
| **Switch GPU** | Opens a risk-check modal letting you choose whether to terminate the previous runtime. Never silently kills an existing VM. | Depends on whether previous runtime is released. |
| **Terminate & Release** | Opens a destructive confirmation modal displaying GPU, Runtime ID, Endpoint, uptime, and `BUSY`/external warnings. Calls `colab stop`. | **Stops billing immediately.** |

<p align="center">
  <img src="images/create-modal-en.png" alt="Confirm New Colab Runtime modal" width="440" />
</p>

## 5. Read-Only GPU Monitoring & 8-Layer Diagnostics

- **Sample Metrics**: Click **Sample Metrics** on an attached, `IDLE` managed runtime to inspect VRAM usage, GPU utilization, temperature/power, CPU/RAM/Disk, uptime, and latency. Skipped on `BUSY` or external/orphan sessions so active workloads are never disturbed.
- **Sessions & Diagnostics Tab**: Dynamically fetches active cloud sessions (labeling **Plugin Managed** vs. **External Session** vs. **External Orphan**), optional read-only local model proxy logs (e.g., `colab-qwen4`), an **8-layer health matrix**, redacted error cards with **Copy Redacted Log**, and quick links to official Colab pages.

<p align="center">
  <img src="images/diagnostics-en.png" alt="Active sessions, 8-layer diagnostics, and HTTP 503 redacted error card" width="460" />
</p>

## 6. Offline / Manual Estimator Mode

If you cannot or prefer not to install `google-colab-cli`, open **Settings → Offline / Manual Estimator**, enable it, and fill in your subscription label (e.g., `Google AI Ultra`), approximate balance, and optional cycle grant/used values. The plugin marks all values honestly as **Manual Input** and provides direct links to the official Colab web UI.
