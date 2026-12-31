# Test Environment Specification

**Prepared:** 2026-12-29

## Host Machine & Software Versions
- **OS:** macOS (Apple Silicon)
- **Target Application:** `/Applications/DeepSeek Harness.app` (`v0.4.0-rc.1`)
- **Bundled DSH CLI:** `/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh`
- **DSH Desktop Profile:** `~/.dsh/profiles/desktop`
- **Node.js:** `v24.15.0` (nvm) / `v24.22.3` (DSH bundled)
- **Bun:** `1.3.13` (`~/.bun/bin/bun`)
- **Official Colab CLI:** `google-colab-cli 0.8.1` (`~/.local/bin/colab`)

## Project & Artifact Paths
- **Project Root (Git Repo):** `<repo-root>`
- **Built Host Entry:** `<repo-root>/lib/index.js`
- **Built Client Entry:** `<repo-root>/lib/client.js`
- **Packaged Tarball:** `<repo-root>/dist/dsh-colab-manager-0.1.0.tgz`
- **Installed Plugin Directory:** `~/.dsh/profiles/desktop/node_modules/dsh-colab-manager`
- **Plugin Runtime State File:** `~/.dsh/storages/dsh-colab-manager/state.json`
- **Optional Local Model Proxy (Read-Only Observed, Do NOT Modify):** `~/.dsh/local-models/colab-qwen4/settings.json`

## Pre-Acceptance Baseline (2026-12-31)
- `npm run verify`: **16/16 tests PASSED** (unit + integration + mock + static checks + bundle audit).
- Live read-only bridge verification (`colab_bridge.py overview`): **PASSED** (`authState: AUTHENTICATED`, `eligibleGpus: ["H100", "G4", "A100", "L4", "T4"]`, `eligibleTpus: ["V6E1", "V5E1"]`).
- Active cloud runtimes before acceptance: **0** (no running user workloads consumed during build/install).

## Safe Verification Commands
```bash
# Re-run full automated suite (zero cloud billing)
cd <repo-root>
npm run verify

# Inspect installed desktop profile entry
cat ~/.dsh/profiles/desktop/package.json

# Check live Colab session count without allocating anything
colab sessions
colab usage
```
