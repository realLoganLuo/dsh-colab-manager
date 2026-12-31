/**
 * Lightweight shared client summary store synchronizing:
 * - Right-sidebar guide entry card right-side connection status badge
 * - Right-sidebar tab chip title dot
 * - Bottom composer dock status bar pill (toggleable via settings)
 */
import { useEffect, useState } from 'react'
import { deriveConnectionBadge, type StatusBarBadgeKind } from '../shared/state-machine.js'
import type { OverviewResponse, WaitlistState } from '../shared/types.js'

const INITIAL_WAITLIST: WaitlistState = {
  status: 'idle',
  targets: [],
  intervalMinutes: 5,
  autoReleaseMinutes: 20,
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

export interface SharedClientSummary {
  readonly initialized: boolean
  readonly badge: StatusBarBadgeKind
  readonly activeGpu: string | null
  readonly activeSessionName: string | null
  readonly activeCount: number
  readonly balanceCu: number | null
  readonly burnRateHourly: number | null
  readonly connectedAtIso: string | null
  readonly fetchedAtIso: string | null
  readonly showStatusBar: boolean
  readonly languageOverride: 'auto' | 'zh-CN' | 'en-US'
  readonly isMock: boolean
  readonly lastErrorTitle: string | null
  readonly waitlist: WaitlistState
}

const INITIAL_SUMMARY: SharedClientSummary = {
  initialized: false,
  badge: 'disconnected',
  activeGpu: null,
  activeSessionName: null,
  activeCount: 0,
  balanceCu: null,
  burnRateHourly: null,
  connectedAtIso: null,
  fetchedAtIso: null,
  showStatusBar: true,
  languageOverride: 'auto',
  isMock: false,
  lastErrorTitle: null,
  waitlist: INITIAL_WAITLIST,
}

export function createSummaryStore() {
  let state: SharedClientSummary = INITIAL_SUMMARY
  const listeners = new Set<() => void>()

  const notify = () => {
    for (const fn of listeners) {
      try {
        fn()
      } catch {
        // ignore listener failure
      }
    }
  }

  return {
    getSnapshot(): SharedClientSummary {
      return state
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    updateFromOverview(overview: OverviewResponse): void {
      const badge = deriveConnectionBadge({
        authState: overview.account.authState,
        runtimeState: overview.runtimeState,
        hasAttachedRuntime: overview.activeRuntime !== null,
        hasError: overview.lastError !== null,
      })
      state = {
        initialized: true,
        badge,
        activeGpu: overview.activeRuntime?.hardwareLabel ?? null,
        activeSessionName: overview.activeRuntime?.name ?? overview.activeRuntime?.endpoint ?? null,
        activeCount: overview.runtimes.length,
        balanceCu: typeof overview.quota.currentBalance === 'number' ? overview.quota.currentBalance : null,
        burnRateHourly: typeof overview.quota.consumptionRateHourly === 'number' ? overview.quota.consumptionRateHourly : null,
        connectedAtIso: overview.activeRuntime?.clientConnectedAt ?? overview.activeRuntime?.startedAt ?? null,
        fetchedAtIso: overview.fetchedAt,
        showStatusBar: overview.settings.showStatusBar,
        languageOverride: overview.settings.language,
        isMock: overview.mode === 'mock',
        lastErrorTitle: overview.lastError?.title ?? null,
        waitlist: overview.waitlist ?? INITIAL_WAITLIST,
      }
      notify()
    },
    updateSettingsVisibility(showStatusBar: boolean, languageOverride: 'auto' | 'zh-CN' | 'en-US'): void {
      state = { ...state, showStatusBar, languageOverride }
      notify()
    },
    markError(title: string): void {
      state = {
        ...state,
        initialized: true,
        badge: 'error',
        lastErrorTitle: title,
      }
      notify()
    },
    reset(): void {
      state = INITIAL_SUMMARY
      listeners.clear()
    },
  }
}

export type SummaryStore = ReturnType<typeof createSummaryStore>

export function useSummaryStore(store: SummaryStore): SharedClientSummary {
  const [snap, setSnap] = useState<SharedClientSummary>(() => store.getSnapshot())
  useEffect(() => {
    setSnap(store.getSnapshot())
    return store.subscribe(() => {
      setSnap(store.getSnapshot())
    })
  }, [store])
  return snap
}
