/**
 * dsh-colab-manager v0.2.0
 * DeepSeek Harness client bundle (__ModuleLoader__ CJS factory).
 * License: Apache-2.0
 */
window.__ModuleLoader__.load({
  id: "dsh-colab-manager",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __hasOwnProp = Object.prototype.hasOwnProperty;
function __accessProp(key) {
  return this[key];
}
var __toCommonJS = (from) => {
  var entry = (__moduleCache ??= new WeakMap).get(from), desc;
  if (entry)
    return entry;
  entry = __defProp({}, "__esModule", { value: true });
  if (from && typeof from === "object" || typeof from === "function") {
    for (var key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(entry, key))
        __defProp(entry, key, {
          get: __accessProp.bind(from, key),
          enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
        });
  }
  __moduleCache.set(from, entry);
  return entry;
};
var __moduleCache;
var __returnValue = (v) => v;
function __exportSetter(name, newValue) {
  this[name] = __returnValue.bind(null, newValue);
}
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, {
      get: all[name],
      enumerable: true,
      configurable: true,
      set: __exportSetter.bind(all, name)
    });
};

// src/client/index.tsx
var exports_client = {};
__export(exports_client, {
  name: () => name,
  inject: () => inject,
  apply: () => apply
});
module.exports = __toCommonJS(exports_client);
var import_react7 = require("react");
var import_react_dom = require("react-dom");

// src/shared/estimator.ts
function estimateRemainingHours(input) {
  const { remainingCu, burnRatePerHour, expiresAtIso } = input;
  const nowMs = input.nowMs ?? Date.now();
  const provenance = input.rateProvenance ?? "local_estimate";
  if (remainingCu === null || remainingCu === undefined || !Number.isFinite(remainingCu)) {
    return { hours: null, cappedByExpiry: false, reason: "balance_unknown", provenance: "unavailable" };
  }
  if (remainingCu <= 0) {
    return { hours: 0, cappedByExpiry: false, reason: "balance_zero", provenance };
  }
  if (burnRatePerHour === null || burnRatePerHour === undefined || !Number.isFinite(burnRatePerHour)) {
    return { hours: null, cappedByExpiry: false, reason: "rate_unknown", provenance: "unavailable" };
  }
  if (burnRatePerHour <= 0) {
    return { hours: null, cappedByExpiry: false, reason: "rate_zero", provenance: "unavailable" };
  }
  let hours = remainingCu / burnRatePerHour;
  let cappedByExpiry = false;
  if (expiresAtIso) {
    const expMs = Date.parse(expiresAtIso);
    if (Number.isFinite(expMs)) {
      const hoursUntilExpiry = (expMs - nowMs) / 3600000;
      if (hoursUntilExpiry <= 0) {
        return { hours: 0, cappedByExpiry: true, reason: "expired", provenance };
      }
      if (hoursUntilExpiry < hours) {
        hours = hoursUntilExpiry;
        cappedByExpiry = true;
      }
    }
  }
  return { hours, cappedByExpiry, reason: "ok", provenance };
}
function formatEstimatedDuration(hours, locale = "zh-CN") {
  if (hours === null || hours === undefined || !Number.isFinite(hours) || hours < 0) {
    return locale === "en-US" ? "Unable to estimate" : "当前无法估算";
  }
  if (hours === 0) {
    return locale === "en-US" ? "0 minutes" : "0 分钟";
  }
  const totalMinutes = Math.round(hours * 60);
  if (totalMinutes >= 24 * 60) {
    const days = Math.floor(totalMinutes / (24 * 60));
    const remHours = Math.floor(totalMinutes % (24 * 60) / 60);
    if (locale === "en-US") {
      return remHours > 0 ? `Est. ${days}d ${remHours}h` : `Est. ${days}d`;
    }
    return remHours > 0 ? `预计 ${days} 天 ${remHours} 小时` : `预计 ${days} 天`;
  }
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (locale === "en-US") {
    if (h === 0)
      return `Est. ${m}m`;
    if (m === 0)
      return `Est. ${h}h`;
    return `Est. ${h}h ${m}m`;
  }
  if (h === 0)
    return `预计 ${m} 分钟`;
  if (m === 0)
    return `预计 ${h} 小时`;
  return `预计 ${h} 小时 ${m} 分钟`;
}
function formatElapsedClock(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return "—";
  }
  const s = Math.floor(seconds);
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor(s % 3600 / 60);
  const secs = s % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

// src/client/api.ts
class ColabClientError extends Error {
  diagnostic;
  constructor(message, diagnostic = null) {
    super(message);
    this.name = "ColabClientError";
    this.diagnostic = diagnostic;
  }
}
async function callRoute(path, body = {}, signal) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    ...signal ? { signal } : {}
  });
  let parsed = null;
  try {
    parsed = await response.json();
  } catch {
    parsed = null;
  }
  if (!response.ok) {
    const diag = parsed && !parsed.ok ? parsed.error : null;
    throw new ColabClientError(diag?.message ?? `HTTP ${response.status}`, diag);
  }
  if (!parsed || parsed.ok !== true) {
    const diag = parsed && !parsed.ok ? parsed.error : null;
    throw new ColabClientError(diag?.message ?? "服务返回数据格式异常", diag);
  }
  return parsed.value;
}
function apiGetOverview(forceRefresh = false, signal) {
  return callRoute("api/dsh-colab-manager/overview", { forceRefresh }, signal);
}
function apiGetSessions(signal) {
  return callRoute("api/dsh-colab-manager/sessions", {}, signal);
}
function apiCreateRuntime(input, signal) {
  return callRoute("api/dsh-colab-manager/runtime/create", input, signal);
}
function apiConnectRuntime(target, signal) {
  return callRoute("api/dsh-colab-manager/runtime/connect", { target }, signal);
}
function apiDisconnectRuntime(signal) {
  return callRoute("api/dsh-colab-manager/runtime/disconnect", {}, signal);
}
function apiReconnectRuntime(target, signal) {
  return callRoute("api/dsh-colab-manager/runtime/reconnect", target ? { target } : {}, signal);
}
function apiTerminateRuntime(target, confirmed, signal) {
  return callRoute("api/dsh-colab-manager/runtime/terminate", { target, confirmed }, signal);
}
function apiSwitchGpu(input, signal) {
  return callRoute("api/dsh-colab-manager/runtime/switch", input, signal);
}
function apiRestartKernel(sessionName, signal) {
  return callRoute("api/dsh-colab-manager/runtime/restart-kernel", { sessionName }, signal);
}
function apiGetMetrics(sessionName, signal) {
  return callRoute("api/dsh-colab-manager/runtime/metrics", { sessionName }, signal);
}
function apiStartLogin() {
  return callRoute("api/dsh-colab-manager/auth/login", {});
}
function apiSignOut(signal) {
  return callRoute("api/dsh-colab-manager/auth/logout", {}, signal);
}
function apiGetSettings(signal) {
  return callRoute("api/dsh-colab-manager/settings/get", {}, signal);
}
function apiUpdateSettings(patch) {
  return callRoute("api/dsh-colab-manager/settings/update", patch);
}
function apiResetSettings() {
  return callRoute("api/dsh-colab-manager/settings/reset", {});
}
function apiClearCache() {
  return callRoute("api/dsh-colab-manager/cache/clear", {});
}
function apiClearDiagnostics() {
  return callRoute("api/dsh-colab-manager/diagnostics/clear", {});
}
function apiProbeAvailability(targets, signal) {
  return callRoute("api/dsh-colab-manager/availability/probe", targets && targets.length > 0 ? { targets: [...targets] } : {}, signal);
}
function apiStopAvailabilityProbe() {
  return callRoute("api/dsh-colab-manager/availability/stop", {});
}
function apiGetAvailabilityStatus(signal) {
  return callRoute("api/dsh-colab-manager/availability/status", {}, signal);
}
function apiStartWaitlist(input, signal) {
  return callRoute("api/dsh-colab-manager/waitlist/start", input, signal);
}
function apiStopWaitlist(signal) {
  return callRoute("api/dsh-colab-manager/waitlist/stop", {}, signal);
}
function apiAcknowledgeWaitlist(signal) {
  return callRoute("api/dsh-colab-manager/waitlist/acknowledge", {}, signal);
}
function apiReleaseWaitlist(signal) {
  return callRoute("api/dsh-colab-manager/waitlist/release", {}, signal);
}

// src/client/ColabManagerPanel.tsx
var import_react5 = require("react");

// src/shared/state-machine.ts
var AUTH_TRANSITIONS = {
  UNAUTHENTICATED: new Set(["AUTHENTICATING", "AUTHENTICATED", "ERROR"]),
  AUTHENTICATING: new Set(["AUTHENTICATED", "UNAUTHENTICATED", "ERROR"]),
  AUTHENTICATED: new Set(["EXPIRED", "UNAUTHENTICATED", "AUTHENTICATING", "ERROR"]),
  EXPIRED: new Set(["AUTHENTICATING", "AUTHENTICATED", "UNAUTHENTICATED", "ERROR"]),
  ERROR: new Set(["AUTHENTICATING", "AUTHENTICATED", "UNAUTHENTICATED", "EXPIRED"])
};
var RUNTIME_TRANSITIONS = {
  DISCONNECTED: new Set(["ALLOCATING", "CONNECTING", "RECONNECTING", "CONNECTED", "ERROR", "UNKNOWN"]),
  ALLOCATING: new Set(["INITIALIZING", "CONNECTING", "CONNECTED", "DISCONNECTED", "ERROR", "UNKNOWN"]),
  INITIALIZING: new Set(["CONNECTING", "CONNECTED", "TERMINATED", "ERROR", "UNKNOWN"]),
  CONNECTING: new Set(["CONNECTED", "DISCONNECTED", "ERROR", "EXPIRED", "UNKNOWN"]),
  CONNECTED: new Set(["DISCONNECTING", "TERMINATING", "RECONNECTING", "DISCONNECTED", "TERMINATED", "EXPIRED", "ERROR", "UNKNOWN"]),
  RECONNECTING: new Set(["CONNECTED", "DISCONNECTED", "TERMINATED", "EXPIRED", "ERROR", "UNKNOWN"]),
  DISCONNECTING: new Set(["DISCONNECTED", "CONNECTED", "ERROR"]),
  TERMINATING: new Set(["TERMINATED", "DISCONNECTED", "ERROR", "UNKNOWN"]),
  TERMINATED: new Set(["DISCONNECTED", "ALLOCATING", "CONNECTING", "UNKNOWN"]),
  EXPIRED: new Set(["DISCONNECTED", "ALLOCATING", "CONNECTING", "RECONNECTING", "UNKNOWN"]),
  ERROR: new Set(["DISCONNECTED", "ALLOCATING", "CONNECTING", "RECONNECTING", "TERMINATING", "CONNECTED", "UNKNOWN"]),
  UNKNOWN: new Set(["DISCONNECTED", "ALLOCATING", "INITIALIZING", "CONNECTING", "CONNECTED", "RECONNECTING", "TERMINATING", "TERMINATED", "EXPIRED", "ERROR"])
};
function deriveConnectionBadge(params) {
  if (params.authState === "UNAUTHENTICATED" || params.authState === "EXPIRED") {
    return "unauthenticated";
  }
  if (params.runtimeState === "ALLOCATING" || params.runtimeState === "INITIALIZING" || params.runtimeState === "CONNECTING" || params.runtimeState === "RECONNECTING") {
    return "connecting";
  }
  if (params.hasAttachedRuntime && params.runtimeState === "CONNECTED") {
    return "connected";
  }
  if (params.hasError || params.runtimeState === "ERROR" || params.authState === "ERROR") {
    return "error";
  }
  return "disconnected";
}

// src/client/components/DiagnosticCard.tsx
var import_react = require("react");

// src/client/icons.tsx
var jsx_runtime = require("react/jsx-runtime");
function GpuChipIcon({ size = 22, className }) {
  return /* @__PURE__ */ jsx_runtime.jsxs("svg", {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    "aria-hidden": "true",
    focusable: "false",
    className,
    children: [
      /* @__PURE__ */ jsx_runtime.jsx("rect", {
        x: "5.5",
        y: "6.5",
        width: "13",
        height: "11",
        rx: "2.4",
        stroke: "currentColor",
        strokeWidth: "1.5"
      }),
      /* @__PURE__ */ jsx_runtime.jsx("rect", {
        x: "8.8",
        y: "9.6",
        width: "6.4",
        height: "4.8",
        rx: "1",
        stroke: "#F9AB00",
        strokeWidth: "1.4"
      }),
      /* @__PURE__ */ jsx_runtime.jsx("path", {
        d: "M9 3.8V6.5M12 3.8V6.5M15 3.8V6.5M9 17.5V20.2M12 17.5V20.2M15 17.5V20.2M2.8 10H5.5M2.8 14H5.5M18.5 10H21.2M18.5 14H21.2",
        stroke: "currentColor",
        strokeWidth: "1.4",
        strokeLinecap: "round"
      })
    ]
  });
}
function RefreshIcon({ size = 14, className }) {
  return /* @__PURE__ */ jsx_runtime.jsx("svg", {
    width: size,
    height: size,
    viewBox: "0 0 16 16",
    fill: "none",
    "aria-hidden": "true",
    className,
    children: /* @__PURE__ */ jsx_runtime.jsx("path", {
      d: "M13 8a5 5 0 1 1-1.3-3.35M13 2.8v2.6h-2.6",
      stroke: "currentColor",
      strokeWidth: "1.4",
      strokeLinecap: "round",
      strokeLinejoin: "round"
    })
  });
}
function SettingsIcon({ size = 14, className }) {
  return /* @__PURE__ */ jsx_runtime.jsxs("svg", {
    width: size,
    height: size,
    viewBox: "0 0 16 16",
    fill: "none",
    "aria-hidden": "true",
    className,
    children: [
      /* @__PURE__ */ jsx_runtime.jsx("circle", {
        cx: "8",
        cy: "8",
        r: "2.2",
        stroke: "currentColor",
        strokeWidth: "1.35"
      }),
      /* @__PURE__ */ jsx_runtime.jsx("path", {
        d: "M8 2.2v1.4M8 12.4v1.4M2.2 8h1.4M12.4 8h1.4M3.9 3.9l1 1M11.1 11.1l1 1M12.1 3.9l-1 1M4.9 11.1l-1 1",
        stroke: "currentColor",
        strokeWidth: "1.35",
        strokeLinecap: "round"
      })
    ]
  });
}
function ExternalLinkIcon({ size = 13, className }) {
  return /* @__PURE__ */ jsx_runtime.jsx("svg", {
    width: size,
    height: size,
    viewBox: "0 0 16 16",
    fill: "none",
    "aria-hidden": "true",
    className,
    children: /* @__PURE__ */ jsx_runtime.jsx("path", {
      d: "M6.5 3.5H4a1.5 1.5 0 0 0-1.5 1.5v7A1.5 1.5 0 0 0 4 13.5h7a1.5 1.5 0 0 0 1.5-1.5V9.5M9.5 2.5h4v4M13.3 2.7L7.5 8.5",
      stroke: "currentColor",
      strokeWidth: "1.35",
      strokeLinecap: "round",
      strokeLinejoin: "round"
    })
  });
}
function AlertIcon({ size = 14, className }) {
  return /* @__PURE__ */ jsx_runtime.jsxs("svg", {
    width: size,
    height: size,
    viewBox: "0 0 16 16",
    fill: "none",
    "aria-hidden": "true",
    className,
    children: [
      /* @__PURE__ */ jsx_runtime.jsx("path", {
        d: "M8 2.3L14 13H2L8 2.3Z",
        stroke: "currentColor",
        strokeWidth: "1.35",
        strokeLinejoin: "round"
      }),
      /* @__PURE__ */ jsx_runtime.jsx("path", {
        d: "M8 6.3v3.1M8 11.2h.01",
        stroke: "currentColor",
        strokeWidth: "1.4",
        strokeLinecap: "round"
      })
    ]
  });
}
function CopyIcon({ size = 13, className }) {
  return /* @__PURE__ */ jsx_runtime.jsxs("svg", {
    width: size,
    height: size,
    viewBox: "0 0 16 16",
    fill: "none",
    "aria-hidden": "true",
    className,
    children: [
      /* @__PURE__ */ jsx_runtime.jsx("rect", {
        x: "5.5",
        y: "5.5",
        width: "8",
        height: "8",
        rx: "1.5",
        stroke: "currentColor",
        strokeWidth: "1.3"
      }),
      /* @__PURE__ */ jsx_runtime.jsx("path", {
        d: "M10.5 5.5V4A1.5 1.5 0 0 0 9 2.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5",
        stroke: "currentColor",
        strokeWidth: "1.3"
      })
    ]
  });
}

// src/client/components/DiagnosticCard.tsx
var jsx_runtime2 = require("react/jsx-runtime");
function DiagnosticCard(props) {
  const { error, t, onRetry } = props;
  const [expanded, setExpanded] = import_react.useState(false);
  const [copied, setCopied] = import_react.useState(false);
  const handleCopy = async () => {
    const payload = JSON.stringify({
      code: error.code,
      layer: error.layer,
      httpStatus: error.httpStatus ?? null,
      requestId: error.requestId,
      timestamp: error.timestamp,
      message: error.message,
      technicalDetails: error.technicalDetails
    }, null, 2);
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };
  return /* @__PURE__ */ jsx_runtime2.jsxs("div", {
    className: "dcm-surface dcm-surface-error",
    "data-testid": "diagnostic-card",
    "data-error-code": error.code,
    children: [
      /* @__PURE__ */ jsx_runtime2.jsxs("div", {
        className: "dcm-row",
        children: [
          /* @__PURE__ */ jsx_runtime2.jsxs("div", {
            className: "dcm-row-tight",
            children: [
              /* @__PURE__ */ jsx_runtime2.jsx(AlertIcon, {
                size: 15
              }),
              /* @__PURE__ */ jsx_runtime2.jsx("strong", {
                children: error.title
              })
            ]
          }),
          /* @__PURE__ */ jsx_runtime2.jsxs("div", {
            className: "dcm-row-tight",
            children: [
              /* @__PURE__ */ jsx_runtime2.jsx("span", {
                className: "dcm-tag dcm-tag-danger",
                children: error.code
              }),
              error.httpStatus && /* @__PURE__ */ jsx_runtime2.jsxs("span", {
                className: "dcm-tag",
                children: [
                  "HTTP ",
                  error.httpStatus
                ]
              })
            ]
          })
        ]
      }),
      /* @__PURE__ */ jsx_runtime2.jsx("div", {
        children: error.message
      }),
      error.causes.length > 0 && /* @__PURE__ */ jsx_runtime2.jsxs("div", {
        children: [
          /* @__PURE__ */ jsx_runtime2.jsx("div", {
            className: "dcm-field-label",
            children: t("diag.causes")
          }),
          /* @__PURE__ */ jsx_runtime2.jsx("ul", {
            className: "dcm-list",
            children: error.causes.map((c, idx) => /* @__PURE__ */ jsx_runtime2.jsx("li", {
              children: c
            }, idx))
          })
        ]
      }),
      error.suggestions.length > 0 && /* @__PURE__ */ jsx_runtime2.jsxs("div", {
        children: [
          /* @__PURE__ */ jsx_runtime2.jsx("div", {
            className: "dcm-field-label",
            children: t("diag.suggestions")
          }),
          /* @__PURE__ */ jsx_runtime2.jsx("ul", {
            className: "dcm-list",
            children: error.suggestions.map((s, idx) => /* @__PURE__ */ jsx_runtime2.jsx("li", {
              children: s
            }, idx))
          })
        ]
      }),
      /* @__PURE__ */ jsx_runtime2.jsxs("div", {
        className: "dcm-row",
        children: [
          /* @__PURE__ */ jsx_runtime2.jsxs("span", {
            className: "dcm-hint",
            children: [
              error.requestId,
              " · ",
              new Date(error.timestamp).toLocaleTimeString()
            ]
          }),
          /* @__PURE__ */ jsx_runtime2.jsxs("div", {
            className: "dcm-row-tight",
            children: [
              /* @__PURE__ */ jsx_runtime2.jsx("button", {
                type: "button",
                className: "dcm-btn dcm-btn-ghost",
                onClick: () => setExpanded((v) => !v),
                children: t("diag.details")
              }),
              /* @__PURE__ */ jsx_runtime2.jsxs("button", {
                type: "button",
                className: "dcm-btn",
                onClick: () => void handleCopy(),
                children: [
                  /* @__PURE__ */ jsx_runtime2.jsx(CopyIcon, {}),
                  copied ? t("diag.copied") : t("diag.copyLog")
                ]
              }),
              onRetry && /* @__PURE__ */ jsx_runtime2.jsx("button", {
                type: "button",
                className: "dcm-btn dcm-btn-primary",
                onClick: onRetry,
                children: t("diag.retry")
              })
            ]
          })
        ]
      }),
      expanded && /* @__PURE__ */ jsx_runtime2.jsx("pre", {
        className: "dcm-code-pre",
        children: error.technicalDetails
      })
    ]
  });
}

