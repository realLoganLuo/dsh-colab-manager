# 安全开源无审查 / 去拒绝（Abliterated）模型与硬件搭配指南

[English](MODELS.md) | **简体中文**

选开源大模型，新手只需要看清两件事：**文件格式是否安全**，以及 **模型体积能不能放进你的显存（VRAM）或 Mac 统一内存**。

下方所有 Hugging Face 链接均已于 **2026-12-31** 实时核验（全部 **HTTP 200 可访问**、非受限 `gated=False`、仅含纯权重 **`.gguf` / `.safetensors`** 文件，**零 `.pkl` / `.pickle` / `.pt` / `.pth` / `.bin` / `.ckpt` 文件**）。

---

## 1. 为什么 `.gguf` 和 `.safetensors` 安全？（以及要避开什么）

从 Hugging Face 下载开源模型时，**文件格式**和作者同样重要：

| 格式 | 安全性 | 原因说明 |
|---|---|---|
| **`.gguf`** | 安全（纯权重 + 元数据） | `llama.cpp`、Ollama、LM Studio 通用格式，仅包含数值张量与结构化头部信息，**加载时不会执行任意 Python 代码**。 |
| **`.safetensors`** | 安全（纯权重 + JSON 头） | Hugging Face 专门为防代码执行攻击设计的安全张量格式，不含可执行逻辑。 |
| **`.bin` / `.pkl` / `.pickle` / `.pt` / `.pth` / `.ckpt`** | 未知来源有风险 | 老式 PyTorch **pickle** 序列化格式可以在加载瞬间**执行任意代码**，请避开来源不明、只有 `.pkl`/`.bin` 的仓库。 |

### 下载前 3 步安全自查
1. **看 Files 标签页**：确认只有 `.gguf` 或 `.safetensors`，警惕夹带可疑 `.py`、`.pkl`、`.bin`、`.sh` 文件的仓库。
2. **认准主流发布者与下载量**：优先选社区长期验证过的量化作者/团队，如 `AtomicChat`、`bartowski`、`mradermacher`、`huihui-ai`、`mlabonne`。
3. **不要盲目开启 `--trust-remote-code`**：运行 `.gguf` 模型永远不需要远程执行仓库里的 Python 代码。

---

## 2. Google Colab 显卡 ↔ 推荐模型对照表

搭配 **DSH Colab Manager** 的预约候补与申请功能，按你拿到的显卡直接选模型：

