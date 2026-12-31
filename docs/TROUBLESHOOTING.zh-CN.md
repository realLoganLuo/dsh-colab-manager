# 常见问题与排障指南

[English](TROUBLESHOOTING.md) | **简体中文**

DSH Colab Manager 将连接健康度拆分为 **8 个独立层级**，帮助你快速定位真实根因，避免盲目重启或误杀健康的 GPU 实例。

## 1. 错误速查表

| 错误 / 现象 | 层级 | 真实原因 | 推荐处理方式 |
|---|---|---|---|
| `HTTP 503 Service Unavailable`（`GPU_ALLOCATION_SERVICE_UNAVAILABLE`） | 第 3 层（`runtime_allocation`） | 目标 GPU 或高内存规格在 Google Colab 池中**当前无可用容量**（或分配后端短时过载）。 | 对于 `A100`/`T4` 可先取消勾选「高内存」试标准版；点击「**检测可用性**」查看其他有货显卡，或在「设置」开启定时探测。 |
| `HTTP 412 Allocation refused (precondition failed)` | 第 3 层（`runtime_allocation`） | 并发会话数达到上限，或目标 GPU 当前库存紧张。 | 打开「**会话与诊断**」释放闲置或孤立会话，或改选 `L4` / `T4`。 |
| `Colab bootstrap failed` + `RuntimeError: Connection was lost.` | 第 6 层（`model_loading`） | 本地模型代理（如 `colab-qwen4`）在拉取/启动模型期间 WebSocket 断开，**不代表** Google 授权失效。 | 在「会话与诊断」核查是否残留孤立会话，确认后释放再重试。 |
| `colab_proxy_error` / `HTTP 502` | 第 7 层（`model_inference`） | 本地 OpenAI 兼容模型代理返回 502（上游推理服务引导或隧道失败）。 | 勿直接判定 GPU 掉线或额度为 0；请分别核查第 4 层（GPU 运行时）与第 6/7 层（模型代理）。 |
| `Connection timeout` | 第 3 / 第 5 层 | 网络/代理抖动或 GPU 分配排队超时。 | **先点「刷新」**确认云端是否已经实际分配实例，切勿盲目重复点击创建以免重复扣费。 |
| `HTTP 401` / `invalid_token` / `invalid_grant` | 第 1 层（`google_auth`） | OAuth2 令牌缺失、过期或已撤销。 | 点击「**重新授权**」完成官方浏览器登录，然后点击「刷新」。 |
| `HTTP 403 PERMISSION_DENIED` | 第 1 层（`google_auth`） | 账号尚未在浏览器接受 Colab 服务条款、缺少 `colaboratory` 权限，或误启用了需要 GCP Quota Project 的 Public API。 | 用浏览器登录一次 https://colab.research.google.com/ 确认条款；保持默认 `oauth2` 模式。 |
| `HTTP 404 Session not found` | 第 4 层（`gpu_runtime`） | 云端 Runtime 因空闲超时、达到最大时长或外部终止而被回收。 | 点击「刷新」清除本地旧附着记录，按需重新申请。 |
| `ENOENT: google-colab-cli not found` | 第 5 层（`local_client`） | 未安装 `google-colab-cli` 或未在常见路径中。 | 运行 `uv tool install google-colab-cli`、设置 `DSH_COLAB_BIN`，或开启「离线手动估算模式」。 |

## 2. 为什么旧版插件会卡 150 秒报超时而不是直接报 `HTTP 503`？

`google-colab-cli` 遇到 `HTTP 503` 默认会退避重试 3 次（每次 ~31s + 退避 10s/20s/40s ≈ 195s）。旧版插件 150s 超时会先杀死子进程，把真实的 `503` 吞掉。

当前版本已默认设置 `COLAB_CLI_ASSIGN_RETRIES=0` 和 `COLAB_CLI_REQUEST_TIMEOUT=45`，遇到无容量约 30–40 秒立即返回并标记「暂无资源」。如果你是从同名本地 `.tgz` 升级的，请先 `remove` 再 `add` 以绕过 pnpm 缓存，并**彻底重启 DeepSeek Harness**：
```bash
dsh plugin --profile desktop remove dsh-colab-manager
dsh plugin --profile desktop add <新版tgz路径>
```

## 3. 为什么「断开连接」会提示云端仍在计费？

出于数据安全设计：
- **断开连接**：仅断开本插件客户端的附着状态，云端 VM 继续运行，不会中断正在进行的任务或模型服务。
- **终止并释放**：经二次危险确认后调用 `colab stop -s <target>`，立即终止云端 VM 并停止扣除 Compute Units。

## 4. 为什么部分额度字段显示「官方未提供」或「`无字段`」？

- Google 消费级接口 `/tun/m/ccu-info` 仅返回 `currentBalance`、`consumptionRateHourly`、`assignmentsCount`、`eligibleGpus`、`eligibleTpus`，不返回套餐名称、月度发放额与 90 天单笔到期日。
- 响应中缺失某字段时，界面如实展示「`无字段`」或「官方未提供」，绝不伪造为 `0`。