// src/client/components/Dialogs.tsx
var import_react2 = require("react");
var jsx_runtime3 = require("react/jsx-runtime");
function useBusySeconds(busy) {
  const [sec, setSec] = import_react2.useState(0);
  import_react2.useEffect(() => {
    if (!busy) {
      setSec(0);
      return;
    }
    const start = Date.now();
    const timer = setInterval(() => {
      setSec(Math.max(1, Math.floor((Date.now() - start) / 1000)));
    }, 1000);
    return () => clearInterval(timer);
  }, [busy]);
  return sec;
}
function CreateRuntimeModal(props) {
  const elapsedSec = useBusySeconds(props.busy);
  const { accelerator, highMem, busy, t } = props;
  return /* @__PURE__ */ jsx_runtime3.jsx("div", {
    className: "dcm-modal-backdrop",
    role: "dialog",
    "aria-modal": "true",
    "aria-label": t("modal.create.title"),
    children: /* @__PURE__ */ jsx_runtime3.jsxs("div", {
      className: "dcm-modal",
      "data-testid": "create-runtime-modal",
      children: [
        /* @__PURE__ */ jsx_runtime3.jsxs("div", {
          className: "dcm-modal-title",
          children: [
            /* @__PURE__ */ jsx_runtime3.jsx(AlertIcon, {
              size: 16
            }),
            /* @__PURE__ */ jsx_runtime3.jsx("span", {
              children: t("modal.create.title")
            })
          ]
        }),
        /* @__PURE__ */ jsx_runtime3.jsx("div", {
          className: "dcm-banner dcm-banner-warn",
          children: /* @__PURE__ */ jsx_runtime3.jsx("span", {
            children: t("modal.create.warning")
          })
        }),
        /* @__PURE__ */ jsx_runtime3.jsxs("div", {
          className: "dcm-kv-list",
          children: [
            /* @__PURE__ */ jsx_runtime3.jsxs("div", {
              className: "dcm-kv",
              children: [
                /* @__PURE__ */ jsx_runtime3.jsx("span", {
                  className: "dcm-kv-k",
                  children: t("runtime.gpu")
                }),
                /* @__PURE__ */ jsx_runtime3.jsxs("span", {
                  className: "dcm-kv-v",
                  children: [
                    accelerator.code,
                    " (",
                    accelerator.displayName,
                    ")"
                  ]
                })
              ]
            }),
            /* @__PURE__ */ jsx_runtime3.jsxs("div", {
              className: "dcm-kv",
              children: [
                /* @__PURE__ */ jsx_runtime3.jsx("span", {
                  className: "dcm-kv-k",
                  children: t("gpu.vram")
                }),
                /* @__PURE__ */ jsx_runtime3.jsx("span", {
                  className: "dcm-kv-v",
                  children: accelerator.vramLabel
                })
              ]
            }),
            /* @__PURE__ */ jsx_runtime3.jsxs("div", {
              className: "dcm-kv",
              children: [
                /* @__PURE__ */ jsx_runtime3.jsx("span", {
                  className: "dcm-kv-k",
                  children: t("gpu.highMem")
                }),
                /* @__PURE__ */ jsx_runtime3.jsx("span", {
                  className: "dcm-kv-v",
                  children: accelerator.highMemOnly ? t("gpu.highMemOnly") : highMem ? "High-RAM" : "Standard"
                })
              ]
            })
          ]
        }),
        busy && /* @__PURE__ */ jsx_runtime3.jsx("div", {
          className: "dcm-banner dcm-banner-info",
          "data-testid": "create-progress-banner",
          children: /* @__PURE__ */ jsx_runtime3.jsxs("span", {
            children: [
              "正在向 Google Colab 申请 ",
              accelerator.code,
              "（已等待 ",
              elapsedSec,
              "s，通常需 10–35s；若目标卡容量紧张将自动返回结果，也可点击「取消」中止）"
            ]
          })
        }),
        /* @__PURE__ */ jsx_runtime3.jsxs("div", {
          className: "dcm-modal-footer",
          children: [
            /* @__PURE__ */ jsx_runtime3.jsx("button", {
              type: "button",
              className: "dcm-btn",
              onClick: props.onCancel,
              children: t("modal.cancel")
            }),
            /* @__PURE__ */ jsx_runtime3.jsx("button", {
              type: "button",
              className: "dcm-btn dcm-btn-primary",
              disabled: busy,
              "data-testid": "confirm-create-runtime",
              onClick: () => props.onConfirm(),
              children: busy ? `${t("gpu.working")} (${elapsedSec}s)` : t("modal.create.confirm")
            })
          ]
        })
      ]
    })
  });
}
function TerminateRuntimeModal(props) {
  const { runtime, busy, t } = props;
  const elapsedSec = useBusySeconds(busy);
  const uptimeSeconds = runtime.startedAt ? Math.max(0, Math.round((Date.now() - Date.parse(runtime.startedAt)) / 1000)) : null;
  const isBusyKernel = typeof runtime.kernelStatus === "string" && runtime.kernelStatus.startsWith("BUSY");
  return /* @__PURE__ */ jsx_runtime3.jsx("div", {
    className: "dcm-modal-backdrop",
    role: "dialog",
    "aria-modal": "true",
    "aria-label": t("modal.terminate.title"),
    children: /* @__PURE__ */ jsx_runtime3.jsxs("div", {
      className: "dcm-modal",
      "data-testid": "terminate-runtime-modal",
      children: [
        /* @__PURE__ */ jsx_runtime3.jsxs("div", {
          className: "dcm-modal-title",
          children: [
            /* @__PURE__ */ jsx_runtime3.jsx(AlertIcon, {
              size: 16
            }),
            /* @__PURE__ */ jsx_runtime3.jsx("span", {
              children: t("modal.terminate.title")
            })
          ]
        }),
        /* @__PURE__ */ jsx_runtime3.jsx("div", {
          className: "dcm-banner dcm-banner-error",
          children: /* @__PURE__ */ jsx_runtime3.jsx("span", {
            children: t("modal.terminate.warning")
          })
        }),
        runtime.origin === "external" && /* @__PURE__ */ jsx_runtime3.jsx("div", {
          className: "dcm-banner dcm-banner-warn",
          children: /* @__PURE__ */ jsx_runtime3.jsx("span", {
            children: t("modal.terminate.externalWarning")
          })
        }),
        isBusyKernel && /* @__PURE__ */ jsx_runtime3.jsx("div", {
          className: "dcm-banner dcm-banner-error",
          children: /* @__PURE__ */ jsx_runtime3.jsx("span", {
            children: t("modal.terminate.busyWarning")
          })
        }),
        /* @__PURE__ */ jsx_runtime3.jsxs("div", {
          className: "dcm-kv-list",
          children: [
            /* @__PURE__ */ jsx_runtime3.jsxs("div", {
              className: "dcm-kv",
              children: [
                /* @__PURE__ */ jsx_runtime3.jsx("span", {
                  className: "dcm-kv-k",
                  children: t("runtime.gpu")
                }),
                /* @__PURE__ */ jsx_runtime3.jsxs("span", {
                  className: "dcm-kv-v",
                  children: [
                    runtime.hardwareLabel,
                    " (",
                    runtime.shape,
                    ")"
                  ]
                })
              ]
            }),
            /* @__PURE__ */ jsx_runtime3.jsxs("div", {
              className: "dcm-kv",
              children: [
                /* @__PURE__ */ jsx_runtime3.jsx("span", {
                  className: "dcm-kv-k",
                  children: "Runtime ID"
                }),
                /* @__PURE__ */ jsx_runtime3.jsx("span", {
                  className: "dcm-kv-v",
                  children: runtime.name ?? runtime.endpoint
                })
              ]
            }),
            /* @__PURE__ */ jsx_runtime3.jsxs("div", {
              className: "dcm-kv",
              children: [
                /* @__PURE__ */ jsx_runtime3.jsx("span", {
                  className: "dcm-kv-k",
                  children: "Endpoint"
                }),
                /* @__PURE__ */ jsx_runtime3.jsx("span", {
                  className: "dcm-kv-v",
                  children: runtime.endpoint
                })
              ]
            }),
            /* @__PURE__ */ jsx_runtime3.jsxs("div", {
              className: "dcm-kv",
              children: [
                /* @__PURE__ */ jsx_runtime3.jsx("span", {
                  className: "dcm-kv-k",
                  children: t("runtime.uptime")
                }),
                /* @__PURE__ */ jsx_runtime3.jsx("span", {
                  className: "dcm-kv-v",
                  children: uptimeSeconds !== null ? formatElapsedClock(uptimeSeconds) : "暂不可获取"
                })
              ]
            }),
            /* @__PURE__ */ jsx_runtime3.jsxs("div", {
              className: "dcm-kv",
              children: [
                /* @__PURE__ */ jsx_runtime3.jsx("span", {
                  className: "dcm-kv-k",
                  children: "Kernel"
                }),
                /* @__PURE__ */ jsx_runtime3.jsx("span", {
                  className: "dcm-kv-v",
                  children: runtime.kernelStatus ?? "暂不可获取"
                })
              ]
            })
          ]
        }),
        /* @__PURE__ */ jsx_runtime3.jsxs("div", {
          className: "dcm-modal-footer",
          children: [
            /* @__PURE__ */ jsx_runtime3.jsx("button", {
              type: "button",
              className: "dcm-btn",
              onClick: props.onCancel,
              children: t("modal.cancel")
            }),
            /* @__PURE__ */ jsx_runtime3.jsx("button", {
              type: "button",
              className: "dcm-btn dcm-btn-danger",
              disabled: busy,
              "data-testid": "confirm-terminate-runtime",
              onClick: props.onConfirm,
              children: busy ? `${t("gpu.working")} (${elapsedSec}s)` : t("modal.terminate.confirm")
            })
          ]
        })
      ]
    })
  });
}
function SwitchGpuModal(props) {
  const { currentRuntime, targetAccelerator, busy, t } = props;
  const elapsedSec = useBusySeconds(busy);
  const [releaseOld, setReleaseOld] = import_react2.useState(currentRuntime.origin === "plugin_managed");
  return /* @__PURE__ */ jsx_runtime3.jsx("div", {
    className: "dcm-modal-backdrop",
    role: "dialog",
    "aria-modal": "true",
    "aria-label": t("modal.switch.title"),
    children: /* @__PURE__ */ jsx_runtime3.jsxs("div", {
      className: "dcm-modal",
      "data-testid": "switch-gpu-modal",
      children: [
        /* @__PURE__ */ jsx_runtime3.jsxs("div", {
          className: "dcm-modal-title",
          children: [
            /* @__PURE__ */ jsx_runtime3.jsx(AlertIcon, {
              size: 16
            }),
            /* @__PURE__ */ jsx_runtime3.jsx("span", {
              children: t("modal.switch.title")
            })
          ]
        }),
        /* @__PURE__ */ jsx_runtime3.jsx("div", {
          className: "dcm-banner dcm-banner-warn",
          children: /* @__PURE__ */ jsx_runtime3.jsx("span", {
            children: t("modal.switch.warning")
          })
        }),
        /* @__PURE__ */ jsx_runtime3.jsxs("div", {
          className: "dcm-kv-list",
          children: [
            /* @__PURE__ */ jsx_runtime3.jsxs("div", {
              className: "dcm-kv",
              children: [
                /* @__PURE__ */ jsx_runtime3.jsx("span", {
                  className: "dcm-kv-k",
                  children: "当前 Runtime"
                }),
                /* @__PURE__ */ jsx_runtime3.jsxs("span", {
                  className: "dcm-kv-v",
                  children: [
                    currentRuntime.hardwareLabel,
                    " · ",
                    currentRuntime.name ?? currentRuntime.endpoint
                  ]
                })
              ]
            }),
            /* @__PURE__ */ jsx_runtime3.jsxs("div", {
              className: "dcm-kv",
              children: [
                /* @__PURE__ */ jsx_runtime3.jsx("span", {
                  className: "dcm-kv-k",
                  children: "目标 GPU"
                }),
                /* @__PURE__ */ jsx_runtime3.jsxs("span", {
                  className: "dcm-kv-v",
                  children: [
                    targetAccelerator.code,
                    " (",
                    targetAccelerator.vramLabel,
                    ")"
                  ]
                })
              ]
            }),
            /* @__PURE__ */ jsx_runtime3.jsxs("div", {
              className: "dcm-kv",
              children: [
                /* @__PURE__ */ jsx_runtime3.jsx("span", {
                  className: "dcm-kv-k",
                  children: "当前内核状态"
                }),
                /* @__PURE__ */ jsx_runtime3.jsx("span", {
                  className: "dcm-kv-v",
                  children: currentRuntime.kernelStatus ?? "暂不可获取"
                })
              ]
            })
          ]
        }),
        /* @__PURE__ */ jsx_runtime3.jsxs("label", {
          className: "dcm-check",
          children: [
            /* @__PURE__ */ jsx_runtime3.jsx("input", {
              type: "checkbox",
              checked: releaseOld,
              disabled: busy,
              onChange: (e) => setReleaseOld(e.target.checked)
            }),
            /* @__PURE__ */ jsx_runtime3.jsx("span", {
              children: t("modal.switch.releaseOldLabel")
            })
          ]
        }),
        busy && /* @__PURE__ */ jsx_runtime3.jsx("div", {
          className: "dcm-banner dcm-banner-info",
          "data-testid": "switch-progress-banner",
          children: /* @__PURE__ */ jsx_runtime3.jsxs("span", {
            children: [
              "正在向 Google Colab 申请 ",
              targetAccelerator.code,
              "（已等待 ",
              elapsedSec,
              "s，通常需 10–35s；若目标卡容量紧张将自动返回结果，也可点击「取消」中止）"
            ]
          })
        }),
        /* @__PURE__ */ jsx_runtime3.jsxs("div", {
          className: "dcm-modal-footer",
          children: [
            /* @__PURE__ */ jsx_runtime3.jsx("button", {
              type: "button",
              className: "dcm-btn",
              onClick: props.onCancel,
              children: t("modal.cancel")
            }),
            /* @__PURE__ */ jsx_runtime3.jsx("button", {
              type: "button",
              className: "dcm-btn dcm-btn-primary",
              disabled: busy,
              "data-testid": "confirm-switch-gpu",
              onClick: () => props.onConfirm(releaseOld),
              children: busy ? `${t("gpu.working")} (${elapsedSec}s)` : t("modal.switch.confirm")
            })
          ]
        })
      ]
    })
  });
}

// src/client/components/OverviewView.tsx
var import_react3 = require("react");

// src/client/field-display.ts
var MISSING_FIELD_LABEL = "无字段";
function readOwnField(obj, key) {
  if (obj === null || typeof obj !== "object" || Array.isArray(obj)) {
    return { present: false };
  }
  if (!Object.prototype.hasOwnProperty.call(obj, key)) {
    return { present: false };
  }
  return { present: true, value: obj[key] };
}
function formatOwnText(obj, key, emptyFallback = "暂不可获取") {
  const res = readOwnField(obj, key);
  if (!res.present)
    return MISSING_FIELD_LABEL;
  const val = res.value;
  if (val === null || val === undefined || val === "")
    return emptyFallback;
  if (typeof val === "boolean")
    return val ? "true" : "false";
  if (typeof val === "number")
    return Number.isFinite(val) ? String(val) : emptyFallback;
  if (Array.isArray(val))
    return val.length === 0 ? emptyFallback : val.join(", ");
  return String(val);
}
function formatOwnNumber(obj, key, digits = 2, unit = "", emptyFallback = "暂不可获取") {
  const res = readOwnField(obj, key);
  if (!res.present)
    return MISSING_FIELD_LABEL;
  const val = res.value;
  if (val === null || val === undefined || val === "")
    return emptyFallback;
  if (typeof val !== "number" || !Number.isFinite(val))
    return String(val);
  const formatted = val.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
  return unit ? `${formatted} ${unit}` : formatted;
}

// src/client/components/OverviewView.tsx
var jsx_runtime4 = require("react/jsx-runtime");
var OFFICIAL_COLAB_URL = "https://colab.research.google.com/";
function provenanceTagClass(p) {
  switch (p) {
    case "official_live":
      return "dcm-tag dcm-tag-success";
    case "runtime_sampled":
      return "dcm-tag dcm-tag-info";
    case "manual_input":
      return "dcm-tag dcm-tag-warn";
    default:
      return "dcm-tag";
  }
}
function gpuStateTagClass(state) {
  switch (state) {
    case "CONNECTED":
    case "IN_USE":
    case "AVAILABLE":
      return "dcm-tag dcm-tag-success";
    case "CONNECTABLE":
    case "ELIGIBLE":
      return "dcm-tag dcm-tag-info";
    case "ALLOCATING":
    case "INITIALIZING":
    case "NO_CAPACITY":
    case "INSUFFICIENT_QUOTA":
      return "dcm-tag dcm-tag-warn";
    case "NO_PERMISSION":
    case "UNAVAILABLE":
      return "dcm-tag dcm-tag-danger";
    default:
      return "dcm-tag";
  }
}
function formatProbeTime(iso) {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime()))
    return "";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
