# Known Limitations & Platform Boundaries

Last verified: 2026-12-29

## 1. Google Colab Platform Limitations (Official Policy / API Boundaries)
1. **No Real-Time GPU Inventory API**: Google Colab does not expose a public endpoint for live GPU stock or queue depth. `eligibleGpus` reflects account eligibility only; actual allocation is determined by Google at request time (may return `HTTP 412` or time out when capacity is tight).
2. **Dynamic CU/hr Consumption Rates**: Google Colab's official FAQ states that CU/hr rates vary dynamically with hardware availability and demand. While idle (`consumptionRateHourly === 0`), per-GPU remaining-hour figures are clearly badged as `本地估算` (local approximation) and never represented as Google guarantees.
3. **Partial Subscription Metadata**: Consumer `/tun/m/ccu-info` returns live `currentBalance`, `consumptionRateHourly`, `assignmentsCount`, `eligibleGpus`, and `eligibleTpus`, but does not return subscription tier name (`Google AI Ultra` / `Colab Pro+`), monthly cycle grant, extra purchased CU breakdown, or per-batch 90-day expiration dates. Users may optionally annotate these manually in Settings (`手动输入` provenance).
4. **Consumer OAuth2 vs Public API (`colaboratory.googleapis.com`)**: Consumer `oauth2` tokens return `HTTP 403 SERVICE_DISABLED` against `colab.pa.googleapis.com/v1/user-info` and `colaboratory.googleapis.com/v1beta/runtimes` unless bound to a GCP quota project. To avoid triggering GCP project/billing setup, this plugin defaults to `google-colab-cli`'s consumer tunnel channel (`--no-public-api`).
5. **Read-Only GPU Telemetry Scope**: Google Colab has no out-of-band GPU telemetry API independent of the Jupyter kernel. Read-only `nvidia-smi` / RAM / disk sampling runs ONLY on explicitly selected, plugin-accessible `IDLE` sessions when triggered by the user, skipping `BUSY` and external/orphan sessions to avoid disrupting active workloads or violating anti-keep-alive rules.
6. **Local `google-colab-cli` Prerequisite for Live Mode**: End users need `google-colab-cli` installed for live OAuth2 + API access. When absent, the plugin gracefully degrades to Guided Setup + official Colab web links + Offline Manual Estimator mode.

## 2. DeepSeek Harness (DSH) Host Boundaries
1. **Right Sidebar Only Renders Inside a Session**: Per `@deepseek-ai/dsh-client-ui-sidebar-right` design, the right sidebar is keyed by session ID and does not render on the empty hero screen before a session is opened.
2. **Bottom Status Bar Placement**: `shell.bottom` is a single-occupant root slot owned by DSH devtools; the compact status pill is registered into the official multi-plugin `conversation.input.dock` slot above the composer (visible in active conversation sessions, toggleable in Settings).
3. **Restart Required on Cold Bundle Install**: If the user's DSH desktop profile runs without HMR enabled for new bundle packages, restarting DeepSeek Harness is required after `dsh plugin --profile desktop add`.
4. **Unrelated Pre-existing Incompatible Plugins in Local Desktop Profile**: During local installation, DSH `0.4.0-rc.1` logs pre-existing warnings for `dsh-better-sidebar@0.30.1` and `dshmarket@1.73.16` (their manifests pin `@deepseek-ai/*` to `^0.2.2-rc.1`). `dsh-colab-manager@0.1.0` itself passes DSH `0.4.0-rc.1` compatibility validation with **zero** warnings.

## 3. Platform Coverage Status
- **macOS Apple Silicon**: Built, automated-tested, live-bridge verified, and installed locally; awaiting independent Codex Computer Use desktop acceptance.
- **Windows / Linux**: Portable path/process architecture implemented (`os.homedir()`, `DSH_HOME`, `shell: false`, `.exe` awareness), **not yet hardware-verified** on Windows or Linux.
