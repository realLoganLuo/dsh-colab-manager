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

## 3. GPU Waitlist / Auto-Claim (`v0.2.0`)

High-demand GPUs (`G4`, `A100 High-RAM`, `H100`) frequently run out of stock during peak hours. Instead of clicking **Allocate & Connect** over and over, turn on **GPU Waitlist (Auto-Claim)** directly inside **Overview & GPUs** (or click the **Waitlist** button on any eligible GPU card).

### How Waitlist Works
1. **Pick Target GPUs** (multi-select, tried in order): `G4`, `A100 High-RAM`, `A100 Standard`, `H100`, `L4`, `T4`.
2. **Choose Retry Interval**: Defaults to **5 minutes** (`5 / 10 / 15` min). Polling stops safely if you already have an active runtime attached so you never get billed for duplicate VMs.
3. **Choose Auto-Release Timeout**: Defaults to **20 minutes** (`10 / 15 / 20 / 30` min).
4. **Instant Claim & Top-Right Popup Notification**: The moment a target GPU has capacity, the plugin **keeps & attaches** the runtime and pops up a **global top-right toast notification** with a live `MM:SS` countdown — even if the right sidebar is closed! (If browser notification permission is granted, it also triggers a native notification.)
5. **Confirm or Auto-Release**:
   - Click **Use Now (Keep GPU)** to cancel the auto-release countdown, keep the GPU attached, and open the Colab Manager sidebar.
   - Click **Release Now** to terminate the VM immediately and stop billing.
   - **Forgot to click?** If unacknowledged when the **20-minute** countdown hits `00:00`, the plugin **automatically terminates & returns the GPU** (with up to 2 retries) so your Compute Units aren't wasted!

<p align="center">
  <img src="images/waitlist-toast-en.png" alt="GPU Waitlist card and global top-right Claimed notification toast with 19:42 countdown and Use Now / Release Now buttons" width="100%" />
</p>

> [!IMPORTANT]
> A claimed GPU begins consuming Compute Units immediately at Google Colab's dynamic billing rate until you click **Release Now**, terminate it manually, or let the auto-release countdown expire.

## 4. GPU Availability Probing (Find Cards With Real Stock Fast)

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

## 5. Runtime Lifecycle Operations

| Action | What It Does | Billing Impact |
|---|---|---|
| **Allocate & Connect** | Opens a compact confirmation modal showing GPU, VRAM, High-RAM shape, and cost warning. Auto-generates session name (`dsh-cm-<gpu>-xxxx`), shows a live elapsed timer and **Cancel** button, and fails fast (~30–40s) on `HTTP 503` with **No Capacity** feedback. | Starts billing if allocation succeeds. |
| **Waitlist** | Adds that GPU card to **GPU Waitlist (Auto-Claim)** with 1 click. | Bills only after a GPU is claimed. |
| **Connect Existing** | Attaches this plugin to an already-running cloud runtime (e.g., created in Colab web or by another tool). | No duplicate runtime created. |
| **Disconnect** | Detaches **only the local plugin client**. Remote VM stays alive so ongoing jobs are not killed. | **Continues billing!** Explicit warning displayed. |
| **Reconnect** | Reattaches to an existing live runtime first; never allocates a new GPU blindly. | No duplicate runtime created. |
| **Switch GPU** | Opens a risk-check modal letting you choose whether to terminate the previous runtime. Never silently kills an existing VM. | Depends on whether previous runtime is released. |
| **Terminate & Release** | Opens a destructive confirmation modal displaying GPU, Runtime ID, Endpoint, uptime, and `BUSY`/external warnings. Calls `colab stop`. Also cancels any armed waitlist auto-release timer for that runtime. | **Stops billing immediately.** |

<p align="center">
  <img src="images/create-modal-en.png" alt="Confirm New Colab Runtime modal" width="440" />
</p>

## 6. Read-Only GPU Monitoring & 8-Layer Diagnostics

- **Sample Metrics**: Click **Sample Metrics** on an attached, `IDLE` managed runtime to inspect VRAM usage, GPU utilization, temperature/power, CPU/RAM/Disk, uptime, and latency. Skipped on `BUSY` or external/orphan sessions so active workloads are never disturbed.
- **Sessions & Diagnostics Tab**: Dynamically fetches active cloud sessions (labeling **Plugin Managed** vs. **External Session** vs. **External Orphan**), optional read-only local model proxy logs (e.g., `colab-qwen4`), an **8-layer health matrix**, redacted error cards with **Copy Redacted Log**, and quick links to official Colab pages.

<p align="center">
  <img src="images/diagnostics-en.png" alt="Active sessions, 8-layer diagnostics, and HTTP 503 redacted error card" width="460" />
</p>

## 7. Offline / Manual Estimator Mode

If you cannot or prefer not to install `google-colab-cli` (for example, on native Windows without WSL2), open **Settings → Offline / Manual Estimator**, enable it, and fill in your subscription label (e.g., `Google AI Ultra`), approximate balance, and optional cycle grant/used values. The plugin marks all values honestly as **Manual Input** and provides direct links to the official Colab web UI.

## 8. Choosing Safe Open-Weight Models

Not sure which model fits your GPU (`T4`, `L4`, `A100`, `H100`, `G4`) or your own Mac / NVIDIA PC? See our live-verified guide: [Safe Uncensored / Abliterated Models & Hardware Guide](MODELS.md).