function probeTagClass(status) {
  if (status === "available")
    return "dcm-tag dcm-tag-success";
  if (status === "no_capacity")
    return "dcm-tag dcm-tag-warn";
  return "dcm-tag dcm-tag-danger";
}
var WAITLIST_TARGET_OPTIONS = [
  { key: "G4", labelKey: "waitlist.targetG4" },
  { key: "A100:hm", labelKey: "waitlist.targetA100Hm" },
  { key: "A100", labelKey: "waitlist.targetA100Std" },
  { key: "H100", labelKey: "waitlist.targetH100" },
  { key: "L4", labelKey: "waitlist.targetL4" },
  { key: "T4", labelKey: "waitlist.targetT4" }
];
function waitlistStatusTagClass(status) {
  switch (status) {
    case "claimed":
    case "acknowledged":
      return "dcm-tag dcm-tag-success";
    case "waiting":
    case "probing":
      return "dcm-tag dcm-tag-info";
    case "auto_released":
      return "dcm-tag dcm-tag-warn";
    case "error":
      return "dcm-tag dcm-tag-danger";
    default:
      return "dcm-tag";
  }
}
function formatCountdownClock(remainingSeconds) {
  const safe = Math.max(0, Math.ceil(remainingSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
function OverviewView(props) {
  const { data, localeCode, metrics, metricsLoading, busy, t } = props;
  const [highMemByGpu, setHighMemByGpu] = import_react3.useState({});
  const waitlist = data.waitlist;
  const [selectedTargets, setSelectedTargets] = import_react3.useState(() => waitlist.targets.length > 0 ? [...waitlist.targets] : ["G4", "A100:hm", "A100"]);
  const [intervalMinutes, setIntervalMinutes] = import_react3.useState(waitlist.intervalMinutes || 5);
  const [autoReleaseMinutes, setAutoReleaseMinutes] = import_react3.useState(waitlist.autoReleaseMinutes || 20);
  const [nowMs, setNowMs] = import_react3.useState(() => Date.now());
  import_react3.useEffect(() => {
    if (waitlist.status !== "claimed" || !waitlist.autoReleaseAt)
      return;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waitlist.status, waitlist.autoReleaseAt]);
  const waitlistActive = waitlist.status === "waiting" || waitlist.status === "probing";
  const waitlistClaimed = waitlist.status === "claimed";
  const toggleWaitlistTarget = (key) => {
    setSelectedTargets((prev) => prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]);
  };
  const { account, quota, activeRuntime, runtimes, accelerators } = data;
  const balanceLookup = readOwnField(quota, "currentBalance");
  const rateLookup = readOwnField(quota, "consumptionRateHourly");
  const balanceNum = balanceLookup.present && typeof balanceLookup.value === "number" && Number.isFinite(balanceLookup.value) ? balanceLookup.value : null;
  const rateNum = rateLookup.present && typeof rateLookup.value === "number" && Number.isFinite(rateLookup.value) ? rateLookup.value : null;
  const liveEst = estimateRemainingHours({
    remainingCu: balanceNum,
    burnRatePerHour: rateNum,
    rateProvenance: quota.provenance,
    expiresAtIso: quota.expiresAt
  });
  let remainingDisplay;
  let remainingSub;
  if (quota.provenance === "unavailable") {
    remainingDisplay = t("account.needAuth");
    remainingSub = "";
  } else if (!balanceLookup.present || !rateLookup.present) {
    remainingDisplay = MISSING_FIELD_LABEL;
    remainingSub = "";
  } else if (rateNum === 0) {
    remainingDisplay = t("account.idleRate");
    remainingSub = balanceNum !== null ? `${balanceNum.toFixed(2)} CU` : "";
  } else if (liveEst.hours !== null) {
    remainingDisplay = formatEstimatedDuration(liveEst.hours, localeCode);
    remainingSub = t(`provenance.${quota.provenance}`);
  } else {
    remainingDisplay = formatEstimatedDuration(null, localeCode);
    remainingSub = "";
  }
  const gpuResources = accelerators.filter((a) => a.variant === "GPU");
  const otherResources = accelerators.filter((a) => a.variant !== "GPU");
  const renderResourceCard = (accel) => {
    const highMem = Boolean(highMemByGpu[accel.code]);
    const matchingSessions = runtimes.filter((r) => r.hardwareLabel.toUpperCase() === accel.code.toUpperCase());
    const firstExisting = matchingSessions[0] ?? null;
    const canAllocate = account.authState === "AUTHENTICATED" && data.capabilities.createRuntime.level !== "unsupported" && (accel.eligible || accel.variant === "CPU") && accel.availabilityState !== "INSUFFICIENT_QUOTA" && accel.availabilityState !== "NO_PERMISSION";
    const stdProbe = accel.probeResult ?? null;
    const hmProbe = accel.highMemOnly ? null : accel.highMemProbeResult ?? null;
    const selectedProbe = accel.highMemOnly ? stdProbe : highMem ? hmProbe : stdProbe;
    let displayState = accel.availabilityState;
    let displayNote = accel.availabilityNote;
    if (selectedProbe && accel.availabilityState !== "ALLOCATING" && accel.availabilityState !== "CONNECTED" && accel.availabilityState !== "CONNECTABLE" && accel.availabilityState !== "UNKNOWN" && accel.availabilityState !== "NO_PERMISSION" && accel.availabilityState !== "INSUFFICIENT_QUOTA") {
      if (selectedProbe.status === "available") {
        displayState = "AVAILABLE";
        displayNote = t("gpu.probeNoteAvailable", { time: formatProbeTime(selectedProbe.checkedAt) });
      } else if (selectedProbe.status === "no_capacity") {
        displayState = "NO_CAPACITY";
        const codeLabel = selectedProbe.httpStatus ? ` (HTTP ${selectedProbe.httpStatus})` : "";
        displayNote = t("gpu.probeNoteNoCapacity", {
          time: formatProbeTime(selectedProbe.checkedAt),
          code: codeLabel
        });
      }
    }
    const probeTargetKey = !accel.highMemOnly && highMem ? `${accel.code}:hm` : accel.code;
    const canProbe = accel.variant === "GPU" && account.authState === "AUTHENTICATED" && data.capabilities.createRuntime.level !== "unsupported" && accel.eligible && !data.availabilityProbe.running;
    const stateKey = `gpu.state.${displayState}`;
    const rateText = accel.rateCuPerHour !== null ? `${accel.rateCuPerHour.toFixed(2)} CU/h (${t(`provenance.${accel.rateProvenance}`)})` : t("provenance.unavailable");
    const estText = formatEstimatedDuration(accel.estimatedHours, localeCode);
    return /* @__PURE__ */ jsx_runtime4.jsxs("div", {
      className: `dcm-gpu-row ${accel.connectedByPlugin ? "dcm-gpu-row-connected" : ""}`,
      "data-testid": `gpu-row-${accel.code}`,
      children: [
        /* @__PURE__ */ jsx_runtime4.jsxs("div", {
          className: "dcm-gpu-head",
          children: [
            /* @__PURE__ */ jsx_runtime4.jsxs("div", {
              className: "dcm-gpu-head-left",
              children: [
                /* @__PURE__ */ jsx_runtime4.jsx("span", {
                  className: "dcm-gpu-code",
                  children: accel.code
                }),
                /* @__PURE__ */ jsx_runtime4.jsx("span", {
                  className: "dcm-gpu-name",
                  children: accel.displayName
                }),
                accel.architecture && /* @__PURE__ */ jsx_runtime4.jsx("span", {
                  className: "dcm-tag",
                  children: accel.architecture
                })
              ]
            }),
            /* @__PURE__ */ jsx_runtime4.jsx("span", {
              className: `${gpuStateTagClass(displayState)} dcm-gpu-head-badge`,
              children: t(stateKey)
            })
          ]
        }),
        /* @__PURE__ */ jsx_runtime4.jsxs("div", {
          className: "dcm-gpu-meta",
          children: [
            t("gpu.vram"),
            ": ",
            accel.vramLabel,
            " · ",
            t("gpu.rate"),
            ": ",
            rateText
          ]
        }),
        /* @__PURE__ */ jsx_runtime4.jsxs("div", {
          className: "dcm-row",
          children: [
            /* @__PURE__ */ jsx_runtime4.jsxs("span", {
              className: "dcm-gpu-meta",
              title: t("account.estimateDisclaimer"),
              children: [
                t("gpu.estTime"),
                ": ",
                /* @__PURE__ */ jsx_runtime4.jsx("strong", {
                  children: estText
                })
              ]
            }),
            accel.highMemOnly ? /* @__PURE__ */ jsx_runtime4.jsx("span", {
              className: "dcm-tag",
              children: t("gpu.highMemOnly")
            }) : /* @__PURE__ */ jsx_runtime4.jsxs("label", {
              className: "dcm-check",
              children: [
                /* @__PURE__ */ jsx_runtime4.jsx("input", {
                  type: "checkbox",
                  checked: highMem,
                  disabled: busy,
                  onChange: (e) => setHighMemByGpu((prev) => ({ ...prev, [accel.code]: e.target.checked }))
                }),
                /* @__PURE__ */ jsx_runtime4.jsx("span", {
                  className: "dcm-gpu-meta",
                  children: t("gpu.highMem")
                })
              ]
            })
          ]
        }),
        (stdProbe || hmProbe) && /* @__PURE__ */ jsx_runtime4.jsxs("div", {
          className: "dcm-row-tight",
          children: [
            stdProbe && /* @__PURE__ */ jsx_runtime4.jsxs("span", {
              className: probeTagClass(stdProbe.status),
              title: stdProbe.summary,
              children: [
                accel.highMemOnly ? "" : t("gpu.probeStdPrefix"),
                stdProbe.status === "available" ? t("gpu.probeStatusAvailable") : stdProbe.status === "no_capacity" ? t("gpu.probeStatusNoCapacity") : t("gpu.probeStatusError"),
                " ",
                "(",
                formatProbeTime(stdProbe.checkedAt),
                ")"
              ]
            }),
            hmProbe && /* @__PURE__ */ jsx_runtime4.jsxs("span", {
              className: probeTagClass(hmProbe.status),
              title: hmProbe.summary,
              children: [
                t("gpu.probeHmPrefix"),
                hmProbe.status === "available" ? t("gpu.probeStatusAvailable") : hmProbe.status === "no_capacity" ? t("gpu.probeStatusNoCapacity") : t("gpu.probeStatusError"),
                " ",
                "(",
                formatProbeTime(hmProbe.checkedAt),
                ")"
              ]
            })
          ]
        }),
        /* @__PURE__ */ jsx_runtime4.jsx("div", {
          className: "dcm-hint",
          children: displayNote
        }),
        /* @__PURE__ */ jsx_runtime4.jsxs("div", {
          className: "dcm-row-tight",
          children: [
            firstExisting && !firstExisting.clientAttached && /* @__PURE__ */ jsx_runtime4.jsxs("button", {
              type: "button",
              className: "dcm-btn dcm-btn-primary",
              disabled: busy,
              "data-testid": `connect-existing-${accel.code}`,
              onClick: () => props.onConnectExisting(firstExisting.name ?? firstExisting.endpoint),
              children: [
                t("gpu.connectExisting"),
                " (",
                firstExisting.name ?? firstExisting.endpoint.slice(0, 8),
                ")"
              ]
            }),
            activeRuntime && !accel.connectedByPlugin && canAllocate ? /* @__PURE__ */ jsx_runtime4.jsx("button", {
              type: "button",
              className: "dcm-btn",
              disabled: busy,
              "data-testid": `switch-gpu-${accel.code}`,
              onClick: () => props.onRequestSwitch(accel, highMem),
              children: t("gpu.switchTo")
            }) : /* @__PURE__ */ jsx_runtime4.jsx("button", {
              type: "button",
              className: `dcm-btn ${firstExisting ? "" : "dcm-btn-primary"}`,
              disabled: busy || !canAllocate,
              title: !canAllocate ? displayNote : undefined,
              "data-testid": `create-gpu-${accel.code}`,
              onClick: () => props.onRequestCreate(accel, highMem),
              children: t("gpu.createNew")
            }),
            accel.variant === "GPU" && /* @__PURE__ */ jsx_runtime4.jsx("button", {
              type: "button",
              className: "dcm-btn dcm-btn-ghost",
              disabled: busy || !canProbe,
              "data-testid": `probe-gpu-${accel.code}`,
              onClick: () => props.onProbeAvailability([probeTargetKey]),
              children: t("gpu.probeSingle")
            }),
            accel.variant === "GPU" && /* @__PURE__ */ jsx_runtime4.jsx("button", {
              type: "button",
              className: "dcm-btn dcm-btn-ghost",
              disabled: busy || account.authState !== "AUTHENTICATED" || data.capabilities.createRuntime.level === "unsupported" || !accel.eligible || waitlistActive || waitlistClaimed,
              "data-testid": `waitlist-gpu-${accel.code}`,
              onClick: () => {
                setSelectedTargets([probeTargetKey]);
                props.onStartWaitlist({
                  targets: [probeTargetKey],
                  intervalMinutes,
                  autoReleaseMinutes
                });
              },
              children: t("gpu.waitlistBtn")
            })
          ]
        })
      ]
    }, `${accel.variant}:${accel.code}`);
  };
  return /* @__PURE__ */ jsx_runtime4.jsxs(jsx_runtime4.Fragment, {
    children: [
      data.mode === "mock" && /* @__PURE__ */ jsx_runtime4.jsx("div", {
        className: "dcm-banner dcm-banner-warn",
        "data-testid": "mock-mode-banner",
        children: /* @__PURE__ */ jsx_runtime4.jsxs("span", {
          children: [
            /* @__PURE__ */ jsx_runtime4.jsx("strong", {
              children: t("status.mockMode")
            }),
            " (",
            data.mockScenario,
            ") — 当前展示的是测试模拟数据，非真实 Google Colab 实时接口。"
          ]
        })
      }),
      data.lastError && /* @__PURE__ */ jsx_runtime4.jsx(DiagnosticCard, {
        error: data.lastError,
        t,
        onRetry: props.onRefresh
      }),
      (!account.cliInstalled || account.authState === "UNAUTHENTICATED" || account.authState === "EXPIRED") && /* @__PURE__ */ jsx_runtime4.jsxs("div", {
        className: "dcm-surface dcm-surface-warn",
        "data-testid": "onboarding-card",
        children: [
          /* @__PURE__ */ jsx_runtime4.jsx("div", {
            className: "dcm-section-title",
            children: t("onboarding.title")
          }),
          /* @__PURE__ */ jsx_runtime4.jsx("p", {
            className: "dcm-hint",
            children: !account.cliInstalled ? t("onboarding.cliMissing") : t("onboarding.authRequired")
          }),
          /* @__PURE__ */ jsx_runtime4.jsxs("div", {
            className: "dcm-row-tight",
            children: [
              account.cliInstalled && /* @__PURE__ */ jsx_runtime4.jsx("button", {
                type: "button",
                className: "dcm-btn dcm-btn-primary",
                disabled: busy,
                onClick: props.onLogin,
                children: account.authState === "EXPIRED" ? t("account.reauth") : t("account.login")
              }),
              /* @__PURE__ */ jsx_runtime4.jsxs("button", {
                type: "button",
                className: "dcm-btn",
                onClick: () => props.onOpenUrl(OFFICIAL_COLAB_URL),
                children: [
                  /* @__PURE__ */ jsx_runtime4.jsx(ExternalLinkIcon, {}),
                  t("onboarding.openOfficialColab")
                ]
              }),
              /* @__PURE__ */ jsx_runtime4.jsx("button", {
                type: "button",
                className: "dcm-btn dcm-btn-ghost",
                onClick: props.onOpenSettings,
                children: t("onboarding.enableManualMode")
              })
            ]
          })
        ]
      }),
      /* @__PURE__ */ jsx_runtime4.jsxs("div", {
        className: "dcm-section",
        children: [
          /* @__PURE__ */ jsx_runtime4.jsxs("div", {
            className: "dcm-section-head",
            children: [
              /* @__PURE__ */ jsx_runtime4.jsx("span", {
                className: "dcm-section-title",
                children: t("account.sectionTitle")
              }),
              /* @__PURE__ */ jsx_runtime4.jsx("span", {
                className: provenanceTagClass(quota.provenance),
                children: t(`provenance.${quota.provenance}`)
              })
            ]
          }),
          /* @__PURE__ */ jsx_runtime4.jsxs("div", {
            className: "dcm-surface",
            "data-testid": "account-quota-card",
            children: [
              /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                className: "dcm-kv-list",
                children: [
                  /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                    className: "dcm-kv",
                    children: [
                      /* @__PURE__ */ jsx_runtime4.jsx("span", {
                        className: "dcm-kv-k",
                        children: t("account.googleAccount")
                      }),
                      /* @__PURE__ */ jsx_runtime4.jsx("span", {
                        className: "dcm-kv-v",
                        "data-testid": "account-masked-email",
                        children: account.authState === "AUTHENTICATED" ? account.maskedEmail ?? formatOwnText(account, "authProvider", t("account.needAuth")) : t("status.unauthenticated")
                      })
                    ]
                  }),
                  /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                    className: "dcm-kv",
                    children: [
                      /* @__PURE__ */ jsx_runtime4.jsx("span", {
                        className: "dcm-kv-k",
                        children: t("account.subscription")
                      }),
                      /* @__PURE__ */ jsx_runtime4.jsx("span", {
                        className: "dcm-kv-v",
                        children: account.subscriptionTier ? `${account.subscriptionTier} (${t(`provenance.${account.subscriptionProvenance}`)})` : t("account.subscriptionNotProvided")
                      })
                    ]
                  })
                ]
              }),
              /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                className: "dcm-metric-grid",
                children: [
                  /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                    className: "dcm-metric-box",
                    children: [
                      /* @__PURE__ */ jsx_runtime4.jsx("div", {
                        className: "dcm-metric-label",
                        children: t("account.balance")
                      }),
                      /* @__PURE__ */ jsx_runtime4.jsx("div", {
                        className: "dcm-metric-value",
                        "data-testid": "quota-balance",
                        children: quota.provenance === "unavailable" ? t("account.needAuth") : formatOwnNumber(quota, "currentBalance", 2, "CU", t("provenance.unavailable"))
                      })
                    ]
                  }),
                  /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                    className: "dcm-metric-box",
                    title: t("account.estimateDisclaimer"),
                    children: [
                      /* @__PURE__ */ jsx_runtime4.jsx("div", {
                        className: "dcm-metric-label",
                        children: t("account.remainingTime")
                      }),
                      /* @__PURE__ */ jsx_runtime4.jsx("div", {
                        className: "dcm-metric-value",
                        "data-testid": "quota-remaining-time",
                        children: remainingDisplay
                      }),
                      remainingSub && /* @__PURE__ */ jsx_runtime4.jsx("div", {
                        className: "dcm-metric-sub",
                        children: remainingSub
                      })
                    ]
                  }),
                  /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                    className: "dcm-metric-box",
                    children: [
                      /* @__PURE__ */ jsx_runtime4.jsx("div", {
                        className: "dcm-metric-label",
                        children: t("account.burnRate")
                      }),
                      /* @__PURE__ */ jsx_runtime4.jsx("div", {
                        className: "dcm-metric-value",
                        "data-testid": "quota-burn-rate",
                        children: quota.provenance === "unavailable" ? t("provenance.unavailable") : formatOwnNumber(quota, "consumptionRateHourly", 2, "CU/h", t("provenance.unavailable"))
                      })
                    ]
                  }),
                  /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                    className: "dcm-metric-box",
                    children: [
                      /* @__PURE__ */ jsx_runtime4.jsx("div", {
                        className: "dcm-metric-label",
                        children: t("account.activeAssignments")
                      }),
                      /* @__PURE__ */ jsx_runtime4.jsx("div", {
                        className: "dcm-metric-value",
                        "data-testid": "quota-active-count",
                        children: quota.provenance === "unavailable" ? t("provenance.unavailable") : formatOwnNumber(quota, "assignmentsCount", 0, "", t("provenance.unavailable"))
                      })
                    ]
                  })
                ]
              }),
              quota.progressValid && quota.progressPercent !== null && /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                className: "dcm-field",
                children: [
                  /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                    className: "dcm-row",
                    children: [
                      /* @__PURE__ */ jsx_runtime4.jsxs("span", {
                        className: "dcm-hint",
                        children: [
                          t("account.cycleQuota"),
                          ": ",
                          quota.cycleUsedCu,
                          " / ",
                          quota.cycleGrantCu,
                          " CU"
                        ]
                      }),
                      /* @__PURE__ */ jsx_runtime4.jsxs("span", {
                        className: "dcm-hint",
                        children: [
                          quota.progressPercent,
                          "% 剩余"
                        ]
                      })
                    ]
                  }),
                  /* @__PURE__ */ jsx_runtime4.jsx("div", {
                    className: "dcm-progress-track",
                    children: /* @__PURE__ */ jsx_runtime4.jsx("div", {
                      className: `dcm-progress-fill ${quota.progressPercent < 20 ? "dcm-progress-fill-warn" : ""}`,
                      style: { width: `${quota.progressPercent}%` }
                    })
                  })
                ]
              }),
              data.lowBalanceWarning && /* @__PURE__ */ jsx_runtime4.jsx("div", {
                className: "dcm-banner dcm-banner-warn",
                children: /* @__PURE__ */ jsx_runtime4.jsx("span", {
                  children: t("account.lowBalanceAlert")
                })
              }),
              data.lowHoursWarning && /* @__PURE__ */ jsx_runtime4.jsx("div", {
                className: "dcm-banner dcm-banner-warn",
                children: /* @__PURE__ */ jsx_runtime4.jsx("span", {
                  children: t("account.lowHoursAlert")
                })
              }),
              /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                className: "dcm-row",
                children: [
                  /* @__PURE__ */ jsx_runtime4.jsx("span", {
                    className: "dcm-hint",
                    children: t("account.updatedAt", { time: new Date(quota.fetchedAt).toLocaleTimeString() })
                  }),
                  /* @__PURE__ */ jsx_runtime4.jsx("div", {
                    className: "dcm-row-tight",
                    children: account.authState === "AUTHENTICATED" ? /* @__PURE__ */ jsx_runtime4.jsxs(jsx_runtime4.Fragment, {
                      children: [
                        /* @__PURE__ */ jsx_runtime4.jsx("button", {
                          type: "button",
                          className: "dcm-btn dcm-btn-ghost",
                          disabled: busy,
                          onClick: props.onLogin,
                          children: t("account.switchAccount")
                        }),
                        /* @__PURE__ */ jsx_runtime4.jsx("button", {
                          type: "button",
                          className: "dcm-btn dcm-btn-ghost",
                          disabled: busy,
                          onClick: props.onSignOut,
                          children: t("account.signOut")
                        })
                      ]
                    }) : account.cliInstalled && /* @__PURE__ */ jsx_runtime4.jsx("button", {
                      type: "button",
                      className: "dcm-btn dcm-btn-primary",
                      disabled: busy,
                      onClick: props.onLogin,
                      children: t("account.login")
                    })
                  })
                ]
              })
            ]
          })
        ]
      }),
      /* @__PURE__ */ jsx_runtime4.jsxs("div", {
        className: "dcm-section",
        children: [
          /* @__PURE__ */ jsx_runtime4.jsxs("div", {
            className: "dcm-section-head",
            children: [
              /* @__PURE__ */ jsx_runtime4.jsx("span", {
                className: "dcm-section-title",
                children: t("runtime.sectionTitle")
              }),
              activeRuntime && /* @__PURE__ */ jsx_runtime4.jsxs("span", {
                className: "dcm-tag dcm-tag-success",
                children: [
                  activeRuntime.hardwareLabel,
                  " · ",
                  activeRuntime.shape
                ]
              })
            ]
          }),
          !activeRuntime ? /* @__PURE__ */ jsx_runtime4.jsxs("div", {
            className: "dcm-surface",
            "data-testid": "current-runtime-empty",
            children: [
              /* @__PURE__ */ jsx_runtime4.jsx("p", {
                className: "dcm-hint",
                children: t("runtime.noneConnected")
              }),
              runtimes.length > 0 && /* @__PURE__ */ jsx_runtime4.jsx("div", {
                className: "dcm-row-tight",
                children: /* @__PURE__ */ jsx_runtime4.jsxs("button", {
                  type: "button",
                  className: "dcm-btn dcm-btn-primary",
                  disabled: busy,
                  "data-testid": "reconnect-first-btn",
                  onClick: () => props.onReconnect(runtimes[0].name ?? runtimes[0].endpoint),
                  children: [
                    t("runtime.reconnect"),
                    " (",
                    runtimes[0].name ?? runtimes[0].endpoint.slice(0, 10),
                    " · ",
                    runtimes[0].hardwareLabel,
                    ")"
                  ]
                })
              })
            ]
          }) : /* @__PURE__ */ jsx_runtime4.jsxs("div", {
            className: "dcm-surface dcm-surface-active",
            "data-testid": "current-runtime-card",
            children: [
              /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                className: "dcm-row",
                children: [
                  /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                    className: "dcm-row-tight",
                    children: [
                      /* @__PURE__ */ jsx_runtime4.jsx("strong", {
                        children: activeRuntime.name ?? activeRuntime.endpoint
                      }),
                      /* @__PURE__ */ jsx_runtime4.jsx("span", {
                        className: "dcm-tag",
                        children: activeRuntime.origin === "plugin_managed" ? t("sessions.originPlugin") : t("sessions.originExternal")
                      }),
                      activeRuntime.kernelStatus && /* @__PURE__ */ jsx_runtime4.jsx("span", {
                        className: "dcm-tag",
                        children: activeRuntime.kernelStatus
                      })
                    ]
                  }),
                  activeRuntime.name && /* @__PURE__ */ jsx_runtime4.jsxs("button", {
                    type: "button",
                    className: "dcm-btn",
                    disabled: metricsLoading,
                    "data-testid": "sample-metrics-btn",
                    onClick: () => props.onSampleMetrics(activeRuntime.name),
                    children: [
                      /* @__PURE__ */ jsx_runtime4.jsx(RefreshIcon, {}),
                      metricsLoading ? t("runtime.sampling") : t("runtime.sampleMetrics")
                    ]
                  })
                ]
              }),
              metrics && metrics.available ? /* @__PURE__ */ jsx_runtime4.jsxs(jsx_runtime4.Fragment, {
                children: [
                  /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                    className: "dcm-metric-grid",
                    children: [
                      metrics.vramTotalMb != null && metrics.vramUsedMb != null && /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                        className: "dcm-metric-box",
                        children: [
                          /* @__PURE__ */ jsx_runtime4.jsx("div", {
                            className: "dcm-metric-label",
                            children: t("runtime.vram")
                          }),
                          /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                            className: "dcm-metric-value",
                            children: [
                              (metrics.vramUsedMb / 1024).toFixed(1),
                              " / ",
                              (metrics.vramTotalMb / 1024).toFixed(1),
                              " GB"
                            ]
                          }),
                          /* @__PURE__ */ jsx_runtime4.jsx("div", {
                            className: "dcm-progress-track",
                            style: { marginTop: 4 },
                            children: /* @__PURE__ */ jsx_runtime4.jsx("div", {
                              className: "dcm-progress-fill dcm-progress-fill-success",
                              style: { width: `${Math.min(100, metrics.vramUsedMb / metrics.vramTotalMb * 100)}%` }
                            })
                          })
                        ]
                      }),
                      metrics.gpuUtilizationPercent != null && /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                        className: "dcm-metric-box",
                        children: [
                          /* @__PURE__ */ jsx_runtime4.jsx("div", {
                            className: "dcm-metric-label",
                            children: t("runtime.gpuUtil")
                          }),
                          /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                            className: "dcm-metric-value",
                            children: [
                              metrics.gpuUtilizationPercent,
                              "%"
                            ]
                          }),
                          /* @__PURE__ */ jsx_runtime4.jsx("div", {
                            className: "dcm-progress-track",
                            style: { marginTop: 4 },
                            children: /* @__PURE__ */ jsx_runtime4.jsx("div", {
                              className: "dcm-progress-fill",
                              style: { width: `${Math.min(100, metrics.gpuUtilizationPercent)}%` }
                            })
                          })
                        ]
                      }),
                      /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                        className: "dcm-metric-box",
                        children: [
                          /* @__PURE__ */ jsx_runtime4.jsx("div", {
                            className: "dcm-metric-label",
                            children: t("runtime.tempPower")
                          }),
                          /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                            className: "dcm-metric-value",
                            children: [
                              metrics.temperatureC != null ? `${metrics.temperatureC}°C` : "—",
                              " / ",
                              metrics.powerWatts != null ? `${metrics.powerWatts}W` : "—"
                            ]
                          })
                        ]
                      }),
                      /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                        className: "dcm-metric-box",
                        children: [
                          /* @__PURE__ */ jsx_runtime4.jsx("div", {
                            className: "dcm-metric-label",
                            children: t("runtime.uptime")
                          }),
                          /* @__PURE__ */ jsx_runtime4.jsx("div", {
                            className: "dcm-metric-value",
                            children: formatElapsedClock(metrics.runtimeUptimeSeconds)
                          }),
                          /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                            className: "dcm-metric-sub",
                            children: [
                              t("runtime.latency"),
                              ": ",
                              metrics.networkLatencyMs != null ? `${metrics.networkLatencyMs} ms` : "—"
                            ]
                          })
                        ]
                      })
                    ]
                  }),
                  /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                    className: "dcm-kv-list",
                    children: [
                      /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                        className: "dcm-kv",
                        children: [
                          /* @__PURE__ */ jsx_runtime4.jsx("span", {
                            className: "dcm-kv-k",
                            children: t("runtime.cpuRam")
                          }),
                          /* @__PURE__ */ jsx_runtime4.jsxs("span", {
                            className: "dcm-kv-v",
                            children: [
                              metrics.cpuUtilizationPercent != null ? `${metrics.cpuUtilizationPercent}%` : "—",
                              " · ",
                              metrics.systemRamUsedMb != null && metrics.systemRamTotalMb != null ? `${(metrics.systemRamUsedMb / 1024).toFixed(1)} / ${(metrics.systemRamTotalMb / 1024).toFixed(1)} GB` : "—"
                            ]
                          })
                        ]
                      }),
                      /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                        className: "dcm-kv",
                        children: [
                          /* @__PURE__ */ jsx_runtime4.jsx("span", {
                            className: "dcm-kv-k",
                            children: t("runtime.disk")
                          }),
                          /* @__PURE__ */ jsx_runtime4.jsx("span", {
                            className: "dcm-kv-v",
                            children: metrics.diskUsedGb != null && metrics.diskTotalGb != null ? `${metrics.diskUsedGb} / ${metrics.diskTotalGb} GB` : "—"
                          })
                        ]
                      }),
                      /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                        className: "dcm-kv",
                        children: [
                          /* @__PURE__ */ jsx_runtime4.jsx("span", {
                            className: "dcm-kv-k",
                            children: t("runtime.clientTime")
                          }),
                          /* @__PURE__ */ jsx_runtime4.jsx("span", {
                            className: "dcm-kv-v",
                            children: formatElapsedClock(metrics.clientConnectedSeconds)
                          })
                        ]
                      }),
                      metrics.estimatedSessionCu != null && /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                        className: "dcm-kv",
                        children: [
                          /* @__PURE__ */ jsx_runtime4.jsx("span", {
                            className: "dcm-kv-k",
                            children: t("runtime.sessionCu")
                          }),
                          /* @__PURE__ */ jsx_runtime4.jsxs("span", {
                            className: "dcm-kv-v",
                            children: [
                              "~",
                              metrics.estimatedSessionCu.toFixed(2),
                              " CU"
                            ]
                          })
                        ]
                      })
                    ]
                  })
                ]
              }) : /* @__PURE__ */ jsx_runtime4.jsx("p", {
                className: "dcm-hint",
                children: metrics?.unavailableReason ?? t("runtime.metricsHint")
              }),
              /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                className: "dcm-row-tight",
                children: [
                  /* @__PURE__ */ jsx_runtime4.jsx("button", {
                    type: "button",
                    className: "dcm-btn",
                    disabled: busy,
                    "data-testid": "disconnect-runtime-btn",
                    onClick: props.onDisconnect,
                    children: t("runtime.disconnect")
                  }),
                  /* @__PURE__ */ jsx_runtime4.jsx("button", {
                    type: "button",
                    className: "dcm-btn",
                    disabled: busy,
                    "data-testid": "reconnect-runtime-btn",
                    onClick: () => props.onReconnect(activeRuntime.name ?? activeRuntime.endpoint),
                    children: t("runtime.reconnect")
                  }),
                  /* @__PURE__ */ jsx_runtime4.jsxs("button", {
                    type: "button",
                    className: "dcm-btn",
                    onClick: () => props.onOpenUrl(activeRuntime.colabWebUrl),
                    children: [
                      /* @__PURE__ */ jsx_runtime4.jsx(ExternalLinkIcon, {}),
                      t("runtime.openBrowser")
                    ]
                  }),
                  activeRuntime.name && /* @__PURE__ */ jsx_runtime4.jsx("button", {
                    type: "button",
                    className: "dcm-btn",
                    disabled: busy,
                    onClick: () => props.onRestartKernel(activeRuntime.name),
                    children: t("runtime.restartKernel")
                  }),
                  /* @__PURE__ */ jsx_runtime4.jsx("button", {
                    type: "button",
                    className: "dcm-btn dcm-btn-danger",
                    disabled: busy,
                    "data-testid": "terminate-active-btn",
                    onClick: () => props.onRequestTerminate(activeRuntime),
                    children: t("runtime.terminate")
                  })
                ]
              })
            ]
          })
        ]
      }),
      /* @__PURE__ */ jsx_runtime4.jsxs("div", {
        className: "dcm-section",
        children: [
          /* @__PURE__ */ jsx_runtime4.jsxs("div", {
            className: "dcm-section-head",
            children: [
              /* @__PURE__ */ jsx_runtime4.jsx("span", {
                className: "dcm-section-title",
                children: t("waitlist.sectionTitle")
              }),
              /* @__PURE__ */ jsx_runtime4.jsx("span", {
                className: waitlistStatusTagClass(waitlist.status),
                "data-testid": "waitlist-status-badge",
                children: t(`waitlist.status.${waitlist.status}`)
              })
            ]
          }),
          /* @__PURE__ */ jsx_runtime4.jsxs("div", {
            className: "dcm-surface",
            "data-testid": "waitlist-card",
            children: [
              /* @__PURE__ */ jsx_runtime4.jsx("p", {
                className: "dcm-hint",
                children: t("waitlist.description")
              }),
              /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                className: "dcm-field",
                children: [
                  /* @__PURE__ */ jsx_runtime4.jsx("span", {
                    className: "dcm-field-label",
                    children: t("waitlist.targetLabel")
                  }),
                  /* @__PURE__ */ jsx_runtime4.jsx("div", {
                    className: "dcm-chip-group",
                    children: WAITLIST_TARGET_OPTIONS.map((opt) => {
                      const selected = selectedTargets.includes(opt.key);
                      return /* @__PURE__ */ jsx_runtime4.jsx("button", {
                        type: "button",
                        "aria-pressed": selected,
                        disabled: busy || waitlistActive || waitlistClaimed,
                        className: `dcm-chip ${selected ? "dcm-chip-selected" : ""}`,
                        "data-testid": `waitlist-target-${opt.key}`,
                        onClick: () => toggleWaitlistTarget(opt.key),
                        children: t(opt.labelKey)
                      }, opt.key);
                    })
                  })
                ]
              }),
              /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                className: "dcm-metric-grid",
                children: [
                  /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                    className: "dcm-field",
                    children: [
                      /* @__PURE__ */ jsx_runtime4.jsx("label", {
                        className: "dcm-field-label",
                        htmlFor: "dcm-waitlist-interval",
                        children: t("waitlist.intervalLabel")
                      }),
                      /* @__PURE__ */ jsx_runtime4.jsxs("select", {
                        id: "dcm-waitlist-interval",
                        className: "dcm-select",
                        disabled: busy || waitlistActive || waitlistClaimed,
                        "data-testid": "waitlist-interval-select",
                        value: String(intervalMinutes),
                        onChange: (e) => setIntervalMinutes(Number(e.target.value)),
                        children: [
                          /* @__PURE__ */ jsx_runtime4.jsx("option", {
                            value: "5",
                            children: t("waitlist.minutes", { min: 5 })
                          }),
                          /* @__PURE__ */ jsx_runtime4.jsx("option", {
                            value: "10",
                            children: t("waitlist.minutes", { min: 10 })
                          }),
                          /* @__PURE__ */ jsx_runtime4.jsx("option", {
                            value: "15",
                            children: t("waitlist.minutes", { min: 15 })
                          })
                        ]
                      })
                    ]
                  }),
                  /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                    className: "dcm-field",
                    children: [
                      /* @__PURE__ */ jsx_runtime4.jsx("label", {
                        className: "dcm-field-label",
                        htmlFor: "dcm-waitlist-autorelease",
                        children: t("waitlist.autoReleaseLabel")
                      }),
                      /* @__PURE__ */ jsx_runtime4.jsxs("select", {
                        id: "dcm-waitlist-autorelease",
                        className: "dcm-select",
                        disabled: busy || waitlistActive || waitlistClaimed,
                        "data-testid": "waitlist-autorelease-select",
                        value: String(autoReleaseMinutes),
                        onChange: (e) => setAutoReleaseMinutes(Number(e.target.value)),
                        children: [
                          /* @__PURE__ */ jsx_runtime4.jsx("option", {
                            value: "10",
                            children: t("waitlist.minutes", { min: 10 })
                          }),
                          /* @__PURE__ */ jsx_runtime4.jsx("option", {
                            value: "15",
                            children: t("waitlist.minutes", { min: 15 })
                          }),
                          /* @__PURE__ */ jsx_runtime4.jsx("option", {
                            value: "20",
                            children: t("waitlist.minutes", { min: 20 })
                          }),
                          /* @__PURE__ */ jsx_runtime4.jsx("option", {
                            value: "30",
                            children: t("waitlist.minutes", { min: 30 })
                          })
                        ]
                      })
                    ]
                  })
                ]
              }),
              /* @__PURE__ */ jsx_runtime4.jsx("p", {
                className: "dcm-hint",
                children: t("waitlist.billingNotice")
              }),
              waitlistClaimed && (() => {
                const deadlineMs = waitlist.autoReleaseAt ? Date.parse(waitlist.autoReleaseAt) : Number.NaN;
                const totalSeconds = Math.max(1, waitlist.autoReleaseMinutes * 60);
                const remainingSeconds = Number.isFinite(deadlineMs) ? Math.max(0, (deadlineMs - nowMs) / 1000) : totalSeconds;
                const progressPercent = Math.max(0, Math.min(100, remainingSeconds / totalSeconds * 100));
                const countdown = formatCountdownClock(remainingSeconds);
                return /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                  className: "dcm-waitlist-claimed",
                  "data-testid": "waitlist-inline-claimed",
                  children: [
                    /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                      className: "dcm-row",
                      children: [
                        /* @__PURE__ */ jsx_runtime4.jsx("strong", {
                          className: "dcm-countdown-text",
                          children: t("waitlist.claimedMeta", {
                            gpu: waitlist.claimedTarget ?? "GPU",
                            session: waitlist.claimedSessionName ?? "-"
                          })
                        }),
                        /* @__PURE__ */ jsx_runtime4.jsx("span", {
                          className: "dcm-tag dcm-tag-success dcm-countdown-text",
                          children: countdown
                        })
                      ]
                    }),
                    /* @__PURE__ */ jsx_runtime4.jsx("div", {
                      className: "dcm-hint",
                      style: { color: "var(--dsw-alias-label-primary, #eceef2)" },
                      children: t("waitlist.claimedHeadline", { countdown })
                    }),
                    /* @__PURE__ */ jsx_runtime4.jsx("div", {
                      className: "dcm-progress-track",
                      children: /* @__PURE__ */ jsx_runtime4.jsx("div", {
                        className: `dcm-progress-fill ${progressPercent < 20 ? "dcm-progress-fill-warn" : "dcm-progress-fill-success"}`,
                        style: { width: `${progressPercent}%` }
                      })
                    }),
                    /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                      className: "dcm-row-tight",
                      children: [
                        /* @__PURE__ */ jsx_runtime4.jsx("button", {
                          type: "button",
                          className: "dcm-btn dcm-btn-primary",
                          disabled: busy,
                          "data-testid": "waitlist-inline-use-btn",
                          onClick: props.onAcknowledgeWaitlist,
                          children: t("waitlist.useNowBtn")
                        }),
                        /* @__PURE__ */ jsx_runtime4.jsx("button", {
                          type: "button",
                          className: "dcm-btn dcm-btn-danger",
                          disabled: busy,
                          "data-testid": "waitlist-inline-release-btn",
                          onClick: props.onReleaseWaitlist,
                          children: t("waitlist.releaseNowBtn")
                        })
                      ]
                    })
                  ]
                });
              })(),
              waitlist.status === "acknowledged" && /* @__PURE__ */ jsx_runtime4.jsx("div", {
                className: "dcm-banner dcm-banner-success",
                children: /* @__PURE__ */ jsx_runtime4.jsx("span", {
                  children: t("waitlist.acknowledgedNote", {
                    gpu: waitlist.claimedTarget ?? "GPU",
                    session: waitlist.claimedSessionName ?? "-"
                  })
                })
              }),
              waitlist.status === "auto_released" && waitlist.lastMessage && /* @__PURE__ */ jsx_runtime4.jsx("div", {
                className: "dcm-banner dcm-banner-warn",
                children: /* @__PURE__ */ jsx_runtime4.jsx("span", {
                  children: waitlist.lastMessage
                })
              }),
              waitlist.status === "error" && (waitlist.lastError || waitlist.lastMessage) && /* @__PURE__ */ jsx_runtime4.jsx("div", {
                className: "dcm-banner dcm-banner-error",
                children: /* @__PURE__ */ jsx_runtime4.jsx("span", {
                  children: waitlist.lastMessage ?? waitlist.lastError
                })
              }),
              (waitlistActive || waitlist.attemptCount > 0) && !waitlistClaimed && /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                className: "dcm-row-tight",
                "data-testid": "waitlist-status-meta",
                children: [
                  /* @__PURE__ */ jsx_runtime4.jsx("span", {
                    className: "dcm-tag",
                    children: t("waitlist.attemptCount", { count: waitlist.attemptCount })
                  }),
                  waitlist.status === "probing" && waitlist.currentTarget && /* @__PURE__ */ jsx_runtime4.jsx("span", {
                    className: "dcm-tag dcm-tag-info",
                    children: t("waitlist.currentTarget", { target: waitlist.currentTarget })
                  }),
                  waitlist.status === "waiting" && waitlist.nextAttemptAt && /* @__PURE__ */ jsx_runtime4.jsx("span", {
                    className: "dcm-tag",
                    children: t("waitlist.nextCheck", { time: formatProbeTime(waitlist.nextAttemptAt) })
                  })
                ]
              }),
              waitlistActive && waitlist.lastMessage && /* @__PURE__ */ jsx_runtime4.jsx("div", {
                className: "dcm-hint",
                children: waitlist.lastMessage
              }),
              /* @__PURE__ */ jsx_runtime4.jsx("div", {
                className: "dcm-row-tight",
                children: waitlistActive ? /* @__PURE__ */ jsx_runtime4.jsx("button", {
                  type: "button",
                  className: "dcm-btn",
                  disabled: busy,
                  "data-testid": "waitlist-stop-btn",
                  onClick: props.onStopWaitlist,
                  children: t("waitlist.stopBtn")
                }) : /* @__PURE__ */ jsx_runtime4.jsx("button", {
                  type: "button",
                  className: "dcm-btn dcm-btn-primary",
                  disabled: busy || waitlistClaimed || selectedTargets.length === 0 || account.authState !== "AUTHENTICATED" || data.capabilities.createRuntime.level === "unsupported",
                  title: selectedTargets.length === 0 ? t("waitlist.needTarget") : undefined,
                  "data-testid": "waitlist-start-btn",
                  onClick: () => props.onStartWaitlist({
                    targets: selectedTargets,
                    intervalMinutes,
                    autoReleaseMinutes
                  }),
                  children: t("waitlist.startBtn")
                })
              })
            ]
          })
        ]
      }),
      /* @__PURE__ */ jsx_runtime4.jsxs("div", {
        className: "dcm-section",
        children: [
          /* @__PURE__ */ jsx_runtime4.jsxs("div", {
            className: "dcm-section-head",
            children: [
              /* @__PURE__ */ jsx_runtime4.jsx("span", {
                className: "dcm-section-title",
                children: t("gpu.sectionTitle")
              }),
              data.availabilityProbe.running ? /* @__PURE__ */ jsx_runtime4.jsx("button", {
                type: "button",
                className: "dcm-btn",
                "data-testid": "probe-stop-btn",
                onClick: props.onStopProbe,
                children: t("gpu.probeStop")
              }) : /* @__PURE__ */ jsx_runtime4.jsxs("button", {
                type: "button",
                className: "dcm-btn",
                disabled: busy || account.authState !== "AUTHENTICATED" || data.capabilities.createRuntime.level === "unsupported",
                "data-testid": "probe-all-btn",
                onClick: () => props.onProbeAvailability(),
                children: [
                  /* @__PURE__ */ jsx_runtime4.jsx(RefreshIcon, {}),
                  t("gpu.probeNow")
                ]
              })
            ]
          }),
          /* @__PURE__ */ jsx_runtime4.jsxs("div", {
            className: "dcm-surface",
            style: { padding: "8px 10px", gap: 4 },
            "data-testid": "probe-status-bar",
            children: [
              /* @__PURE__ */ jsx_runtime4.jsxs("div", {
                className: "dcm-row",
                children: [
                  /* @__PURE__ */ jsx_runtime4.jsx("span", {
                    className: "dcm-hint",
                    children: data.availabilityProbe.running ? t("gpu.probing", {
                      target: data.availabilityProbe.currentTarget ?? "...",
                      done: data.availabilityProbe.completedCount,
                      total: data.availabilityProbe.totalCount
                    }) : data.settings.availabilityProbe.enabled ? t("gpu.probeAutoOn", { min: data.settings.availabilityProbe.intervalMinutes }) : t("gpu.probeAutoOff")
                  }),
                  data.availabilityProbe.lastCompletedAt && /* @__PURE__ */ jsx_runtime4.jsx("span", {
                    className: "dcm-hint",
                    children: t("gpu.probeLastChecked", { time: formatProbeTime(data.availabilityProbe.lastCompletedAt) })
                  })
                ]
              }),
              !data.availabilityProbe.running && data.availabilityProbe.nextScheduledAt && data.settings.availabilityProbe.enabled && /* @__PURE__ */ jsx_runtime4.jsx("span", {
                className: "dcm-hint",
                children: t("gpu.probeTargetsNext", {
                  targets: data.settings.availabilityProbe.targets.join(" / "),
                  time: formatProbeTime(data.availabilityProbe.nextScheduledAt)
                })
              })
            ]
          }),
          /* @__PURE__ */ jsx_runtime4.jsx("p", {
            className: "dcm-hint",
            children: t("account.estimateDisclaimer")
          }),
          gpuResources.length === 0 ? /* @__PURE__ */ jsx_runtime4.jsx("div", {
            className: "dcm-surface dcm-hint",
            "data-testid": "gpu-list-empty",
            children: t("gpu.empty")
          }) : gpuResources.map(renderResourceCard)
        ]
      }),
      otherResources.length > 0 && /* @__PURE__ */ jsx_runtime4.jsxs("div", {
        className: "dcm-section",
        children: [
          /* @__PURE__ */ jsx_runtime4.jsx("div", {
            className: "dcm-section-head",
            children: /* @__PURE__ */ jsx_runtime4.jsx("span", {
              className: "dcm-section-title",
              children: t("gpu.tpuSectionTitle")
            })
          }),
          otherResources.map(renderResourceCard)
        ]
      })
    ]
  });
}

