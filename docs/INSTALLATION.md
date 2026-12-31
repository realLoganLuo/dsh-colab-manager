# Installation, Upgrade, Uninstall & Rollback Guide

**English** | [简体中文](INSTALLATION.zh-CN.md)

## 1. Prerequisites

- **DeepSeek Harness Desktop** `>= 0.2.2-rc.1` (verified on `0.4.0-rc.1` / `0.4.0-rc.2` on macOS Apple Silicon)
- **For live Colab account & GPU controls**: Google's official `google-colab-cli`:
  ```bash
  uv tool install google-colab-cli
  # or: pip install google-colab-cli

  # Sign in once via official Google OAuth2 browser consent
  colab sessions
  ```
  Verify your account balance anytime in terminal:
  ```bash
  colab usage
  ```
  > Without `google-colab-cli`, the plugin still installs and opens safely in **Guided Setup** / **Offline Manual Estimator** mode.

### Optional: ADC authentication mode
If you prefer Google Application Default Credentials instead of interactive OAuth2, mint ADC with the required Colab scopes and select **ADC** in plugin Settings:
```bash
gcloud auth application-default login \
  --scopes=openid,https://www.googleapis.com/auth/cloud-platform,https://www.googleapis.com/auth/userinfo.email,https://www.googleapis.com/auth/colaboratory
```

## 2. Install into DeepSeek Harness Desktop Profile

DSH bundles its own CLI inside the desktop app. **Never modify files inside `/Applications/DeepSeek Harness.app`.**

### Option A — Install from GitHub Release tarball (recommended)

1. Download `dsh-colab-manager-0.1.0.tgz` from the [Releases page](https://github.com/realLoganLuo/dsh-colab-manager/releases/latest).
2. Install it into your `desktop` profile:

   - **macOS:**
     ```bash
     "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
       plugin --profile desktop add ~/Downloads/dsh-colab-manager-0.1.0.tgz
     ```
   - **Linux / Windows:** Locate the `dsh` CLI bundled with your DeepSeek Harness installation and run:
     ```bash
     dsh plugin --profile desktop add /path/to/dsh-colab-manager-0.1.0.tgz
     ```

### Option B — Build from source

Requires **Node.js >= 22.19.0** and **Bun >= 1.3**:

```bash
git clone https://github.com/realLoganLuo/dsh-colab-manager.git
cd dsh-colab-manager
npm run verify
npm run pack:release

# macOS example
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
  plugin --profile desktop add ./dist/dsh-colab-manager-0.1.0.tgz
```

### After installing

1. Verify `~/.dsh/profiles/desktop/package.json` includes `"dsh-colab-manager"` under both `dependencies` and `dsh.profile.bundles`.
2. **Completely quit and restart DeepSeek Harness** (save any active work first).
3. Open any conversation session and look at the right sidebar **Start** view: **Colab Manager** (`Colab 资源管理`) appears directly below **Browser** and above **More Tools**.

## 3. Upgrade

When upgrading — especially when reinstalling a local `.tgz` with the same version number — run `remove` before `add` so pnpm does not reuse a cached tarball:

```bash
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
  plugin --profile desktop remove dsh-colab-manager

"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
  plugin --profile desktop add /path/to/new-dsh-colab-manager.tgz
```

Your preferences and saved probe history in `~/.dsh/storages/dsh-colab-manager/state.json` are preserved across upgrades. Restart DeepSeek Harness after installing.

## 4. Uninstall

```bash
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
  plugin --profile desktop remove dsh-colab-manager
```

Optionally remove local plugin settings and diagnostic logs (this does **not** remove your `google-colab-cli` login or any DSH chats):
```bash
rm -rf ~/.dsh/storages/dsh-colab-manager
```

## 5. Rollback

Installation only touches `~/.dsh/profiles/desktop/package.json`, `pnpm-lock.yaml`, and `node_modules/`. To roll back:
1. Run `dsh plugin --profile desktop remove dsh-colab-manager`.
2. Restart DeepSeek Harness.
3. All built-in tools, chats, workspaces, and local model services remain untouched.
