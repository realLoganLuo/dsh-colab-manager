# Architecture — DSH Colab Manager (`dsh-colab-manager`)

## 1. High-Level Topology

```text
+-------------------------------------------------------------------+
| DeepSeek Harness Desktop / Web Client (React + Cordis Client)     |
|                                                                   |
|  - Right Sidebar Guide Card (`sidebar.right.tab.guide.entry`)     |
|  - Right Sidebar Panel (`sidebar.right.pane.tab` + `.title`)      |
|  - Composer Dock Status Pill (`conversation.input.dock`)          |
|  - Shortcut Command (`colab.manager.open`)                        |
|  - Shared Client Summary Store (`src/client/store.ts`)            |
|                         |                                         |
|       document-relative `fetch('api/dsh-colab-manager/...')`      |
+-------------------------|-----------------------------------------+
                          v  (Electron IPC bridge OR Web HTTP)
+-------------------------------------------------------------------+
| DeepSeek Harness Host (Node.js ESM Cordis Plugin: `lib/index.js`) |
|                                                                   |
|  - `ctx.connection.fetch.register('/api/dsh-colab-manager/*')`    |
|  - `ColabManagerHost` (src/host/manager.ts)                       |
|      ├── State Machine (`src/shared/state-machine.ts`)            |
|      ├── Quota & Duration Estimator (`src/shared/estimator.ts`)   |
|      ├── 8-Layer Error Classifier (`src/shared/errors.ts`)        |
|      ├── Safe Idempotent Retry (`src/shared/retry.ts`)            |
|      ├── Privacy & Secret Redactor (`src/shared/privacy.ts`)      |
|      ├── Persistent State Store (`src/host/settings-store.ts`)    |
|      ├── Optional Read-Only Model Adapter (`model-service-adapter`)|
|      └── `ColabProvider` interface (`src/host/provider.ts`)       |
|            ├── `ColabCliProvider` (Production: google-colab-cli)  |
|            └── `MockColabProvider` (Gated test/fault simulation)  |
+-------------------------|-----------------------------------------+
                          v  (`spawn(..., { shell: false })`)
+-------------------------------------------------------------------+
| Official `google-colab-cli` + `scripts/colab_bridge.py`           |
|  - OS Keychain OAuth2 / ADC credentials (tokens never leave host) |
|  - `GET /tun/m/ccu-info`, `GET /tun/m/assignments`                |
|  - `colab new`, `colab stop`, `colab restart-kernel`, `colab url` |
+-------------------------------------------------------------------+
```

## 2. Module Responsibilities

| Module | Path | Responsibility |
|---|---|---|
| Domain Models | `src/shared/types.ts` | Strict TypeScript contracts for Auth, Quota, Accelerators, Runtimes, Telemetry, Diagnostics, Settings |
| Privacy Guard | `src/shared/privacy.ts` | Email masking (`d***r@example.com`), token/PII redaction, deep secret-key stripping |
| Estimator | `src/shared/estimator.ts` | CU remaining-time math, expiry capping, multi-runtime burn-rate sum, same-scope progress guard |
| Error Taxonomy | `src/shared/errors.ts` | Classifies 13+ Colab/proxy/HTTP/network/auth failure modes across 8 architectural layers |
| Safe Retry | `src/shared/retry.ts` | Finite exponential backoff + jitter + `Retry-After` + `AbortSignal` for idempotent reads ONLY |
| State Machine | `src/shared/state-machine.ts` | Validates Auth and Runtime lifecycle transitions and derives compact status badge |
| Provider Layer | `src/host/provider.ts` | `ColabProvider` interface, `ColabCliProvider` (real), `MockColabProvider` (gated test-only) |
| Persistence | `src/host/settings-store.ts` | Portable `$DSH_HOME/storages/dsh-colab-manager/state.json` with multi-account isolation |
| Model Adapter | `src/host/model-service-adapter.ts` | Optional, non-invasive read-only correlation for local Colab model proxies |
| Orchestrator | `src/host/manager.ts` | Deduplication, mutation locks, Connect/Disconnect/Reconnect/Terminate/Switch semantics |
| Host Entry | `src/index.ts` | Cordis plugin mounting `/api/dsh-colab-manager/*` routes with full `ctx.effect` teardown |
| Client Entry | `src/client/index.tsx` | Registers locale, right-sidebar tab (`order: 40`), custom guide card, dock status pill, shortcut |
| Client Views | `src/client/components/*` | `OverviewView`, `SessionsDiagnosticsView`, `SettingsView`, `Dialogs`, `DiagnosticCard` |

## 3. Data Flow & Security Boundaries

1. **Zero UI Secrets**: `scripts/colab_bridge.py` extracts only non-secret fields; `src/index.ts` additionally passes every JSON response through `stripSecretFields()`.
2. **Dynamic Tab Loading**: `ColabManagerPanel` mounts and fetches only the active tab (`overview`, `sessions`, or `settings`) on open and on each switch, using `AbortController` and a per-tab monotonic request sequence counter to prevent race conditions.
3. **Strict Field Presence**: `src/client/field-display.ts` checks `Object.prototype.hasOwnProperty.call(obj, key)` so omitted backend keys render `无字段`, while present `0`, `false`, `null`, or `""` render accurately without conflation.
4. **Destructive Safety**: `createRuntime` requires `confirmedCost: true`; `terminateRuntime` requires `confirmed: true`; `switchGpu` requires `confirmedRisk: true`; `disconnectClient` never terminates remote VMs.
