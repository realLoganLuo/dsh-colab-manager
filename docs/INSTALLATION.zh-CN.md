# 零基础跨平台安装、升级与卸载教程（macOS / Windows / Linux）

[English](INSTALLATION.md) | **简体中文**

完全没写过代码也没关系！你可以直接 **复制下面这段提示词交给任意 AI 帮你全自动安装**，也可以跟着对应系统的复制粘贴步骤 5 分钟装好。

---

## 最省事方式：不懂代码？复制这段提示词发给任意 AI 帮你自动安装

把下面方框里的全部文字复制，直接发给 **DeepSeek Harness**、**Antigravity**、**Claude Code**、**Codex**、**Cursor** 或 **ChatGPT**：

```text
请帮我在当前电脑上安装（或升级）DeepSeek Harness 插件 dsh-colab-manager（来自 GitHub Releases）。我是零基础小白，请用通俗的话一步步操作，只有在需要我浏览器登录 Google 或重启软件时再叫我。

请按顺序完成以下步骤：
1. 自动判断我当前的操作系统（macOS、Windows 或 Linux）。
2. 检查我是否安装了 Python 3.12+ 和 Google 官方命令行工具 `google-colab-cli`（即 `colab` 命令）：
   - macOS / Linux：如果没装，请帮我用 `uv tool install google-colab-cli`（或 `pip install google-colab-cli`）安装。
   - 原生 Windows：请如实提醒我官方 `google-colab-cli` 主要支持 Linux 和 macOS（暂不正式支持原生 Windows），问我想用 WSL2（Ubuntu）来启用实时额度/预约候补，还是直接跳过 CLI 使用插件的「离线手动估算模式」。
3. 如果 `colab` 可用，运行 `colab sessions`（或提示我运行）并暂停，等我在浏览器里登录自己的 Google 账号。
4. 从官方 Releases 页面下载最新的 `dsh-colab-manager-*.tgz`（当前最新为 `dsh-colab-manager-0.2.0.tgz`）：
   https://github.com/realLoganLuo/dsh-colab-manager/releases/latest
5. 找到 DeepSeek Harness 桌面版自带的 `dsh` 命令行工具（绝不要修改软件安装目录里的任何文件）：
   - macOS：`/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh`（或 `~/Applications/...`，或 `which dsh`）
   - Windows：`%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd`（一定要用 `dsh.cmd`，不要用 `DeepSeek Harness.exe`；找不到就运行 `where.exe dsh` 或在 `$env:LOCALAPPDATA\Programs` 与 `$env:ProgramFiles` 下搜索 `dsh.cmd`）
   - Linux：优先执行 `which dsh`（AppImage 用户可在软件菜单里点「管理 dsh 命令… / Manage dsh Command…」）；如果是 `.deb`/`.rpm`/AUR 安装，再检查 `/opt/DeepSeek Harness/resources/runtime/cli/bin/dsh` 或在 `/opt`、`/usr/lib`、`/usr/local`、`$HOME` 下搜索可执行的 `dsh`。
6. 如果已经装过旧版 `dsh-colab-manager`，先卸载以防 pnpm 缓存旧包：
   `dsh plugin --profile desktop remove dsh-colab-manager`
   然后再安装刚下载的 `.tgz`：
   `dsh plugin --profile desktop add <刚才下载的 tgz 完整路径>`
7. 检查 `~/.dsh/profiles/desktop/package.json`（Windows 为 `%USERPROFILE%\.dsh\profiles\desktop\package.json`）里的 `dependencies` 和 `dsh.profile.bundles` 是否都已包含 `"dsh-colab-manager"`。
8. 提醒我彻底退出并重新打开 DeepSeek Harness，并告诉我怎么在右侧边栏「开始」视图（浏览器正下方）找到「Colab 资源管理」。
```

> **如果发给无法直接操作电脑终端的网页版 ChatGPT：** 它会按你的系统逐条给出可直接复制粘贴的命令，跟着敲就行。

---

## 开始前准备（全平台通用）

