/**
 * Safety & risk confirmation modals:
 * - Create Runtime (Compute Units cost acknowledgement + optional custom session name)
 * - Terminate & Release (Dangerous operation confirmation showing GPU, ID, uptime, busy/external warnings)
 * - Switch GPU (Risk check for active task, optional previous runtime release, data loss & model reload)
 */
import { useEffect, useState, type ReactNode } from 'react'
import { formatElapsedClock } from '../../shared/estimator.js'
import type { AcceleratorResource, RuntimeSession } from '../../shared/types.js'
import { AlertIcon } from '../icons.js'
import type { LocaleKey } from '../locales.js'

export type Translate = (key: LocaleKey, params?: Record<string, string | number>) => string

function useBusySeconds(busy: boolean): number {
  const [sec, setSec] = useState(0)
  useEffect(() => {
    if (!busy) {
      setSec(0)
      return
    }
    const start = Date.now()
    const timer = setInterval(() => {
      setSec(Math.max(1, Math.floor((Date.now() - start) / 1000)))
    }, 1000)
    return () => clearInterval(timer)
  }, [busy])
  return sec
}

export function CreateRuntimeModal(props: {
  readonly accelerator: AcceleratorResource
  readonly highMem: boolean
  readonly busy: boolean
  readonly t: Translate
  readonly onCancel: () => void
  readonly onConfirm: (sessionName: string) => void
}): ReactNode {
  const [sessionName, setSessionName] = useState('')
  const elapsedSec = useBusySeconds(props.busy)
  const { accelerator, highMem, busy, t } = props

  return (
    <div className="dcm-modal-backdrop" role="dialog" aria-modal="true" aria-label={t('modal.create.title')}>
      <div className="dcm-modal" data-testid="create-runtime-modal">
        <div className="dcm-modal-title">
          <AlertIcon size={16} />
          <span>{t('modal.create.title')}</span>
        </div>
        <div className="dcm-banner dcg-warn dcm-banner-warn">
          <span>{t('modal.create.warning')}</span>
        </div>
        <div className="dcm-kv-list">
          <div className="dcm-kv">
            <span className="dcm-kv-k">{t('runtime.gpu')}</span>
            <span className="dcm-kv-v">{accelerator.code} ({accelerator.displayName})</span>
          </div>
          <div className="dcm-kv">
            <span className="dcm-kv-k">{t('gpu.vram')}</span>
            <span className="dcm-kv-v">{accelerator.vramLabel}</span>
          </div>
          <div className="dcm-kv">
            <span className="dcm-kv-k">{t('gpu.highMem')}</span>
            <span className="dcm-kv-v">{accelerator.highMemOnly ? t('gpu.highMemOnly') : (highMem ? 'High-RAM' : 'Standard')}</span>
          </div>
        </div>
        <div className="dcm-field">
          <label className="dcm-field-label" htmlFor="dcm-create-session-name">
            {t('modal.create.sessionNameLabel')}
          </label>
          <input
            id="dcm-create-session-name"
            type="text"
            className="dcm-input"
            value={sessionName}
            disabled={busy}
            placeholder={`dsh-cm-${accelerator.code.toLowerCase()}-...`}
            onChange={(e) => setSessionName(e.target.value)}
          />
        </div>
        {busy && (
          <div className="dcm-banner dcm-banner-info" data-testid="create-progress-banner">
            <span>
              正在向 Google Colab 申请 {accelerator.code}（已等待 {elapsedSec}s，通常需 10–35s；若目标卡容量紧张将自动返回结果，也可点击「取消」中止）
            </span>
          </div>
        )}
        <div className="dcm-modal-footer">
          <button type="button" className="dcm-btn" onClick={props.onCancel}>
            {t('modal.cancel')}
          </button>
          <button
            type="button"
            className="dcm-btn dcm-btn-primary"
            disabled={busy}
            data-testid="confirm-create-runtime"
            onClick={() => props.onConfirm(sessionName.trim())}
          >
            {busy ? `${t('gpu.working')} (${elapsedSec}s)` : t('modal.create.confirm')}
          </button>
        </div>
      </div>
    </div>
  )
}

