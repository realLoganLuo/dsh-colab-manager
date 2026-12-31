/**
 * DSH Colab Manager (`dsh-colab-manager`) Client plugin entry.
 *
 * Official DSH integrations:
 * 1. `ctx.locale.register('dshColabManager', { zh, en })`
 * 2. `ctx.sidebarRightTabs.register({ id: 'dsh-colab-manager', kind: 'colab-manager', guide: [{ order: 40, ... }] })`
 *    -> Places **Colab 资源管理** directly below **浏览器** (`order: 30`) and above **更多工具**
 * 3. `sidebar.right.tab.guide.entry` (key: 'dsh-colab-manager')
 *    -> Native DSH guide card with linear GPU icon, title, subtitle, and right-aligned live connection status pill
 * 4. `sidebar.right.pane.tab` + `sidebar.right.pane.tab.title`
 *    -> Main panel body + live tab chip title with connection dot
 * 5. `conversation.input.dock` (official multi-plugin list slot, order: 60)
 *    -> Compact toggleable bottom status bar pill with hover summary & click-to-open-panel
 * 6. `ctx.shortcuts.register` (`colab.manager.open`) when shortcuts service is available
 */
import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { formatElapsedClock } from '../shared/estimator.js'
import {
  apiAcknowledgeWaitlist,
  apiGetOverview,
  apiReleaseWaitlist,
} from './api.js'
import { ColabManagerPanel, type TabInfoLike } from './ColabManagerPanel.js'
import { AlertIcon, GpuChipIcon } from './icons.js'
import { en, interpolateLocale, zh, type LocaleKey } from './locales.js'
import { createSummaryStore, useSummaryStore, type SummaryStore } from './store.js'
import { ensureStyles } from './styles.js'

export const name = 'dsh-colab-manager'

export const inject = ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs']

const PLUGIN_ID = 'dsh-colab-manager'
const TAB_KIND = 'colab-manager'
const LOCALE_NS = 'dshColabManager'

// Built-in right-sidebar guide orders in DSH 0.4.0:
// files=10, dsh-context=20, terminal=20, browser=30 -> 40 places Colab 资源管理 right below 浏览器!
const GUIDE_ORDER_BELOW_BROWSER = 40

interface ClientContextLike {
  effect(callback: () => void | (() => void), label?: string): void
  inject?(deps: readonly string[], callback: (ctx: ClientContextLike) => void | (() => void)): unknown
  locale: {
    register(namespace: string, dictionaries: Record<string, Record<string, string>>): () => void
    bind(namespace: string): (key: string, params?: Record<string, string | number>) => string
  }
  sidebarRight: {
    openTab(kind: string, options?: { readonly params?: Record<string, unknown> }): void
    commandTarget?(element: Element | null): unknown
    openTabFromTarget?(kind: string, target: unknown): void
  }
  sidebarRightTabs: {
    register(definition: {
      readonly id: string
      readonly kind: string
      readonly title: (address: string) => string
      readonly guide?: readonly {
        readonly id: string
        readonly order: number
        readonly title: () => string
        readonly description?: () => string
        readonly icon?: (props: { size?: number; className?: string }) => ReactNode
      }[]
    }): () => void
  }
  shortcuts?: {
    register(command: {
      readonly id: string
      readonly label: () => string
      readonly aliases?: readonly string[]
      readonly regions?: readonly string[]
      readonly modals?: readonly string[]
      readonly resolve: (input: { readonly target: Element | null }) =>
        | { readonly status: 'blocked'; readonly reason: string }
        | { readonly status: 'handled'; readonly run: () => void }
    }): () => void
  }
  slots: {
    inject(slotName: string, callback: () => () => void): () => void
    register(
      descriptor: {
        readonly name: string
        readonly id?: string
        readonly key?: string
        readonly order?: number
        readonly locale?: string
      },
      component: (props: Record<string, unknown>) => ReactNode,
    ): () => void
  }
}

function resolveText(
  hostT: (key: LocaleKey, params?: Record<string, string | number>) => string,
  langOverride: 'auto' | 'zh-CN' | 'en-US',
  key: LocaleKey,
  params?: Record<string, string | number>,
): string {
  if (langOverride === 'zh-CN') return interpolateLocale(zh[key], params)
  if (langOverride === 'en-US') return interpolateLocale(en[key], params)
  return interpolateLocale(hostT(key, params), params)
}

