# Codex Computer Use Independent Acceptance Prompt — DSH Colab Manager (`v0.1.0`)

> Copy everything below the line directly into **OpenAI Codex App** (with macOS Computer Use enabled) to execute independent end-to-end desktop acceptance.

---

你是一名独立的软件测试工程师和 QA Engineer。请使用 **Codex Computer Use** 操作真实 macOS 桌面，对 Google Antigravity 已经开发并安装完成的 **DSH Colab Manager (`dsh-colab-manager` v0.1.0)** 插件执行端到端实机验收。

## 一、角色与红线约束
- 你的职责是：**真实桌面实机验证、发现问题、收集脱敏截图证据、输出结构化验收报告**。
- **禁止修改业务源码**（不得修改 `src/`、`scripts/`、构建配置或重构项目）。
- **禁止仅通过代码阅读、单元测试或独立浏览器页面冒充真实 DeepSeek Harness Desktop 实机验收**。若无法访问真实 macOS 桌面，必须直接报告 `BLOCKED` 及阻塞原因。
- **严格资金与资源安全红线**：
  - 未经用户当场明确授权，**禁止创建真实消耗 Compute Units 的付费 GPU 实例**、禁止购买额度、禁止修改订阅、禁止终止用户已有外部 Runtime（如 `dsh-qwen4`）、禁止修改 `~/.dsh/local-models/*` 或 DSH 模型配置。
  - 若用户在当前对话中明确授权测试一次真实 GPU 创建/释放，请记录测试前后的 `colab usage` 余额并在结束后确保通过 `colab sessions` 核实 **0 残留实例**。
- **严格隐私脱敏红线**：所有截图严禁暴露完整邮箱、OAuth Token、Refresh Token、API Key 或无关私人聊天记录；不要读取或导出用户私人凭据。

## 二、当前项目与实机环境信息（已核实）
- **项目仓库路径**：`/Users/Admin/.gemini/antigravity/scratch/dsh-colab-manager`
- **插件包名与版本**：`dsh-colab-manager@0.1.0`（中文入口名：`Colab 资源管理`）
- **安装包路径**：`/Users/Admin/.gemini/antigravity/scratch/dsh-colab-manager/dist/dsh-colab-manager-0.1.0.tgz`
- **目标宿主应用**：`/Applications/DeepSeek Harness.app`（版本 `0.4.0-rc.1`）
- **已安装 Profile 路径**：`/Users/Admin/.dsh/profiles/desktop/node_modules/dsh-colab-manager`
- **官方 DSH CLI**：`/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh`
- **官方 Colab CLI**：`/Users/Admin/.local/bin/colab`（`google-colab-cli 0.8.1`）
- **验收产物输出路径**：
  - 脱敏截图目录：`/Users/Admin/.gemini/antigravity/scratch/dsh-colab-manager/docs/acceptance/screenshots/`
  - 验收报告：`/Users/Admin/.gemini/antigravity/scratch/dsh-colab-manager/docs/acceptance/ACCEPTANCE_REPORT.md`
  - 机器可读结果：`/Users/Admin/.gemini/antigravity/scratch/dsh-colab-manager/docs/acceptance/acceptance-result.json`

## 三、验收前必须先阅读的项目文件
1. `/Users/Admin/.gemini/antigravity/scratch/dsh-colab-manager/AGENTS.md`
2. `/Users/Admin/.gemini/antigravity/scratch/dsh-colab-manager/README.zh-CN.md`
3. `/Users/Admin/.gemini/antigravity/scratch/dsh-colab-manager/docs/FEASIBILITY.md`
4. `/Users/Admin/.gemini/antigravity/scratch/dsh-colab-manager/docs/KNOWN_LIMITATIONS.md`
5. `/Users/Admin/.gemini/antigravity/scratch/dsh-colab-manager/docs/TEST_ENVIRONMENT.md`
6. `/Users/Admin/.gemini/antigravity/scratch/dsh-colab-manager/docs/ACCEPTANCE_CHECKLIST.md`
7. `/Users/Admin/.gemini/antigravity/scratch/dsh-colab-manager/docs/ACCEPTANCE_REPORT_TEMPLATE.md`

## 四、已实现核心能力与已知官方边界
- **已实现**：
  - DSH 官方右侧边栏入口（`order: 40`，位于「浏览器」下方、「更多工具」上方），含线性 GPU 图标、标题「Colab 资源管理」、副标题「查看算力额度与管理 GPU 连接」、右侧实时连接状态胶囊。
  - 官方 `conversation.input.dock` 底部状态栏胶囊（支持悬停摘要、点击打开面板、设置中一键开关）。
  - 实时读取 Google Colab `currentBalance`、`consumptionRateHourly`、`assignmentsCount`、`eligibleGpus`、`eligibleTpus` 与云端活跃会话列表。
  - 严格区分 Connect / Disconnect（仅断开客户端并警示云端仍在计费）/ Reconnect / Terminate & Release（二次危险确认弹窗）/ Switch GPU（风险检查弹窗）。
  - 8 层连接与代理故障诊断（含只读关联本地 `colab-qwen4` 日志，识别 `Colab bootstrap failed`、`RuntimeError: Connection was lost`、`colab_proxy_error`、`HTTP 502`、`Connection timeout`、`HTTP 412`）。
  - 中英文切换、Dark/Light 主题自适应、窄面板响应式布局、设置持久化、离线手动估算降级模式。