// src/client/components/SessionsDiagnosticsView.tsx
var jsx_runtime5 = require("react/jsx-runtime");
function layerStatusTag(status, t) {
  switch (status) {
    case "ok":
      return { cls: "dcm-tag dcm-tag-success", label: t("layer.status.ok") };
    case "warning":
      return { cls: "dcm-tag dcm-tag-warn", label: t("layer.status.warning") };
    case "error":
      return { cls: "dcm-tag dcm-tag-danger", label: t("layer.status.error") };
    case "not_applicable":
      return { cls: "dcm-tag", label: t("layer.status.not_applicable") };
    default:
      return { cls: "dcm-tag", label: t("layer.status.unknown") };
  }
}
function SessionsDiagnosticsView(props) {
  const { data, busy, t } = props;
  return /* @__PURE__ */ jsx_runtime5.jsxs(jsx_runtime5.Fragment, {
    children: [
      /* @__PURE__ */ jsx_runtime5.jsxs("div", {
        className: "dcm-section",
        children: [
          /* @__PURE__ */ jsx_runtime5.jsx("div", {
            className: "dcm-section-head",
            children: /* @__PURE__ */ jsx_runtime5.jsxs("span", {
              className: "dcm-section-title",
              children: [
                t("sessions.sectionTitle"),
                " (",
                data.runtimes.length,
                ")"
              ]
            })
          }),
          data.runtimes.length === 0 ? /* @__PURE__ */ jsx_runtime5.jsx("div", {
            className: "dcm-surface dcm-hint",
            "data-testid": "sessions-empty",
            children: t("sessions.empty")
          }) : data.runtimes.map((rt) => {
            const target = rt.name ?? rt.endpoint;
            const uptimeSec = rt.startedAt ? Math.max(0, Math.round((Date.now() - Date.parse(rt.startedAt)) / 1000)) : null;
            return /* @__PURE__ */ jsx_runtime5.jsxs("div", {
              className: `dcm-surface ${rt.clientAttached ? "dcm-surface-active" : ""}`,
              "data-testid": `session-item-${target}`,
              children: [
                /* @__PURE__ */ jsx_runtime5.jsx("div", {
                  className: "dcm-row",
                  children: /* @__PURE__ */ jsx_runtime5.jsxs("div", {
                    className: "dcm-row-tight",
                    children: [
                      /* @__PURE__ */ jsx_runtime5.jsx("strong", {
                        children: rt.name ?? rt.endpoint
                      }),
                      /* @__PURE__ */ jsx_runtime5.jsx("span", {
                        className: "dcm-tag dcm-tag-info",
                        children: rt.hardwareLabel
                      }),
                      /* @__PURE__ */ jsx_runtime5.jsx("span", {
                        className: `dcm-tag ${rt.origin === "plugin_managed" ? "dcm-tag-success" : "dcm-tag-warn"}`,
                        children: rt.isOrphan ? t("sessions.originOrphan") : rt.origin === "plugin_managed" ? t("sessions.originPlugin") : t("sessions.originExternal")
                      }),
                      rt.clientAttached && /* @__PURE__ */ jsx_runtime5.jsx("span", {
                        className: "dcm-tag dcm-tag-success",
                        children: t("status.connected")
                      })
                    ]
                  })
                }),
                /* @__PURE__ */ jsx_runtime5.jsxs("div", {
                  className: "dcm-kv-list",
                  children: [
                    /* @__PURE__ */ jsx_runtime5.jsxs("div", {
                      className: "dcm-kv",
                      children: [
                        /* @__PURE__ */ jsx_runtime5.jsx("span", {
                          className: "dcm-kv-k",
                          children: "Endpoint"
                        }),
                        /* @__PURE__ */ jsx_runtime5.jsx("span", {
                          className: "dcm-kv-v",
                          children: formatOwnText(rt, "endpoint")
                        })
                      ]
                    }),
                    /* @__PURE__ */ jsx_runtime5.jsxs("div", {
                      className: "dcm-kv",
                      children: [
                        /* @__PURE__ */ jsx_runtime5.jsx("span", {
                          className: "dcm-kv-k",
                          children: "Shape / Variant"
                        }),
                        /* @__PURE__ */ jsx_runtime5.jsxs("span", {
                          className: "dcm-kv-v",
                          children: [
                            rt.shape,
                            " · ",
                            rt.variant
                          ]
                        })
                      ]
                    }),
                    /* @__PURE__ */ jsx_runtime5.jsxs("div", {
                      className: "dcm-kv",
                      children: [
                        /* @__PURE__ */ jsx_runtime5.jsx("span", {
                          className: "dcm-kv-k",
                          children: "Kernel"
                        }),
                        /* @__PURE__ */ jsx_runtime5.jsx("span", {
                          className: "dcm-kv-v",
                          children: formatOwnText(rt, "kernelStatus", "暂不可获取")
                        })
                      ]
                    }),
                    /* @__PURE__ */ jsx_runtime5.jsxs("div", {
                      className: "dcm-kv",
                      children: [
                        /* @__PURE__ */ jsx_runtime5.jsx("span", {
                          className: "dcm-kv-k",
                          children: t("runtime.uptime")
                        }),
                        /* @__PURE__ */ jsx_runtime5.jsx("span", {
                          className: "dcm-kv-v",
                          children: uptimeSec !== null ? formatElapsedClock(uptimeSec) : "暂不可获取"
                        })
                      ]
                    })
                  ]
                }),
                /* @__PURE__ */ jsx_runtime5.jsxs("div", {
                  className: "dcm-row-tight",
                  children: [
                    rt.clientAttached ? /* @__PURE__ */ jsx_runtime5.jsx("button", {
                      type: "button",
                      className: "dcm-btn",
                      disabled: busy,
                      onClick: props.onDisconnect,
                      children: t("runtime.disconnect")
                    }) : /* @__PURE__ */ jsx_runtime5.jsx("button", {
                      type: "button",
                      className: "dcm-btn dcm-btn-primary",
                      disabled: busy,
                      onClick: () => props.onConnect(target),
                      children: t("gpu.connectExisting")
                    }),
                    /* @__PURE__ */ jsx_runtime5.jsxs("button", {
                      type: "button",
                      className: "dcm-btn",
                      onClick: () => props.onOpenUrl(rt.colabWebUrl),
                      children: [
                        /* @__PURE__ */ jsx_runtime5.jsx(ExternalLinkIcon, {}),
                        t("runtime.openBrowser")
                      ]
                    }),
                    rt.name && /* @__PURE__ */ jsx_runtime5.jsx("button", {
                      type: "button",
                      className: "dcm-btn",
                      disabled: busy,
                      onClick: () => props.onRestartKernel(rt.name),
                      children: t("runtime.restartKernel")
                    }),
                    /* @__PURE__ */ jsx_runtime5.jsx("button", {
                      type: "button",
                      className: "dcm-btn dcm-btn-danger",
                      disabled: busy,
                      "data-testid": `terminate-session-${target}`,
                      onClick: () => props.onRequestTerminate(rt),
                      children: t("runtime.terminate")
                    })
                  ]
                })
              ]
            }, rt.endpoint);
          })
        ]
      }),
      /* @__PURE__ */ jsx_runtime5.jsxs("div", {
        className: "dcm-section",
        children: [
          /* @__PURE__ */ jsx_runtime5.jsxs("div", {
            className: "dcm-section-head",
            children: [
              /* @__PURE__ */ jsx_runtime5.jsx("span", {
                className: "dcm-section-title",
                children: t("sessions.modelAdapterTitle")
              }),
              /* @__PURE__ */ jsx_runtime5.jsx("span", {
                className: `dcm-tag ${data.modelService.proxyState === "error" ? "dcm-tag-danger" : data.modelService.configured ? "dcm-tag-info" : ""}`,
                children: data.modelService.proxyState
              })
            ]
          }),
          /* @__PURE__ */ jsx_runtime5.jsxs("div", {
            className: "dcm-surface",
            "data-testid": "model-adapter-card",
            children: [
              data.modelService.configured ? /* @__PURE__ */ jsx_runtime5.jsxs("div", {
                className: "dcm-kv-list",
                children: [
                  /* @__PURE__ */ jsx_runtime5.jsxs("div", {
                    className: "dcm-kv",
                    children: [
                      /* @__PURE__ */ jsx_runtime5.jsx("span", {
                        className: "dcm-kv-k",
                        children: "代理目录"
                      }),
                      /* @__PURE__ */ jsx_runtime5.jsx("span", {
                        className: "dcm-kv-v",
                        children: data.modelService.serviceName ?? "—"
                      })
                    ]
                  }),
                  /* @__PURE__ */ jsx_runtime5.jsxs("div", {
                    className: "dcm-kv",
                    children: [
                      /* @__PURE__ */ jsx_runtime5.jsx("span", {
                        className: "dcm-kv-k",
                        children: "关联会话名"
                      }),
                      /* @__PURE__ */ jsx_runtime5.jsxs("span", {
                        className: "dcm-kv-v",
                        children: [
                          data.modelService.sessionName ?? "—",
                          " (",
                          data.modelService.runtimeDetected ? "云端存活" : "当前未运行",
                          ")"
                        ]
                      })
                    ]
                  }),
                  /* @__PURE__ */ jsx_runtime5.jsxs("div", {
                    className: "dcm-kv",
                    children: [
                      /* @__PURE__ */ jsx_runtime5.jsx("span", {
                        className: "dcm-kv-k",
                        children: "配置模型"
                      }),
                      /* @__PURE__ */ jsx_runtime5.jsx("span", {
                        className: "dcm-kv-v",
                        children: data.modelService.configuredModel ?? "—"
                      })
                    ]
                  }),
                  data.modelService.lastSummary && /* @__PURE__ */ jsx_runtime5.jsxs("div", {
                    className: "dcm-kv",
                    children: [
                      /* @__PURE__ */ jsx_runtime5.jsx("span", {
                        className: "dcm-kv-k",
                        children: "最近日志"
                      }),
                      /* @__PURE__ */ jsx_runtime5.jsx("span", {
                        className: "dcm-kv-v",
                        children: data.modelService.lastSummary
                      })
                    ]
                  })
                ]
              }) : null,
              /* @__PURE__ */ jsx_runtime5.jsx("p", {
                className: "dcm-hint",
                children: data.modelService.note
              })
            ]
          })
        ]
      }),
      /* @__PURE__ */ jsx_runtime5.jsxs("div", {
        className: "dcm-section",
        children: [
          /* @__PURE__ */ jsx_runtime5.jsx("div", {
            className: "dcm-section-head",
            children: /* @__PURE__ */ jsx_runtime5.jsx("span", {
              className: "dcm-section-title",
              children: t("sessions.layersTitle")
            })
          }),
          /* @__PURE__ */ jsx_runtime5.jsx("div", {
            className: "dcm-surface",
            "data-testid": "diagnostic-layers",
            children: /* @__PURE__ */ jsx_runtime5.jsx("div", {
              className: "dcm-kv-list",
              children: data.layers.map((item) => {
                const badge = layerStatusTag(item.status, t);
                const labelKey = `layer.${item.layer}`;
                return /* @__PURE__ */ jsx_runtime5.jsxs("div", {
                  className: "dcm-kv",
                  children: [
                    /* @__PURE__ */ jsx_runtime5.jsx("span", {
                      className: "dcm-kv-k",
                      children: t(labelKey)
                    }),
                    /* @__PURE__ */ jsx_runtime5.jsxs("span", {
                      className: "dcm-kv-v",
                      children: [
                        /* @__PURE__ */ jsx_runtime5.jsx("span", {
                          className: badge.cls,
                          style: { marginRight: 6 },
                          children: badge.label
                        }),
                        item.summary
                      ]
                    })
                  ]
                }, item.layer);
              })
            })
          })
        ]
      }),
      /* @__PURE__ */ jsx_runtime5.jsxs("div", {
        className: "dcm-section",
        children: [
          /* @__PURE__ */ jsx_runtime5.jsxs("div", {
            className: "dcm-section-head",
            children: [
              /* @__PURE__ */ jsx_runtime5.jsx("span", {
                className: "dcm-section-title",
                children: t("sessions.diagnosticsTitle")
              }),
              data.diagnostics.length > 0 && /* @__PURE__ */ jsx_runtime5.jsx("button", {
                type: "button",
                className: "dcm-btn dcm-btn-ghost",
                onClick: props.onClearDiagnostics,
                children: t("diag.clearAll")
              })
            ]
          }),
          data.diagnostics.length === 0 ? /* @__PURE__ */ jsx_runtime5.jsx("div", {
            className: "dcm-surface dcm-hint",
            children: t("sessions.diagnosticsEmpty")
          }) : data.diagnostics.map((err) => /* @__PURE__ */ jsx_runtime5.jsx(DiagnosticCard, {
            error: err,
            t,
            onRetry: props.onRefresh
          }, err.id))
        ]
      }),
      /* @__PURE__ */ jsx_runtime5.jsxs("div", {
        className: "dcm-section",
        children: [
          /* @__PURE__ */ jsx_runtime5.jsx("div", {
            className: "dcm-section-head",
            children: /* @__PURE__ */ jsx_runtime5.jsx("span", {
              className: "dcm-section-title",
              children: t("sessions.officialTitle")
            })
          }),
          /* @__PURE__ */ jsx_runtime5.jsxs("div", {
            className: "dcm-row-tight",
            children: [
              /* @__PURE__ */ jsx_runtime5.jsxs("button", {
                type: "button",
                className: "dcm-btn",
                onClick: () => props.onOpenUrl(data.officialLinks.colabHome),
                children: [
                  /* @__PURE__ */ jsx_runtime5.jsx(ExternalLinkIcon, {}),
                  " ",
                  t("sessions.openColabHome")
                ]
              }),
              /* @__PURE__ */ jsx_runtime5.jsxs("button", {
                type: "button",
                className: "dcm-btn",
                onClick: () => props.onOpenUrl(data.officialLinks.manageSessions),
                children: [
                  /* @__PURE__ */ jsx_runtime5.jsx(ExternalLinkIcon, {}),
                  " ",
                  t("sessions.openManageSessions")
                ]
              }),
              /* @__PURE__ */ jsx_runtime5.jsxs("button", {
                type: "button",
                className: "dcm-btn",
                onClick: () => props.onOpenUrl(data.officialLinks.tos),
                children: [
                  /* @__PURE__ */ jsx_runtime5.jsx(ExternalLinkIcon, {}),
                  " ",
                  t("sessions.openTos")
                ]
              }),
              /* @__PURE__ */ jsx_runtime5.jsxs("button", {
                type: "button",
                className: "dcm-btn",
                onClick: () => props.onOpenUrl(data.officialLinks.faq),
                children: [
                  /* @__PURE__ */ jsx_runtime5.jsx(ExternalLinkIcon, {}),
                  " ",
                  t("sessions.openFaq")
                ]
              }),
              /* @__PURE__ */ jsx_runtime5.jsxs("button", {
                type: "button",
                className: "dcm-btn",
                onClick: () => props.onOpenUrl(data.officialLinks.googleAiPlans),
                children: [
                  /* @__PURE__ */ jsx_runtime5.jsx(ExternalLinkIcon, {}),
                  " ",
                  t("sessions.openPlans")
                ]
              })
            ]
          })
        ]
      })
    ]
  });
}

