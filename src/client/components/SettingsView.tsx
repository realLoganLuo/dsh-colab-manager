/**
 * Plugin Settings View:
 * - Account & auth strategy
 * - Display & bottom status bar toggle, language, visible-panel refresh interval
 * - Low balance / low hours / connection error alerts
 * - Optional read-only local model proxy adapter
 * - Compliant offline/manual estimator fallback
 * - Maintenance actions (clear cache, clear diagnostics, reset defaults) & About info
 */
import { useEffect, useState, type ReactNode } from 'react'
import type { PluginSettings } from '../../shared/types.js'
import type { Translate } from './Dialogs.js'

const PROBE_TARGET_OPTIONS: ReadonlyArray<{ readonly key: string; readonly label?: string; readonly labelKey?: 'settings.probeTargetA100Hm' | 'settings.probeTargetA100Std' }> = [
  { key: 'G4', label: 'G4 (RTX PRO 6000 · 96GB)' },
  { key: 'A100:hm', labelKey: 'settings.probeTargetA100Hm' },
  { key: 'A100', labelKey: 'settings.probeTargetA100Std' },
  { key: 'H100', label: 'H100 (80GB)' },
  { key: 'L4', label: 'L4 (24GB)' },
  { key: 'T4', label: 'T4 (16GB)' },
]

