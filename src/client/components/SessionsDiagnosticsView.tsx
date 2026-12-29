/**
 * Sessions & 8-Layer Diagnostics View (Sections 6.7, 7, 8):
 * - Multi-session management distinguishing Plugin-Managed vs External/Orphan sessions
 * - Optional Read-Only Local Colab Model Service Adapter status
 * - 8-layer health breakdown separating Google Auth / Quota / Runtime / Model Proxy HTTP 502
 * - Redacted diagnostics list + official Google Colab management links
 */
import type { ReactNode } from 'react'
import { formatElapsedClock } from '../../shared/estimator.js'
import type {
  DiagnosticLayer,
  LayerHealthSummary,
  RuntimeSession,
  SessionsDiagnosticsResponse,
} from '../../shared/types.js'
import { formatOwnText } from '../field-display.js'
import { ExternalLinkIcon } from '../icons.js'
import { DiagnosticCard } from './DiagnosticCard.js'
import type { Translate } from './Dialogs.js'

const LAYER_LABELS: Readonly<Record<DiagnosticLayer, string>> = {
  google_auth: '1. Google 身份认证',
  account_quota: '2. Google 账户额度',
  runtime_allocation: '3. Runtime 分配层',
  gpu_runtime: '4. GPU 运行时层',
  local_client: '5. 本地客户端连接',
  model_loading: '6. 模型引导加载层',
  model_inference: '7. 模型推理代理层',
  dsh_provider_config: '8. DSH Provider 配置',
}

function layerStatusTag(status: LayerHealthSummary['status']): { cls: string; label: string } {
  switch (status) {
    case 'ok':
      return { cls: 'dcm-tag dcm-tag-success', label: '正常' }
    case 'warning':
      return { cls: 'dcm-tag dcm-tag-warn', label: '注意' }
    case 'error':
      return { cls: 'dcm-tag dcm-tag-danger', label: '异常' }
    case 'not_applicable':
      return { cls: 'dcm-tag', label: '未启用' }
    default:
      return { cls: 'dcm-tag', label: '未知/空闲' }
  }
}