| Colab 显卡 | 显存 | 推荐模型（已实时验证） | 推荐量化与文件大小 | 上下文与说明 |
|---|---|---|---|---|
| **T4** | 16 GB GDDR6 | [Huihui Qwen3.5 9B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3.5-9B-abliterated-GGUF) | `Q4_K_M`（5.24 GiB）或 `Q8_0`（8.87 GiB） | 高人气（`899.7K` 下载），另附 `mmproj-Q8_0`（0.58 GiB）支持多模态识图。 |
| **T4** | 16 GB GDDR6 | [Huihui Gemma 4 12B IT Abliterated](https://huggingface.co/huihui-ai/Huihui-gemma-4-12B-it-qat-q4_0-unquantized-abliterated-GGUF) | `Q4_K`（6.87 GiB） | 综合写作与对话表现不错（含 `mmproj-bf16` 0.16 GiB）。 |
| **T4** | 16 GB GDDR6 | [Qwen2.5 Coder 7B Instruct Abliterated](https://huggingface.co/bartowski/Qwen2.5-Coder-7B-Instruct-abliterated-GGUF) | `Q4_K_M`（4.36 GiB）或 `Q8_0`（7.54 GiB） | 轻量代码助手。 |
| **T4** | 16 GB GDDR6 | [Meta Llama 3.1 8B Instruct Abliterated](https://huggingface.co/mlabonne/Meta-Llama-3.1-8B-Instruct-abliterated-GGUF) | `Q4_K_M`（4.58 GiB）或 `Q8_0`（7.95 GiB） | 经典通用 8B 基准。 |
| **L4** | 24 GB GDDR6 | [Huihui Qwen3 14B Abliterated](https://huggingface.co/bartowski/huihui-ai_Qwen3-14B-abliterated-GGUF) | `Q4_K_M`（8.38 GiB）或 `Q8_0`（14.62 GiB） | 24 GB 上速度与长上下文最均衡。 |
| **L4** | 24 GB GDDR6 | [Huihui Qwen3.5 27B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3.5-27B-abliterated-GGUF) | `Q4_K_M`（15.40 GiB） | 24 GB 显存高画质之选（附 `mmproj-Q8_0` 0.59 GiB）。 |
| **L4** | 24 GB GDDR6 | [Qwen3 32B Abliterated](https://huggingface.co/mradermacher/Qwen3-32B-abliterated-GGUF) | `IQ4_XS`（16.63 GiB）或 `Q4_K_M`（18.40 GiB） | `Q4_K_M` 下上下文偏紧，但推理质量出色。 |
| **A100 标准版** | 40 GB HBM2e | [AtomicChat Qwen4 35B-A3B Uncensored（MoE）](https://huggingface.co/AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF) | `AD-IQ4_XS`（33.00 GiB 分卷） | 40 GB 首选（`2,160 万`下载，内置 n-gram/PLE 表）。需要更长上下文可选 `AD-IQ3_S`（28.95 GiB）。 |
| **A100 标准版** | 40 GB HBM2e | [Huihui Qwen3-Coder 30B-A3B Instruct Abliterated（MoE）](https://huggingface.co/mradermacher/Huihui-Qwen3-Coder-30B-A3B-Instruct-abliterated-i1-GGUF) | `i1-Q4_K_M`（17.28 GiB）或 `i1-Q6_K`（23.37 GiB） | 高速 MoE 编程模型，上下文余量充足。 |
| **A100 标准版** | 40 GB HBM2e | [Qwen3.5 35B-A3B Abliterated（MoE）](https://huggingface.co/mradermacher/Qwen3.5-35B-A3B-abliterated-GGUF) | `Q4_K_M`（19.71 GiB）或 `Q6_K`（26.56 GiB） | 速度与能力兼顾的 MoE 方案。 |
| **A100 高内存 / H100** | 80 GB HBM2e / HBM3 | [AtomicChat Qwen4 35B-A3B Uncensored（长上下文）](https://huggingface.co/AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF) | `AD-Q6_K`（50.43 GiB）或 `Q8_0`（55.88 GiB） | 配合 KV Cache 量化（`q4_0`）轻松跑 **128K–192K 超长上下文**。 |
| **A100 高内存 / H100** | 80 GB HBM2e / HBM3 | [Llama 3.3 70B Instruct Abliterated](https://huggingface.co/bartowski/Llama-3.3-70B-Instruct-abliterated-GGUF) | `Q4_K_M`（39.60 GiB）或 `Q6_K`（53.91 GiB） | 旗舰级稠密 70B（`192.4K` 下载）。 |
| **A100 高内存 / H100** | 80 GB HBM2e / HBM3 | [DeepSeek R1 Distill Llama 70B Abliterated](https://huggingface.co/bartowski/huihui-ai_DeepSeek-R1-Distill-Llama-70B-abliterated-GGUF) | `Q4_K_M`（39.60 GiB）或 `Q5_K_M`（46.52 GiB） | 偏重深度推理的 70B 模型。 |
| **G4（RTX PRO 6000）** | 96 GB GDDR7 | [AtomicChat Qwen4 35B-A3B Uncensored（长上下文）](https://huggingface.co/AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF) | `Q8_0`（55.88 GiB 分卷）+ `mmproj-BF16`（0.84 GiB） | 高精度 + 超大上下文余量（128K–192K+）并支持多模态。 |
| **G4（RTX PRO 6000）** | 96 GB GDDR7 | [Llama 3.3 70B Instruct Abliterated](https://huggingface.co/bartowski/Llama-3.3-70B-Instruct-abliterated-GGUF) / [Qwen2.5 72B Instruct Abliterated](https://huggingface.co/mradermacher/Qwen2.5-72B-Instruct-abliterated-GGUF) | 70B：`Q6_K`（53.91 GiB）/ `Q8_0`（69.82 GiB）；72B：`Q4_K_M`（44.16 GiB） | 96 GB 显存可从容运行 70B–72B 旗舰并保留充裕 KV Cache。 |

> **分卷下载提醒：** `AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF` 的 GGUF 分卷内置了 n-gram/PLE 表（如 `AD-IQ4_XS` = `21.08 + 11.92 GiB = 33.00 GiB`，`AD-Q4_K_M` = `22.81 + 13.11 GiB = 35.92 GiB`，`Q8_0` = `35.61 + 20.27 GiB = 55.88 GiB`），使用分卷量化时务必把**两个分卷都下载下来**。

---

## 3. 本地硬件 ↔ 推荐模型对照表

如果你想在自己电脑上私密运行（不消耗 Colab 额度），建议给系统与上下文预留约 20–25% 内存余量：

### Apple Silicon（Mac M1 / M2 / M3 / M4 统一内存）

| Mac 统一内存 | 推荐模型 | 建议量化 |
|---|---|---|
| **16 GB Mac** | [Qwen3.5 9B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3.5-9B-abliterated-GGUF)、[Qwen3 8B Abliterated](https://huggingface.co/mradermacher/Qwen3-8B-abliterated-GGUF) 或 [Llama 3.1 8B Abliterated](https://huggingface.co/mlabonne/Meta-Llama-3.1-8B-Instruct-abliterated-GGUF) | `Q4_K_M`（约 4.6–5.2 GiB）或 `Q6_K`（约 6.1–6.9 GiB） |
| **24 GB Mac** | [Qwen3 14B Abliterated](https://huggingface.co/bartowski/huihui-ai_Qwen3-14B-abliterated-GGUF) 或 [Gemma 4 12B Abliterated](https://huggingface.co/huihui-ai/Huihui-gemma-4-12B-it-qat-q4_0-unquantized-abliterated-GGUF) | 14B：`Q4_K_M` / `Q6_K`；12B：`Q4_K` |
| **36 GB Mac** | [Qwen3.5 27B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3.5-27B-abliterated-GGUF)、[Qwen3-Coder 30B-A3B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3-Coder-30B-A3B-Instruct-abliterated-i1-GGUF) 或 [Qwen3.5 35B-A3B Abliterated](https://huggingface.co/mradermacher/Qwen3.5-35B-A3B-abliterated-GGUF) | `Q4_K_M` / `i1-Q4_K_M`（约 15.4–19.7 GiB） |
| **64 GB+ Mac Studio / Max** | [AtomicChat Qwen4 35B-A3B Uncensored](https://huggingface.co/AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF)（`AD-Q4_K_M` 35.92 GiB / `AD-Q6_K` 50.43 GiB）、[Llama 3.3 70B Abliterated](https://huggingface.co/bartowski/Llama-3.3-70B-Instruct-abliterated-GGUF)（`Q4_K_M` 39.60 GiB）或 [Qwen2.5 72B Abliterated](https://huggingface.co/mradermacher/Qwen2.5-72B-Instruct-abliterated-GGUF)（`IQ4_XS` 37.40 GiB / `Q4_K_M` 44.16 GiB） | `Q4_K_M` – `AD-Q6_K`（96–128 GB+ 可上 `Q8_0`） |

### NVIDIA 台式机 / 工作站显卡（显存）

| NVIDIA 显存 | 推荐模型 | 建议量化 |
|---|---|---|
| **8 GB 显存**（如 RTX 4060） | [Qwen2.5 Coder 7B Abliterated](https://huggingface.co/bartowski/Qwen2.5-Coder-7B-Instruct-abliterated-GGUF)、[Llama 3.1 8B Abliterated](https://huggingface.co/mlabonne/Meta-Llama-3.1-8B-Instruct-abliterated-GGUF) 或 [Qwen3 8B Abliterated](https://huggingface.co/mradermacher/Qwen3-8B-abliterated-GGUF) | `Q4_K_M`（约 4.4–4.7 GiB） |
| **12 GB 显存**（如 RTX 3060 / 4070） | [Qwen3.5 9B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3.5-9B-abliterated-GGUF) 或 [Gemma 4 12B Abliterated](https://huggingface.co/huihui-ai/Huihui-gemma-4-12B-it-qat-q4_0-unquantized-abliterated-GGUF) | 9B：`Q6_K`（6.85 GiB）；12B：`Q4_K`（6.87 GiB） |
| **16 GB 显存**（如 RTX 4060 Ti 16G / 4080） | [Qwen3 14B Abliterated](https://huggingface.co/bartowski/huihui-ai_Qwen3-14B-abliterated-GGUF) 或 [Qwen3.5 9B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3.5-9B-abliterated-GGUF) | 14B：`Q4_K_M`（8.38 GiB）；9B：`Q8_0`（8.87 GiB） |
| **24 GB 显存**（如 RTX 3090 / 4090） | [Qwen3 14B Abliterated](https://huggingface.co/bartowski/huihui-ai_Qwen3-14B-abliterated-GGUF)（`Q8_0` 14.62 GiB）、[Qwen3.5 27B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3.5-27B-abliterated-GGUF)（`Q4_K_M` 15.40 GiB）或 [Qwen3 32B Abliterated](https://huggingface.co/mradermacher/Qwen3-32B-abliterated-GGUF)（`IQ4_XS` 16.63 GiB / `Q4_K_M` 18.40 GiB） | `Q4_K_M` / `Q8_0` |

> 小贴士：如果本机 **CPU 内存很大**（例如 64 GB+）但显卡显存不大，`llama.cpp` 可以把部分 MoE 专家层卸载到内存运行；`AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF` 也提供更小的 `AD-IQ2_XXS`（21.55 GiB）与 `AD-IQ2_XS`（22.57 GiB）分卷。

---

## 4. 运行参数建议（`llama.cpp`）

- **升级到新版 `llama.cpp`**：Qwen3 / Qwen3.5 / Qwen4 架构需要较新的 `llama.cpp`（**Qwen4** 需支持 Gated DeltaNet / MoE / PLE）。
- **加上 `--jinja`**：确保新版对话模板与工具调用正常解析。
- **超长上下文（`128K–192K`）**：开启 KV Cache 量化以大幅节省显存：
  ```bash
  llama-server -m model.gguf --jinja --cache-type-k q4_0 --cache-type-v q4_0 -c 131072
  ```

---

## 5. 更多已验证的备选仓库

以下仓库同样于 2026-12-31 核验为 `HTTP 200`、非受限、纯 `.gguf` 文件：

- [mradermacher/Huihui-Qwen3.5-9B-abliterated-i1-GGUF](https://huggingface.co/mradermacher/Huihui-Qwen3.5-9B-abliterated-i1-GGUF)（`i1-Q4_K_M` 5.24 GiB，imatrix 量化）
- [mradermacher/Huihui-Qwen3.5-27B-abliterated-i1-GGUF](https://huggingface.co/mradermacher/Huihui-Qwen3.5-27B-abliterated-i1-GGUF)（`i1-Q4_K_M` 15.40 GiB，imatrix 量化）
- [mradermacher/Qwen3-30B-A3B-abliterated-GGUF](https://huggingface.co/mradermacher/Qwen3-30B-A3B-abliterated-GGUF)（`Q4_K_M` 17.28 GiB / `Q8_0` 30.25 GiB）
- [mradermacher/Llama-3.3-70B-Instruct-abliterated-i1-GGUF](https://huggingface.co/mradermacher/Llama-3.3-70B-Instruct-abliterated-i1-GGUF)（70B imatrix 量化）
- [mradermacher/Qwen2.5-72B-Instruct-abliterated-i1-GGUF](https://huggingface.co/mradermacher/Qwen2.5-72B-Instruct-abliterated-i1-GGUF)（72B imatrix 量化）
- [mradermacher/EVA-abliterated-TIES-Qwen2.5-72B-i1-GGUF](https://huggingface.co/mradermacher/EVA-abliterated-TIES-Qwen2.5-72B-i1-GGUF)（创意写作合并模型，72B）

---

## 6. 合规使用与免责声明

无审查 / 去拒绝（Abliterated）开源模型移除了内置的拒答护栏。本文仅面向**合法合规的技术研究、创意写作、安全红队测试（Red-Teaming）、鲁棒性评测及私密本地推理**场景整理信息。

- 使用者需自行确保所有输入、输出与用途符合所在地法律法规。
- 若在 **Google Colab** 上运行模型，仍须严格遵守 **Google Colab 服务条款（ToS）与可接受使用政策（AUP）**。
- DSH Colab Manager 插件本身**不托管、不分发**任何模型文件或生成内容，仅用于管理你自己的 Google Colab 算力额度与 GPU 运行时。
