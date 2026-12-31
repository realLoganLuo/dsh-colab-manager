# Known Limitations & Platform Boundaries

Last verified: 2026-12-31

## 1. Google Colab Platform Limitations (Official Policy / API Boundaries)
1. **No Real-Time GPU Inventory API**: Google Colab does not expose a public read-only endpoint for live GPU stock or queue depth. `eligibleGpus` reflects account eligibility only; actual allocation is determined by Google at request time (may return `HTTP 503` or `HTTP 412` when capacity is tight).
   - *Active Probing Behavior*: The optional on-demand & scheduled **Availability Probe** calls `colab new` once per selected target (with hidden CLI retries disabled) and **immediately calls `colab stop`** (retrying up to 2 times) whenever a VM is allocated, leaving zero running instances. Probing is strictly opt-in (disabled by default for new installs) and skips execution whenever any active cloud runtime exists. When a GPU briefly has stock, allocating and immediately stopping may consume a negligible fraction of Compute Units (a few seconds of billing).
2. **Dynamic CU/hr Consumption Rates**: Google Colab's official FAQ states that CU/hr rates vary dynamically with hardware availability and demand. While idle (`consumptionRateHourly === 0`), per-GPU remaining-hour figures are clearly badged as `Local Estimate` / `本地估算` and never represented as Google guarantees.
3. **Partial Subscription Metadata**: Consumer `/tun/m/ccu-info` returns live `currentBalance`, `consumptionRateHourly`, `assignmentsCount`, `eligibleGpus`, and `eligibleTpus`, but does not return subscription tier name (`Google AI Ultra` / `Colab Pro+`), monthly cycle grant, extra purchased CU breakdown, or per-batch 90-day expiration dates. Users may optionally annotate these manually in Settings (`Manual Input` provenance).
4. **Consumer OAuth2 vs Public API (`colaboratory.googleapis.com`)**: Consumer `oauth2` tokens return `HTTP 403 SERVICE_DISABLED` against `colab.pa.googleapis.com/v1/user-info` and `colaboratory.googleapis.com/v1beta/runtimes` unless bound to a GCP quota project. To avoid triggering GCP project/billing setup, this plugin defaults to `google-colab-cli`'s consumer tunnel channel (`--no-public-api`).
5. **Read-Only GPU Telemetry Scope**: Google Colab has no out-of-band GPU telemetry API independent of the Jupyter kernel. Read-only `nvidia-smi` / RAM / disk sampling runs ONLY on explicitly selected, plugin-accessible `IDLE` sessions when triggered by the user, skipping `BUSY` and external/orphan sessions to avoid disrupting active workloads or violating anti-keep-alive rules.
6. **Local `google-colab-cli` Prerequisite for Live Mode**: End users need `google-colab-cli` installed for live OAuth2 + API access. When absent, the plugin gracefully degrades to Guided Setup + official Colab web links + Offline Manual Estimator mode.
7. **Fixed High-RAM Shapes**: `H100`, `G4`, `L4`, `V5E1`, and `V6E1` only offer a single fixed machine shape on Google Colab; only `A100`, `T4`, and `CPU` support toggling Standard vs. High-RAM.

## 2. DeepSeek Harness (DSH) Host Boundaries
1. **Right Sidebar Only Renders Inside a Session**: Per `@deepseek-ai/dsh-client-ui-sidebar-right` design, the right sidebar is keyed by session ID and does not render on the empty hero screen before a session is opened.
2. **Bottom Status Bar Placement**: `shell.bottom` is a single-occupant root slot owned by DSH devtools; the compact status pill is registered into the official multi-plugin `conversation.input.dock` slot above the composer (visible in active conversation sessions, toggleable in Settings).
3. **Restart Required on Cold Bundle Install / Upgrade**: If the user's DSH desktop profile runs without HMR enabled for bundle packages, completely quitting and restarting DeepSeek Harness is required after `dsh plugin --profile desktop add` (and running `remove` before `add` avoids pnpm reusing a cached local tarball of the same version).

## 3. Platform Coverage Status
- **macOS Apple Silicon**: Built, automated-tested (16/16), live-bridge & real-desktop verified.
- **Windows / Linux**: Portable path/process architecture implemented (`os.homedir()`, `DSH_HOME`, `shell: false`, `.exe` awareness), **not yet hardware-verified** on Windows or Linux.
