# Technical Feasibility Research & Capability Matrix

**Research Date:** 2026-12-29  
**Target Host:** DeepSeek Harness Desktop `0.4.0-rc.1` (Electron + Cordis microkernel, macOS Apple Silicon)  
**Colab Runtime Backend:** Official `google-colab-cli` (`0.8.1`, Google LLC, Apache-2.0)

---

## 1. DeepSeek Harness (DSH) Plugin Architecture Findings

Inspected directly from the installed `/Applications/DeepSeek Harness.app` (`v0.4.0-rc.1`) runtime packages and official profile conventions:

| Item | Verified Fact |
|---|---|
| Installed Application | `/Applications/DeepSeek Harness.app` (`CFBundleShortVersionString`: `0.4.0-rc.1`, bundled Node `24.22.3`, pnpm `11.28.5`) |
| Official CLI | `/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh` |
| Desktop Profile Location | `~/.dsh/profiles/desktop/` (`package.json`, `cordis.yml`, `cordis.patch.yml`, `node_modules/`) |
| Official Manifest Spec | `@deepseek-ai/dsh-package-manifest` (`dsh.manifestVersion: 1`, `dsh.bundle.patch`, `dsh.client.inject`, `dsh.client.platform: "web"`, `engines.dsh`) |
| Host Plugin Runtime | Cordis ESM module (`main: "./lib/index.js"`, exports `name`, `inject`, `apply(ctx, config)`), lifecycle cleanup via `ctx.effect()` |
| Host <-> Client Transport | Carrier-neutral `ctx.connection.fetch.register({ path: '/api/...', methods, requestBody: 'buffered', fetch })` on Host + document-relative `fetch('api/...')` on Client. Works identically over **Electron Desktop IPC bridge** and **Web HTTP** behind DSH's built-in `owner` authentication & origin-trust fence |
| Client Bundle Format | `window.__ModuleLoader__.load({ id: '<pkg-name>', factory: (require) => { ... return module.exports } })` externalizing `react`, `react/jsx-runtime`, `react-dom` to DSH's shared React runtime |
| Right Sidebar Start Guide | **Officially Supported** via `ctx.sidebarRightTabs.register({ id, kind, title, guide: [{ id, order: 40, ... }] })`. Built-in orders: `files` (`10`), `dsh-context` (`20`), `terminal` (`20`), `browser` (`30`). Setting `order: 40` places **Colab 资源管理** directly below **浏览器** and above **更多工具**. Custom guide card slot `sidebar.right.tab.guide.entry` supports icon + title + subtitle + live right-side connection status pill |
| Bottom Status Bar | `shell.bottom` is a `single`-occupant root slot reserved for shell devtools; **`conversation.input.dock`** is an official `list`-scoped slot right above the conversation composer (used by official/ecosystem plugins like `@zilliz/memsearch-dsh`), safe for an optional toggleable status pill without conflicting with core layout |
| Keyboard Shortcuts | **Officially Supported** via `ctx.shortcuts.register({ id, label, aliases, defaults, regions, resolve })` |
| Settings & Plugin Manager | Plugin metadata read from `locale/zh.json`, `locale/en.json`, `icon.svg`; settings supported both inside the panel and via `plugins.bundle.config` / `settings.section` |
| Install / Uninstall / Rollback | Official `dsh plugin --profile desktop add <pkg-or-tgz>` and `dsh plugin --profile desktop remove <pkg>`. Zero modification to `/Applications/DeepSeek Harness.app` or its code signature |
| Compatibility Gate | DSH `0.4.0-rc.1` rejects plugins whose `peerDependencies` pin `@deepseek-ai/*` to incompatible `0.2.x` ranges. Keeping `engines.dsh: ">=0.2.2-rc.1"` without narrow `@deepseek-ai/*` peer pins passes validation cleanly |

---

## 2. Google Colab & Google AI Ultra Research Findings

