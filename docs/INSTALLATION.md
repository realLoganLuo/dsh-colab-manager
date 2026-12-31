# Complete Beginner Installation, Upgrade & Uninstall Guide

**English** | [简体中文](INSTALLATION.zh-CN.md)

Never written code before? No problem. You can **let an AI assistant install it for you in one paste**, or follow the exact copy-paste steps for **macOS**, **Windows**, or **Linux** below.

---

## Fastest Way — One-Sentence AI Install Prompt

Copy this single sentence into **DeepSeek Harness**, **Antigravity**, **Claude Code**, **Codex**, **Cursor**, or **ChatGPT**:

```text
Read https://github.com/realLoganLuo/dsh-colab-manager/blob/main/docs/INSTALLATION.md and install (or upgrade) the latest dsh-colab-manager plugin into DeepSeek Harness on my computer. I am a beginner—only pause when I need to sign in to Google in the browser or restart the app.
```

> **Using ChatGPT without terminal access?** It will guide you step-by-step with copy-paste commands for your OS.

### Execution Checklist for AI Assistants

When a user sends the prompt above, follow these steps in order (never modify files inside the DeepSeek Harness app directory):

1. **Detect OS** (`macOS`, `Windows`, or `Linux`).
2. **Check Python `>= 3.12` and `google-colab-cli` (`colab`)**:
   - **macOS / Linux:** if missing, install via `uv tool install google-colab-cli` (or `pip install google-colab-cli`).
   - **Native Windows:** inform the user that official `google-colab-cli` targets **Linux and macOS** (not native Windows). Ask whether they want **WSL2 (Ubuntu)** for live controls/waitlist, or prefer to skip the CLI and use **Offline / Manual Estimator** mode.
3. **Authenticate once:** if `colab` is installed, run `colab sessions` (or instruct the user) and pause until they finish Google OAuth2 sign-in in their browser.
4. **Download latest tarball** (`dsh-colab-manager-*.tgz`, currently `0.2.0`) from `https://github.com/realLoganLuo/dsh-colab-manager/releases/latest` (do **not** unzip).
5. **Locate bundled `dsh` CLI**:
   - **macOS:** `/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh` (fallback: `~/Applications/...`, or `which dsh`).
   - **Windows:** `%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd` (use `dsh.cmd`, **not** `DeepSeek Harness.exe`; fallback: `where.exe dsh` or search `$env:LOCALAPPDATA\Programs` & `$env:ProgramFiles` for `dsh.cmd`).
   - **Linux:** `which dsh` first (AppImage users: click *Manage dsh Command…* in the app menu); for `.deb`/`.rpm`/AUR also check `/opt/DeepSeek Harness/resources/runtime/cli/bin/dsh` or search `/opt`, `/usr/lib`, `/usr/local`, `$HOME` for executable `dsh`.
6. **Install cleanly (remove first when upgrading to bypass pnpm cache):**
   - `dsh plugin --profile desktop remove dsh-colab-manager` (if already installed)
   - `dsh plugin --profile desktop add <path-to-downloaded-tgz>`
7. **Verify & restart:** confirm `"dsh-colab-manager"` appears under both `dependencies` and `dsh.profile.bundles` in `~/.dsh/profiles/desktop/package.json` (Windows: `%USERPROFILE%\.dsh\profiles\desktop\package.json`), then tell the user to **completely quit and restart DeepSeek Harness** and open **Colab Manager** in the right sidebar **Start** view (below **Browser**).

---

## Before You Start (All Platforms)