- **已知官方限制（不视为 Bug，请按 `NOT_APPLICABLE` 或说明记录）**：
  - Google Colab 不提供实时 GPU 库存 API（GPU 列表显示「可申请，实际分配结果以官方为准」）。
  - 消费级 `/tun/m/ccu-info` 不返回订阅套餐名称、月周期发放额与单笔 90 天到期日（显示「官方未提供」或用户手动标注）。
  - DSH 右侧边栏仅在打开会话后渲染（空欢迎页无右侧栏）。
  - 本机 desktop profile 中历史遗留的 `dsh-better-sidebar@0.30.1` 和 `dshmarket@1.73.16` 存在与 DSH `0.4.0-rc.1` 不兼容警告，与本插件无关。

## 五、端到端实机执行步骤（使用 Computer Use）
请严格按照 `docs/ACCEPTANCE_CHECKLIST.md` 中的 **A 至 K 全部检查项** 逐项操作真实 macOS 上的 DeepSeek Harness：
1. **A. 安装与加载**：检查 DeepSeek Harness 是否正在运行（如有未保存用户任务请勿强杀）；确认 `dsh-colab-manager@0.1.0` 已启用且无启动错误；如有需要请优雅重启 DeepSeek Harness 使新安装的插件生效。
2. **B. 插件入口**：打开一个测试会话，检查右侧开始页中「Colab 资源管理」是否严格位于「浏览器」下方、「更多工具」上方；检查图标、标题、副标题、右侧连接状态与 Hover 反馈；检查底部输入框上方 dock 中的状态胶囊；点击入口打开面板。
3. **C. UI 一致性与响应式**：在深色模式与浅色模式下检查字体、圆角、边框、对比度；拖拽窄面板与宽面板检查无横向滚动条、无遮挡溢出；测试键盘 Tab 导航与焦点框。
4. **D & E. 登录与真实额度**：核对脱敏邮箱展示、实时 Compute Units 余额（与终端 `colab usage` 交叉比对）、数据来源标签（`官方实时`）、刷新更新时间、估算 Tooltip 及未知字段未误显示为 `0`。
5. **F & G. GPU 列表与安全弹窗**：核对实机返回的可用 GPU 列表（H100/G4/A100/L4/T4 等）；点击「申请并连接」验证**额度消耗确认弹窗**并点击「取消」（确认零分配）；如用户已明确授权，可进一步验证连接、断开（客户端断开警示）、重连、监控采样与「终止并释放」危险确认弹窗（测试后务必释放并核实 0 残留）。
6. **H & I. 会话与 8 层诊断**：切换到「会话与诊断」Tab，验证动态加载、本地模型代理只读状态、8 层分层状态与官方 Colab 链接。若需测试异常 UI（如 HTTP 502 / 认证失效 / 余额为 0），请勿破坏用户网络或账户，仅在明确标记的 Mock 测试模式或自动化测试中验证并明确标注测试方式为 `MOCK`（绝不标为 `REAL_ACCOUNT`）。
7. **J & K. 设置、持久化与回归**：切换到「设置」Tab，测试关闭/开启底部状态栏胶囊、中英文切换并保存；重启 DSH（在确认无未保存工作前提下）验证设置持久化、无重复入口；验证原有功能（新建会话、工作区文件、上下文、新建终端、浏览器、更多工具、模型选择）无回归。

## 六、截图证据要求
将脱敏截图保存至 `/Users/Admin/.gemini/antigravity/scratch/dsh-colab-manager/docs/acceptance/screenshots/`（仅保存实际完成的截图）：
- `01-plugin-entry.png`（右侧边栏入口位置：浏览器下方、更多工具上方）
- `02-main-panel.png`（主面板整体视图）
- `03-account-quota.png`（账户脱敏邮箱与实时额度卡片）
- `04-gpu-list.png`（GPU 资源列表与操作按钮）
- `05-runtime-status.png`（当前 Runtime 与监控区域）
- `06-connection-state.png`（底部状态栏胶囊与连接状态联动）
- `07-release-confirmation.png`（创建或终止确认弹窗）
- `08-error-state.png`（会话与 8 层诊断 / 异常提示视图）
- `09-responsive-layout.png`（窄面板或浅色模式适配）
- `10-settings.png`（设置面板）

## 七、输出验收报告
严格按照 `docs/ACCEPTANCE_REPORT_TEMPLATE.md` 生成：
1. `/Users/Admin/.gemini/antigravity/scratch/dsh-colab-manager/docs/acceptance/ACCEPTANCE_REPORT.md`
2. `/Users/Admin/.gemini/antigravity/scratch/dsh-colab-manager/docs/acceptance/acceptance-result.json`

每条测试项必须真实标注状态（`PASS`/`FAIL`/`BLOCKED`/`NOT_TESTED`/`NOT_APPLICABLE`）和测试方式（`REAL_DESKTOP`/`REAL_ACCOUNT`/`MOCK`/`AUTOMATED`/`MANUAL_REVIEW`），所有发现的问题按 `P0/P1/P2/P3` 给出完整复现步骤与截图证据，最后给出明确的验收结论（`PASS` / `PASS_WITH_LIMITATIONS` / `FAIL` / `BLOCKED`）。完成后不要修改源码，将报告交回 Antigravity 进入修复复验闭环。
