/**
 * Overview & GPU Resources View (Sections 5.3, 6.1–6.6):
 * - Onboarding banner when CLI missing or unauthenticated
 * - Account & Compute Units quota card with honest provenance badges & conditional progress bar
 * - Active Runtime & Read-Only GPU Monitoring panel (VRAM / GPU util / Temp / CPU / RAM / Disk / Uptime)
 * - Eligible GPU / TPU / CPU Resource list with Connect / Create / Switch actions
 */
import { useEffect, useState, type ReactNode } from 'react'
import {
  estimateRemainingHours,
  formatElapsedClock,
  formatEstimatedDuration,
} from '../../shared/estimator.js'
import type {
  AcceleratorResource,
  DataProvenance,
  GpuAvailabilityState,
  GpuMetricsSnapshot,
  GpuProbeRecord,
  OverviewResponse,
  RuntimeSession,
  StartWaitlistInput,
  WaitlistStatus,
} from '../../shared/types.js'
import { formatOwnNumber, formatOwnText, MISSING_FIELD_LABEL, readOwnField } from '../field-display.js'
import { ExternalLinkIcon, RefreshIcon } from '../icons.js'
import type { LocaleKey } from '../locales.js'
import { DiagnosticCard } from './DiagnosticCard.js'
import type { Translate } from './Dialogs.js'

const OFFICIAL_COLAB_URL = 'https://colab.research.google.com/'

function provenanceTagClass(p: DataProvenance): string {
  switch (p) {
    case 'official_live':
      return 'dcm-tag dcm-tag-success'
    case 'runtime_sampled':
      return 'dcm-tag dcm-tag-info'
    case 'manual_input':
      return 'dcm-tag dcm-tag-warn'
    default:
      return 'dcm-tag'
  }
}

function gpuStateTagClass(state: GpuAvailabilityState): string {
  switch (state) {
    case 'CONNECTED':
    case 'IN_USE':
    case 'AVAILABLE':
      return 'dcm-tag dcm-tag-success'
    case 'CONNECTABLE':
    case 'ELIGIBLE':
      return 'dcm-tag dcm-tag-info'
    case 'ALLOCATING':
    case 'INITIALIZING':
    case 'NO_CAPACITY':
    case 'INSUFFICIENT_QUOTA':
      return 'dcm-tag dcm-tag-warn'
    case 'NO_PERMISSION':
    case 'UNAVAILABLE':
      return 'dcm-tag dcm-tag-danger'
    default:
      return 'dcm-tag'
  }
}

function formatProbeTime(iso: string): string {
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime())) return ''
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function probeTagClass(status: GpuProbeRecord['status']): string {
  if (status === 'available') return 'dcm-tag dcm-tag-success'
  if (status === 'no_capacity') return 'dcm-tag dcm-tag-warn'
  return 'dcm-tag dcm-tag-danger'
}

const WAITLIST_TARGET_OPTIONS: ReadonlyArray<{ readonly key: string; readonly labelKey: LocaleKey }> = [
  { key: 'G4', labelKey: 'waitlist.targetG4' },
  { key: 'A100:hm', labelKey: 'waitlist.targetA100Hm' },
  { key: 'A100', labelKey: 'waitlist.targetA100Std' },
  { key: 'H100', labelKey: 'waitlist.targetH100' },
  { key: 'L4', labelKey: 'waitlist.targetL4' },
  { key: 'T4', labelKey: 'waitlist.targetT4' },
]

function waitlistStatusTagClass(status: WaitlistStatus): string {
  switch (status) {
    case 'claimed':
    case 'acknowledged':
      return 'dcm-tag dcm-tag-success'
    case 'waiting':
    case 'probing':
      return 'dcm-tag dcm-tag-info'
    case 'auto_released':
      return 'dcm-tag dcm-tag-warn'
    case 'error':
      return 'dcm-tag dcm-tag-danger'
    default:
      return 'dcm-tag'
  }
}

