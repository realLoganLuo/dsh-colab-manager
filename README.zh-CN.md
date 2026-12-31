# DSH Colab Manager（Colab 资源管理）

[English](README.md) | **简体中文**

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)
[![DSH](https://img.shields.io/badge/DeepSeek%20Harness-%3E%3D%200.2.2--rc.1-4d6bfe)](https://github.com/deepseek-ai/deepseek-harness)
[![Release](https://img.shields.io/github/v/release/realLoganLuo/dsh-colab-manager)](https://github.com/realLoganLuo/dsh-colab-manager/releases/latest)

面向 [DeepSeek Harness（DSH）](https://github.com/deepseek-ai/deepseek-harness) 的开源、原生 **Google Colab GPU 资源管理插件**。

让你在 DSH 右侧边栏里几秒钟看清：**剩余 Compute Units**、**当前哪些显卡真的有货**、**抢手显卡自动预约候补**（抢到立刻弹右上角倒计时通知，20 分钟不用自动归还不浪费额度）、**安全申请/断开/释放 Runtime**、**只读 GPU 监控**，并分层诊断 Colab 与本地模型代理故障。

<p align="center">
  <img src="docs/images/hero-overview-zh.png" alt="DSH Colab Manager 概览、双规格 GPU 实测徽章、实时监控、侧边栏入口与底部状态胶囊" width="100%" />
</p>
<p align="center"><sub>真实插件界面截图，使用脱敏演示数据渲染（<code>v0.1.0</code> / <code>v0.2.0</code>）。</sub></p>

---

## 不懂代码？复制这段提示词发给任意 AI 帮你自动安装

把下面方框里的全部文字复制，直接发给 **DeepSeek Harness**、**Antigravity**、**Claude Code**、**Codex**、**Cursor** 或 **ChatGPT**，它就会一步步帮你装好：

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

---

## 核心功能

- **GPU 预约候补 / 自动抢占（`v0.2.0` 新功能！）**：每 **5 分钟**（可调）自动轮询目标显卡，一有货立刻抢占并连接，在**屏幕右上角弹出全局倒计时提醒**（侧边栏关着也会弹出）；点「**立即使用（保留资源）**」取消自动归还，若 **20 分钟**未确认则**自动终止并归还 GPU**，绝不白烧 Compute Units。
- **原生右侧边栏入口**：通过 DSH 官方 `sidebarRightTabs`（`order: 40`，位于「浏览器」正下方、「更多工具」上方）注册，呈现线性 GPU 图标与实时连接状态胶囊。
- **底部状态栏摘要胶囊**：注册在官方多插件槽位 `conversation.input.dock`（如 `G4 · 01:18:43 · 520.5 CU` / `Colab · 未连接`），点击直达面板，支持在设置中一键开关。
- **诚实的数据口径**：所有指标明确标注「官方实时 / 运行时采集 / 本地估算 / 手动输入 / 暂不可获取 / 无字段」，绝不把缺失字段伪造为 `0`。
- **GPU 可用性检测（手动 + 定时自动）**：支持一键串行检测或单卡「**测库存**」（探测成功后**立刻自动释放**测试 VM）。双规格卡（如 **`A100`**）分别展示 **标准版（40GB）** 与 **高内存（80GB）** 状态徽章。
- **无容量秒级直报（`HTTP 503` / `412`）**：申请时关闭 CLI 隐藏退避重试，遇无容量约 30–40 秒立即返回（不再卡 3 分钟误报超时）。
- **安全的 Runtime 生命周期**：一键申请免填会话名（自动生成 `dsh-cm-<gpu>-xxxx`）；严格区分「断开连接（仍在计费）」与「终止并释放（强制二次确认）」。
- **只读监控与 8 层故障诊断**：独立拆分 Google 认证、账户额度、Runtime 分配、GPU 运行时、本地客户端、模型加载、模型推理代理（`HTTP 502`、`colab_proxy_error`）与 DSH Provider 配置。
- **严格合规与零凭据暴露**：仅走官方 `google-colab-cli` OAuth2（系统钥匙串）/ ADC 认证；不读浏览器 Cookie、不暴露 Token、不做保活、零遥测。
- **原生主题与中英双语**：严格使用 DSH `--dsw-*` 设计令牌，自适应深色/浅色主题，无 Emoji 图标。

---

## 5 分钟零基础快速安装（macOS / Windows / Linux）

先打开 [Releases 页面](https://github.com/realLoganLuo/dsh-colab-manager/releases/latest) 下载 **`dsh-colab-manager-0.2.0.tgz`** 到「下载（Downloads）」文件夹（**不要解压！**）。

### 第一步：安装并登录 `google-colab-cli`（需要 Python >= 3.12）

- **macOS / Linux / WSL2：**
  ```bash
  uv tool install google-colab-cli
  # 或者：pip install google-colab-cli

  # 在浏览器中完成一次官方 Google OAuth2 授权
  colab sessions
  ```
- **Windows：** 官方 `google-colab-cli` 目前仅正式支持 **Linux 和 macOS**（暂不支持原生 Windows）。想启用实时额度与预约候补请使用 **WSL2（Ubuntu）**；不想折腾 WSL2 也可跳过本步，直接用插件的「**离线手动估算模式**」。

### 第二步：安装插件到 DeepSeek Harness 桌面版

- **macOS（终端 Terminal）：**
  ```bash
  "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
    plugin --profile desktop add ~/Downloads/dsh-colab-manager-0.2.0.tgz
  ```
- **Windows（PowerShell — 一定要用 `dsh.cmd`，不要用 `DeepSeek Harness.exe`）：**
  ```powershell
  & "$env:LOCALAPPDATA\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd" `
    plugin --profile desktop add "$HOME\Downloads\dsh-colab-manager-0.2.0.tgz"
  ```
- **Linux（Bash — AppImage 用户建议先在软件菜单点击 *Manage dsh Command…*）：**
  ```bash
  dsh plugin --profile desktop add ~/Downloads/dsh-colab-manager-0.2.0.tgz
  ```
  *(如果是 `.deb`/`.rpm`/AUR 安装，请检查 `/opt/DeepSeek Harness/resources/runtime/cli/bin/dsh`，或运行 `which dsh || find /opt /usr/lib /usr/local "$HOME" -maxdepth 6 -name dsh -type f -executable 2>/dev/null` 自动查找。)*

### 第三步：重启 DeepSeek Harness 并开始使用

1. **彻底退出并重启** DeepSeek Harness。
2. 打开任意对话会话。
3. 在右侧边栏「开始」视图中点击 **Colab 资源管理**（位于「浏览器」下方、「更多工具」上方）。

> [!TIP]
> 升级本地 `.tgz` 前，请先执行 `dsh plugin --profile desktop remove dsh-colab-manager` 再 `add`，避免 pnpm 缓存旧包。完整零基础教程与自动查找命令见 [docs/INSTALLATION.zh-CN.md](docs/INSTALLATION.zh-CN.md)。

---

## 简单图文使用教程（5 步上手）

### 第 1 步 · 看清额度与哪张卡真的有货

打开 **Colab 资源管理** 或点击底部状态胶囊，即可看到实时 **Compute Units** 余额、消耗速率与每张卡的实测库存状态（见上方总览截图）：绿色「**有资源**」、黄色「**暂无资源**」，以及 **`A100`** 双规格独立状态标签。

### 第 2 步 · 预约候补稀缺显卡（抢到弹窗 + 20 分钟自动归还）

暂时没货？直接在「**概览与 GPU**」打开 **GPU 预约候补**（或点击任意显卡卡片上的「**预约候补**」）。插件每 **5 分钟**（可调）自动尝试一次；抢到后立刻连接并在**右上角弹出全局倒计时提醒**。点「**立即使用（保留资源）**」即可取消自动归还；若 **20 分钟**无人确认，会自动终止并归还 GPU，保护额度不浪费。

<p align="center">
  <img src="docs/images/waitlist-toast-zh.png" alt="GPU 预约候补卡片与右上角全局抢占倒计时弹窗（19:42，含立即使用与立即归还按钮）" width="100%" />
</p>

### 第 3 步 · 一键申请并连接（免填会话名）

在显示「**有资源**」的显卡卡片上点击「**申请并连接**」。会话名（`dsh-cm-<gpu>-xxxx`）自动生成；遇无容量约 30–40 秒直接返回「暂无资源」，不再长时间卡顿。

<p align="center">
  <img src="docs/images/create-modal-zh.png" alt="确认创建新 Colab Runtime 弹窗（无需手填会话名）" width="440" />
</p>

### 第 4 步 · 看监控、安全释放与分层排障

在「**概览与 GPU**」查看只读监控，在「**会话与诊断**」查看 **8 层健康状态矩阵** 与脱敏后的 `HTTP 503` / `502` 诊断卡片：

> [!IMPORTANT]
> **断开连接**仅断开本插件客户端，云端 VM **仍在继续计费**；停止使用请务必点击「**终止并释放**」（会弹出二次危险确认框）立即停止计费。

<p align="center">
  <img src="docs/images/diagnostics-zh.png" alt="云端活跃会话、8 层健康诊断与 HTTP 503 脱敏诊断卡片" width="460" />
</p>

### 第 5 步 · 开启后台定时测库存（可选）

在「**设置 → GPU 可用性定时检测**」中开启后台检测（`10 / 15 / 30 / 60 分钟`）并勾选常用显卡。已有运行中实例或未登录时会自动跳过，探测成功后也会立即释放测试 VM。

<p align="center">
  <img src="docs/images/settings-probe-zh.png" alt="GPU 可用性定时检测设置页" width="460" />
</p>

---

## 安全开源模型推荐速查表

下方所有链接均已**实时验证可用**（`HTTP 200`、非受限、**纯 `.gguf` / `.safetensors` 权重格式**，零 `.pkl`/`.bin` 文件）。完整安全原理、本地 Mac / NVIDIA 对照表与 `llama.cpp` 参数请查看 **[docs/MODELS.zh-CN.md](docs/MODELS.zh-CN.md)**。

| 硬件档位 | 推荐模型 | 建议量化 |
|---|---|---|
| **Colab T4 (16 GB)** / 16 GB Mac / 8–16 GB N 卡 | [Qwen3.5 9B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3.5-9B-abliterated-GGUF) · [Gemma 4 12B Abliterated](https://huggingface.co/huihui-ai/Huihui-gemma-4-12B-it-qat-q4_0-unquantized-abliterated-GGUF) | `Q4_K_M`（5.24 GiB）/ `Q4_K`（6.87 GiB） |
| **Colab L4 (24 GB)** / 24–32 GB Mac / RTX 3090–4090 | [Qwen3 14B Abliterated](https://huggingface.co/bartowski/huihui-ai_Qwen3-14B-abliterated-GGUF) · [Qwen3.5 27B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3.5-27B-abliterated-GGUF) | `Q8_0`（14.62 GiB）/ `Q4_K_M`（15.40 GiB） |
| **Colab A100 (40 GB)** / 36–48 GB Mac | [AtomicChat Qwen4 35B-A3B Uncensored](https://huggingface.co/AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF) · [Qwen3-Coder 30B-A3B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3-Coder-30B-A3B-Instruct-abliterated-i1-GGUF) | `AD-IQ4_XS`（33.00 GiB）/ `i1-Q4_K_M`（17.28 GiB） |
| **Colab A100 80 GB / H100 80 GB / G4 96 GB** / 64 GB+ Mac | [AtomicChat Qwen4 35B-A3B Uncensored](https://huggingface.co/AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF) · [Llama 3.3 70B Abliterated](https://huggingface.co/bartowski/Llama-3.3-70B-Instruct-abliterated-GGUF) | `Q8_0`（55.88 GiB，128K–192K 上下文）/ `Q4_K_M`–`Q6_K` |

> **合规提示：** 无审查 / 去拒绝模型仅限用于合法研究、创意写作、红队评测与私密本地推理，请遵守当地法律法规及 Google Colab 服务条款（ToS/AUP）。

---

## 支持的显卡参考

| 代号 | 型号 | 显存 | 高内存选项 | 参考速率（本地估算） |
|---|---|---|---|---|
| `H100` | NVIDIA H100 (Hopper) | 80 GB HBM3 | 固定高内存 | ~15–20 CU/h |
| `G4` | NVIDIA RTX PRO 6000 (Blackwell) | 96 GB GDDR7 | 固定高内存 | ~8–10 CU/h |
| `A100` | NVIDIA A100 (Ampere) | 40 GB / 80 GB HBM2e | 可选（标准版 / 高内存） | ~5.4–8.5 CU/h |
| `L4` | NVIDIA L4 (Ada Lovelace) | 24 GB GDDR6 | 固定高内存 | ~1.7–2.4 CU/h |
| `T4` | NVIDIA Tesla T4 (Turing) | 16 GB GDDR6 | 可选（标准版 / 高内存） | ~1.2–1.7 CU/h |
| `V6E1` / `V5E1` | Cloud TPU v6e-1 / v5e-1 | TPU | 固定高内存 | 动态 |
| `CPU` | Standard CPU | 系统内存 | 可选 | ~0.07–0.24 CU/h |

> 以上速率仅在空闲（`0.00 CU/h`）时作为**本地估算参考**展示；实际费率以 Google Colab 官方实时动态计费为准。

---

## 文档导航

| 主题 | 简体中文 | English |
|---|---|---|
| 零基础安装、升级与卸载（macOS / Win / Linux） | [INSTALLATION.zh-CN.md](docs/INSTALLATION.zh-CN.md) | [INSTALLATION.md](docs/INSTALLATION.md) |
| 完整使用教程（含预约候补与定时测库存） | [USER_GUIDE.zh-CN.md](docs/USER_GUIDE.zh-CN.md) | [USER_GUIDE.md](docs/USER_GUIDE.md) |
| 安全开源模型与硬件搭配指南 | [MODELS.zh-CN.md](docs/MODELS.zh-CN.md) | [MODELS.md](docs/MODELS.md) |
| 常见问题与排障（`503` / `502` / `412` / `401`） | [TROUBLESHOOTING.zh-CN.md](docs/TROUBLESHOOTING.zh-CN.md) | [TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) |
| 系统架构设计 | — | [ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| 技术可行性与能力矩阵 | — | [FEASIBILITY.md](docs/FEASIBILITY.md) |
| Google 与 DSH 合规说明 | — | [COMPLIANCE.md](docs/COMPLIANCE.md) |
| 已知限制与边界 | — | [KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) |
| 开发与测试指南 | — | [DEVELOPMENT.md](docs/DEVELOPMENT.md) |

## 参与贡献与安全

- 欢迎提 Issue 和 PR，详见 [CONTRIBUTING.md](CONTRIBUTING.md)。
- 隐私说明见 [PRIVACY.md](PRIVACY.md)，安全漏洞反馈见 [SECURITY.md](SECURITY.md)。

## 开源协议

[Apache-2.0](LICENSE)