Verified against official Google Colab documentation, Google AI Ultra announcements, and `google-colab-cli 0.8.1` source + live authenticated probe:

1. **Product Separation (Strictly Enforced):**
   - **Personal Google Colab / Colab Pro / Colab Pro+ / Google AI Ultra**: Consumer subscription entitlements denominated in **Compute Units (CUs)**, accessed via `colab.research.google.com` / `google-colab-cli`.
   - **Google Cloud Colab Enterprise / Compute Engine**: Separate GCP commercial billing services under Vertex AI / GCP Terms. **This plugin NEVER creates GCP projects, enables paid GCP billing, or substitutes Colab Enterprise APIs for personal Colab entitlements.**
2. **Compute Units & Google AI Ultra Rules:**
   - Google AI Ultra bundles monthly Google Colab Compute Units (e.g., 1,000+ CU monthly grant depending on tier) along with premium GPU access (`H100`, `G4`, `A100`, `L4`, `T4`) and TPU access (`V6E1`, `V5E1`).
   - Unused Compute Units roll over month-to-month and expire **90 days** after grant date; older grants are consumed first; an active subscription is required to retain access.
   - Google Colab's official FAQ states that **CU/hr consumption rates are dynamic** and vary by demand, runtime shape, and accelerator; Google does **not** publish a static catalog of fixed CU/hr rates.
3. **Live Verified Endpoints via Official `google-colab-cli` (`0.8.1`):**
   - `GET https://colab.research.google.com/tun/m/ccu-info?authuser=0` (authenticated via `google-colab-cli` OAuth2 token with `X-Colab-Client-Agent: colab-cli`):
     - Verified live fields: `currentBalance`, `consumptionRateHourly`, `assignmentsCount`, `eligibleGpus`, `eligibleTpus`.
     - **Not provided by this endpoint**: subscription tier name string, monthly cycle grant amount, individual grant expiration dates, or per-GPU real-time stock/queue depth.
   - `GET https://colab.research.google.com/tun/m/assignments?authuser=0`: lists live server-side assignments (`endpoint`, `accelerator`, `variant`, `machineShape`, `runtimeProxyInfo`).
   - `POST /tun/m/assign` (`colab new -s <name> --gpu <GPU> [--high-mem]`): provisions a runtime.
   - `POST /tun/m/unassign/<endpoint>` (`colab stop -s <name_or_endpoint>`): terminates and releases a runtime.
   - `GET https://colab.pa.googleapis.com/v1/user-info` & `GET https://colaboratory.googleapis.com/v1beta/runtimes`: return `403 PERMISSION_DENIED (SERVICE_DISABLED)` for standard consumer `oauth2` tokens without a GCP quota project; therefore consumer OAuth2 uses the official `google-colab-cli` tunnel channel (`--no-public-api`) without requiring any GCP billing setup.
4. **Authentication & Public Distribution Compliance:**
   - `google-colab-cli` authenticates via standard Google OAuth2 InstalledAppFlow (storing credentials in macOS Keychain / OS keyring via `keyring`, scopes: `openid`, `userinfo.profile`, `userinfo.email`, `cloud-platform`, `colaboratory`, `drive.file`) or ADC (`gcloud auth application-default login`).
   - Browser cookies are NEVER read. Raw access tokens, refresh tokens, and `runtimeProxyInfo.token` values are NEVER sent to the DSH browser renderer or written to logs.
   - No background keep-alive or anti-idle scripts are ever executed.

---

## 3. Existing Local Colab Model Service (`colab-qwen4`) Findings

Inspected `~/.dsh/local-models/colab-qwen4/` (`settings.json`, `service.mjs`, `host.mjs`, redacted `run/proxy.log`):