export function SettingsView(props: {
  readonly settings: PluginSettings
  readonly pluginVersion: string
  readonly busy: boolean
  readonly t: Translate
  readonly onSave: (patch: Partial<PluginSettings>) => Promise<void>
  readonly onReset: () => Promise<void>
  readonly onClearCache: () => Promise<void>
  readonly onClearDiagnostics: () => Promise<void>
  readonly onLogin: () => Promise<void>
  readonly onSignOut: () => Promise<void>
}): ReactNode {
  const { settings, pluginVersion, busy, t } = props
  const [draft, setDraft] = useState<PluginSettings>(() => structuredClone(settings))
  const [savedFlag, setSavedFlag] = useState(false)

  useEffect(() => {
    setDraft(structuredClone(settings))
  }, [settings])

  const toggleProbeTarget = (key: string) => {
    const current = draft.availabilityProbe.targets
    const exists = current.includes(key)
    const next = exists ? current.filter((item) => item !== key) : [...current, key]
    if (next.length === 0) return
    setDraft({
      ...draft,
      availabilityProbe: { ...draft.availabilityProbe, targets: next },
    })
  }

  const handleSave = async () => {
    setSavedFlag(false)
    await props.onSave(draft)
    setSavedFlag(true)
    setTimeout(() => setSavedFlag(false), 2000)
  }

  const parseNumOrNull = (val: string): number | null => {
    const trimmed = val.trim()
    if (!trimmed) return null
    const n = Number(trimmed)
    return Number.isFinite(n) && n >= 0 ? n : null
  }

  return (
    <div className="dcm-section" data-testid="colab-settings-view">
      {/* Account & Auth */}
      <div className="dcm-surface">
        <div className="dcm-section-title">{t('settings.accountTitle')}</div>
        <div className="dcm-field">
          <label className="dcm-field-label" htmlFor="dcm-auth-provider">{t('settings.authProvider')}</label>
          <select
            id="dcm-auth-provider"
            className="dcm-select"
            value={draft.authProvider}
            onChange={(e) => setDraft({ ...draft, authProvider: e.target.value as 'oauth2' | 'adc' })}
          >
            <option value="oauth2">Official OAuth2 (OS Keychain / 推荐)</option>
            <option value="adc">Google ADC (gcloud application-default)</option>
          </select>
        </div>
        <div className="dcm-row-tight">
          <button type="button" className="dcm-btn dcm-btn-primary" disabled={busy} onClick={() => void props.onLogin()}>
            {t('account.reauth')}
          </button>
          <button type="button" className="dcm-btn dcm-btn-danger" disabled={busy} onClick={() => void props.onSignOut()}>
            {t('account.signOut')}
          </button>
        </div>
      </div>

      {/* Display & Refresh */}
      <div className="dcm-surface">
        <div className="dcm-section-title">{t('settings.displayTitle')}</div>
        <label className="dcm-check">
          <input
            type="checkbox"
            checked={draft.showStatusBar}
            onChange={(e) => setDraft({ ...draft, showStatusBar: e.target.checked })}
          />
          <span>{t('settings.showStatusBar')}</span>
        </label>

        <div className="dcm-field">
          <label className="dcm-field-label" htmlFor="dcm-lang">{t('settings.language')}</label>
          <select
            id="dcm-lang"
            className="dcm-select"
            value={draft.language}
            onChange={(e) => setDraft({ ...draft, language: e.target.value as PluginSettings['language'] })}
          >
            <option value="auto">{t('settings.langAuto')}</option>
            <option value="zh-CN">简体中文 (zh-CN)</option>
            <option value="en-US">English (en-US)</option>
          </select>
        </div>

        <div className="dcm-field">
          <label className="dcm-field-label" htmlFor="dcm-refresh-interval">{t('settings.refreshInterval')}</label>
          <select
            id="dcm-refresh-interval"
            className="dcm-select"
            value={String(draft.refreshIntervalSeconds)}
            onChange={(e) => setDraft({ ...draft, refreshIntervalSeconds: Number(e.target.value) })}
          >
            <option value="0">{t('settings.refreshManual')}</option>
            <option value="30">30s</option>
            <option value="60">60s</option>
            <option value="120">120s</option>
          </select>
        </div>
      </div>

      {/* Alerts */}
      <div className="dcm-surface">
        <div className="dcm-section-title">{t('settings.alertsTitle')}</div>
        <div className="dcm-metric-grid">
          <div className="dcm-field">
            <label className="dcm-field-label" htmlFor="dcm-low-cu">{t('settings.lowBalanceCu')}</label>
            <input
              id="dcm-low-cu"
              type="number"
              min={0}
              className="dcm-input"
              value={draft.lowBalanceThresholdCu}
              onChange={(e) => setDraft({ ...draft, lowBalanceThresholdCu: Math.max(0, Number(e.target.value) || 0) })}
            />
          </div>
          <div className="dcm-field">
            <label className="dcm-field-label" htmlFor="dcm-low-h">{t('settings.lowHours')}</label>
            <input
              id="dcm-low-h"
              type="number"
              min={0}
              className="dcm-input"
              value={draft.lowHoursThreshold}
              onChange={(e) => setDraft({ ...draft, lowHoursThreshold: Math.max(0, Number(e.target.value) || 0) })}
            />
          </div>
        </div>
        <label className="dcm-check">
          <input
            type="checkbox"
            checked={draft.notifyConnectionError}
            onChange={(e) => setDraft({ ...draft, notifyConnectionError: e.target.checked })}
          />
          <span>{t('settings.notifyError')}</span>
        </label>
      </div>

      {/* Optional Local Model Proxy Adapter */}
      <div className="dcm-surface">
        <div className="dcm-section-title">{t('settings.adapterTitle')}</div>
        <label className="dcm-check">
          <input
            type="checkbox"
            checked={draft.enableLocalModelAdapter}
            onChange={(e) => setDraft({ ...draft, enableLocalModelAdapter: e.target.checked })}
          />
          <span>{t('settings.enableAdapter')}</span>
        </label>
        <div className="dcm-field">
          <label className="dcm-field-label" htmlFor="dcm-adapter-path">{t('settings.adapterPath')}</label>
          <input
            id="dcm-adapter-path"
            type="text"
            className="dcm-input"
            value={draft.localModelConfigPath}
            placeholder="~/.dsh/local-models/colab-qwen4/settings.json"
            onChange={(e) => setDraft({ ...draft, localModelConfigPath: e.target.value })}
          />
        </div>
      </div>

      {/* Compliant Manual Fallback Estimator */}
      <div className="dcm-surface">
        <div className="dcm-section-title">{t('settings.manualTitle')}</div>
        <label className="dcm-check">
          <input
            type="checkbox"
            checked={draft.manualEstimate.enabled}
            onChange={(e) =>
              setDraft({
                ...draft,
                manualEstimate: { ...draft.manualEstimate, enabled: e.target.checked },
              })
            }
          />
          <span>{t('settings.manualEnable')}</span>
        </label>
        <div className="dcm-field">
          <label className="dcm-field-label" htmlFor="dcm-manual-sub">{t('settings.manualSub')}</label>
          <input
            id="dcm-manual-sub"
            type="text"
            className="dcm-input"
            value={draft.manualEstimate.subscriptionLabel}
            placeholder="Google AI Ultra / Colab Pro+"
            onChange={(e) =>
              setDraft({
                ...draft,
                manualEstimate: { ...draft.manualEstimate, subscriptionLabel: e.target.value },
              })
            }
          />
        </div>
        <div className="dcm-metric-grid">
          <div className="dcm-field">
            <label className="dcm-field-label" htmlFor="dcm-manual-bal">{t('settings.manualBalance')}</label>
            <input
              id="dcm-manual-bal"
              type="number"
              min={0}
              step="0.1"
              className="dcm-input"
              value={draft.manualEstimate.balanceCu ?? ''}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  manualEstimate: { ...draft.manualEstimate, balanceCu: parseNumOrNull(e.target.value) },
                })
              }
            />
          </div>
          <div className="dcm-field">
            <label className="dcm-field-label" htmlFor="dcm-manual-grant">{t('settings.manualCycleGrant')}</label>
            <input
              id="dcm-manual-grant"
              type="number"
              min={0}
              step="1"
              className="dcm-input"
              value={draft.manualEstimate.cycleGrantCu ?? ''}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  manualEstimate: { ...draft.manualEstimate, cycleGrantCu: parseNumOrNull(e.target.value) },
                })
              }
            />
          </div>
          <div className="dcm-field">
            <label className="dcm-field-label" htmlFor="dcm-manual-used">{t('settings.manualCycleUsed')}</label>
            <input
              id="dcm-manual-used"
              type="number"
              min={0}
              step="0.1"
              className="dcm-input"
              value={draft.manualEstimate.cycleUsedCu ?? ''}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  manualEstimate: { ...draft.manualEstimate, cycleUsedCu: parseNumOrNull(e.target.value) },
                })
              }
            />
          </div>
        </div>
      </div>

      {/* Scheduled GPU Availability Probe */}
      <div className="dcm-surface">
        <div className="dcm-section-title">{t('settings.probeTitle')}</div>
        <label className="dcm-check">
          <input
            type="checkbox"
            checked={draft.availabilityProbe.enabled}
            onChange={(e) =>
              setDraft({
                ...draft,
                availabilityProbe: { ...draft.availabilityProbe, enabled: e.target.checked },
              })
            }
          />
          <span>{t('settings.probeEnable')}</span>
        </label>
        <div className="dcm-field">
          <label className="dcm-field-label" htmlFor="dcm-probe-interval">{t('settings.probeInterval')}</label>
          <select
            id="dcm-probe-interval"
            className="dcm-select"
            value={String(draft.availabilityProbe.intervalMinutes)}
            onChange={(e) =>
              setDraft({
                ...draft,
                availabilityProbe: { ...draft.availabilityProbe, intervalMinutes: Number(e.target.value) },
              })
            }
          >
            <option value="10">{t('settings.probeMinutes', { min: 10 })}</option>
            <option value="15">{t('settings.probeMinutes', { min: 15 })}</option>
            <option value="30">{t('settings.probeMinutes', { min: 30 })}</option>
            <option value="60">{t('settings.probeMinutes', { min: 60 })}</option>
          </select>
        </div>
        <div className="dcm-field">
          <div className="dcm-field-label">{t('settings.probeTargets')}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {PROBE_TARGET_OPTIONS.map((opt) => (
              <label key={opt.key} className="dcm-check">
                <input
                  type="checkbox"
                  checked={draft.availabilityProbe.targets.includes(opt.key)}
                  onChange={() => toggleProbeTarget(opt.key)}
                />
                <span>{opt.labelKey ? t(opt.labelKey) : opt.label}</span>
              </label>
            ))}
          </div>
        </div>
        <p className="dcm-hint">{t('settings.probeNote')}</p>
      </div>

      {/* Save / Maintenance / About */}
      <div className="dcm-surface">
        <div className="dcm-section-title">{t('settings.maintenanceTitle')}</div>
        <div className="dcm-row-tight">
          <button
            type="button"
            className="dcm-btn dcm-btn-primary"
            disabled={busy}
            data-testid="save-settings-btn"
            onClick={() => void handleSave()}
          >
            {savedFlag ? t('settings.saved') : t('settings.save')}
          </button>
          <button type="button" className="dcm-btn" disabled={busy} onClick={() => void props.onClearCache()}>
            {t('settings.clearCache')}
          </button>
          <button type="button" className="dcm-btn" disabled={busy} onClick={() => void props.onClearDiagnostics()}>
            {t('settings.clearDiagnostics')}
          </button>
          <button type="button" className="dcm-btn dcm-btn-ghost" disabled={busy} onClick={() => void props.onReset()}>
            {t('settings.resetDefaults')}
          </button>
        </div>

        <div className="dcm-kv-list">
          <div className="dcm-kv">
            <span className="dcm-kv-k">{t('settings.version')}</span>
            <span className="dcm-kv-v">v{pluginVersion}</span>
          </div>
          <div className="dcm-kv">
            <span className="dcm-kv-k">{t('settings.license')}</span>
            <span className="dcm-kv-v">Apache-2.0</span>
          </div>
        </div>
        <p className="dcm-hint">{t('settings.privacyNote')}</p>
      </div>
    </div>
  )
}
