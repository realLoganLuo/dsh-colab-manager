# Acceptance Checklist — DSH Colab Manager (`v0.1.0`)

Use this checklist during real-desktop **Codex Computer Use** acceptance. Record every item in `docs/acceptance/ACCEPTANCE_REPORT.md` and `docs/acceptance/acceptance-result.json`.

## A. Installation & Loading
- [ ] **A-01**: DeepSeek Harness (`0.4.0-rc.1`) launches cleanly with zero startup errors or crash dialogs.
- [ ] **A-02**: `dsh-colab-manager@0.1.0` appears enabled in DSH Plugin Manager with localized Chinese title (`Colab 资源管理`), description, and SVG icon.
- [ ] **A-03**: No duplicate plugin entry or console boot errors from `dsh-colab-manager`.

## B. Right-Sidebar Entry & Bottom Status Bar
- [ ] **B-01**: In an open conversation's right sidebar Start tab (`开始`), entry order is: 工作区文件 → 上下文 → 新建终端 → 浏览器 → **Colab 资源管理** → 更多工具.
- [ ] **B-02**: Entry displays linear GPU chip icon (no emoji), title `Colab 资源管理`, subtitle `查看算力额度与管理 GPU 连接`, and right-side connection status pill.
- [ ] **B-03**: Entry hover feedback, border, corner radius (`R20`), typography, and alignment match adjacent native DSH guide cards.
- [ ] **B-04**: Clicking the entry opens the internal `Colab 资源管理` right-sidebar tab (does not jump to an external browser).
- [ ] **B-05**: Compact bottom status bar pill appears in the composer dock (`conversation.input.dock`), displays live state + hover tooltip, and opens the panel on click.

## C. UI Consistency & Responsiveness
- [ ] **C-01**: Dark Mode rendering uses native DSH tokens with readable contrast and zero unstyled elements.
- [ ] **C-02**: Light Mode rendering adapts cleanly with readable contrast.
- [ ] **C-03**: Narrow right-sidebar pane width (`~300px–360px`) wraps cleanly with zero horizontal scrollbar, text overlap, or clipped action buttons.
- [ ] **C-04**: Wide / fullscreen right-sidebar presentation scales cleanly.
- [ ] **C-05**: Keyboard navigation (`Tab`, `Enter`, `Space`) and visible focus outlines work on tabs, buttons, and modal dialogs.
- [ ] **C-06**: Loading, empty, and error states render cleanly without blank panels or broken layouts.

## D. Authentication & Privacy
- [ ] **D-01**: Authenticated state shows **masked email** (`a***z@example.com` style — never full email in default display), auth provider, and verified scopes.
- [ ] **D-02**: No OAuth access token, refresh token, or `runtimeProxyInfo.token` appears anywhere in UI or copied diagnostic logs.
- [ ] **D-03**: Unauthenticated / expired state (verified in isolated test profile or mock mode) displays Guided Setup card + official login button without asking for cookies/tokens.

## E. Account & Compute Units Quota
- [ ] **E-01**: Live remaining Compute Units, burn rate (`0.00 CU/h` when idle), and active runtime count match `colab usage` output.
- [ ] **E-02**: Data provenance badge (`官方实时`) and last updated timestamp are shown clearly.
- [ ] **E-03**: Refresh button fetches fresh data and updates timestamp.
- [ ] **E-04**: Unsupported official fields (subscription tier name, cycle grant, expiry dates) display honest `官方未提供` / `暂不可获取` (or `无字段` when omitted), NEVER fake `0`.
- [ ] **E-05**: Remaining-time estimate tooltip clearly discloses formula and dynamic-rate disclaimer.

## F. GPU Resource List
- [ ] **F-01**: Displays real eligible GPUs from Google Colab (`H100`, `G4`, `A100`, `L4`, `T4`) plus TPUs (`V6E1`, `V5E1`) and standard CPU.
- [ ] **F-02**: Each GPU shows model, VRAM, rate with provenance tag (`本地估算` when idle), estimated available time, High-RAM option (`H100`, `G4`, `L4` marked `固定高内存`), and honest availability note (`可申请，实际分配结果以官方为准` or latest probe result).
- [ ] **F-03**: Action buttons respond cleanly and do not double-submit on rapid click.

## G. Runtime Lifecycle (Respect Billing Guard!)
- [ ] **G-01**: Clicking **申请并连接** opens the **Create Runtime Cost Confirmation Modal** showing GPU, VRAM, High-RAM setting, and Compute Units warning. Clicking **取消** aborts cleanly with zero cloud allocation.
- [ ] **G-02**: *(Only if user explicitly authorizes live allocation, OR in isolated Mock mode)* Confirming creates/connects Runtime, updates current runtime card, top toolbar status, guide card status, and bottom status pill.
- [ ] **G-03**: Clicking **断开连接** detaches local client ONLY and displays explicit warning that remote VM continues consuming Compute Units.
- [ ] **G-04**: Clicking **重新连接** reattaches existing Runtime without creating a duplicate GPU.
- [ ] **G-05**: Clicking **终止并释放** opens the **Dangerous Operation Confirmation Modal** showing GPU, Runtime ID, Endpoint, uptime, and data-loss / external-session warnings; **取消** leaves Runtime intact; confirming terminates VM and syncs state back to 0 active sessions.
- [ ] **G-06**: Switching GPU opens the **Switch GPU Risk Check Modal** and never silently terminates the previous Runtime.

## H. GPU Monitoring
- [ ] **H-01**: When attached to an IDLE runtime (authorized live or Mock), clicking **刷新监控** displays GPU model, VRAM bar, utilization, temperature/power, CPU/RAM/Disk, uptime, and latency.
- [ ] **H-02**: When no runtime is connected or kernel is BUSY, honestly displays unavailable/skipped reason (never fake telemetry).

## I. Sessions, 8-Layer Diagnostics & Error States
- [ ] **I-01**: Switching to **会话与诊断** dynamically loads active sessions, optional local model proxy status (`colab-qwen4` read-only correlation), 8-layer health breakdown, diagnostic log, and official Colab links.
- [ ] **I-02**: Safe error-state verification (via Mock mode or read-only log inspection) verifies `Colab bootstrap failed` / `HTTP 502` / `Connection was lost` / `HTTP 412` / `auth_expired` / `network_error` cards show causes, suggestions, expandable redacted technical details, and working **复制脱敏日志** button.

## J. Settings & Persistence
- [ ] **J-01**: Switching to **设置** loads settings; toggling **显示底部状态栏摘要胶囊** hides/shows the composer dock pill immediately after saving.
- [ ] **J-02**: Switching language (`简体中文` <-> `English`) updates UI labels cleanly.
- [ ] **J-03**: Restarting DeepSeek Harness preserves saved settings, reloads plugin without duplicate entries, and re-syncs live status cleanly.

## K. Host Regression & Cleanup
- [ ] **K-01**: Existing DSH features remain unaffected: new session, workspace files, dsh-context, terminal, browser, more tools, model selector, existing `colab-qwen4` config.
- [ ] **K-02**: Final `colab sessions` confirms zero leaked test GPU instances remain running after acceptance.