function formatCountdownClock(remainingSeconds: number): string {
  const safe = Math.max(0, Math.ceil(remainingSeconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export function OverviewView(props: {
  readonly data: OverviewResponse
  readonly localeCode: 'zh-CN' | 'en-US'
  readonly metrics: GpuMetricsSnapshot | null
  readonly metricsLoading: boolean
  readonly busy: boolean
  readonly t: Translate
  readonly onRefresh: () => void
  readonly onLogin: () => void
  readonly onSignOut: () => void
  readonly onOpenSettings: () => void
  readonly onOpenUrl: (url: string) => void
  readonly onRequestCreate: (accel: AcceleratorResource, highMem: boolean) => void
  readonly onRequestSwitch: (accel: AcceleratorResource, highMem: boolean) => void
  readonly onConnectExisting: (target: string) => void
  readonly onDisconnect: () => void
  readonly onReconnect: (target?: string) => void
  readonly onRequestTerminate: (runtime: RuntimeSession) => void
  readonly onSampleMetrics: (sessionName: string) => void
  readonly onRestartKernel: (sessionName: string) => void
  readonly onProbeAvailability: (targets?: readonly string[]) => void
  readonly onStopProbe: () => void
  readonly onStartWaitlist: (input: StartWaitlistInput) => void
  readonly onStopWaitlist: () => void
  readonly onAcknowledgeWaitlist: () => void
  readonly onReleaseWaitlist: () => void
}): ReactNode {
  const { data, localeCode, metrics, metricsLoading, busy, t } = props
  const [highMemByGpu, setHighMemByGpu] = useState<Record<string, boolean>>({})
  const waitlist = data.waitlist
  const [selectedTargets, setSelectedTargets] = useState<string[]>(() =>
    waitlist.targets.length > 0 ? [...waitlist.targets] : ['G4', 'A100:hm', 'A100'],
  )
  const [intervalMinutes, setIntervalMinutes] = useState<number>(waitlist.intervalMinutes || 5)
  const [autoReleaseMinutes, setAutoReleaseMinutes] = useState<number>(waitlist.autoReleaseMinutes || 20)
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    if (waitlist.status !== 'claimed' || !waitlist.autoReleaseAt) return
    setNowMs(Date.now())
    const timer = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [waitlist.status, waitlist.autoReleaseAt])

  const waitlistActive = waitlist.status === 'waiting' || waitlist.status === 'probing'
  const waitlistClaimed = waitlist.status === 'claimed'
  const toggleWaitlistTarget = (key: string) => {
    setSelectedTargets((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    )
  }

  const { account, quota, activeRuntime, runtimes, accelerators } = data
  const balanceLookup = readOwnField<number | null>(quota, 'currentBalance')
  const rateLookup = readOwnField<number | null>(quota, 'consumptionRateHourly')

  const balanceNum =
    balanceLookup.present && typeof balanceLookup.value === 'number' && Number.isFinite(balanceLookup.value)
      ? balanceLookup.value
      : null
  const rateNum =
    rateLookup.present && typeof rateLookup.value === 'number' && Number.isFinite(rateLookup.value)
      ? rateLookup.value
      : null

  const liveEst = estimateRemainingHours({
    remainingCu: balanceNum,
    burnRatePerHour: rateNum,
    rateProvenance: quota.provenance,
    expiresAtIso: quota.expiresAt,
  })

  let remainingDisplay: string
  let remainingSub: string
  if (quota.provenance === 'unavailable') {
    remainingDisplay = t('account.needAuth')
    remainingSub = ''
  } else if (!balanceLookup.present || !rateLookup.present) {
    remainingDisplay = MISSING_FIELD_LABEL
    remainingSub = ''
  } else if (rateNum === 0) {
    remainingDisplay = t('account.idleRate')
    remainingSub = balanceNum !== null ? `${balanceNum.toFixed(2)} CU` : ''
  } else if (liveEst.hours !== null) {
    remainingDisplay = formatEstimatedDuration(liveEst.hours, localeCode)
    remainingSub = t(`provenance.${quota.provenance}` as LocaleKey)
  } else {
    remainingDisplay = formatEstimatedDuration(null, localeCode)
    remainingSub = ''
  }

  const gpuResources = accelerators.filter((a) => a.variant === 'GPU')
  const otherResources = accelerators.filter((a) => a.variant !== 'GPU')

  const renderResourceCard = (accel: AcceleratorResource) => {
    const highMem = Boolean(highMemByGpu[accel.code])
    const matchingSessions = runtimes.filter((r) => r.hardwareLabel.toUpperCase() === accel.code.toUpperCase())
    const firstExisting = matchingSessions[0] ?? null
    const canAllocate =
      account.authState === 'AUTHENTICATED'
      && data.capabilities.createRuntime.level !== 'unsupported'
      && (accel.eligible || accel.variant === 'CPU')
      && accel.availabilityState !== 'INSUFFICIENT_QUOTA'
      && accel.availabilityState !== 'NO_PERMISSION'

    const stdProbe = accel.probeResult ?? null
    const hmProbe = accel.highMemOnly ? null : (accel.highMemProbeResult ?? null)
    const selectedProbe = accel.highMemOnly ? stdProbe : (highMem ? hmProbe : stdProbe)
    let displayState: GpuAvailabilityState = accel.availabilityState
    let displayNote = accel.availabilityNote

    if (
      selectedProbe
      && accel.availabilityState !== 'ALLOCATING'
      && accel.availabilityState !== 'CONNECTED'
      && accel.availabilityState !== 'CONNECTABLE'
      && accel.availabilityState !== 'UNKNOWN'
      && accel.availabilityState !== 'NO_PERMISSION'
      && accel.availabilityState !== 'INSUFFICIENT_QUOTA'
    ) {
      if (selectedProbe.status === 'available') {
        displayState = 'AVAILABLE'
        displayNote = t('gpu.probeNoteAvailable', { time: formatProbeTime(selectedProbe.checkedAt) })
      } else if (selectedProbe.status === 'no_capacity') {
        displayState = 'NO_CAPACITY'
        const codeLabel = selectedProbe.httpStatus ? ` (HTTP ${selectedProbe.httpStatus})` : ''
        displayNote = t('gpu.probeNoteNoCapacity', {
          time: formatProbeTime(selectedProbe.checkedAt),
          code: codeLabel,
        })
      }
    }

    const probeTargetKey = !accel.highMemOnly && highMem ? `${accel.code}:hm` : accel.code
    const canProbe =
      accel.variant === 'GPU'
      && account.authState === 'AUTHENTICATED'
      && data.capabilities.createRuntime.level !== 'unsupported'
      && accel.eligible
      && !data.availabilityProbe.running

    const stateKey = `gpu.state.${displayState}` as LocaleKey
    const rateText = accel.rateCuPerHour !== null
      ? `${accel.rateCuPerHour.toFixed(2)} CU/h (${t(`provenance.${accel.rateProvenance}` as LocaleKey)})`
      : t('provenance.unavailable')
    const estText = formatEstimatedDuration(accel.estimatedHours, localeCode)

    return (
      <div
        key={`${accel.variant}:${accel.code}`}
        className={`dcm-gpu-row ${accel.connectedByPlugin ? 'dcm-gpu-row-connected' : ''}`}
        data-testid={`gpu-row-${accel.code}`}
      >
        <div className="dcm-gpu-head">
          <div className="dcm-gpu-head-left">
            <span className="dcm-gpu-code">{accel.code}</span>
            <span className="dcm-gpu-name">{accel.displayName}</span>
            {accel.architecture && <span className="dcm-tag">{accel.architecture}</span>}
          </div>
          <span className={`${gpuStateTagClass(displayState)} dcm-gpu-head-badge`}>{t(stateKey)}</span>
        </div>

        <div className="dcm-gpu-meta">
          {t('gpu.vram')}: {accel.vramLabel} · {t('gpu.rate')}: {rateText}
        </div>
        <div className="dcm-row">
          <span className="dcm-gpu-meta" title={t('account.estimateDisclaimer')}>
            {t('gpu.estTime')}: <strong>{estText}</strong>
          </span>
          {accel.highMemOnly ? (
            <span className="dcm-tag">{t('gpu.highMemOnly')}</span>
          ) : (
            <label className="dcm-check">
              <input
                type="checkbox"
                checked={highMem}
                disabled={busy}
                onChange={(e) => setHighMemByGpu((prev) => ({ ...prev, [accel.code]: e.target.checked }))}
              />
              <span className="dcm-gpu-meta">{t('gpu.highMem')}</span>
            </label>
          )}
        </div>
        {(stdProbe || hmProbe) && (
          <div className="dcm-row-tight">
            {stdProbe && (
              <span className={probeTagClass(stdProbe.status)} title={stdProbe.summary}>
                {accel.highMemOnly ? '' : t('gpu.probeStdPrefix')}
                {stdProbe.status === 'available'
                  ? t('gpu.probeStatusAvailable')
                  : stdProbe.status === 'no_capacity'
                    ? t('gpu.probeStatusNoCapacity')
                    : t('gpu.probeStatusError')}
                {' '}({formatProbeTime(stdProbe.checkedAt)})
              </span>
            )}
            {hmProbe && (
              <span className={probeTagClass(hmProbe.status)} title={hmProbe.summary}>
                {t('gpu.probeHmPrefix')}
                {hmProbe.status === 'available'
                  ? t('gpu.probeStatusAvailable')
                  : hmProbe.status === 'no_capacity'
                    ? t('gpu.probeStatusNoCapacity')
                    : t('gpu.probeStatusError')}
                {' '}({formatProbeTime(hmProbe.checkedAt)})
              </span>
            )}
          </div>
        )}
        <div className="dcm-hint">{displayNote}</div>

        <div className="dcm-row-tight">
          {firstExisting && !firstExisting.clientAttached && (
            <button
              type="button"
              className="dcm-btn dcm-btn-primary"
              disabled={busy}
              data-testid={`connect-existing-${accel.code}`}
              onClick={() => props.onConnectExisting(firstExisting.name ?? firstExisting.endpoint)}
            >
              {t('gpu.connectExisting')} ({firstExisting.name ?? firstExisting.endpoint.slice(0, 8)})
            </button>
          )}

          {activeRuntime && !accel.connectedByPlugin && canAllocate ? (
            <button
              type="button"
              className="dcm-btn"
              disabled={busy}
              data-testid={`switch-gpu-${accel.code}`}
              onClick={() => props.onRequestSwitch(accel, highMem)}
            >
              {t('gpu.switchTo')}
            </button>
          ) : (
            <button
              type="button"
              className={`dcm-btn ${firstExisting ? '' : 'dcm-btn-primary'}`}
              disabled={busy || !canAllocate}
              title={!canAllocate ? displayNote : undefined}
              data-testid={`create-gpu-${accel.code}`}
              onClick={() => props.onRequestCreate(accel, highMem)}
            >
              {t('gpu.createNew')}
            </button>
          )}

          {accel.variant === 'GPU' && (
            <button
              type="button"
              className="dcm-btn dcm-btn-ghost"
              disabled={busy || !canProbe}
              data-testid={`probe-gpu-${accel.code}`}
              onClick={() => props.onProbeAvailability([probeTargetKey])}
            >
              {t('gpu.probeSingle')}
            </button>
          )}
          {accel.variant === 'GPU' && (
            <button
              type="button"
              className="dcm-btn dcm-btn-ghost"
              disabled={
                busy
                || account.authState !== 'AUTHENTICATED'
                || data.capabilities.createRuntime.level === 'unsupported'
                || !accel.eligible
                || waitlistActive
                || waitlistClaimed
              }
              data-testid={`waitlist-gpu-${accel.code}`}
              onClick={() => {
                setSelectedTargets([probeTargetKey])
                props.onStartWaitlist({
                  targets: [probeTargetKey],
                  intervalMinutes,
                  autoReleaseMinutes,
                })
              }}
            >
              {t('gpu.waitlistBtn')}
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <>
      {data.mode === 'mock' && (
        <div className="dcm-banner dcm-banner-warn" data-testid="mock-mode-banner">
          <span>
            <strong>{t('status.mockMode')}</strong> ({data.mockScenario}) — 当前展示的是测试模拟数据，非真实 Google Colab 实时接口。
          </span>
        </div>
      )}

      {data.lastError && (
        <DiagnosticCard error={data.lastError} t={t} onRetry={props.onRefresh} />
      )}

      {/* First-Time Onboarding when CLI missing or Unauthenticated */}
      {(!account.cliInstalled || account.authState === 'UNAUTHENTICATED' || account.authState === 'EXPIRED') && (
        <div className="dcm-surface dcm-surface-warn" data-testid="onboarding-card">
          <div className="dcm-section-title">{t('onboarding.title')}</div>
          <p className="dcm-hint">
            {!account.cliInstalled ? t('onboarding.cliMissing') : t('onboarding.authRequired')}
          </p>
          <div className="dcm-row-tight">
            {account.cliInstalled && (
              <button type="button" className="dcm-btn dcm-btn-primary" disabled={busy} onClick={props.onLogin}>
                {account.authState === 'EXPIRED' ? t('account.reauth') : t('account.login')}
              </button>
            )}
            <button type="button" className="dcm-btn" onClick={() => props.onOpenUrl(OFFICIAL_COLAB_URL)}>
              <ExternalLinkIcon />
              {t('onboarding.openOfficialColab')}
            </button>
            <button type="button" className="dcm-btn dcm-btn-ghost" onClick={props.onOpenSettings}>
              {t('onboarding.enableManualMode')}
            </button>
          </div>
        </div>
      )}

      {/* Section 2: Account & Quota */}
      <div className="dcm-section">
        <div className="dcm-section-head">
          <span className="dcm-section-title">{t('account.sectionTitle')}</span>
          <span className={provenanceTagClass(quota.provenance)}>
            {t(`provenance.${quota.provenance}` as LocaleKey)}
          </span>
        </div>

        <div className="dcm-surface" data-testid="account-quota-card">
          <div className="dcm-kv-list">
            <div className="dcm-kv">
              <span className="dcm-kv-k">{t('account.googleAccount')}</span>
              <span className="dcm-kv-v" data-testid="account-masked-email">
                {account.authState === 'AUTHENTICATED'
                  ? (account.maskedEmail ?? formatOwnText(account, 'authProvider', t('account.needAuth')))
                  : t('status.unauthenticated')}
              </span>
            </div>
            <div className="dcm-kv">
              <span className="dcm-kv-k">{t('account.subscription')}</span>
              <span className="dcm-kv-v">
                {account.subscriptionTier
                  ? `${account.subscriptionTier} (${t(`provenance.${account.subscriptionProvenance}` as LocaleKey)})`
                  : t('account.subscriptionNotProvided')}
              </span>
            </div>
          </div>

          <div className="dcm-metric-grid">
            <div className="dcm-metric-box">
              <div className="dcm-metric-label">{t('account.balance')}</div>
              <div className="dcm-metric-value" data-testid="quota-balance">
                {quota.provenance === 'unavailable'
                  ? t('account.needAuth')
                  : formatOwnNumber(quota, 'currentBalance', 2, 'CU', t('provenance.unavailable'))}
              </div>
            </div>

            <div className="dcm-metric-box" title={t('account.estimateDisclaimer')}>
              <div className="dcm-metric-label">{t('account.remainingTime')}</div>
              <div className="dcm-metric-value" data-testid="quota-remaining-time">
                {remainingDisplay}
              </div>
              {remainingSub && <div className="dcm-metric-sub">{remainingSub}</div>}
            </div>

            <div className="dcm-metric-box">
              <div className="dcm-metric-label">{t('account.burnRate')}</div>
              <div className="dcm-metric-value" data-testid="quota-burn-rate">
                {quota.provenance === 'unavailable'
                  ? t('provenance.unavailable')
                  : formatOwnNumber(quota, 'consumptionRateHourly', 2, 'CU/h', t('provenance.unavailable'))}
              </div>
            </div>

            <div className="dcm-metric-box">
              <div className="dcm-metric-label">{t('account.activeAssignments')}</div>
              <div className="dcm-metric-value" data-testid="quota-active-count">
                {quota.provenance === 'unavailable'
                  ? t('provenance.unavailable')
                  : formatOwnNumber(quota, 'assignmentsCount', 0, '', t('provenance.unavailable'))}
              </div>
            </div>
          </div>

          {/* Progress bar ONLY shown when cycleGrant and cycleUsed share consistent scope */}
          {quota.progressValid && quota.progressPercent !== null && (
            <div className="dcm-field">
              <div className="dcm-row">
                <span className="dcm-hint">
                  {t('account.cycleQuota')}: {quota.cycleUsedCu} / {quota.cycleGrantCu} CU
                </span>
                <span className="dcm-hint">{quota.progressPercent}% 剩余</span>
              </div>
              <div className="dcm-progress-track">
                <div
                  className={`dcm-progress-fill ${quota.progressPercent < 20 ? 'dcm-progress-fill-warn' : ''}`}
                  style={{ width: `${quota.progressPercent}%` }}
                />
              </div>
            </div>
          )}

          {data.lowBalanceWarning && (
            <div className="dcm-banner dcm-banner-warn">
              <span>{t('account.lowBalanceAlert')}</span>
            </div>
          )}
          {data.lowHoursWarning && (
            <div className="dcm-banner dcm-banner-warn">
              <span>{t('account.lowHoursAlert')}</span>
            </div>
          )}

          <div className="dcm-row">
            <span className="dcm-hint">
              {t('account.updatedAt', { time: new Date(quota.fetchedAt).toLocaleTimeString() })}
            </span>
            <div className="dcm-row-tight">
              {account.authState === 'AUTHENTICATED' ? (
                <>
                  <button type="button" className="dcm-btn dcm-btn-ghost" disabled={busy} onClick={props.onLogin}>
                    {t('account.switchAccount')}
                  </button>
                  <button type="button" className="dcm-btn dcm-btn-ghost" disabled={busy} onClick={props.onSignOut}>
                    {t('account.signOut')}
                  </button>
                </>
              ) : (
                account.cliInstalled && (
                  <button type="button" className="dcm-btn dcm-btn-primary" disabled={busy} onClick={props.onLogin}>
                    {t('account.login')}
                  </button>
                )
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Section 3: Current Runtime & Live GPU Monitoring */}
      <div className="dcm-section">
        <div className="dcm-section-head">
          <span className="dcm-section-title">{t('runtime.sectionTitle')}</span>
          {activeRuntime && (
            <span className="dcm-tag dcm-tag-success">
              {activeRuntime.hardwareLabel} · {activeRuntime.shape}
            </span>
          )}
        </div>

        {!activeRuntime ? (
          <div className="dcm-surface" data-testid="current-runtime-empty">
            <p className="dcm-hint">{t('runtime.noneConnected')}</p>
            {runtimes.length > 0 && (
              <div className="dcm-row-tight">
                <button
                  type="button"
                  className="dcm-btn dcm-btn-primary"
                  disabled={busy}
                  data-testid="reconnect-first-btn"
                  onClick={() => props.onReconnect(runtimes[0].name ?? runtimes[0].endpoint)}
                >
                  {t('runtime.reconnect')} ({runtimes[0].name ?? runtimes[0].endpoint.slice(0, 10)} · {runtimes[0].hardwareLabel})
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="dcm-surface dcm-surface-active" data-testid="current-runtime-card">
            <div className="dcm-row">
              <div className="dcm-row-tight">
                <strong>{activeRuntime.name ?? activeRuntime.endpoint}</strong>
                <span className="dcm-tag">{activeRuntime.origin === 'plugin_managed' ? t('sessions.originPlugin') : t('sessions.originExternal')}</span>
                {activeRuntime.kernelStatus && <span className="dcm-tag">{activeRuntime.kernelStatus}</span>}
              </div>
              {activeRuntime.name && (
                <button
                  type="button"
                  className="dcm-btn"
                  disabled={metricsLoading}
                  data-testid="sample-metrics-btn"
                  onClick={() => props.onSampleMetrics(activeRuntime.name!)}
                >
                  <RefreshIcon />
                  {metricsLoading ? t('runtime.sampling') : t('runtime.sampleMetrics')}
                </button>
              )}
            </div>

            {metrics && metrics.available ? (
              <>
                <div className="dcm-metric-grid">
                  {metrics.vramTotalMb != null && metrics.vramUsedMb != null && (
                    <div className="dcm-metric-box">
                      <div className="dcm-metric-label">{t('runtime.vram')}</div>
                      <div className="dcm-metric-value">
                        {(metrics.vramUsedMb / 1024).toFixed(1)} / {(metrics.vramTotalMb / 1024).toFixed(1)} GB
                      </div>
                      <div className="dcm-progress-track" style={{ marginTop: 4 }}>
                        <div
                          className="dcm-progress-fill dcm-progress-fill-success"
                          style={{ width: `${Math.min(100, (metrics.vramUsedMb / metrics.vramTotalMb) * 100)}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {metrics.gpuUtilizationPercent != null && (
                    <div className="dcm-metric-box">
                      <div className="dcm-metric-label">{t('runtime.gpuUtil')}</div>
                      <div className="dcm-metric-value">{metrics.gpuUtilizationPercent}%</div>
                      <div className="dcm-progress-track" style={{ marginTop: 4 }}>
                        <div
                          className="dcm-progress-fill"
                          style={{ width: `${Math.min(100, metrics.gpuUtilizationPercent)}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="dcm-metric-box">
                    <div className="dcm-metric-label">{t('runtime.tempPower')}</div>
                    <div className="dcm-metric-value">
                      {metrics.temperatureC != null ? `${metrics.temperatureC}°C` : '—'}
                      {' / '}
                      {metrics.powerWatts != null ? `${metrics.powerWatts}W` : '—'}
                    </div>
                  </div>

                  <div className="dcm-metric-box">
                    <div className="dcm-metric-label">{t('runtime.uptime')}</div>
                    <div className="dcm-metric-value">{formatElapsedClock(metrics.runtimeUptimeSeconds)}</div>
                    <div className="dcm-metric-sub">
                      {t('runtime.latency')}: {metrics.networkLatencyMs != null ? `${metrics.networkLatencyMs} ms` : '—'}
                    </div>
                  </div>
                </div>

                <div className="dcm-kv-list">
                  <div className="dcm-kv">
                    <span className="dcm-kv-k">{t('runtime.cpuRam')}</span>
                    <span className="dcm-kv-v">
                      {metrics.cpuUtilizationPercent != null ? `${metrics.cpuUtilizationPercent}%` : '—'}
                      {' · '}
                      {metrics.systemRamUsedMb != null && metrics.systemRamTotalMb != null
                        ? `${(metrics.systemRamUsedMb / 1024).toFixed(1)} / ${(metrics.systemRamTotalMb / 1024).toFixed(1)} GB`
                        : '—'}
                    </span>
                  </div>
                  <div className="dcm-kv">
                    <span className="dcm-kv-k">{t('runtime.disk')}</span>
                    <span className="dcm-kv-v">
                      {metrics.diskUsedGb != null && metrics.diskTotalGb != null
                        ? `${metrics.diskUsedGb} / ${metrics.diskTotalGb} GB`
                        : '—'}
                    </span>
                  </div>
                  <div className="dcm-kv">
                    <span className="dcm-kv-k">{t('runtime.clientTime')}</span>
                    <span className="dcm-kv-v">{formatElapsedClock(metrics.clientConnectedSeconds)}</span>
                  </div>
                  {metrics.estimatedSessionCu != null && (
                    <div className="dcm-kv">
                      <span className="dcm-kv-k">{t('runtime.sessionCu')}</span>
                      <span className="dcm-kv-v">~{metrics.estimatedSessionCu.toFixed(2)} CU</span>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <p className="dcm-hint">
                {metrics?.unavailableReason ?? t('runtime.metricsHint')}
              </p>
            )}

            <div className="dcm-row-tight">
              <button
                type="button"
                className="dcm-btn"
                disabled={busy}
                data-testid="disconnect-runtime-btn"
                onClick={props.onDisconnect}
              >
                {t('runtime.disconnect')}
              </button>
              <button
                type="button"
                className="dcm-btn"
                disabled={busy}
                data-testid="reconnect-runtime-btn"
                onClick={() => props.onReconnect(activeRuntime.name ?? activeRuntime.endpoint)}
              >
                {t('runtime.reconnect')}
              </button>
              <button
                type="button"
                className="dcm-btn"
                onClick={() => props.onOpenUrl(activeRuntime.colabWebUrl)}
              >
                <ExternalLinkIcon />
                {t('runtime.openBrowser')}
              </button>
              {activeRuntime.name && (
                <button
                  type="button"
                  className="dcm-btn"
                  disabled={busy}
                  onClick={() => props.onRestartKernel(activeRuntime.name!)}
                >
                  {t('runtime.restartKernel')}
                </button>
              )}
              <button
                type="button"
                className="dcm-btn dcm-btn-danger"
                disabled={busy}
                data-testid="terminate-active-btn"
                onClick={() => props.onRequestTerminate(activeRuntime)}
              >
                {t('runtime.terminate')}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Section 4: GPU Waitlist (Auto-Claim) */}
      <div className="dcm-section">
        <div className="dcm-section-head">
          <span className="dcm-section-title">{t('waitlist.sectionTitle')}</span>
          <span className={waitlistStatusTagClass(waitlist.status)} data-testid="waitlist-status-badge">
            {t(`waitlist.status.${waitlist.status}` as LocaleKey)}
          </span>
        </div>

        <div className="dcm-surface" data-testid="waitlist-card">
          <p className="dcm-hint">{t('waitlist.description')}</p>

          <div className="dcm-field">
            <span className="dcm-field-label">{t('waitlist.targetLabel')}</span>
            <div className="dcm-chip-group">
              {WAITLIST_TARGET_OPTIONS.map((opt) => {
                const selected = selectedTargets.includes(opt.key)
                return (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={selected}
                    disabled={busy || waitlistActive || waitlistClaimed}
                    className={`dcm-chip ${selected ? 'dcm-chip-selected' : ''}`}
                    data-testid={`waitlist-target-${opt.key}`}
                    onClick={() => toggleWaitlistTarget(opt.key)}
                  >
                    {t(opt.labelKey)}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="dcm-metric-grid">
            <div className="dcm-field">
              <label className="dcm-field-label" htmlFor="dcm-waitlist-interval">
                {t('waitlist.intervalLabel')}
              </label>
              <select
                id="dcm-waitlist-interval"
                className="dcm-select"
                disabled={busy || waitlistActive || waitlistClaimed}
                data-testid="waitlist-interval-select"
                value={String(intervalMinutes)}
                onChange={(e) => setIntervalMinutes(Number(e.target.value))}
              >
                <option value="5">{t('waitlist.minutes', { min: 5 })}</option>
                <option value="10">{t('waitlist.minutes', { min: 10 })}</option>
                <option value="15">{t('waitlist.minutes', { min: 15 })}</option>
              </select>
            </div>

            <div className="dcm-field">
              <label className="dcm-field-label" htmlFor="dcm-waitlist-autorelease">
                {t('waitlist.autoReleaseLabel')}
              </label>
              <select
                id="dcm-waitlist-autorelease"
                className="dcm-select"
                disabled={busy || waitlistActive || waitlistClaimed}
                data-testid="waitlist-autorelease-select"
                value={String(autoReleaseMinutes)}
                onChange={(e) => setAutoReleaseMinutes(Number(e.target.value))}
              >
                <option value="10">{t('waitlist.minutes', { min: 10 })}</option>
                <option value="15">{t('waitlist.minutes', { min: 15 })}</option>
                <option value="20">{t('waitlist.minutes', { min: 20 })}</option>
                <option value="30">{t('waitlist.minutes', { min: 30 })}</option>
              </select>
            </div>
          </div>

          <p className="dcm-hint">{t('waitlist.billingNotice')}</p>

          {waitlistClaimed && (() => {
            const deadlineMs = waitlist.autoReleaseAt ? Date.parse(waitlist.autoReleaseAt) : Number.NaN
            const totalSeconds = Math.max(1, waitlist.autoReleaseMinutes * 60)
            const remainingSeconds = Number.isFinite(deadlineMs)
              ? Math.max(0, (deadlineMs - nowMs) / 1000)
              : totalSeconds
            const progressPercent = Math.max(0, Math.min(100, (remainingSeconds / totalSeconds) * 100))
            const countdown = formatCountdownClock(remainingSeconds)
            return (
              <div className="dcm-waitlist-claimed" data-testid="waitlist-inline-claimed">
                <div className="dcm-row">
                  <strong className="dcm-countdown-text">
                    {t('waitlist.claimedMeta', {
                      gpu: waitlist.claimedTarget ?? 'GPU',
                      session: waitlist.claimedSessionName ?? '-',
                    })}
                  </strong>
                  <span className="dcm-tag dcm-tag-success dcm-countdown-text">{countdown}</span>
                </div>
                <div className="dcm-hint" style={{ color: 'var(--dsw-alias-label-primary, #eceef2)' }}>
                  {t('waitlist.claimedHeadline', { countdown })}
                </div>
                <div className="dcm-progress-track">
                  <div
                    className={`dcm-progress-fill ${progressPercent < 20 ? 'dcm-progress-fill-warn' : 'dcm-progress-fill-success'}`}
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <div className="dcm-row-tight">
                  <button
                    type="button"
                    className="dcm-btn dcm-btn-primary"
                    disabled={busy}
                    data-testid="waitlist-inline-use-btn"
                    onClick={props.onAcknowledgeWaitlist}
                  >
                    {t('waitlist.useNowBtn')}
                  </button>
                  <button
                    type="button"
                    className="dcm-btn dcm-btn-danger"
                    disabled={busy}
                    data-testid="waitlist-inline-release-btn"
                    onClick={props.onReleaseWaitlist}
                  >
                    {t('waitlist.releaseNowBtn')}
                  </button>
                </div>
              </div>
            )
          })()}

          {waitlist.status === 'acknowledged' && (
            <div className="dcm-banner dcm-banner-success">
              <span>
                {t('waitlist.acknowledgedNote', {
                  gpu: waitlist.claimedTarget ?? 'GPU',
                  session: waitlist.claimedSessionName ?? '-',
                })}
              </span>
            </div>
          )}

          {waitlist.status === 'auto_released' && waitlist.lastMessage && (
            <div className="dcm-banner dcm-banner-warn">
              <span>{waitlist.lastMessage}</span>
            </div>
          )}

          {waitlist.status === 'error' && (waitlist.lastError || waitlist.lastMessage) && (
            <div className="dcm-banner dcm-banner-error">
              <span>{waitlist.lastMessage ?? waitlist.lastError}</span>
            </div>
          )}

          {(waitlistActive || waitlist.attemptCount > 0) && !waitlistClaimed && (
            <div className="dcm-row-tight" data-testid="waitlist-status-meta">
              <span className="dcm-tag">{t('waitlist.attemptCount', { count: waitlist.attemptCount })}</span>
              {waitlist.status === 'probing' && waitlist.currentTarget && (
                <span className="dcm-tag dcm-tag-info">
                  {t('waitlist.currentTarget', { target: waitlist.currentTarget })}
                </span>
              )}
              {waitlist.status === 'waiting' && waitlist.nextAttemptAt && (
                <span className="dcm-tag">
                  {t('waitlist.nextCheck', { time: formatProbeTime(waitlist.nextAttemptAt) })}
                </span>
              )}
            </div>
          )}

          {waitlistActive && waitlist.lastMessage && (
            <div className="dcm-hint">{waitlist.lastMessage}</div>
          )}

          <div className="dcm-row-tight">
            {waitlistActive ? (
              <button
                type="button"
                className="dcm-btn"
                disabled={busy}
                data-testid="waitlist-stop-btn"
                onClick={props.onStopWaitlist}
              >
                {t('waitlist.stopBtn')}
              </button>
            ) : (
              <button
                type="button"
                className="dcm-btn dcm-btn-primary"
                disabled={
                  busy
                  || waitlistClaimed
                  || selectedTargets.length === 0
                  || account.authState !== 'AUTHENTICATED'
                  || data.capabilities.createRuntime.level === 'unsupported'
                }
                title={selectedTargets.length === 0 ? t('waitlist.needTarget') : undefined}
                data-testid="waitlist-start-btn"
                onClick={() =>
                  props.onStartWaitlist({
                    targets: selectedTargets,
                    intervalMinutes,
                    autoReleaseMinutes,
                  })
                }
              >
                {t('waitlist.startBtn')}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Section 5: GPU Resources */}
      <div className="dcm-section">
        <div className="dcm-section-head">
          <span className="dcm-section-title">{t('gpu.sectionTitle')}</span>
          {data.availabilityProbe.running ? (
            <button
              type="button"
              className="dcm-btn"
              data-testid="probe-stop-btn"
              onClick={props.onStopProbe}
            >
              {t('gpu.probeStop')}
            </button>
          ) : (
            <button
              type="button"
              className="dcm-btn"
              disabled={busy || account.authState !== 'AUTHENTICATED' || data.capabilities.createRuntime.level === 'unsupported'}
              data-testid="probe-all-btn"
              onClick={() => props.onProbeAvailability()}
            >
              <RefreshIcon />
              {t('gpu.probeNow')}
            </button>
          )}
        </div>
        <div className="dcm-surface" style={{ padding: '8px 10px', gap: 4 }} data-testid="probe-status-bar">
          <div className="dcm-row">
            <span className="dcm-hint">
              {data.availabilityProbe.running
                ? t('gpu.probing', {
                    target: data.availabilityProbe.currentTarget ?? '...',
                    done: data.availabilityProbe.completedCount,
                    total: data.availabilityProbe.totalCount,
                  })
                : data.settings.availabilityProbe.enabled
                  ? t('gpu.probeAutoOn', { min: data.settings.availabilityProbe.intervalMinutes })
                  : t('gpu.probeAutoOff')}
            </span>
            {data.availabilityProbe.lastCompletedAt && (
              <span className="dcm-hint">
                {t('gpu.probeLastChecked', { time: formatProbeTime(data.availabilityProbe.lastCompletedAt) })}
              </span>
            )}
          </div>
          {!data.availabilityProbe.running && data.availabilityProbe.nextScheduledAt && data.settings.availabilityProbe.enabled && (
            <span className="dcm-hint">
              {t('gpu.probeTargetsNext', {
                targets: data.settings.availabilityProbe.targets.join(' / '),
                time: formatProbeTime(data.availabilityProbe.nextScheduledAt),
              })}
            </span>
          )}
        </div>
        <p className="dcm-hint">{t('account.estimateDisclaimer')}</p>

        {gpuResources.length === 0 ? (
          <div className="dcm-surface dcm-hint" data-testid="gpu-list-empty">
            {t('gpu.empty')}
          </div>
        ) : (
          gpuResources.map(renderResourceCard)
        )}
      </div>

      {otherResources.length > 0 && (
        <div className="dcm-section">
          <div className="dcm-section-head">
            <span className="dcm-section-title">{t('gpu.tpuSectionTitle')}</span>
          </div>
          {otherResources.map(renderResourceCard)}
        </div>
      )}
    </>
  )
}