// src/client/components/SettingsView.tsx
var import_react4 = require("react");
var jsx_runtime6 = require("react/jsx-runtime");
var PROBE_TARGET_OPTIONS = [
  { key: "G4", label: "G4 (RTX PRO 6000 · 96GB)" },
  { key: "A100:hm", labelKey: "settings.probeTargetA100Hm" },
  { key: "A100", labelKey: "settings.probeTargetA100Std" },
  { key: "H100", label: "H100 (80GB)" },
  { key: "L4", label: "L4 (24GB)" },
  { key: "T4", label: "T4 (16GB)" }
];
function SettingsView(props) {
  const { settings, pluginVersion, busy, t } = props;
  const [draft, setDraft] = import_react4.useState(() => structuredClone(settings));
  const [savedFlag, setSavedFlag] = import_react4.useState(false);
  import_react4.useEffect(() => {
    setDraft(structuredClone(settings));
  }, [settings]);
  const toggleProbeTarget = (key) => {
    const current = draft.availabilityProbe.targets;
    const exists = current.includes(key);
    const next = exists ? current.filter((item) => item !== key) : [...current, key];
    if (next.length === 0)
      return;
    setDraft({
      ...draft,
      availabilityProbe: { ...draft.availabilityProbe, targets: next }
    });
  };
  const handleSave = async () => {
    setSavedFlag(false);
    await props.onSave(draft);
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 2000);
  };
  const parseNumOrNull = (val) => {
    const trimmed = val.trim();
    if (!trimmed)
      return null;
    const n = Number(trimmed);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };
  return /* @__PURE__ */ jsx_runtime6.jsxs("div", {
    className: "dcm-section",
    "data-testid": "colab-settings-view",
    children: [
      /* @__PURE__ */ jsx_runtime6.jsxs("div", {
        className: "dcm-surface",
        children: [
          /* @__PURE__ */ jsx_runtime6.jsx("div", {
            className: "dcm-section-title",
            children: t("settings.accountTitle")
          }),
          /* @__PURE__ */ jsx_runtime6.jsxs("div", {
            className: "dcm-field",
            children: [
              /* @__PURE__ */ jsx_runtime6.jsx("label", {
                className: "dcm-field-label",
                htmlFor: "dcm-auth-provider",
                children: t("settings.authProvider")
              }),
              /* @__PURE__ */ jsx_runtime6.jsxs("select", {
                id: "dcm-auth-provider",
                className: "dcm-select",
                value: draft.authProvider,
                onChange: (e) => setDraft({ ...draft, authProvider: e.target.value }),
                children: [
                  /* @__PURE__ */ jsx_runtime6.jsx("option", {
                    value: "oauth2",
                    children: "Official OAuth2 (OS Keychain / 推荐)"
                  }),
                  /* @__PURE__ */ jsx_runtime6.jsx("option", {
                    value: "adc",
                    children: "Google ADC (gcloud application-default)"
                  })
                ]
              })
            ]
          }),
          /* @__PURE__ */ jsx_runtime6.jsxs("div", {
            className: "dcm-row-tight",
            children: [
              /* @__PURE__ */ jsx_runtime6.jsx("button", {
                type: "button",
                className: "dcm-btn dcm-btn-primary",
                disabled: busy,
                onClick: () => void props.onLogin(),
                children: t("account.reauth")
              }),
              /* @__PURE__ */ jsx_runtime6.jsx("button", {
                type: "button",
                className: "dcm-btn dcm-btn-danger",
                disabled: busy,
                onClick: () => void props.onSignOut(),
                children: t("account.signOut")
              })
            ]
          })
        ]
      }),
      /* @__PURE__ */ jsx_runtime6.jsxs("div", {
        className: "dcm-surface",
        children: [
          /* @__PURE__ */ jsx_runtime6.jsx("div", {
            className: "dcm-section-title",
            children: t("settings.displayTitle")
          }),
          /* @__PURE__ */ jsx_runtime6.jsxs("label", {
            className: "dcm-check",
            children: [
              /* @__PURE__ */ jsx_runtime6.jsx("input", {
                type: "checkbox",
                checked: draft.showStatusBar,
                onChange: (e) => setDraft({ ...draft, showStatusBar: e.target.checked })
              }),
              /* @__PURE__ */ jsx_runtime6.jsx("span", {
                children: t("settings.showStatusBar")
              })
            ]
          }),
          /* @__PURE__ */ jsx_runtime6.jsxs("div", {
            className: "dcm-field",
            children: [
              /* @__PURE__ */ jsx_runtime6.jsx("label", {
                className: "dcm-field-label",
                htmlFor: "dcm-lang",
                children: t("settings.language")
              }),
              /* @__PURE__ */ jsx_runtime6.jsxs("select", {
                id: "dcm-lang",
                className: "dcm-select",
                value: draft.language,
                onChange: (e) => setDraft({ ...draft, language: e.target.value }),
                children: [
                  /* @__PURE__ */ jsx_runtime6.jsx("option", {
                    value: "auto",
                    children: t("settings.langAuto")
                  }),
                  /* @__PURE__ */ jsx_runtime6.jsx("option", {
                    value: "zh-CN",
                    children: "简体中文 (zh-CN)"
                  }),
                  /* @__PURE__ */ jsx_runtime6.jsx("option", {
                    value: "en-US",
                    children: "English (en-US)"
                  })
                ]
              })
            ]
          }),
          /* @__PURE__ */ jsx_runtime6.jsxs("div", {
            className: "dcm-field",
            children: [
              /* @__PURE__ */ jsx_runtime6.jsx("label", {
                className: "dcm-field-label",
                htmlFor: "dcm-refresh-interval",
                children: t("settings.refreshInterval")
              }),
              /* @__PURE__ */ jsx_runtime6.jsxs("select", {
                id: "dcm-refresh-interval",
                className: "dcm-select",
                value: String(draft.refreshIntervalSeconds),
                onChange: (e) => setDraft({ ...draft, refreshIntervalSeconds: Number(e.target.value) }),
                children: [
                  /* @__PURE__ */ jsx_runtime6.jsx("option", {
                    value: "0",
                    children: t("settings.refreshManual")
                  }),
                  /* @__PURE__ */ jsx_runtime6.jsx("option", {
                    value: "30",
                    children: "30s"
                  }),
                  /* @__PURE__ */ jsx_runtime6.jsx("option", {
                    value: "60",
                    children: "60s"
                  }),
                  /* @__PURE__ */ jsx_runtime6.jsx("option", {
                    value: "120",
                    children: "120s"
                  })
                ]
              })
            ]
          })
        ]
      }),
      /* @__PURE__ */ jsx_runtime6.jsxs("div", {
        className: "dcm-surface",
        children: [
          /* @__PURE__ */ jsx_runtime6.jsx("div", {
            className: "dcm-section-title",
            children: t("settings.alertsTitle")
          }),
          /* @__PURE__ */ jsx_runtime6.jsxs("div", {
            className: "dcm-metric-grid",
            children: [
              /* @__PURE__ */ jsx_runtime6.jsxs("div", {
                className: "dcm-field",
                children: [
                  /* @__PURE__ */ jsx_runtime6.jsx("label", {
                    className: "dcm-field-label",
                    htmlFor: "dcm-low-cu",
                    children: t("settings.lowBalanceCu")
                  }),
                  /* @__PURE__ */ jsx_runtime6.jsx("input", {
                    id: "dcm-low-cu",
                    type: "number",
                    min: 0,
                    className: "dcm-input",
                    value: draft.lowBalanceThresholdCu,
                    onChange: (e) => setDraft({ ...draft, lowBalanceThresholdCu: Math.max(0, Number(e.target.value) || 0) })
                  })
                ]
              }),
              /* @__PURE__ */ jsx_runtime6.jsxs("div", {
                className: "dcm-field",
                children: [
                  /* @__PURE__ */ jsx_runtime6.jsx("label", {
                    className: "dcm-field-label",
                    htmlFor: "dcm-low-h",
                    children: t("settings.lowHours")
                  }),
                  /* @__PURE__ */ jsx_runtime6.jsx("input", {
                    id: "dcm-low-h",
                    type: "number",
                    min: 0,
                    className: "dcm-input",
                    value: draft.lowHoursThreshold,
                    onChange: (e) => setDraft({ ...draft, lowHoursThreshold: Math.max(0, Number(e.target.value) || 0) })
                  })
                ]
              })
            ]
          }),
          /* @__PURE__ */ jsx_runtime6.jsxs("label", {
            className: "dcm-check",
            children: [
              /* @__PURE__ */ jsx_runtime6.jsx("input", {
                type: "checkbox",
                checked: draft.notifyConnectionError,
                onChange: (e) => setDraft({ ...draft, notifyConnectionError: e.target.checked })
              }),
              /* @__PURE__ */ jsx_runtime6.jsx("span", {
                children: t("settings.notifyError")
              })
            ]
          })
        ]
      }),
      /* @__PURE__ */ jsx_runtime6.jsxs("div", {
        className: "dcm-surface",
        children: [
          /* @__PURE__ */ jsx_runtime6.jsx("div", {
            className: "dcm-section-title",
            children: t("settings.adapterTitle")
          }),
          /* @__PURE__ */ jsx_runtime6.jsxs("label", {
            className: "dcm-check",
            children: [
              /* @__PURE__ */ jsx_runtime6.jsx("input", {
                type: "checkbox",
                checked: draft.enableLocalModelAdapter,
                onChange: (e) => setDraft({ ...draft, enableLocalModelAdapter: e.target.checked })
              }),
              /* @__PURE__ */ jsx_runtime6.jsx("span", {
                children: t("settings.enableAdapter")
              })
            ]
          }),
          /* @__PURE__ */ jsx_runtime6.jsxs("div", {
            className: "dcm-field",
            children: [
              /* @__PURE__ */ jsx_runtime6.jsx("label", {
                className: "dcm-field-label",
                htmlFor: "dcm-adapter-path",
                children: t("settings.adapterPath")
              }),
              /* @__PURE__ */ jsx_runtime6.jsx("input", {
                id: "dcm-adapter-path",
                type: "text",
                className: "dcm-input",
                value: draft.localModelConfigPath,
                placeholder: "~/.dsh/local-models/colab-qwen4/settings.json",
                onChange: (e) => setDraft({ ...draft, localModelConfigPath: e.target.value })
              })
            ]
          })
        ]
      }),
      /* @__PURE__ */ jsx_runtime6.jsxs("div", {
        className: "dcm-surface",
        children: [
          /* @__PURE__ */ jsx_runtime6.jsx("div", {
            className: "dcm-section-title",
            children: t("settings.manualTitle")
          }),
          /* @__PURE__ */ jsx_runtime6.jsxs("label", {
            className: "dcm-check",
            children: [
              /* @__PURE__ */ jsx_runtime6.jsx("input", {
                type: "checkbox",
                checked: draft.manualEstimate.enabled,
                onChange: (e) => setDraft({
                  ...draft,
                  manualEstimate: { ...draft.manualEstimate, enabled: e.target.checked }
                })
              }),
              /* @__PURE__ */ jsx_runtime6.jsx("span", {
                children: t("settings.manualEnable")
              })
            ]
          }),
          /* @__PURE__ */ jsx_runtime6.jsxs("div", {
            className: "dcm-field",
            children: [
              /* @__PURE__ */ jsx_runtime6.jsx("label", {
                className: "dcm-field-label",
                htmlFor: "dcm-manual-sub",
                children: t("settings.manualSub")
              }),
              /* @__PURE__ */ jsx_runtime6.jsx("input", {
                id: "dcm-manual-sub",
                type: "text",
                className: "dcm-input",
                value: draft.manualEstimate.subscriptionLabel,
                placeholder: "Google AI Ultra / Colab Pro+",
                onChange: (e) => setDraft({
                  ...draft,
                  manualEstimate: { ...draft.manualEstimate, subscriptionLabel: e.target.value }
                })
              })
            ]
          }),
          /* @__PURE__ */ jsx_runtime6.jsxs("div", {
            className: "dcm-metric-grid",
            children: [
              /* @__PURE__ */ jsx_runtime6.jsxs("div", {
                className: "dcm-field",
                children: [
                  /* @__PURE__ */ jsx_runtime6.jsx("label", {
                    className: "dcm-field-label",
                    htmlFor: "dcm-manual-bal",
                    children: t("settings.manualBalance")
                  }),
                  /* @__PURE__ */ jsx_runtime6.jsx("input", {
                    id: "dcm-manual-bal",
                    type: "number",
                    min: 0,
                    step: "0.1",
                    className: "dcm-input",
                    value: draft.manualEstimate.balanceCu ?? "",
                    onChange: (e) => setDraft({
                      ...draft,
                      manualEstimate: { ...draft.manualEstimate, balanceCu: parseNumOrNull(e.target.value) }
                    })
                  })
                ]
              }),
              /* @__PURE__ */ jsx_runtime6.jsxs("div", {
                className: "dcm-field",
                children: [
                  /* @__PURE__ */ jsx_runtime6.jsx("label", {
                    className: "dcm-field-label",
                    htmlFor: "dcm-manual-grant",
                    children: t("settings.manualCycleGrant")
                  }),
                  /* @__PURE__ */ jsx_runtime6.jsx("input", {
                    id: "dcm-manual-grant",
                    type: "number",
                    min: 0,
                    step: "1",
                    className: "dcm-input",
                    value: draft.manualEstimate.cycleGrantCu ?? "",
                    onChange: (e) => setDraft({
                      ...draft,
                      manualEstimate: { ...draft.manualEstimate, cycleGrantCu: parseNumOrNull(e.target.value) }
                    })
                  })
                ]
              }),
              /* @__PURE__ */ jsx_runtime6.jsxs("div", {
                className: "dcm-field",
                children: [
                  /* @__PURE__ */ jsx_runtime6.jsx("label", {
                    className: "dcm-field-label",
                    htmlFor: "dcm-manual-used",
                    children: t("settings.manualCycleUsed")
                  }),
                  /* @__PURE__ */ jsx_runtime6.jsx("input", {
                    id: "dcm-manual-used",
                    type: "number",
                    min: 0,
                    step: "0.1",
                    className: "dcm-input",
                    value: draft.manualEstimate.cycleUsedCu ?? "",
                    onChange: (e) => setDraft({
                      ...draft,
                      manualEstimate: { ...draft.manualEstimate, cycleUsedCu: parseNumOrNull(e.target.value) }
                    })
                  })
                ]
              })
            ]
          })
        ]
      }),
      /* @__PURE__ */ jsx_runtime6.jsxs("div", {
        className: "dcm-surface",
        children: [
          /* @__PURE__ */ jsx_runtime6.jsx("div", {
            className: "dcm-section-title",
            children: t("settings.probeTitle")
          }),
          /* @__PURE__ */ jsx_runtime6.jsxs("label", {
            className: "dcm-check",
            children: [
              /* @__PURE__ */ jsx_runtime6.jsx("input", {
                type: "checkbox",
                checked: draft.availabilityProbe.enabled,
                onChange: (e) => setDraft({
                  ...draft,
                  availabilityProbe: { ...draft.availabilityProbe, enabled: e.target.checked }
                })
              }),
              /* @__PURE__ */ jsx_runtime6.jsx("span", {
                children: t("settings.probeEnable")
              })
            ]
          }),
          /* @__PURE__ */ jsx_runtime6.jsxs("div", {
            className: "dcm-field",
            children: [
              /* @__PURE__ */ jsx_runtime6.jsx("label", {
                className: "dcm-field-label",
                htmlFor: "dcm-probe-interval",
                children: t("settings.probeInterval")
              }),
              /* @__PURE__ */ jsx_runtime6.jsxs("select", {
                id: "dcm-probe-interval",
                className: "dcm-select",
                value: String(draft.availabilityProbe.intervalMinutes),
                onChange: (e) => setDraft({
                  ...draft,
                  availabilityProbe: { ...draft.availabilityProbe, intervalMinutes: Number(e.target.value) }
                }),
                children: [
                  /* @__PURE__ */ jsx_runtime6.jsx("option", {
                    value: "10",
                    children: t("settings.probeMinutes", { min: 10 })
                  }),
                  /* @__PURE__ */ jsx_runtime6.jsx("option", {
                    value: "15",
                    children: t("settings.probeMinutes", { min: 15 })
                  }),
                  /* @__PURE__ */ jsx_runtime6.jsx("option", {
                    value: "30",
                    children: t("settings.probeMinutes", { min: 30 })
                  }),
                  /* @__PURE__ */ jsx_runtime6.jsx("option", {
                    value: "60",
                    children: t("settings.probeMinutes", { min: 60 })
                  })
                ]
              })
            ]
          }),
          /* @__PURE__ */ jsx_runtime6.jsxs("div", {
            className: "dcm-field",
            children: [
              /* @__PURE__ */ jsx_runtime6.jsx("div", {
                className: "dcm-field-label",
                children: t("settings.probeTargets")
              }),
              /* @__PURE__ */ jsx_runtime6.jsx("div", {
                style: { display: "flex", flexDirection: "column", gap: 6 },
                children: PROBE_TARGET_OPTIONS.map((opt) => /* @__PURE__ */ jsx_runtime6.jsxs("label", {
                  className: "dcm-check",
                  children: [
                    /* @__PURE__ */ jsx_runtime6.jsx("input", {
                      type: "checkbox",
                      checked: draft.availabilityProbe.targets.includes(opt.key),
                      onChange: () => toggleProbeTarget(opt.key)
                    }),
                    /* @__PURE__ */ jsx_runtime6.jsx("span", {
                      children: opt.labelKey ? t(opt.labelKey) : opt.label
                    })
                  ]
                }, opt.key))
              })
            ]
          }),
          /* @__PURE__ */ jsx_runtime6.jsx("p", {
            className: "dcm-hint",
            children: t("settings.probeNote")
          })
        ]
      }),
      /* @__PURE__ */ jsx_runtime6.jsxs("div", {
        className: "dcm-surface",
        children: [
          /* @__PURE__ */ jsx_runtime6.jsx("div", {
            className: "dcm-section-title",
            children: t("settings.maintenanceTitle")
          }),
          /* @__PURE__ */ jsx_runtime6.jsxs("div", {
            className: "dcm-row-tight",
            children: [
              /* @__PURE__ */ jsx_runtime6.jsx("button", {
                type: "button",
                className: "dcm-btn dcm-btn-primary",
                disabled: busy,
                "data-testid": "save-settings-btn",
                onClick: () => void handleSave(),
                children: savedFlag ? t("settings.saved") : t("settings.save")
              }),
              /* @__PURE__ */ jsx_runtime6.jsx("button", {
                type: "button",
                className: "dcm-btn",
                disabled: busy,
                onClick: () => void props.onClearCache(),
                children: t("settings.clearCache")
              }),
              /* @__PURE__ */ jsx_runtime6.jsx("button", {
                type: "button",
                className: "dcm-btn",
                disabled: busy,
                onClick: () => void props.onClearDiagnostics(),
                children: t("settings.clearDiagnostics")
              }),
              /* @__PURE__ */ jsx_runtime6.jsx("button", {
                type: "button",
                className: "dcm-btn dcm-btn-ghost",
                disabled: busy,
                onClick: () => void props.onReset(),
                children: t("settings.resetDefaults")
              })
            ]
          }),
          /* @__PURE__ */ jsx_runtime6.jsxs("div", {
            className: "dcm-kv-list",
            children: [
              /* @__PURE__ */ jsx_runtime6.jsxs("div", {
                className: "dcm-kv",
                children: [
                  /* @__PURE__ */ jsx_runtime6.jsx("span", {
                    className: "dcm-kv-k",
                    children: t("settings.version")
                  }),
                  /* @__PURE__ */ jsx_runtime6.jsxs("span", {
                    className: "dcm-kv-v",
                    children: [
                      "v",
                      pluginVersion
                    ]
                  })
                ]
              }),
              /* @__PURE__ */ jsx_runtime6.jsxs("div", {
                className: "dcm-kv",
                children: [
                  /* @__PURE__ */ jsx_runtime6.jsx("span", {
                    className: "dcm-kv-k",
                    children: t("settings.license")
                  }),
                  /* @__PURE__ */ jsx_runtime6.jsx("span", {
                    className: "dcm-kv-v",
                    children: "Apache-2.0"
                  })
                ]
              })
            ]
          }),
          /* @__PURE__ */ jsx_runtime6.jsx("p", {
            className: "dcm-hint",
            children: t("settings.privacyNote")
          })
        ]
      })
    ]
  });
}

