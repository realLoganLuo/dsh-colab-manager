# DSH Colab Manager（Colab 资源管理）

简体中文 | [English](README.md)

面向 [DeepSeek Harness（DSH）](https://github.com/deepseek-ai/deepseek-harness) 的生产级、可公开分发、长期可维护的 **Google Colab GPU 资源管理插件**。

让你在 DSH 右侧边栏内几秒钟看清：剩余 Compute Units、可申请 GPU、预计可用时长、当前连接的显卡、GPU 运行监控，并安全执行连接、断开、重连、释放与切换操作，同时分层诊断 Colab 与模型代理连接异常。

## 核心特性

- **原生右侧入口**：通过 DSH 官方 `sidebarRightTabs`（`order: 40`，位于「浏览器」正下方、「更多工具」上方）与 `sidebar.right.tab.guide.entry` 注册，呈现线性 GPU 图标、标题「Colab 资源管理」、副标题「查看算力额度与管理 GPU 连接」及右侧实时连接状态胶囊。
- **原生视觉体验**：严格使用 DSH `--dsw-*` Design Tokens，自动适配深色/浅色模式、窄面板布局与键盘无障碍操作，禁止使用 Emoji 作为功能图标。
- **底部状态栏胶囊**：注册到官方多插件槽位 `conversation.input.dock`，支持悬停查看摘要、点击直达面板，并可在插件设置中一键开关。
- **严格合规与零凭据暴露**：仅通过官方 `google-colab-cli`（系统钥匙串 OAuth2 / ADC）认证；绝不读取浏览器 Cookie、绝不向前端暴露 Token、绝不执行后台防休眠保活、绝不触发未授权 Google Cloud 计费。
- **诚实的数据口径**：严格标注「官方实时 / 运行时采集 / 本地估算 / 手动输入 / 暂不可获取 / 无字段」，绝不将未知值显示为 `0`，绝不伪造实时库存。
- **安全的 Runtime 边界**：
  - **断开连接（Disconnect）**：仅断开本插件客户端附着，不终止云端任务，并明确提醒云端仍在计费。
  - **终止并释放（Terminate & Release）**：强制二次危险操作确认弹窗，展示 GPU 型号、Runtime ID、运行时长及外部/BUSY 任务风险提示。
  - **切换 GPU（Switch GPU）**：切换前检查当前任务与旧实例释放选项，禁止静默终止已有 Runtime。
- **8 层故障诊断体系**：清晰拆分 Google 认证、账户额度、Runtime 分配、GPU 运行时、本地客户端、模型加载、模型推理代理（`HTTP 502`、`Colab bootstrap failed`、`colab_proxy_error`、`RuntimeError: Connection was lost`）与 DSH Provider 配置。

## 快速安装

完整安装、升级、卸载与回滚步骤请查阅 [docs/INSTALLATION.md](docs/INSTALLATION.md)。

```bash
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" plugin --profile desktop add ./dist/dsh-colab-manager-0.1.0.tgz
```

### 实时数据前置条件
本机安装官方 `google-colab-cli` 并完成一次 OAuth2 授权：
```bash
uv tool install google-colab-cli
colab sessions
```
即使尚未安装 `google-colab-cli`，插件仍可正常加载并提供首次使用引导、官方 Colab 网页入口及离线手动估算模式。

## 项目文档

- [技术可行性调研与能力矩阵](docs/FEASIBILITY.md)
- [系统架构设计](docs/ARCHITECTURE.md)
- [Google 与 DSH 合规说明](docs/COMPLIANCE.md)
- [安装、卸载与回滚指南](docs/INSTALLATION.md)
- [开发者构建与测试文档](docs/DEVELOPMENT.md)
- [故障排查指南](docs/TROUBLESHOOTING.md)
- [已知限制与边界](docs/KNOWN_LIMITATIONS.md)
- [Codex Computer Use 实机验收 Prompt](docs/CODEX_ACCEPTANCE_PROMPT.md)

## 开源协议

[Apache-2.0](LICENSE)
