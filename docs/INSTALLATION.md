# Installation, Upgrade, Uninstall & Rollback Guide

## 1. Prerequisites

- **DeepSeek Harness Desktop** (`>= 0.2.2-rc.1`, verified on `0.4.0-rc.1` on macOS Apple Silicon)
- **For live Colab account & GPU controls**: Google's official `google-colab-cli`:
  ```bash
  uv tool install google-colab-cli
  # or: pip install google-colab-cli
  colab sessions   # Opens official Google OAuth2 browser consent once
  ```
  > Without `google-colab-cli`, the plugin still installs and opens safely in Guided Setup / Offline Manual Estimator mode.

## 2. Install into DeepSeek Harness Desktop Profile

DSH provides its own official CLI bundled inside `/Applications/DeepSeek Harness.app`. **Never modify files inside `/Applications/DeepSeek Harness.app`.**

### Option A: Install from release tarball (recommended for end users)
```bash
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
  plugin --profile desktop add /path/to/dsh-colab-manager-0.1.0.tgz
```

### Option B: Install from local source directory (for developers / local testing)
```bash
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
  plugin --profile desktop add file:/Users/Admin/.gemini/antigravity/scratch/dsh-colab-manager
```

After installation:
- Verify `~/.dsh/profiles/desktop/package.json` includes `"dsh-colab-manager"` in both `dependencies` and `dsh.profile.bundles`.
- If DeepSeek Harness is currently running without HMR enabled for bundle additions, save any work and restart DeepSeek Harness.
- Open any conversation session and look at the right sidebar Start view (`开始`): **Colab 资源管理** appears directly below **浏览器** and above **更多工具**.

## 3. Upgrade

Rebuild or download the new `.tgz` tarball and re-run `dsh plugin --profile desktop add <new-tgz-or-path>`. Your user settings stored in `~/.dsh/storages/dsh-colab-manager/state.json` are preserved across upgrades.

## 4. Uninstall

```bash
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
  plugin --profile desktop remove dsh-colab-manager
```

Optionally remove local plugin preferences & diagnostic logs (this does **NOT** delete your Google Colab CLI OAuth token or any DSH conversations):
```bash
rm -rf ~/.dsh/storages/dsh-colab-manager
```

## 5. Rollback

Because installation only touches `~/.dsh/profiles/desktop/package.json`, `pnpm-lock.yaml`, and `node_modules` (and never touches `/Applications/DeepSeek Harness.app` or `~/.dsh/local-models/*`), rolling back is instantaneous:
1. Run `dsh plugin --profile desktop remove dsh-colab-manager`.
2. Restart DeepSeek Harness if open.
3. All built-in tools, chats, workspaces, and existing local model services remain completely untouched.
