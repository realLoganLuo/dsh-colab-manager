/**
 * DSH token-native stylesheet for DSH Colab Manager.
 * Adapts automatically to Dark Mode and Light Mode via `--dsw-*` tokens,
 * matches native guide card proportions, and supports narrow sidebar panes without horizontal overflow.
 */

export const STYLE_ELEMENT_ID = 'dsh-colab-manager-styles'

export const PANEL_CSS = `
/* Native Right-Sidebar Guide Entry Card (matches GuideBody.module.css & TerminalGuide.module.css) */
.dcm-guide-entry {
  position: relative;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  min-height: 56px;
  padding: 14px 20px;
  color: var(--dsw-alias-label-primary, #eceef2);
  font: inherit;
  text-align: left;
  background: var(--dsw-alias-bg-layer-1, rgba(255, 255, 255, 0.04));
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(255, 255, 255, 0.1));
  border-radius: var(--dsl-guide-entry-radius, var(--dsw-radius-xl, 20px));
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}
@media (hover: hover) {
  .dcm-guide-entry:hover {
    background: var(--dsw-alias-interactive-bg-hover, rgba(255, 255, 255, 0.07));
  }
}
.dcm-guide-entry:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, #4d6bfe);
  outline-offset: 2px;
}
.dcm-guide-icon {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  color: var(--dsw-alias-label-secondary, #a6b2c7);
}
.dcm-guide-text {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.dcm-guide-title {
  overflow: hidden;
  font-size: 14px;
  line-height: 1.4;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: var(--dsw-alias-label-primary, #eceef2);
}
.dcm-guide-desc {
  overflow: hidden;
  font-size: 11px;
  line-height: 1.4;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: var(--dsw-alias-label-tertiary, #8b95a7);
}
.dcm-guide-status {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex: none;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  line-height: 1.4;
  background: var(--dsw-alias-bg-layer-2, rgba(255, 255, 255, 0.06));
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(255, 255, 255, 0.1));
  color: var(--dsw-alias-label-secondary, #a6b2c7);
  white-space: nowrap;
}

/* Bottom Status Bar Pill (conversation.input.dock) */
.dcm-dock-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 24px;
  max-width: 100%;
  padding: 0 9px;
  border-radius: 999px;
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(255, 255, 255, 0.12));
  background: var(--dsw-alias-bg-layer-1, rgba(255, 255, 255, 0.04));
  color: var(--dsw-alias-label-secondary, #a6b2c7);
  font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, sans-serif);
  font-size: 11.5px;
  line-height: 1;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}
.dcm-dock-pill:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(255, 255, 255, 0.08));
  color: var(--dsw-alias-label-primary, #eceef2);
}
.dcm-dock-pill:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, #4d6bfe);
  outline-offset: 1px;
}

.dcm-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  flex: none;
  background: var(--dsw-alias-label-tertiary, #8b95a7);
}
.dcm-dot-connected { background: var(--dsw-alias-state-success-primary, #22c55e); }
.dcm-dot-connecting { background: var(--dsw-alias-state-warn-primary, #f59e0b); }
.dcm-dot-error { background: var(--dsw-alias-state-error-primary, #ef4444); }
.dcm-dot-unauthenticated { background: var(--dsw-alias-state-warn-primary, #f59e0b); }

/* Tab Chip Title */
.dcm-tab-title-wrap {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

/* Main Panel Layout */
.dcm-root {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  width: 100%;
  overflow-x: hidden;
  color: var(--dsw-alias-label-primary, #eceef2);
  font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, sans-serif);
  font-size: 13px;
  line-height: 1.45;
  background: var(--dsw-alias-bg-base, transparent);
  box-sizing: border-box;
  container-type: inline-size;
}
.dcm-root *, .dcm-root *::before, .dcm-root *::after {
  box-sizing: border-box;
}

.dcm-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 11px 14px 10px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l3, rgba(255, 255, 255, 0.08));
  flex: none;
}
.dcm-toolbar-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.dcm-toolbar-title {
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dcm-toolbar-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
}

.dcm-tabs {
  display: flex;
  gap: 4px;
  padding: 7px 14px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l3, rgba(255, 255, 255, 0.08));
  flex: none;
  flex-wrap: wrap;
}
.dcm-tab {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: var(--dsw-radius-sm, 8px);
  border: 0.5px solid transparent;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #a6b2c7);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}
.dcm-tab:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(255, 255, 255, 0.06));
  color: var(--dsw-alias-label-primary, #eceef2);
}
.dcm-tab[aria-selected="true"] {
  background: var(--dsw-alias-bg-layer-2, rgba(255, 255, 255, 0.09));
  border-color: var(--dsw-alias-border-l3, rgba(255, 255, 255, 0.12));
  color: var(--dsw-alias-label-primary, #eceef2);
}
.dcm-tab-pill {
  padding: 0 5px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 600;
  background: var(--dsw-alias-bg-layer-1, rgba(255, 255, 255, 0.08));
  color: var(--dsw-alias-label-primary, #eceef2);
}

.dcm-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 12px 14px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.dcm-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.dcm-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.dcm-section-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--dsw-alias-label-secondary, #a6b2c7);
}

.dcm-surface {
  background: var(--dsw-alias-bg-layer-1, rgba(255, 255, 255, 0.04));
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(255, 255, 255, 0.1));
  border-radius: var(--dsw-radius-lg, 14px);
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}
.dcm-surface-active {
  border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary, #22c55e) 42%, transparent);
}
.dcm-surface-warn {
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f59e0b) 45%, transparent);
}
.dcm-surface-error {
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary, #ef4444) 45%, transparent);
}

.dcm-metric-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
@container (max-width: 320px) {
  .dcm-metric-grid {
    grid-template-columns: 1fr;
  }
}
.dcm-metric-box {
  padding: 8px 10px;
  border-radius: var(--dsw-radius-md, 10px);
  background: var(--dsw-alias-bg-layer-2, rgba(255, 255, 255, 0.03));
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(255, 255, 255, 0.07));
  min-width: 0;
}
.dcm-metric-label {
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary, #8b95a7);
  margin-bottom: 2px;
}
.dcm-metric-value {
  font-size: 15px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-primary, #eceef2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dcm-metric-sub {
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary, #8b95a7);
  margin-top: 2px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dcm-progress-track {
  width: 100%;
  height: 6px;
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-2, rgba(255, 255, 255, 0.08));
  overflow: hidden;
}
.dcm-progress-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--dsw-alias-brand-primary, #4d6bfe);
  transition: width 0.2s ease;
}
.dcm-progress-fill-warn { background: var(--dsw-alias-state-warn-primary, #f59e0b); }
.dcm-progress-fill-success { background: var(--dsw-alias-state-success-primary, #22c55e); }

.dcm-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
}
.dcm-row-tight {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  min-width: 0;
}

.dcm-kv-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.dcm-kv {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  font-size: 12px;
}
.dcm-kv-k {
  color: var(--dsw-alias-label-tertiary, #8b95a7);
  flex: none;
}
.dcm-kv-v {
  color: var(--dsw-alias-label-primary, #eceef2);
  text-align: right;
  word-break: break-word;
  min-width: 0;
}

.dcm-gpu-row {
  padding: 10px 12px;
  border-radius: var(--dsw-radius-md, 12px);
  background: var(--dsw-alias-bg-layer-1, rgba(255, 255, 255, 0.035));
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(255, 255, 255, 0.09));
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
}
.dcm-gpu-row-connected {
  border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary, #22c55e) 42%, transparent);
}
.dcm-gpu-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}
.dcm-gpu-head-left {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  flex: 1 1 auto;
  min-width: 0;
}
.dcm-gpu-head-badge {
  flex: none;
}
.dcm-gpu-code {
  font-size: 14px;
  font-weight: 650;
  color: var(--dsw-alias-label-primary, #eceef2);
}
.dcm-gpu-name {
  font-size: 12px;
  color: var(--dsw-alias-label-secondary, #a6b2c7);
}
.dcm-gpu-meta {
  font-size: 11.5px;
  color: var(--dsw-alias-label-tertiary, #8b95a7);
}

.dcm-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 500;
  line-height: 1.35;
  white-space: nowrap;
  background: var(--dsw-alias-bg-layer-2, rgba(255, 255, 255, 0.07));
  color: var(--dsw-alias-label-secondary, #a6b2c7);
}
.dcm-tag-success {
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary, #22c55e) 15%, transparent);
  color: var(--dsw-alias-state-success-primary, #34d399);
}
.dcm-tag-warn {
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f59e0b) 15%, transparent);
  color: var(--dsw-alias-state-warn-primary, #fbbf24);
}
.dcm-tag-danger {
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #ef4444) 15%, transparent);
  color: var(--dsw-alias-state-error-primary, #f87171);
}
.dcm-tag-info {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4d6bfe) 12%, transparent);
  color: var(--dsw-alias-state-business-primary, #6b8afd);
}

.dcm-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 28px;
  padding: 0 10px;
  border-radius: var(--dsw-radius-sm, 8px);
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(255, 255, 255, 0.14));
  background: var(--dsw-alias-bg-layer-2, rgba(255, 255, 255, 0.06));
  color: var(--dsw-alias-label-primary, #eceef2);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}
.dcm-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(255, 255, 255, 0.11));
}
.dcm-btn:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, #4d6bfe);
  outline-offset: 1px;
}
.dcm-btn:disabled {
  opacity: 0.48;
  cursor: not-allowed;
}
.dcm-btn-primary {
  background: var(--dsw-alias-button-primary-fill, #4d6bfe);
  border-color: transparent;
  color: var(--dsw-alias-label-primary-foreground, #111318);
  font-weight: 550;
}
.dcm-btn-primary:hover:not(:disabled) {
  background: var(--dsw-alias-button-primary-hover, #3b58e8);
}
.dcm-btn-danger {
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary, #ef4444) 42%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #ef4444) 10%, transparent);
  color: var(--dsw-alias-state-error-primary, #f87171);
}
.dcm-btn-danger:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #ef4444) 19%, transparent);
}
.dcm-btn-ghost {
  background: transparent;
  border-color: transparent;
  color: var(--dsw-alias-label-secondary, #a6b2c7);
}
.dcm-btn-ghost:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(255, 255, 255, 0.07));
  color: var(--dsw-alias-label-primary, #eceef2);
}

.dcm-banner {
  padding: 9px 11px;
  border-radius: var(--dsw-radius-md, 10px);
  font-size: 12px;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}
.dcm-banner-info {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary, #4d6bfe) 12%, transparent);
  border: 0.5px solid color-mix(in srgb, var(--dsw-alias-brand-primary, #4d6bfe) 35%, transparent);
}
.dcm-banner-success {
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary, #22c55e) 12%, transparent);
  border: 0.5px solid color-mix(in srgb, var(--dsw-alias-state-success-primary, #22c55e) 35%, transparent);
}
.dcm-banner-warn {
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f59e0b) 12%, transparent);
  border: 0.5px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f59e0b) 38%, transparent);
}
.dcm-banner-error {
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #ef4444) 12%, transparent);
  border: 0.5px solid color-mix(in srgb, var(--dsw-alias-state-error-primary, #ef4444) 38%, transparent);
}

.dcm-hint {
  margin: 0;
  font-size: 11.5px;
  color: var(--dsw-alias-label-tertiary, #8b95a7);
  line-height: 1.45;
}

.dcm-input, .dcm-select {
  width: 100%;
  height: 30px;
  padding: 0 9px;
  border-radius: var(--dsw-radius-sm, 8px);
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(255, 255, 255, 0.14));
  background: var(--dsw-alias-bg-layer-2, rgba(255, 255, 255, 0.04));
  color: var(--dsw-alias-label-primary, #eceef2);
  font: inherit;
  font-size: 12px;
  outline: none;
}
.dcm-input:focus, .dcm-select:focus {
  border-color: var(--dsw-alias-brand-primary, #4d6bfe);
}

.dcm-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.dcm-field-label {
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary, #a6b2c7);
}
.dcm-check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--dsw-alias-label-primary, #eceef2);
  cursor: pointer;
}

.dcm-code-pre {
  margin: 0;
  padding: 8px;
  border-radius: var(--dsw-radius-sm, 8px);
  background: var(--dsw-alias-bg-layer-2, rgba(0, 0, 0, 0.25));
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(255, 255, 255, 0.08));
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  line-height: 1.45;
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--dsw-alias-label-secondary, #a6b2c7);
}

.dcm-list {
  margin: 0;
  padding-left: 16px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary, #a6b2c7);
}

.dcm-empty {
  padding: 20px 12px;
  text-align: center;
  color: var(--dsw-alias-label-tertiary, #8b95a7);
  font-size: 12.5px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

/* Modal Backdrop & Dialog */
.dcm-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 9999;
  background: var(--dsw-alias-bg-mask-1, rgba(0, 0, 0, 0.55));
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.dcm-modal {
  width: 100%;
  max-width: 420px;
  background: var(--dsw-alias-bg-overlay, #1f232b);
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(255, 255, 255, 0.16));
  border-radius: var(--dsw-radius-xl, 16px);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  color: var(--dsw-alias-label-primary, #eceef2);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
}
.dcm-modal-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 14.5px;
  font-weight: 650;
}
.dcm-modal-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 4px;
}

/* Waitlist Target Chips & Controls */
.dcm-chip-group {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.dcm-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 10px;
  border-radius: 999px;
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(255, 255, 255, 0.14));
  background: var(--dsw-alias-bg-layer-2, rgba(255, 255, 255, 0.04));
  color: var(--dsw-alias-label-secondary, #a6b2c7);
  font: inherit;
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}
.dcm-chip:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(255, 255, 255, 0.09));
  color: var(--dsw-alias-label-primary, #eceef2);
}
.dcm-chip-selected {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary, #4d6bfe) 18%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary, #4d6bfe) 55%, transparent);
  color: var(--dsw-alias-label-primary, #eceef2);
}
.dcm-chip:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* Waitlist Claimed Inline Banner */
.dcm-waitlist-claimed {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border-radius: var(--dsw-radius-md, 10px);
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary, #22c55e) 11%, transparent);
  border: 0.5px solid color-mix(in srgb, var(--dsw-alias-state-success-primary, #22c55e) 45%, transparent);
}
.dcm-countdown-text {
  font-variant-numeric: tabular-nums;
  font-weight: 650;
}

/* Global Top-Right Waitlist Popup Notification */
.dcm-toast {
  position: fixed;
  top: 16px;
  right: 16px;
  z-index: 10000;
  width: 340px;
  max-width: calc(100vw - 32px);
  background: var(--dsw-alias-bg-overlay, #1f232b);
  color: var(--dsw-alias-label-primary, #eceef2);
  font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, sans-serif);
  font-size: 13px;
  line-height: 1.45;
  border-radius: var(--dsw-radius-xl, 14px);
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(255, 255, 255, 0.16));
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.36);
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-sizing: border-box;
}
.dcm-toast *, .dcm-toast *::before, .dcm-toast *::after {
  box-sizing: border-box;
}
.dcm-toast-claimed {
  border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary, #22c55e) 55%, transparent);
}
.dcm-toast-auto-released {
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f59e0b) 50%, transparent);
}
.dcm-toast-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.dcm-toast-title {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  font-weight: 650;
  min-width: 0;
}
.dcm-toast-meta {
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary, #a6b2c7);
  word-break: break-word;
}
.dcm-toast-urgent {
  margin: 0;
  font-size: 12.5px;
  font-weight: 550;
  color: var(--dsw-alias-label-primary, #eceef2);
  font-variant-numeric: tabular-nums;
}
.dcm-toast-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dcm-toast-actions .dcm-btn-primary {
  flex: 1 1 auto;
}
`

export function ensureStyles(): () => void {
  if (typeof document === 'undefined') return () => {}
  let el = document.getElementById(STYLE_ELEMENT_ID) as HTMLStyleElement | null
  if (!el) {
    el = document.createElement('style')
    el.id = STYLE_ELEMENT_ID
    el.textContent = PANEL_CSS
    document.head.appendChild(el)
  }
  return () => {
    el?.remove()
  }
}
