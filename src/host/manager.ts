/**
 * Core orchestration service for DSH Colab Manager (`ColabManagerHost`).
 *
 * Responsibilities:
 * - Manage live vs. explicitly gated mock provider.
 * - Maintain auth & runtime lifecycle states via deterministic state machine.
 * - Deduplicate concurrent read calls and guard mutations against duplicate clicks.
 * - Strictly separate Connect, Disconnect (client-only), Reconnect, Terminate & Release, and Switch GPU.
 * - Isolate multi-account cached data when accounts switch or log out.
 * - Assemble 8-layer diagnostics combining Colab Provider + optional LocalModelServiceAdapter.
 */
import { classifyColabError } from '../shared/errors.js'
import {
  calculateQuotaProgress,
  estimateRemainingHours,
  getGpuCatalogEntry,
} from '../shared/estimator.js'
import { maskEmail } from '../shared/privacy.js'
import { withSafeRetry } from '../shared/retry.js'
import { canTransitionRuntime } from '../shared/state-machine.js'
import type {
  AcceleratorResource,
  AccountSnapshot,
  ActionResponse,
  AuthState,
  AvailabilityProbeState,
  CreateRuntimeInput,
  DataProvenance,
  DiagnosticError,
  GpuAvailabilityState,
  GpuMetricsSnapshot,
  GpuProbeRecord,
  LayerHealthSummary,
  MockScenarioId,
  OverviewResponse,
  PluginSettings,
  QuotaSnapshot,
  RuntimeLifecycleState,
  RuntimeSession,
  SessionsDiagnosticsResponse,
  StartWaitlistInput,
  SwitchGpuInput,
  WaitlistState,
} from '../shared/types.js'
import { LocalModelServiceAdapter } from './model-service-adapter.js'
import {
  ColabCliProvider,
  makeProbeTargetKey,
  MockColabProvider,
  normalizeCreateRequest,
  parseProbeTargetKey,
  validateSessionName,
  validateTarget,
  type ColabCliProviderOptions,
  type ColabProvider,
  type RawBridgeCcu,
  type RawProviderSnapshot,
} from './provider.js'
import { DEFAULT_PROBE_TARGETS, PluginStateStore } from './settings-store.js'

export const PLUGIN_VERSION = '0.2.0'

export const OFFICIAL_LINKS = {
  colabHome: 'https://colab.research.google.com/',
  manageSessions: 'https://colab.research.google.com/#scrollTo=manage-sessions',
  tos: 'https://research.google.com/colaboratory/tos_v3.html',
  faq: 'https://research.google.com/colaboratory/faq.html',
  googleAiPlans: 'https://one.google.com/about/google-ai-plans/',
} as const

export interface ColabManagerHostOptions extends ColabCliProviderOptions {
  readonly dataDir?: string
  readonly provider?: ColabProvider
  /** Allow switching into Mock test scenarios (defaults to false in production unless enabled via env/config). */
  readonly allowMockMode?: boolean
  readonly initialMockScenario?: MockScenarioId | null
  /** Deterministic test override for waitlist polling interval in milliseconds. */
  readonly waitlistIntervalMsOverride?: number
  /** Deterministic test override for waitlist unacknowledged auto-release timeout in milliseconds. */
  readonly waitlistAutoReleaseMsOverride?: number
}

const WHOAMI_CACHE_TTL_MS = 5 * 60 * 1000
const PROBE_TTL_MS = 30 * 60 * 1000
const PROBE_INTER_TARGET_DELAY_MS = 1500
const PROBE_STARTUP_DELAY_MS = 15_000
const DEFAULT_WAITLIST_INTERVAL_MINUTES = 5
const DEFAULT_WAITLIST_AUTO_RELEASE_MINUTES = 20

function createIdleWaitlistState(): WaitlistState {
  return {
    status: 'idle',
    targets: [],
    intervalMinutes: DEFAULT_WAITLIST_INTERVAL_MINUTES,
    autoReleaseMinutes: DEFAULT_WAITLIST_AUTO_RELEASE_MINUTES,
    startedAt: null,
    lastAttemptAt: null,
    nextAttemptAt: null,
    attemptCount: 0,
    currentTarget: null,
    claimedTarget: null,
    claimedSessionName: null,
    claimedEndpoint: null,
    claimedAt: null,
    autoReleaseAt: null,
    lastMessage: null,
    lastError: null,
  }
}

