/**
 * Structured diagnostic error card displaying clear explanation, causes, suggestions,
 * retry button, expandable redacted technical details, request ID, and copy-log action.
 */
import { useState, type ReactNode } from 'react'
import type { DiagnosticError } from '../../shared/types.js'
import { AlertIcon, CopyIcon } from '../icons.js'
import type { Translate } from './Dialogs.js'

export function DiagnosticCard(props: {
  readonly error: DiagnosticError
  readonly t: Translate
  readonly onRetry?: () => void
}): ReactNode {
  const { error, t, onRetry } = props
  const [expanded, setExpanded] = useState(false)
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    const payload = JSON.stringify(
      {
        code: error.code,
        layer: error.layer,
        httpStatus: error.httpStatus ?? null,
        requestId: error.requestId,
        timestamp: error.timestamp,
        message: error.message,
        technicalDetails: error.technicalDetails,
      },
      null,
      2,
    )
    try {
      await navigator.clipboard.writeText(payload)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard unavailable in restricted context
    }
  }

  return (
    <div className="dcm-surface dcm-surface-error" data-testid="diagnostic-card" data-error-code={error.code}>
      <div className="dcm-row">
        <div className="dcm-row-tight">
          <AlertIcon size={15} />
          <strong>{error.title}</strong>
        </div>
        <div className="dcm-row-tight">
          <span className="dcm-tag dcm-tag-danger">{error.code}</span>
          {error.httpStatus && <span className="dcm-tag">HTTP {error.httpStatus}</span>}
        </div>
      </div>

      <div>{error.message}</div>

      {error.causes.length > 0 && (
        <div>
          <div className="dcm-field-label">{t('diag.causes')}</div>
          <ul className="dcm-list">
            {error.causes.map((c, idx) => (
              <li key={idx}>{c}</li>
            ))}
          </ul>
        </div>
      )}

      {error.suggestions.length > 0 && (
        <div>
          <div className="dcm-field-label">{t('diag.suggestions')}</div>
          <ul className="dcm-list">
            {error.suggestions.map((s, idx) => (
              <li key={idx}>{s}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="dcm-row">
        <span className="dcm-hint">
          {error.requestId} · {new Date(error.timestamp).toLocaleTimeString()}
        </span>
        <div className="dcm-row-tight">
          <button type="button" className="dcm-btn dcm-btn-ghost" onClick={() => setExpanded((v) => !v)}>
            {t('diag.details')}
          </button>
          <button type="button" className="dcm-btn" onClick={() => void handleCopy()}>
            <CopyIcon />
            {copied ? t('diag.copied') : t('diag.copyLog')}
          </button>
          {onRetry && (
            <button type="button" className="dcm-btn dcm-btn-primary" onClick={onRetry}>
              {t('diag.retry')}
            </button>
          )}
        </div>
      </div>

      {expanded && <pre className="dcm-code-pre">{error.technicalDetails}</pre>}
    </div>
  )
}