- `colab-qwen4` runs a local loopback HTTP OpenAI-compatible proxy that spawns `colab new -s dsh-qwen4 --gpu <G4|A100|L4>` on demand, then runs `colab exec -s dsh-qwen4 -f remote_bootstrap.py` to launch `llama-server` and exposes it through a tunnel, with a 600s idle timer.
- **Root causes of observed user errors (mapped across 8 distinct diagnostic layers):**
  1. `Colab bootstrap failed` + `RuntimeError: Connection was lost.`: Occurs inside `jupyter_kernel_client` WebSocket during `colab exec` while `remote_bootstrap.py` is downloading/loading the model. `host.mjs`'s transient-retry regex omitted `Connection was lost`, causing immediate teardown and HTTP 502.
  2. `colab_proxy_error` + `HTTP 502`: Emitted by `colab-qwen4/host.mjs` whenever `ensureBackend()` fails (GPU allocation timeout, HTTP 412 allocation refused, bootstrap failure, or tunnel unreachable). This is a **model-proxy/bootstrap layer failure**, NOT automatically a Google auth or GPU quota failure.
  3. `Connection timeout`: Observed in `proxy.log` during `colab new` (33s timeout for `G4`/`A100`, 120s for `L4`) when Colab backend allocation stalls or network/proxy drops.
  4. `HTTP 412 Precondition Failed`: Returned when too many active sessions exist or Google temporarily limits capacity for the requested GPU.
- **Non-invasive Adapter Design**: `dsh-colab-manager` includes an **optional, read-only** `LocalModelServiceAdapter` (configurable path, disabled cleanly when absent, zero hardcoded user paths) that inspects local proxy configuration/log tail (redacted) and correlates any running `dsh-qwen4` session as an **external managed session** — never silently terminating it and never modifying existing DSH model provider configurations.

---

## 4. Technical Capability Matrix