function formatShortTime(iso: string): string {
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime())) return ''
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export class ColabManagerHost {
  private readonly liveProvider: ColabProvider
  private mockProvider: MockColabProvider | null = null
  private readonly allowMockMode: boolean
  private readonly store: PluginStateStore
  private readonly modelAdapter: LocalModelServiceAdapter
  private readonly busyOps = new Set<string>()
  private inflightOverview: Promise<OverviewResponse> | null = null
  private lastWhoamiAt = 0
  private cachedEmail: string | null = null
  private cachedScopes: readonly string[] | null = null
  private cachedExpiresIn: number | null = null
  private cachedAccountKey: string | null = null
  private runtimeState: RuntimeLifecycleState = 'DISCONNECTED'
  private lastError: DiagnosticError | null = null
  private lastOverviewCache: OverviewResponse | null = null
  private recentCapacityLimitedGpus = new Map<string, number>()

  private probeRunning = false
  private probeCurrentTarget: string | null = null
  private probeCompletedCount = 0
  private probeTotalCount = 0
  private probeLastCompletedAt: string | null = null
  private probeNextScheduledAt: string | null = null
  private probeLastError: string | null = null
  private probeAbortController: AbortController | null = null
  private probeTimer: ReturnType<typeof setTimeout> | null = null

  private readonly waitlistIntervalMsOverride?: number
  private readonly waitlistAutoReleaseMsOverride?: number
  private waitlist: WaitlistState = createIdleWaitlistState()
  private waitlistTimer: ReturnType<typeof setTimeout> | null = null
  private waitlistAutoReleaseTimer: ReturnType<typeof setTimeout> | null = null
  private waitlistAbortController: AbortController | null = null
  private waitlistGeneration = 0

  private disposed = false

  constructor(options: ColabManagerHostOptions = {}) {
    this.liveProvider = options.provider ?? new ColabCliProvider(options)
    this.allowMockMode = Boolean(
      options.allowMockMode
      || process.env.DSH_COLAB_ALLOW_MOCK === '1',
    )
    this.waitlistIntervalMsOverride =
      typeof options.waitlistIntervalMsOverride === 'number'
      && Number.isFinite(options.waitlistIntervalMsOverride)
      && options.waitlistIntervalMsOverride >= 0
        ? options.waitlistIntervalMsOverride
        : undefined
    this.waitlistAutoReleaseMsOverride =
      typeof options.waitlistAutoReleaseMsOverride === 'number'
      && Number.isFinite(options.waitlistAutoReleaseMsOverride)
      && options.waitlistAutoReleaseMsOverride >= 0
        ? options.waitlistAutoReleaseMsOverride
        : undefined
    if (options.initialMockScenario && this.allowMockMode) {
      this.mockProvider = new MockColabProvider(options.initialMockScenario)
    }
    this.store = new PluginStateStore(options.dataDir)
    this.modelAdapter = new LocalModelServiceAdapter()
    this.syncProbeScheduler()
  }

  private activeAccountKey(fallback?: string | null): string {
    return fallback ?? this.cachedAccountKey ?? this.lastOverviewCache?.account.accountKey ?? '__anonymous__'
  }

  private getFreshProbeResults(accountKey: string): Record<string, GpuProbeRecord> {
    const raw = this.store.getProbeResults(accountKey)
    const now = Date.now()
    const fresh: Record<string, GpuProbeRecord> = {}
    for (const [k, rec] of Object.entries(raw)) {
      const ts = Date.parse(rec.checkedAt)
      if (Number.isFinite(ts) && now - ts < PROBE_TTL_MS) {
        fresh[k] = rec
      }
    }
    return fresh
  }

  private buildProbeState(accountKey?: string | null): AvailabilityProbeState {
    const key = this.activeAccountKey(accountKey)
    return {
      running: this.probeRunning,
      currentTarget: this.probeCurrentTarget,
      completedCount: this.probeCompletedCount,
      totalCount: this.probeTotalCount,
      lastCompletedAt: this.probeLastCompletedAt,
      nextScheduledAt: this.probeNextScheduledAt,
      lastError: this.probeLastError,
      results: this.getFreshProbeResults(key),
    }
  }

  private clearProbeTimer(): void {
    if (this.probeTimer) {
      clearTimeout(this.probeTimer)
      this.probeTimer = null
    }
    this.probeNextScheduledAt = null
  }

  private syncProbeScheduler(delayOverrideMs?: number): void {
    this.clearProbeTimer()
    if (this.disposed || this.isMockMode()) return
    const settings = this.store.getSettings()
    if (!settings.availabilityProbe.enabled) return

    const intervalMs = Math.max(10, settings.availabilityProbe.intervalMinutes) * 60_000
    let delayMs = delayOverrideMs ?? intervalMs
    if (delayOverrideMs === undefined) {
      const key = this.activeAccountKey()
      const fresh = this.getFreshProbeResults(key)
      const latestTs = Object.values(fresh).reduce((max, r) => {
        const ts = Date.parse(r.checkedAt)
        return Number.isFinite(ts) && ts > max ? ts : max
      }, 0)
      if (latestTs === 0 || Date.now() - latestTs >= intervalMs) {
        delayMs = PROBE_STARTUP_DELAY_MS
      } else {
        delayMs = Math.max(PROBE_STARTUP_DELAY_MS, intervalMs - (Date.now() - latestTs))
      }
    }

    this.probeNextScheduledAt = new Date(Date.now() + delayMs).toISOString()
    this.probeTimer = setTimeout(() => {
      this.probeTimer = null
      void this.runScheduledProbeTick()
    }, delayMs)
    if (typeof this.probeTimer === 'object' && this.probeTimer !== null && 'unref' in this.probeTimer) {
      this.probeTimer.unref()
    }
  }

  private async runScheduledProbeTick(): Promise<void> {
    if (this.disposed || this.isMockMode()) return
    const settings = this.store.getSettings()
    if (!settings.availabilityProbe.enabled) return
    const intervalMs = Math.max(10, settings.availabilityProbe.intervalMinutes) * 60_000

    try {
      if (this.probeRunning || this.busyOps.size > 0) return
      if (
        this.waitlist.status === 'waiting'
        || this.waitlist.status === 'probing'
        || this.waitlist.status === 'claimed'
      ) {
        return
      }
      const overview = await this.getOverview({ forceRefresh: true })
      if (overview.account.authState !== 'AUTHENTICATED') return
      if (overview.runtimes.length > 0) return
      this.startAvailabilityProbe(settings.availabilityProbe.targets)
    } catch {
      // Skip tick cleanly when offline or unauthenticated
    } finally {
      if (!this.disposed && this.store.getSettings().availabilityProbe.enabled) {
        this.syncProbeScheduler(intervalMs)
      }
    }
  }

  private normalizeProbeTargets(rawTargets?: readonly string[]): Array<{ readonly accelerator: string; readonly highMem: boolean; readonly targetKey: string }> {
    const source = rawTargets && rawTargets.length > 0
      ? rawTargets
      : (this.store.getSettings().availabilityProbe.targets.length > 0
          ? this.store.getSettings().availabilityProbe.targets
          : DEFAULT_PROBE_TARGETS)
    const seen = new Set<string>()
    const list: Array<{ readonly accelerator: string; readonly highMem: boolean; readonly targetKey: string }> = []
    for (const item of source) {
      const parsed = parseProbeTargetKey(item)
      if (!parsed || seen.has(parsed.targetKey)) continue
      seen.add(parsed.targetKey)
      list.push(parsed)
    }
    return list
  }

  startAvailabilityProbe(rawTargets?: readonly string[]): { readonly started: boolean; readonly state: AvailabilityProbeState } {
    if (this.probeRunning) {
      return { started: false, state: this.buildProbeState() }
    }
    const targets = this.normalizeProbeTargets(rawTargets)
    if (targets.length === 0) {
      return { started: false, state: this.buildProbeState() }
    }

    const controller = new AbortController()
    this.probeAbortController = controller
    this.probeRunning = true
    this.probeCurrentTarget = targets[0].targetKey
    this.probeCompletedCount = 0
    this.probeTotalCount = targets.length
    this.probeLastError = null

    void this.runAvailabilityProbeLoop(targets, controller)
    return { started: true, state: this.buildProbeState() }
  }

  private async runAvailabilityProbeLoop(
    targets: ReadonlyArray<{ readonly accelerator: string; readonly highMem: boolean; readonly targetKey: string }>,
    controller: AbortController,
  ): Promise<void> {
    const settings = this.store.getSettings()
    const accountKey = this.activeAccountKey()

    try {
      for (let i = 0; i < targets.length; i++) {
        if (controller.signal.aborted || this.disposed) break
        const target = targets[i]
        this.probeCurrentTarget = target.targetKey

        const suffix = Math.random().toString(16).slice(2, 6)
        const req = normalizeCreateRequest({
          accelerator: target.accelerator,
          variant: 'GPU',
          highMem: target.highMem,
          sessionName: `dsh-cm-probe-${target.accelerator.toLowerCase()}-${suffix}`,
          confirmedCost: true,
        })

        const rec = await this.activeProvider().probeAcceleratorCapacity(req, {
          authProvider: settings.authProvider,
          signal: controller.signal,
        })

        this.store.setProbeResult(accountKey, rec)
        if (rec.status === 'no_capacity') {
          this.recentCapacityLimitedGpus.set(rec.accelerator, Date.now())
        } else if (rec.status === 'available') {
          this.recentCapacityLimitedGpus.delete(rec.accelerator)
        } else if (rec.status === 'error') {
          this.probeLastError = rec.summary
        }

        this.probeCompletedCount = i + 1
        this.probeLastCompletedAt = rec.checkedAt

        if (i < targets.length - 1 && !controller.signal.aborted && !this.disposed) {
          await new Promise<void>((resolve) => {
            const delayMs = this.isMockMode() ? 0 : PROBE_INTER_TARGET_DELAY_MS
            const t = setTimeout(resolve, delayMs)
            const onAbort = () => {
              clearTimeout(t)
              resolve()
            }
            controller.signal.addEventListener('abort', onAbort, { once: true })
          })
        }
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        const diag = classifyColabError(err, { defaultLayer: 'runtime_allocation' })
        this.probeLastError = diag.title
      }
    } finally {
      if (this.probeAbortController === controller) {
        this.probeAbortController = null
      }
      this.probeRunning = false
      this.probeCurrentTarget = null
    }
  }

  stopAvailabilityProbe(): { readonly stopped: boolean; readonly state: AvailabilityProbeState } {
    if (!this.probeRunning || !this.probeAbortController) {
      return { stopped: false, state: this.buildProbeState() }
    }
    this.probeAbortController.abort()
    this.probeRunning = false
    this.probeCurrentTarget = null
    return { stopped: true, state: this.buildProbeState() }
  }

  getAvailabilityProbeStatus(): { readonly state: AvailabilityProbeState; readonly accelerators: readonly AcceleratorResource[] } {
    const settings = this.store.getSettings()
    const cached = this.lastOverviewCache
    const accountKey = this.activeAccountKey(cached?.account.accountKey ?? null)
    const state = this.buildProbeState(accountKey)
    if (!cached) {
      return { state, accelerators: [] }
    }
    const rawCcu: RawBridgeCcu | null = cached.quota.provenance === 'official_live'
      ? {
          ...(Object.prototype.hasOwnProperty.call(cached.quota, 'currentBalance') ? { currentBalance: cached.quota.currentBalance } : {}),
          ...(Object.prototype.hasOwnProperty.call(cached.quota, 'consumptionRateHourly') ? { consumptionRateHourly: cached.quota.consumptionRateHourly } : {}),
          ...(Object.prototype.hasOwnProperty.call(cached.quota, 'assignmentsCount') ? { assignmentsCount: cached.quota.assignmentsCount } : {}),
          eligibleGpus: cached.accelerators.filter((a) => a.variant === 'GPU' && a.eligible).map((a) => a.code),
          eligibleTpus: cached.accelerators.filter((a) => a.variant === 'TPU' && a.eligible).map((a) => a.code),
        }
      : null
    const accelerators = this.buildAccelerators(rawCcu, cached.quota, cached.runtimes, settings, accountKey)
    return { state, accelerators }
  }

  private clearWaitlistPolling(): void {
    if (this.waitlistTimer) {
      clearTimeout(this.waitlistTimer)
      this.waitlistTimer = null
    }
    if (this.waitlistAbortController) {
      this.waitlistAbortController.abort()
      this.waitlistAbortController = null
    }
  }

  private clearWaitlistAutoReleaseTimer(): void {
    if (this.waitlistAutoReleaseTimer) {
      clearTimeout(this.waitlistAutoReleaseTimer)
      this.waitlistAutoReleaseTimer = null
    }
  }

  private getWaitlistIntervalMs(intervalMinutes: number): number {
    return this.waitlistIntervalMsOverride ?? (intervalMinutes * 60_000)
  }

  private getWaitlistAutoReleaseMs(autoReleaseMinutes: number): number {
    return this.waitlistAutoReleaseMsOverride ?? (autoReleaseMinutes * 60_000)
  }

  private updateWaitlist(patch: Partial<WaitlistState>): WaitlistState {
    this.waitlist = {
      ...this.waitlist,
      ...patch,
      targets: patch.targets ? [...patch.targets] : [...this.waitlist.targets],
    }
    if (this.lastOverviewCache) {
      this.lastOverviewCache = {
        ...this.lastOverviewCache,
        waitlist: this.getWaitlistState(),
      }
    }
    return this.getWaitlistState()
  }

  getWaitlistState(): WaitlistState {
    return {
      ...this.waitlist,
      targets: [...this.waitlist.targets],
    }
  }

  private scheduleWaitlistNextTick(gen: number): void {
    if (this.disposed || gen !== this.waitlistGeneration) return
    if (this.waitlist.status !== 'waiting' && this.waitlist.status !== 'probing') return
    if (this.waitlistTimer) {
      clearTimeout(this.waitlistTimer)
      this.waitlistTimer = null
    }
    const intervalMs = this.getWaitlistIntervalMs(this.waitlist.intervalMinutes)
    const nextAttemptAt = new Date(Date.now() + intervalMs).toISOString()
    this.updateWaitlist({ status: 'waiting', currentTarget: null, nextAttemptAt })
    this.waitlistTimer = setTimeout(() => {
      this.waitlistTimer = null
      void this.runWaitlistAttempt(gen)
    }, intervalMs)
    if (typeof this.waitlistTimer === 'object' && this.waitlistTimer !== null && 'unref' in this.waitlistTimer) {
      this.waitlistTimer.unref()
    }
  }

  private async runWaitlistAttempt(gen: number): Promise<void> {
    if (this.disposed || gen !== this.waitlistGeneration) return
    if (this.waitlist.status === 'claimed' || this.waitlist.status === 'acknowledged') return

    const targets = this.normalizeProbeTargets(this.waitlist.targets)
    if (targets.length === 0) {
      this.updateWaitlist({
        status: 'error',
        currentTarget: null,
        nextAttemptAt: null,
        lastError: '候补目标列表为空',
        lastMessage: '候补目标列表为空，已停止',
      })
      return
    }

    const controller = new AbortController()
    this.waitlistAbortController = controller

    try {
      // Check current account & active runtime before attempting allocation so we never allocate duplicate paid VMs.
      let overview: OverviewResponse
      try {
        overview = await this.getOverview({ forceRefresh: true, signal: controller.signal })
      } catch (err) {
        if (controller.signal.aborted || this.disposed || gen !== this.waitlistGeneration) return
        const diag = classifyColabError(err, { defaultLayer: 'local_client' })
        this.updateWaitlist({
          lastError: diag.title,
          lastMessage: `状态检查失败：${diag.title}，将在下次周期重试`,
        })
        this.scheduleWaitlistNextTick(gen)
        return
      }

      if (controller.signal.aborted || this.disposed || gen !== this.waitlistGeneration) return

      if (overview.account.authState !== 'AUTHENTICATED') {
        this.updateWaitlist({
          status: 'error',
          currentTarget: null,
          nextAttemptAt: null,
          lastError: 'Google 授权已失效或未登录',
          lastMessage: '请先登录后再启用 GPU 预约候补',
        })
        return
      }

      if (overview.activeRuntime !== null) {
        this.updateWaitlist({
          status: 'waiting',
          currentTarget: null,
          lastError: null,
          lastMessage: `检测到已有活跃连接（${overview.activeRuntime.name ?? overview.activeRuntime.endpoint}），跳过本次自动抢占以避免重复计费`,
        })
        this.scheduleWaitlistNextTick(gen)
        return
      }

      const settings = this.store.getSettings()
      const accountKey = this.activeAccountKey(overview.account.accountKey ?? null)

      for (let i = 0; i < targets.length; i++) {
        if (controller.signal.aborted || this.disposed || gen !== this.waitlistGeneration) return
        const target = targets[i]
        const suffix = Math.random().toString(16).slice(2, 6)
        const req = normalizeCreateRequest({
          accelerator: target.accelerator,
          variant: 'GPU',
          highMem: target.highMem,
          sessionName: `dsh-cm-waitlist-${target.accelerator.toLowerCase()}-${suffix}`,
          confirmedCost: true,
        })

        const lockKey = `create:${req.accelerator}`
        if (this.busyOps.has(lockKey)) {
          this.updateWaitlist({
            status: 'probing',
            currentTarget: target.targetKey,
            lastMessage: `${target.targetKey} 当前正有分配请求进行中，跳过本次尝试`,
          })
          continue
        }

        this.busyOps.add(lockKey)
        this.updateWaitlist({
          status: 'probing',
          currentTarget: target.targetKey,
          nextAttemptAt: null,
          attemptCount: this.waitlist.attemptCount + 1,
          lastAttemptAt: new Date().toISOString(),
          lastMessage: `正在尝试申请 ${target.targetKey}…`,
        })

        let created: { readonly sessionName: string; readonly accelerator: string } | null = null
        try {
          created = await this.activeProvider().createRuntime(req, {
            authProvider: settings.authProvider,
            signal: controller.signal,
          })
        } catch (err) {
          if (controller.signal.aborted || this.disposed || gen !== this.waitlistGeneration) {
            return
          }
          const diag = classifyColabError(err, { defaultLayer: 'runtime_allocation' })
          if (
            diag.code === 'GPU_ALLOCATION_SERVICE_UNAVAILABLE'
            || diag.code === 'GPU_ALLOCATION_REFUSED'
            || diag.code === 'CONNECTION_TIMEOUT'
          ) {
            this.recentCapacityLimitedGpus.set(req.accelerator, Date.now())
            this.store.setProbeResult(accountKey, {
              targetKey: makeProbeTargetKey(req.accelerator, req.highMem),
              accelerator: req.accelerator,
              highMem: req.highMem,
              status: 'no_capacity',
              checkedAt: new Date().toISOString(),
              httpStatus: diag.httpStatus ?? null,
              summary: diag.httpStatus ? `实测无容量 (HTTP ${diag.httpStatus})` : '实测无容量（分配超时）',
              source: 'allocate_attempt',
            })
          }
          this.updateWaitlist({
            lastError: diag.title,
            lastMessage: `${target.targetKey} 暂未抢占成功：${diag.title}`,
          })
        } finally {
          this.busyOps.delete(lockKey)
        }

        if (created) {
          // FIRST successful allocation: keep & attach VM immediately, start auto-release timer.
          const claimedAtIso = new Date().toISOString()
          this.recentCapacityLimitedGpus.delete(req.accelerator)
          this.store.setProbeResult(accountKey, {
            targetKey: makeProbeTargetKey(req.accelerator, req.highMem),
            accelerator: req.accelerator,
            highMem: req.highMem,
            status: 'available',
            checkedAt: claimedAtIso,
            httpStatus: 200,
            summary: '候补已抢占成功',
            source: 'allocate_attempt',
          })
          this.store.markPluginCreated(created.sessionName, created.accelerator)

          let matchedEndpoint: string | null = null
          let matchedHardware = created.accelerator
          try {
            const postOverview = await this.getOverview({ forceRefresh: true })
            const matched = postOverview.runtimes.find((r) => r.name === created.sessionName)
            if (matched) {
              matchedEndpoint = matched.endpoint
              matchedHardware = matched.hardwareLabel
              const attachKey = postOverview.account.accountKey ?? accountKey
              this.store.setAttachedRuntime(attachKey, {
                target: matched.name ?? matched.endpoint,
                endpoint: matched.endpoint,
                accelerator: matched.hardwareLabel,
                attachedAt: claimedAtIso,
              })
              this.setRuntimeState('CONNECTED')
            } else {
              this.store.setAttachedRuntime(accountKey, {
                target: created.sessionName,
                endpoint: created.sessionName,
                accelerator: created.accelerator,
                attachedAt: claimedAtIso,
              })
              this.setRuntimeState('CONNECTED')
            }
          } catch {
            this.store.setAttachedRuntime(accountKey, {
              target: created.sessionName,
              endpoint: created.sessionName,
              accelerator: created.accelerator,
              attachedAt: claimedAtIso,
            })
            this.setRuntimeState('CONNECTED')
          }

          if (this.waitlistAbortController === controller) {
            this.waitlistAbortController = null
          }
          if (this.waitlistTimer) {
            clearTimeout(this.waitlistTimer)
            this.waitlistTimer = null
          }

          const autoReleaseMs = this.getWaitlistAutoReleaseMs(this.waitlist.autoReleaseMinutes)
          const autoReleaseAt = new Date(Date.now() + autoReleaseMs).toISOString()

          this.updateWaitlist({
            status: 'claimed',
            currentTarget: null,
            nextAttemptAt: null,
            claimedTarget: target.targetKey,
            claimedSessionName: created.sessionName,
            claimedEndpoint: matchedEndpoint ?? created.sessionName,
            claimedAt: claimedAtIso,
            autoReleaseAt,
            lastError: null,
            lastMessage: `已抢占到 ${matchedHardware}（${created.sessionName}）！请尽快确认使用，否则将在 ${this.waitlist.autoReleaseMinutes} 分钟后自动归还`,
          })

          // Refresh cached overview so UI & status bar immediately show attached runtime and claimed waitlist state
          try {
            await this.getOverview({ forceRefresh: true })
          } catch {
            // Non-fatal: waitlist state is already updated
          }

          if (!this.disposed && gen === this.waitlistGeneration && this.waitlist.status === 'claimed') {
            this.clearWaitlistAutoReleaseTimer()
            this.waitlistAutoReleaseTimer = setTimeout(() => {
              this.waitlistAutoReleaseTimer = null
              void this.handleWaitlistAutoRelease(gen)
            }, autoReleaseMs)
            if (typeof this.waitlistAutoReleaseTimer === 'object' && this.waitlistAutoReleaseTimer !== null && 'unref' in this.waitlistAutoReleaseTimer) {
              this.waitlistAutoReleaseTimer.unref()
            }
          }
          return
        }

        if (i < targets.length - 1 && !controller.signal.aborted && !this.disposed && gen === this.waitlistGeneration) {
          const delayMs = this.isMockMode() || this.waitlistIntervalMsOverride !== undefined ? 0 : PROBE_INTER_TARGET_DELAY_MS
          if (delayMs > 0) {
            await new Promise<void>((resolve) => {
              const t = setTimeout(resolve, delayMs)
              const onAbort = () => {
                clearTimeout(t)
                resolve()
              }
              controller.signal.addEventListener('abort', onAbort, { once: true })
            })
          }
        }
      }

      if (!controller.signal.aborted && !this.disposed && gen === this.waitlistGeneration && this.waitlist.status === 'probing') {
        this.updateWaitlist({
          lastMessage: `本轮未抢占到可用 GPU，将于 ${this.waitlist.intervalMinutes} 分钟后自动重试`,
        })
        this.scheduleWaitlistNextTick(gen)
      }
    } finally {
      if (this.waitlistAbortController === controller) {
        this.waitlistAbortController = null
      }
    }
  }

  private async handleWaitlistAutoRelease(gen: number): Promise<void> {
    if (this.disposed || gen !== this.waitlistGeneration || this.waitlist.status !== 'claimed') return
    const sessionName = this.waitlist.claimedSessionName
    const endpoint = this.waitlist.claimedEndpoint
    const claimedTarget = this.waitlist.claimedTarget
    const autoReleaseMinutes = this.waitlist.autoReleaseMinutes
    const targetToTerminate = sessionName ?? endpoint
    const settings = this.store.getSettings()
    const accountKey = this.activeAccountKey()

    let terminateError: string | null = null
    if (targetToTerminate) {
      // Attempt terminateRuntime with up to 2 retries (3 total attempts)
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          await this.activeProvider().terminateRuntime(targetToTerminate, {
            authProvider: settings.authProvider,
          })
          terminateError = null
          break
        } catch (err) {
          const diag = classifyColabError(err, { defaultLayer: 'gpu_runtime' })
          terminateError = diag.message
        }
      }
    }

    if (sessionName) {
      this.store.unmarkPluginCreated(sessionName)
    }
    const attached = this.store.getAttachedRuntime(accountKey)
    if (
      attached
      && ((sessionName && attached.target === sessionName) || (endpoint && attached.endpoint === endpoint))
    ) {
      this.store.setAttachedRuntime(accountKey, null)
    }
    this.setRuntimeState('TERMINATED')

    const label = claimedTarget
      ? `${claimedTarget}${sessionName ? ` (${sessionName})` : ''}`
      : (sessionName ?? endpoint ?? 'GPU')

    if (terminateError) {
      this.updateWaitlist({
        status: 'auto_released',
        currentTarget: null,
        nextAttemptAt: null,
        autoReleaseAt: null,
        lastError: `自动释放时出现异常：${terminateError}`,
        lastMessage: `${label} 超过 ${autoReleaseMinutes} 分钟未使用，自动归还尝试失败，请尽快在「会话与诊断」手动核对并释放以保护 Compute Units`,
      })
    } else {
      this.updateWaitlist({
        status: 'auto_released',
        currentTarget: null,
        nextAttemptAt: null,
        autoReleaseAt: null,
        lastError: null,
        lastMessage: `${label} 因超过 ${autoReleaseMinutes} 分钟未确认使用，已自动归还以保护 Compute Units`,
      })
    }

    try {
      await this.getOverview({ forceRefresh: true })
    } catch {
      // Non-fatal: state already updated
    }
  }

  async startWaitlist(input: StartWaitlistInput = {}): Promise<ActionResponse> {
    if (this.waitlist.status === 'claimed') {
      throw classifyColabError(
        new Error('当前已有已抢占待确认的 GPU 资源，请先点击「立即使用」或「立即归还」'),
        { defaultLayer: 'runtime_allocation', source: 'host_manager' },
      )
    }

    const overview = await this.getOverview({ forceRefresh: false })
    if (overview.account.authState !== 'AUTHENTICATED') {
      throw classifyColabError(
        new Error('HTTP 401: 请先登录 Google 账户后再开启 GPU 预约候补'),
        { defaultLayer: 'google_auth', source: 'host_manager' },
      )
    }

    const rawTargets = input.targets ?? []
    const normalized = this.normalizeProbeTargets(rawTargets.length > 0 ? rawTargets : [''])
    if (normalized.length === 0) {
      throw classifyColabError(
        new Error('请至少选择一个目标 GPU 型号'),
        { defaultLayer: 'runtime_allocation', source: 'host_manager' },
      )
    }

    const rawInterval = typeof input.intervalMinutes === 'number' && Number.isFinite(input.intervalMinutes)
      ? input.intervalMinutes
      : DEFAULT_WAITLIST_INTERVAL_MINUTES
    const intervalMinutes = Math.max(1, Math.min(60, Math.round(rawInterval)))

    const rawAutoRelease = typeof input.autoReleaseMinutes === 'number' && Number.isFinite(input.autoReleaseMinutes)
      ? input.autoReleaseMinutes
      : DEFAULT_WAITLIST_AUTO_RELEASE_MINUTES
    const autoReleaseMinutes = Math.max(5, Math.min(60, Math.round(rawAutoRelease)))

    // Stop any running availability probe to avoid concurrent allocation requests.
    this.stopAvailabilityProbe()
    this.clearWaitlistPolling()
    this.clearWaitlistAutoReleaseTimer()

    const gen = ++this.waitlistGeneration
    const targetKeys = normalized.map((t) => t.targetKey)
    const nowIso = new Date().toISOString()

    this.updateWaitlist({
      status: 'waiting',
      targets: targetKeys,
      intervalMinutes,
      autoReleaseMinutes,
      startedAt: nowIso,
      lastAttemptAt: null,
      nextAttemptAt: null,
      attemptCount: 0,
      currentTarget: targetKeys[0],
      claimedTarget: null,
      claimedSessionName: null,
      claimedEndpoint: null,
      claimedAt: null,
      autoReleaseAt: null,
      lastError: null,
      lastMessage: `已开启 GPU 预约候补：${targetKeys.join(' / ')}（每 ${intervalMinutes} 分钟重试，抢占后 ${autoReleaseMinutes} 分钟未确认自动归还）`,
    })

    // Fire first allocation attempt immediately without blocking the HTTP response.
    void this.runWaitlistAttempt(gen)

    const synced: OverviewResponse = {
      ...overview,
      busyOperations: [...this.busyOps],
      waitlist: this.getWaitlistState(),
    }
    return {
      ok: true,
      message: `已开启 GPU 预约候补（${targetKeys.join(' / ')}）`,
      overview: synced,
    }
  }

  async stopWaitlist(): Promise<ActionResponse> {
    this.clearWaitlistPolling()
    if (this.waitlist.status === 'claimed') {
      const overview = await this.getOverview({ forceRefresh: false })
      return {
        ok: true,
        message: '已停止候补轮询；已抢占的 GPU 仍在保留中，请点击「立即使用」或「立即归还」',
        warning: '不会静默终止已抢占的 GPU 实例。',
        overview,
      }
    }

    this.waitlistGeneration++
    this.clearWaitlistAutoReleaseTimer()
    this.updateWaitlist({
      status: 'idle',
      currentTarget: null,
      nextAttemptAt: null,
      lastError: null,
      lastMessage: '已停止 GPU 预约候补',
    })
    const overview = await this.getOverview({ forceRefresh: false })
    return {
      ok: true,
      message: '已停止 GPU 预约候补',
      overview,
    }
  }

  async acknowledgeWaitlist(): Promise<ActionResponse> {
    if (this.waitlist.status === 'acknowledged') {
      const overview = await this.getOverview({ forceRefresh: false })
      return {
        ok: true,
        message: '已确认保留当前 GPU 运行时',
        overview,
      }
    }
    if (this.waitlist.status !== 'claimed') {
      throw classifyColabError(
        new Error('当前没有待确认的候补抢占资源'),
        { defaultLayer: 'runtime_allocation', source: 'host_manager' },
      )
    }

    this.clearWaitlistPolling()
    this.clearWaitlistAutoReleaseTimer()
    const label = this.waitlist.claimedTarget
      ? `${this.waitlist.claimedTarget}${this.waitlist.claimedSessionName ? ` (${this.waitlist.claimedSessionName})` : ''}`
      : (this.waitlist.claimedSessionName ?? 'GPU')

    this.updateWaitlist({
      status: 'acknowledged',
      currentTarget: null,
      nextAttemptAt: null,
      autoReleaseAt: null,
      lastError: null,
      lastMessage: `已确认使用 ${label}，已取消自动归还倒计时并保持连接`,
    })

    const overview = await this.getOverview({ forceRefresh: true })
    return {
      ok: true,
      message: `已确认保留 ${label}，自动归还倒计时已取消`,
      target: this.waitlist.claimedSessionName ?? undefined,
      overview,
    }
  }

  async releaseWaitlist(): Promise<ActionResponse> {
    this.waitlistGeneration++
    this.clearWaitlistPolling()
    this.clearWaitlistAutoReleaseTimer()

    const sessionName = this.waitlist.claimedSessionName
    const endpoint = this.waitlist.claimedEndpoint
    const targetToTerminate = sessionName ?? endpoint
    const wasClaimed = this.waitlist.status === 'claimed' || this.waitlist.status === 'acknowledged'

    if (wasClaimed && targetToTerminate) {
      await this.terminateRuntime({ target: targetToTerminate, confirmed: true })
    }

    this.updateWaitlist({
      status: 'idle',
      startedAt: null,
      lastAttemptAt: null,
      nextAttemptAt: null,
      attemptCount: 0,
      currentTarget: null,
      claimedTarget: null,
      claimedSessionName: null,
      claimedEndpoint: null,
      claimedAt: null,
      autoReleaseAt: null,
      lastError: null,
      lastMessage: wasClaimed && targetToTerminate
        ? `已归还并释放 ${targetToTerminate}，候补已重置`
        : '候补状态已重置',
    })

    const overview = await this.getOverview({ forceRefresh: true })
    return {
      ok: true,
      message: wasClaimed && targetToTerminate
        ? `已终止并归还候补抢占的 GPU（${targetToTerminate}），停止计费`
        : '已重置候补状态',
      target: targetToTerminate ?? undefined,
      overview,
    }
  }

  private activeProvider(): ColabProvider {
    return this.mockProvider ?? this.liveProvider
  }

  isMockMode(): boolean {
    return this.mockProvider !== null
  }

  getMockScenario(): MockScenarioId | null {
    return this.mockProvider?.getScenario() ?? null
  }

  setMockScenario(scenario: MockScenarioId | null): { readonly mode: 'live' | 'mock'; readonly scenario: MockScenarioId | null } {
    if (scenario !== null && !this.allowMockMode) {
      throw new Error('Mock 测试模式未启用（生产构建默认关闭，需通过配置或 DSH_COLAB_ALLOW_MOCK=1 显式启用）')
    }
    this.waitlistGeneration++
    this.clearWaitlistPolling()
    this.clearWaitlistAutoReleaseTimer()
    this.waitlist = createIdleWaitlistState()
    this.lastError = null
    this.lastOverviewCache = null
    this.lastWhoamiAt = 0
    if (scenario === null) {
      this.mockProvider?.dispose()
      this.mockProvider = null
      this.runtimeState = 'DISCONNECTED'
      return { mode: 'live', scenario: null }
    }
    if (!this.mockProvider) {
      this.mockProvider = new MockColabProvider(scenario)
    } else {
      this.mockProvider.setScenario(scenario)
    }
    this.runtimeState = scenario === 'connected_gpu' || scenario === 'multi_runtime' ? 'CONNECTED' : 'DISCONNECTED'
    return { mode: 'mock', scenario }
  }

  private setRuntimeState(next: RuntimeLifecycleState): void {
    if (canTransitionRuntime(this.runtimeState, next)) {
      this.runtimeState = next
    } else {
      this.runtimeState = next
    }
  }

  private recordError(err: unknown, layer?: DiagnosticError['layer'], source: DiagnosticError['source'] = 'colab_provider'): DiagnosticError {
    const classified = classifyColabError(err, { defaultLayer: layer, source })
    this.lastError = classified
    this.store.appendDiagnostic(classified)
    return classified
  }

  private buildAccountSnapshot(raw: RawProviderSnapshot, settings: PluginSettings): AccountSnapshot {
    const authState: AuthState = !raw.cliInstalled
      ? 'UNAUTHENTICATED'
      : raw.account.authenticated
        ? 'AUTHENTICATED'
        : raw.account.authState === 'EXPIRED'
          ? 'EXPIRED'
          : raw.account.error
            ? 'ERROR'
            : 'UNAUTHENTICATED'

    const rawEmail = raw.account.email ?? (authState === 'AUTHENTICATED' ? this.cachedEmail : null)
    const maskedEmail = maskEmail(rawEmail)
    const accountKey = rawEmail ? `acct:${maskedEmail ?? 'unknown'}:${rawEmail.length}` : null
    this.cachedAccountKey = accountKey

    if (authState === 'AUTHENTICATED' && raw.account.email) {
      this.cachedEmail = raw.account.email
      this.cachedScopes = raw.account.scopes ?? null
      this.cachedExpiresIn = raw.account.expiresInSeconds ?? null
      this.lastWhoamiAt = Date.now()
    } else if (authState !== 'AUTHENTICATED') {
      this.cachedEmail = null
      this.cachedScopes = null
      this.cachedExpiresIn = null
    }

    const switched = this.store.syncActiveAccount(accountKey)
    if (switched) {
      this.lastOverviewCache = null
      this.lastError = null
      this.recentCapacityLimitedGpus.clear()
    }

    const manualSub = settings.manualEstimate.subscriptionLabel.trim()
    const subscriptionTier = manualSub ? manualSub : null
    const subscriptionProvenance: DataProvenance = manualSub ? 'manual_input' : 'unavailable'

    return {
      authState,
      authProvider: raw.account.authProvider ?? settings.authProvider,
      displayName: maskedEmail ? maskedEmail.split('@')[0] : null,
      maskedEmail,
      accountKey,
      subscriptionTier,
      subscriptionProvenance,
      scopes: raw.account.scopes ?? this.cachedScopes,
      missingRequiredScopes: raw.missingRequiredScopes ?? [],
      tokenExpiresInSeconds: raw.account.expiresInSeconds ?? this.cachedExpiresIn,
      cliInstalled: raw.cliInstalled,
      cliVersion: raw.cliVersion,
      apiMode: raw.apiMode,
      authError: raw.account.error ?? raw.account.whoamiWarning ?? null,
    }
  }

  private buildQuotaSnapshot(rawCcu: RawBridgeCcu | null, fetchedAt: string, settings: PluginSettings): QuotaSnapshot {
    const manual = settings.manualEstimate
    const hasOfficialCcu = rawCcu !== null

    if (!hasOfficialCcu && manual.enabled) {
      const progress = calculateQuotaProgress({
        cycleGrantCu: manual.cycleGrantCu,
        cycleUsedCu: manual.cycleUsedCu,
        sameScope: true,
      })
      return {
        provenance: 'manual_input',
        currentBalance: manual.balanceCu,
        consumptionRateHourly: null,
        assignmentsCount: null,
        cycleGrantCu: manual.cycleGrantCu,
        cycleUsedCu: manual.cycleUsedCu,
        extraPurchasedCu: null,
        expiresAt: null,
        nextGrantAt: null,
        progressPercent: progress.remainingPercent,
        progressValid: progress.valid,
        fetchedAt,
        isStale: false,
      }
    }

    if (!hasOfficialCcu) {
      return {
        provenance: 'unavailable',
        progressPercent: null,
        progressValid: false,
        fetchedAt,
        isStale: false,
      }
    }

    // Preserve exact backend field presence on `currentBalance`, `consumptionRateHourly`, `assignmentsCount`!
    const snapshot: Record<string, unknown> = {
      provenance: 'official_live' as DataProvenance,
      // Consumer Colab API does not return monthly cycle breakdown or individual expiry dates.
      cycleGrantCu: manual.cycleGrantCu,
      cycleUsedCu: manual.cycleUsedCu,
      extraPurchasedCu: null,
      expiresAt: null,
      nextGrantAt: null,
      fetchedAt,
      isStale: false,
    }

    if (Object.prototype.hasOwnProperty.call(rawCcu, 'currentBalance')) {
      snapshot.currentBalance = rawCcu.currentBalance
    }
    if (Object.prototype.hasOwnProperty.call(rawCcu, 'consumptionRateHourly')) {
      snapshot.consumptionRateHourly = rawCcu.consumptionRateHourly
    }
    if (Object.prototype.hasOwnProperty.call(rawCcu, 'assignmentsCount')) {
      snapshot.assignmentsCount = rawCcu.assignmentsCount
    }

    const progress = calculateQuotaProgress({
      cycleGrantCu: manual.cycleGrantCu,
      cycleUsedCu: manual.cycleUsedCu,
      sameScope: manual.cycleGrantCu !== null && manual.cycleUsedCu !== null,
    })
    snapshot.progressPercent = progress.remainingPercent
    snapshot.progressValid = progress.valid

    return snapshot as unknown as QuotaSnapshot
  }

  private buildRuntimes(
    raw: RawProviderSnapshot,
    accountKey: string | null,
    liveRateTotal: number | null,
  ): { readonly runtimes: RuntimeSession[]; readonly activeRuntime: RuntimeSession | null } {
    const key = accountKey ?? '__anonymous__'
    const attached = this.store.getAttachedRuntime(key)
    const count = raw.sessions.length
    const perSessionRate = liveRateTotal !== null && liveRateTotal > 0 && count === 1 ? liveRateTotal : null

    const runtimes: RuntimeSession[] = raw.sessions.map((s) => {
      const target = s.name ?? s.endpoint
      const isPlugin = this.store.isPluginCreated(s.name)
      const isAttached = Boolean(
        attached && (attached.endpoint === s.endpoint || (s.name && attached.target === s.name)),
      )
      const startedAt = s.startedAt ?? this.store.getPluginCreatedAt(s.name)
      const lifecycleState: RuntimeLifecycleState = isAttached
        ? 'CONNECTED'
        : 'DISCONNECTED'

      return {
        id: s.endpoint,
        name: s.name,
        isOrphan: s.isOrphan,
        origin: isPlugin ? 'plugin_managed' : 'external',
        originLabel: isPlugin ? 'Colab Manager 创建' : (s.isOrphan ? '外部孤立会话' : '外部会话'),
        endpoint: s.endpoint,
        accelerator: s.accelerator,
        hardwareLabel: s.hardwareLabel,
        variant: s.variant,
        shape: s.shape,
        supportsHighMemChoice: s.supportsHighMemChoice,
        lifecycleState,
        clientAttached: isAttached,
        kernelStatus: s.kernelStatus ?? null,
        startedAt,
        clientConnectedAt: isAttached ? attached?.attachedAt ?? null : null,
        consumptionRateHourly: perSessionRate,
        colabWebUrl: s.colabWebUrl,
        ...(Object.prototype.hasOwnProperty.call(s, 'tokenExpiresInSeconds')
          ? { tokenExpiresInSeconds: s.tokenExpiresInSeconds }
          : {}),
        ...(Object.prototype.hasOwnProperty.call(s, 'lastExecution')
          ? { lastExecution: s.lastExecution }
          : {}),
      }
    })

    // Reconcile attached pointer if remote runtime vanished (reclaimed/stopped externally)
    let activeRuntime = runtimes.find((r) => r.clientAttached) ?? null
    if (attached && !activeRuntime) {
      this.store.setAttachedRuntime(key, null)
      this.setRuntimeState('TERMINATED')
    } else if (activeRuntime) {
      this.setRuntimeState('CONNECTED')
    } else if (!this.busyOps.size) {
      this.setRuntimeState('DISCONNECTED')
    }

    return { runtimes, activeRuntime }
  }

  private buildAccelerators(
    rawCcu: RawBridgeCcu | null,
    quota: QuotaSnapshot,
    runtimes: readonly RuntimeSession[],
    settings: PluginSettings,
    accountKey?: string | null,
  ): AcceleratorResource[] {
    const hasEligibleGpusKey = rawCcu !== null && Object.prototype.hasOwnProperty.call(rawCcu, 'eligibleGpus')
    const hasEligibleTpusKey = rawCcu !== null && Object.prototype.hasOwnProperty.call(rawCcu, 'eligibleTpus')

    const eligibleGpuSet = new Set(
      hasEligibleGpusKey && Array.isArray(rawCcu?.eligibleGpus)
        ? rawCcu.eligibleGpus.map((g) => g.toUpperCase())
        : [],
    )
    const eligibleTpuSet = new Set(
      hasEligibleTpusKey && Array.isArray(rawCcu?.eligibleTpus)
        ? rawCcu.eligibleTpus.map((t) => t.toUpperCase())
        : [],
    )

    // Always list officially eligible GPUs first (preserving Google's order), plus TPUs and standard CPU.
    const orderedCodes: string[] = []
    if (hasEligibleGpusKey && Array.isArray(rawCcu?.eligibleGpus)) {
      for (const g of rawCcu.eligibleGpus) {
        const up = g.toUpperCase()
        if (!orderedCodes.includes(up)) orderedCodes.push(up)
      }
    } else if (settings.manualEstimate.enabled) {
      for (const g of settings.defaultGpuPreference) {
        const up = g.toUpperCase()
        if (!orderedCodes.includes(up)) orderedCodes.push(up)
      }
    }
    if (hasEligibleTpusKey && Array.isArray(rawCcu?.eligibleTpus)) {
      for (const t of rawCcu.eligibleTpus) {
        const up = t.toUpperCase()
        if (!orderedCodes.includes(up)) orderedCodes.push(up)
      }
    }
    // Also surface any GPU currently active in a runtime even if not in eligible list
    for (const r of runtimes) {
      const up = r.hardwareLabel.toUpperCase()
      if (!orderedCodes.includes(up)) orderedCodes.push(up)
    }
    if (!orderedCodes.includes('CPU')) orderedCodes.push('CPU')

    const balanceCu = typeof quota.currentBalance === 'number' && Number.isFinite(quota.currentBalance)
      ? quota.currentBalance
      : null
    const liveRateTotal = typeof quota.consumptionRateHourly === 'number' && Number.isFinite(quota.consumptionRateHourly)
      ? quota.consumptionRateHourly
      : null

    const now = Date.now()
    const freshProbes = this.getFreshProbeResults(this.activeAccountKey(accountKey))
    return orderedCodes.map((code) => {
      const meta = getGpuCatalogEntry(code)
      const matching = runtimes.filter((r) => r.hardwareLabel.toUpperCase() === code)
      const connectedByPlugin = matching.some((r) => r.clientAttached)
      const isAllocating = this.busyOps.has(`create:${code}`)
      const isEligible = meta.variant === 'CPU'
        ? true
        : meta.variant === 'GPU'
          ? eligibleGpuSet.has(code)
          : eligibleTpuSet.has(code)

      const stdRec = freshProbes[code] ?? null
      const hmRec = meta.highMemOnly ? null : (freshProbes[`${code}:hm`] ?? null)
      const limitedAt = this.recentCapacityLimitedGpus.get(code)
      const recentlyLimited = limitedAt !== undefined && now - limitedAt < 5 * 60 * 1000

      // Determine rate & provenance
      const customRate = settings.manualEstimate.customRatesCuPerHour[code]
      let rateCuPerHour: number | null = null
      let rateProvenance: DataProvenance = 'unavailable'

      if (matching.length === 1 && runtimes.length === 1 && liveRateTotal !== null && liveRateTotal > 0) {
        rateCuPerHour = liveRateTotal
        rateProvenance = 'official_live'
      } else if (typeof customRate === 'number' && Number.isFinite(customRate) && customRate > 0) {
        rateCuPerHour = customRate
        rateProvenance = 'manual_input'
      } else if (meta.referenceCuPerHour !== null) {
        rateCuPerHour = meta.referenceCuPerHour
        rateProvenance = 'local_estimate'
      }

      const est = estimateRemainingHours({
        remainingCu: balanceCu,
        burnRatePerHour: rateCuPerHour,
        rateProvenance,
      })

      let availabilityState: GpuAvailabilityState
      let availabilityNote: string

      if (isAllocating) {
        availabilityState = 'ALLOCATING'
        availabilityNote = '正在向 Google Colab 申请分配…'
      } else if (connectedByPlugin) {
        availabilityState = 'CONNECTED'
        availabilityNote = '当前插件已连接该运行时'
      } else if (matching.length > 0) {
        availabilityState = 'CONNECTABLE'
        availabilityNote = `已有 ${matching.length} 个活跃运行时，可直接连接复用`
      } else if (rawCcu === null && !settings.manualEstimate.enabled) {
        availabilityState = 'UNKNOWN'
        availabilityNote = '需要授权后获取账户申请资格'
      } else if (!isEligible && meta.variant !== 'CPU') {
        availabilityState = 'NO_PERMISSION'
        availabilityNote = '当前账户未返回该硬件的申请权限'
      } else if (balanceCu !== null && balanceCu <= 0 && meta.variant !== 'CPU') {
        availabilityState = 'INSUFFICIENT_QUOTA'
        availabilityNote = 'Compute Units 余额为 0'
      } else if (stdRec?.status === 'available' || hmRec?.status === 'available') {
        availabilityState = 'AVAILABLE'
        const parts: string[] = []
        if (stdRec?.status === 'available') {
          parts.push(`${meta.highMemOnly ? '' : '标准版 '}${formatShortTime(stdRec.checkedAt)} 实测有资源`)
        }
        if (hmRec?.status === 'available') {
          parts.push(`高内存 ${formatShortTime(hmRec.checkedAt)} 实测有资源`)
        }
        availabilityNote = `${parts.join('；')}，可直接申请`
      } else if (stdRec?.status === 'no_capacity' || hmRec?.status === 'no_capacity' || recentlyLimited) {
        availabilityState = 'NO_CAPACITY'
        const sample = hmRec?.status === 'no_capacity' && !stdRec ? hmRec : (stdRec?.status === 'no_capacity' ? stdRec : hmRec)
        if (sample) {
          const codeLabel = sample.httpStatus ? ` (HTTP ${sample.httpStatus})` : ''
          availabilityNote = `${formatShortTime(sample.checkedAt)} 实测无容量${codeLabel}，可稍后重试或改选其他卡`
        } else {
          availabilityNote = '近期分配被拒或库存紧张，可稍后重试'
        }
      } else {
        availabilityState = 'ELIGIBLE'
        availabilityNote = '可申请，实际分配结果以官方为准'
      }

      return {
        code,
        displayName: meta.displayName,
        architecture: meta.architecture,
        vramLabel: meta.vramLabel,
        variant: meta.variant,
        highMemOnly: meta.highMemOnly,
        eligible: isEligible,
        inventoryKnown: Boolean(stdRec || hmRec),
        availabilityState,
        availabilityNote,
        rateCuPerHour,
        rateProvenance,
        estimatedHours: est.hours,
        estimatedProvenance: est.provenance,
        activeSessionCount: matching.length,
        connectedByPlugin,
        probeResult: stdRec,
        highMemProbeResult: hmRec,
      }
    })
  }

  async getOverview(options: { readonly forceRefresh?: boolean; readonly signal?: AbortSignal } = {}): Promise<OverviewResponse> {
    if (!options.forceRefresh && this.inflightOverview) {
      return this.inflightOverview
    }
    const run = async (): Promise<OverviewResponse> => {
      const settings = this.store.getSettings()
      const provider = this.activeProvider()
      const includeAccount = Date.now() - this.lastWhoamiAt > WHOAMI_CACHE_TTL_MS || !this.cachedEmail

      try {
        const raw = await withSafeRetry(
          () => provider.fetchSnapshot({
            includeAccount,
            authProvider: settings.authProvider,
            signal: options.signal,
          }),
          { idempotent: true, maxRetries: 1, baseDelayMs: 500, signal: options.signal },
        )

        const account = this.buildAccountSnapshot(raw, settings)
        const quota = this.buildQuotaSnapshot(raw.ccu, raw.fetchedAt, settings)
        const liveRateTotal = typeof quota.consumptionRateHourly === 'number' && Number.isFinite(quota.consumptionRateHourly)
          ? quota.consumptionRateHourly
          : null
        const { runtimes, activeRuntime } = this.buildRuntimes(raw, account.accountKey ?? null, liveRateTotal)
        const accelerators = this.buildAccelerators(raw.ccu, quota, runtimes, settings, account.accountKey ?? null)

        const balanceNum = typeof quota.currentBalance === 'number' && Number.isFinite(quota.currentBalance)
          ? quota.currentBalance
          : null
        const lowBalanceWarning = balanceNum !== null && balanceNum <= settings.lowBalanceThresholdCu

        const liveEst = estimateRemainingHours({
          remainingCu: balanceNum,
          burnRatePerHour: liveRateTotal,
          rateProvenance: 'official_live',
        })
        const lowHoursWarning = liveEst.hours !== null && liveEst.hours <= settings.lowHoursThreshold

        if (account.authState === 'AUTHENTICATED') {
          this.lastError = null
        } else if (account.authError) {
          this.lastError = classifyColabError(account.authError, { defaultLayer: 'google_auth' })
        }

        const result: OverviewResponse = {
          fetchedAt: raw.fetchedAt,
          pluginVersion: PLUGIN_VERSION,
          mode: this.isMockMode() ? 'mock' : 'live',
          mockScenario: this.getMockScenario(),
          capabilities: provider.getCapabilities(),
          account,
          quota,
          accelerators,
          activeRuntime,
          runtimes,
          runtimeState: this.runtimeState,
          busyOperations: [...this.busyOps],
          lowBalanceWarning,
          lowHoursWarning,
          lastError: this.lastError,
          settings,
          availabilityProbe: this.buildProbeState(account.accountKey ?? null),
          waitlist: this.getWaitlistState(),
        }
        this.lastOverviewCache = result
        return result
      } catch (err) {
        const diag = this.recordError(err, 'local_client')
        this.setRuntimeState('ERROR')
        throw diag
      }
    }

    const promise = run().finally(() => {
      if (this.inflightOverview === promise) this.inflightOverview = null
    })
    this.inflightOverview = promise
    return promise
  }

  async getSessionsAndDiagnostics(signal?: AbortSignal): Promise<SessionsDiagnosticsResponse> {
    const settings = this.store.getSettings()
    let overview = this.lastOverviewCache
    let fetchErr: DiagnosticError | null = null

    try {
      overview = await this.getOverview({ forceRefresh: true, signal })
    } catch (err) {
      fetchErr = isDiagnosticError(err) ? err : this.recordError(err, 'local_client')
    }

    const runtimes = overview?.runtimes ?? []
    const modelService = this.modelAdapter.inspect({
      enabled: settings.enableLocalModelAdapter,
      configPath: settings.localModelConfigPath,
      activeRuntimes: runtimes,
    })

    const layers: LayerHealthSummary[] = [
      {
        layer: 'google_auth',
        status: overview?.account.authState === 'AUTHENTICATED'
          ? (overview.account.missingRequiredScopes.length === 0 ? 'ok' : 'warning')
          : overview?.account.authState === 'UNAUTHENTICATED' || overview?.account.authState === 'EXPIRED'
            ? 'error'
            : 'unknown',
        summary: overview?.account.authState === 'AUTHENTICATED'
          ? `已授权 (${overview.account.maskedEmail ?? overview.account.authProvider ?? 'oauth2'})`
          : (overview?.account.authError ?? '未登录或授权已失效'),
      },
      {
        layer: 'account_quota',
        status: overview?.quota.provenance === 'official_live'
          ? (overview.lowBalanceWarning ? 'warning' : 'ok')
          : overview?.quota.provenance === 'manual_input'
            ? 'warning'
            : 'unknown',
        summary: typeof overview?.quota.currentBalance === 'number'
          ? `剩余 ${overview.quota.currentBalance.toFixed(2)} CU（${overview.quota.provenance === 'official_live' ? '官方实时' : '手动估算'}）`
          : '暂不可获取',
      },
      {
        layer: 'runtime_allocation',
        status: this.recentCapacityLimitedGpus.size > 0 ? 'warning' : 'ok',
        summary: this.recentCapacityLimitedGpus.size > 0
          ? `近期受限 GPU: ${[...this.recentCapacityLimitedGpus.keys()].join(', ')}`
          : `活跃云端实例 ${runtimes.length} 个`,
      },
      {
        layer: 'gpu_runtime',
        status: runtimes.length > 0 ? 'ok' : 'unknown',
        summary: runtimes.length > 0
          ? runtimes.map((r) => `${r.name ?? r.endpoint.slice(0, 10)}(${r.hardwareLabel})`).join(', ')
          : '当前无云端 Runtime 运行',
      },
      {
        layer: 'local_client',
        status: fetchErr ? 'error' : (overview?.activeRuntime ? 'ok' : 'unknown'),
        summary: fetchErr
          ? fetchErr.title
          : overview?.activeRuntime
            ? `已附着 ${overview.activeRuntime.name ?? overview.activeRuntime.endpoint}`
            : '客户端未附着运行时',
      },
      {
        layer: 'model_loading',
        status: !modelService.configured
          ? 'not_applicable'
          : modelService.proxyState === 'error'
            ? 'error'
            : modelService.proxyState === 'bootstrapping'
              ? 'warning'
              : 'ok',
        summary: !modelService.configured
          ? '未配置本地 Colab 模型服务'
          : (modelService.lastSummary ?? `模型 ${modelService.configuredModel ?? '未知'} (${modelService.proxyState})`),
      },
      {
        layer: 'model_inference',
        status: !modelService.configured
          ? 'not_applicable'
          : modelService.proxyState === 'ready'
            ? 'ok'
            : modelService.proxyState === 'error'
              ? 'error'
              : 'unknown',
        summary: !modelService.configured
          ? '未配置本地模型推理代理'
          : modelService.runtimeDetected
            ? `检测到关联会话 ${modelService.sessionName} 存活`
            : '本地代理当前空闲（按需启动）',
      },
      {
        layer: 'dsh_provider_config',
        status: !modelService.configured ? 'not_applicable' : 'ok',
        summary: modelService.configured
          ? `已识别本地代理 ${modelService.serviceName}（只读关联，未修改配置）`
          : '仅运行通用 Colab 资源管理模式',
      },
    ]

    const combinedDiagnostics = [
      ...this.store.getDiagnostics(),
      ...modelService.recentDiagnostics,
    ].slice(0, 40)

    return {
      fetchedAt: new Date().toISOString(),
      mode: this.isMockMode() ? 'mock' : 'live',
      runtimes,
      modelService,
      layers,
      diagnostics: combinedDiagnostics,
      officialLinks: OFFICIAL_LINKS,
    }
  }

  /** Create a new Colab Runtime (NEVER auto-retried; requires explicit cost confirmation). */
  async createRuntime(input: CreateRuntimeInput, signal?: AbortSignal): Promise<ActionResponse> {
    if (input.confirmedCost !== true) {
      throw classifyColabError(new Error('创建新 Runtime 可能消耗 Compute Units，请先确认消耗提示'), {
        defaultLayer: 'runtime_allocation',
        source: 'host_manager',
      })
    }
    const normalized = normalizeCreateRequest(input)
    const lockKey = `create:${normalized.accelerator}`
    if (this.busyOps.has(lockKey)) {
      throw classifyColabError(new Error(`正在申请 ${normalized.accelerator}，请勿重复点击`), {
        defaultLayer: 'runtime_allocation',
        source: 'host_manager',
      })
    }

    const settings = this.store.getSettings()
    this.busyOps.add(lockKey)
    this.setRuntimeState('ALLOCATING')
    try {
      const created = await this.activeProvider().createRuntime(normalized, {
        authProvider: settings.authProvider,
        signal,
      })
      this.recentCapacityLimitedGpus.delete(normalized.accelerator)
      this.store.setProbeResult(this.activeAccountKey(), {
        targetKey: makeProbeTargetKey(normalized.accelerator, normalized.highMem),
        accelerator: normalized.accelerator,
        highMem: normalized.highMem,
        status: 'available',
        checkedAt: new Date().toISOString(),
        httpStatus: 200,
        summary: '已成功分配',
        source: 'allocate_attempt',
      })
      this.store.markPluginCreated(created.sessionName, created.accelerator)

      const overview = await this.getOverview({ forceRefresh: true, signal })
      const matched = overview.runtimes.find((r) => r.name === created.sessionName)
      if (matched) {
        const key = overview.account.accountKey ?? '__anonymous__'
        this.store.setAttachedRuntime(key, {
          target: matched.name ?? matched.endpoint,
          endpoint: matched.endpoint,
          accelerator: matched.hardwareLabel,
          attachedAt: new Date().toISOString(),
        })
      }
      const synced = await this.getOverview({ forceRefresh: true, signal })
      return {
        ok: true,
        message: `已创建并连接 ${created.accelerator} 运行时（${created.sessionName}）`,
        target: created.sessionName,
        overview: synced,
      }
    } catch (err) {
      const diag = this.recordError(err, 'runtime_allocation')
      if (
        diag.code === 'GPU_ALLOCATION_SERVICE_UNAVAILABLE'
        || diag.code === 'GPU_ALLOCATION_REFUSED'
        || diag.code === 'CONNECTION_TIMEOUT'
      ) {
        this.recentCapacityLimitedGpus.set(normalized.accelerator, Date.now())
        this.store.setProbeResult(this.activeAccountKey(), {
          targetKey: makeProbeTargetKey(normalized.accelerator, normalized.highMem),
          accelerator: normalized.accelerator,
          highMem: normalized.highMem,
          status: 'no_capacity',
          checkedAt: new Date().toISOString(),
          httpStatus: diag.httpStatus ?? null,
          summary: diag.httpStatus ? `实测无容量 (HTTP ${diag.httpStatus})` : '实测无容量（分配超时）',
          source: 'allocate_attempt',
        })
      }
      this.setRuntimeState('ERROR')
      throw diag
    } finally {
      this.busyOps.delete(lockKey)
    }
  }

  /** Attach client to an EXISTING active Runtime without creating a duplicate instance. */
  async connectExistingRuntime(rawTarget: string, signal?: AbortSignal): Promise<ActionResponse> {
    const target = validateTarget(rawTarget)
    const lockKey = `connect:${target}`
    if (this.busyOps.has(lockKey)) {
      throw classifyColabError(new Error(`正在连接 ${target}，请稍候`), { defaultLayer: 'local_client', source: 'host_manager' })
    }
    this.busyOps.add(lockKey)
    this.setRuntimeState('CONNECTING')
    try {
      const overview = await this.getOverview({ forceRefresh: true, signal })
      const matched = overview.runtimes.find((r) => r.name === target || r.endpoint === target)
      if (!matched) {
        this.setRuntimeState('TERMINATED')
        throw this.recordError(new Error(`HTTP 404: Session '${target}' not found (runtime reclaimed)`), 'gpu_runtime')
      }
      const key = overview.account.accountKey ?? '__anonymous__'
      this.store.setAttachedRuntime(key, {
        target: matched.name ?? matched.endpoint,
        endpoint: matched.endpoint,
        accelerator: matched.hardwareLabel,
        attachedAt: new Date().toISOString(),
      })
      const synced = await this.getOverview({ forceRefresh: true, signal })
      return {
        ok: true,
        message: `已连接到已有 ${matched.hardwareLabel} 运行时（${matched.name ?? matched.endpoint}）`,
        target: matched.name ?? matched.endpoint,
        overview: synced,
      }
    } finally {
      this.busyOps.delete(lockKey)
    }
  }

  /**
   * Disconnect local client ONLY (Section 6.5):
   * Does NOT terminate the remote Colab VM; warns user that remote VM keeps billing.
   */
  async disconnectClient(signal?: AbortSignal): Promise<ActionResponse> {
    this.setRuntimeState('DISCONNECTING')
    const current = this.lastOverviewCache ?? (await this.getOverview({ forceRefresh: false, signal }))
    const key = current.account.accountKey ?? '__anonymous__'
    const prev = this.store.getAttachedRuntime(key)
    this.store.setAttachedRuntime(key, null)
    this.setRuntimeState('DISCONNECTED')
    const overview = await this.getOverview({ forceRefresh: true, signal })
    return {
      ok: true,
      message: prev ? `已断开本地与 ${prev.target} 的连接` : '已断开本地客户端连接',
      warning: '注意：远程 Colab Runtime 仍在云端运行并持续消耗 Compute Units；如不再使用请执行「终止并释放」。',
      target: prev?.target,
      overview,
    }
  }

  /** Reconnect prioritizes restoring an existing live Runtime and NEVER allocates a new GPU blindly. */
  async reconnectRuntime(rawTarget?: string, signal?: AbortSignal): Promise<ActionResponse> {
    this.setRuntimeState('RECONNECTING')
    const overview = await this.getOverview({ forceRefresh: true, signal })
    const key = overview.account.accountKey ?? '__anonymous__'
    const targetHint = rawTarget?.trim()
      || this.store.getAttachedRuntime(key)?.target
      || overview.runtimes[0]?.name
      || overview.runtimes[0]?.endpoint

    if (!targetHint) {
      this.setRuntimeState('DISCONNECTED')
      throw classifyColabError(new Error('HTTP 404: 云端没有可恢复的活跃 Runtime，已避免自动申请新 GPU'), {
        defaultLayer: 'gpu_runtime',
        source: 'host_manager',
      })
    }
    return this.connectExistingRuntime(targetHint, signal)
  }

  /** Terminate remote Colab VM and release GPU resources (requires explicit confirmation). */
  async terminateRuntime(
    params: { readonly target: string; readonly confirmed: boolean },
    signal?: AbortSignal,
  ): Promise<ActionResponse> {
    if (params.confirmed !== true) {
      throw classifyColabError(new Error('终止并释放属于不可逆操作，必须经过用户二次确认'), {
        defaultLayer: 'gpu_runtime',
        source: 'host_manager',
      })
    }
    const target = validateTarget(params.target)
    const lockKey = `terminate:${target}`
    if (this.busyOps.has(lockKey)) {
      throw classifyColabError(new Error(`正在终止 ${target}，请勿重复操作`), {
        defaultLayer: 'gpu_runtime',
        source: 'host_manager',
      })
    }

    const settings = this.store.getSettings()
    this.busyOps.add(lockKey)
    this.setRuntimeState('TERMINATING')
    try {
      await this.activeProvider().terminateRuntime(target, {
        authProvider: settings.authProvider,
        signal,
      })
      this.store.unmarkPluginCreated(target)
      const currentKey = this.lastOverviewCache?.account.accountKey ?? '__anonymous__'
      const attached = this.store.getAttachedRuntime(currentKey)
      if (attached && (attached.target === target || attached.endpoint === target)) {
        this.store.setAttachedRuntime(currentKey, null)
      }
      if (
        (this.waitlist.status === 'claimed' || this.waitlist.status === 'acknowledged')
        && (target === this.waitlist.claimedSessionName || target === this.waitlist.claimedEndpoint)
      ) {
        this.waitlistGeneration++
        this.clearWaitlistPolling()
        this.clearWaitlistAutoReleaseTimer()
        this.updateWaitlist({
          status: 'idle',
          startedAt: null,
          lastAttemptAt: null,
          nextAttemptAt: null,
          attemptCount: 0,
          currentTarget: null,
          claimedTarget: null,
          claimedSessionName: null,
          claimedEndpoint: null,
          claimedAt: null,
          autoReleaseAt: null,
          lastError: null,
          lastMessage: `已终止并释放 ${target}，候补已重置`,
        })
      }
      this.setRuntimeState('TERMINATED')
      const overview = await this.getOverview({ forceRefresh: true, signal })
      return {
        ok: true,
        message: `已终止并释放 Runtime（${target}），停止计费`,
        target,
        overview,
      }
    } catch (err) {
      const diag = this.recordError(err, 'gpu_runtime')
      this.setRuntimeState('ERROR')
      throw diag
    } finally {
      this.busyOps.delete(lockKey)
    }
  }

  /** Switch GPU with explicit risk confirmation; NEVER silently terminates previous Runtime. */
  async switchGpu(input: SwitchGpuInput, signal?: AbortSignal): Promise<ActionResponse> {
    if (input.confirmedRisk !== true) {
      throw classifyColabError(new Error('切换 GPU 前必须确认数据丢失、模型重载与额度消耗风险'), {
        defaultLayer: 'runtime_allocation',
        source: 'host_manager',
      })
    }
    if (input.releasePreviousTarget) {
      await this.terminateRuntime({ target: input.releasePreviousTarget, confirmed: true }, signal)
    }
    return this.createRuntime(
      {
        accelerator: input.targetAccelerator,
        variant: input.variant,
        highMem: input.highMem,
        sessionName: input.sessionName,
        confirmedCost: true,
      },
      signal,
    )
  }

  async restartKernel(sessionName: string, signal?: AbortSignal): Promise<ActionResponse> {
    const safeName = validateSessionName(sessionName)
    const lockKey = `restart:${safeName}`
    if (this.busyOps.has(lockKey)) {
      throw classifyColabError(new Error(`正在重启内核 ${safeName}`), { defaultLayer: 'gpu_runtime', source: 'host_manager' })
    }
    const settings = this.store.getSettings()
    this.busyOps.add(lockKey)
    try {
      await this.activeProvider().restartKernel(safeName, {
        authProvider: settings.authProvider,
        signal,
      })
      const overview = await this.getOverview({ forceRefresh: true, signal })
      return {
        ok: true,
        message: `已重启会话 ${safeName} 的远程内核`,
        target: safeName,
        overview,
      }
    } catch (err) {
      throw this.recordError(err, 'gpu_runtime')
    } finally {
      this.busyOps.delete(lockKey)
    }
  }

  async getMetrics(sessionName: string, signal?: AbortSignal): Promise<GpuMetricsSnapshot> {
    const safeName = validateSessionName(sessionName)
    const settings = this.store.getSettings()
    try {
      const metrics = await this.activeProvider().getMetrics(safeName, {
        authProvider: settings.authProvider,
        signal,
      })
      const current = this.lastOverviewCache
      const session = current?.runtimes.find((r) => r.name === safeName)
      let clientConnectedSeconds: number | null = null
      let estimatedSessionCu: number | null = null
      if (session?.clientConnectedAt) {
        clientConnectedSeconds = Math.max(0, Math.round((Date.now() - Date.parse(session.clientConnectedAt)) / 1000))
      }
      const uptime = metrics.runtimeUptimeSeconds ?? clientConnectedSeconds
      if (uptime !== null && session?.consumptionRateHourly && session.consumptionRateHourly > 0) {
        estimatedSessionCu = Math.round((uptime / 3600) * session.consumptionRateHourly * 100) / 100
      }
      return {
        ...metrics,
        clientConnectedSeconds,
        estimatedSessionCu,
      }
    } catch (err) {
      const diag = this.recordError(err, 'gpu_runtime')
      return {
        target: safeName,
        sampledAt: new Date().toISOString(),
        provenance: 'unavailable',
        available: false,
        unavailableReason: diag.message,
        connectionHealthy: false,
      }
    }
  }

  async startAuthLogin(): Promise<{ readonly started: boolean; readonly message: string }> {
    const settings = this.store.getSettings()
    return this.activeProvider().startAuthLogin({ authProvider: settings.authProvider })
  }

  async signOut(signal?: AbortSignal): Promise<ActionResponse> {
    const settings = this.store.getSettings()
    const prevKey = this.lastOverviewCache?.account.accountKey ?? null
    await this.activeProvider().signOut({ authProvider: settings.authProvider, signal })
    this.cachedEmail = null
    this.cachedScopes = null
    this.cachedExpiresIn = null
    this.lastWhoamiAt = 0
    this.lastError = null
    this.lastOverviewCache = null
    this.recentCapacityLimitedGpus.clear()
    this.stopAvailabilityProbe()
    this.waitlistGeneration++
    this.clearWaitlistPolling()
    this.clearWaitlistAutoReleaseTimer()
    this.waitlist = createIdleWaitlistState()
    this.store.clearAccountCache(prevKey)
    this.store.clearDiagnostics()
    this.cachedAccountKey = null
    this.setRuntimeState('DISCONNECTED')
    this.syncProbeScheduler()
    const overview = await this.getOverview({ forceRefresh: true, signal })
    return {
      ok: true,
      message: '已退出当前 Google 授权并清理本账户本地缓存',
      overview,
    }
  }

  getSettings(): PluginSettings {
    return this.store.getSettings()
  }

  updateSettings(patch: Partial<PluginSettings>): PluginSettings {
    const updated = this.store.updateSettings(patch)
    this.lastOverviewCache = null
    this.syncProbeScheduler()
    return updated
  }

  resetSettings(): PluginSettings {
    const reset = this.store.resetSettings()
    this.lastOverviewCache = null
    this.syncProbeScheduler()
    return reset
  }

  clearCache(): { readonly cleared: true } {
    this.lastWhoamiAt = 0
    this.lastOverviewCache = null
    this.recentCapacityLimitedGpus.clear()
    this.store.clearAccountCache()
    return { cleared: true }
  }

  clearDiagnostics(): { readonly cleared: true } {
    this.lastError = null
    this.store.clearDiagnostics()
    return { cleared: true }
  }

  dispose(): void {
    this.disposed = true
    this.clearProbeTimer()
    this.probeAbortController?.abort()
    this.probeAbortController = null
    this.probeRunning = false
    this.waitlistGeneration++
    this.clearWaitlistPolling()
    this.clearWaitlistAutoReleaseTimer()
    this.liveProvider.dispose()
    this.mockProvider?.dispose()
    this.busyOps.clear()
    this.inflightOverview = null
  }
}

function isDiagnosticError(value: unknown): value is DiagnosticError {
  return (
    typeof value === 'object'
    && value !== null
    && 'code' in value
    && 'layer' in value
    && 'requestId' in value
  )
}
