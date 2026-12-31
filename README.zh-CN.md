# DSH Colab Manager（Colab 资源管理）

[English](README.md) | **简体中文**

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)
[![DSH](https://img.shields.io/badge/DeepSeek%20Harness-%3E%3D%200.2.2--rc.1-4d6bfe)](https://github.com/deepseek-ai/deepseek-harness)
[![Release](https://img.shields.io/github/v/release/realLoganLuo/dsh-colab-manager)](https://github.com/realLoganLuo/dsh-colab-manager/releases/latest)

面向 [DeepSeek Harness（DSH）](https://github.com/deepseek-ai/deepseek-harness) 的开源、原生 **Google Colab GPU 资源管理插件**。

让你在 DSH 右侧边栏里几秒钟看清：**剩余 Compute Units**、**当前哪些显卡真的有资源**（支持手动与定时探测）、**预计可用时长**、**安全申请/断开/释放 Runtime**、**只读 GPU 监控**，并分层诊断 Colab 与本地模型代理故障。

<p align="center">
  <img src="docs/images/hero-overview-zh.png" alt="DSH Colab Manager 概览、双规格 GPU 实测徽章、实时监控、侧边栏入口与底部状态胶囊" width="100%" />
</p>
<p align="center"><sub>真实插件界面截图，使用脱敏演示数据渲染（<code>v0.1.0</code>）。</sub></p>

---

## 核心功能

- **原生右侧边栏入口**：通过 DSH 官方 `sidebarRightTabs`（`order: 40`，位于「浏览器」正下方、「更多工具」上方）注册，呈现线性 GPU 图标与实时连接状态胶囊。
- **底部状态栏摘要胶囊**：注册在官方多插件槽位 `conversation.input.dock`（如 `A100 · 02:35:21 · 128.5 CU` / `Colab · 未连接`），点击直达面板，支持在设置中一键开关。
- **诚实的数据口径**：所有指标明确标注「官方实时 / 运行时采集 / 本地估算 / 手动输入 / 暂不可获取 / 无字段」，绝不把缺失字段伪造为 `0`。
- **GPU 可用性检测（手动 + 定时自动）**：
  - 支持一键串行检测目标显卡，或点击单卡「**测库存**」探测实时容量（因 Google 官方无只读库存 API，探测通过单次 `colab new` 执行，**一旦分配成功立刻自动 `colab stop` 释放**）。
  - 双规格卡（如 **`A100`**）分别展示 **标准版（40GB）** 与 **高内存（80GB）** 的独立实测状态标签。
  - 可在设置中开启 **后台定时检测**（`10 / 15 / 30 / 60` 分钟），仅在已登录、无活跃云端实例且无并发操作时运行。
- **无容量秒级直报（`HTTP 503` / `412`）**：申请时关闭 CLI 隐藏退避重试，遇无容量约 30–40 秒立即返回（不再卡 3 分钟误报超时），自动关闭弹窗、滚动展示诊断卡片，并将对应显卡标记为「**暂无资源**」。
- **安全的 Runtime 生命周期**：
  - **一键申请并连接**：弹窗仅展示 GPU、显存、高内存规格与扣费提醒，自动生成会话名（`dsh-cm-<gpu>-xxxx`），内置等待秒数进度条与「取消」按钮。
  - **严格区分「断开」与「终止」**：「断开连接」仅断开本插件附着（明确提醒云端仍在计费）；「终止并释放」强制二次危险确认。
- **只读监控与 8 层故障诊断**：独立拆分 Google 认证、账户额度、Runtime 分配、GPU 运行时、本地客户端、模型加载、模型推理代理（`HTTP 502`、`colab_proxy_error`、`Connection was lost`）与 DSH Provider 配置。
- **严格合规与零凭据暴露**：仅走官方 `google-colab-cli` OAuth2（系统钥匙串）/ ADC 认证；不读浏览器 Cookie、不向前端暴露 Token、不做防休眠保活、零遥测、不触发未授权 GCP 计费。
- **原生主题与中英双语**：严格使用 DSH `--dsw-*` 设计令牌，自适应深色/浅色主题与窄面板，内置 `zh-CN` / `en-US` 一键切换，无 Emoji 图标。

---

## 5 分钟快速上手

### 第一步：安装并登录 `google-colab-cli`

实时额度查询与 GPU 申请依赖 Google 官方命令行工具 `google-colab-cli`：

```bash
uv tool install google-colab-cli
# 或者：pip install google-colab-cli

# 在浏览器中完成一次官方 Google OAuth2 授权
colab sessions
```

> 暂未安装 `google-colab-cli`？插件依然可正常打开，提供首次使用引导、官方 Colab 网页快捷入口与「离线手动估算模式」。

### 第二步：安装插件到 DeepSeek Harness

**方式 A — 从 GitHub Release 安装（推荐）**

前往 [Releases 页面](https://github.com/realLoganLuo/dsh-colab-manager/releases/latest) 下载 `dsh-colab-manager-0.1.0.tgz`，然后执行：

- **macOS：**
  ```bash
  "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
    plugin --profile desktop add ~/Downloads/dsh-colab-manager-0.1.0.tgz
  ```
- **Linux / Windows：** 使用对应平台的 `dsh` CLI 执行 `plugin --profile desktop add <tgz路径>`。

**方式 B — 从源码构建安装**

```bash
git clone https://github.com/realLoganLuo/dsh-colab-manager.git
cd dsh-colab-manager
npm run pack:release
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
  plugin --profile desktop add ./dist/dsh-colab-manager-0.1.0.tgz
```

### 第三步：重启 DeepSeek Harness 并开始使用

1. **彻底退出并重启** DeepSeek Harness。
2. 打开任意对话会话。
3. 在右侧边栏「开始」视图中点击 **Colab 资源管理**（位于「浏览器」下方、「更多工具」上方）。
4. 点击「**检测可用性**」（或单卡的「**测库存**」），看到绿色「**有资源**」后直接点击「**申请并连接**」→「**确认申请并连接**」即可。

> [!TIP]
> 升级本地同名 `.tgz` 包时，建议先执行 `dsh plugin --profile desktop remove dsh-colab-manager` 再 `add`，避免 pnpm 复用旧包缓存。完整步骤见 [docs/INSTALLATION.zh-CN.md](docs/INSTALLATION.zh-CN.md)。

---

## 简单图文使用教程（4 步上手）

### 第 1 步 · 看清额度与哪张卡真的有货

在任意会话的右侧边栏（**开始**视图 → **浏览器**下方）打开 **Colab 资源管理**，或直接点击对话输入框上方的底部状态胶囊。打开即可看到实时 **Compute Units** 余额、消耗速率与每张卡的实测库存状态（见上方总览截图）：

- **绿色「有资源」**：刚刚实测有库存，可直接申请（探测成功后已自动释放测试实例）。
- **黄色「暂无资源」**：Google Colab 返回 `HTTP 503` / `412`，可稍后再试或改选其他卡。
- **双规格卡（`A100`）**：卡片内同时显示 **标准版（40GB）** 与 **高内存（80GB）** 各自的实测状态标签。

### 第 2 步 · 一键申请并连接（免填会话名）

在显示「**有资源**」的显卡卡片上点击「**申请并连接**」。确认弹窗只展示 GPU、显存、高内存规格与扣费提示，会话名（`dsh-cm-<gpu>-xxxx`）自动生成。遇到无容量时已关闭 CLI 隐式重试，约 30–40 秒直接返回「暂无资源」，不再长时间卡顿。

<p align="center">
  <img src="docs/images/create-modal-zh.png" alt="确认创建新 Colab Runtime 弹窗（无需手填会话名）" width="440" />
</p>

### 第 3 步 · 看监控、安全释放与分层排障

连接成功后，在「**概览与 GPU**」可查看只读监控（显存、GPU 利用率、温度/功耗、CPU/内存/磁盘、运行时长）；切换到「**会话与诊断**」可查看 **8 层健康状态矩阵** 与脱敏后的 `HTTP 503` / `502` 诊断卡片：

> [!IMPORTANT]
> **断开连接**仅断开本插件客户端，云端 VM **仍在继续计费**；停止使用请务必点击「**终止并释放**」（会弹出二次危险确认框）立即停止计费。

<p align="center">
  <img src="docs/images/diagnostics-zh.png" alt="云端活跃会话、8 层健康诊断与 HTTP 503 脱敏诊断卡片" width="460" />
</p>

### 第 4 步 · 开启后台定时测库存（推荐）

切换到「**设置 → GPU 可用性定时检测**」，勾选启用、选择间隔（**`10 / 15 / 30 / 60 分钟`**），勾上你常用的卡（例如 `G4`、`A100 高内存`、`A100 标准版`）并点击「**保存设置**」。未登录、已有运行中实例或有并发操作时会自动跳过，探测成功后也会立即释放测试 VM，不保留计费实例。

<p align="center">
  <img src="docs/images/settings-probe-zh.png" alt="GPU 可用性定时检测设置页" width="460" />
</p>

更多进阶用法（离线手动估算模式、连接外部会话、切换 GPU）请查看 [docs/USER_GUIDE.zh-CN.md](docs/USER_GUIDE.zh-CN.md)。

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
| 安装、升级、卸载与回滚 | [INSTALLATION.zh-CN.md](docs/INSTALLATION.zh-CN.md) | [INSTALLATION.md](docs/INSTALLATION.md) |
| 完整使用教程（含定时测库存） | [USER_GUIDE.zh-CN.md](docs/USER_GUIDE.zh-CN.md) | [USER_GUIDE.md](docs/USER_GUIDE.md) |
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