// src/client/locales.ts
var zh = {
  "plugin.name": "Colab Manager",
  "tab.title": "Colab 资源管理",
  "guide.title": "Colab 资源管理",
  "guide.description": "查看算力额度与管理 GPU 连接",
  "shortcut.open": "打开 Colab 资源管理",
  "shortcut.noSession": "请先打开一个会话再打开右侧边栏",
  "status.unauthenticated": "未登录",
  "status.disconnected": "未连接",
  "status.connecting": "正在连接",
  "status.connected": "已连接",
  "status.error": "连接异常",
  "status.mockMode": "Mock 测试模式",
  "toolbar.refresh": "刷新",
  "toolbar.refreshing": "刷新中…",
  "toolbar.settings": "设置",
  "tabs.overview": "概览与 GPU",
  "tabs.sessions": "会话与诊断",
  "tabs.settings": "设置",
  "provenance.official_live": "官方实时",
  "provenance.runtime_sampled": "运行时采集",
  "provenance.local_estimate": "本地估算",
  "provenance.manual_input": "手动输入",
  "provenance.unavailable": "暂不可获取",
  "account.sectionTitle": "账户与计算额度",
  "account.googleAccount": "Google 账户",
  "account.subscription": "订阅计划",
  "account.subscriptionNotProvided": "官方未提供（可在设置手动标注）",
  "account.balance": "剩余 Compute Units",
  "account.burnRate": "当前消耗速率",
  "account.remainingTime": "预计剩余时间",
  "account.activeAssignments": "活跃云端实例",
  "account.cycleQuota": "周期发放 / 已用",
  "account.extraQuota": "额外购买 / 到期时间",
  "account.updatedAt": "最后更新：{time}",
  "account.login": "登录 Google",
  "account.reauth": "重新授权",
  "account.switchAccount": "切换账户",
  "account.signOut": "退出登录",
  "account.needAuth": "需要授权",
  "account.officialNotProvided": "官方未提供",
  "account.idleRate": "空闲（0.00 CU/h）",
  "account.lowBalanceAlert": "剩余 Compute Units 低于提醒阈值，请注意及时释放闲置运行时。",
  "account.lowHoursAlert": "按当前速率预计剩余运行时间偏低，建议关注任务进度。",
  "account.estimateDisclaimer": "估算公式：剩余 Compute Units ÷ 每小时消耗速率。实际运行时长受动态费率、会话时限及平台回收影响，非 Google 保证时长。",
  "onboarding.title": "首次使用引导",
  "onboarding.cliMissing": "本机未检测到官方 `google-colab-cli`。可通过终端运行 `uv tool install google-colab-cli` 安装，或直接开启“离线手动估算模式”并通过官方 Colab 网页管理资源。",
  "onboarding.authRequired": "请使用您自己的 Google 账户完成官方 OAuth2 授权。所有凭据仅保留在您的系统钥匙串中，插件不读取浏览器 Cookie 也不保存明文 Token。",
  "onboarding.openOfficialColab": "打开官方 Colab 网页",
  "onboarding.enableManualMode": "前往设置开启手动估算",
  "runtime.sectionTitle": "当前 Runtime 与监控",
  "runtime.noneConnected": "当前客户端未连接 Runtime。可从下方选择 GPU 申请，或连接已有云端会话。",
  "runtime.gpu": "当前 GPU",
  "runtime.vram": "显存使用",
  "runtime.gpuUtil": "GPU 利用率",
  "runtime.tempPower": "温度 / 功耗",
  "runtime.cpuRam": "CPU / 系统内存",
  "runtime.disk": "磁盘 (/content)",
  "runtime.uptime": "Runtime 运行时间",
  "runtime.clientTime": "客户端连接时长",
  "runtime.sessionCu": "本次会话预计消耗",
  "runtime.latency": "网络延迟",
  "runtime.disconnect": "断开连接",
  "runtime.reconnect": "重新连接",
  "runtime.terminate": "终止并释放",
  "runtime.sampleMetrics": "刷新监控",
  "runtime.sampling": "采集中…",
  "runtime.openBrowser": "在浏览器打开",
  "runtime.restartKernel": "重启内核",
  "runtime.metricsHint": "只读采样仅在用户主动触发或安全间隔且内核 IDLE 时执行，绝不用于保活。",
  "gpu.sectionTitle": "GPU 与计算资源列表",
  "gpu.tpuSectionTitle": "TPU 与标准运行时",
  "gpu.empty": "当前账户未返回可用 GPU 列表",
  "gpu.vram": "显存",
  "gpu.rate": "消耗速率",
  "gpu.estTime": "预计可用时间",
  "gpu.highMem": "高内存",
  "gpu.highMemOnly": "固定高内存",
  "gpu.connectExisting": "连接已有",
  "gpu.createNew": "申请并连接",
  "gpu.switchTo": "切换至此 GPU",
  "gpu.working": "处理中…",
  "gpu.probeNow": "检测可用性",
  "gpu.probeStop": "停止检测",
  "gpu.probeSingle": "测库存",
  "gpu.waitlistBtn": "预约候补",
  "gpu.probing": "正在检测 {target} ({done}/{total})…",
  "gpu.probeAutoOn": "定时检测已开启（每 {min} 分钟）",
  "gpu.probeAutoOff": "定时检测未开启（可在设置启用）",
  "gpu.probeLastChecked": "上次检测 {time}",
  "gpu.probeTargetsNext": "检测目标：{targets} · 下次约 {time}",
  "gpu.probeStdPrefix": "标准版：",
  "gpu.probeHmPrefix": "高内存：",
  "gpu.probeStatusAvailable": "有资源",
  "gpu.probeStatusNoCapacity": "暂无资源",
  "gpu.probeStatusError": "异常",
  "gpu.probeNoteAvailable": "{time} 实测有资源，可直接申请",
  "gpu.probeNoteNoCapacity": "{time} 实测无容量{code}，可稍后重试或改选其他卡",
  "gpu.state.ELIGIBLE": "可申请",
  "gpu.state.AVAILABLE": "有资源",
  "gpu.state.CONNECTABLE": "可连接",
  "gpu.state.ALLOCATING": "申请中",
  "gpu.state.INITIALIZING": "初始化中",
  "gpu.state.CONNECTED": "已连接",
  "gpu.state.IN_USE": "使用中",
  "gpu.state.NO_CAPACITY": "暂无资源",
  "gpu.state.NO_PERMISSION": "无权限",
  "gpu.state.INSUFFICIENT_QUOTA": "额度不足",
  "gpu.state.UNAVAILABLE": "当前不可用",
  "gpu.state.UNKNOWN": "状态未知",
  "sessions.sectionTitle": "云端活跃会话",
  "sessions.empty": "当前账户在云端没有活跃的 Colab Runtime。",
  "sessions.originPlugin": "本插件创建",
  "sessions.originExternal": "外部会话",
  "sessions.originOrphan": "外部孤立会话",
  "sessions.modelAdapterTitle": "本地 Colab 模型服务关联（只读可选）",
  "sessions.layersTitle": "8 层连接状态与故障分层诊断",
  "sessions.diagnosticsTitle": "异常记录与诊断详情",
  "sessions.diagnosticsEmpty": "暂无异常记录。",
  "sessions.officialTitle": "Google Colab 官方入口",
  "sessions.openColabHome": "Colab 主页",
  "sessions.openManageSessions": "官方会话管理",
  "sessions.openTos": "Colab 服务条款",
  "sessions.openFaq": "Colab 官方 FAQ",
  "sessions.openPlans": "Google AI 订阅权益",
  "layer.google_auth": "1. Google 身份认证",
  "layer.account_quota": "2. Google 账户额度",
  "layer.runtime_allocation": "3. Runtime 分配层",
  "layer.gpu_runtime": "4. GPU 运行时层",
  "layer.local_client": "5. 本地客户端连接",
  "layer.model_loading": "6. 模型引导加载层",
  "layer.model_inference": "7. 模型推理代理层",
  "layer.dsh_provider_config": "8. DSH Provider 配置",
  "layer.status.ok": "正常",
  "layer.status.warning": "注意",
  "layer.status.error": "异常",
  "layer.status.not_applicable": "未启用",
  "layer.status.unknown": "未知/空闲",
  "diag.causes": "可能原因",
  "diag.suggestions": "推荐处理方式",
  "diag.details": "技术详情（已脱敏）",
  "diag.copyLog": "复制脱敏日志",
  "diag.copied": "已复制",
  "diag.retry": "重试",
  "diag.clearAll": "清空记录",
  "modal.cancel": "取消",
  "modal.create.title": "确认创建新 Colab Runtime",
  "modal.create.warning": "创建新 Runtime 将分配云端算力并可能持续消耗 Compute Units（按 Google Colab 动态费率计费）。",
  "modal.create.sessionNameLabel": "会话名称（可选，留空自动生成）",
  "modal.create.confirm": "确认申请并连接",
  "modal.terminate.title": "危险操作：终止 Runtime 并释放 GPU",
  "modal.terminate.warning": "此操作将立即终止远程 Colab VM 并释放 GPU，云端内存中未保存的数据和临时文件将会丢失。",
  "modal.terminate.externalWarning": "注意：该会话并非由本插件创建（可能正被外部工具或模型服务使用），终止前请务必确认没有正在运行的重要任务！",
  "modal.terminate.busyWarning": "检测到内核处于运行/BUSY 状态，终止将立即中断当前任务！",
  "modal.terminate.confirm": "确认释放资源",
  "modal.switch.title": "确认切换 GPU 资源",
  "modal.switch.warning": "切换 GPU 可能需要重新加载模型，且同时保留多个实例会叠加消耗 Compute Units。",
  "modal.switch.releaseOldLabel": "同时终止并释放当前已连接的旧 Runtime（将丢失旧实例中未保存数据）",
  "modal.switch.confirm": "确认切换 GPU",
  "settings.accountTitle": "Google 账户与认证",
  "settings.authProvider": "认证模式",
  "settings.displayTitle": "界面与状态栏",
  "settings.showStatusBar": "显示底部状态栏摘要胶囊",
  "settings.language": "界面语言",
  "settings.langAuto": "跟随 DSH 系统",
  "settings.refreshInterval": "面板可见时自动刷新间隔",
  "settings.refreshManual": "仅手动刷新（推荐）",
  "settings.alertsTitle": "额度与异常提醒",
  "settings.lowBalanceCu": "低余额提醒阈值 (CU)",
  "settings.lowHours": "低预计时长提醒阈值 (小时)",
  "settings.notifyError": "连接异常提醒",
  "settings.adapterTitle": "本地模型服务适配器（可选只读）",
  "settings.enableAdapter": "自动识别本地 Colab 模型代理并做分层诊断",
  "settings.adapterPath": "自定义配置文件路径（留空自动探测）",
  "settings.manualTitle": "离线 / 手动额度估算（合规降级）",
  "settings.manualEnable": "当官方接口不可用时启用本地手动估算",
  "settings.manualSub": "订阅名称标注（如 Google AI Ultra）",
  "settings.manualBalance": "手动填写余额 (CU)",
  "settings.manualCycleGrant": "本周期发放总额 (CU，可选)",
  "settings.manualCycleUsed": "本周期已使用 (CU，可选)",
  "settings.probeTitle": "GPU 可用性定时检测",
  "settings.probeEnable": "启用后台定时检测 GPU 是否有可用容量",
  "settings.probeInterval": "检测间隔",
  "settings.probeMinutes": "{min} 分钟",
  "settings.probeTargets": "检测目标（依次串行探测，发现有资源后立即自动释放）",
  "settings.probeTargetA100Hm": "A100 高内存 (80GB)",
  "settings.probeTargetA100Std": "A100 标准版 (40GB)",
  "settings.probeNote": "仅在已登录、无活跃云端实例且无并发操作时运行；每次探测申请成功后会立即终止探测实例，不保留计费 VM。",
  "settings.maintenanceTitle": "数据维护与关于",
  "settings.clearCache": "清理本地缓存",
  "settings.clearDiagnostics": "清理诊断日志",
  "settings.resetDefaults": "恢复默认设置",
  "settings.save": "保存设置",
  "settings.saved": "设置已保存",
  "settings.version": "插件版本",
  "settings.license": "开源协议",
  "settings.privacyNote": "本地优先、零遥测、不上传聊天内容与凭据。",
  "waitlist.sectionTitle": "GPU 预约候补",
  "waitlist.description": "按设定间隔依次尝试申请目标 GPU；一旦抢占成功立即保留并弹出右上角倒计时提醒，超时未确认自动归还以保护 Compute Units。",
  "waitlist.targetLabel": "目标 GPU（可多选，按顺序尝试）",
  "waitlist.targetG4": "G4",
  "waitlist.targetA100Hm": "A100 高内存",
  "waitlist.targetA100Std": "A100 标准版",
  "waitlist.targetH100": "H100",
  "waitlist.targetL4": "L4",
  "waitlist.targetT4": "T4",
  "waitlist.intervalLabel": "重试间隔",
  "waitlist.autoReleaseLabel": "未确认自动归还",
  "waitlist.minutes": "{min} 分钟",
  "waitlist.billingNotice": "计费提示：抢占成功后 GPU 会立即开始按动态费率消耗 Compute Units；若未在设定时间内点击「立即使用」，插件将自动终止该 VM 并归还资源。",
  "waitlist.startBtn": "开始预约候补",
  "waitlist.stopBtn": "停止候补",
  "waitlist.status.idle": "未开启",
  "waitlist.status.waiting": "候补等待中",
  "waitlist.status.probing": "正在尝试抢占",
  "waitlist.status.claimed": "已抢占 · 待确认",
  "waitlist.status.acknowledged": "已确认保留",
  "waitlist.status.auto_released": "已自动归还",
  "waitlist.status.error": "候补异常",
  "waitlist.attemptCount": "已尝试 {count} 次",
  "waitlist.currentTarget": "当前尝试：{target}",
  "waitlist.nextCheck": "下次检测：{time}",
  "waitlist.claimedHeadline": "已抢占到 GPU 资源！请尽快使用，否则 {countdown} 后将自动归还",
  "waitlist.claimedMeta": "{gpu} · 会话 {session}",
  "waitlist.useNowBtn": "立即使用（保留资源）",
  "waitlist.releaseNowBtn": "立即归还",
  "waitlist.acknowledgedNote": "已确认保留 {gpu}（{session}），自动归还倒计时已取消。",
  "waitlist.autoReleasedTitle": "候补 GPU 已自动归还",
  "waitlist.dismissBtn": "知道了",
  "waitlist.needTarget": "请至少选择一个目标 GPU",
  "waitlist.notifTitle": "Colab GPU 已抢占成功",
  "waitlist.notifBody": "已成功分配 {gpu}（{session}），请在 {min} 分钟内确认使用，否则将自动归还。",
  "state.loading": "正在获取 Google Colab 实时状态…",
  "state.retry": "重试",
  "state.missingField": "无字段",
  "statusbar.prefix": "Colab"
};
var en = {
  "plugin.name": "Colab Manager",
  "tab.title": "Colab Manager",
  "guide.title": "Colab Manager",
  "guide.description": "Inspect compute quota and manage GPU connections",
  "shortcut.open": "Open Colab Manager",
  "shortcut.noSession": "Open a conversation session first to use the right sidebar",
  "status.unauthenticated": "Not signed in",
  "status.disconnected": "Disconnected",
  "status.connecting": "Connecting",
  "status.connected": "Connected",
  "status.error": "Error",
  "status.mockMode": "Mock Test Mode",
  "toolbar.refresh": "Refresh",
  "toolbar.refreshing": "Refreshing…",
  "toolbar.settings": "Settings",
  "tabs.overview": "Overview & GPUs",
  "tabs.sessions": "Sessions & Diagnostics",
  "tabs.settings": "Settings",
  "provenance.official_live": "Official Live",
  "provenance.runtime_sampled": "Runtime Sampled",
  "provenance.local_estimate": "Local Estimate",
  "provenance.manual_input": "Manual Input",
  "provenance.unavailable": "Unavailable",
  "account.sectionTitle": "Account & Compute Quota",
  "account.googleAccount": "Google Account",
  "account.subscription": "Subscription Tier",
  "account.subscriptionNotProvided": "Not provided by API (optional manual label in Settings)",
  "account.balance": "Remaining Compute Units",
  "account.burnRate": "Current Burn Rate",
  "account.remainingTime": "Estimated Remaining Time",
  "account.activeAssignments": "Active Cloud Runtimes",
  "account.cycleQuota": "Cycle Grant / Used",
  "account.extraQuota": "Extra Purchased / Expiry",
  "account.updatedAt": "Updated: {time}",
  "account.login": "Sign in with Google",
  "account.reauth": "Re-authorize",
  "account.switchAccount": "Switch Account",
  "account.signOut": "Sign Out",
  "account.needAuth": "Auth Required",
  "account.officialNotProvided": "Not provided by official API",
  "account.idleRate": "Idle (0.00 CU/h)",
  "account.lowBalanceAlert": "Remaining Compute Units are below your alert threshold.",
  "account.lowHoursAlert": "Estimated remaining hours at current burn rate are below threshold.",
  "account.estimateDisclaimer": "Formula: Remaining Compute Units / CU per hour. Actual runtime depends on dynamic Google Colab rates, session limits, and platform reclamation.",
  "onboarding.title": "Getting Started",
  "onboarding.cliMissing": "Official `google-colab-cli` was not found locally. Install it with `uv tool install google-colab-cli`, or enable Manual Estimate Mode in Settings and manage runtimes on the official Colab web page.",
  "onboarding.authRequired": "Sign in with your own Google account via official OAuth2. Credentials stay in your OS Keychain; this plugin never reads browser cookies or stores plaintext tokens.",
  "onboarding.openOfficialColab": "Open Official Colab Web",
  "onboarding.enableManualMode": "Open Manual Estimator Settings",
  "runtime.sectionTitle": "Current Runtime & Telemetry",
  "runtime.noneConnected": "No runtime attached to this client. Select a GPU below or attach to an existing cloud runtime.",
  "runtime.gpu": "Active GPU",
  "runtime.vram": "VRAM Usage",
  "runtime.gpuUtil": "GPU Utilization",
  "runtime.tempPower": "Temp / Power",
  "runtime.cpuRam": "CPU / System RAM",
  "runtime.disk": "Disk (/content)",
  "runtime.uptime": "Runtime Uptime",
  "runtime.clientTime": "Client Connected",
  "runtime.sessionCu": "Est. Session CU",
  "runtime.latency": "Latency",
  "runtime.disconnect": "Disconnect",
  "runtime.reconnect": "Reconnect",
  "runtime.terminate": "Terminate & Release",
  "runtime.sampleMetrics": "Sample Metrics",
  "runtime.sampling": "Sampling…",
  "runtime.openBrowser": "Open in Browser",
  "runtime.restartKernel": "Restart Kernel",
  "runtime.metricsHint": "Read-only telemetry runs only on demand or safe visible intervals when kernel is IDLE; never used for keep-alive.",
  "gpu.sectionTitle": "Eligible GPU Resources",
  "gpu.tpuSectionTitle": "TPUs & Standard Runtime",
  "gpu.empty": "No eligible GPUs returned for this account",
  "gpu.vram": "VRAM",
  "gpu.rate": "Burn Rate",
  "gpu.estTime": "Est. Available Time",
  "gpu.highMem": "High-RAM",
  "gpu.highMemOnly": "Fixed High-RAM",
  "gpu.connectExisting": "Connect Existing",
  "gpu.createNew": "Allocate & Connect",
  "gpu.switchTo": "Switch to GPU",
  "gpu.working": "Working…",
  "gpu.probeNow": "Check Availability",
  "gpu.probeStop": "Stop Check",
  "gpu.probeSingle": "Probe",
  "gpu.waitlistBtn": "Waitlist",
  "gpu.probing": "Checking {target} ({done}/{total})…",
  "gpu.probeAutoOn": "Auto-check ON (every {min}m)",
  "gpu.probeAutoOff": "Auto-check OFF (enable in Settings)",
  "gpu.probeLastChecked": "Last checked {time}",
  "gpu.probeTargetsNext": "Targets: {targets} · Next ~{time}",
  "gpu.probeStdPrefix": "Standard: ",
  "gpu.probeHmPrefix": "High-RAM: ",
  "gpu.probeStatusAvailable": "Available",
  "gpu.probeStatusNoCapacity": "No Capacity",
  "gpu.probeStatusError": "Error",
  "gpu.probeNoteAvailable": "Verified available at {time}, ready to allocate",
  "gpu.probeNoteNoCapacity": "No capacity at {time}{code}; retry later or pick another GPU",
  "gpu.state.ELIGIBLE": "Eligible",
  "gpu.state.AVAILABLE": "Available",
  "gpu.state.CONNECTABLE": "Connectable",
  "gpu.state.ALLOCATING": "Allocating",
  "gpu.state.INITIALIZING": "Initializing",
  "gpu.state.CONNECTED": "Connected",
  "gpu.state.IN_USE": "In Use",
  "gpu.state.NO_CAPACITY": "No Capacity",
  "gpu.state.NO_PERMISSION": "No Permission",
  "gpu.state.INSUFFICIENT_QUOTA": "Low Quota",
  "gpu.state.UNAVAILABLE": "Unavailable",
  "gpu.state.UNKNOWN": "Unknown",
  "sessions.sectionTitle": "Active Cloud Sessions",
  "sessions.empty": "No active Colab runtimes on server.",
  "sessions.originPlugin": "Plugin Managed",
  "sessions.originExternal": "External Session",
  "sessions.originOrphan": "External Orphan",
  "sessions.modelAdapterTitle": "Local Colab Model Proxy Adapter (Optional Read-Only)",
  "sessions.layersTitle": "8-Layer Connection & Fault Diagnostics",
  "sessions.diagnosticsTitle": "Error Log & Diagnostics",
  "sessions.diagnosticsEmpty": "No error records.",
  "sessions.officialTitle": "Official Google Colab Links",
  "sessions.openColabHome": "Colab Home",
  "sessions.openManageSessions": "Manage Sessions",
  "sessions.openTos": "Colab ToS",
  "sessions.openFaq": "Colab Official FAQ",
  "sessions.openPlans": "Google AI Plans",
  "layer.google_auth": "1. Google Auth",
  "layer.account_quota": "2. Compute Quota",
  "layer.runtime_allocation": "3. Runtime Allocation",
  "layer.gpu_runtime": "4. GPU Runtime",
  "layer.local_client": "5. Local Client Link",
  "layer.model_loading": "6. Model Loading",
  "layer.model_inference": "7. Inference Proxy",
  "layer.dsh_provider_config": "8. DSH Provider Config",
  "layer.status.ok": "OK",
  "layer.status.warning": "Warn",
  "layer.status.error": "Error",
  "layer.status.not_applicable": "Off",
  "layer.status.unknown": "Idle",
  "diag.causes": "Possible Causes",
  "diag.suggestions": "Recommended Actions",
  "diag.details": "Technical Details (Redacted)",
  "diag.copyLog": "Copy Redacted Log",
  "diag.copied": "Copied",
  "diag.retry": "Retry",
  "diag.clearAll": "Clear Log",
  "modal.cancel": "Cancel",
  "modal.create.title": "Confirm New Colab Runtime",
  "modal.create.warning": "Creating a new Runtime allocates cloud hardware and consumes Compute Units at dynamic Google Colab rates.",
  "modal.create.sessionNameLabel": "Session name (optional, auto-generated if blank)",
  "modal.create.confirm": "Confirm & Allocate",
  "modal.terminate.title": "Danger: Terminate Runtime & Release GPU",
  "modal.terminate.warning": "This immediately terminates the remote Colab VM and releases GPU resources. Unsaved memory and temporary files will be lost.",
  "modal.terminate.externalWarning": "Warning: This runtime was NOT created by Colab Manager (it may belong to an external tool or model service). Verify no critical workload is running before terminating!",
  "modal.terminate.busyWarning": "Kernel is currently BUSY; terminating will abort the running job immediately!",
  "modal.terminate.confirm": "Confirm Release",
  "modal.switch.title": "Confirm GPU Switch",
  "modal.switch.warning": "Switching GPUs may require reloading models, and keeping multiple runtimes active multiplies Compute Unit burn.",
  "modal.switch.releaseOldLabel": "Also terminate and release the currently attached runtime (unsaved state will be lost)",
  "modal.switch.confirm": "Confirm Switch",
  "settings.accountTitle": "Google Account & Authentication",
  "settings.authProvider": "Auth Strategy",
  "settings.displayTitle": "Display & Status Bar",
  "settings.showStatusBar": "Show compact status bar pill in composer dock",
  "settings.language": "Language",
  "settings.langAuto": "Follow DSH System",
  "settings.refreshInterval": "Visible-panel auto-refresh interval",
  "settings.refreshManual": "Manual refresh only (recommended)",
  "settings.alertsTitle": "Quota & Error Alerts",
  "settings.lowBalanceCu": "Low balance alert threshold (CU)",
  "settings.lowHours": "Low remaining hours alert threshold (h)",
  "settings.notifyError": "Show connection error alerts",
  "settings.adapterTitle": "Local Model Proxy Adapter (Optional Read-Only)",
  "settings.enableAdapter": "Correlate local Colab model proxy logs for layered diagnostics",
  "settings.adapterPath": "Custom settings.json path (blank for auto-detect)",
  "settings.manualTitle": "Offline / Manual Estimator (Compliant Fallback)",
  "settings.manualEnable": "Enable local manual estimation when official API is unavailable",
  "settings.manualSub": "Subscription label (e.g. Google AI Ultra)",
  "settings.manualBalance": "Manual balance (CU)",
  "settings.manualCycleGrant": "Cycle grant total (CU, optional)",
  "settings.manualCycleUsed": "Cycle used (CU, optional)",
  "settings.probeTitle": "Scheduled GPU Availability Probe",
  "settings.probeEnable": "Enable periodic background GPU capacity check",
  "settings.probeInterval": "Check interval",
  "settings.probeMinutes": "{min} min",
  "settings.probeTargets": "Probe targets (sequential; auto-releases immediately if allocated)",
  "settings.probeTargetA100Hm": "A100 High-RAM (80GB)",
  "settings.probeTargetA100Std": "A100 Standard (40GB)",
  "settings.probeNote": "Runs only when authenticated with zero active cloud runtimes and no busy operations. Any allocated probe VM is immediately terminated.",
  "settings.maintenanceTitle": "Data Maintenance & About",
  "settings.clearCache": "Clear Local Cache",
  "settings.clearDiagnostics": "Clear Diagnostic Log",
  "settings.resetDefaults": "Reset Defaults",
  "settings.save": "Save Settings",
  "settings.saved": "Settings saved",
  "settings.version": "Plugin Version",
  "settings.license": "License",
  "settings.privacyNote": "Local-first, zero telemetry, never uploads chat content or credentials.",
  "waitlist.sectionTitle": "GPU Waitlist (Auto-Claim)",
  "waitlist.description": "Retries selected GPUs sequentially on your interval. On the first match, keeps the VM attached and shows a top-right countdown popup; auto-releases if unacknowledged to protect Compute Units.",
  "waitlist.targetLabel": "Target GPUs (multi-select, tried in order)",
  "waitlist.targetG4": "G4",
  "waitlist.targetA100Hm": "A100 High-RAM",
  "waitlist.targetA100Std": "A100 Standard",
  "waitlist.targetH100": "H100",
  "waitlist.targetL4": "L4",
  "waitlist.targetT4": "T4",
  "waitlist.intervalLabel": "Retry interval",
  "waitlist.autoReleaseLabel": "Auto-release after",
  "waitlist.minutes": "{min} min",
  "waitlist.billingNotice": 'Billing notice: A claimed GPU starts consuming Compute Units immediately at dynamic rates. If you do not click "Use Now" before the timeout expires, the VM is terminated automatically.',
  "waitlist.startBtn": "Start Waitlist",
  "waitlist.stopBtn": "Stop Waitlist",
  "waitlist.status.idle": "Idle",
  "waitlist.status.waiting": "Waiting",
  "waitlist.status.probing": "Probing",
  "waitlist.status.claimed": "Claimed · Confirm",
  "waitlist.status.acknowledged": "Kept & Active",
  "waitlist.status.auto_released": "Auto-Released",
  "waitlist.status.error": "Error",
  "waitlist.attemptCount": "{count} attempts",
  "waitlist.currentTarget": "Trying: {target}",
  "waitlist.nextCheck": "Next check: {time}",
  "waitlist.claimedHeadline": "GPU Resource Claimed! Use now or auto-releases in {countdown}",
  "waitlist.claimedMeta": "{gpu} · Session {session}",
  "waitlist.useNowBtn": "Use Now (Keep GPU)",
  "waitlist.releaseNowBtn": "Release Now",
  "waitlist.acknowledgedNote": "Keeping {gpu} ({session}). Auto-release countdown cancelled.",
  "waitlist.autoReleasedTitle": "Waitlist GPU Auto-Released",
  "waitlist.dismissBtn": "Dismiss",
  "waitlist.needTarget": "Select at least one target GPU",
  "waitlist.notifTitle": "Colab GPU Claimed",
  "waitlist.notifBody": "Claimed {gpu} ({session}). Confirm within {min} min or it will auto-release.",
  "state.loading": "Fetching live status from Google Colab…",
  "state.retry": "Retry",
  "state.missingField": "无字段",
  "statusbar.prefix": "Colab"
};
function interpolateLocale(template, params) {
  if (!params)
    return template;
  return template.replace(/\{(\w+)\}/g, (_, k) => Object.prototype.hasOwnProperty.call(params, k) ? String(params[k]) : `{${k}}`);
}

