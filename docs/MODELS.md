# Safe Uncensored / Abliterated Open-Weight Models & Hardware Guide

**English** | [简体中文](MODELS.zh-CN.md)

Picking the right open-weight model comes down to two things: **safety of the file format** and **matching model size to your GPU memory (VRAM) or Mac unified memory**.

All Hugging Face links below were **verified live** (`HTTP 200`, non-gated, weights-only `.gguf` / `.safetensors` files — **zero `.pkl`, `.pickle`, `.pt`, `.pth`, `.bin`, or `.ckpt` files**) on **2026-12-31**.

---

## 1. Why `.gguf` and `.safetensors` Are Safe (And What to Avoid)

When downloading open-weight models from Hugging Face, the file format matters as much as the publisher:

| Format | Safety | Why |
|---|---|---|
| **`.gguf`** | Safe (weights + metadata) | Pure numeric tensors + structured key/value header used by `llama.cpp`, Ollama, and LM Studio. **Cannot execute arbitrary Python code** when loaded. |
| **`.safetensors`** | Safe (weights + JSON header) | Designed by Hugging Face specifically to prevent code execution attacks. Contains only raw tensors and a plain JSON metadata header. |
| **`.bin` / `.pkl` / `.pickle` / `.pt` / `.pth` / `.ckpt`** | Risky if from unknown sources | Legacy PyTorch **pickle** formats can execute **arbitrary Python code** the instant you load them. Avoid untrusted repos that ship only `.pkl`/`.bin` files. |

### 3 Quick Safety Checks Before Downloading Any Model
1. **Check the Files tab on Hugging Face**: Look for `.gguf` or `.safetensors` only. Skip repos with unexpected `.py`, `.pkl`, `.bin`, or `.sh` scripts.
2. **Verify the publisher & downloads**: Stick to established, community-vetted quantizers/authors such as `AtomicChat`, `bartowski`, `mradermacher`, `huihui-ai`, and `mlabonne`.
3. **Never pass `--trust-remote-code` blindly**: Only enable it if you have inspected the repository's Python source yourself. Running `.gguf` models in `llama.cpp` never needs remote code execution.

---

## 2. Colab GPU ↔ Recommended Model Table

Use this table inside **DSH Colab Manager** to match the GPU you allocate (or waitlist) with the best open-weight model that fits comfortably:

| Colab GPU | VRAM | Best Recommended Model (Verified Live) | Suggested Quant & File Size | Context & Notes |
|---|---|---|---|---|
| **T4** | 16 GB GDDR6 | [Huihui Qwen3.5 9B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3.5-9B-abliterated-GGUF) | `Q4_K_M` (5.24 GiB) or `Q8_0` (8.87 GiB) | Very popular (`899.7K` downloads); `mmproj-Q8_0` (0.58 GiB) available for vision. |
| **T4** | 16 GB GDDR6 | [Huihui Gemma 4 12B IT Abliterated](https://huggingface.co/huihui-ai/Huihui-gemma-4-12B-it-qat-q4_0-unquantized-abliterated-GGUF) | `Q4_K` (6.87 GiB) | Strong general writing & chat (`mmproj-bf16` 0.16 GiB). |
| **T4** | 16 GB GDDR6 | [Qwen2.5 Coder 7B Instruct Abliterated](https://huggingface.co/bartowski/Qwen2.5-Coder-7B-Instruct-abliterated-GGUF) | `Q4_K_M` (4.36 GiB) or `Q8_0` (7.54 GiB) | Lightweight coding assistant. |
| **T4** | 16 GB GDDR6 | [Meta Llama 3.1 8B Instruct Abliterated](https://huggingface.co/mlabonne/Meta-Llama-3.1-8B-Instruct-abliterated-GGUF) | `Q4_K_M` (4.58 GiB) or `Q8_0` (7.95 GiB) | Classic general-purpose 8B baseline. |
| **L4** | 24 GB GDDR6 | [Huihui Qwen3 14B Abliterated](https://huggingface.co/bartowski/huihui-ai_Qwen3-14B-abliterated-GGUF) | `Q4_K_M` (8.38 GiB) or `Q8_0` (14.62 GiB) | Best speed + long-context comfort on 24 GB. |
| **L4** | 24 GB GDDR6 | [Huihui Qwen3.5 27B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3.5-27B-abliterated-GGUF) | `Q4_K_M` (15.40 GiB) | Strong quality on 24 GB (`mmproj-Q8_0` 0.59 GiB). |
| **L4** | 24 GB GDDR6 | [Qwen3 32B Abliterated](https://huggingface.co/mradermacher/Qwen3-32B-abliterated-GGUF) | `IQ4_XS` (16.63 GiB) or `Q4_K_M` (18.40 GiB) | Tight context window at `Q4_K_M`; great reasoning quality. |
| **A100 Standard** | 40 GB HBM2e | [AtomicChat Qwen4 35B-A3B Uncensored (MoE)](https://huggingface.co/AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF) | `AD-IQ4_XS` (33.00 GiB split) | Top pick on 40 GB (`21.6M` downloads, includes built-in n-gram/PLE table). Also see `AD-IQ3_S` (28.95 GiB) for extra context headroom. |
| **A100 Standard** | 40 GB HBM2e | [Huihui Qwen3-Coder 30B-A3B Instruct Abliterated (MoE)](https://huggingface.co/mradermacher/Huihui-Qwen3-Coder-30B-A3B-Instruct-abliterated-i1-GGUF) | `i1-Q4_K_M` (17.28 GiB) or `i1-Q6_K` (23.37 GiB) | Fast MoE coding model with generous context room. |
| **A100 Standard** | 40 GB HBM2e | [Qwen3.5 35B-A3B Abliterated (MoE)](https://huggingface.co/mradermacher/Qwen3.5-35B-A3B-abliterated-GGUF) | `Q4_K_M` (19.71 GiB) or `Q6_K` (26.56 GiB) | Balanced MoE option with fast token generation. |
| **A100 High-RAM / H100** | 80 GB HBM2e / HBM3 | [AtomicChat Qwen4 35B-A3B Uncensored (Long Context)](https://huggingface.co/AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF) | `AD-Q6_K` (50.43 GiB) or `Q8_0` (55.88 GiB) | Enables **128K–192K context** comfortably with quantized KV cache (`q4_0`). |
| **A100 High-RAM / H100** | 80 GB HBM2e / HBM3 | [Llama 3.3 70B Instruct Abliterated](https://huggingface.co/bartowski/Llama-3.3-70B-Instruct-abliterated-GGUF) | `Q4_K_M` (39.60 GiB) or `Q6_K` (53.91 GiB) | Flagship dense 70B quality (`192.4K` downloads). |
| **A100 High-RAM / H100** | 80 GB HBM2e / HBM3 | [DeepSeek R1 Distill Llama 70B Abliterated](https://huggingface.co/bartowski/huihui-ai_DeepSeek-R1-Distill-Llama-70B-abliterated-GGUF) | `Q4_K_M` (39.60 GiB) or `Q5_K_M` (46.52 GiB) | Reasoning-focused 70B option. |
| **G4 (RTX PRO 6000)** | 96 GB GDDR7 | [AtomicChat Qwen4 35B-A3B Uncensored (Long Context)](https://huggingface.co/AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF) | `Q8_0` (55.88 GiB split) + `mmproj-BF16` (0.84 GiB) | Maximum precision + huge context headroom (128K–192K+) with vision support. |
| **G4 (RTX PRO 6000)** | 96 GB GDDR7 | [Llama 3.3 70B Instruct Abliterated](https://huggingface.co/bartowski/Llama-3.3-70B-Instruct-abliterated-GGUF) / [Qwen2.5 72B Instruct Abliterated](https://huggingface.co/mradermacher/Qwen2.5-72B-Instruct-abliterated-GGUF) | `Q6_K` (53.91 GiB) / `Q8_0` (69.82 GiB) for 70B; `Q4_K_M` (44.16 GiB) for 72B | Full flagship dense 70B–72B with plenty of KV-cache headroom. |

> **Note on `AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF`:** The split GGUF files include the model's built-in n-gram/PLE table (for example, `AD-IQ4_XS` = `21.08 + 11.92 GiB = 33.00 GiB`, `AD-Q4_K_M` = `22.81 + 13.11 GiB = 35.92 GiB`, `Q8_0` = `35.61 + 20.27 GiB = 55.88 GiB`). Make sure you download **both split parts** when using split GGUFs.

---

## 3. Local Hardware ↔ Recommended Model Table

Running privately on your own computer instead of Colab? Use this quick matching chart (always leave ~20–25% memory headroom for the OS and context cache):

### Apple Silicon (Mac M1 / M2 / M3 / M4 Unified Memory)

| Mac Unified Memory | Recommended Tier & Models | Suggested Quant |
|---|---|---|
| **16 GB Mac** | [Qwen3.5 9B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3.5-9B-abliterated-GGUF) or [Qwen3 8B Abliterated](https://huggingface.co/mradermacher/Qwen3-8B-abliterated-GGUF) or [Llama 3.1 8B Abliterated](https://huggingface.co/mlabonne/Meta-Llama-3.1-8B-Instruct-abliterated-GGUF) | `Q4_K_M` (~4.6–5.2 GiB) or `Q6_K` (~6.1–6.9 GiB) |
| **24 GB Mac** | [Qwen3 14B Abliterated](https://huggingface.co/bartowski/huihui-ai_Qwen3-14B-abliterated-GGUF) or [Gemma 4 12B Abliterated](https://huggingface.co/huihui-ai/Huihui-gemma-4-12B-it-qat-q4_0-unquantized-abliterated-GGUF) | `Q4_K_M` / `Q6_K` (14B) or `Q4_K` (12B) |
| **36 GB Mac** | [Qwen3.5 27B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3.5-27B-abliterated-GGUF) or [Qwen3-Coder 30B-A3B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3-Coder-30B-A3B-Instruct-abliterated-i1-GGUF) or [Qwen3.5 35B-A3B Abliterated](https://huggingface.co/mradermacher/Qwen3.5-35B-A3B-abliterated-GGUF) | `Q4_K_M` / `i1-Q4_K_M` (~15.4–19.7 GiB) |
| **64 GB+ Mac Studio / Max** | [AtomicChat Qwen4 35B-A3B Uncensored](https://huggingface.co/AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF) (`AD-Q4_K_M` 35.92 GiB / `AD-Q6_K` 50.43 GiB on 64–96 GB) or [Llama 3.3 70B Abliterated](https://huggingface.co/bartowski/Llama-3.3-70B-Instruct-abliterated-GGUF) (`Q4_K_M` 39.60 GiB) or [Qwen2.5 72B Abliterated](https://huggingface.co/mradermacher/Qwen2.5-72B-Instruct-abliterated-GGUF) (`IQ4_XS` 37.40 GiB / `Q4_K_M` 44.16 GiB) | `Q4_K_M` – `AD-Q6_K` (up to `Q8_0` on 96–128 GB+) |

### NVIDIA Desktop / Workstation GPU (VRAM)

| NVIDIA VRAM | Recommended Models | Suggested Quant |
|---|---|---|
| **8 GB VRAM** (e.g., RTX 4060) | [Qwen2.5 Coder 7B Abliterated](https://huggingface.co/bartowski/Qwen2.5-Coder-7B-Instruct-abliterated-GGUF), [Llama 3.1 8B Abliterated](https://huggingface.co/mlabonne/Meta-Llama-3.1-8B-Instruct-abliterated-GGUF), or [Qwen3 8B Abliterated](https://huggingface.co/mradermacher/Qwen3-8B-abliterated-GGUF) | `Q4_K_M` (~4.4–4.7 GiB) |
| **12 GB VRAM** (e.g., RTX 3060 / 4070) | [Qwen3.5 9B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3.5-9B-abliterated-GGUF) or [Gemma 4 12B Abliterated](https://huggingface.co/huihui-ai/Huihui-gemma-4-12B-it-qat-q4_0-unquantized-abliterated-GGUF) | `Q6_K` (9B, 6.85 GiB) or `Q4_K` (12B, 6.87 GiB) |
| **16 GB VRAM** (e.g., RTX 4060 Ti 16G / 4080) | [Qwen3 14B Abliterated](https://huggingface.co/bartowski/huihui-ai_Qwen3-14B-abliterated-GGUF) or [Qwen3.5 9B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3.5-9B-abliterated-GGUF) | `Q4_K_M` (14B, 8.38 GiB) or `Q8_0` (9B, 8.87 GiB) |
| **24 GB VRAM** (e.g., RTX 3090 / 4090) | [Qwen3 14B Abliterated](https://huggingface.co/bartowski/huihui-ai_Qwen3-14B-abliterated-GGUF) (`Q8_0` 14.62 GiB), [Qwen3.5 27B Abliterated](https://huggingface.co/mradermacher/Huihui-Qwen3.5-27B-abliterated-GGUF) (`Q4_K_M` 15.40 GiB), or [Qwen3 32B Abliterated](https://huggingface.co/mradermacher/Qwen3-32B-abliterated-GGUF) (`IQ4_XS` 16.63 GiB / `Q4_K_M` 18.40 GiB) | `Q4_K_M` / `Q8_0` |

> Tip: If your system has **lots of CPU RAM** (e.g., 64 GB+) and a smaller GPU, `llama.cpp` can offload MoE expert layers to RAM (`-ot` / partial `-ngl`) — for example, running `AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF` `AD-IQ2_XXS` (21.55 GiB) or `AD-IQ2_XS` (22.57 GiB) at smaller footprints.

---

## 4. Runtime Tips (`llama.cpp`)

- **Use an up-to-date `llama.cpp`**: Qwen3 / Qwen3.5 / Qwen4 architectures require modern `llama.cpp` builds (**Qwen4** specifically requires Gated DeltaNet / MoE / PLE support).
- **Pass `--jinja`** when starting `llama-server` so tool-calling and modern chat templates render properly.
- **Long context (`128K–192K`)**: Add quantized KV cache flags to dramatically reduce VRAM usage:
  ```bash
  llama-server -m model.gguf --jinja --cache-type-k q4_0 --cache-type-v q4_0 -c 131072
  ```

---

## 5. Additional Verified Alternatives

All verified live (`HTTP 200`, non-gated, `.gguf` only) on 2026-12-31:

- [mradermacher/Huihui-Qwen3.5-9B-abliterated-i1-GGUF](https://huggingface.co/mradermacher/Huihui-Qwen3.5-9B-abliterated-i1-GGUF) (`i1-Q4_K_M` 5.24 GiB, imatrix quant)
- [mradermacher/Huihui-Qwen3.5-27B-abliterated-i1-GGUF](https://huggingface.co/mradermacher/Huihui-Qwen3.5-27B-abliterated-i1-GGUF) (`i1-Q4_K_M` 15.40 GiB, imatrix quant)
- [mradermacher/Qwen3-30B-A3B-abliterated-GGUF](https://huggingface.co/mradermacher/Qwen3-30B-A3B-abliterated-GGUF) (`Q4_K_M` 17.28 GiB / `Q8_0` 30.25 GiB)
- [mradermacher/Llama-3.3-70B-Instruct-abliterated-i1-GGUF](https://huggingface.co/mradermacher/Llama-3.3-70B-Instruct-abliterated-i1-GGUF) (imatrix 70B)
- [mradermacher/Qwen2.5-72B-Instruct-abliterated-i1-GGUF](https://huggingface.co/mradermacher/Qwen2.5-72B-Instruct-abliterated-i1-GGUF) (imatrix 72B)
- [mradermacher/EVA-abliterated-TIES-Qwen2.5-72B-i1-GGUF](https://huggingface.co/mradermacher/EVA-abliterated-TIES-Qwen2.5-72B-i1-GGUF) (creative-writing merge, 72B)

---

## 6. Responsible Use & Legal Disclaimer

Abliterated / uncensored open-weight models have had their built-in refusal guardrails removed or reduced. They are listed here strictly for **lawful research, creative writing, defensive red-teaming, robustness evaluation, and private local inference**.

- You are solely responsible for everything you generate and for complying with all applicable local laws and regulations.
- When running models on **Google Colab**, you must still comply with **Google Colab's Terms of Service and Acceptable Use Policy**.
- DSH Colab Manager does **not** host, distribute, or endorse any model outputs; it only manages your official Google Colab compute quota and GPU runtimes.
