# 安装、升级、卸载与回滚指南

[English](INSTALLATION.md) | **简体中文**

## 1. 前置条件

- **DeepSeek Harness 桌面版** `>= 0.2.2-rc.1`（已在 macOS Apple Silicon `0.4.0-rc.1` / `0.4.0-rc.2` 实机验证）
- **实时账户与 GPU 控制依赖** Google 官方 `google-colab-cli`：
  ```bash
  uv tool install google-colab-cli
  # 或者：pip install google-colab-cli

  # 在系统浏览器完成一次官方 Google OAuth2 登录
  colab sessions
  ```
  随时可在终端核对当前剩余额度：
  ```bash
  colab usage
  ```
  > 若暂未安装 `google-colab-cli`，插件仍可正常安装并在「首次使用引导 / 离线手动估算模式」下运行。

### 可选：使用 ADC 认证
如果希望使用 Google Application Default Credentials 而非交互式 OAuth2，可按以下 Scope 授权并在插件「设置」中将认证模式切换为 **ADC**：
```bash
gcloud auth application-default login \
  --scopes=openid,https://www.googleapis.com/auth/cloud-platform,https://www.googleapis.com/auth/userinfo.email,https://www.googleapis.com/auth/colaboratory
```

## 2. 安装到 DeepSeek Harness 桌面版

DSH 桌面版自带官方 `dsh` CLI，**请勿修改 `/Applications/DeepSeek Harness.app` 内部任何文件。**

### 方式 A — 从 GitHub Release 安装（推荐）

1. 前往 [Releases 页面](https://github.com/realLoganLuo/dsh-colab-manager/releases/latest) 下载 `dsh-colab-manager-0.1.0.tgz`。
2. 执行安装命令：

   - **macOS：**
     ```bash
     "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
       plugin --profile desktop add ~/Downloads/dsh-colab-manager-0.1.0.tgz
     ```
   - **Linux / Windows：** 使用对应平台 DSH 安装目录中的 `dsh` CLI 执行：
     ```bash
     dsh plugin --profile desktop add <tgz文件路径>
     ```

### 方式 B — 从源码构建安装

需要 **Node.js >= 22.19.0** 与 **Bun >= 1.3**：

```bash
git clone https://github.com/realLoganLuo/dsh-colab-manager.git
cd dsh-colab-manager
npm run verify
npm run pack:release

# macOS 示例
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
  plugin --profile desktop add ./dist/dsh-colab-manager-0.1.0.tgz
```

### 安装后确认

1. 检查 `~/.dsh/profiles/desktop/package.json` 的 `dependencies` 与 `dsh.profile.bundles` 中均已出现 `"dsh-colab-manager"`。
2. **彻底退出并重启 DeepSeek Harness**（重启前请保存未完成的工作）。
3. 打开任意对话，查看右侧边栏「开始」页面：**Colab 资源管理** 位于 **浏览器** 正下方、**更多工具** 上方。

## 3. 升级

升级插件（尤其是重新打包的本地同名 `.tgz`）时，建议**先卸载再安装**，防止 `pnpm` 命中旧包缓存：

```bash
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
  plugin --profile desktop remove dsh-colab-manager

"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
  plugin --profile desktop add <新版tgz文件路径>
```

你在 `~/.dsh/storages/dsh-colab-manager/state.json` 中保存的偏好设置与探测记录会在升级后自动保留。安装后重启 DeepSeek Harness 即可生效。

## 4. 卸载

```bash
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
  plugin --profile desktop remove dsh-colab-manager
```

如需一并清理插件本地配置和诊断日志（**不会**删除你的 `google-colab-cli` 登录状态或任何 DSH 聊天记录）：
```bash
rm -rf ~/.dsh/storages/dsh-colab-manager
```

## 5. 回滚

安装仅修改 `~/.dsh/profiles/desktop/package.json`、`pnpm-lock.yaml` 和 `node_modules/`。需要回滚时只需：
1. 执行 `dsh plugin --profile desktop remove dsh-colab-manager`。
2. 重启 DeepSeek Harness。
3. 所有内置工具、历史对话、工作区与本地模型服务均不受影响。