// src/client/ColabManagerPanel.tsx
var jsx_runtime7 = require("react/jsx-runtime");
function ColabManagerPanel(props) {
  const tabInfo = props.useTabInfo ? props.useTabInfo() : undefined;
  const isTabVisible = tabInfo?.tab?.visible ?? true;
  const [activeTab, setActiveTab] = import_react5.useState("overview");
  const [langOverride, setLangOverride] = import_react5.useState(() => props.summaryStore.getSnapshot().languageOverride);
  const t = import_react5.useCallback((key, params) => {
    if (langOverride === "zh-CN")
      return interpolateLocale(zh[key], params);
    if (langOverride === "en-US")
      return interpolateLocale(en[key], params);
    return interpolateLocale(props.hostT(key, params), params);
  }, [langOverride, props.hostT]);
  const localeCode = langOverride === "en-US" ? "en-US" : "zh-CN";
  const [overviewState, setOverviewState] = import_react5.useState({
    loading: true,
    error: null,
    errorMessage: null,
    data: null
  });
  const [sessionsState, setSessionsState] = import_react5.useState({
    loading: false,
    error: null,
    errorMessage: null,
    data: null
  });
  const [settingsState, setSettingsState] = import_react5.useState({
    loading: false,
    error: null,
    errorMessage: null,
    data: null
  });
  const [metrics, setMetrics] = import_react5.useState(null);
  const [metricsLoading, setMetricsLoading] = import_react5.useState(false);
  const [mutationBusy, setMutationBusy] = import_react5.useState(false);
  const [modal, setModal] = import_react5.useState(null);
  const [banner, setBanner] = import_react5.useState(null);
  const [actionDiagnostic, setActionDiagnostic] = import_react5.useState(null);
  const abortRef = import_react5.useRef(null);
  const mutationAbortRef = import_react5.useRef(null);
  const bodyRef = import_react5.useRef(null);
  const wasProbingRef = import_react5.useRef(false);
  const seqRef = import_react5.useRef({ overview: 0, sessions: 0, settings: 0 });
  const openUrl = import_react5.useCallback((url) => {
    if (tabInfo?.tab?.actions?.openTab) {
      tabInfo.tab.actions.openTab("browser", { params: { url } });
      return;
    }
    props.openBrowserUrl(url);
  }, [tabInfo, props.openBrowserUrl]);
  const loadTab = import_react5.useCallback(async (tab, forceRefresh = false) => {
    abortRef.current?.abort();
    const controller = new AbortController;
    abortRef.current = controller;
    const seq = ++seqRef.current[tab];
    const extractError = (err) => {
      if (err instanceof ColabClientError) {
        return { diag: err.diagnostic, msg: err.message };
      }
      return { diag: null, msg: err instanceof Error ? err.message : String(err) };
    };
    if (tab === "overview") {
      setOverviewState((prev) => ({ ...prev, loading: true, error: null, errorMessage: null }));
      try {
        const data = await apiGetOverview(forceRefresh, controller.signal);
        if (controller.signal.aborted || seqRef.current.overview !== seq)
          return;
        setOverviewState({ loading: false, error: null, errorMessage: null, data });
        setLangOverride(data.settings.language);
        props.summaryStore.updateFromOverview(data);
      } catch (err) {
        if (controller.signal.aborted || seqRef.current.overview !== seq)
          return;
        const { diag, msg } = extractError(err);
        setOverviewState((prev) => ({ ...prev, loading: false, error: diag, errorMessage: msg }));
        props.summaryStore.markError(diag?.title ?? msg);
      }
      return;
    }
    if (tab === "sessions") {
      setSessionsState((prev) => ({ ...prev, loading: true, error: null, errorMessage: null }));
      try {
        const data = await apiGetSessions(controller.signal);
        if (controller.signal.aborted || seqRef.current.sessions !== seq)
          return;
        setSessionsState({ loading: false, error: null, errorMessage: null, data });
      } catch (err) {
        if (controller.signal.aborted || seqRef.current.sessions !== seq)
          return;
        const { diag, msg } = extractError(err);
        setSessionsState((prev) => ({ ...prev, loading: false, error: diag, errorMessage: msg }));
      }
      return;
    }
    setSettingsState((prev) => ({ ...prev, loading: true, error: null, errorMessage: null }));
    try {
      const data = await apiGetSettings(controller.signal);
      if (controller.signal.aborted || seqRef.current.settings !== seq)
        return;
      setSettingsState({ loading: false, error: null, errorMessage: null, data });
      setLangOverride(data.language);
    } catch (err) {
      if (controller.signal.aborted || seqRef.current.settings !== seq)
        return;
      const { diag, msg } = extractError(err);
      setSettingsState((prev) => ({ ...prev, loading: false, error: diag, errorMessage: msg }));
    }
  }, [props.summaryStore]);
  import_react5.useEffect(() => {
    loadTab(activeTab, false);
    return () => {
      abortRef.current?.abort();
    };
  }, [activeTab, loadTab]);
  import_react5.useEffect(() => {
    const bind = tabInfo?.tab?.actions?.bindCommands;
    if (typeof bind !== "function")
      return;
    return bind({
      refresh: () => {
        loadTab(activeTab, true);
      }
    });
  }, [tabInfo, activeTab, loadTab]);
  const refreshIntervalSec = overviewState.data?.settings.refreshIntervalSeconds ?? 0;
  import_react5.useEffect(() => {
    if (!isTabVisible || refreshIntervalSec <= 0 || activeTab === "settings")
      return;
    const ms = Math.max(30, refreshIntervalSec) * 1000;
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden")
        return;
      loadTab(activeTab, true);
    }, ms);
    return () => clearInterval(timer);
  }, [isTabVisible, refreshIntervalSec, activeTab, loadTab]);
  const isProbing = Boolean(overviewState.data?.availabilityProbe?.running);
  import_react5.useEffect(() => {
    if (!isProbing || !isTabVisible) {
      if (wasProbingRef.current && !isProbing) {
        wasProbingRef.current = false;
        loadTab("overview", true);
      }
      return;
    }
    wasProbingRef.current = true;
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden")
        return;
      apiGetAvailabilityStatus().then((res) => {
        setOverviewState((prev) => {
          if (!prev.data)
            return prev;
          return {
            ...prev,
            data: {
              ...prev.data,
              availabilityProbe: res.state,
              accelerators: res.accelerators.length > 0 ? res.accelerators : prev.data.accelerators
            }
          };
        });
      }).catch(() => {});
    }, 3000);
    return () => clearInterval(timer);
  }, [isProbing, isTabVisible, loadTab]);
  const prevSyncedWaitlistStatusRef = import_react5.useRef(props.summaryStore.getSnapshot().waitlist.status);
  import_react5.useEffect(() => {
    return props.summaryStore.subscribe(() => {
      const snap = props.summaryStore.getSnapshot();
      const prevStatus = prevSyncedWaitlistStatusRef.current;
      prevSyncedWaitlistStatusRef.current = snap.waitlist.status;
      setOverviewState((prev) => {
        if (!prev.data)
          return prev;
        return {
          ...prev,
          data: {
            ...prev.data,
            waitlist: snap.waitlist
          }
        };
      });
      if (prevStatus !== snap.waitlist.status && (snap.waitlist.status === "claimed" || snap.waitlist.status === "auto_released")) {
        loadTab("overview", true);
      }
    });
  }, [props.summaryStore, loadTab]);
  const applyActionOverview = import_react5.useCallback((overview, message, warning) => {
    setOverviewState({ loading: false, error: null, errorMessage: null, data: overview });
    props.summaryStore.updateFromOverview(overview);
    if (!overview.activeRuntime)
      setMetrics(null);
    setBanner({ kind: warning ? "warn" : "success", text: warning ? `${message} — ${warning}` : message });
    if (activeTab === "sessions") {
      loadTab("sessions", true);
    }
  }, [activeTab, loadTab, props.summaryStore]);
  const runMutation = async (fn) => {
    if (mutationBusy)
      return;
    const controller = new AbortController;
    mutationAbortRef.current = controller;
    setMutationBusy(true);
    setBanner(null);
    setActionDiagnostic(null);
    try {
      await fn(controller.signal);
    } catch (err) {
      if (controller.signal.aborted) {
        setBanner({ kind: "info", text: "已取消本次操作，正在同步云端最新会话状态…" });
        loadTab(activeTab, true);
      } else if (err instanceof ColabClientError && err.diagnostic) {
        setActionDiagnostic(err.diagnostic);
        const isNoCapacity = err.diagnostic.code === "GPU_ALLOCATION_SERVICE_UNAVAILABLE" || err.diagnostic.code === "GPU_ALLOCATION_REFUSED";
        setBanner({
          kind: isNoCapacity ? "warn" : "error",
          text: err.diagnostic.title
        });
        bodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
        if (err.diagnostic.layer === "runtime_allocation") {
          loadTab("overview", true);
        }
      } else {
        const msg = err instanceof Error ? err.message : String(err);
        setBanner({ kind: "error", text: msg });
        bodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      }
      setModal(null);
    } finally {
      if (mutationAbortRef.current === controller)
        mutationAbortRef.current = null;
      setMutationBusy(false);
    }
  };
  const cancelModal = () => {
    if (mutationBusy && mutationAbortRef.current) {
      mutationAbortRef.current.abort();
    }
    setModal(null);
  };
  const handleSampleMetrics = async (sessionName) => {
    if (metricsLoading)
      return;
    setMetricsLoading(true);
    try {
      const snap = await apiGetMetrics(sessionName);
      setMetrics(snap);
    } catch (err) {
      setBanner({ kind: "error", text: err instanceof Error ? err.message : String(err) });
    } finally {
      setMetricsLoading(false);
    }
  };
  const handleLogin = () => runMutation(async () => {
    const res = await apiStartLogin();
    setBanner({ kind: "info", text: res.message });
  });
  const handleSignOut = () => runMutation(async (signal) => {
    const res = await apiSignOut(signal);
    applyActionOverview(res.overview, res.message);
  });
  const badgeKind = overviewState.data ? deriveConnectionBadge({
    authState: overviewState.data.account.authState,
    runtimeState: overviewState.data.runtimeState,
    hasAttachedRuntime: overviewState.data.activeRuntime !== null,
    hasError: overviewState.data.lastError !== null
  }) : props.summaryStore.getSnapshot().badge;
  const isLoading = activeTab === "overview" ? overviewState.loading : activeTab === "sessions" ? sessionsState.loading : settingsState.loading;
  const activeCount = overviewState.data?.runtimes.length ?? sessionsState.data?.runtimes.length ?? 0;
  return /* @__PURE__ */ jsx_runtime7.jsxs("div", {
    className: "dcm-root",
    "data-testid": "colab-manager-panel",
    "data-plugin-id": "dsh-colab-manager",
    children: [
      /* @__PURE__ */ jsx_runtime7.jsxs("div", {
        className: "dcm-toolbar",
        children: [
          /* @__PURE__ */ jsx_runtime7.jsxs("div", {
            className: "dcm-toolbar-left",
            children: [
              /* @__PURE__ */ jsx_runtime7.jsx(GpuChipIcon, {
                size: 18
              }),
              /* @__PURE__ */ jsx_runtime7.jsx("span", {
                className: "dcm-toolbar-title",
                children: t("plugin.name")
              }),
              /* @__PURE__ */ jsx_runtime7.jsxs("span", {
                className: "dcm-tag",
                "data-testid": "toolbar-connection-status",
                children: [
                  /* @__PURE__ */ jsx_runtime7.jsx("span", {
                    className: `dcm-dot dcm-dot-${badgeKind}`
                  }),
                  t(`status.${badgeKind}`)
                ]
              })
            ]
          }),
          /* @__PURE__ */ jsx_runtime7.jsxs("div", {
            className: "dcm-toolbar-actions",
            children: [
              /* @__PURE__ */ jsx_runtime7.jsxs("button", {
                type: "button",
                className: "dcm-btn",
                disabled: isLoading,
                "data-testid": "toolbar-refresh-btn",
                onClick: () => void loadTab(activeTab, true),
                children: [
                  /* @__PURE__ */ jsx_runtime7.jsx(RefreshIcon, {}),
                  isLoading ? t("toolbar.refreshing") : t("toolbar.refresh")
                ]
              }),
              /* @__PURE__ */ jsx_runtime7.jsx("button", {
                type: "button",
                className: "dcm-btn dcm-btn-ghost",
                "aria-label": t("toolbar.settings"),
                "data-testid": "toolbar-settings-btn",
                onClick: () => setActiveTab((prev) => prev === "settings" ? "overview" : "settings"),
                children: /* @__PURE__ */ jsx_runtime7.jsx(SettingsIcon, {})
              })
            ]
          })
        ]
      }),
      /* @__PURE__ */ jsx_runtime7.jsxs("div", {
        className: "dcm-tabs",
        role: "tablist",
        "aria-label": t("plugin.name"),
        children: [
          /* @__PURE__ */ jsx_runtime7.jsx("button", {
            type: "button",
            role: "tab",
            "aria-selected": activeTab === "overview",
            className: "dcm-tab",
            "data-testid": "tab-overview",
            onClick: () => setActiveTab("overview"),
            children: t("tabs.overview")
          }),
          /* @__PURE__ */ jsx_runtime7.jsxs("button", {
            type: "button",
            role: "tab",
            "aria-selected": activeTab === "sessions",
            className: "dcm-tab",
            "data-testid": "tab-sessions",
            onClick: () => setActiveTab("sessions"),
            children: [
              t("tabs.sessions"),
              activeCount > 0 && /* @__PURE__ */ jsx_runtime7.jsx("span", {
                className: "dcm-tab-pill",
                children: activeCount
              })
            ]
          }),
          /* @__PURE__ */ jsx_runtime7.jsx("button", {
            type: "button",
            role: "tab",
            "aria-selected": activeTab === "settings",
            className: "dcm-tab",
            "data-testid": "tab-settings",
            onClick: () => setActiveTab("settings"),
            children: t("tabs.settings")
          })
        ]
      }),
      /* @__PURE__ */ jsx_runtime7.jsxs("div", {
        className: "dcm-body",
        ref: bodyRef,
        children: [
          banner && /* @__PURE__ */ jsx_runtime7.jsxs("div", {
            className: `dcm-banner dcm-banner-${banner.kind}`,
            "data-testid": "action-banner",
            children: [
              /* @__PURE__ */ jsx_runtime7.jsx("span", {
                children: banner.text
              }),
              /* @__PURE__ */ jsx_runtime7.jsx("button", {
                type: "button",
                className: "dcm-btn dcm-btn-ghost",
                style: { height: 20, padding: "0 4px" },
                "aria-label": "close",
                onClick: () => setBanner(null),
                children: "×"
              })
            ]
          }),
          actionDiagnostic && /* @__PURE__ */ jsx_runtime7.jsx(DiagnosticCard, {
            error: actionDiagnostic,
            t,
            onRetry: () => {
              setActionDiagnostic(null);
              loadTab(activeTab, true);
            }
          }),
          activeTab === "overview" && (overviewState.loading && !overviewState.data ? /* @__PURE__ */ jsx_runtime7.jsx("div", {
            className: "dcm-empty",
            "data-testid": "overview-loading",
            children: t("state.loading")
          }) : overviewState.error && !overviewState.data ? /* @__PURE__ */ jsx_runtime7.jsx(DiagnosticCard, {
            error: overviewState.error,
            t,
            onRetry: () => void loadTab("overview", true)
          }) : overviewState.errorMessage && !overviewState.data ? /* @__PURE__ */ jsx_runtime7.jsxs("div", {
            className: "dcm-empty",
            children: [
              /* @__PURE__ */ jsx_runtime7.jsx("div", {
                children: overviewState.errorMessage
              }),
              /* @__PURE__ */ jsx_runtime7.jsx("button", {
                type: "button",
                className: "dcm-btn dcm-btn-primary",
                onClick: () => void loadTab("overview", true),
                children: t("state.retry")
              })
            ]
          }) : overviewState.data ? /* @__PURE__ */ jsx_runtime7.jsx(OverviewView, {
            data: overviewState.data,
            localeCode,
            metrics,
            metricsLoading,
            busy: mutationBusy,
            t,
            onRefresh: () => void loadTab("overview", true),
            onLogin: () => void handleLogin(),
            onSignOut: () => void handleSignOut(),
            onOpenSettings: () => setActiveTab("settings"),
            onOpenUrl: openUrl,
            onRequestCreate: (accelerator, highMem) => setModal({ kind: "create", accelerator, highMem }),
            onRequestSwitch: (accelerator, highMem) => {
              if (overviewState.data?.activeRuntime) {
                setModal({ kind: "switch", current: overviewState.data.activeRuntime, accelerator, highMem });
              } else {
                setModal({ kind: "create", accelerator, highMem });
              }
            },
            onConnectExisting: (target) => void runMutation(async (signal) => {
              const res = await apiConnectRuntime(target, signal);
              applyActionOverview(res.overview, res.message, res.warning);
            }),
            onDisconnect: () => void runMutation(async (signal) => {
              const res = await apiDisconnectRuntime(signal);
              applyActionOverview(res.overview, res.message, res.warning);
            }),
            onReconnect: (target) => void runMutation(async (signal) => {
              const res = await apiReconnectRuntime(target, signal);
              applyActionOverview(res.overview, res.message, res.warning);
            }),
            onRequestTerminate: (runtime) => setModal({ kind: "terminate", runtime }),
            onSampleMetrics: (sessionName) => void handleSampleMetrics(sessionName),
            onRestartKernel: (sessionName) => void runMutation(async (signal) => {
              const res = await apiRestartKernel(sessionName, signal);
              applyActionOverview(res.overview, res.message);
            }),
            onProbeAvailability: (targets) => void apiProbeAvailability(targets).then((res) => {
              setOverviewState((prev) => prev.data ? { ...prev, data: { ...prev.data, availabilityProbe: res.state } } : prev);
              setBanner({
                kind: res.started ? "info" : "warn",
                text: res.started ? `已开始检测 GPU 可用性（目标：${(targets && targets.length > 0 ? targets : overviewState.data?.settings.availabilityProbe.targets ?? []).join(" / ")}），请稍候…` : "已有可用性检测任务正在运行中"
              });
            }).catch((err) => {
              setBanner({ kind: "error", text: err instanceof Error ? err.message : String(err) });
            }),
            onStopProbe: () => void apiStopAvailabilityProbe().then((res) => {
              setOverviewState((prev) => prev.data ? { ...prev, data: { ...prev.data, availabilityProbe: res.state } } : prev);
              setBanner({ kind: "info", text: "已停止可用性检测" });
            }).catch(() => {}),
            onStartWaitlist: (input) => void runMutation(async (signal) => {
              const res = await apiStartWaitlist(input, signal);
              applyActionOverview(res.overview, res.message, res.warning);
            }),
            onStopWaitlist: () => void runMutation(async (signal) => {
              const res = await apiStopWaitlist(signal);
              applyActionOverview(res.overview, res.message, res.warning);
            }),
            onAcknowledgeWaitlist: () => void runMutation(async (signal) => {
              const res = await apiAcknowledgeWaitlist(signal);
              applyActionOverview(res.overview, res.message, res.warning);
            }),
            onReleaseWaitlist: () => void runMutation(async (signal) => {
              const res = await apiReleaseWaitlist(signal);
              applyActionOverview(res.overview, res.message, res.warning);
            })
          }) : null),
          activeTab === "sessions" && (sessionsState.loading && !sessionsState.data ? /* @__PURE__ */ jsx_runtime7.jsx("div", {
            className: "dcm-empty",
            children: t("state.loading")
          }) : sessionsState.error && !sessionsState.data ? /* @__PURE__ */ jsx_runtime7.jsx(DiagnosticCard, {
            error: sessionsState.error,
            t,
            onRetry: () => void loadTab("sessions", true)
          }) : sessionsState.data ? /* @__PURE__ */ jsx_runtime7.jsx(SessionsDiagnosticsView, {
            data: sessionsState.data,
            busy: mutationBusy,
            t,
            onConnect: (target) => void runMutation(async () => {
              const res = await apiConnectRuntime(target);
              applyActionOverview(res.overview, res.message, res.warning);
            }),
            onDisconnect: () => void runMutation(async () => {
              const res = await apiDisconnectRuntime();
              applyActionOverview(res.overview, res.message, res.warning);
            }),
            onRequestTerminate: (runtime) => setModal({ kind: "terminate", runtime }),
            onRestartKernel: (sessionName) => void runMutation(async () => {
              const res = await apiRestartKernel(sessionName);
              applyActionOverview(res.overview, res.message);
            }),
            onOpenUrl: openUrl,
            onClearDiagnostics: () => void runMutation(async () => {
              await apiClearDiagnostics();
              await loadTab("sessions", true);
            }),
            onRefresh: () => void loadTab("sessions", true)
          }) : null),
          activeTab === "settings" && (settingsState.loading && !settingsState.data ? /* @__PURE__ */ jsx_runtime7.jsx("div", {
            className: "dcm-empty",
            children: t("state.loading")
          }) : settingsState.data ? /* @__PURE__ */ jsx_runtime7.jsx(SettingsView, {
            settings: settingsState.data,
            pluginVersion: overviewState.data?.pluginVersion ?? "0.2.0",
            busy: mutationBusy,
            t,
            onSave: async (patch) => {
              await runMutation(async () => {
                const updated = await apiUpdateSettings(patch);
                setSettingsState({ loading: false, error: null, errorMessage: null, data: updated });
                setLangOverride(updated.language);
                props.summaryStore.updateSettingsVisibility(updated.showStatusBar, updated.language);
                setBanner({ kind: "success", text: t("settings.saved") });
              });
            },
            onReset: async () => {
              await runMutation(async () => {
                const reset = await apiResetSettings();
                setSettingsState({ loading: false, error: null, errorMessage: null, data: reset });
                setLangOverride(reset.language);
                props.summaryStore.updateSettingsVisibility(reset.showStatusBar, reset.language);
                setBanner({ kind: "info", text: t("settings.resetDefaults") });
              });
            },
            onClearCache: async () => {
              await runMutation(async () => {
                await apiClearCache();
                setBanner({ kind: "info", text: t("settings.clearCache") });
              });
            },
            onClearDiagnostics: async () => {
              await runMutation(async () => {
                await apiClearDiagnostics();
                setBanner({ kind: "info", text: t("settings.clearDiagnostics") });
              });
            },
            onLogin: handleLogin,
            onSignOut: handleSignOut
          }) : null)
        ]
      }),
      modal?.kind === "create" && /* @__PURE__ */ jsx_runtime7.jsx(CreateRuntimeModal, {
        accelerator: modal.accelerator,
        highMem: modal.highMem,
        busy: mutationBusy,
        t,
        onCancel: cancelModal,
        onConfirm: () => {
          const { accelerator, highMem } = modal;
          runMutation(async (signal) => {
            const res = await apiCreateRuntime({
              accelerator: accelerator.code,
              variant: accelerator.variant,
              highMem,
              confirmedCost: true
            }, signal);
            setModal(null);
            applyActionOverview(res.overview, res.message, res.warning);
          });
        }
      }),
      modal?.kind === "terminate" && /* @__PURE__ */ jsx_runtime7.jsx(TerminateRuntimeModal, {
        runtime: modal.runtime,
        busy: mutationBusy,
        t,
        onCancel: cancelModal,
        onConfirm: () => {
          const target = modal.runtime.name ?? modal.runtime.endpoint;
          runMutation(async (signal) => {
            const res = await apiTerminateRuntime(target, true, signal);
            setModal(null);
            applyActionOverview(res.overview, res.message, res.warning);
          });
        }
      }),
      modal?.kind === "switch" && /* @__PURE__ */ jsx_runtime7.jsx(SwitchGpuModal, {
        currentRuntime: modal.current,
        targetAccelerator: modal.accelerator,
        highMem: modal.highMem,
        busy: mutationBusy,
        t,
        onCancel: cancelModal,
        onConfirm: (releasePrevious) => {
          const { current, accelerator, highMem } = modal;
          runMutation(async (signal) => {
            const res = await apiSwitchGpu({
              targetAccelerator: accelerator.code,
              variant: accelerator.variant,
              highMem,
              releasePreviousTarget: releasePrevious ? current.name ?? current.endpoint : null,
              confirmedRisk: true
            }, signal);
            setModal(null);
            applyActionOverview(res.overview, res.message, res.warning);
          });
        }
      })
    ]
  });
}

