/**
 * Compute Units remaining-time estimation, quota progress calculation, and hardware catalog.
 *
 * Truthfulness rules:
 * - Google Colab uses dynamic CU/hr rates; reference rates below are ONLY clearly labeled
 *   local approximations when no live rate or user-provided rate exists.
 * - Unknown / zero / NaN inputs NEVER silently coerce into fake positive durations or fake 0s.
 * - Progress bar percentages are ONLY computed when cycle grant and cycle used share the same scope.
 */
import type { DataProvenance } from './types.js'

export interface GpuCatalogEntry {
  readonly code: string
  readonly displayName: string
  readonly architecture: string | null
  readonly vramLabel: string
  readonly variant: 'GPU' | 'TPU' | 'CPU'
  readonly highMemOnly: boolean
  /** Community-observed rough CU/hr range midpoint for idle reference ONLY. */
  readonly referenceCuPerHour: number | null
  readonly referenceRateRange: string | null
}

export const GPU_CATALOG: Readonly<Record<string, GpuCatalogEntry>> = {
  H100: {
    code: 'H100',
    displayName: 'NVIDIA H100',
    architecture: 'Hopper',
    vramLabel: '80 GB HBM3',
    variant: 'GPU',
    highMemOnly: false,
    referenceCuPerHour: 18.0,
    referenceRateRange: '~15–20 CU/h',
  },
  G4: {
    code: 'G4',
    displayName: 'NVIDIA RTX PRO 6000 (G4)',
    architecture: 'Blackwell',
    vramLabel: '96 GB GDDR7',
    variant: 'GPU',
    highMemOnly: false,
    referenceCuPerHour: 8.7,
    referenceRateRange: '~8–10 CU/h',
  },
  A100: {
    code: 'A100',
    displayName: 'NVIDIA A100',
    architecture: 'Ampere',
    vramLabel: '40 / 80 GB HBM2e',
    variant: 'GPU',
    highMemOnly: false,
    referenceCuPerHour: 6.8,
    referenceRateRange: '~5.4–8.5 CU/h',
  },
  L4: {
    code: 'L4',
    displayName: 'NVIDIA L4',
    architecture: 'Ada Lovelace',
    vramLabel: '24 GB GDDR6',
    variant: 'GPU',
    highMemOnly: true,
    referenceCuPerHour: 2.0,
    referenceRateRange: '~1.7–2.4 CU/h',
  },
  T4: {
    code: 'T4',
    displayName: 'NVIDIA Tesla T4',
    architecture: 'Turing',
    vramLabel: '16 GB GDDR6',
    variant: 'GPU',
    highMemOnly: false,
    referenceCuPerHour: 1.3,
    referenceRateRange: '~1.2–1.7 CU/h',
  },
  V6E1: {
    code: 'V6E1',
    displayName: 'Cloud TPU v6e-1',
    architecture: 'Trillium',
    vramLabel: 'TPU v6e',
    variant: 'TPU',
    highMemOnly: true,
    referenceCuPerHour: null,
    referenceRateRange: null,
  },
  V5E1: {
    code: 'V5E1',
    displayName: 'Cloud TPU v5e-1',
    architecture: 'v5e',
    vramLabel: 'TPU v5e',
    variant: 'TPU',
    highMemOnly: true,
    referenceCuPerHour: null,
    referenceRateRange: null,
  },
  CPU: {
    code: 'CPU',
    displayName: 'Standard CPU',
    architecture: null,
    vramLabel: 'System RAM',
    variant: 'CPU',
    highMemOnly: false,
    referenceCuPerHour: 0.1,
    referenceRateRange: '~0.07–0.24 CU/h',
  },
}

export function getGpuCatalogEntry(code: string): GpuCatalogEntry {
  const upper = code.trim().toUpperCase()
  const known = GPU_CATALOG[upper]
  if (known) return known
  return {
    code: upper,
    displayName: upper,
    architecture: null,
    vramLabel: '未知显存',
    variant: upper.startsWith('V') ? 'TPU' : upper === 'CPU' ? 'CPU' : 'GPU',
    highMemOnly: false,
    referenceCuPerHour: null,
    referenceRateRange: null,
  }
}

export interface RemainingTimeInput {
  readonly remainingCu: number | null | undefined
  readonly burnRatePerHour: number | null | undefined
  readonly rateProvenance?: DataProvenance
  readonly expiresAtIso?: string | null
  readonly nowMs?: number
}

export type RemainingTimeReason =
  | 'ok'
  | 'balance_unknown'
  | 'balance_zero'
  | 'rate_unknown'
  | 'rate_zero'
  | 'expired'

export interface RemainingTimeResult {
  readonly hours: number | null
  readonly cappedByExpiry: boolean
  readonly reason: RemainingTimeReason
  readonly provenance: DataProvenance
}

/**
 * Compute estimated remaining runtime hours:
 *   Estimated Hours = Remaining Compute Units / Compute Units Per Hour
 * Optional expiry cap applied when an authoritative `expiresAtIso` is provided.
 */