| 功能 | 官方支持情况 | 实现方案 | 数据来源 | 限制 | 官方资料 |
|------|--------------|----------|----------|------|----------|
| DSH 插件注册 | 官方支持，可以实现 | 标准 `DshPackageManifest` v1 + `cordis.patch.yml` + `dsh plugin add` + `ctx.connection.fetch.register` | DSH 0.4.0-rc.1 运行时 | 不得将 `@deepseek-ai/*` peerDeps 锁死在旧版 0.2.x | [DeepSeek Harness GitHub](https://github.com/deepseek-ai/deepseek-harness) |
| 右侧工具栏入口 | 官方支持，可以实现 | `ctx.sidebarRightTabs.register`（`guide.order: 40`，紧邻浏览器 `30` 下方、更多工具上方）+ 自定义 `sidebar.right.tab.guide.entry` 卡片 | DSH `ui-sidebar-right` | 无会话时的欢迎页不渲染右侧边栏（DSH 宿主设计） | `@deepseek-ai/dsh-client-ui-sidebar-right` README |
| 底部状态栏 | 官方支持，可以实现 | 注册到官方多插件列表槽位 `conversation.input.dock`（可关闭，悬停摘要，点击直达面板）；不占用单实例 `shell.bottom` | DSH `ui-conversation` | 仅在会话视图可见；无独立全局底栏多插件槽位 | `@deepseek-ai/dsh-client-ui-conversation` slots |
| Google OAuth | 官方支持，但需要额外配置或审核 | 复用官方 `google-colab-cli` OAuth2（系统 Keychain）与 ADC；提供登录引导、登出、撤销与重新授权；不内置开发者私人客户端密钥 | Google OAuth2 / `google-colab-cli` | 首次使用需完成本机 `colab` OAuth2 浏览器授权；公开分发独立 OAuth App 需通过 Google OAuth 审核 | [Google API User Data Policy](https://developers.google.com/terms/api-services-user-data-policy) |
| 账户权益查询 | 只能部分实现 | 通过 OAuth2 `tokeninfo` 获取脱敏邮箱、授权 Scope、过期时间；订阅名称/月度发放额度/90天到期明细接口未公开，支持用户可选手动标注并严格区分数据源 | Google `tokeninfo` + 官方 FAQ | 消费级接口不返回订阅套餐名称、月周期发放额与单笔到期日，展示为「官方未提供」或手动标注 | [Colab FAQ](https://research.google.com/colaboratory/faq.html) |
| Compute Units 查询 | 官方支持，可以实现 | 调用官方 `google-colab-cli` 认证通道读取 `/tun/m/ccu-info` 获取实时 `currentBalance`、`consumptionRateHourly`、`assignmentsCount` | Google Colab 实时接口 | 依赖有效 OAuth2/ADC 凭据；不返回历史账单明细 | [google-colab-cli](https://github.com/googlecolab/colab-cli) |
| GPU 类型查询 | 官方支持，可以实现 | 实时读取 `/tun/m/ccu-info` 返回的 `eligibleGpus` 与 `eligibleTpus`，绝不硬编码账户权限 | Google Colab 实时接口 | 仅表示账户申请资格，不代表实时有库存 | [google-colab-cli](https://github.com/googlecolab/colab-cli) |
| GPU 实时库存 | 官方未提供受支持的实现方式 | 明确标记为「可申请，实际分配结果以官方为准」；仅在实际申请返回 412/超时时记录短期受限提示 | 官方政策确认 | Google Colab 不提供公开实时 GPU 库存查询接口 | [Colab FAQ](https://research.google.com/colaboratory/faq.html) |
| Runtime 创建 | 官方支持，可以实现 | 通过官方 `colab new -s <name> --gpu <GPU> [--high-mem]` 创建，创建前强制提示可能消耗 Compute Units | `google-colab-cli` | 分配受官方实时容量、配额与并发上限限制；禁止自动重试创建 | [google-colab-cli](https://github.com/googlecolab/colab-cli) |
| Runtime 连接 | 官方支持，可以实现 | 识别并附着已有活跃 Runtime（本地客户端状态绑定 + 官方 `colab url` 在 DSH 内置浏览器打开），避免重复创建实例 | `google-colab-cli` | 外部会话连接前需识别来源，不静默接管或破坏任务 | [google-colab-cli](https://github.com/googlecolab/colab-cli) |
| Runtime 断开 | 官方支持，可以实现 | 仅断开本插件本地客户端会话绑定，**不终止云端 VM**，操作后明确提示云端仍在计费 | 插件连接状态机 | 云端 VM 仍会继续消耗 Compute Units，直至用户点击「终止并释放」或达到平台回收条件 | [Colab FAQ](https://research.google.com/colaboratory/faq.html) |
| Runtime 释放 | 官方支持，可以实现 | 通过官方 `colab stop -s <target>` 终止远程 Runtime 并释放 GPU；强制二次危险操作确认弹窗 | `google-colab-cli` | 终止将丢失未保存的云端内存/临时文件；外部会话释放前需额外警示 | [google-colab-cli](https://github.com/googlecolab/colab-cli) |
| GPU 监控 | 只能部分实现 | 仅在用户主动触发或安全低频间隔（面板可见时）对 **IDLE 状态且用户明确选中的已连接 Runtime** 执行轻量级只读采集（`nvidia-smi` / 内存 / 磁盘）；BUSY 或不可采集时诚实显示「暂不可获取」，绝不用于保活 | 活跃 Runtime 只读采集 + 本地计时 | 避免打断正在执行推理/训练的 BUSY 内核；不建立违规定时保活服务；无官方免内核独立 GPU 遥测接口 | [Colab ToS](https://research.google.com/colaboratory/tos_v3.html) |
| 公开分发 | 官方支持，但需要额外配置或审核 | 标准 npm/DSH `.tgz` 包与开源仓库，零私人硬编码与凭据；默认复用官方 `google-colab-cli` OAuth2，提供清晰新手引导与离线手动估算降级模式 | npm / DSH Plugin Manager | 若未来脱离 `google-colab-cli` 内置独立 OAuth Client，需完成 Google Cloud OAuth 品牌与敏感 Scope 审核 | [Google OAuth Verification](https://support.google.com/cloud/answer/9110914) |
