/**
 * Optional, read-only, non-invasive adapter for local DSH Colab model proxy services
 * (for example, a user's `$DSH_HOME/local-models/colab-qwen4` service).
 *
 * Portability & safety guarantees:
 * - Zero hardcoded personal paths, emails, or server addresses.
 * - Disabled cleanly (`configured: false`) when no local model proxy exists.
 * - Read-only: NEVER edits existing model configurations, NEVER restarts or kills user proxies,
 *   and strictly redacts any log excerpts before returning diagnostics.
 */
import { existsSync, readFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { classifyColabError } from '../shared/errors.js'
import { redactSensitiveText } from '../shared/privacy.js'
import type { DiagnosticError, ModelServiceLayerStatus, RuntimeSession } from '../shared/types.js'

interface LocalColabSettingsShape {
  sessionName?: unknown
  gpuPreference?: unknown
  model?: unknown
}

function resolveOptionalConfigPath(explicitPath: string): string | null {
  if (explicitPath.trim().length > 0) {
    return existsSync(explicitPath.trim()) ? explicitPath.trim() : null
  }
  const dshHome = process.env.DSH_HOME && process.env.DSH_HOME.trim().length > 0
    ? process.env.DSH_HOME
    : path.join(os.homedir(), '.dsh')
  const candidate = path.join(dshHome, 'local-models', 'colab-qwen4', 'settings.json')
  return existsSync(candidate) ? candidate : null
}

export class LocalModelServiceAdapter {
  inspect(options: {
    readonly enabled: boolean
    readonly configPath: string
    readonly activeRuntimes: readonly RuntimeSession[]
  }): ModelServiceLayerStatus {
    if (!options.enabled) {
      return {
        configured: false,
        adapterEnabled: false,
        serviceName: null,
        sessionName: null,
        configuredModel: null,
        gpuPreference: [],
        runtimeDetected: false,
        proxyState: 'disabled',
        lastEventTime: null,
        lastSummary: null,
        recentDiagnostics: [],
        note: '本地模型服务适配器已在设置中关闭。',
      }
    }

    const settingsPath = resolveOptionalConfigPath(options.configPath)
    if (!settingsPath) {
      return {
        configured: false,
        adapterEnabled: true,
        serviceName: null,
        sessionName: null,
        configuredModel: null,
        gpuPreference: [],
        runtimeDetected: false,
        proxyState: 'not_configured',
        lastEventTime: null,
        lastSummary: null,
        recentDiagnostics: [],
        note: '未检测到本地 Colab 模型代理配置（可选适配器，不影响核心 GPU 管理功能）。',
      }
    }

    const serviceDir = path.dirname(settingsPath)
    const serviceName = path.basename(serviceDir)
    let sessionName: string | null = null
    let configuredModel: string | null = null
    let gpuPreference: string[] = []

    try {
      const parsed = JSON.parse(readFileSync(settingsPath, 'utf8')) as LocalColabSettingsShape
      if (typeof parsed.sessionName === 'string' && parsed.sessionName.trim()) {
        sessionName = parsed.sessionName.trim()
      }
      if (typeof parsed.model === 'string' && parsed.model.trim()) {
        configuredModel = parsed.model.trim()
      }
      if (Array.isArray(parsed.gpuPreference)) {
        gpuPreference = parsed.gpuPreference.filter((g): g is string => typeof g === 'string')
      }
    } catch {
      return {
        configured: true,
        adapterEnabled: true,
        serviceName,
        sessionName: null,
        configuredModel: null,
        gpuPreference: [],
        runtimeDetected: false,
        proxyState: 'error',
        lastEventTime: null,
        lastSummary: '本地模型代理配置文件解析失败',
        recentDiagnostics: [],
        note: '只读适配器无法解析本地模型配置，但未对其做任何修改。',
      }
    }

    const runtimeDetected = sessionName !== null
      && options.activeRuntimes.some((r) => r.name === sessionName)

    const logPath = path.join(serviceDir, 'run', 'proxy.log')
    let proxyState: ModelServiceLayerStatus['proxyState'] = runtimeDetected ? 'ready' : 'idle'
    let lastEventTime: string | null = null
    let lastSummary: string | null = null
    const recentDiagnostics: DiagnosticError[] = []

    if (existsSync(logPath)) {
      try {
        const content = readFileSync(logPath, 'utf8')
        const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0).slice(-60)
        const lastLine = lines[lines.length - 1]
        if (lastLine) {
          const tsMatch = /^\[([^\]]+)\]\s*(.*)$/.exec(lastLine)
          if (tsMatch) {
            lastEventTime = tsMatch[1]
            lastSummary = redactSensitiveText(tsMatch[2]).slice(0, 220)
          } else {
            lastSummary = redactSensitiveText(lastLine).slice(0, 220)
          }
        }

        // Determine proxy state from most recent meaningful lines
        for (let i = lines.length - 1; i >= 0; i--) {
          const line = lines[i]
          if (/Colab ready:/i.test(line)) {
            proxyState = runtimeDetected ? 'ready' : 'idle'
            break
          }
          if (/Proxy error:|Bootstrap attempt .* failed|Unable to allocate Colab GPU/i.test(line)) {
            proxyState = 'error'
            break
          }
          if (/Bootstrapping llama-server|Requesting Colab GPU:/i.test(line)) {
            proxyState = 'bootstrapping'
            break
          }
          if (/Local Colab proxy listening/i.test(line)) {
            proxyState = runtimeDetected ? 'ready' : 'idle'
            break
          }
        }

        // Collect up to 5 recent distinct error lines for Layer 6/7 diagnosis
        const seen = new Set<string>()
        for (let i = lines.length - 1; i >= 0 && recentDiagnostics.length < 5; i--) {
          const line = lines[i]
          if (!/(Proxy error:|Bootstrap attempt .* failed|Connection was lost|Unable to allocate|timed out|colab_proxy_error|502)/i.test(line)) {
            continue
          }
          const clean = redactSensitiveText(line)
          if (seen.has(clean)) continue
          seen.add(clean)
          recentDiagnostics.push(
            classifyColabError(clean, {
              source: 'model_adapter',
              defaultLayer: 'model_inference',
            }),
          )
        }
      } catch {
        // Non-fatal: keep read-only status
      }
    }

    return {
      configured: true,
      adapterEnabled: true,
      serviceName,
      sessionName,
      configuredModel,
      gpuPreference,
      runtimeDetected,
      proxyState,
      lastEventTime,
      lastSummary,
      recentDiagnostics,
      note: '只读关联本地模型代理，不会修改模型配置或静默释放模型会话。',
    }
  }
}
