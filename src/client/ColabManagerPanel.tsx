/**
 * Main DSH Colab Manager right-sidebar panel.
 *
 * Strictly enforces:
 * - Dynamic per-tab loading (no initial preloading of inactive tabs; reloads active tab on every switch)
 * - Independent per-tab loading/error/data states with AbortController & monotonic sequence guard
 * - Visible-only opt-in auto-refresh (stops when panel unmounts or tab is hidden; never used as keep-alive)
 * - Explicit safety modals before creating paid runtimes, terminating runtimes, or switching GPUs
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { deriveConnectionBadge } from '../shared/state-machine.js'
import type {
  AcceleratorResource,
  DiagnosticError,
  GpuMetricsSnapshot,
  OverviewResponse,
  PluginSettings,
  RuntimeSession,
  SessionsDiagnosticsResponse,
} from '../shared/types.js'
import {
  apiAcknowledgeWaitlist,
  apiClearCache,
  apiClearDiagnostics,
  apiConnectRuntime,
  apiCreateRuntime,
  apiDisconnectRuntime,
  apiGetAvailabilityStatus,
  apiGetMetrics,
  apiGetOverview,
  apiGetSessions,
  apiGetSettings,
  apiProbeAvailability,
  apiReconnectRuntime,
  apiReleaseWaitlist,
  apiResetSettings,
  apiRestartKernel,
  apiSignOut,
  apiStartLogin,
  apiStartWaitlist,
  apiStopAvailabilityProbe,
  apiStopWaitlist,
  apiSwitchGpu,
  apiTerminateRuntime,
  apiUpdateSettings,
  ColabClientError,
} from './api.js'
import { DiagnosticCard } from './components/DiagnosticCard.js'
import {
  CreateRuntimeModal,
  SwitchGpuModal,
  TerminateRuntimeModal,
  type Translate,
} from './components/Dialogs.js'
import { OverviewView } from './components/OverviewView.js'
import { SessionsDiagnosticsView } from './components/SessionsDiagnosticsView.js'
import { SettingsView } from './components/SettingsView.js'
import { GpuChipIcon, RefreshIcon, SettingsIcon } from './icons.js'
import { en, interpolateLocale, zh, type LocaleKey } from './locales.js'
import type { SummaryStore } from './store.js'

export interface TabActionsLike {
  bindCommands?: (commands: { readonly refresh?: () => void }) => () => void
  openTab?: (kind: string, options?: { readonly params?: Record<string, unknown> }) => void
}

export interface TabInfoLike {
  readonly tab: {
    readonly id: string
    readonly title: string
    readonly visible?: boolean
    readonly actions?: TabActionsLike
  }
}

type PanelTab = 'overview' | 'sessions' | 'settings'

interface TabAsyncState<T> {
  loading: boolean
  error: DiagnosticError | null
  errorMessage: string | null
  data: T | null
}

type ActiveModal =
  | { readonly kind: 'create'; readonly accelerator: AcceleratorResource; readonly highMem: boolean }
  | { readonly kind: 'terminate'; readonly runtime: RuntimeSession }
  | { readonly kind: 'switch'; readonly current: RuntimeSession; readonly accelerator: AcceleratorResource; readonly highMem: boolean }
  | null

export function ColabManagerPanel(props: {
  readonly useTabInfo?: () => TabInfoLike
  readonly hostT: (key: LocaleKey, params?: Record<string, string | number>) => string
  readonly summaryStore: SummaryStore
  readonly openBrowserUrl: (url: string) => void
}): ReactNode {
  const tabInfo = props.useTabInfo ? props.useTabInfo() : undefined
  const isTabVisible = tabInfo?.tab?.visible ?? true

  const [activeTab, setActiveTab] = useState<PanelTab>('overview')
  const [langOverride, setLangOverride] = useState<'auto' | 'zh-CN' | 'en-US'>(
    () => props.summaryStore.getSnapshot().languageOverride,
  )

  const t: Translate = useCallback(
    (key: LocaleKey, params?: Record<string, string | number>) => {
      if (langOverride === 'zh-CN') return interpolateLocale(zh[key], params)
      if (langOverride === 'en-US') return interpolateLocale(en[key], params)
      return interpolateLocale(props.hostT(key, params), params)
    },
    [langOverride, props.hostT],
  )

  const localeCode: 'zh-CN' | 'en-US' = langOverride === 'en-US' ? 'en-US' : 'zh-CN'

  // Independent state per tab
  const [overviewState, setOverviewState] = useState<TabAsyncState<OverviewResponse>>({
    loading: true,
    error: null,
    errorMessage: null,
    data: null,
  })
  const [sessionsState, setSessionsState] = useState<TabAsyncState<SessionsDiagnosticsResponse>>({
    loading: false,
    error: null,
    errorMessage: null,
    data: null,
  })
  const [settingsState, setSettingsState] = useState<TabAsyncState<PluginSettings>>({
    loading: false,
    error: null,
    errorMessage: null,
    data: null,
  })

  const [metrics, setMetrics] = useState<GpuMetricsSnapshot | null>(null)
  const [metricsLoading, setMetricsLoading] = useState(false)
  const [mutationBusy, setMutationBusy] = useState(false)
  const [modal, setModal] = useState<ActiveModal>(null)
  const [banner, setBanner] = useState<{ kind: 'info' | 'success' | 'warn' | 'error'; text: string } | null>(null)
  const [actionDiagnostic, setActionDiagnostic] = useState<DiagnosticError | null>(null)

  const abortRef = useRef<AbortController | null>(null)
  const mutationAbortRef = useRef<AbortController | null>(null)
  const bodyRef = useRef<HTMLDivElement | null>(null)
  const wasProbingRef = useRef(false)
  const seqRef = useRef<Record<PanelTab, number>>({ overview: 0, sessions: 0, settings: 0 })

  const openUrl = useCallback(
    (url: string) => {
      if (tabInfo?.tab?.actions?.openTab) {
        tabInfo.tab.actions.openTab('browser', { params: { url } })
        return
      }
      props.openBrowserUrl(url)
    },
    [tabInfo, props.openBrowserUrl],
  )

  const loadTab = useCallback(
    async (tab: PanelTab, forceRefresh = false) => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      const seq = ++seqRef.current[tab]

      const extractError = (err: unknown): { diag: DiagnosticError | null; msg: string } => {
        if (err instanceof ColabClientError) {
          return { diag: err.diagnostic, msg: err.message }
        }
        return { diag: null, msg: err instanceof Error ? err.message : String(err) }
      }

      if (tab === 'overview') {
        setOverviewState((prev) => ({ ...prev, loading: true, error: null, errorMessage: null }))
        try {
          const data = await apiGetOverview(forceRefresh, controller.signal)
          if (controller.signal.aborted || seqRef.current.overview !== seq) return
          setOverviewState({ loading: false, error: null, errorMessage: null, data })
          setLangOverride(data.settings.language)
          props.summaryStore.updateFromOverview(data)
        } catch (err) {
          if (controller.signal.aborted || seqRef.current.overview !== seq) return
          const { diag, msg } = extractError(err)
          setOverviewState((prev) => ({ ...prev, loading: false, error: diag, errorMessage: msg }))
          props.summaryStore.markError(diag?.title ?? msg)
        }
        return
      }

      if (tab === 'sessions') {
        setSessionsState((prev) => ({ ...prev, loading: true, error: null, errorMessage: null }))
        try {
          const data = await apiGetSessions(controller.signal)
          if (controller.signal.aborted || seqRef.current.sessions !== seq) return
          setSessionsState({ loading: false, error: null, errorMessage: null, data })
        } catch (err) {
          if (controller.signal.aborted || seqRef.current.sessions !== seq) return
          const { diag, msg } = extractError(err)
          setSessionsState((prev) => ({ ...prev, loading: false, error: diag, errorMessage: msg }))
        }
        return
      }

      setSettingsState((prev) => ({ ...prev, loading: true, error: null, errorMessage: null }))
      try {
        const data = await apiGetSettings(controller.signal)
        if (controller.signal.aborted || seqRef.current.settings !== seq) return
        setSettingsState({ loading: false, error: null, errorMessage: null, data })
        setLangOverride(data.language)
      } catch (err) {
        if (controller.signal.aborted || seqRef.current.settings !== seq) return
        const { diag, msg } = extractError(err)
        setSettingsState((prev) => ({ ...prev, loading: false, error: diag, errorMessage: msg }))
      }
    },
    [props.summaryStore],
  )

  // Dynamic tab loading: load active tab on mount and on every tab switch; never preload inactive tabs.
  useEffect(() => {
    void loadTab(activeTab, false)
    return () => {
      abortRef.current?.abort()
    }
  }, [activeTab, loadTab])

  // Bind DSH native refresh shortcut (Cmd+R)
  useEffect(() => {
    const bind = tabInfo?.tab?.actions?.bindCommands
    if (typeof bind !== 'function') return
    return bind({
      refresh: () => {
        void loadTab(activeTab, true)
      },
    })
  }, [tabInfo, activeTab, loadTab])

  // Optional opt-in visible-only refresh interval (stops when hidden or unmounted; default 0 = manual only).
  const refreshIntervalSec = overviewState.data?.settings.refreshIntervalSeconds ?? 0
  useEffect(() => {
    if (!isTabVisible || refreshIntervalSec <= 0 || activeTab === 'settings') return
    const ms = Math.max(30, refreshIntervalSec) * 1000
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      void loadTab(activeTab, true)
    }, ms)
    return () => clearInterval(timer)
  }, [isTabVisible, refreshIntervalSec, activeTab, loadTab])

  // Lightweight polling ONLY while an availability probe loop is actively running and tab is visible.
  const isProbing = Boolean(overviewState.data?.availabilityProbe?.running)
  useEffect(() => {
    if (!isProbing || !isTabVisible) {
      if (wasProbingRef.current && !isProbing) {
        wasProbingRef.current = false
        void loadTab('overview', true)
      }
      return
    }
    wasProbingRef.current = true
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      void apiGetAvailabilityStatus()
        .then((res) => {
          setOverviewState((prev) => {
            if (!prev.data) return prev
            return {
              ...prev,
              data: {
                ...prev.data,
                availabilityProbe: res.state,
                accelerators: res.accelerators.length > 0 ? res.accelerators : prev.data.accelerators,
              },
            }
          })
        })
        .catch(() => {
          // Non-fatal polling error
        })
    }, 3000)
    return () => clearInterval(timer)
  }, [isProbing, isTabVisible, loadTab])

  // Keep panel waitlist state synced with the global summaryStore background loop (no double polling).
  const prevSyncedWaitlistStatusRef = useRef(props.summaryStore.getSnapshot().waitlist.status)
  useEffect(() => {
    return props.summaryStore.subscribe(() => {
      const snap = props.summaryStore.getSnapshot()
      const prevStatus = prevSyncedWaitlistStatusRef.current
      prevSyncedWaitlistStatusRef.current = snap.waitlist.status
      setOverviewState((prev) => {
        if (!prev.data) return prev
        return {
          ...prev,
          data: {
            ...prev.data,
            waitlist: snap.waitlist,
          },
        }
      })
      if (
        prevStatus !== snap.waitlist.status
        && (snap.waitlist.status === 'claimed' || snap.waitlist.status === 'auto_released')
      ) {
        void loadTab('overview', true)
      }
    })
  }, [props.summaryStore, loadTab])

  const applyActionOverview = useCallback(
    (overview: OverviewResponse, message: string, warning?: string) => {
      setOverviewState({ loading: false, error: null, errorMessage: null, data: overview })
      props.summaryStore.updateFromOverview(overview)
      if (!overview.activeRuntime) setMetrics(null)
      setBanner({ kind: warning ? 'warn' : 'success', text: warning ? `${message} — ${warning}` : message })
      if (activeTab === 'sessions') {
        void loadTab('sessions', true)
      }
    },
    [activeTab, loadTab, props.summaryStore],
  )

  const runMutation = async (fn: (signal: AbortSignal) => Promise<void>) => {
    if (mutationBusy) return
    const controller = new AbortController()
    mutationAbortRef.current = controller
    setMutationBusy(true)
    setBanner(null)
    setActionDiagnostic(null)
    try {
      await fn(controller.signal)
    } catch (err) {
      if (controller.signal.aborted) {
        setBanner({ kind: 'info', text: '已取消本次操作，正在同步云端最新会话状态…' })
        void loadTab(activeTab, true)
      } else if (err instanceof ColabClientError && err.diagnostic) {
        setActionDiagnostic(err.diagnostic)
        const isNoCapacity =
          err.diagnostic.code === 'GPU_ALLOCATION_SERVICE_UNAVAILABLE'
          || err.diagnostic.code === 'GPU_ALLOCATION_REFUSED'
        setBanner({
          kind: isNoCapacity ? 'warn' : 'error',
          text: err.diagnostic.title,
        })
        bodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
        if (err.diagnostic.layer === 'runtime_allocation') {
          void loadTab('overview', true)
        }
      } else {
        const msg = err instanceof Error ? err.message : String(err)
        setBanner({ kind: 'error', text: msg })
        bodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
      }
      setModal(null)
    } finally {
      if (mutationAbortRef.current === controller) mutationAbortRef.current = null
      setMutationBusy(false)
    }
  }

  const cancelModal = () => {
    if (mutationBusy && mutationAbortRef.current) {
      mutationAbortRef.current.abort()
    }
    setModal(null)
  }

  const handleSampleMetrics = async (sessionName: string) => {
    if (metricsLoading) return
    setMetricsLoading(true)
    try {
      const snap = await apiGetMetrics(sessionName)
      setMetrics(snap)
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setMetricsLoading(false)
    }
  }

  const handleLogin = () =>
    runMutation(async () => {
      const res = await apiStartLogin()
      setBanner({ kind: 'info', text: res.message })
    })

  const handleSignOut = () =>
    runMutation(async (signal) => {
      const res = await apiSignOut(signal)
      applyActionOverview(res.overview, res.message)
    })

  const badgeKind = overviewState.data
    ? deriveConnectionBadge({
        authState: overviewState.data.account.authState,
        runtimeState: overviewState.data.runtimeState,
        hasAttachedRuntime: overviewState.data.activeRuntime !== null,
        hasError: overviewState.data.lastError !== null,
      })
    : props.summaryStore.getSnapshot().badge

  const isLoading =
    activeTab === 'overview'
      ? overviewState.loading
      : activeTab === 'sessions'
        ? sessionsState.loading
        : settingsState.loading

  const activeCount = overviewState.data?.runtimes.length ?? sessionsState.data?.runtimes.length ?? 0

  return (
    <div className="dcm-root" data-testid="colab-manager-panel" data-plugin-id="dsh-colab-manager">
      {/* Section 1: Top Toolbar */}
      <div className="dcm-toolbar">
        <div className="dcm-toolbar-left">
          <GpuChipIcon size={18} />
          <span className="dcm-toolbar-title">{t('plugin.name')}</span>
          <span className="dcm-tag" data-testid="toolbar-connection-status">
            <span className={`dcm-dot dcm-dot-${badgeKind}`} />
            {t(`status.${badgeKind}` as LocaleKey)}
          </span>
        </div>

        <div className="dcm-toolbar-actions">
          <button
            type="button"
            className="dcm-btn"
            disabled={isLoading}
            data-testid="toolbar-refresh-btn"
            onClick={() => void loadTab(activeTab, true)}
          >
            <RefreshIcon />
            {isLoading ? t('toolbar.refreshing') : t('toolbar.refresh')}
          </button>
          <button
            type="button"
            className="dcm-btn dcm-btn-ghost"
            aria-label={t('toolbar.settings')}
            data-testid="toolbar-settings-btn"
            onClick={() => setActiveTab((prev) => (prev === 'settings' ? 'overview' : 'settings'))}
          >
            <SettingsIcon />
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="dcm-tabs" role="tablist" aria-label={t('plugin.name')}>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'overview'}
          className="dcm-tab"
          data-testid="tab-overview"
          onClick={() => setActiveTab('overview')}
        >
          {t('tabs.overview')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'sessions'}
          className="dcm-tab"
          data-testid="tab-sessions"
          onClick={() => setActiveTab('sessions')}
        >
          {t('tabs.sessions')}
          {activeCount > 0 && <span className="dcm-tab-pill">{activeCount}</span>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'settings'}
          className="dcm-tab"
          data-testid="tab-settings"
          onClick={() => setActiveTab('settings')}
        >
          {t('tabs.settings')}
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="dcm-body" ref={bodyRef}>
        {banner && (
          <div className={`dcm-banner dcm-banner-${banner.kind}`} data-testid="action-banner">
            <span>{banner.text}</span>
            <button
              type="button"
              className="dcm-btn dcm-btn-ghost"
              style={{ height: 20, padding: '0 4px' }}
              aria-label="close"
              onClick={() => setBanner(null)}
            >
              ×
            </button>
          </div>
        )}

        {actionDiagnostic && (
          <DiagnosticCard
            error={actionDiagnostic}
            t={t}
            onRetry={() => {
              setActionDiagnostic(null)
              void loadTab(activeTab, true)
            }}
          />
        )}

        {/* Tab 1: Overview & GPU List */}
        {activeTab === 'overview' && (
          overviewState.loading && !overviewState.data ? (
            <div className="dcm-empty" data-testid="overview-loading">{t('state.loading')}</div>
          ) : overviewState.error && !overviewState.data ? (
            <DiagnosticCard error={overviewState.error} t={t} onRetry={() => void loadTab('overview', true)} />
          ) : overviewState.errorMessage && !overviewState.data ? (
            <div className="dcm-empty">
              <div>{overviewState.errorMessage}</div>
              <button type="button" className="dcm-btn dcm-btn-primary" onClick={() => void loadTab('overview', true)}>
                {t('state.retry')}
              </button>
            </div>
          ) : overviewState.data ? (
            <OverviewView
              data={overviewState.data}
              localeCode={localeCode}
              metrics={metrics}
              metricsLoading={metricsLoading}
              busy={mutationBusy}
              t={t}
              onRefresh={() => void loadTab('overview', true)}
              onLogin={() => void handleLogin()}
              onSignOut={() => void handleSignOut()}
              onOpenSettings={() => setActiveTab('settings')}
              onOpenUrl={openUrl}
              onRequestCreate={(accelerator, highMem) => setModal({ kind: 'create', accelerator, highMem })}
              onRequestSwitch={(accelerator, highMem) => {
                if (overviewState.data?.activeRuntime) {
                  setModal({ kind: 'switch', current: overviewState.data.activeRuntime, accelerator, highMem })
                } else {
                  setModal({ kind: 'create', accelerator, highMem })
                }
              }}
              onConnectExisting={(target) =>
                void runMutation(async (signal) => {
                  const res = await apiConnectRuntime(target, signal)
                  applyActionOverview(res.overview, res.message, res.warning)
                })
              }
              onDisconnect={() =>
                void runMutation(async (signal) => {
                  const res = await apiDisconnectRuntime(signal)
                  applyActionOverview(res.overview, res.message, res.warning)
                })
              }
              onReconnect={(target) =>
                void runMutation(async (signal) => {
                  const res = await apiReconnectRuntime(target, signal)
                  applyActionOverview(res.overview, res.message, res.warning)
                })
              }
              onRequestTerminate={(runtime) => setModal({ kind: 'terminate', runtime })}
              onSampleMetrics={(sessionName) => void handleSampleMetrics(sessionName)}
              onRestartKernel={(sessionName) =>
                void runMutation(async (signal) => {
                  const res = await apiRestartKernel(sessionName, signal)
                  applyActionOverview(res.overview, res.message)
                })
              }
              onProbeAvailability={(targets) =>
                void apiProbeAvailability(targets)
                  .then((res) => {
                    setOverviewState((prev) => prev.data ? { ...prev, data: { ...prev.data, availabilityProbe: res.state } } : prev)
                    setBanner({
                      kind: res.started ? 'info' : 'warn',
                      text: res.started
                        ? `已开始检测 GPU 可用性（目标：${(targets && targets.length > 0 ? targets : overviewState.data?.settings.availabilityProbe.targets ?? []).join(' / ')}），请稍候…`
                        : '已有可用性检测任务正在运行中',
                    })
                  })
                  .catch((err) => {
                    setBanner({ kind: 'error', text: err instanceof Error ? err.message : String(err) })
                  })
              }
              onStopProbe={() =>
                void apiStopAvailabilityProbe()
                  .then((res) => {
                    setOverviewState((prev) => prev.data ? { ...prev, data: { ...prev.data, availabilityProbe: res.state } } : prev)
                    setBanner({ kind: 'info', text: '已停止可用性检测' })
                  })
                  .catch(() => {})
              }
              onStartWaitlist={(input) =>
                void runMutation(async (signal) => {
                  const res = await apiStartWaitlist(input, signal)
                  applyActionOverview(res.overview, res.message, res.warning)
                })
              }
              onStopWaitlist={() =>
                void runMutation(async (signal) => {
                  const res = await apiStopWaitlist(signal)
                  applyActionOverview(res.overview, res.message, res.warning)
                })
              }
              onAcknowledgeWaitlist={() =>
                void runMutation(async (signal) => {
                  const res = await apiAcknowledgeWaitlist(signal)
                  applyActionOverview(res.overview, res.message, res.warning)
                })
              }
              onReleaseWaitlist={() =>
                void runMutation(async (signal) => {
                  const res = await apiReleaseWaitlist(signal)
                  applyActionOverview(res.overview, res.message, res.warning)
                })
              }
            />
          ) : null
        )}

        {/* Tab 2: Sessions & 8-Layer Diagnostics */}
        {activeTab === 'sessions' && (
          sessionsState.loading && !sessionsState.data ? (
            <div className="dcm-empty">{t('state.loading')}</div>
          ) : sessionsState.error && !sessionsState.data ? (
            <DiagnosticCard error={sessionsState.error} t={t} onRetry={() => void loadTab('sessions', true)} />
          ) : sessionsState.data ? (
            <SessionsDiagnosticsView
              data={sessionsState.data}
              busy={mutationBusy}
              t={t}
              onConnect={(target) =>
                void runMutation(async () => {
                  const res = await apiConnectRuntime(target)
                  applyActionOverview(res.overview, res.message, res.warning)
                })
              }
              onDisconnect={() =>
                void runMutation(async () => {
                  const res = await apiDisconnectRuntime()
                  applyActionOverview(res.overview, res.message, res.warning)
                })
              }
              onRequestTerminate={(runtime) => setModal({ kind: 'terminate', runtime })}
              onRestartKernel={(sessionName) =>
                void runMutation(async () => {
                  const res = await apiRestartKernel(sessionName)
                  applyActionOverview(res.overview, res.message)
                })
              }
              onOpenUrl={openUrl}
              onClearDiagnostics={() =>
                void runMutation(async () => {
                  await apiClearDiagnostics()
                  await loadTab('sessions', true)
                })
              }
              onRefresh={() => void loadTab('sessions', true)}
            />
          ) : null
        )}

        {/* Tab 3: Settings */}
        {activeTab === 'settings' && (
          settingsState.loading && !settingsState.data ? (
            <div className="dcm-empty">{t('state.loading')}</div>
          ) : settingsState.data ? (
            <SettingsView
              settings={settingsState.data}
              pluginVersion={overviewState.data?.pluginVersion ?? '0.2.0'}
              busy={mutationBusy}
              t={t}
              onSave={async (patch) => {
                await runMutation(async () => {
                  const updated = await apiUpdateSettings(patch)
                  setSettingsState({ loading: false, error: null, errorMessage: null, data: updated })
                  setLangOverride(updated.language)
                  props.summaryStore.updateSettingsVisibility(updated.showStatusBar, updated.language)
                  setBanner({ kind: 'success', text: t('settings.saved') })
                })
              }}
              onReset={async () => {
                await runMutation(async () => {
                  const reset = await apiResetSettings()
                  setSettingsState({ loading: false, error: null, errorMessage: null, data: reset })
                  setLangOverride(reset.language)
                  props.summaryStore.updateSettingsVisibility(reset.showStatusBar, reset.language)
                  setBanner({ kind: 'info', text: t('settings.resetDefaults') })
                })
              }}
              onClearCache={async () => {
                await runMutation(async () => {
                  await apiClearCache()
                  setBanner({ kind: 'info', text: t('settings.clearCache') })
                })
              }}
              onClearDiagnostics={async () => {
                await runMutation(async () => {
                  await apiClearDiagnostics()
                  setBanner({ kind: 'info', text: t('settings.clearDiagnostics') })
                })
              }}
              onLogin={handleLogin}
              onSignOut={handleSignOut}
            />
          ) : null
        )}
      </div>

      {/* Confirmation Modals */}
      {modal?.kind === 'create' && (
        <CreateRuntimeModal
          accelerator={modal.accelerator}
          highMem={modal.highMem}
          busy={mutationBusy}
          t={t}
          onCancel={cancelModal}
          onConfirm={() => {
            const { accelerator, highMem } = modal
            void runMutation(async (signal) => {
              const res = await apiCreateRuntime({
                accelerator: accelerator.code,
                variant: accelerator.variant,
                highMem,
                confirmedCost: true,
              }, signal)
              setModal(null)
              applyActionOverview(res.overview, res.message, res.warning)
            })
          }}
        />
      )}

      {modal?.kind === 'terminate' && (
        <TerminateRuntimeModal
          runtime={modal.runtime}
          busy={mutationBusy}
          t={t}
          onCancel={cancelModal}
          onConfirm={() => {
            const target = modal.runtime.name ?? modal.runtime.endpoint
            void runMutation(async (signal) => {
              const res = await apiTerminateRuntime(target, true, signal)
              setModal(null)
              applyActionOverview(res.overview, res.message, res.warning)
            })
          }}
        />
      )}

      {modal?.kind === 'switch' && (
        <SwitchGpuModal
          currentRuntime={modal.current}
          targetAccelerator={modal.accelerator}
          highMem={modal.highMem}
          busy={mutationBusy}
          t={t}
          onCancel={cancelModal}
          onConfirm={(releasePrevious) => {
            const { current, accelerator, highMem } = modal
            void runMutation(async (signal) => {
              const res = await apiSwitchGpu({
                targetAccelerator: accelerator.code,
                variant: accelerator.variant,
                highMem,
                releasePreviousTarget: releasePrevious ? (current.name ?? current.endpoint) : null,
                confirmedRisk: true,
              }, signal)
              setModal(null)
              applyActionOverview(res.overview, res.message, res.warning)
            })
          }}
        />
      )}
    </div>
  )
}
