<div align="center">

<img src="icon.svg" alt="DSH Colab Manager" width="68" height="68" />

# DSH Colab Manager

**专为 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 打造的原生 Google Colab GPU 资源管理插件。**

实时 Compute Units · 诚实 GPU 库存探测 · 5 分钟预约候补 + 20 分钟自动归还 · 8 层故障诊断

[![CI](https://github.com/realLoganLuo/dsh-colab-manager/actions/workflows/ci.yml/badge.svg)](https://github.com/realLoganLuo/dsh-colab-manager/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/realLoganLuo/dsh-colab-manager?color=4d6bfe)](https://github.com/realLoganLuo/dsh-colab-manager/releases/latest)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)
[![DSH](https://img.shields.io/badge/DeepSeek%20Harness-%3E%3D%200.2.2--rc.1-1f232b)](https://github.com/deepseek-ai/deepseek-harness)

[English](README.md) · **简体中文** · [快速上手](#快速上手) · [使用教程](docs/USER_GUIDE.zh-CN.md) · [推荐模型](docs/MODELS.zh-CN.md) · [架构设计](docs/ARCHITECTURE.md)

</div>

<p align="center">
  <img src="docs/images/hero-overview-zh.png" alt="DSH Colab Manager 概览、双规格 GPU 实测徽章、实时监控、侧边栏入口与底部状态胶囊" width="100%" />
</p>
<p align="center"><sub>真实插件界面截图，脱敏演示数据渲染（<code>v0.2.0</code>）。</sub></p>

---

## 为什么做这个插件？

| 常见痛点 | 本插件的解法 |
|---|---|
| `colab new` 遇到 `HTTP 503` 死等 3 分钟以上 | 禁用 CLI 隐式退避重试，约 **30–40 秒直报「暂无资源」** 及状态码 |
| `G4` / `A100` / `H100` 经常没货，全靠人肉猛刷 | **预约候补**每 **5 分钟**自动轮询，抢到立刻弹出全局右上角倒计时提醒 |
| 抢到显卡忘了关，白白烧光 Compute Units | **20 分钟未确认自动终止并归还 GPU**；手动释放强二次确认防误操作 |
| 分不清 `A100` 40GB / 80GB 库存，界面乱填假 `0` | 双规格独立实测徽章 + 严格来源标注（**官方实时 / 本地估算 / 暂不可获取**） |
| 连不上不知道是认证、额度、Colab 还是代理挂了 | **8 层健康矩阵**逐层定位 Auth、额度、分配、运行时、客户端与推理代理（`502`） |

---

## GPU 预约候补 —— 不用盯着等货，也不怕忘了关机

勾选目标显卡（`G4`、`A100 高内存`、`A100 标准版`、`H100`、`L4`、`T4`）即可开启候补。插件每 **5 分钟**自动检测一次，抢到立刻连接并在**屏幕右上角弹出全局倒计时提醒**（侧边栏关着也会弹出）。点击「**立即使用（保留资源）**」取消自动归还，或随时点击「**立即归还**」；若 **20 分钟**无人确认，自动释放 VM 保护额度。

<p align="center">
  <img src="docs/images/waitlist-toast-zh.png" alt="GPU 预约候补卡片与右上角全局抢占倒计时弹窗（19:42，含立即使用与立即归还按钮）" width="100%" />
</p>

---

## 快速上手

<details>
<summary><b>零基础省事装：复制 1 句话发给任意 AI 帮你自动装</b></summary>

把下面这句话发给 **DeepSeek Harness**、**Antigravity**、**Claude Code**、**Codex**、**Cursor** 或 **ChatGPT**：

```text
请阅读 https://github.com/realLoganLuo/dsh-colab-manager/blob/main/docs/INSTALLATION.zh-CN.md ，按步骤帮我把最新版的 dsh-colab-manager 安装（或升级）到 DeepSeek Harness；我是小白，只在需要我浏览器登录 Google 或重启软件时再叫我。
```

</details>

### 3 步手动安装

前往 [Releases](https://github.com/realLoganLuo/dsh-colab-manager/releases/latest) 下载 **`dsh-colab-manager-0.2.0.tgz`**（**不要解压**），然后：

1. **安装并登录 `google-colab-cli`** *（需要 Python `>= 3.12`；macOS / Linux / WSL2）*：
   ```bash
   uv tool install google-colab-cli && colab sessions
   ```
   <sub>原生 Windows 暂不被官方 `google-colab-cli` 支持——请使用 **WSL2（Ubuntu）**，或跳过本步使用「**离线手动估算模式**」。</sub>

2. **安装到 DeepSeek Harness 桌面版：**
   - **macOS（终端 Terminal）：**
     ```bash
     "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
       plugin --profile desktop add ~/Downloads/dsh-colab-manager-0.2.0.tgz
     ```
   - **Windows（PowerShell — 务必使用 `dsh.cmd`，不要用 `DeepSeek Harness.exe`）：**
     ```powershell
     & "$env:LOCALAPPDATA\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd" `
       plugin --profile desktop add "$HOME\Downloads\dsh-colab-manager-0.2.0.tgz"
     ```
   - **Linux（Bash — AppImage 用户先在软件菜单点 *Manage dsh Command…*）：**
     ```bash
     dsh plugin --profile desktop add ~/Downloads/dsh-colab-manager-0.2.0.tgz
     ```

3. **彻底退出并重启 DeepSeek Harness**，打开任意对话，在右侧边栏「开始」视图（**浏览器**正下方）点击 **Colab 资源管理**。

> 升级时请先运行 `dsh plugin --profile desktop remove dsh-colab-manager` 再 `add`。完整跨平台教程、自动查找命令与回滚方法见 **[docs/INSTALLATION.zh-CN.md](docs/INSTALLATION.zh-CN.md)**。

---

## 界面一览

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/images/create-modal-zh.png" alt="一键申请并连接确认弹窗" width="100%" /><br/><sub><b>一键申请</b><br/>自动生成会话名，<code>HTTP 503</code> 秒级直报</sub></td>
    <td align="center" width="33%"><img src="docs/images/diagnostics-zh.png" alt="活跃会话与 8 层故障诊断" width="100%" /><br/><sub><b>8 层诊断</b><br/>拆分 Colab 与代理故障，支持一键复制脱敏日志</sub></td>
    <td align="center" width="33%"><img src="docs/images/settings-probe-zh.png" alt="GPU 可用性定时检测设置" width="100%" /><br/><sub><b>定时探测</b><br/>空闲时按 10–60 分钟后台巡检，有货自动释放测试 VM</sub></td>
  </tr>
</table>

> [!IMPORTANT]
> **断开连接**仅断开本插件客户端，云端 VM **仍在计费**；停止使用请务必点击「**终止并释放**」（强制二次确认）立即停止计费。

---

## 工作原理与安全承诺

```mermaid
flowchart LR
  UI["DSH 侧边栏与右上角弹窗"] <-->|RPC / 事件| Host["Cordis 宿主<br/>(候补 · 20 分钟自动归还)"]
  Host <-->|OAuth2 · 系统钥匙串| CLI["google-colab-cli"]
  CLI <-->|官方 API| Colab["Google Colab GPU VM"]
```

- **仅走官方认证：** 复用 `google-colab-cli` OAuth2（系统钥匙串）或 ADC，绝不读取浏览器 Cookie，前端零 Token 暴露。
- **不做保活作弊：** 只读 GPU 监控仅在用户手动触发或内核 `IDLE` 安全间隔下执行。
- **零遥测：** 本地优先存储，诊断日志自动脱敏，不触发未授权 GCP 计费。

---

## 各档位 GPU 推荐模型参考

以下仓库均已**实测可访问**（`HTTP 200`、非受限、**纯 `.gguf` / `.safetensors` 权重**，零 `.pkl`/`.bin` 文件）。完整本地 Mac/N 卡对照表、格式安全说明与 `llama.cpp` 参数详见 **[docs/MODELS.zh-CN.md](docs/MODELS.zh-CN.md)**。

| 硬件档位 | 推荐开源模型 | 建议量化 |
|---|---|---|
| **Colab T4 (16 GB)** · 16 GB Mac · 8–16 GB N 卡 | [Qwen3.5 9B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3.5-9B-abliterated-GGUF) · [Gemma 4 12B Abliterated](https://huggingface.co/huihui-ai/Huihui-gemma-4-12B-it-qat-q4_0-unquantized-abliterated-GGUF) | `Q4_K_M`（5.24 GiB）/ `Q4_K`（6.87 GiB） |
| **Colab L4 (24 GB)** · 24–32 GB Mac · RTX 3090–4090 | [Qwen3 14B Abliterated](https://huggingface.co/bartowski/huihui-ai_Qwen3-14B-abliterated-GGUF) · [Qwen3.5 27B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3.5-27B-abliterated-GGUF) | `Q8_0`（14.62 GiB）/ `Q4_K_M`（15.40 GiB） |
| **Colab A100 (40 GB)** · 36–48 GB Mac | [AtomicChat Qwen4 35B-A3B](https://huggingface.co/AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF) · [Qwen3-Coder 30B-A3B](https://huggingface.co/mradermacher/Huihui-Qwen3-Coder-30B-A3B-Instruct-abliterated-i1-GGUF) | `AD-IQ4_XS`（33.00 GiB）/ `i1-Q4_K_M`（17.28 GiB） |
| **Colab A100 80 GB · H100 · G4 96 GB** · 64 GB+ Mac | [AtomicChat Qwen4 35B-A3B](https://huggingface.co/AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF) · [Llama 3.3 70B Abliterated](https://huggingface.co/bartowski/Llama-3.3-70B-Instruct-abliterated-GGUF) | `Q8_0`（55.88 GiB，128K–192K 上下文）/ `Q4_K_M`–`Q6_K` |

<sub>以上模型仅供合法研究、创意写作、红队评测与私密本地推理，请遵守当地法律法规及 Google Colab 服务条款（ToS/AUP）。</sub>

---

## 支持的显卡参考

| 代号 | 型号 | 显存 | 高内存 | 参考速率（空闲估算） |
|---|---|---|---|---|
| `H100` | NVIDIA H100 (Hopper) | 80 GB HBM3 | 固定 | ~15–20 CU/h |
| `G4` | NVIDIA RTX PRO 6000 (Blackwell) | 96 GB GDDR7 | 固定 | ~8–10 CU/h |
| `A100` | NVIDIA A100 (Ampere) | 40 / 80 GB HBM2e | 可选 | ~5.4–8.5 CU/h |
| `L4` | NVIDIA L4 (Ada Lovelace) | 24 GB GDDR6 | 固定 | ~1.7–2.4 CU/h |
| `T4` | NVIDIA Tesla T4 (Turing) | 16 GB GDDR6 | 可选 | ~1.2–1.7 CU/h |
| `V6E1` / `V5E1` | Cloud TPU v6e-1 / v5e-1 | TPU | 固定 | 动态 |
| `CPU` | Standard CPU | 系统内存 | 可选 | ~0.07–0.24 CU/h |

<sub>速率仅在空闲（`0.00 CU/h`）时作本地参考估算，实际费率以 Google Colab 实时动态计费为准。</sub>

---

## 文档导航

| 主题 | 简体中文 | English |
|---|---|---|
| 安装、升级与卸载（macOS / Win / Linux） | [INSTALLATION.zh-CN.md](docs/INSTALLATION.zh-CN.md) | [INSTALLATION.md](docs/INSTALLATION.md) |
| 使用教程与预约候补 | [USER_GUIDE.zh-CN.md](docs/USER_GUIDE.zh-CN.md) | [USER_GUIDE.md](docs/USER_GUIDE.md) |
| 开源模型与硬件搭配指南 | [MODELS.zh-CN.md](docs/MODELS.zh-CN.md) | [MODELS.md](docs/MODELS.md) |
| 常见问题与排障（`503` / `502` / `412` / `401`） | [TROUBLESHOOTING.zh-CN.md](docs/TROUBLESHOOTING.zh-CN.md) | [TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) |
| 架构 · 可行性 · 合规 · 已知限制 · 开发 | [ARCH](docs/ARCHITECTURE.md) · [FEAS](docs/FEASIBILITY.md) · [COMP](docs/COMPLIANCE.md) · [LIMITS](docs/KNOWN_LIMITATIONS.md) · [DEV](docs/DEVELOPMENT.md) | — |

## 协议与安全

[Apache-2.0](LICENSE) · [CONTRIBUTING.md](CONTRIBUTING.md) · [PRIVACY.md](PRIVACY.md) · [SECURITY.md](SECURITY.md)