// src/client/store.ts
var import_react6 = require("react");
var INITIAL_WAITLIST = {
  status: "idle",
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
  lastError: null
};
var INITIAL_SUMMARY = {
  initialized: false,
  badge: "disconnected",
  activeGpu: null,
  activeSessionName: null,
  activeCount: 0,
  balanceCu: null,
  burnRateHourly: null,
  connectedAtIso: null,
  fetchedAtIso: null,
  showStatusBar: true,
  languageOverride: "auto",
  isMock: false,
  lastErrorTitle: null,
  waitlist: INITIAL_WAITLIST
};
function createSummaryStore() {
  let state = INITIAL_SUMMARY;
  const listeners = new Set;
  const notify = () => {
    for (const fn of listeners) {
      try {
        fn();
      } catch {}
    }
  };
  return {
    getSnapshot() {
      return state;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    updateFromOverview(overview) {
      const badge = deriveConnectionBadge({
        authState: overview.account.authState,
        runtimeState: overview.runtimeState,
        hasAttachedRuntime: overview.activeRuntime !== null,
        hasError: overview.lastError !== null
      });
      state = {
        initialized: true,
        badge,
        activeGpu: overview.activeRuntime?.hardwareLabel ?? null,
        activeSessionName: overview.activeRuntime?.name ?? overview.activeRuntime?.endpoint ?? null,
        activeCount: overview.runtimes.length,
        balanceCu: typeof overview.quota.currentBalance === "number" ? overview.quota.currentBalance : null,
        burnRateHourly: typeof overview.quota.consumptionRateHourly === "number" ? overview.quota.consumptionRateHourly : null,
        connectedAtIso: overview.activeRuntime?.clientConnectedAt ?? overview.activeRuntime?.startedAt ?? null,
        fetchedAtIso: overview.fetchedAt,
        showStatusBar: overview.settings.showStatusBar,
        languageOverride: overview.settings.language,
        isMock: overview.mode === "mock",
        lastErrorTitle: overview.lastError?.title ?? null,
        waitlist: overview.waitlist ?? INITIAL_WAITLIST
      };
      notify();
    },
    updateSettingsVisibility(showStatusBar, languageOverride) {
      state = { ...state, showStatusBar, languageOverride };
      notify();
    },
    markError(title) {
      state = {
        ...state,
        initialized: true,
        badge: "error",
        lastErrorTitle: title
      };
      notify();
    },
    reset() {
      state = INITIAL_SUMMARY;
      listeners.clear();
    }
  };
}
function useSummaryStore(store) {
  const [snap, setSnap] = import_react6.useState(() => store.getSnapshot());
  import_react6.useEffect(() => {
    setSnap(store.getSnapshot());
    return store.subscribe(() => {
      setSnap(store.getSnapshot());
    });
  }, [store]);
  return snap;
}

// src/client/styles.ts
var STYLE_ELEMENT_ID = "dsh-colab-manager-styles";
var PANEL_CSS = `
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
`;
function ensureStyles() {
  if (typeof document === "undefined")
    return () => {};
  let el = document.getElementById(STYLE_ELEMENT_ID);
  if (!el) {
    el = document.createElement("style");
    el.id = STYLE_ELEMENT_ID;
    el.textContent = PANEL_CSS;
    document.head.appendChild(el);
  }
  return () => {
    el?.remove();
  };
}

// src/client/index.tsx
var jsx_runtime8 = require("react/jsx-runtime");
var name = "dsh-colab-manager";
var inject = ["slots", "locale", "sidebarRight", "sidebarRightTabs"];
var PLUGIN_ID = "dsh-colab-manager";
var TAB_KIND = "colab-manager";
var LOCALE_NS = "dshColabManager";
var GUIDE_ORDER_BELOW_BROWSER = 40;
function resolveText(hostT, langOverride, key, params) {
  if (langOverride === "zh-CN")
    return interpolateLocale(zh[key], params);
  if (langOverride === "en-US")
    return interpolateLocale(en[key], params);
  return interpolateLocale(hostT(key, params), params);
}
function GuideEntryCard(props) {
  const tabInfo = props.useTabInfo ? props.useTabInfo() : undefined;
  const summary = useSummaryStore(props.summaryStore);
  const handleOpen = () => {
    const actions = tabInfo?.tab?.actions;
    if (actions?.openTab) {
      actions.openTab(TAB_KIND, { replaceTab: true });
      actions.close?.();
    }
  };
  const statusLabel = summary.badge === "connected" && summary.activeGpu ? `${resolveText(props.hostT, summary.languageOverride, "status.connected")} · ${summary.activeGpu}` : resolveText(props.hostT, summary.languageOverride, `status.${summary.badge}`);
  const subtitle = props.description ?? resolveText(props.hostT, summary.languageOverride, "guide.description");
  return /* @__PURE__ */ jsx_runtime8.jsxs("button", {
    type: "button",
    className: "dcm-guide-entry",
    "data-sidebar-right-guide-entry": props.kind,
    "data-testid": "colab-guide-entry",
    "aria-label": `${props.title} ${subtitle} ${statusLabel}`,
    onClick: handleOpen,
    children: [
      /* @__PURE__ */ jsx_runtime8.jsx("span", {
        className: "dcm-guide-icon",
        children: /* @__PURE__ */ jsx_runtime8.jsx(GpuChipIcon, {
          size: 26
        })
      }),
      /* @__PURE__ */ jsx_runtime8.jsxs("span", {
        className: "dcm-guide-text",
        children: [
          /* @__PURE__ */ jsx_runtime8.jsx("span", {
            className: "dcm-guide-title",
            children: props.title
          }),
          /* @__PURE__ */ jsx_runtime8.jsx("span", {
            className: "dcm-guide-desc",
            children: subtitle
          })
        ]
      }),
      /* @__PURE__ */ jsx_runtime8.jsxs("span", {
        className: "dcm-guide-status",
        "data-testid": "colab-guide-status",
        children: [
          /* @__PURE__ */ jsx_runtime8.jsx("span", {
            className: `dcm-dot dcm-dot-${summary.badge}`
          }),
          /* @__PURE__ */ jsx_runtime8.jsx("span", {
            children: statusLabel
          })
        ]
      })
    ]
  });
}
function formatCountdownClock2(remainingSeconds) {
  const safe = Math.max(0, Math.ceil(remainingSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
function isWaitlistActive(status) {
  return status === "waiting" || status === "probing" || status === "claimed";
}
function WaitlistClaimToast(props) {
  const summary = useSummaryStore(props.summaryStore);
  const waitlist = summary.waitlist;
  const [nowMs, setNowMs] = import_react7.useState(() => Date.now());
  const [busy, setBusy] = import_react7.useState(false);
  const [actionError, setActionError] = import_react7.useState(null);
  const [dismissedAutoReleaseKey, setDismissedAutoReleaseKey] = import_react7.useState(null);
  import_react7.useEffect(() => {
    if (waitlist.status !== "claimed" || !waitlist.autoReleaseAt)
      return;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waitlist.status, waitlist.autoReleaseAt]);
  import_react7.useEffect(() => {
    if (waitlist.status !== "claimed") {
      setActionError(null);
    }
  }, [waitlist.status]);
  if (typeof document === "undefined" || !document.body)
    return null;
  const t = (key, params) => resolveText(props.hostT, summary.languageOverride, key, params);
  if (waitlist.status === "claimed") {
    const deadlineMs = waitlist.autoReleaseAt ? Date.parse(waitlist.autoReleaseAt) : Number.NaN;
    const totalSeconds = Math.max(1, waitlist.autoReleaseMinutes * 60);
    const remainingSeconds = Number.isFinite(deadlineMs) ? Math.max(0, (deadlineMs - nowMs) / 1000) : totalSeconds;
    const progressPercent = Math.max(0, Math.min(100, remainingSeconds / totalSeconds * 100));
    const countdown = formatCountdownClock2(remainingSeconds);
    const gpuLabel = waitlist.claimedTarget ?? summary.activeGpu ?? "GPU";
    const sessionLabel = waitlist.claimedSessionName ?? summary.activeSessionName ?? "";
    const handleUseNow = () => {
      if (busy)
        return;
      setBusy(true);
      setActionError(null);
      apiAcknowledgeWaitlist().then((res) => {
        props.summaryStore.updateFromOverview(res.overview);
        props.onOpenPanel();
      }).catch((err) => {
        setActionError(err instanceof Error ? err.message : String(err));
      }).finally(() => setBusy(false));
    };
    const handleReleaseNow = () => {
      if (busy)
        return;
      setBusy(true);
      setActionError(null);
      apiReleaseWaitlist().then((res) => {
        props.summaryStore.updateFromOverview(res.overview);
      }).catch((err) => {
        setActionError(err instanceof Error ? err.message : String(err));
      }).finally(() => setBusy(false));
    };
    return import_react_dom.createPortal(/* @__PURE__ */ jsx_runtime8.jsxs("div", {
      className: "dcm-toast dcm-toast-claimed",
      role: "alertdialog",
      "aria-live": "assertive",
      "data-testid": "waitlist-claim-toast",
      children: [
        /* @__PURE__ */ jsx_runtime8.jsxs("div", {
          className: "dcm-toast-head",
          children: [
            /* @__PURE__ */ jsx_runtime8.jsxs("div", {
              className: "dcm-toast-title",
              children: [
                /* @__PURE__ */ jsx_runtime8.jsx("span", {
                  className: "dcm-dot dcm-dot-connected"
                }),
                /* @__PURE__ */ jsx_runtime8.jsx("span", {
                  children: t("waitlist.status.claimed")
                })
              ]
            }),
            /* @__PURE__ */ jsx_runtime8.jsx("span", {
              className: "dcm-tag dcm-tag-success",
              children: countdown
            })
          ]
        }),
        /* @__PURE__ */ jsx_runtime8.jsx("div", {
          className: "dcm-toast-meta",
          children: t("waitlist.claimedMeta", { gpu: gpuLabel, session: sessionLabel || "-" })
        }),
        /* @__PURE__ */ jsx_runtime8.jsx("p", {
          className: "dcm-toast-urgent",
          children: t("waitlist.claimedHeadline", { countdown })
        }),
        /* @__PURE__ */ jsx_runtime8.jsx("div", {
          className: "dcm-progress-track",
          children: /* @__PURE__ */ jsx_runtime8.jsx("div", {
            className: `dcm-progress-fill ${progressPercent < 20 ? "dcm-progress-fill-warn" : "dcm-progress-fill-success"}`,
            style: { width: `${progressPercent}%` }
          })
        }),
        actionError && /* @__PURE__ */ jsx_runtime8.jsx("div", {
          className: "dcm-banner dcm-banner-error",
          children: /* @__PURE__ */ jsx_runtime8.jsx("span", {
            children: actionError
          })
        }),
        /* @__PURE__ */ jsx_runtime8.jsxs("div", {
          className: "dcm-toast-actions",
          children: [
            /* @__PURE__ */ jsx_runtime8.jsx("button", {
              type: "button",
              className: "dcm-btn dcm-btn-primary",
              disabled: busy,
              "data-testid": "waitlist-toast-use-btn",
              onClick: handleUseNow,
              children: t("waitlist.useNowBtn")
            }),
            /* @__PURE__ */ jsx_runtime8.jsx("button", {
              type: "button",
              className: "dcm-btn dcm-btn-danger",
              disabled: busy,
              "data-testid": "waitlist-toast-release-btn",
              onClick: handleReleaseNow,
              children: t("waitlist.releaseNowBtn")
            })
          ]
        })
      ]
    }), document.body);
  }
  if (waitlist.status === "auto_released") {
    const noticeKey = `${waitlist.claimedAt ?? ""}:${waitlist.lastMessage ?? ""}`;
    if (dismissedAutoReleaseKey === noticeKey)
      return null;
    return import_react_dom.createPortal(/* @__PURE__ */ jsx_runtime8.jsxs("div", {
      className: "dcm-toast dcm-toast-auto-released",
      role: "status",
      "data-testid": "waitlist-auto-released-toast",
      children: [
        /* @__PURE__ */ jsx_runtime8.jsxs("div", {
          className: "dcm-toast-head",
          children: [
            /* @__PURE__ */ jsx_runtime8.jsxs("div", {
              className: "dcm-toast-title",
              children: [
                /* @__PURE__ */ jsx_runtime8.jsx(AlertIcon, {
                  size: 14
                }),
                /* @__PURE__ */ jsx_runtime8.jsx("span", {
                  children: t("waitlist.autoReleasedTitle")
                })
              ]
            }),
            /* @__PURE__ */ jsx_runtime8.jsx("button", {
              type: "button",
              className: "dcm-btn dcm-btn-ghost",
              style: { height: 22, padding: "0 6px" },
              "data-testid": "waitlist-auto-released-dismiss-btn",
              onClick: () => setDismissedAutoReleaseKey(noticeKey),
              children: t("waitlist.dismissBtn")
            })
          ]
        }),
        /* @__PURE__ */ jsx_runtime8.jsx("div", {
          className: "dcm-toast-meta",
          children: waitlist.lastMessage
        })
      ]
    }), document.body);
  }
  return null;
}
function BottomStatusPill(props) {
  const summary = useSummaryStore(props.summaryStore);
  const [tick, setTick] = import_react7.useState(0);
  import_react7.useEffect(() => {
    if (!summary.showStatusBar || summary.badge !== "connected" || !summary.connectedAtIso)
      return;
    const timer = setInterval(() => setTick((v) => v + 1), 1000);
    return () => clearInterval(timer);
  }, [summary.showStatusBar, summary.badge, summary.connectedAtIso]);
  const toast = /* @__PURE__ */ jsx_runtime8.jsx(WaitlistClaimToast, {
    summaryStore: props.summaryStore,
    hostT: props.hostT,
    onOpenPanel: props.onOpenPanel
  });
  if (!summary.showStatusBar)
    return toast;
  const t = (key) => resolveText(props.hostT, summary.languageOverride, key);
  let label;
  if (summary.badge === "connected" && summary.activeGpu) {
    const elapsedSec = summary.connectedAtIso ? Math.max(0, Math.round((Date.now() - Date.parse(summary.connectedAtIso)) / 1000)) : null;
    const parts = [summary.activeGpu];
    if (elapsedSec !== null)
      parts.push(formatElapsedClock(elapsedSec));
    if (summary.balanceCu !== null)
      parts.push(`${summary.balanceCu.toFixed(1)} CU`);
    label = parts.join(" · ");
  } else {
    label = `${t("statusbar.prefix")} · ${t(`status.${summary.badge}`)}`;
  }
  const tooltipLines = [
    `GPU: ${summary.activeGpu ?? t("status.disconnected")}`,
    `Compute Units: ${summary.balanceCu !== null ? `${summary.balanceCu.toFixed(2)} CU` : t("provenance.unavailable")}`,
    `Rate: ${summary.burnRateHourly !== null ? `${summary.burnRateHourly.toFixed(2)} CU/h` : t("provenance.unavailable")}`,
    summary.fetchedAtIso ? `Updated: ${new Date(summary.fetchedAtIso).toLocaleTimeString()}` : "",
    summary.lastErrorTitle ? `Error: ${summary.lastErrorTitle}` : ""
  ].filter(Boolean).join(`
`);
  return /* @__PURE__ */ jsx_runtime8.jsxs(jsx_runtime8.Fragment, {
    children: [
      /* @__PURE__ */ jsx_runtime8.jsxs("button", {
        type: "button",
        className: "dcm-dock-pill",
        "data-testid": "colab-status-pill",
        title: tooltipLines,
        onClick: props.onOpenPanel,
        children: [
          /* @__PURE__ */ jsx_runtime8.jsx("span", {
            className: `dcm-dot dcm-dot-${summary.badge}`
          }),
          /* @__PURE__ */ jsx_runtime8.jsx("span", {
            children: label
          })
        ]
      }),
      toast
    ]
  });
}
function apply(ctx) {
  ctx.effect(() => ensureStyles(), "dsh-colab-manager: styles");
  ctx.effect(() => ctx.locale.register(LOCALE_NS, { zh, en }), "dsh-colab-manager: locale");
  const boundT = ctx.locale.bind(LOCALE_NS);
  const hostT = (key, params) => boundT(key, params);
  const summaryStore = createSummaryStore();
  const initAbort = new AbortController;
  apiGetOverview(false, initAbort.signal).then((ov) => {
    if (!initAbort.signal.aborted)
      summaryStore.updateFromOverview(ov);
  }).catch(() => {});
  let waitlistSyncTimer = null;
  let waitlistSyncInflight = false;
  let prevWaitlistStatus = summaryStore.getSnapshot().waitlist.status;
  const stopWaitlistSync = () => {
    if (waitlistSyncTimer) {
      clearInterval(waitlistSyncTimer);
      waitlistSyncTimer = null;
    }
  };
  const syncWaitlistLoop = () => {
    const snap = summaryStore.getSnapshot();
    const currentStatus = snap.waitlist.status;
    if (prevWaitlistStatus !== "claimed" && currentStatus === "claimed") {
      try {
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          const title = resolveText(hostT, snap.languageOverride, "waitlist.notifTitle");
          const body = resolveText(hostT, snap.languageOverride, "waitlist.notifBody", {
            gpu: snap.waitlist.claimedTarget ?? snap.activeGpu ?? "GPU",
            session: snap.waitlist.claimedSessionName ?? snap.activeSessionName ?? "",
            min: snap.waitlist.autoReleaseMinutes
          });
          new Notification(title, { body });
        }
      } catch {}
    }
    prevWaitlistStatus = currentStatus;
    if (isWaitlistActive(currentStatus)) {
      if (!waitlistSyncTimer) {
        waitlistSyncTimer = setInterval(() => {
          if (initAbort.signal.aborted || waitlistSyncInflight)
            return;
          waitlistSyncInflight = true;
          apiGetOverview(false, initAbort.signal).then((ov) => {
            if (!initAbort.signal.aborted)
              summaryStore.updateFromOverview(ov);
          }).catch(() => {}).finally(() => {
            waitlistSyncInflight = false;
          });
        }, 5000);
      }
    } else {
      stopWaitlistSync();
    }
  };
  const unsubWaitlistWatch = summaryStore.subscribe(syncWaitlistLoop);
  ctx.effect(() => () => {
    initAbort.abort();
    stopWaitlistSync();
    unsubWaitlistWatch();
    summaryStore.reset();
  }, "dsh-colab-manager: summary store");
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: PLUGIN_ID,
    kind: TAB_KIND,
    title: () => hostT("tab.title"),
    guide: [
      {
        id: TAB_KIND,
        order: GUIDE_ORDER_BELOW_BROWSER,
        title: () => hostT("guide.title"),
        description: () => hostT("guide.description"),
        icon: GpuChipIcon
      }
    ]
  }), "dsh-colab-manager: right-sidebar tab definition");
  ctx.effect(() => ctx.slots.inject("sidebar.right.tab.guide.entry", () => ctx.slots.register({
    name: "sidebar.right.tab.guide.entry",
    key: PLUGIN_ID,
    locale: LOCALE_NS
  }, (rawProps) => /* @__PURE__ */ jsx_runtime8.jsx(GuideEntryCard, {
    title: typeof rawProps.title === "string" ? rawProps.title : hostT("guide.title"),
    description: typeof rawProps.description === "string" ? rawProps.description : undefined,
    kind: typeof rawProps.kind === "string" ? rawProps.kind : TAB_KIND,
    useTabInfo: rawProps.useTabInfo,
    summaryStore,
    hostT
  }))), "dsh-colab-manager: custom guide entry card");
  ctx.effect(() => ctx.slots.inject("sidebar.right.pane.tab", () => ctx.slots.register({
    name: "sidebar.right.pane.tab",
    key: PLUGIN_ID,
    locale: LOCALE_NS
  }, (rawProps) => /* @__PURE__ */ jsx_runtime8.jsx(ColabManagerPanel, {
    useTabInfo: rawProps.useTabInfo,
    hostT: (key, params) => {
      const slotT = rawProps.t;
      return slotT ? slotT(key, params) : hostT(key, params);
    },
    summaryStore,
    openBrowserUrl: (url) => ctx.sidebarRight.openTab("browser", { params: { url } })
  }))), "dsh-colab-manager: tab body slot");
  ctx.effect(() => ctx.slots.inject("sidebar.right.pane.tab.title", () => ctx.slots.register({
    name: "sidebar.right.pane.tab.title",
    key: PLUGIN_ID,
    locale: LOCALE_NS
  }, (rawProps) => {
    const useTabInfo = rawProps.useTabInfo;
    const tabInfo = useTabInfo ? useTabInfo() : undefined;
    const summary = useSummaryStore(summaryStore);
    return /* @__PURE__ */ jsx_runtime8.jsxs("span", {
      className: "dcm-tab-title-wrap",
      children: [
        /* @__PURE__ */ jsx_runtime8.jsx(GpuChipIcon, {
          size: 14
        }),
        /* @__PURE__ */ jsx_runtime8.jsx("span", {
          children: tabInfo?.tab?.title ?? hostT("tab.title")
        }),
        /* @__PURE__ */ jsx_runtime8.jsx("span", {
          className: `dcm-dot dcm-dot-${summary.badge}`
        })
      ]
    });
  })), "dsh-colab-manager: tab title slot");
  ctx.effect(() => ctx.slots.inject("conversation.input.dock", () => ctx.slots.register({
    name: "conversation.input.dock",
    id: "colab-manager-status",
    order: 60,
    locale: LOCALE_NS
  }, () => /* @__PURE__ */ jsx_runtime8.jsx(BottomStatusPill, {
    summaryStore,
    hostT,
    onOpenPanel: () => ctx.sidebarRight.openTab(TAB_KIND)
  }))), "dsh-colab-manager: bottom status bar pill");
  ctx.inject?.(["shortcuts"], (scopedCtx) => {
    const shortcuts = scopedCtx.shortcuts;
    if (!shortcuts?.register)
      return;
    scopedCtx.effect(() => shortcuts.register({
      id: "colab.manager.open",
      label: () => hostT("shortcut.open"),
      aliases: ["colab", "gpu", "colab manager"],
      regions: ["page", "editable", "terminal"],
      modals: [],
      resolve: ({ target }) => {
        const resolved = ctx.sidebarRight.commandTarget?.(target);
        if (resolved === undefined) {
          return { status: "blocked", reason: hostT("shortcut.noSession") };
        }
        return {
          status: "handled",
          run: () => {
            if (ctx.sidebarRight.openTabFromTarget) {
              ctx.sidebarRight.openTabFromTarget(TAB_KIND, resolved);
            } else {
              ctx.sidebarRight.openTab(TAB_KIND);
            }
          }
        };
      }
    }), "dsh-colab-manager: shortcut");
  });
}

    return module.exports;
  }
});