1. **DeepSeek Harness Desktop** `>= 0.2.2-rc.1` (verified on `0.4.0-rc.1` / `0.4.0-rc.2`).
2. **Download the plugin file**:
   - Open [https://github.com/realLoganLuo/dsh-colab-manager/releases/latest](https://github.com/realLoganLuo/dsh-colab-manager/releases/latest) in your browser.
   - Download **`dsh-colab-manager-0.2.0.tgz`** into your **Downloads** folder.
   - **Tip:** Do **not** unzip or double-click the `.tgz` file — DeepSeek Harness reads it directly as a single file.
3. **Never modify files inside the DeepSeek Harness app folder.** All commands below install safely into your personal user profile (`~/.dsh/profiles/desktop/`).

---

## Option 1 · macOS Step-by-Step (Terminal)

1. Press **⌘ + Space**, type **Terminal**, and press **Enter**.
2. **Install `google-colab-cli`** (requires Python `>= 3.12`) and sign in once with Google:
   ```bash
   uv tool install google-colab-cli
   # If you don't have uv, use: pip install google-colab-cli

   # Opens your browser for official Google OAuth2 sign-in
   colab sessions
   ```
   *(Skip this step if you only want the plugin's Offline / Manual Estimator mode.)*
3. **Install the plugin** (replace `0.2.0` if you downloaded a newer version):
   ```bash
   "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
     plugin --profile desktop add ~/Downloads/dsh-colab-manager-0.2.0.tgz
   ```
   *(If you put DeepSeek Harness inside `~/Applications`, use `"$HOME/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"`. Or run **Manage dsh Command…** in the app menu so plain `dsh` works everywhere.)*
4. **Verify installation:**
   ```bash
   grep dsh-colab-manager ~/.dsh/profiles/desktop/package.json
   ```
   You should see `"dsh-colab-manager"` appear twice (`dependencies` and `dsh.profile.bundles`).
5. **Quit and reopen DeepSeek Harness** (`⌘ + Q`, then launch again). Open any chat → right sidebar **Start** view → click **Colab Manager** (directly below **Browser**).

---

## Option 2 · Windows Step-by-Step (PowerShell)

> [!NOTE]
> **Important honesty note about `google-colab-cli` on Windows:** Google's official `google-colab-cli` targets **Linux and macOS** — native Windows is **not** officially supported yet.
> - **Want live Compute Units & GPU waitlist/controls on Windows?** Install `google-colab-cli` inside **WSL2 (Ubuntu)** (requires Python `>= 3.12`).
> - **Don't want WSL2?** You can still install `dsh-colab-manager` directly on Windows Desktop and use **Offline / Manual Estimator** mode with direct links to official Colab web pages.

1. Click the **Start** menu, type **PowerShell**, and open **Windows PowerShell**.
2. **Download `dsh-colab-manager-0.2.0.tgz`** from [Releases](https://github.com/realLoganLuo/dsh-colab-manager/releases/latest) into your `Downloads` folder.
3. **Install the plugin using DSH's bundled `dsh.cmd`** (IMPORTANT: use **`dsh.cmd`**, **not** `DeepSeek Harness.exe`):
   ```powershell
   & "$env:LOCALAPPDATA\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd" `
     plugin --profile desktop add "$HOME\Downloads\dsh-colab-manager-0.2.0.tgz"
   ```
   *(If you use CMD instead of PowerShell, run: `"%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd" plugin --profile desktop add "%USERPROFILE%\Downloads\dsh-colab-manager-0.2.0.tgz"`)*

   **If PowerShell says "path not found"**, you installed DeepSeek Harness in a custom folder (or added `dsh` via the app's **Manage dsh Command…** menu). Run this auto-discovery command to find your exact `dsh.cmd`:
   ```powershell
   where.exe dsh
   Get-ChildItem -Path "$env:LOCALAPPDATA\Programs","$env:ProgramFiles" -Filter dsh.cmd -Recurse -ErrorAction SilentlyContinue | Select-Object -ExpandProperty FullName
   ```
   Then replace the path before `plugin --profile desktop add` with the path it prints.
4. *(Optional — inside WSL2 Ubuntu for live `colab` CLI)*:
   ```bash
   uv tool install google-colab-cli
   # or: pip install google-colab-cli
   colab sessions
   ```
5. **Verify installation (PowerShell):**
   ```powershell
   Select-String -Path "$HOME\.dsh\profiles\desktop\package.json" -Pattern "dsh-colab-manager"
   ```
6. **Completely close and reopen DeepSeek Harness** (also check the system tray to make sure it exited). Open any chat → right sidebar **Start** view → click **Colab Manager**.

---

## Option 3 · Linux Step-by-Step (Bash)

1. Open your **Terminal** app.
2. **Install `google-colab-cli`** (requires Python `>= 3.12`) and sign in once with Google:
   ```bash
   uv tool install google-colab-cli
   # If you don't have uv, use: pip install google-colab-cli

   # Opens your browser for official Google OAuth2 sign-in
   colab sessions
   ```
3. **Find your `dsh` CLI binary**:
   - The official Linux desktop release is primarily an **x64 AppImage**, which mounts at a temporary path every time it launches — **do not hardcode `/opt/...` for AppImage**.
   - **Recommended:** Open DeepSeek Harness and click **Manage dsh Command…** in the app menu so plain `dsh` is added to your `PATH`.
   - For `.deb` / `.rpm` / AUR installs, check `/opt/DeepSeek Harness/resources/runtime/cli/bin/dsh`, or run auto-discovery:
     ```bash
     which dsh || find /opt /usr/lib /usr/local "$HOME" -maxdepth 6 -name dsh -type f -executable 2>/dev/null
     ```
4. **Install the plugin** (replace `dsh` with the full path printed above if it is not yet on `PATH`):
   ```bash
   dsh plugin --profile desktop add ~/Downloads/dsh-colab-manager-0.2.0.tgz
   ```
   *(If you installed via `.deb`/`.rpm`/AUR at `/opt/...`, run: `"/opt/DeepSeek Harness/resources/runtime/cli/bin/dsh" plugin --profile desktop add ~/Downloads/dsh-colab-manager-0.2.0.tgz`)*
5. **Verify installation:**
   ```bash
   grep dsh-colab-manager ~/.dsh/profiles/desktop/package.json
   ```
6. **Completely quit and reopen DeepSeek Harness**. Open any chat → right sidebar **Start** view → click **Colab Manager**.

---

## Optional: Using the Global `dsh` CLI or ADC Auth

- **Global npm CLI (fallback only):** You can also install `@deepseek-ai/dsh` via `npm install -g @deepseek-ai/dsh` (or use `npx @deepseek-ai/dsh`). However, for `--profile desktop`, **prefer the CLI bundled with DeepSeek Harness Desktop** so Node and pnpm versions match.
- **Google ADC authentication (advanced, optional):** If you prefer Application Default Credentials instead of browser OAuth2, authorize with the required scopes and select **ADC** in plugin Settings:
  ```bash
  gcloud auth application-default login \
    --scopes=openid,https://www.googleapis.com/auth/cloud-platform,https://www.googleapis.com/auth/userinfo.email,https://www.googleapis.com/auth/colaboratory
  ```

---

## Optional: Build From Source (Developers)

Requires **Node.js >= 22.19.0** and **Bun >= 1.3**:

```bash
git clone https://github.com/realLoganLuo/dsh-colab-manager.git
cd dsh-colab-manager
npm run verify
npm run pack:release

# Then install ./dist/dsh-colab-manager-0.2.0.tgz using your platform's dsh command above
dsh plugin --profile desktop add ./dist/dsh-colab-manager-0.2.0.tgz
```

---

## Upgrade (Always Remove First)

When upgrading — especially if you reinstall a local `.tgz` — run `remove` before `add` so pnpm does not reuse a cached tarball:

- **macOS:**
  ```bash
  DSH="/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"
  "$DSH" plugin --profile desktop remove dsh-colab-manager
  "$DSH" plugin --profile desktop add ~/Downloads/dsh-colab-manager-0.2.0.tgz
  ```
- **Windows (PowerShell):**
  ```powershell
  $DSH = "$env:LOCALAPPDATA\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd"
  & $DSH plugin --profile desktop remove dsh-colab-manager
  & $DSH plugin --profile desktop add "$HOME\Downloads\dsh-colab-manager-0.2.0.tgz"
  ```
- **Linux (Bash):**
  ```bash
  dsh plugin --profile desktop remove dsh-colab-manager
  dsh plugin --profile desktop add ~/Downloads/dsh-colab-manager-0.2.0.tgz
  ```

Your saved settings and probe history in `~/.dsh/storages/dsh-colab-manager/state.json` are preserved automatically. Restart DeepSeek Harness after upgrading.

---

## Uninstall & Rollback

```bash
# Replace `dsh` with your platform's full path from above if needed
dsh plugin --profile desktop remove dsh-colab-manager
```

Restart DeepSeek Harness. All built-in tools, chats, workspaces, and your `google-colab-cli` login remain completely untouched.

To also wipe local plugin preferences and diagnostic logs (optional):
- **macOS / Linux:** `rm -rf ~/.dsh/storages/dsh-colab-manager`
- **Windows (PowerShell):** `Remove-Item -Recurse -Force "$HOME\.dsh\storages\dsh-colab-manager"`

---

## Need Help Checking Your Google Balance?

Run this anytime in your terminal (macOS / Linux / WSL2):
```bash
colab usage
```
If something doesn't appear or returns an error, check [TROUBLESHOOTING.md](TROUBLESHOOTING.md).