export function TerminateRuntimeModal(props: {
  readonly runtime: RuntimeSession
  readonly busy: boolean
  readonly t: Translate
  readonly onCancel: () => void
  readonly onConfirm: () => void
}): ReactNode {
  const { runtime, busy, t } = props
  const elapsedSec = useBusySeconds(busy)
  const uptimeSeconds = runtime.startedAt
    ? Math.max(0, Math.round((Date.now() - Date.parse(runtime.startedAt)) / 1000))
    : null
  const isBusyKernel = typeof runtime.kernelStatus === 'string' && runtime.kernelStatus.startsWith('BUSY')

  return (
    <div className="dcm-modal-backdrop" role="dialog" aria-modal="true" aria-label={t('modal.terminate.title')}>
      <div className="dcm-modal" data-testid="terminate-runtime-modal">
        <div className="dcm-modal-title">
          <AlertIcon size={16} />
          <span>{t('modal.terminate.title')}</span>
        </div>

        <div className="dcm-banner dcm-banner-error">
          <span>{t('modal.terminate.warning')}</span>
        </div>

        {runtime.origin === 'external' && (
          <div className="dcm-banner dcm-banner-warn">
            <span>{t('modal.terminate.externalWarning')}</span>
          </div>
        )}

        {isBusyKernel && (
          <div className="dcm-banner dcm-banner-error">
            <span>{t('modal.terminate.busyWarning')}</span>
          </div>
        )}

        <div className="dcm-kv-list">
          <div className="dcm-kv">
            <span className="dcm-kv-k">{t('runtime.gpu')}</span>
            <span className="dcm-kv-v">{runtime.hardwareLabel} ({runtime.shape})</span>
          </div>
          <div className="dcm-kv">
            <span className="dcm-kv-k">Runtime ID</span>
            <span className="dcm-kv-v">{runtime.name ?? runtime.endpoint}</span>
          </div>
          <div className="dcm-kv">
            <span className="dcm-kv-k">Endpoint</span>
            <span className="dcm-kv-v">{runtime.endpoint}</span>
          </div>
          <div className="dcm-kv">
            <span className="dcm-kv-k">{t('runtime.uptime')}</span>
            <span className="dcm-kv-v">{uptimeSeconds !== null ? formatElapsedClock(uptimeSeconds) : '暂不可获取'}</span>
          </div>
          <div className="dcm-kv">
            <span className="dcm-kv-k">Kernel</span>
            <span className="dcm-kv-v">{runtime.kernelStatus ?? '暂不可获取'}</span>
          </div>
        </div>

        <div className="dcm-modal-footer">
          <button type="button" className="dcm-btn" onClick={props.onCancel}>
            {t('modal.cancel')}
          </button>
          <button
            type="button"
            className="dcm-btn dcm-btn-danger"
            disabled={busy}
            data-testid="confirm-terminate-runtime"
            onClick={props.onConfirm}
          >
            {busy ? `${t('gpu.working')} (${elapsedSec}s)` : t('modal.terminate.confirm')}
          </button>
        </div>
      </div>
    </div>
  )
}

export function SwitchGpuModal(props: {
  readonly currentRuntime: RuntimeSession
  readonly targetAccelerator: AcceleratorResource
  readonly highMem: boolean
  readonly busy: boolean
  readonly t: Translate
  readonly onCancel: () => void
  readonly onConfirm: (releasePrevious: boolean) => void
}): ReactNode {
  const { currentRuntime, targetAccelerator, busy, t } = props
  const elapsedSec = useBusySeconds(busy)
  const [releaseOld, setReleaseOld] = useState(currentRuntime.origin === 'plugin_managed')

  return (
    <div className="dcm-modal-backdrop" role="dialog" aria-modal="true" aria-label={t('modal.switch.title')}>
      <div className="dcm-modal" data-testid="switch-gpu-modal">
        <div className="dcm-modal-title">
          <AlertIcon size={16} />
          <span>{t('modal.switch.title')}</span>
        </div>

        <div className="dcm-banner dcm-banner-warn">
          <span>{t('modal.switch.warning')}</span>
        </div>

        <div className="dcm-kv-list">
          <div className="dcm-kv">
            <span className="dcm-kv-k">当前 Runtime</span>
            <span className="dcm-kv-v">
              {currentRuntime.hardwareLabel} · {currentRuntime.name ?? currentRuntime.endpoint}
            </span>
          </div>
          <div className="dcm-kv">
            <span className="dcm-kv-k">目标 GPU</span>
            <span className="dcm-kv-v">{targetAccelerator.code} ({targetAccelerator.vramLabel})</span>
          </div>
          <div className="dcm-kv">
            <span className="dcm-kv-k">当前内核状态</span>
            <span className="dcm-kv-v">{currentRuntime.kernelStatus ?? '暂不可获取'}</span>
          </div>
        </div>

        <label className="dcm-check">
          <input
            type="checkbox"
            checked={releaseOld}
            disabled={busy}
            onChange={(e) => setReleaseOld(e.target.checked)}
          />
          <span>{t('modal.switch.releaseOldLabel')}</span>
        </label>

        <div className="dcm-modal-footer">
          <button type="button" className="dcm-btn" onClick={props.onCancel}>
            {t('modal.cancel')}
          </button>
          <button
            type="button"
            className="dcm-btn dcm-btn-primary"
            disabled={busy}
            data-testid="confirm-switch-gpu"
            onClick={() => props.onConfirm(releaseOld)}
          >
            {busy ? `${t('gpu.working')} (${elapsedSec}s)` : t('modal.switch.confirm')}
          </button>
        </div>
      </div>
    </div>
  )
}