1. 确保已安装 **DeepSeek Harness 桌面版** `>= 0.2.2-rc.1`（已在 `0.4.0-rc.1` / `0.4.0-rc.2` 实机验证）。
2. **下载插件安装包**：
   - 浏览器打开 [https://github.com/realLoganLuo/dsh-colab-manager/releases/latest](https://github.com/realLoganLuo/dsh-colab-manager/releases/latest)。
   - 点击下载 **`dsh-colab-manager-0.2.0.tgz`**，放到系统的「下载（Downloads）」文件夹即可。
   - **重要提示：** **不要解压、也不要双击**这个 `.tgz` 文件，DeepSeek Harness 会直接读取它。
3. **安全原则：** 不要修改 DeepSeek Harness 安装目录里的任何文件；以下安装命令只会写入你个人的 `~/.dsh/profiles/desktop/` 目录。

---

## 方式 1 · macOS 图文步骤（终端 Terminal）

1. 按键盘 **`⌘ + 空格`**，输入 **终端**（或 **Terminal**），按回车打开。
2. **安装并登录 `google-colab-cli`**（需要 Python `>= 3.12`）：
   ```bash
   uv tool install google-colab-cli
   # 如果提示找不到 uv，可改用：pip install google-colab-cli

   # 会自动打开浏览器，登录你自己的 Google 账号完成官方 OAuth2 授权
   colab sessions
   ```
   *(如果只想用「离线手动估算模式」，可跳过这一步。)*
3. **安装插件到 DeepSeek Harness**（如果你下载了更新的版本号，把 `0.2.0` 改成实际版本号）：
   ```bash
   "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
     plugin --profile desktop add ~/Downloads/dsh-colab-manager-0.2.0.tgz
   ```
   *(如果把 App 放到了个人 `~/Applications` 目录，把开头换成 `"$HOME/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"`；也可以在软件菜单里点击 **Manage dsh Command…** 注册全局 `dsh` 命令。)*
4. **验证是否装好：**
   ```bash
   grep dsh-colab-manager ~/.dsh/profiles/desktop/package.json
   ```
   看到两行都出现 `"dsh-colab-manager"`（`dependencies` 和 `dsh.profile.bundles`）就成功了！
5. **彻底退出并重启 DeepSeek Harness**（按 **`⌘ + Q`** 彻底退出，再重新打开）。打开任意对话 → 右侧边栏「开始」视图 → 点击 **Colab 资源管理**（位于「浏览器」正下方）。

---

## 方式 2 · Windows 步骤（PowerShell / CMD）

> [!NOTE]
> **Windows 用户必看（诚实说明）：** Google 官方 `google-colab-cli` 目前正式支持 **Linux 和 macOS**，**暂不正式支持原生 Windows**。
> - **想在 Windows 上看实时额度、用 GPU 预约候补？** 推荐在 **WSL2（Ubuntu）** 里安装 `google-colab-cli`（需要 Python `>= 3.12`）。
> - **不想折腾 WSL2？** 依然可以在 Windows 桌面版直接安装本插件，并使用「**离线手动估算模式**」+ 官方 Colab 网页快捷入口。

1. 点击左下角「开始」菜单，搜索 **PowerShell**，打开 **Windows PowerShell**。
2. 确认你已从 [Releases 页面](https://github.com/realLoganLuo/dsh-colab-manager/releases/latest) 把 `dsh-colab-manager-0.2.0.tgz` 下载到了 `Downloads`（下载）文件夹。
3. **运行安装命令**（**重点：一定要用 `dsh.cmd`，不要用 `DeepSeek Harness.exe`**）：
   ```powershell
   & "$env:LOCALAPPDATA\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd" `
     plugin --profile desktop add "$HOME\Downloads\dsh-colab-manager-0.2.0.tgz"
   ```
   *(如果你打开的是黑色 **CMD 命令提示符**，请复制下面这行：)*
   ```cmd
   "%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd" plugin --profile desktop add "%USERPROFILE%\Downloads\dsh-colab-manager-0.2.0.tgz"
   ```

   **如果提示找不到路径**（例如你把软件装到了 D 盘或其他自定义目录），运行下面两条自动查找命令：
   ```powershell
   where.exe dsh
   Get-ChildItem -Path "$env:LOCALAPPDATA\Programs","$env:ProgramFiles" -Filter dsh.cmd -Recurse -ErrorAction SilentlyContinue | Select-Object -ExpandProperty FullName
   ```
   把输出出来的完整 `dsh.cmd` 路径替换进上面的安装命令即可。
4. *(可选：在 **WSL2 Ubuntu** 终端里安装 `google-colab-cli`)*：
   ```bash
   uv tool install google-colab-cli
   # 或者：pip install google-colab-cli
   colab sessions
   ```
5. **验证是否装好（PowerShell）：**
   ```powershell
   Select-String -Path "$HOME\.dsh\profiles\desktop\package.json" -Pattern "dsh-colab-manager"
   ```
6. **彻底退出并重启 DeepSeek Harness**（记得看一眼右下角系统托盘确保完全退出），打开任意对话 → 右侧边栏「开始」视图 → 点击 **Colab 资源管理**。

---

## 方式 3 · Linux 步骤（Bash）

1. 打开系统 **终端（Terminal）**。
2. **安装并登录 `google-colab-cli`**（需要 Python `>= 3.12`）：
   ```bash
   uv tool install google-colab-cli
   # 如果提示找不到 uv，可改用：pip install google-colab-cli

   # 在浏览器完成一次官方 Google OAuth2 授权
   colab sessions
   ```
3. **找到你的 `dsh` 命令行工具**：
   - 官方 Linux 桌面版以 **x64 AppImage** 为主，每次启动会挂载到临时路径，**不要给 AppImage 写死 `/opt/...` 路径**。
   - **最推荐：** 在 DeepSeek Harness 软件菜单里点击 **Manage dsh Command…**（管理 dsh 命令），即可直接在终端用 `dsh`。
   - 如果是 `.deb` / `.rpm` / AUR 安装包，通常位于 `/opt/DeepSeek Harness/resources/runtime/cli/bin/dsh`，也可以用下面命令自动查找：
     ```bash
     which dsh || find /opt /usr/lib /usr/local "$HOME" -maxdepth 6 -name dsh -type f -executable 2>/dev/null
     ```
4. **安装插件**（若 `dsh` 还没加入 `PATH`，把开头换成上面查出来的完整路径）：
   ```bash
   dsh plugin --profile desktop add ~/Downloads/dsh-colab-manager-0.2.0.tgz
   ```
   *(如果是 `/opt/...` 安装方式，例如：`"/opt/DeepSeek Harness/resources/runtime/cli/bin/dsh" plugin --profile desktop add ~/Downloads/dsh-colab-manager-0.2.0.tgz`)*
5. **验证是否装好：**
   ```bash
   grep dsh-colab-manager ~/.dsh/profiles/desktop/package.json
   ```
6. **彻底退出并重启 DeepSeek Harness**，打开任意对话 → 右侧边栏「开始」视图 → 点击 **Colab 资源管理**。

---

## 可选：全局 npm CLI 与 ADC 认证

- **全局 npm CLI（仅备选）：** 也可运行 `npm install -g @deepseek-ai/dsh`（或 `npx @deepseek-ai/dsh`）。但安装桌面版插件（`--profile desktop`）时**优先使用桌面软件自带的 `dsh`**，保证 Node 与 pnpm 版本一致。
- **Google ADC 认证（进阶可选）：** 如果希望用 Application Default Credentials 而非浏览器 OAuth2，可按以下 Scope 授权并在插件「设置」中切换认证模式为 **ADC**：
  ```bash
  gcloud auth application-default login \
    --scopes=openid,https://www.googleapis.com/auth/cloud-platform,https://www.googleapis.com/auth/userinfo.email,https://www.googleapis.com/auth/colaboratory
  ```

---

## 可选：从源码构建（开发者）

需要 **Node.js >= 22.19.0** 与 **Bun >= 1.3**：

```bash
git clone https://github.com/realLoganLuo/dsh-colab-manager.git
cd dsh-colab-manager
npm run verify
npm run pack:release

# 再用对应系统的 dsh 命令安装 ./dist/dsh-colab-manager-0.2.0.tgz
dsh plugin --profile desktop add ./dist/dsh-colab-manager-0.2.0.tgz
```

---

## 升级插件（务必先卸载再安装）

升级插件（尤其是重新打包的本地 `.tgz`）时，请**先执行 `remove` 再执行 `add`**，避免 pnpm 命中旧缓存：

- **macOS：**
  ```bash
  DSH="/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"
  "$DSH" plugin --profile desktop remove dsh-colab-manager
  "$DSH" plugin --profile desktop add ~/Downloads/dsh-colab-manager-0.2.0.tgz
  ```
- **Windows（PowerShell）：**
  ```powershell
  $DSH = "$env:LOCALAPPDATA\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd"
  & $DSH plugin --profile desktop remove dsh-colab-manager
  & $DSH plugin --profile desktop add "$HOME\Downloads\dsh-colab-manager-0.2.0.tgz"
  ```
- **Linux（Bash）：**
  ```bash
  dsh plugin --profile desktop remove dsh-colab-manager
  dsh plugin --profile desktop add ~/Downloads/dsh-colab-manager-0.2.0.tgz
  ```

你在 `~/.dsh/storages/dsh-colab-manager/state.json` 里的偏好设置和探测历史会在升级后自动保留。升级完重启 DeepSeek Harness 即可生效。

---

## 卸载与回滚

```bash
# 如未注册全局 dsh，请替换为你系统对应的完整路径
dsh plugin --profile desktop remove dsh-colab-manager
```

重启 DeepSeek Harness 即可。所有内置工具、历史对话、工作区和你的 `google-colab-cli` 登录状态都不会受到影响。

如果想顺便清理插件本地设置和诊断日志（可选）：
- **macOS / Linux：** `rm -rf ~/.dsh/storages/dsh-colab-manager`
- **Windows（PowerShell）：** `Remove-Item -Recurse -Force "$HOME\.dsh\storages\dsh-colab-manager"`

---

## 随时查余额与排障

在终端（macOS / Linux / WSL2）运行以下命令可随时核对 Google Colab 官方余额：
```bash
colab usage
```
如果遇到报错或未显示入口，请查看 [TROUBLESHOOTING.zh-CN.md](TROUBLESHOOTING.zh-CN.md)。