function GuideEntryCard(props: {
  readonly title: string
  readonly description?: string
  readonly kind: string
  readonly useTabInfo?: () => TabInfoLike & { readonly tab: { readonly actions?: { openTab?: (kind: string, opts?: Record<string, unknown>) => void; close?: () => void } } }
  readonly summaryStore: SummaryStore
  readonly hostT: (key: LocaleKey, params?: Record<string, string | number>) => string
}): ReactNode {
  const tabInfo = props.useTabInfo ? props.useTabInfo() : undefined
  const summary = useSummaryStore(props.summaryStore)

  const handleOpen = () => {
    const actions = tabInfo?.tab?.actions
    if (actions?.openTab) {
      actions.openTab(TAB_KIND, { replaceTab: true })
      actions.close?.()
    }
  }

  const statusLabel = summary.badge === 'connected' && summary.activeGpu
    ? `${resolveText(props.hostT, summary.languageOverride, 'status.connected')} · ${summary.activeGpu}`
    : resolveText(props.hostT, summary.languageOverride, `status.${summary.badge}` as LocaleKey)

  const subtitle = props.description ?? resolveText(props.hostT, summary.languageOverride, 'guide.description')

  return (
    <button
      type="button"
      className="dcm-guide-entry"
      data-sidebar-right-guide-entry={props.kind}
      data-testid="colab-guide-entry"
      aria-label={`${props.title} ${subtitle} ${statusLabel}`}
      onClick={handleOpen}
    >
      <span className="dcm-guide-icon">
        <GpuChipIcon size={26} />
      </span>
      <span className="dcm-guide-text">
        <span className="dcm-guide-title">{props.title}</span>
        <span className="dcm-guide-desc">{subtitle}</span>
      </span>
      <span className="dcm-guide-status" data-testid="colab-guide-status">
        <span className={`dcm-dot dcm-dot-${summary.badge}`} />
        <span>{statusLabel}</span>
      </span>
    </button>
  )
}

