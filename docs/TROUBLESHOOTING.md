# Troubleshooting Guide

**English** | [简体中文](TROUBLESHOOTING.zh-CN.md)

DSH Colab Manager separates connection health into **8 independent layers** so you can pinpoint the exact root cause without guessing or accidentally terminating healthy GPU runtimes.

## 1. Error Quick Reference

| Error / Symptom | Layer | Root Cause | Recommended Fix |
|---|---|---|---|
| `HTTP 503 Service Unavailable` (`GPU_ALLOCATION_SERVICE_UNAVAILABLE`) | Layer 3 (`runtime_allocation`) | Target GPU or High-RAM shape currently has **no available capacity** in Google Colab's pool (or backend briefly overloaded). | Try unchecking **High-RAM** (for `A100`/`T4`), run **Check Availability** to spot an available GPU, or enable scheduled probing in **Settings**. |
| `HTTP 412 Allocation refused (precondition failed)` | Layer 3 (`runtime_allocation`) | Too many concurrent Colab sessions or temporary GPU capacity limit on Google's side. | Open **Sessions & Diagnostics**, release unused/orphan runtimes, or choose another eligible GPU (e.g., `L4` or `T4`). |
| `Colab bootstrap failed` + `RuntimeError: Connection was lost.` | Layer 6 (`model_loading`) | Jupyter WebSocket dropped during long model download/startup in a local Colab model proxy (e.g., `colab-qwen4`). Does **not** mean Google auth expired. | Check **Sessions & Diagnostics** tab to see if an orphan or stale session remains; release stale sessions after confirmation, then retry. |
| `colab_proxy_error` / `HTTP 502` | Layer 7 (`model_inference`) | Local OpenAI-compatible model proxy returned 502 because upstream server bootstrap or tunnel failed. | Do **not** assume GPU is disconnected or quota is 0; inspect Layer 4 (GPU Runtime) vs Layer 6/7 (Model Proxy) separately. |
| `Connection timeout` | Layer 3 / Layer 5 | Network/proxy stall or long GPU allocation queue. | Click **Refresh** first to check if Google actually allocated a VM before attempting another creation (prevents duplicate billing). |
| `HTTP 401` / `invalid_token` / `invalid_grant` | Layer 1 (`google_auth`) | OAuth2 token missing, expired, or revoked. | Click **Re-authorize** (runs official `google-colab-cli` OAuth2 browser consent) and then click **Refresh**. |
| `HTTP 403 PERMISSION_DENIED` | Layer 1 (`google_auth`) | Account has not accepted Colab ToS in browser, missing `colaboratory` scope, or Public API enabled without GCP quota project. | Sign in once at https://colab.research.google.com/ in a browser; keep default `oauth2` mode. |
| `HTTP 404 Session not found` | Layer 4 (`gpu_runtime`) | Remote Colab VM was reclaimed due to idle timeout, max duration, or external stop. | Click **Refresh** to clear stale client attachment; allocate a new runtime only when needed. |
| `ENOENT: google-colab-cli not found` | Layer 5 (`local_client`) | `colab` CLI binary not installed or outside standard paths. | Run `uv tool install google-colab-cli`, set `DSH_COLAB_BIN`, or use Offline Manual Estimator mode in Settings. |

## 2. Why Did Older Versions Hang for 150s Instead of Reporting `HTTP 503`?

`google-colab-cli` retries `HTTP 503` 3 times with exponential backoff (10s + 20s + 40s + ~31s per request ≈ ~195s). Earlier versions had a 150s host timeout that killed the subprocess before surfacing the real `HTTP 503`.

Current versions set `COLAB_CLI_ASSIGN_RETRIES=0` and `COLAB_CLI_REQUEST_TIMEOUT=45` so `503` fails fast in ~30–40s. If you upgraded from a local tarball with the same version number, run:
```bash
dsh plugin --profile desktop remove dsh-colab-manager
dsh plugin --profile desktop add <new-tgz-path>
```
and **completely restart DeepSeek Harness** so the updated bundle is loaded.

## 3. Why Does `Disconnect` Warn About Ongoing Billing?

By design (and to prevent accidental data loss):
- **Disconnect** only detaches DSH Colab Manager's local client tracking. Your remote Colab VM stays alive so active training or model servers are not killed.
- **Terminate & Release** calls official `colab stop -s <target>` after a destructive confirmation dialog and stops Compute Unit billing.

## 4. Why Are Some Quota Fields Marked "Unavailable" or "`无字段`"?

- Google's consumer Colab API (`/tun/m/ccu-info`) returns live `currentBalance`, `consumptionRateHourly`, `assignmentsCount`, `eligibleGpus`, and `eligibleTpus`, but does **not** expose subscription tier names, monthly grant amounts, or 90-day per-batch expiration timestamps.
- Whenever a field is omitted by the backend payload, the UI renders `无字段` or `Unavailable` honestly instead of fabricating `0`.
