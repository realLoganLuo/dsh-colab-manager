/**
 * Persistent plugin settings, plugin-managed runtime ownership registry,
 * multi-account isolated cache, and redacted diagnostics log store.
 *
 * Portable by design: derives storage directory from `DSH_HOME` or `os.homedir()/.dsh`
 * (or an explicit path in tests) with zero hardcoded user paths.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type {
  AvailabilityProbeSettings,
  DiagnosticError,
  GpuProbeRecord,
  PluginSettings,
} from '../shared/types.js'
import { parseProbeTargetKey } from './provider.js'

export const DEFAULT_PROBE_TARGETS: readonly string[] = ['G4', 'A100:hm', 'A100']

function sanitizeProbeTargets(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...DEFAULT_PROBE_TARGETS]
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of raw) {
    if (typeof item !== 'string') continue
    const parsed = parseProbeTargetKey(item)
    if (!parsed || seen.has(parsed.targetKey)) continue
    seen.add(parsed.targetKey)
    out.push(parsed.targetKey)
  }
  return out.length > 0 ? out : [...DEFAULT_PROBE_TARGETS]
}

function sanitizeProbeSettings(
  raw: Partial<AvailabilityProbeSettings> | undefined,
  fallback: AvailabilityProbeSettings,
): AvailabilityProbeSettings {
  const intervalRaw = typeof raw?.intervalMinutes === 'number' && Number.isFinite(raw.intervalMinutes)
    ? raw.intervalMinutes
    : fallback.intervalMinutes
  const intervalMinutes = Math.max(10, Math.min(120, Math.round(intervalRaw)))
  const targets = raw?.targets !== undefined ? sanitizeProbeTargets(raw.targets) : [...fallback.targets]
  return {
    enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : fallback.enabled,
    intervalMinutes,
    targets,
  }
}

export const DEFAULT_SETTINGS: PluginSettings = {
  defaultGpuPreference: ['L4', 'T4', 'A100', 'G4', 'H100'],
  refreshIntervalSeconds: 0, // 0 = manual refresh only (respects Google rate limits by default)
  showStatusBar: true,
  lowBalanceThresholdCu: 50,
  lowHoursThreshold: 5,
  notifyConnectionError: true,
  language: 'auto',
  authProvider: 'oauth2',
  enableLocalModelAdapter: true,
  localModelConfigPath: '',
  manualEstimate: {
    enabled: false,
    subscriptionLabel: '',
    balanceCu: null,
    cycleGrantCu: null,
    cycleUsedCu: null,
    customRatesCuPerHour: {},
  },
  availabilityProbe: {
    enabled: false, // Safe opt-in default for public distribution
    intervalMinutes: 15,
    targets: [...DEFAULT_PROBE_TARGETS],
  },
}

export interface AttachedRuntimeRecord {
  readonly target: string
  readonly endpoint: string
  readonly accelerator: string
  readonly attachedAt: string
}

export interface PersistedPluginState {
  readonly schemaVersion: 1
  settings: PluginSettings
  lastAccountKey: string | null
  pluginCreatedSessions: Record<string, { readonly createdAt: string; readonly accelerator: string }>
  attachedByAccount: Record<string, AttachedRuntimeRecord | null>
  probeResultsByAccount: Record<string, Record<string, GpuProbeRecord>>
  diagnostics: DiagnosticError[]
}

const MAX_DIAGNOSTICS = 50

export function resolvePluginDataDir(customDir?: string): string {
  if (customDir && customDir.trim().length > 0) return customDir
  const dshHome = process.env.DSH_HOME && process.env.DSH_HOME.trim().length > 0
    ? process.env.DSH_HOME
    : path.join(os.homedir(), '.dsh')
  return path.join(dshHome, 'storages', 'dsh-colab-manager')
}

export class PluginStateStore {
  private readonly filePath: string
  private state: PersistedPluginState

  constructor(dataDir?: string) {
    const dir = resolvePluginDataDir(dataDir)
    this.filePath = path.join(dir, 'state.json')
    this.state = this.load()
  }

  private createEmpty(): PersistedPluginState {
    return {
      schemaVersion: 1,
      settings: structuredClone(DEFAULT_SETTINGS),
      lastAccountKey: null,
      pluginCreatedSessions: {},
      attachedByAccount: {},
      probeResultsByAccount: {},
      diagnostics: [],
    }
  }

  private load(): PersistedPluginState {
    if (!existsSync(this.filePath)) return this.createEmpty()
    try {
      const parsed = JSON.parse(readFileSync(this.filePath, 'utf8')) as Partial<PersistedPluginState>
      const mergedSettings: PluginSettings = {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
        manualEstimate: {
          ...DEFAULT_SETTINGS.manualEstimate,
          ...(parsed.settings?.manualEstimate ?? {}),
          customRatesCuPerHour: {
            ...(parsed.settings?.manualEstimate?.customRatesCuPerHour ?? {}),
          },
        },
        availabilityProbe: sanitizeProbeSettings(
          parsed.settings?.availabilityProbe,
          DEFAULT_SETTINGS.availabilityProbe,
        ),
      }
      return {
        schemaVersion: 1,
        settings: mergedSettings,
        lastAccountKey: typeof parsed.lastAccountKey === 'string' ? parsed.lastAccountKey : null,
        pluginCreatedSessions: parsed.pluginCreatedSessions && typeof parsed.pluginCreatedSessions === 'object'
          ? parsed.pluginCreatedSessions
          : {},
        attachedByAccount: parsed.attachedByAccount && typeof parsed.attachedByAccount === 'object'
          ? parsed.attachedByAccount
          : {},
        probeResultsByAccount: parsed.probeResultsByAccount && typeof parsed.probeResultsByAccount === 'object'
          ? parsed.probeResultsByAccount
          : {},
        diagnostics: Array.isArray(parsed.diagnostics) ? parsed.diagnostics.slice(-MAX_DIAGNOSTICS) : [],
      }
    } catch {
      return this.createEmpty()
    }
  }

  private save(): void {
    try {
      mkdirSync(path.dirname(this.filePath), { recursive: true, mode: 0o700 })
      writeFileSync(this.filePath, JSON.stringify(this.state, null, 2), { encoding: 'utf8', mode: 0o600 })
    } catch {
      // Never crash host if disk is read-only
    }
  }

  getSettings(): PluginSettings {
    return structuredClone(this.state.settings)
  }

  updateSettings(patch: Partial<PluginSettings>): PluginSettings {
    const current = this.state.settings
    const nextManual = patch.manualEstimate
      ? {
          ...current.manualEstimate,
          ...patch.manualEstimate,
          customRatesCuPerHour: {
            ...current.manualEstimate.customRatesCuPerHour,
            ...(patch.manualEstimate.customRatesCuPerHour ?? {}),
          },
        }
      : current.manualEstimate

    const refresh = typeof patch.refreshIntervalSeconds === 'number' && Number.isFinite(patch.refreshIntervalSeconds)
      ? Math.max(0, Math.min(3600, Math.round(patch.refreshIntervalSeconds)))
      : current.refreshIntervalSeconds

    this.state.settings = {
      ...current,
      ...patch,
      refreshIntervalSeconds: refresh,
      manualEstimate: nextManual,
      availabilityProbe: patch.availabilityProbe
        ? sanitizeProbeSettings(patch.availabilityProbe, current.availabilityProbe)
        : current.availabilityProbe,
    }
    this.save()
    return this.getSettings()
  }

  resetSettings(): PluginSettings {
    this.state.settings = structuredClone(DEFAULT_SETTINGS)
    this.save()
    return this.getSettings()
  }

  /** Detect account switch and isolate per-account attached state & diagnostic cache. */
  syncActiveAccount(accountKey: string | null): boolean {
    const switched = this.state.lastAccountKey !== null && accountKey !== this.state.lastAccountKey
    this.state.lastAccountKey = accountKey
    if (switched) {
      this.state.diagnostics = []
    }
    this.save()
    return switched
  }

  markPluginCreated(sessionName: string, accelerator: string): void {
    this.state.pluginCreatedSessions[sessionName] = {
      createdAt: new Date().toISOString(),
      accelerator,
    }
    this.save()
  }

  unmarkPluginCreated(sessionName: string): void {
    delete this.state.pluginCreatedSessions[sessionName]
    this.save()
  }

  isPluginCreated(sessionName: string | null): boolean {
    if (!sessionName) return false
    return Object.prototype.hasOwnProperty.call(this.state.pluginCreatedSessions, sessionName)
  }

  getPluginCreatedAt(sessionName: string | null): string | null {
    if (!sessionName) return null
    return this.state.pluginCreatedSessions[sessionName]?.createdAt ?? null
  }

  getAttachedRuntime(accountKey: string): AttachedRuntimeRecord | null {
    return this.state.attachedByAccount[accountKey] ?? null
  }

  setAttachedRuntime(accountKey: string, record: AttachedRuntimeRecord | null): void {
    this.state.attachedByAccount[accountKey] = record
    this.save()
  }

  clearAccountCache(accountKey?: string | null): void {
    if (accountKey) {
      delete this.state.attachedByAccount[accountKey]
      delete this.state.probeResultsByAccount[accountKey]
    } else {
      this.state.attachedByAccount = {}
      this.state.probeResultsByAccount = {}
    }
    this.save()
  }

  getProbeResults(accountKey: string): Record<string, GpuProbeRecord> {
    const bucket = this.state.probeResultsByAccount[accountKey]
    return bucket ? structuredClone(bucket) : {}
  }

  setProbeResult(accountKey: string, record: GpuProbeRecord): void {
    const current = this.state.probeResultsByAccount[accountKey] ?? {}
    this.state.probeResultsByAccount[accountKey] = {
      ...current,
      [record.targetKey]: record,
    }
    this.save()
  }

  clearProbeResults(accountKey?: string | null): void {
    if (accountKey) {
      delete this.state.probeResultsByAccount[accountKey]
    } else {
      this.state.probeResultsByAccount = {}
    }
    this.save()
  }

  appendDiagnostic(error: DiagnosticError): void {
    this.state.diagnostics.push(error)
    if (this.state.diagnostics.length > MAX_DIAGNOSTICS) {
      this.state.diagnostics = this.state.diagnostics.slice(-MAX_DIAGNOSTICS)
    }
    this.save()
  }

  getDiagnostics(): DiagnosticError[] {
    return [...this.state.diagnostics].reverse()
  }

  clearDiagnostics(): void {
    this.state.diagnostics = []
    this.save()
  }
}