export function SessionsDiagnosticsView(props: {
  readonly data: SessionsDiagnosticsResponse
  readonly busy: boolean
  readonly t: Translate
  readonly onConnect: (target: string) => void
  readonly onDisconnect: () => void
  readonly onRequestTerminate: (runtime: RuntimeSession) => void
  readonly onRestartKernel: (sessionName: string) => void
  readonly onOpenUrl: (url: string) => void
  readonly onClearDiagnostics: () => void
  readonly onRefresh: () => void
}): ReactNode {
  const { data, busy, t } = props

  return (
    <>
      {/* Active Cloud Sessions */}
      <div className="dcm-section">
        <div className="dcm-section-head">
          <span className="dcm-section-title">
            {t('sessions.sectionTitle')} ({data.runtimes.length})
          </span>
        </div>

        {data.runtimes.length === 0 ? (
          <div className="dcm-surface dcm-hint" data-testid="sessions-empty">
            {t('sessions.empty')}
          </div>
        ) : (
          data.runtimes.map((rt) => {
            const target = rt.name ?? rt.endpoint
            const uptimeSec = rt.startedAt
              ? Math.max(0, Math.round((Date.now() - Date.parse(rt.startedAt)) / 1000))
              : null

            return (
              <div
                key={rt.endpoint}
                className={`dcm-surface ${rt.clientAttached ? 'dcm-surface-active' : ''}`}
                data-testid={`session-item-${target}`}
              >
                <div className="dcm-row">
                  <div className="dcm-row-tight">
                    <strong>{rt.name ?? rt.endpoint}</strong>
                    <span className="dcm-tag dcm-tag-info">{rt.hardwareLabel}</span>
                    <span className={`dcm-tag ${rt.origin === 'plugin_managed' ? 'dcm-tag-success' : 'dcm-tag-warn'}`}>
                      {rt.isOrphan
                        ? t('sessions.originOrphan')
                        : rt.origin === 'plugin_managed'
                          ? t('sessions.originPlugin')
                          : t('sessions.originExternal')}
                    </span>
                    {rt.clientAttached && <span className="dcm-tag dcm-tag-success">{t('status.connected')}</span>}
                  </div>
                </div>

                <div className="dcm-kv-list">
                  <div className="dcm-kv">
                    <span className="dcm-kv-k">Endpoint</span>
                    <span className="dcm-kv-v">{formatOwnText(rt, 'endpoint')}</span>
                  </div>
                  <div className="dcm-kv">
                    <span className="dcm-kv-k">Shape / Variant</span>
                    <span className="dcm-kv-v">{rt.shape} · {rt.variant}</span>
                  </div>
                  <div className="dcm-kv">
                    <span className="dcm-kv-k">Kernel</span>
                    <span className="dcm-kv-v">{formatOwnText(rt, 'kernelStatus', '暂不可获取')}</span>
                  </div>
                  <div className="dcm-kv">
                    <span className="dcm-kv-k">{t('runtime.uptime')}</span>
                    <span className="dcm-kv-v">{uptimeSec !== null ? formatElapsedClock(uptimeSec) : '暂不可获取'}</span>
                  </div>
                </div>

                <div className="dcm-row-tight">
                  {rt.clientAttached ? (
                    <button type="button" className="dcm-btn" disabled={busy} onClick={props.onDisconnect}>
                      {t('runtime.disconnect')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="dcm-btn dcm-btn-primary"
                      disabled={busy}
                      onClick={() => props.onConnect(target)}
                    >
                      {t('gpu.connectExisting')}
                    </button>
                  )}

                  <button type="button" className="dcm-btn" onClick={() => props.onOpenUrl(rt.colabWebUrl)}>
                    <ExternalLinkIcon />
                    {t('runtime.openBrowser')}
                  </button>

                  {rt.name && (
                    <button
                      type="button"
                      className="dcm-btn"
                      disabled={busy}
                      onClick={() => props.onRestartKernel(rt.name!)}
                    >
                      {t('runtime.restartKernel')}
                    </button>
                  )}

                  <button
                    type="button"
                    className="dcm-btn dcm-btn-danger"
                    disabled={busy}
                    data-testid={`terminate-session-${target}`}
                    onClick={() => props.onRequestTerminate(rt)}
                  >
                    {t('runtime.terminate')}
                  </button>
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* Optional Local Model Proxy Adapter */}
      <div className="dcm-section">
        <div className="dcm-section-head">
          <span className="dcm-section-title">{t('sessions.modelAdapterTitle')}</span>
          <span className={`dcm-tag ${data.modelService.proxyState === 'error' ? 'dcm-tag-danger' : data.modelService.configured ? 'dcm-tag-info' : ''}`}>
            {data.modelService.proxyState}
          </span>
        </div>
        <div className="dcm-surface" data-testid="model-adapter-card">
          {data.modelService.configured ? (
            <div className="dcm-kv-list">
              <div className="dcm-kv">
                <span className="dcm-kv-k">代理目录</span>
                <span className="dcm-kv-v">{data.modelService.serviceName ?? '—'}</span>
              </div>
              <div className="dcm-kv">
                <span className="dcm-kv-k">关联会话名</span>
                <span className="dcm-kv-v">
                  {data.modelService.sessionName ?? '—'} ({data.modelService.runtimeDetected ? '云端存活' : '当前未运行'})
                </span>
              </div>
              <div className="dcm-kv">
                <span className="dcm-kv-k">配置模型</span>
                <span className="dcm-kv-v">{data.modelService.configuredModel ?? '—'}</span>
              </div>
              {data.modelService.lastSummary && (
                <div className="dcm-kv">
                  <span className="dcm-kv-k">最近日志</span>
                  <span className="dcm-kv-v">{data.modelService.lastSummary}</span>
                </div>
              )}
            </div>
          ) : null}
          <p className="dcm-hint">{data.modelService.note}</p>
        </div>
      </div>

      {/* 8-Layer Health Matrix */}
      <div className="dcm-section">
        <div className="dcm-section-head">
          <span className="dcm-section-title">{t('sessions.layersTitle')}</span>
        </div>
        <div className="dcm-surface" data-testid="diagnostic-layers">
          <div className="dcm-kv-list">
            {data.layers.map((item) => {
              const badge = layerStatusTag(item.status)
              return (
                <div key={item.layer} className="dcm-kv">
                  <span className="dcm-kv-k">{LAYER_LABELS[item.layer]}</span>
                  <span className="dcm-kv-v">
                    <span className={badge.cls} style={{ marginRight: 6 }}>{badge.label}</span>
                    {item.summary}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Diagnostic Error Log */}
      <div className="dcm-section">
        <div className="dcm-section-head">
          <span className="dcm-section-title">{t('sessions.diagnosticsTitle')}</span>
          {data.diagnostics.length > 0 && (
            <button type="button" className="dcm-btn dcm-btn-ghost" onClick={props.onClearDiagnostics}>
              {t('diag.clearAll')}
            </button>
          )}
        </div>
        {data.diagnostics.length === 0 ? (
          <div className="dcm-surface dcm-hint">{t('sessions.diagnosticsEmpty')}</div>
        ) : (
          data.diagnostics.map((err) => (
            <DiagnosticCard key={err.id} error={err} t={t} onRetry={props.onRefresh} />
          ))
        )}
      </div>

      {/* Official Colab Links */}
      <div className="dcm-section">
        <div className="dcm-section-head">
          <span className="dcm-section-title">{t('sessions.officialTitle')}</span>
        </div>
        <div className="dcm-row-tight">
          <button type="button" className="dcm-btn" onClick={() => props.onOpenUrl(data.officialLinks.colabHome)}>
            <ExternalLinkIcon /> {t('sessions.openColabHome')}
          </button>
          <button type="button" className="dcm-btn" onClick={() => props.onOpenUrl(data.officialLinks.manageSessions)}>
            <ExternalLinkIcon /> {t('sessions.openManageSessions')}
          </button>
          <button type="button" className="dcm-btn" onClick={() => props.onOpenUrl(data.officialLinks.tos)}>
            <ExternalLinkIcon /> {t('sessions.openTos')}
          </button>
          <button type="button" className="dcm-btn" onClick={() => props.onOpenUrl(data.officialLinks.faq)}>
            <ExternalLinkIcon /> {t('sessions.openFaq')}
          </button>
          <button type="button" className="dcm-btn" onClick={() => props.onOpenUrl(data.officialLinks.googleAiPlans)}>
            <ExternalLinkIcon /> {t('sessions.openPlans')}
          </button>
        </div>
      </div>
    </>
  )
}