export function estimateRemainingHours(input: RemainingTimeInput): RemainingTimeResult {
  const { remainingCu, burnRatePerHour, expiresAtIso } = input
  const nowMs = input.nowMs ?? Date.now()
  const provenance = input.rateProvenance ?? 'local_estimate'

  if (remainingCu === null || remainingCu === undefined || !Number.isFinite(remainingCu)) {
    return { hours: null, cappedByExpiry: false, reason: 'balance_unknown', provenance: 'unavailable' }
  }
  if (remainingCu <= 0) {
    return { hours: 0, cappedByExpiry: false, reason: 'balance_zero', provenance }
  }
  if (burnRatePerHour === null || burnRatePerHour === undefined || !Number.isFinite(burnRatePerHour)) {
    return { hours: null, cappedByExpiry: false, reason: 'rate_unknown', provenance: 'unavailable' }
  }
  if (burnRatePerHour <= 0) {
    return { hours: null, cappedByExpiry: false, reason: 'rate_zero', provenance: 'unavailable' }
  }

  let hours = remainingCu / burnRatePerHour
  let cappedByExpiry = false

  if (expiresAtIso) {
    const expMs = Date.parse(expiresAtIso)
    if (Number.isFinite(expMs)) {
      const hoursUntilExpiry = (expMs - nowMs) / 3_600_000
      if (hoursUntilExpiry <= 0) {
        return { hours: 0, cappedByExpiry: true, reason: 'expired', provenance }
      }
      if (hoursUntilExpiry < hours) {
        hours = hoursUntilExpiry
        cappedByExpiry = true
      }
    }
  }

  return { hours, cappedByExpiry, reason: 'ok', provenance }
}

/** Format duration per spec: `预计 12 小时 35 分钟` / `预计 2 天 5 小时` / `当前无法估算`. */
export function formatEstimatedDuration(
  hours: number | null | undefined,
  locale: 'zh-CN' | 'en-US' = 'zh-CN',
): string {
  if (hours === null || hours === undefined || !Number.isFinite(hours) || hours < 0) {
    return locale === 'en-US' ? 'Unable to estimate' : '当前无法估算'
  }
  if (hours === 0) {
    return locale === 'en-US' ? '0 minutes' : '0 分钟'
  }

  const totalMinutes = Math.round(hours * 60)
  if (totalMinutes >= 24 * 60) {
    const days = Math.floor(totalMinutes / (24 * 60))
    const remHours = Math.floor((totalMinutes % (24 * 60)) / 60)
    if (locale === 'en-US') {
      return remHours > 0 ? `Est. ${days}d ${remHours}h` : `Est. ${days}d`
    }
    return remHours > 0 ? `预计 ${days} 天 ${remHours} 小时` : `预计 ${days} 天`
  }

  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60
  if (locale === 'en-US') {
    if (h === 0) return `Est. ${m}m`
    if (m === 0) return `Est. ${h}h`
    return `Est. ${h}h ${m}m`
  }
  if (h === 0) return `预计 ${m} 分钟`
  if (m === 0) return `预计 ${h} 小时`
  return `预计 ${h} 小时 ${m} 分钟`
}

/** Format compact HH:MM:SS runtime duration for status bar & active runtime panel. */
export function formatElapsedClock(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return '—'
  }
  const s = Math.floor(seconds)
  const hrs = Math.floor(s / 3600)
  const mins = Math.floor((s % 3600) / 60)
  const secs = s % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`
}

/**
 * Only return a percentage progress bar value when both cycle grant and cycle used are
 * valid numbers from the same accounting scope (Section 6.2 rule).
 */
export function calculateQuotaProgress(params: {
  readonly cycleGrantCu: number | null | undefined
  readonly cycleUsedCu: number | null | undefined
  readonly sameScope: boolean
}): { readonly valid: boolean; readonly remainingPercent: number | null } {
  const { cycleGrantCu, cycleUsedCu, sameScope } = params
  if (
    !sameScope
    || cycleGrantCu === null
    || cycleGrantCu === undefined
    || !Number.isFinite(cycleGrantCu)
    || cycleGrantCu <= 0
    || cycleUsedCu === null
    || cycleUsedCu === undefined
    || !Number.isFinite(cycleUsedCu)
    || cycleUsedCu < 0
  ) {
    return { valid: false, remainingPercent: null }
  }
  const remaining = Math.max(0, cycleGrantCu - cycleUsedCu)
  const pct = Math.min(100, Math.max(0, (remaining / cycleGrantCu) * 100))
  return { valid: true, remainingPercent: Math.round(pct * 10) / 10 }
}

/** Sum active consumption rates across multiple concurrent runtimes. */
export function sumBurnRates(rates: readonly (number | null | undefined)[]): number | null {
  let seenValid = false
  let total = 0
  for (const r of rates) {
    if (typeof r === 'number' && Number.isFinite(r) && r >= 0) {
      seenValid = true
      total += r
    }
  }
  return seenValid ? Math.round(total * 100) / 100 : null
}