function formatCountdownClock(remainingSeconds: number): string {
  const safe = Math.max(0, Math.ceil(remainingSeconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

function isWaitlistActive(status: string): boolean {
  return status === 'waiting' || status === 'probing' || status === 'claimed'
}

function WaitlistClaimToast(props: {
  readonly summaryStore: SummaryStore
  readonly hostT: (key: LocaleKey, params?: Record<string, string | number>) => string
  readonly onOpenPanel: () => void
}): ReactNode {
  const summary = useSummaryStore(props.summaryStore)
  const waitlist = summary.waitlist
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [dismissedAutoReleaseKey, setDismissedAutoReleaseKey] = useState<string | null>(null)

  useEffect(() => {
    if (waitlist.status !== 'claimed' || !waitlist.autoReleaseAt) return
    setNowMs(Date.now())
    const timer = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [waitlist.status, waitlist.autoReleaseAt])

  useEffect(() => {
    if (waitlist.status !== 'claimed') {
      setActionError(null)
    }
  }, [waitlist.status])

  if (typeof document === 'undefined' || !document.body) return null

  const t = (key: LocaleKey, params?: Record<string, string | number>) =>
    resolveText(props.hostT, summary.languageOverride, key, params)

  if (waitlist.status === 'claimed') {
    const deadlineMs = waitlist.autoReleaseAt ? Date.parse(waitlist.autoReleaseAt) : Number.NaN
    const totalSeconds = Math.max(1, waitlist.autoReleaseMinutes * 60)
    const remainingSeconds = Number.isFinite(deadlineMs)
      ? Math.max(0, (deadlineMs - nowMs) / 1000)
      : totalSeconds
    const progressPercent = Math.max(0, Math.min(100, (remainingSeconds / totalSeconds) * 100))
    const countdown = formatCountdownClock(remainingSeconds)
    const gpuLabel = waitlist.claimedTarget ?? summary.activeGpu ?? 'GPU'
    const sessionLabel = waitlist.claimedSessionName ?? summary.activeSessionName ?? ''

    const handleUseNow = () => {
      if (busy) return
      setBusy(true)
      setActionError(null)
      void apiAcknowledgeWaitlist()
        .then((res) => {
          props.summaryStore.updateFromOverview(res.overview)
          props.onOpenPanel()
        })
        .catch((err) => {
          setActionError(err instanceof Error ? err.message : String(err))
        })
        .finally(() => setBusy(false))
    }

    const handleReleaseNow = () => {
      if (busy) return
      setBusy(true)
      setActionError(null)
      void apiReleaseWaitlist()
        .then((res) => {
          props.summaryStore.updateFromOverview(res.overview)
        })
        .catch((err) => {
          setActionError(err instanceof Error ? err.message : String(err))
        })
        .finally(() => setBusy(false))
    }

    return createPortal(
      <div
        className="dcm-toast dcm-toast-claimed"
        role="alertdialog"
        aria-live="assertive"
        data-testid="waitlist-claim-toast"
      >
        <div className="dcm-toast-head">
          <div className="dcm-toast-title">
            <span className="dcm-dot dcm-dot-connected" />
            <span>{t('waitlist.status.claimed')}</span>
          </div>
          <span className="dcm-tag dcm-tag-success">{countdown}</span>
        </div>

        <div className="dcm-toast-meta">
          {t('waitlist.claimedMeta', { gpu: gpuLabel, session: sessionLabel || '-' })}
        </div>

        <p className="dcm-toast-urgent">
          {t('waitlist.claimedHeadline', { countdown })}
        </p>

        <div className="dcm-progress-track">
          <div
            className={`dcm-progress-fill ${progressPercent < 20 ? 'dcm-progress-fill-warn' : 'dcm-progress-fill-success'}`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {actionError && (
          <div className="dcm-banner dcm-banner-error">
            <span>{actionError}</span>
          </div>
        )}

        <div className="dcm-toast-actions">
          <button
            type="button"
            className="dcm-btn dcm-btn-primary"
            disabled={busy}
            data-testid="waitlist-toast-use-btn"
            onClick={handleUseNow}
          >
            {t('waitlist.useNowBtn')}
          </button>
          <button
            type="button"
            className="dcm-btn dcm-btn-danger"
            disabled={busy}
            data-testid="waitlist-toast-release-btn"
            onClick={handleReleaseNow}
          >
            {t('waitlist.releaseNowBtn')}
          </button>
        </div>
      </div>,
      document.body,
    )
  }

  if (waitlist.status === 'auto_released') {
    const noticeKey = `${waitlist.claimedAt ?? ''}:${waitlist.lastMessage ?? ''}`
    if (dismissedAutoReleaseKey === noticeKey) return null
    return createPortal(
      <div
        className="dcm-toast dcm-toast-auto-released"
        role="status"
        data-testid="waitlist-auto-released-toast"
      >
        <div className="dcm-toast-head">
          <div className="dcm-toast-title">
            <AlertIcon size={14} />
            <span>{t('waitlist.autoReleasedTitle')}</span>
          </div>
          <button
            type="button"
            className="dcm-btn dcm-btn-ghost"
            style={{ height: 22, padding: '0 6px' }}
            data-testid="waitlist-auto-released-dismiss-btn"
            onClick={() => setDismissedAutoReleaseKey(noticeKey)}
          >
            {t('waitlist.dismissBtn')}
          </button>
        </div>
        <div className="dcm-toast-meta">{waitlist.lastMessage}</div>
      </div>,
      document.body,
    )
  }

  return null
}

function BottomStatusPill(props: {
  readonly summaryStore: SummaryStore
  readonly hostT: (key: LocaleKey, params?: Record<string, string | number>) => string
  readonly onOpenPanel: () => void
}): ReactNode {
  const summary = useSummaryStore(props.summaryStore)
  const [tick, setTick] = useState(0)

  // Tick elapsed clock once per second ONLY while connected and pill is visible.
  useEffect(() => {
    if (!summary.showStatusBar || summary.badge !== 'connected' || !summary.connectedAtIso) return
    const timer = setInterval(() => setTick((v) => v + 1), 1000)
    return () => clearInterval(timer)
  }, [summary.showStatusBar, summary.badge, summary.connectedAtIso])

  const toast = (
    <WaitlistClaimToast
      summaryStore={props.summaryStore}
      hostT={props.hostT}
      onOpenPanel={props.onOpenPanel}
    />
  )

  if (!summary.showStatusBar) return toast

  const t = (key: LocaleKey) => resolveText(props.hostT, summary.languageOverride, key)
  void tick

  let label: string
  if (summary.badge === 'connected' && summary.activeGpu) {
    const elapsedSec = summary.connectedAtIso
      ? Math.max(0, Math.round((Date.now() - Date.parse(summary.connectedAtIso)) / 1000))
      : null
    const parts = [summary.activeGpu]
    if (elapsedSec !== null) parts.push(formatElapsedClock(elapsedSec))
    if (summary.balanceCu !== null) parts.push(`${summary.balanceCu.toFixed(1)} CU`)
    label = parts.join(' · ')
  } else {
    label = `${t('statusbar.prefix')} · ${t(`status.${summary.badge}` as LocaleKey)}`
  }

  const tooltipLines = [
    `GPU: ${summary.activeGpu ?? t('status.disconnected')}`,
    `Compute Units: ${summary.balanceCu !== null ? `${summary.balanceCu.toFixed(2)} CU` : t('provenance.unavailable')}`,
    `Rate: ${summary.burnRateHourly !== null ? `${summary.burnRateHourly.toFixed(2)} CU/h` : t('provenance.unavailable')}`,
    summary.fetchedAtIso ? `Updated: ${new Date(summary.fetchedAtIso).toLocaleTimeString()}` : '',
    summary.lastErrorTitle ? `Error: ${summary.lastErrorTitle}` : '',
  ].filter(Boolean).join('\n')

  return (
    <>
      <button
        type="button"
        className="dcm-dock-pill"
        data-testid="colab-status-pill"
        title={tooltipLines}
        onClick={props.onOpenPanel}
      >
        <span className={`dcm-dot dcm-dot-${summary.badge}`} />
        <span>{label}</span>
      </button>
      {toast}
    </>
  )
}

export function apply(ctx: ClientContextLike): void {
  ctx.effect(() => ensureStyles(), 'dsh-colab-manager: styles')
  ctx.effect(() => ctx.locale.register(LOCALE_NS, { zh, en }), 'dsh-colab-manager: locale')

  const boundT = ctx.locale.bind(LOCALE_NS)
  const hostT = (key: LocaleKey, params?: Record<string, string | number>) => boundT(key, params)
  const summaryStore = createSummaryStore()

  // Perform one lightweight, non-blocking initial summary sync so the guide card & status pill
  // reflect real connection status without hammering Google APIs.
  const initAbort = new AbortController()
  void apiGetOverview(false, initAbort.signal)
    .then((ov) => {
      if (!initAbort.signal.aborted) summaryStore.updateFromOverview(ov)
    })
    .catch(() => {
      // Non-fatal: panel will surface full diagnostics when opened
    })

  // Lightweight 5-second background sync ONLY while waitlist is active ('waiting' | 'probing' | 'claimed')
  // so the global top-right popup appears promptly even when the right sidebar is closed.
  let waitlistSyncTimer: ReturnType<typeof setInterval> | null = null
  let waitlistSyncInflight = false
  let prevWaitlistStatus = summaryStore.getSnapshot().waitlist.status

  const stopWaitlistSync = () => {
    if (waitlistSyncTimer) {
      clearInterval(waitlistSyncTimer)
      waitlistSyncTimer = null
    }
  }

  const syncWaitlistLoop = () => {
    const snap = summaryStore.getSnapshot()
    const currentStatus = snap.waitlist.status

    if (prevWaitlistStatus !== 'claimed' && currentStatus === 'claimed') {
      try {
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          const title = resolveText(hostT, snap.languageOverride, 'waitlist.notifTitle')
          const body = resolveText(hostT, snap.languageOverride, 'waitlist.notifBody', {
            gpu: snap.waitlist.claimedTarget ?? snap.activeGpu ?? 'GPU',
            session: snap.waitlist.claimedSessionName ?? snap.activeSessionName ?? '',
            min: snap.waitlist.autoReleaseMinutes,
          })
          new Notification(title, { body })
        }
      } catch {
        // Notification API optional; never block UI
      }
    }
    prevWaitlistStatus = currentStatus

    if (isWaitlistActive(currentStatus)) {
      if (!waitlistSyncTimer) {
        waitlistSyncTimer = setInterval(() => {
          if (initAbort.signal.aborted || waitlistSyncInflight) return
          waitlistSyncInflight = true
          void apiGetOverview(false, initAbort.signal)
            .then((ov) => {
              if (!initAbort.signal.aborted) summaryStore.updateFromOverview(ov)
            })
            .catch(() => {
              // Non-fatal background sync error
            })
            .finally(() => {
              waitlistSyncInflight = false
            })
        }, 5000)
      }
    } else {
      stopWaitlistSync()
    }
  }

  const unsubWaitlistWatch = summaryStore.subscribe(syncWaitlistLoop)

  ctx.effect(() => () => {
    initAbort.abort()
    stopWaitlistSync()
    unsubWaitlistWatch()
    summaryStore.reset()
  }, 'dsh-colab-manager: summary store')

  // Register Right-Sidebar Tab Type (guide order = 40 -> directly below Browser=30 and above More Tools)
  ctx.effect(
    () =>
      ctx.sidebarRightTabs.register({
        id: PLUGIN_ID,
        kind: TAB_KIND,
        title: () => hostT('tab.title'),
        guide: [
          {
            id: TAB_KIND,
            order: GUIDE_ORDER_BELOW_BROWSER,
            title: () => hostT('guide.title'),
            description: () => hostT('guide.description'),
            icon: GpuChipIcon,
          },
        ],
      }),
    'dsh-colab-manager: right-sidebar tab definition',
  )

  // Custom Guide Card (icon + title + subtitle + right-side live connection status badge)
  ctx.effect(
    () =>
      ctx.slots.inject('sidebar.right.tab.guide.entry', () =>
        ctx.slots.register(
          {
            name: 'sidebar.right.tab.guide.entry',
            key: PLUGIN_ID,
            locale: LOCALE_NS,
          },
          (rawProps) => (
            <GuideEntryCard
              title={typeof rawProps.title === 'string' ? rawProps.title : hostT('guide.title')}
              description={typeof rawProps.description === 'string' ? rawProps.description : undefined}
              kind={typeof rawProps.kind === 'string' ? rawProps.kind : TAB_KIND}
              useTabInfo={rawProps.useTabInfo as (() => TabInfoLike) | undefined}
              summaryStore={summaryStore}
              hostT={hostT}
            />
          ),
        ),
      ),
    'dsh-colab-manager: custom guide entry card',
  )

  // Tab Body Slot
  ctx.effect(
    () =>
      ctx.slots.inject('sidebar.right.pane.tab', () =>
        ctx.slots.register(
          {
            name: 'sidebar.right.pane.tab',
            key: PLUGIN_ID,
            locale: LOCALE_NS,
          },
          (rawProps) => (
            <ColabManagerPanel
              useTabInfo={rawProps.useTabInfo as (() => TabInfoLike) | undefined}
              hostT={(key, params) => {
                const slotT = rawProps.t as ((k: string, p?: Record<string, string | number>) => string) | undefined
                return slotT ? slotT(key, params) : hostT(key, params)
              }}
              summaryStore={summaryStore}
              openBrowserUrl={(url) => ctx.sidebarRight.openTab('browser', { params: { url } })}
            />
          ),
        ),
      ),
    'dsh-colab-manager: tab body slot',
  )

  // Live Tab Chip Title Slot
  ctx.effect(
    () =>
      ctx.slots.inject('sidebar.right.pane.tab.title', () =>
        ctx.slots.register(
          {
            name: 'sidebar.right.pane.tab.title',
            key: PLUGIN_ID,
            locale: LOCALE_NS,
          },
          (rawProps) => {
            const useTabInfo = rawProps.useTabInfo as (() => TabInfoLike) | undefined
            const tabInfo = useTabInfo ? useTabInfo() : undefined
            const summary = useSummaryStore(summaryStore)
            return (
              <span className="dcm-tab-title-wrap">
                <GpuChipIcon size={14} />
                <span>{tabInfo?.tab?.title ?? hostT('tab.title')}</span>
                <span className={`dcm-dot dcm-dot-${summary.badge}`} />
              </span>
            )
          },
        ),
      ),
    'dsh-colab-manager: tab title slot',
  )

  // Bottom Status Bar Pill in official multi-plugin `conversation.input.dock` slot
  ctx.effect(
    () =>
      ctx.slots.inject('conversation.input.dock', () =>
        ctx.slots.register(
          {
            name: 'conversation.input.dock',
            id: 'colab-manager-status',
            order: 60,
            locale: LOCALE_NS,
          },
          () => (
            <BottomStatusPill
              summaryStore={summaryStore}
              hostT={hostT}
              onOpenPanel={() => ctx.sidebarRight.openTab(TAB_KIND)}
            />
          ),
        ),
      ),
    'dsh-colab-manager: bottom status bar pill',
  )

  // Optional shortcut registration when `shortcuts` service is present
  ctx.inject?.(['shortcuts'], (scopedCtx) => {
    const shortcuts = scopedCtx.shortcuts
    if (!shortcuts?.register) return
    scopedCtx.effect(
      () =>
        shortcuts.register({
          id: 'colab.manager.open',
          label: () => hostT('shortcut.open'),
          aliases: ['colab', 'gpu', 'colab manager'],
          regions: ['page', 'editable', 'terminal'],
          modals: [],
          resolve: ({ target }) => {
            const resolved = ctx.sidebarRight.commandTarget?.(target)
            if (resolved === undefined) {
              return { status: 'blocked', reason: hostT('shortcut.noSession') }
            }
            return {
              status: 'handled',
              run: () => {
                if (ctx.sidebarRight.openTabFromTarget) {
                  ctx.sidebarRight.openTabFromTarget(TAB_KIND, resolved)
                } else {
                  ctx.sidebarRight.openTab(TAB_KIND)
                }
              },
            }
          },
        }),
      'dsh-colab-manager: shortcut',
    )
  })
}
