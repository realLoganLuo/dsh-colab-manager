// src/shared/privacy.ts
var SECRET_FIELD_NAMES = new Set([
  "token",
  "access_token",
  "accesstoken",
  "refresh_token",
  "refreshtoken",
  "id_token",
  "idtoken",
  "client_secret",
  "clientsecret",
  "authorization",
  "cookie",
  "set-cookie",
  "api_key",
  "apikey"
]);
function maskEmail(email) {
  if (typeof email !== "string")
    return null;
  const trimmed = email.trim();
  if (!trimmed)
    return null;
  const atIndex = trimmed.indexOf("@");
  if (atIndex <= 0 || atIndex === trimmed.length - 1)
    return "***";
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);
  if (local.length <= 1)
    return `*@${domain}`;
  if (local.length === 2)
    return `${local[0]}*@${domain}`;
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
}
function redactSensitiveText(raw) {
  return raw.replace(/Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, "Bearer [REDACTED]").replace(/ya29\.[A-Za-z0-9._-]{10,}/g, "[REDACTED_OAUTH_TOKEN]").replace(/1\/\/[A-Za-z0-9._-]{10,}/g, "[REDACTED_REFRESH_TOKEN]").replace(/sk-[A-Za-z0-9_-]{12,}/g, "[REDACTED_API_KEY]").replace(/([?&](?:access_token|refresh_token|id_token|token|key)=)[^&\s"']+/gi, "$1[REDACTED]").replace(/(["']?(?:access_token|refresh_token|id_token|client_secret|authorization|api_key|apiKey|token)["']?\s*[:=]\s*["']?)(?!Bearer\b)[^\s"',}\]]+/gi, "$1[REDACTED]").replace(/([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*(@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g, "$1***$2").replace(/\/Users\/[^/\s"']+/g, "/Users/[USER]").replace(/\/home\/[^/\s"']+/g, "/home/[USER]").replace(/C:\\Users\\[^\\\s"']+/gi, "C:\\Users\\[USER]").trim();
}
function stripSecretFields(value) {
  if (value === null || typeof value !== "object")
    return value;
  if (Array.isArray(value)) {
    return value.map((item) => stripSecretFields(item));
  }
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (SECRET_FIELD_NAMES.has(k.toLowerCase()))
      continue;
    out[k] = stripSecretFields(v);
  }
  return out;
}

// src/shared/errors.ts
function makeRequestId() {
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
function extractHttpStatus(text, fallback) {
  if (typeof fallback === "number")
    return fallback;
  const m = /\b(?:HTTP|status(?:\s+code)?)\s*[:=]?\s*(401|403|404|412|429|500|502|503|504)\b/i.exec(text) ?? /\b(401|403|412|429|502|503|504)\s*[:\-]\s*/.exec(text);
  return m ? Number(m[1]) : undefined;
}
function extractRetryAfter(text, fallback) {
  if (typeof fallback === "number" && Number.isFinite(fallback) && fallback > 0)
    return fallback;
  const m = /retry[-_ ]after\s*[:=]\s*(\d+)/i.exec(text);
  return m ? Number(m[1]) : undefined;
}
function classifyColabError(rawError, context = {}) {
  const rawText = rawError instanceof Error ? `${rawError.name}: ${rawError.message}` : String(rawError ?? "Unknown error");
  const sanitized = redactSensitiveText(rawText);
  const status = extractHttpStatus(sanitized, context.httpStatus);
  const retryAfterSeconds = extractRetryAfter(sanitized, context.retryAfterSeconds);
  const requestId = context.requestId ?? makeRequestId();
  const timestamp = new Date().toISOString();
  const source = context.source ?? "colab_provider";
  const build = (partial) => ({
    id: `err_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp,
    requestId,
    technicalDetails: sanitized.slice(0, 1600),
    source,
    ...partial,
    ...partial.httpStatus ?? status ? { httpStatus: partial.httpStatus ?? status } : {},
    ...partial.retryAfterSeconds ?? retryAfterSeconds ? { retryAfterSeconds: partial.retryAfterSeconds ?? retryAfterSeconds } : {}
  });
  if (/ENOENT|无法启动\s+colab|command not found.*colab|No module named ['"]colab_cli['"]/i.test(sanitized)) {
    return build({
      code: "COLAB_CLI_NOT_FOUND",
      layer: "local_client",
      severity: "error",
      title: "未检测到官方 google-colab-cli",
      message: "本机尚未安装或无法定位官方 `google-colab-cli`（colab 命令）。",
      causes: ["尚未安装 `google-colab-cli`", "安装路径未在常见路径或 `DSH_COLAB_BIN` 中"],
      suggestions: [
        "执行 `uv tool install google-colab-cli` 或 `pip install google-colab-cli` 安装官方 CLI",
        "如无需本机 CLI，可开启“离线手动估算模式”并通过官方 Colab 网页管理资源"
      ],
      retryable: false
    });
  }
  if (/Colab bootstrap failed|colab_proxy_error|DSH_COLAB_READY|llama-server/i.test(sanitized)) {
    const connLost = /Connection was lost/i.test(sanitized);
    return build({
      code: connLost ? "COLAB_BOOTSTRAP_CONNECTION_LOST" : "COLAB_PROXY_BOOTSTRAP_ERROR",
      layer: "model_loading",
      severity: "error",
      title: connLost ? "模型启动阶段连接中断 (Bootstrap Connection Lost)" : "Colab 模型代理启动失败 (colab_proxy_error)",
      message: connLost ? "云端 Runtime 启动模型期间 Jupyter WebSocket 连接中断；这发生在模型引导层，不代表 Google 认证失效或额度耗尽。" : "本地 Colab 模型代理未能完成云端模型引导或隧道握手，返回 502。",
      causes: [
        connLost ? "长时间模型下载/加载期间 `jupyter_kernel_client` WebSocket 中断" : "云端模型引导脚本退出或隧道尚未就绪",
        "网络波动或本地代理超时导致模型层返回 HTTP 502"
      ],
      suggestions: [
        "先在「活跃会话」核对云端 GPU Runtime 是否仍存活或残留孤立会话，避免重复申请 GPU",
        "如存在残留的 `dsh-qwen4` 异常会话，先确认后执行「终止并释放」，再重试模型请求"
      ],
      retryable: true,
      httpStatus: status ?? 502
    });
  }
  if (/Connection was lost|WebSocket.*closed|RemoteDisconnected/i.test(sanitized)) {
    return build({
      code: "RUNTIME_CONNECTION_LOST",
      layer: "gpu_runtime",
      severity: "error",
      title: "与 Colab Runtime 的连接已中断",
      message: "远程内核通道连接丢失（Connection was lost），但云端 Runtime 可能仍在运行或正在被回收。",
      causes: ["本地网络或代理短暂抖动导致 WebSocket 断开", "Google Colab 后端重启或回收了该运行时"],
      suggestions: [
        "先点击「刷新」核查云端真实 Runtime 状态，不要直接重复申请新 GPU",
        "若云端实例仍存活，优先使用「重新连接」恢复附着"
      ],
      retryable: true
    });
  }
  if (status === 401 || /invalid_grant|invalid_token|Token has been expired|revoked|No access token|Unauthenticated|credentials/i.test(sanitized)) {
    return build({
      code: "GOOGLE_AUTH_EXPIRED",
      layer: "google_auth",
      severity: "error",
      title: "Google 授权已失效或未登录",
      message: "当前 Google OAuth 凭据无效、已过期或已被撤销，需要重新授权。",
      causes: ["首次使用尚未完成 Google OAuth 登录", "授权令牌已过期或用户在 Google 账户中撤销了权限"],
      suggestions: [
        "点击「重新授权」完成官方 Google OAuth2 登录流程",
        "若使用 ADC 模式，请确认已授予 `colaboratory` 与 `userinfo.email` Scope"
      ],
      retryable: false,
      httpStatus: 401
    });
  }
  if (status === 403 || /PERMISSION_DENIED|SERVICE_DISABLED|Forbidden/i.test(sanitized)) {
    return build({
      code: "GOOGLE_PERMISSION_DENIED",
      layer: "google_auth",
      severity: "error",
      title: "Google 接口权限受限 (HTTP 403)",
      message: "当前凭据无权访问目标 Colab 接口，或缺少必要 OAuth Scope。",
      causes: ["账户尚未在 colab.research.google.com 接受最新服务条款", "OAuth 令牌缺少 `colaboratory` 权限或错误启用了 Public API 模式"],
      suggestions: [
        "使用浏览器打开 colab.research.google.com 登录一次以确认服务条款",
        "在设置中保持官方消费级 `oauth2` 通道，勿强制开启需要 GCP Quota Project 的 Public API"
      ],
      retryable: false,
      httpStatus: 403
    });
  }
  if (/insufficient.*compute|out of compute units|balance.*zero|额度不足|余额为\s*0/i.test(sanitized)) {
    return build({
      code: "COMPUTE_UNITS_INSUFFICIENT",
      layer: "account_quota",
      severity: "warning",
      title: "Compute Units 额度不足",
      message: "当前账户剩余 Compute Units 不足，无法分配付费 GPU 运行时。",
      causes: ["当前周期 Compute Units 已耗尽或已过 90 天有效期"],
      suggestions: [
        "在官方 Colab 页面核查账户订阅状态与 Compute Units 明细",
        "先释放不再使用的活跃 GPU 会话，或临时切换至标准 CPU 运行时"
      ],
      retryable: false
    });
  }
  if (status === 412 || /TooManyAssignments|Allocation refused|precondition failed|Unable to allocate Colab GPU|no.*capacity|GPU.*unavailable/i.test(sanitized)) {
    return build({
      code: "GPU_ALLOCATION_REFUSED",
      layer: "runtime_allocation",
      severity: "warning",
      title: "目标 GPU 当前无可用容量或达到并发上限 (HTTP 412)",
      message: "Google Colab 拒绝了本次运行时分配：可能已达到并发会话上限，或目标 GPU 当前库存紧张。",
      causes: ["当前账户同时运行的会话数达到平台限制", "所选高端 GPU（如 H100 / G4 / A100）当前区域容量不足"],
      suggestions: [
        "先在「活跃会话」检查并释放闲置或孤立的 Runtime",
        "等待片刻后手动重试，或改选其他有申请资格的 GPU（如 L4 / T4）"
      ],
      retryable: false,
      httpStatus: 412
    });
  }
  if (status === 404 || /Session.*not found|runtime.*reclaimed|runtime.*pruned|已回收/i.test(sanitized)) {
    return build({
      code: "RUNTIME_RECLAIMED",
      layer: "gpu_runtime",
      severity: "warning",
      title: "远程 Runtime 已被平台回收或不存在",
      message: "该 Colab 运行时在云端已结束（可能因空闲超时、达到最长运行时限或资源回收）。",
      causes: ["超出空闲或最大会话时长被 Google Colab 回收", "在其他设备或浏览器标签页中被手动终止"],
      suggestions: ["点击「刷新」同步最新云端会话列表", "如需继续工作，请手动重新申请并连接新的 Runtime"],
      retryable: false,
      httpStatus: 404
    });
  }
  if (status === 429 || /Too Many Requests|rate limit/i.test(sanitized)) {
    return build({
      code: "RATE_LIMITED",
      layer: context.defaultLayer ?? "runtime_allocation",
      severity: "warning",
      title: "触发 Google 请求频率限制 (HTTP 429)",
      message: "短时间内请求过于频繁，已被远端限流。",
      causes: ["连续多次手动刷新或并发请求触发频率保护"],
      suggestions: [
        retryAfterSeconds ? `请等待至少 ${retryAfterSeconds} 秒后再重试` : "请等待 30–60 秒后再手动刷新",
        "在设置中适当调大刷新间隔或切换为手动刷新"
      ],
      retryable: true,
      httpStatus: 429,
      retryAfterSeconds
    });
  }
  if (status && status >= 500 && status <= 504) {
    const isAssign503 = status === 503 && (context.defaultLayer === "runtime_allocation" || /\/tun\/m\/assign|Failed to issue request POST.*assign/i.test(sanitized));
    if (isAssign503) {
      return build({
        code: "GPU_ALLOCATION_SERVICE_UNAVAILABLE",
        layer: "runtime_allocation",
        severity: "warning",
        title: "目标 GPU 当前无可用容量 (HTTP 503)",
        message: "Google Colab 分配接口返回 503 Service Unavailable：所选 GPU 型号或高内存规格当前容量紧张或后端瞬时不可用。",
        causes: [
          "目标高端 GPU（如 A100 / H100 / G4）或勾选的高内存（High-RAM）规格当前区域暂无可用库存",
          "Google Colab 分配服务短时过载返回 503"
        ],
        suggestions: [
          "尝试取消勾选「高内存」后重新申请标准规格",
          "或先改选 L4 / T4 等库存更充裕的 GPU，稍后再尝试 A100 / H100",
          "点击「刷新」确认云端无残留实例后再手动重试"
        ],
        retryable: true,
        httpStatus: 503
      });
    }
    return build({
      code: `HTTP_${status}`,
      layer: status === 502 ? "model_inference" : context.defaultLayer ?? "gpu_runtime",
      severity: "error",
      title: `远端网关或服务异常 (HTTP ${status})`,
      message: status === 502 ? "网关收到无效响应（HTTP 502）。若是模型服务返回，请先区分模型代理异常与 GPU Runtime 状态。" : `Google Colab 或中间代理返回服务端错误（HTTP ${status}）。`,
      causes: ["Google Colab 边缘代理或后端服务瞬时波动", "本地 HTTP/HTTPS 代理不稳定或远端服务正在重启"],
      suggestions: ["先刷新查看真实 Runtime 状态", "检查本地网络/代理连通性后手动重试安全查询请求"],
      retryable: true,
      httpStatus: status
    });
  }
  if (/timed out|timeout|ETIMEDOUT|操作超时/i.test(sanitized)) {
    return build({
      code: "CONNECTION_TIMEOUT",
      layer: context.defaultLayer ?? "local_client",
      severity: "error",
      title: "连接或分配请求超时",
      message: "等待远端响应超过时限。若为创建请求，请先查询云端实际状态以防重复分配！",
      causes: ["网络延迟过高或代理链路阻断", "目标 GPU 队列分配耗时较长"],
      suggestions: [
        "优先点击「刷新」核实云端是否已经成功分配了会话，切勿盲目重复点击创建",
        "检查系统代理与到 colab.research.google.com 的连通性"
      ],
      retryable: true
    });
  }
  if (/ENOTFOUND|ECONNREFUSED|ECONNRESET|EAI_AGAIN|NameResolutionError|Failed to establish a new connection|network/i.test(sanitized)) {
    return build({
      code: "NETWORK_ERROR",
      layer: "local_client",
      severity: "error",
      title: "网络连接或 DNS 解析失败",
      message: "本机无法连接到 Google Colab 服务，请检查网络或代理配置。",
      causes: ["本地无网络连接或 DNS 解析失败", "代理工具未运行或端口不可用"],
      suggestions: ["确认可以访问 https://colab.research.google.com", "修复网络或代理后点击「重试」"],
      retryable: true
    });
  }
  if (/UnsupportedCapability|不支持此能力/i.test(sanitized)) {
    return build({
      code: "UNSUPPORTED_CAPABILITY",
      layer: context.defaultLayer ?? "local_client",
      severity: "info",
      title: "当前 Provider 或官方接口不支持该能力",
      message: sanitized,
      causes: ["Google Colab 消费级接口未开放此项官方能力"],
      suggestions: ["使用面板提供的官方网页跳转或手动降级方案"],
      retryable: false
    });
  }
  return build({
    code: "UNKNOWN_ERROR",
    layer: context.defaultLayer ?? "local_client",
    severity: "error",
    title: "操作执行失败",
    message: sanitized || "发生未知错误",
    causes: ["远端返回未分类错误或本地子进程异常退出"],
    suggestions: ["展开下方技术详情并复制脱敏日志以定位根因", "刷新状态确认当前资源未受影响后重试"],
    retryable: false
  });
}

// src/shared/estimator.ts
var GPU_CATALOG = {
  H100: {
    code: "H100",
    displayName: "NVIDIA H100",
    architecture: "Hopper",
    vramLabel: "80 GB HBM3",
    variant: "GPU",
    highMemOnly: true,
    referenceCuPerHour: 18,
    referenceRateRange: "~15–20 CU/h"
  },
  G4: {
    code: "G4",
    displayName: "NVIDIA RTX PRO 6000 (G4)",
    architecture: "Blackwell",
    vramLabel: "96 GB GDDR7",
    variant: "GPU",
    highMemOnly: true,
    referenceCuPerHour: 8.7,
    referenceRateRange: "~8–10 CU/h"
  },
  A100: {
    code: "A100",
    displayName: "NVIDIA A100",
    architecture: "Ampere",
    vramLabel: "40 / 80 GB HBM2e",
    variant: "GPU",
    highMemOnly: false,
    referenceCuPerHour: 6.8,
    referenceRateRange: "~5.4–8.5 CU/h"
  },
  L4: {
    code: "L4",
    displayName: "NVIDIA L4",
    architecture: "Ada Lovelace",
    vramLabel: "24 GB GDDR6",
    variant: "GPU",
    highMemOnly: true,
    referenceCuPerHour: 2,
    referenceRateRange: "~1.7–2.4 CU/h"
  },
  T4: {
    code: "T4",
    displayName: "NVIDIA Tesla T4",
    architecture: "Turing",
    vramLabel: "16 GB GDDR6",
    variant: "GPU",
    highMemOnly: false,
    referenceCuPerHour: 1.3,
    referenceRateRange: "~1.2–1.7 CU/h"
  },
  V6E1: {
    code: "V6E1",
    displayName: "Cloud TPU v6e-1",
    architecture: "Trillium",
    vramLabel: "TPU v6e",
    variant: "TPU",
    highMemOnly: true,
    referenceCuPerHour: null,
    referenceRateRange: null
  },
  V5E1: {
    code: "V5E1",
    displayName: "Cloud TPU v5e-1",
    architecture: "v5e",
    vramLabel: "TPU v5e",
    variant: "TPU",
    highMemOnly: true,
    referenceCuPerHour: null,
    referenceRateRange: null
  },
  CPU: {
    code: "CPU",
    displayName: "Standard CPU",
    architecture: null,
    vramLabel: "System RAM",
    variant: "CPU",
    highMemOnly: false,
    referenceCuPerHour: 0.1,
    referenceRateRange: "~0.07–0.24 CU/h"
  }
};
function getGpuCatalogEntry(code) {
  const upper = code.trim().toUpperCase();
  const known = GPU_CATALOG[upper];
  if (known)
    return known;
  return {
    code: upper,
    displayName: upper,
    architecture: null,
    vramLabel: "未知显存",
    variant: upper.startsWith("V") ? "TPU" : upper === "CPU" ? "CPU" : "GPU",
    highMemOnly: false,
    referenceCuPerHour: null,
    referenceRateRange: null
  };
}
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
function calculateQuotaProgress(params) {
  const { cycleGrantCu, cycleUsedCu, sameScope } = params;
  if (!sameScope || cycleGrantCu === null || cycleGrantCu === undefined || !Number.isFinite(cycleGrantCu) || cycleGrantCu <= 0 || cycleUsedCu === null || cycleUsedCu === undefined || !Number.isFinite(cycleUsedCu) || cycleUsedCu < 0) {
    return { valid: false, remainingPercent: null };
  }
  const remaining = Math.max(0, cycleGrantCu - cycleUsedCu);
  const pct = Math.min(100, Math.max(0, remaining / cycleGrantCu * 100));
  return { valid: true, remainingPercent: Math.round(pct * 10) / 10 };
}
function sumBurnRates(rates) {
  let seenValid = false;
  let total = 0;
  for (const r of rates) {
    if (typeof r === "number" && Number.isFinite(r) && r >= 0) {
      seenValid = true;
      total += r;
    }
  }
  return seenValid ? Math.round(total * 100) / 100 : null;
}

// src/shared/retry.ts
function defaultSleep(ms, signal) {
  if (signal?.aborted)
    return Promise.reject(new Error("Request aborted"));
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error("Request aborted"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}
async function withSafeRetry(operation, options) {
  const maxRetries = options.idempotent ? Math.max(0, Math.min(options.maxRetries ?? 2, 4)) : 0;
  const baseDelayMs = options.baseDelayMs ?? 400;
  const maxDelayMs = options.maxDelayMs ?? 8000;
  const sleep = options.sleep ?? defaultSleep;
  const rand = options.random ?? Math.random;
  let lastError;
  for (let attempt = 0;attempt <= maxRetries; attempt++) {
    if (options.signal?.aborted) {
      throw new Error("Request aborted");
    }
    try {
      return await operation(attempt);
    } catch (err) {
      lastError = err;
      if (attempt >= maxRetries)
        break;
      const classified = classifyColabError(err);
      if (!classified.retryable)
        break;
      let delayMs;
      if (classified.retryAfterSeconds && classified.retryAfterSeconds > 0) {
        delayMs = Math.min(classified.retryAfterSeconds * 1000, maxDelayMs);
      } else {
        const exp = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt);
        const jitter = Math.round(exp * 0.25 * rand());
        delayMs = Math.min(maxDelayMs, exp + jitter);
      }
      await sleep(delayMs, options.signal);
    }
  }
  throw lastError;
}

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
function canTransitionAuth(from, to) {
  if (from === to)
    return true;
  return AUTH_TRANSITIONS[from].has(to);
}
function transitionAuth(from, to) {
  if (!canTransitionAuth(from, to)) {
    throw new Error(`Invalid auth state transition: ${from} -> ${to}`);
  }
  return to;
}
function canTransitionRuntime(from, to) {
  if (from === to)
    return true;
  return RUNTIME_TRANSITIONS[from].has(to);
}
function transitionRuntime(from, to) {
  if (!canTransitionRuntime(from, to)) {
    throw new Error(`Invalid runtime state transition: ${from} -> ${to}`);
  }
  return to;
}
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

// src/host/model-service-adapter.ts
import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
function resolveOptionalConfigPath(explicitPath) {
  if (explicitPath.trim().length > 0) {
    return existsSync(explicitPath.trim()) ? explicitPath.trim() : null;
  }
  const dshHome = process.env.DSH_HOME && process.env.DSH_HOME.trim().length > 0 ? process.env.DSH_HOME : path.join(os.homedir(), ".dsh");
  const candidate = path.join(dshHome, "local-models", "colab-qwen4", "settings.json");
  return existsSync(candidate) ? candidate : null;
}

class LocalModelServiceAdapter {
  inspect(options) {
    if (!options.enabled) {
      return {
        configured: false,
        adapterEnabled: false,
        serviceName: null,
        sessionName: null,
        configuredModel: null,
        gpuPreference: [],
        runtimeDetected: false,
        proxyState: "disabled",
        lastEventTime: null,
        lastSummary: null,
        recentDiagnostics: [],
        note: "本地模型服务适配器已在设置中关闭。"
      };
    }
    const settingsPath = resolveOptionalConfigPath(options.configPath);
    if (!settingsPath) {
      return {
        configured: false,
        adapterEnabled: true,
        serviceName: null,
        sessionName: null,
        configuredModel: null,
        gpuPreference: [],
        runtimeDetected: false,
        proxyState: "not_configured",
        lastEventTime: null,
        lastSummary: null,
        recentDiagnostics: [],
        note: "未检测到本地 Colab 模型代理配置（可选适配器，不影响核心 GPU 管理功能）。"
      };
    }
    const serviceDir = path.dirname(settingsPath);
    const serviceName = path.basename(serviceDir);
    let sessionName = null;
    let configuredModel = null;
    let gpuPreference = [];
    try {
      const parsed = JSON.parse(readFileSync(settingsPath, "utf8"));
      if (typeof parsed.sessionName === "string" && parsed.sessionName.trim()) {
        sessionName = parsed.sessionName.trim();
      }
      if (typeof parsed.model === "string" && parsed.model.trim()) {
        configuredModel = parsed.model.trim();
      }
      if (Array.isArray(parsed.gpuPreference)) {
        gpuPreference = parsed.gpuPreference.filter((g) => typeof g === "string");
      }
    } catch {
      return {
        configured: true,
        adapterEnabled: true,
        serviceName,
        sessionName: null,
        configuredModel: null,
        gpuPreference: [],
        runtimeDetected: false,
        proxyState: "error",
        lastEventTime: null,
        lastSummary: "本地模型代理配置文件解析失败",
        recentDiagnostics: [],
        note: "只读适配器无法解析本地模型配置，但未对其做任何修改。"
      };
    }
    const runtimeDetected = sessionName !== null && options.activeRuntimes.some((r) => r.name === sessionName);
    const logPath = path.join(serviceDir, "run", "proxy.log");
    let proxyState = runtimeDetected ? "ready" : "idle";
    let lastEventTime = null;
    let lastSummary = null;
    const recentDiagnostics = [];
    if (existsSync(logPath)) {
      try {
        const content = readFileSync(logPath, "utf8");
        const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0).slice(-60);
        const lastLine = lines[lines.length - 1];
        if (lastLine) {
          const tsMatch = /^\[([^\]]+)\]\s*(.*)$/.exec(lastLine);
          if (tsMatch) {
            lastEventTime = tsMatch[1];
            lastSummary = redactSensitiveText(tsMatch[2]).slice(0, 220);
          } else {
            lastSummary = redactSensitiveText(lastLine).slice(0, 220);
          }
        }
        for (let i = lines.length - 1;i >= 0; i--) {
          const line = lines[i];
          if (/Colab ready:/i.test(line)) {
            proxyState = runtimeDetected ? "ready" : "idle";
            break;
          }
          if (/Proxy error:|Bootstrap attempt .* failed|Unable to allocate Colab GPU/i.test(line)) {
            proxyState = "error";
            break;
          }
          if (/Bootstrapping llama-server|Requesting Colab GPU:/i.test(line)) {
            proxyState = "bootstrapping";
            break;
          }
          if (/Local Colab proxy listening/i.test(line)) {
            proxyState = runtimeDetected ? "ready" : "idle";
            break;
          }
        }
        const seen = new Set;
        for (let i = lines.length - 1;i >= 0 && recentDiagnostics.length < 5; i--) {
          const line = lines[i];
          if (!/(Proxy error:|Bootstrap attempt .* failed|Connection was lost|Unable to allocate|timed out|colab_proxy_error|502)/i.test(line)) {
            continue;
          }
          const clean = redactSensitiveText(line);
          if (seen.has(clean))
            continue;
          seen.add(clean);
          recentDiagnostics.push(classifyColabError(clean, {
            source: "model_adapter",
            defaultLayer: "model_inference"
          }));
        }
      } catch {}
    }
    return {
      configured: true,
      adapterEnabled: true,
      serviceName,
      sessionName,
      configuredModel,
      gpuPreference,
      runtimeDetected,
      proxyState,
      lastEventTime,
      lastSummary,
      recentDiagnostics,
      note: "只读关联本地模型代理，不会修改模型配置或静默释放模型会话。"
    };
  }
}

// src/host/provider.ts
import { spawn } from "node:child_process";
import { accessSync, constants, existsSync as existsSync2, readFileSync as readFileSync2 } from "node:fs";
import os2 from "node:os";
import path2 from "node:path";
import { fileURLToPath } from "node:url";
var GPU_ALLOWLIST = new Set(["H100", "G4", "A100", "L4", "T4"]);
var TPU_ALLOWLIST = new Set(["V6E1", "V5E1"]);
var HIGH_MEM_ONLY = new Set(["H100", "G4", "L4", "V5E1", "V6E1"]);
var SESSION_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;
var TARGET_RE = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/;
function makeProbeTargetKey(accelerator, highMem) {
  const up = accelerator.trim().toUpperCase();
  return highMem && !HIGH_MEM_ONLY.has(up) ? `${up}:hm` : up;
}
function parseProbeTargetKey(rawKey) {
  const trimmed = rawKey.trim();
  if (!trimmed)
    return null;
  const [accPart, shapePart] = trimmed.split(":");
  const accelerator = (accPart ?? "").trim().toUpperCase();
  if (!GPU_ALLOWLIST.has(accelerator))
    return null;
  const wantHm = (shapePart ?? "").trim().toLowerCase() === "hm";
  const highMem = wantHm && !HIGH_MEM_ONLY.has(accelerator);
  return {
    accelerator,
    highMem,
    targetKey: makeProbeTargetKey(accelerator, highMem)
  };
}
function validateSessionName(raw) {
  const trimmed = raw.trim();
  if (!SESSION_NAME_RE.test(trimmed)) {
    throw new Error("会话名仅支持字母、数字、点、下划线与短横线（1–64 个字符）");
  }
  return trimmed;
}
function validateTarget(raw) {
  const trimmed = raw.trim();
  if (!TARGET_RE.test(trimmed)) {
    throw new Error("无效的 Runtime 标识或 Endpoint");
  }
  return trimmed;
}
function normalizeCreateRequest(req) {
  const accel = String(req.accelerator ?? "").trim().toUpperCase();
  let variant;
  if (accel === "CPU" || accel === "NONE") {
    variant = "CPU";
  } else if (GPU_ALLOWLIST.has(accel)) {
    variant = "GPU";
  } else if (TPU_ALLOWLIST.has(accel)) {
    variant = "TPU";
  } else {
    throw new Error(`不支持的计算资源类型: ${accel || "(空)"}`);
  }
  if (req.variant && req.variant !== variant) {
    throw new Error(`硬件 ${accel} 与类型 ${req.variant} 不匹配`);
  }
  const highMem = Boolean(req.highMem) && !HIGH_MEM_ONLY.has(accel);
  const suffix = Math.random().toString(16).slice(2, 6);
  const sessionName = req.sessionName && req.sessionName.trim().length > 0 ? validateSessionName(req.sessionName) : `dsh-cm-${accel.toLowerCase()}-${suffix}`;
  return {
    accelerator: accel === "NONE" ? "CPU" : accel,
    variant,
    highMem,
    sessionName
  };
}
function isExecutableFile(candidate) {
  try {
    accessSync(candidate, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}
function resolveColabBinary(configured) {
  const home = os2.homedir();
  const ext = process.platform === "win32" ? ".exe" : "";
  const candidates = [
    configured,
    process.env.DSH_COLAB_BIN,
    path2.join(home, ".local", "bin", `colab${ext}`),
    path2.join(home, ".local", "share", "uv", "tools", "google-colab-cli", "bin", `colab${ext}`),
    "/opt/homebrew/bin/colab",
    "/usr/local/bin/colab"
  ].filter((x) => typeof x === "string" && x.trim().length > 0);
  for (const candidate of candidates) {
    if (isExecutableFile(candidate))
      return candidate;
  }
  return null;
}
function resolveColabPython(colabBin, configured) {
  if (configured && isExecutableFile(configured))
    return configured;
  if (process.env.DSH_COLAB_PYTHON && isExecutableFile(process.env.DSH_COLAB_PYTHON)) {
    return process.env.DSH_COLAB_PYTHON;
  }
  if (colabBin && path2.isAbsolute(colabBin) && existsSync2(colabBin)) {
    try {
      const firstLine = readFileSync2(colabBin, "utf8").split(/\r?\n/, 1)[0] ?? "";
      if (firstLine.startsWith("#!")) {
        const shebang = firstLine.slice(2).trim().split(/\s+/);
        if (shebang[0] && isExecutableFile(shebang[0]) && !shebang[0].endsWith("/env")) {
          return shebang[0];
        }
      }
    } catch {}
  }
  const home = os2.homedir();
  const uvPython = path2.join(home, ".local", "share", "uv", "tools", "google-colab-cli", "bin", "python");
  if (isExecutableFile(uvPython))
    return uvPython;
  return null;
}
function defaultBridgeScriptPath() {
  const here = path2.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path2.resolve(here, "..", "scripts", "colab_bridge.py"),
    path2.resolve(here, "..", "..", "scripts", "colab_bridge.py")
  ];
  for (const c of candidates) {
    if (existsSync2(c))
      return c;
  }
  return candidates[0];
}

class ColabCliProvider {
  colabBin;
  colabPython;
  bridgeScriptPath;
  commandTimeoutMs;
  createTimeoutMs;
  children = new Set;
  disposed = false;
  constructor(options = {}) {
    this.colabBin = resolveColabBinary(options.colabBin);
    this.colabPython = resolveColabPython(this.colabBin, options.colabPython);
    this.bridgeScriptPath = options.bridgeScriptPath ?? defaultBridgeScriptPath();
    this.commandTimeoutMs = options.commandTimeoutMs ?? 30000;
    this.createTimeoutMs = options.createTimeoutMs ?? 55000;
  }
  getCapabilities() {
    const installed = Boolean(this.colabBin && this.colabPython);
    return {
      providerId: "google-colab-cli",
      isMock: false,
      auth: {
        level: installed ? "supported" : "unsupported",
        reason: installed ? "官方 google-colab-cli OAuth2（系统 Keychain）或 ADC 认证" : "本机尚未检测到 google-colab-cli，请按引导安装或使用手动估算模式"
      },
      accountEntitlements: {
        level: "partial",
        reason: "可获取已授权邮箱与 Scope；消费级接口不返回套餐名称、月度发放额与 90 天单笔到期日"
      },
      quotaBalance: {
        level: installed ? "supported" : "unsupported",
        reason: "通过官方 /tun/m/ccu-info 实时获取剩余 Compute Units 与当前消耗速率"
      },
      eligibleAccelerators: {
        level: installed ? "supported" : "unsupported",
        reason: "通过官方 /tun/m/ccu-info 实时获取账户有资格申请的 GPU/TPU 列表"
      },
      liveGpuInventory: {
        level: "unsupported",
        reason: "Google Colab 官方未提供实时 GPU 库存查询接口；实际分配以官方申请结果为准"
      },
      listRuntimes: {
        level: installed ? "supported" : "unsupported",
        reason: "通过官方 /tun/m/assignments 同步当前账户活跃 Runtime 列表"
      },
      createRuntime: {
        level: installed ? "supported" : "unsupported",
        reason: "通过官方 `colab new` 创建指定 GPU/TPU/CPU 运行时"
      },
      connectRuntime: {
        level: installed ? "supported" : "unsupported",
        reason: "附着至已有活跃 Runtime 并支持通过官方 `colab url` 在 DSH 内置浏览器打开"
      },
      disconnectRuntime: {
        level: "supported",
        reason: "仅断开本插件客户端附着状态，不终止云端 VM"
      },
      terminateRuntime: {
        level: installed ? "supported" : "unsupported",
        reason: "通过官方 `colab stop` 终止云端 Runtime 并释放计算资源"
      },
      gpuMetrics: {
        level: installed ? "partial" : "unsupported",
        reason: "仅对用户选中的 IDLE 受管 Runtime 执行轻量只读采样，BUSY 或外部会话跳过采样以防干扰"
      }
    };
  }
  dispose() {
    this.disposed = true;
    for (const child of this.children) {
      try {
        child.kill("SIGTERM");
      } catch {}
    }
    this.children.clear();
  }
  runProcess(bin, args, timeoutMs, signal, extraEnv = {}) {
    if (this.disposed) {
      return Promise.reject(new Error("Provider disposed"));
    }
    return new Promise((resolve, reject) => {
      const child = spawn(bin, args, {
        shell: false,
        stdio: ["ignore", "pipe", "pipe"],
        env: {
          ...process.env,
          PYTHONUNBUFFERED: "1",
          NO_COLOR: "1",
          ...extraEnv
        }
      });
      this.children.add(child);
      let stdout = "";
      let stderr = "";
      let settled = false;
      const cleanup = () => {
        this.children.delete(child);
        if (timer)
          clearTimeout(timer);
        if (signal)
          signal.removeEventListener("abort", onAbort);
      };
      const onAbort = () => {
        if (settled)
          return;
        settled = true;
        try {
          child.kill("SIGTERM");
        } catch {}
        cleanup();
        reject(new Error("Request aborted"));
      };
      if (signal) {
        if (signal.aborted) {
          onAbort();
          return;
        }
        signal.addEventListener("abort", onAbort, { once: true });
      }
      const timer = timeoutMs > 0 ? setTimeout(() => {
        if (settled)
          return;
        settled = true;
        try {
          child.kill("SIGTERM");
        } catch {}
        cleanup();
        reject(new Error(`Connection timeout after ${Math.round(timeoutMs / 1000)}s`));
      }, timeoutMs) : null;
      child.stdout.on("data", (c) => {
        stdout += c.toString("utf8");
      });
      child.stderr.on("data", (c) => {
        stderr += c.toString("utf8");
      });
      child.once("error", (err) => {
        if (settled)
          return;
        settled = true;
        cleanup();
        reject(new Error(`ENOENT: 无法启动 ${path2.basename(bin)}: ${err.message}`));
      });
      child.once("exit", (code) => {
        if (settled)
          return;
        settled = true;
        cleanup();
        resolve({ code: code ?? 1, stdout, stderr });
      });
    });
  }
  async runBridge(args, authProvider, signal) {
    if (!this.colabPython) {
      throw new Error("ENOENT: 无法定位 google-colab-cli 的 Python 运行环境");
    }
    const res = await this.runProcess(this.colabPython, [this.bridgeScriptPath, "--auth", authProvider, ...args], this.commandTimeoutMs, signal);
    const raw = res.stdout.trim();
    let parsed = null;
    if (raw) {
      const lastLine = raw.split(/\r?\n/).pop() ?? raw;
      try {
        parsed = JSON.parse(lastLine);
      } catch {
        parsed = null;
      }
    }
    if (parsed && parsed.ok === true && parsed.data !== undefined) {
      return parsed.data;
    }
    const detail = parsed?.error?.message || redactSensitiveText(res.stderr || res.stdout) || `Bridge exit ${res.code}`;
    throw new Error(redactSensitiveText(detail));
  }
  async fetchSnapshot(options) {
    if (!this.colabBin || !this.colabPython) {
      return {
        fetchedAt: new Date().toISOString(),
        cliInstalled: false,
        cliVersion: null,
        apiMode: "tunnel",
        account: {
          authenticated: false,
          authState: "UNAUTHENTICATED",
          authProvider: options.authProvider,
          error: "ENOENT: google-colab-cli 未安装"
        },
        ccu: null,
        sessions: [],
        missingRequiredScopes: ["https://www.googleapis.com/auth/colaboratory", "https://www.googleapis.com/auth/userinfo.email"]
      };
    }
    const args = options.includeAccount ? ["overview", "--include-account"] : ["overview"];
    const data = await this.runBridge(args, options.authProvider, options.signal);
    const scopes = Array.isArray(data.account.scopes) ? data.account.scopes : [];
    const required = [
      "https://www.googleapis.com/auth/colaboratory",
      "https://www.googleapis.com/auth/userinfo.email"
    ];
    const missing = data.account.authenticated && scopes.length > 0 ? required.filter((s) => !scopes.includes(s)) : [];
    return {
      fetchedAt: data.fetchedAt,
      cliInstalled: true,
      cliVersion: data.cliVersion,
      apiMode: data.apiMode,
      account: data.account,
      ccu: data.ccu,
      sessions: data.activeSessions,
      missingRequiredScopes: missing
    };
  }
  async listRuntimes(options) {
    const data = await this.runBridge(["sessions"], options.authProvider, options.signal);
    return { fetchedAt: data.fetchedAt, sessions: data.activeSessions };
  }
  async createRuntime(req, options) {
    if (!this.colabBin) {
      throw new Error("ENOENT: 无法启动 colab，请先安装 google-colab-cli");
    }
    const args = ["--auth", options.authProvider, "--no-public-api", "new", "-s", req.sessionName];
    if (req.variant === "GPU") {
      args.push("--gpu", req.accelerator);
    } else if (req.variant === "TPU") {
      args.push("--tpu", req.accelerator);
    }
    if (req.highMem) {
      args.push("--high-mem");
    }
    const res = await this.runProcess(this.colabBin, args, this.createTimeoutMs, options.signal, {
      COLAB_CLI_ASSIGN_RETRIES: "0",
      COLAB_CLI_REQUEST_TIMEOUT: "45"
    });
    if (res.code !== 0) {
      throw new Error(redactSensitiveText(res.stderr || res.stdout) || `colab new 退出码 ${res.code}`);
    }
    return { sessionName: req.sessionName, accelerator: req.accelerator };
  }
  async probeAcceleratorCapacity(req, options) {
    const targetKey = makeProbeTargetKey(req.accelerator, req.highMem);
    const checkedAt = new Date().toISOString();
    if (!this.colabBin) {
      return {
        targetKey,
        accelerator: req.accelerator,
        highMem: req.highMem,
        status: "error",
        checkedAt,
        httpStatus: null,
        summary: "未检测到 google-colab-cli",
        source: "probe"
      };
    }
    const args = ["--auth", options.authProvider, "--no-public-api", "new", "-s", req.sessionName];
    if (req.variant === "GPU") {
      args.push("--gpu", req.accelerator);
    } else if (req.variant === "TPU") {
      args.push("--tpu", req.accelerator);
    }
    if (req.highMem) {
      args.push("--high-mem");
    }
    const res = await this.runProcess(this.colabBin, args, 50000, options.signal, {
      COLAB_CLI_ASSIGN_RETRIES: "0",
      COLAB_CLI_REQUEST_TIMEOUT: "40"
    });
    if (res.code === 0) {
      let releaseWarning = "";
      for (let attempt = 0;attempt < 2; attempt++) {
        try {
          await this.terminateRuntime(req.sessionName, { authProvider: options.authProvider });
          releaseWarning = "";
          break;
        } catch (err) {
          releaseWarning = redactSensitiveText(err instanceof Error ? err.message : String(err));
        }
      }
      if (releaseWarning) {
        return {
          targetKey,
          accelerator: req.accelerator,
          highMem: req.highMem,
          status: "available",
          checkedAt: new Date().toISOString(),
          httpStatus: 200,
          summary: `实测有资源（自动释放探测实例失败，请立即在会话页检查并释放 ${req.sessionName}）`,
          source: "probe"
        };
      }
      return {
        targetKey,
        accelerator: req.accelerator,
        highMem: req.highMem,
        status: "available",
        checkedAt: new Date().toISOString(),
        httpStatus: 200,
        summary: "实测有资源（探测实例已自动释放）",
        source: "probe"
      };
    }
    const detail = redactSensitiveText(res.stderr || res.stdout) || `colab new 退出码 ${res.code}`;
    const diag = classifyColabError(detail, { defaultLayer: "runtime_allocation" });
    const isNoCapacity = diag.code === "GPU_ALLOCATION_SERVICE_UNAVAILABLE" || diag.code === "GPU_ALLOCATION_REFUSED" || diag.code === "CONNECTION_TIMEOUT";
    if (isNoCapacity) {
      return {
        targetKey,
        accelerator: req.accelerator,
        highMem: req.highMem,
        status: "no_capacity",
        checkedAt: new Date().toISOString(),
        httpStatus: diag.httpStatus ?? null,
        summary: diag.httpStatus ? `实测无容量 (HTTP ${diag.httpStatus})` : "实测无容量（分配超时）",
        source: "probe"
      };
    }
    return {
      targetKey,
      accelerator: req.accelerator,
      highMem: req.highMem,
      status: "error",
      checkedAt: new Date().toISOString(),
      httpStatus: diag.httpStatus ?? null,
      summary: diag.title,
      source: "probe"
    };
  }
  async terminateRuntime(target, options) {
    if (!this.colabBin) {
      throw new Error("ENOENT: 无法启动 colab，请先安装 google-colab-cli");
    }
    const safeTarget = validateTarget(target);
    const args = ["--auth", options.authProvider, "--no-public-api", "stop", "-s", safeTarget];
    const res = await this.runProcess(this.colabBin, args, this.commandTimeoutMs, options.signal);
    if (res.code !== 0) {
      throw new Error(redactSensitiveText(res.stderr || res.stdout) || `colab stop 退出码 ${res.code}`);
    }
  }
  async restartKernel(sessionName, options) {
    if (!this.colabBin) {
      throw new Error("ENOENT: 无法启动 colab，请先安装 google-colab-cli");
    }
    const safeName = validateSessionName(sessionName);
    const args = ["--auth", options.authProvider, "--no-public-api", "restart-kernel", "-s", safeName];
    const res = await this.runProcess(this.colabBin, args, this.commandTimeoutMs, options.signal);
    if (res.code !== 0) {
      throw new Error(redactSensitiveText(res.stderr || res.stdout) || `colab restart-kernel 退出码 ${res.code}`);
    }
  }
  async getMetrics(sessionName, options) {
    const safeName = validateSessionName(sessionName);
    const raw = await this.runBridge(["metrics", "--session", safeName], options.authProvider, options.signal);
    return {
      ...raw,
      provenance: raw.available ? "runtime_sampled" : "unavailable"
    };
  }
  async startAuthLogin(options) {
    if (!this.colabBin) {
      throw new Error("ENOENT: 未检测到 google-colab-cli，请先安装 `uv tool install google-colab-cli`");
    }
    if (options.authProvider === "adc") {
      return {
        started: false,
        message: "ADC 模式请在终端执行 `gcloud auth application-default login --scopes=openid,https://www.googleapis.com/auth/cloud-platform,https://www.googleapis.com/auth/userinfo.email,https://www.googleapis.com/auth/colaboratory` 完成授权，然后点击刷新。"
      };
    }
    const child = spawn(this.colabBin, ["--auth", "oauth2", "sessions"], {
      shell: false,
      stdio: "ignore",
      detached: true
    });
    child.unref();
    return {
      started: true,
      message: "已启动官方 Google OAuth2 授权流程，请在弹出的系统浏览器中完成登录，完成后返回点击「刷新」。"
    };
  }
  async signOut(options) {
    if (options.authProvider === "adc") {
      return { cleared: false };
    }
    return this.runBridge(["logout"], "oauth2", options.signal);
  }
}

class MockColabProvider {
  scenario;
  balanceCu;
  sessions;
  email;
  constructor(scenario = "healthy") {
    this.scenario = scenario;
    this.balanceCu = 500;
    this.sessions = [];
    this.email = "mock.developer@example.com";
    this.setScenario(scenario);
  }
  getScenario() {
    return this.scenario;
  }
  setScenario(scenario) {
    this.scenario = scenario;
    this.email = "mock.developer@example.com";
    this.sessions = [];
    this.balanceCu = 520.5;
    if (scenario === "zero_balance") {
      this.balanceCu = 0;
    } else if (scenario === "connected_gpu") {
      this.sessions = [
        {
          name: "dsh-cm-l4-demo",
          isOrphan: false,
          endpoint: "m-s-mock-l4-001",
          accelerator: "L4",
          hardwareLabel: "L4",
          variant: "GPU",
          shape: "High-RAM",
          supportsHighMemChoice: false,
          colabWebUrl: "https://colab.research.google.com/notebooks/empty.ipynb",
          kernelStatus: "IDLE",
          startedAt: new Date(Date.now() - 24 * 60 * 1000).toISOString()
        }
      ];
    } else if (scenario === "multi_runtime") {
      this.sessions = [
        {
          name: "dsh-cm-a100-01",
          isOrphan: false,
          endpoint: "m-s-mock-a100-01",
          accelerator: "A100",
          hardwareLabel: "A100",
          variant: "GPU",
          shape: "High-RAM",
          supportsHighMemChoice: true,
          colabWebUrl: "https://colab.research.google.com/notebooks/empty.ipynb",
          kernelStatus: "IDLE",
          startedAt: new Date(Date.now() - 95 * 60 * 1000).toISOString()
        },
        {
          name: "dsh-qwen4",
          isOrphan: false,
          endpoint: "m-s-mock-g4-ext",
          accelerator: "G4",
          hardwareLabel: "G4",
          variant: "GPU",
          shape: "Standard",
          supportsHighMemChoice: true,
          colabWebUrl: "https://colab.research.google.com/notebooks/empty.ipynb",
          kernelStatus: "BUSY (llama-server)",
          startedAt: new Date(Date.now() - 40 * 60 * 1000).toISOString()
        }
      ];
    }
  }
  getCapabilities() {
    const unsupported = this.scenario === "unsupported_capability";
    return {
      providerId: `mock:${this.scenario}`,
      isMock: true,
      auth: { level: "supported", reason: "Mock test authentication" },
      accountEntitlements: { level: "partial", reason: "Mock account snapshot" },
      quotaBalance: { level: unsupported ? "unsupported" : "supported", reason: unsupported ? "Mock unsupported capability" : "Mock CCU balance" },
      eligibleAccelerators: { level: unsupported ? "unsupported" : "supported", reason: "Mock eligible accelerators" },
      liveGpuInventory: { level: "unsupported", reason: "Google Colab does not expose real-time GPU inventory" },
      listRuntimes: { level: "supported", reason: "Mock active sessions" },
      createRuntime: { level: unsupported ? "unsupported" : "supported", reason: unsupported ? "UnsupportedCapability: Mock disabled create" : "Mock create runtime" },
      connectRuntime: { level: "supported", reason: "Mock connect runtime" },
      disconnectRuntime: { level: "supported", reason: "Mock disconnect client" },
      terminateRuntime: { level: unsupported ? "unsupported" : "supported", reason: "Mock terminate runtime" },
      gpuMetrics: { level: unsupported ? "unsupported" : "supported", reason: "Mock runtime telemetry" }
    };
  }
  async fetchSnapshot() {
    if (this.scenario === "network_error") {
      throw new Error("ENOTFOUND: Failed to establish a new connection to colab.research.google.com");
    }
    if (this.scenario === "bootstrap_502") {
      throw new Error('502: {"message":"Colab bootstrap failed (exit 1): RuntimeError(\\"Connection was lost.\\")","type":"colab_proxy_error"}');
    }
    if (this.scenario === "auth_expired") {
      return {
        fetchedAt: new Date().toISOString(),
        cliInstalled: true,
        cliVersion: "0.8.1-mock",
        apiMode: "mock",
        account: {
          authenticated: false,
          authState: "EXPIRED",
          authProvider: "oauth2",
          error: "HTTP 401: Token has been expired or revoked"
        },
        ccu: null,
        sessions: [],
        missingRequiredScopes: ["https://www.googleapis.com/auth/colaboratory"]
      };
    }
    const ccu = this.scenario === "incomplete_data" ? { currentBalance: 320 } : {
      currentBalance: this.balanceCu,
      consumptionRateHourly: this.sessions.length === 0 ? 0 : this.sessions.length * 6.8,
      assignmentsCount: this.sessions.length,
      eligibleGpus: this.scenario === "no_gpus" ? [] : ["H100", "G4", "A100", "L4", "T4"],
      eligibleTpus: this.scenario === "no_gpus" ? [] : ["V6E1", "V5E1"]
    };
    return {
      fetchedAt: new Date().toISOString(),
      cliInstalled: true,
      cliVersion: "0.8.1-mock",
      apiMode: "mock",
      account: {
        authenticated: true,
        authState: "AUTHENTICATED",
        authProvider: "oauth2",
        email: this.email,
        scopes: [
          "https://www.googleapis.com/auth/colaboratory",
          "https://www.googleapis.com/auth/userinfo.email"
        ],
        expiresInSeconds: 3200
      },
      ccu,
      sessions: structuredClone(this.sessions),
      missingRequiredScopes: []
    };
  }
  async listRuntimes() {
    if (this.scenario === "network_error") {
      throw new Error("ENOTFOUND: Network unreachable");
    }
    return { fetchedAt: new Date().toISOString(), sessions: structuredClone(this.sessions) };
  }
  async createRuntime(req) {
    if (this.scenario === "unsupported_capability") {
      throw new Error("UnsupportedCapability: 当前测试模式不支持创建 Runtime");
    }
    if (this.scenario === "zero_balance") {
      throw new Error("Insufficient compute units: balance is zero");
    }
    if (this.scenario === "allocation_failed") {
      throw new Error("HTTP 412: Allocation refused (precondition failed). Too many active sessions or GPU capacity unavailable.");
    }
    const created = {
      name: req.sessionName,
      isOrphan: false,
      endpoint: `m-s-mock-${req.accelerator.toLowerCase()}-${Date.now().toString(36)}`,
      accelerator: req.accelerator === "CPU" ? "NONE" : req.accelerator,
      hardwareLabel: req.accelerator,
      variant: req.variant === "CPU" ? "DEFAULT" : req.variant,
      shape: req.highMem || HIGH_MEM_ONLY.has(req.accelerator) ? "High-RAM" : "Standard",
      supportsHighMemChoice: !HIGH_MEM_ONLY.has(req.accelerator),
      colabWebUrl: "https://colab.research.google.com/notebooks/empty.ipynb",
      kernelStatus: "IDLE",
      startedAt: new Date().toISOString()
    };
    this.sessions.push(created);
    return { sessionName: req.sessionName, accelerator: req.accelerator };
  }
  async probeAcceleratorCapacity(req) {
    const targetKey = makeProbeTargetKey(req.accelerator, req.highMem);
    const checkedAt = new Date().toISOString();
    if (this.scenario === "allocation_failed") {
      return {
        targetKey,
        accelerator: req.accelerator,
        highMem: req.highMem,
        status: "no_capacity",
        checkedAt,
        httpStatus: 412,
        summary: "实测无容量 (HTTP 412)",
        source: "probe"
      };
    }
    if (this.scenario === "zero_balance") {
      return {
        targetKey,
        accelerator: req.accelerator,
        highMem: req.highMem,
        status: "error",
        checkedAt,
        httpStatus: null,
        summary: "Compute Units 额度不足",
        source: "probe"
      };
    }
    if (this.scenario === "unsupported_capability") {
      return {
        targetKey,
        accelerator: req.accelerator,
        highMem: req.highMem,
        status: "error",
        checkedAt,
        httpStatus: null,
        summary: "当前 Provider 不支持检测",
        source: "probe"
      };
    }
    if (this.scenario === "network_error") {
      return {
        targetKey,
        accelerator: req.accelerator,
        highMem: req.highMem,
        status: "error",
        checkedAt,
        httpStatus: null,
        summary: "网络连接或 DNS 解析失败",
        source: "probe"
      };
    }
    return {
      targetKey,
      accelerator: req.accelerator,
      highMem: req.highMem,
      status: "available",
      checkedAt,
      httpStatus: 200,
      summary: "实测有资源（探测实例已自动释放）",
      source: "probe"
    };
  }
  async terminateRuntime(target) {
    if (this.scenario === "unsupported_capability") {
      throw new Error("UnsupportedCapability: 当前测试模式不支持释放 Runtime");
    }
    const before = this.sessions.length;
    this.sessions = this.sessions.filter((s) => s.name !== target && s.endpoint !== target);
    if (this.sessions.length === before && this.scenario === "runtime_reclaimed") {
      throw new Error("HTTP 404: Session not found (runtime reclaimed)");
    }
  }
  async restartKernel(sessionName) {
    const found = this.sessions.find((s) => s.name === sessionName);
    if (!found)
      throw new Error(`HTTP 404: Session '${sessionName}' not found`);
  }
  async getMetrics(sessionName) {
    if (this.scenario === "unsupported_capability") {
      return {
        target: sessionName,
        sampledAt: new Date().toISOString(),
        provenance: "unavailable",
        available: false,
        unavailableReason: "UnsupportedCapability: Mock 场景未启用监控",
        connectionHealthy: false
      };
    }
    if (this.scenario === "runtime_reclaimed") {
      throw new Error("HTTP 404: Session not found (runtime reclaimed)");
    }
    const found = this.sessions.find((s) => s.name === sessionName);
    if (!found) {
      return {
        target: sessionName,
        sampledAt: new Date().toISOString(),
        provenance: "unavailable",
        available: false,
        unavailableReason: "会话不存在",
        connectionHealthy: false
      };
    }
    return {
      target: sessionName,
      sampledAt: new Date().toISOString(),
      provenance: "runtime_sampled",
      available: true,
      gpuModel: `NVIDIA ${found.hardwareLabel} (Mock)`,
      gpuUtilizationPercent: 34,
      vramTotalMb: found.hardwareLabel === "A100" ? 40960 : 24576,
      vramUsedMb: 9216,
      vramFreeMb: found.hardwareLabel === "A100" ? 31744 : 15360,
      temperatureC: 54,
      powerWatts: 112.4,
      cpuUtilizationPercent: 18.5,
      systemRamTotalMb: 52428,
      systemRamUsedMb: 8420,
      diskTotalGb: 112.6,
      diskUsedGb: 31.4,
      runtimeUptimeSeconds: 1840,
      networkLatencyMs: 142,
      connectionHealthy: true
    };
  }
  async startAuthLogin() {
    this.setScenario("healthy");
    return { started: true, message: "Mock 授权已恢复为已登录状态。" };
  }
  async signOut() {
    this.setScenario("auth_expired");
    return { cleared: true };
  }
  dispose() {
    this.sessions = [];
  }
}

// src/host/settings-store.ts
import { existsSync as existsSync3, mkdirSync, readFileSync as readFileSync3, writeFileSync } from "node:fs";
import os3 from "node:os";
import path3 from "node:path";
var DEFAULT_PROBE_TARGETS = ["G4", "A100:hm", "A100"];
function sanitizeProbeTargets(raw) {
  if (!Array.isArray(raw))
    return [...DEFAULT_PROBE_TARGETS];
  const seen = new Set;
  const out = [];
  for (const item of raw) {
    if (typeof item !== "string")
      continue;
    const parsed = parseProbeTargetKey(item);
    if (!parsed || seen.has(parsed.targetKey))
      continue;
    seen.add(parsed.targetKey);
    out.push(parsed.targetKey);
  }
  return out.length > 0 ? out : [...DEFAULT_PROBE_TARGETS];
}
function sanitizeProbeSettings(raw, fallback) {
  const intervalRaw = typeof raw?.intervalMinutes === "number" && Number.isFinite(raw.intervalMinutes) ? raw.intervalMinutes : fallback.intervalMinutes;
  const intervalMinutes = Math.max(10, Math.min(120, Math.round(intervalRaw)));
  const targets = raw?.targets !== undefined ? sanitizeProbeTargets(raw.targets) : [...fallback.targets];
  return {
    enabled: typeof raw?.enabled === "boolean" ? raw.enabled : fallback.enabled,
    intervalMinutes,
    targets
  };
}
var DEFAULT_SETTINGS = {
  defaultGpuPreference: ["L4", "T4", "A100", "G4", "H100"],
  refreshIntervalSeconds: 0,
  showStatusBar: true,
  lowBalanceThresholdCu: 50,
  lowHoursThreshold: 5,
  notifyConnectionError: true,
  language: "auto",
  authProvider: "oauth2",
  enableLocalModelAdapter: true,
  localModelConfigPath: "",
  manualEstimate: {
    enabled: false,
    subscriptionLabel: "",
    balanceCu: null,
    cycleGrantCu: null,
    cycleUsedCu: null,
    customRatesCuPerHour: {}
  },
  availabilityProbe: {
    enabled: false,
    intervalMinutes: 15,
    targets: [...DEFAULT_PROBE_TARGETS]
  }
};
var MAX_DIAGNOSTICS = 50;
function resolvePluginDataDir(customDir) {
  if (customDir && customDir.trim().length > 0)
    return customDir;
  const dshHome = process.env.DSH_HOME && process.env.DSH_HOME.trim().length > 0 ? process.env.DSH_HOME : path3.join(os3.homedir(), ".dsh");
  return path3.join(dshHome, "storages", "dsh-colab-manager");
}

class PluginStateStore {
  filePath;
  state;
  constructor(dataDir) {
    const dir = resolvePluginDataDir(dataDir);
    this.filePath = path3.join(dir, "state.json");
    this.state = this.load();
  }
  createEmpty() {
    return {
      schemaVersion: 1,
      settings: structuredClone(DEFAULT_SETTINGS),
      lastAccountKey: null,
      pluginCreatedSessions: {},
      attachedByAccount: {},
      probeResultsByAccount: {},
      diagnostics: []
    };
  }
  load() {
    if (!existsSync3(this.filePath))
      return this.createEmpty();
    try {
      const parsed = JSON.parse(readFileSync3(this.filePath, "utf8"));
      const mergedSettings = {
        ...DEFAULT_SETTINGS,
        ...parsed.settings ?? {},
        manualEstimate: {
          ...DEFAULT_SETTINGS.manualEstimate,
          ...parsed.settings?.manualEstimate ?? {},
          customRatesCuPerHour: {
            ...parsed.settings?.manualEstimate?.customRatesCuPerHour ?? {}
          }
        },
        availabilityProbe: sanitizeProbeSettings(parsed.settings?.availabilityProbe, DEFAULT_SETTINGS.availabilityProbe)
      };
      return {
        schemaVersion: 1,
        settings: mergedSettings,
        lastAccountKey: typeof parsed.lastAccountKey === "string" ? parsed.lastAccountKey : null,
        pluginCreatedSessions: parsed.pluginCreatedSessions && typeof parsed.pluginCreatedSessions === "object" ? parsed.pluginCreatedSessions : {},
        attachedByAccount: parsed.attachedByAccount && typeof parsed.attachedByAccount === "object" ? parsed.attachedByAccount : {},
        probeResultsByAccount: parsed.probeResultsByAccount && typeof parsed.probeResultsByAccount === "object" ? parsed.probeResultsByAccount : {},
        diagnostics: Array.isArray(parsed.diagnostics) ? parsed.diagnostics.slice(-MAX_DIAGNOSTICS) : []
      };
    } catch {
      return this.createEmpty();
    }
  }
  save() {
    try {
      mkdirSync(path3.dirname(this.filePath), { recursive: true, mode: 448 });
      writeFileSync(this.filePath, JSON.stringify(this.state, null, 2), { encoding: "utf8", mode: 384 });
    } catch {}
  }
  getSettings() {
    return structuredClone(this.state.settings);
  }
  updateSettings(patch) {
    const current = this.state.settings;
    const nextManual = patch.manualEstimate ? {
      ...current.manualEstimate,
      ...patch.manualEstimate,
      customRatesCuPerHour: {
        ...current.manualEstimate.customRatesCuPerHour,
        ...patch.manualEstimate.customRatesCuPerHour ?? {}
      }
    } : current.manualEstimate;
    const refresh = typeof patch.refreshIntervalSeconds === "number" && Number.isFinite(patch.refreshIntervalSeconds) ? Math.max(0, Math.min(3600, Math.round(patch.refreshIntervalSeconds))) : current.refreshIntervalSeconds;
    this.state.settings = {
      ...current,
      ...patch,
      refreshIntervalSeconds: refresh,
      manualEstimate: nextManual,
      availabilityProbe: patch.availabilityProbe ? sanitizeProbeSettings(patch.availabilityProbe, current.availabilityProbe) : current.availabilityProbe
    };
    this.save();
    return this.getSettings();
  }
  resetSettings() {
    this.state.settings = structuredClone(DEFAULT_SETTINGS);
    this.save();
    return this.getSettings();
  }
  syncActiveAccount(accountKey) {
    const switched = this.state.lastAccountKey !== null && accountKey !== this.state.lastAccountKey;
    this.state.lastAccountKey = accountKey;
    if (switched) {
      this.state.diagnostics = [];
    }
    this.save();
    return switched;
  }
  markPluginCreated(sessionName, accelerator) {
    this.state.pluginCreatedSessions[sessionName] = {
      createdAt: new Date().toISOString(),
      accelerator
    };
    this.save();
  }
  unmarkPluginCreated(sessionName) {
    delete this.state.pluginCreatedSessions[sessionName];
    this.save();
  }
  isPluginCreated(sessionName) {
    if (!sessionName)
      return false;
    return Object.prototype.hasOwnProperty.call(this.state.pluginCreatedSessions, sessionName);
  }
  getPluginCreatedAt(sessionName) {
    if (!sessionName)
      return null;
    return this.state.pluginCreatedSessions[sessionName]?.createdAt ?? null;
  }
  getAttachedRuntime(accountKey) {
    return this.state.attachedByAccount[accountKey] ?? null;
  }
  setAttachedRuntime(accountKey, record) {
    this.state.attachedByAccount[accountKey] = record;
    this.save();
  }
  clearAccountCache(accountKey) {
    if (accountKey) {
      delete this.state.attachedByAccount[accountKey];
      delete this.state.probeResultsByAccount[accountKey];
    } else {
      this.state.attachedByAccount = {};
      this.state.probeResultsByAccount = {};
    }
    this.save();
  }
  getProbeResults(accountKey) {
    const bucket = this.state.probeResultsByAccount[accountKey];
    return bucket ? structuredClone(bucket) : {};
  }
  setProbeResult(accountKey, record) {
    const current = this.state.probeResultsByAccount[accountKey] ?? {};
    this.state.probeResultsByAccount[accountKey] = {
      ...current,
      [record.targetKey]: record
    };
    this.save();
  }
  clearProbeResults(accountKey) {
    if (accountKey) {
      delete this.state.probeResultsByAccount[accountKey];
    } else {
      this.state.probeResultsByAccount = {};
    }
    this.save();
  }
  appendDiagnostic(error) {
    this.state.diagnostics.push(error);
    if (this.state.diagnostics.length > MAX_DIAGNOSTICS) {
      this.state.diagnostics = this.state.diagnostics.slice(-MAX_DIAGNOSTICS);
    }
    this.save();
  }
  getDiagnostics() {
    return [...this.state.diagnostics].reverse();
  }
  clearDiagnostics() {
    this.state.diagnostics = [];
    this.save();
  }
}

// src/host/manager.ts
var PLUGIN_VERSION = "0.2.0";
var OFFICIAL_LINKS = {
  colabHome: "https://colab.research.google.com/",
  manageSessions: "https://colab.research.google.com/#scrollTo=manage-sessions",
  tos: "https://research.google.com/colaboratory/tos_v3.html",
  faq: "https://research.google.com/colaboratory/faq.html",
  googleAiPlans: "https://one.google.com/about/google-ai-plans/"
};
var WHOAMI_CACHE_TTL_MS = 5 * 60 * 1000;
var PROBE_TTL_MS = 30 * 60 * 1000;
var PROBE_INTER_TARGET_DELAY_MS = 1500;
var PROBE_STARTUP_DELAY_MS = 15000;
var DEFAULT_WAITLIST_INTERVAL_MINUTES = 5;
var DEFAULT_WAITLIST_AUTO_RELEASE_MINUTES = 20;
function createIdleWaitlistState() {
  return {
    status: "idle",
    targets: [],
    intervalMinutes: DEFAULT_WAITLIST_INTERVAL_MINUTES,
    autoReleaseMinutes: DEFAULT_WAITLIST_AUTO_RELEASE_MINUTES,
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
}
function formatShortTime(iso) {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime()))
    return "";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

class ColabManagerHost {
  liveProvider;
  mockProvider = null;
  allowMockMode;
  store;
  modelAdapter;
  busyOps = new Set;
  inflightOverview = null;
  lastWhoamiAt = 0;
  cachedEmail = null;
  cachedScopes = null;
  cachedExpiresIn = null;
  cachedAccountKey = null;
  runtimeState = "DISCONNECTED";
  lastError = null;
  lastOverviewCache = null;
  recentCapacityLimitedGpus = new Map;
  probeRunning = false;
  probeCurrentTarget = null;
  probeCompletedCount = 0;
  probeTotalCount = 0;
  probeLastCompletedAt = null;
  probeNextScheduledAt = null;
  probeLastError = null;
  probeAbortController = null;
  probeTimer = null;
  waitlistIntervalMsOverride;
  waitlistAutoReleaseMsOverride;
  waitlist = createIdleWaitlistState();
  waitlistTimer = null;
  waitlistAutoReleaseTimer = null;
  waitlistAbortController = null;
  waitlistGeneration = 0;
  disposed = false;
  constructor(options = {}) {
    this.liveProvider = options.provider ?? new ColabCliProvider(options);
    this.allowMockMode = Boolean(options.allowMockMode || process.env.DSH_COLAB_ALLOW_MOCK === "1");
    this.waitlistIntervalMsOverride = typeof options.waitlistIntervalMsOverride === "number" && Number.isFinite(options.waitlistIntervalMsOverride) && options.waitlistIntervalMsOverride >= 0 ? options.waitlistIntervalMsOverride : undefined;
    this.waitlistAutoReleaseMsOverride = typeof options.waitlistAutoReleaseMsOverride === "number" && Number.isFinite(options.waitlistAutoReleaseMsOverride) && options.waitlistAutoReleaseMsOverride >= 0 ? options.waitlistAutoReleaseMsOverride : undefined;
    if (options.initialMockScenario && this.allowMockMode) {
      this.mockProvider = new MockColabProvider(options.initialMockScenario);
    }
    this.store = new PluginStateStore(options.dataDir);
    this.modelAdapter = new LocalModelServiceAdapter;
    this.syncProbeScheduler();
  }
  activeAccountKey(fallback) {
    return fallback ?? this.cachedAccountKey ?? this.lastOverviewCache?.account.accountKey ?? "__anonymous__";
  }
  getFreshProbeResults(accountKey) {
    const raw = this.store.getProbeResults(accountKey);
    const now = Date.now();
    const fresh = {};
    for (const [k, rec] of Object.entries(raw)) {
      const ts = Date.parse(rec.checkedAt);
      if (Number.isFinite(ts) && now - ts < PROBE_TTL_MS) {
        fresh[k] = rec;
      }
    }
    return fresh;
  }
  buildProbeState(accountKey) {
    const key = this.activeAccountKey(accountKey);
    return {
      running: this.probeRunning,
      currentTarget: this.probeCurrentTarget,
      completedCount: this.probeCompletedCount,
      totalCount: this.probeTotalCount,
      lastCompletedAt: this.probeLastCompletedAt,
      nextScheduledAt: this.probeNextScheduledAt,
      lastError: this.probeLastError,
      results: this.getFreshProbeResults(key)
    };
  }
  clearProbeTimer() {
    if (this.probeTimer) {
      clearTimeout(this.probeTimer);
      this.probeTimer = null;
    }
    this.probeNextScheduledAt = null;
  }
  syncProbeScheduler(delayOverrideMs) {
    this.clearProbeTimer();
    if (this.disposed || this.isMockMode())
      return;
    const settings = this.store.getSettings();
    if (!settings.availabilityProbe.enabled)
      return;
    const intervalMs = Math.max(10, settings.availabilityProbe.intervalMinutes) * 60000;
    let delayMs = delayOverrideMs ?? intervalMs;
    if (delayOverrideMs === undefined) {
      const key = this.activeAccountKey();
      const fresh = this.getFreshProbeResults(key);
      const latestTs = Object.values(fresh).reduce((max, r) => {
        const ts = Date.parse(r.checkedAt);
        return Number.isFinite(ts) && ts > max ? ts : max;
      }, 0);
      if (latestTs === 0 || Date.now() - latestTs >= intervalMs) {
        delayMs = PROBE_STARTUP_DELAY_MS;
      } else {
        delayMs = Math.max(PROBE_STARTUP_DELAY_MS, intervalMs - (Date.now() - latestTs));
      }
    }
    this.probeNextScheduledAt = new Date(Date.now() + delayMs).toISOString();
    this.probeTimer = setTimeout(() => {
      this.probeTimer = null;
      this.runScheduledProbeTick();
    }, delayMs);
    if (typeof this.probeTimer === "object" && this.probeTimer !== null && "unref" in this.probeTimer) {
      this.probeTimer.unref();
    }
  }
  async runScheduledProbeTick() {
    if (this.disposed || this.isMockMode())
      return;
    const settings = this.store.getSettings();
    if (!settings.availabilityProbe.enabled)
      return;
    const intervalMs = Math.max(10, settings.availabilityProbe.intervalMinutes) * 60000;
    try {
      if (this.probeRunning || this.busyOps.size > 0)
        return;
      if (this.waitlist.status === "waiting" || this.waitlist.status === "probing" || this.waitlist.status === "claimed") {
        return;
      }
      const overview = await this.getOverview({ forceRefresh: true });
      if (overview.account.authState !== "AUTHENTICATED")
        return;
      if (overview.runtimes.length > 0)
        return;
      this.startAvailabilityProbe(settings.availabilityProbe.targets);
    } catch {} finally {
      if (!this.disposed && this.store.getSettings().availabilityProbe.enabled) {
        this.syncProbeScheduler(intervalMs);
      }
    }
  }
  normalizeProbeTargets(rawTargets) {
    const source = rawTargets && rawTargets.length > 0 ? rawTargets : this.store.getSettings().availabilityProbe.targets.length > 0 ? this.store.getSettings().availabilityProbe.targets : DEFAULT_PROBE_TARGETS;
    const seen = new Set;
    const list = [];
    for (const item of source) {
      const parsed = parseProbeTargetKey(item);
      if (!parsed || seen.has(parsed.targetKey))
        continue;
      seen.add(parsed.targetKey);
      list.push(parsed);
    }
    return list;
  }
  startAvailabilityProbe(rawTargets) {
    if (this.probeRunning) {
      return { started: false, state: this.buildProbeState() };
    }
    const targets = this.normalizeProbeTargets(rawTargets);
    if (targets.length === 0) {
      return { started: false, state: this.buildProbeState() };
    }
    const controller = new AbortController;
    this.probeAbortController = controller;
    this.probeRunning = true;
    this.probeCurrentTarget = targets[0].targetKey;
    this.probeCompletedCount = 0;
    this.probeTotalCount = targets.length;
    this.probeLastError = null;
    this.runAvailabilityProbeLoop(targets, controller);
    return { started: true, state: this.buildProbeState() };
  }
  async runAvailabilityProbeLoop(targets, controller) {
    const settings = this.store.getSettings();
    const accountKey = this.activeAccountKey();
    try {
      for (let i = 0;i < targets.length; i++) {
        if (controller.signal.aborted || this.disposed)
          break;
        const target = targets[i];
        this.probeCurrentTarget = target.targetKey;
        const suffix = Math.random().toString(16).slice(2, 6);
        const req = normalizeCreateRequest({
          accelerator: target.accelerator,
          variant: "GPU",
          highMem: target.highMem,
          sessionName: `dsh-cm-probe-${target.accelerator.toLowerCase()}-${suffix}`,
          confirmedCost: true
        });
        const rec = await this.activeProvider().probeAcceleratorCapacity(req, {
          authProvider: settings.authProvider,
          signal: controller.signal
        });
        this.store.setProbeResult(accountKey, rec);
        if (rec.status === "no_capacity") {
          this.recentCapacityLimitedGpus.set(rec.accelerator, Date.now());
        } else if (rec.status === "available") {
          this.recentCapacityLimitedGpus.delete(rec.accelerator);
        } else if (rec.status === "error") {
          this.probeLastError = rec.summary;
        }
        this.probeCompletedCount = i + 1;
        this.probeLastCompletedAt = rec.checkedAt;
        if (i < targets.length - 1 && !controller.signal.aborted && !this.disposed) {
          await new Promise((resolve) => {
            const delayMs = this.isMockMode() ? 0 : PROBE_INTER_TARGET_DELAY_MS;
            const t = setTimeout(resolve, delayMs);
            const onAbort = () => {
              clearTimeout(t);
              resolve();
            };
            controller.signal.addEventListener("abort", onAbort, { once: true });
          });
        }
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        const diag = classifyColabError(err, { defaultLayer: "runtime_allocation" });
        this.probeLastError = diag.title;
      }
    } finally {
      if (this.probeAbortController === controller) {
        this.probeAbortController = null;
      }
      this.probeRunning = false;
      this.probeCurrentTarget = null;
    }
  }
  stopAvailabilityProbe() {
    if (!this.probeRunning || !this.probeAbortController) {
      return { stopped: false, state: this.buildProbeState() };
    }
    this.probeAbortController.abort();
    this.probeRunning = false;
    this.probeCurrentTarget = null;
    return { stopped: true, state: this.buildProbeState() };
  }
  getAvailabilityProbeStatus() {
    const settings = this.store.getSettings();
    const cached = this.lastOverviewCache;
    const accountKey = this.activeAccountKey(cached?.account.accountKey ?? null);
    const state = this.buildProbeState(accountKey);
    if (!cached) {
      return { state, accelerators: [] };
    }
    const rawCcu = cached.quota.provenance === "official_live" ? {
      ...Object.prototype.hasOwnProperty.call(cached.quota, "currentBalance") ? { currentBalance: cached.quota.currentBalance } : {},
      ...Object.prototype.hasOwnProperty.call(cached.quota, "consumptionRateHourly") ? { consumptionRateHourly: cached.quota.consumptionRateHourly } : {},
      ...Object.prototype.hasOwnProperty.call(cached.quota, "assignmentsCount") ? { assignmentsCount: cached.quota.assignmentsCount } : {},
      eligibleGpus: cached.accelerators.filter((a) => a.variant === "GPU" && a.eligible).map((a) => a.code),
      eligibleTpus: cached.accelerators.filter((a) => a.variant === "TPU" && a.eligible).map((a) => a.code)
    } : null;
    const accelerators = this.buildAccelerators(rawCcu, cached.quota, cached.runtimes, settings, accountKey);
    return { state, accelerators };
  }
  clearWaitlistPolling() {
    if (this.waitlistTimer) {
      clearTimeout(this.waitlistTimer);
      this.waitlistTimer = null;
    }
    if (this.waitlistAbortController) {
      this.waitlistAbortController.abort();
      this.waitlistAbortController = null;
    }
  }
  clearWaitlistAutoReleaseTimer() {
    if (this.waitlistAutoReleaseTimer) {
      clearTimeout(this.waitlistAutoReleaseTimer);
      this.waitlistAutoReleaseTimer = null;
    }
  }
  getWaitlistIntervalMs(intervalMinutes) {
    return this.waitlistIntervalMsOverride ?? intervalMinutes * 60000;
  }
  getWaitlistAutoReleaseMs(autoReleaseMinutes) {
    return this.waitlistAutoReleaseMsOverride ?? autoReleaseMinutes * 60000;
  }
  updateWaitlist(patch) {
    this.waitlist = {
      ...this.waitlist,
      ...patch,
      targets: patch.targets ? [...patch.targets] : [...this.waitlist.targets]
    };
    if (this.lastOverviewCache) {
      this.lastOverviewCache = {
        ...this.lastOverviewCache,
        waitlist: this.getWaitlistState()
      };
    }
    return this.getWaitlistState();
  }
  getWaitlistState() {
    return {
      ...this.waitlist,
      targets: [...this.waitlist.targets]
    };
  }
  scheduleWaitlistNextTick(gen) {
    if (this.disposed || gen !== this.waitlistGeneration)
      return;
    if (this.waitlist.status !== "waiting" && this.waitlist.status !== "probing")
      return;
    if (this.waitlistTimer) {
      clearTimeout(this.waitlistTimer);
      this.waitlistTimer = null;
    }
    const intervalMs = this.getWaitlistIntervalMs(this.waitlist.intervalMinutes);
    const nextAttemptAt = new Date(Date.now() + intervalMs).toISOString();
    this.updateWaitlist({ status: "waiting", currentTarget: null, nextAttemptAt });
    this.waitlistTimer = setTimeout(() => {
      this.waitlistTimer = null;
      this.runWaitlistAttempt(gen);
    }, intervalMs);
    if (typeof this.waitlistTimer === "object" && this.waitlistTimer !== null && "unref" in this.waitlistTimer) {
      this.waitlistTimer.unref();
    }
  }
  async runWaitlistAttempt(gen) {
    if (this.disposed || gen !== this.waitlistGeneration)
      return;
    if (this.waitlist.status === "claimed" || this.waitlist.status === "acknowledged")
      return;
    const targets = this.normalizeProbeTargets(this.waitlist.targets);
    if (targets.length === 0) {
      this.updateWaitlist({
        status: "error",
        currentTarget: null,
        nextAttemptAt: null,
        lastError: "候补目标列表为空",
        lastMessage: "候补目标列表为空，已停止"
      });
      return;
    }
    const controller = new AbortController;
    this.waitlistAbortController = controller;
    try {
      let overview;
      try {
        overview = await this.getOverview({ forceRefresh: true, signal: controller.signal });
      } catch (err) {
        if (controller.signal.aborted || this.disposed || gen !== this.waitlistGeneration)
          return;
        const diag = classifyColabError(err, { defaultLayer: "local_client" });
        this.updateWaitlist({
          lastError: diag.title,
          lastMessage: `状态检查失败：${diag.title}，将在下次周期重试`
        });
        this.scheduleWaitlistNextTick(gen);
        return;
      }
      if (controller.signal.aborted || this.disposed || gen !== this.waitlistGeneration)
        return;
      if (overview.account.authState !== "AUTHENTICATED") {
        this.updateWaitlist({
          status: "error",
          currentTarget: null,
          nextAttemptAt: null,
          lastError: "Google 授权已失效或未登录",
          lastMessage: "请先登录后再启用 GPU 预约候补"
        });
        return;
      }
      if (overview.activeRuntime !== null) {
        this.updateWaitlist({
          status: "waiting",
          currentTarget: null,
          lastError: null,
          lastMessage: `检测到已有活跃连接（${overview.activeRuntime.name ?? overview.activeRuntime.endpoint}），跳过本次自动抢占以避免重复计费`
        });
        this.scheduleWaitlistNextTick(gen);
        return;
      }
      const settings = this.store.getSettings();
      const accountKey = this.activeAccountKey(overview.account.accountKey ?? null);
      for (let i = 0;i < targets.length; i++) {
        if (controller.signal.aborted || this.disposed || gen !== this.waitlistGeneration)
          return;
        const target = targets[i];
        const suffix = Math.random().toString(16).slice(2, 6);
        const req = normalizeCreateRequest({
          accelerator: target.accelerator,
          variant: "GPU",
          highMem: target.highMem,
          sessionName: `dsh-cm-waitlist-${target.accelerator.toLowerCase()}-${suffix}`,
          confirmedCost: true
        });
        const lockKey = `create:${req.accelerator}`;
        if (this.busyOps.has(lockKey)) {
          this.updateWaitlist({
            status: "probing",
            currentTarget: target.targetKey,
            lastMessage: `${target.targetKey} 当前正有分配请求进行中，跳过本次尝试`
          });
          continue;
        }
        this.busyOps.add(lockKey);
        this.updateWaitlist({
          status: "probing",
          currentTarget: target.targetKey,
          nextAttemptAt: null,
          attemptCount: this.waitlist.attemptCount + 1,
          lastAttemptAt: new Date().toISOString(),
          lastMessage: `正在尝试申请 ${target.targetKey}…`
        });
        let created = null;
        try {
          created = await this.activeProvider().createRuntime(req, {
            authProvider: settings.authProvider,
            signal: controller.signal
          });
        } catch (err) {
          if (controller.signal.aborted || this.disposed || gen !== this.waitlistGeneration) {
            return;
          }
          const diag = classifyColabError(err, { defaultLayer: "runtime_allocation" });
          if (diag.code === "GPU_ALLOCATION_SERVICE_UNAVAILABLE" || diag.code === "GPU_ALLOCATION_REFUSED" || diag.code === "CONNECTION_TIMEOUT") {
            this.recentCapacityLimitedGpus.set(req.accelerator, Date.now());
            this.store.setProbeResult(accountKey, {
              targetKey: makeProbeTargetKey(req.accelerator, req.highMem),
              accelerator: req.accelerator,
              highMem: req.highMem,
              status: "no_capacity",
              checkedAt: new Date().toISOString(),
              httpStatus: diag.httpStatus ?? null,
              summary: diag.httpStatus ? `实测无容量 (HTTP ${diag.httpStatus})` : "实测无容量（分配超时）",
              source: "allocate_attempt"
            });
          }
          this.updateWaitlist({
            lastError: diag.title,
            lastMessage: `${target.targetKey} 暂未抢占成功：${diag.title}`
          });
        } finally {
          this.busyOps.delete(lockKey);
        }
        if (created) {
          const claimedAtIso = new Date().toISOString();
          this.recentCapacityLimitedGpus.delete(req.accelerator);
          this.store.setProbeResult(accountKey, {
            targetKey: makeProbeTargetKey(req.accelerator, req.highMem),
            accelerator: req.accelerator,
            highMem: req.highMem,
            status: "available",
            checkedAt: claimedAtIso,
            httpStatus: 200,
            summary: "候补已抢占成功",
            source: "allocate_attempt"
          });
          this.store.markPluginCreated(created.sessionName, created.accelerator);
          let matchedEndpoint = null;
          let matchedHardware = created.accelerator;
          try {
            const postOverview = await this.getOverview({ forceRefresh: true });
            const matched = postOverview.runtimes.find((r) => r.name === created.sessionName);
            if (matched) {
              matchedEndpoint = matched.endpoint;
              matchedHardware = matched.hardwareLabel;
              const attachKey = postOverview.account.accountKey ?? accountKey;
              this.store.setAttachedRuntime(attachKey, {
                target: matched.name ?? matched.endpoint,
                endpoint: matched.endpoint,
                accelerator: matched.hardwareLabel,
                attachedAt: claimedAtIso
              });
              this.setRuntimeState("CONNECTED");
            } else {
              this.store.setAttachedRuntime(accountKey, {
                target: created.sessionName,
                endpoint: created.sessionName,
                accelerator: created.accelerator,
                attachedAt: claimedAtIso
              });
              this.setRuntimeState("CONNECTED");
            }
          } catch {
            this.store.setAttachedRuntime(accountKey, {
              target: created.sessionName,
              endpoint: created.sessionName,
              accelerator: created.accelerator,
              attachedAt: claimedAtIso
            });
            this.setRuntimeState("CONNECTED");
          }
          if (this.waitlistAbortController === controller) {
            this.waitlistAbortController = null;
          }
          if (this.waitlistTimer) {
            clearTimeout(this.waitlistTimer);
            this.waitlistTimer = null;
          }
          const autoReleaseMs = this.getWaitlistAutoReleaseMs(this.waitlist.autoReleaseMinutes);
          const autoReleaseAt = new Date(Date.now() + autoReleaseMs).toISOString();
          this.updateWaitlist({
            status: "claimed",
            currentTarget: null,
            nextAttemptAt: null,
            claimedTarget: target.targetKey,
            claimedSessionName: created.sessionName,
            claimedEndpoint: matchedEndpoint ?? created.sessionName,
            claimedAt: claimedAtIso,
            autoReleaseAt,
            lastError: null,
            lastMessage: `已抢占到 ${matchedHardware}（${created.sessionName}）！请尽快确认使用，否则将在 ${this.waitlist.autoReleaseMinutes} 分钟后自动归还`
          });
          try {
            await this.getOverview({ forceRefresh: true });
          } catch {}
          if (!this.disposed && gen === this.waitlistGeneration && this.waitlist.status === "claimed") {
            this.clearWaitlistAutoReleaseTimer();
            this.waitlistAutoReleaseTimer = setTimeout(() => {
              this.waitlistAutoReleaseTimer = null;
              this.handleWaitlistAutoRelease(gen);
            }, autoReleaseMs);
            if (typeof this.waitlistAutoReleaseTimer === "object" && this.waitlistAutoReleaseTimer !== null && "unref" in this.waitlistAutoReleaseTimer) {
              this.waitlistAutoReleaseTimer.unref();
            }
          }
          return;
        }
        if (i < targets.length - 1 && !controller.signal.aborted && !this.disposed && gen === this.waitlistGeneration) {
          const delayMs = this.isMockMode() || this.waitlistIntervalMsOverride !== undefined ? 0 : PROBE_INTER_TARGET_DELAY_MS;
          if (delayMs > 0) {
            await new Promise((resolve) => {
              const t = setTimeout(resolve, delayMs);
              const onAbort = () => {
                clearTimeout(t);
                resolve();
              };
              controller.signal.addEventListener("abort", onAbort, { once: true });
            });
          }
        }
      }
      if (!controller.signal.aborted && !this.disposed && gen === this.waitlistGeneration && this.waitlist.status === "probing") {
        this.updateWaitlist({
          lastMessage: `本轮未抢占到可用 GPU，将于 ${this.waitlist.intervalMinutes} 分钟后自动重试`
        });
        this.scheduleWaitlistNextTick(gen);
      }
    } finally {
      if (this.waitlistAbortController === controller) {
        this.waitlistAbortController = null;
      }
    }
  }
  async handleWaitlistAutoRelease(gen) {
    if (this.disposed || gen !== this.waitlistGeneration || this.waitlist.status !== "claimed")
      return;
    const sessionName = this.waitlist.claimedSessionName;
    const endpoint = this.waitlist.claimedEndpoint;
    const claimedTarget = this.waitlist.claimedTarget;
    const autoReleaseMinutes = this.waitlist.autoReleaseMinutes;
    const targetToTerminate = sessionName ?? endpoint;
    const settings = this.store.getSettings();
    const accountKey = this.activeAccountKey();
    let terminateError = null;
    if (targetToTerminate) {
      for (let attempt = 0;attempt < 3; attempt++) {
        try {
          await this.activeProvider().terminateRuntime(targetToTerminate, {
            authProvider: settings.authProvider
          });
          terminateError = null;
          break;
        } catch (err) {
          const diag = classifyColabError(err, { defaultLayer: "gpu_runtime" });
          terminateError = diag.message;
        }
      }
    }
    if (sessionName) {
      this.store.unmarkPluginCreated(sessionName);
    }
    const attached = this.store.getAttachedRuntime(accountKey);
    if (attached && (sessionName && attached.target === sessionName || endpoint && attached.endpoint === endpoint)) {
      this.store.setAttachedRuntime(accountKey, null);
    }
    this.setRuntimeState("TERMINATED");
    const label = claimedTarget ? `${claimedTarget}${sessionName ? ` (${sessionName})` : ""}` : sessionName ?? endpoint ?? "GPU";
    if (terminateError) {
      this.updateWaitlist({
        status: "auto_released",
        currentTarget: null,
        nextAttemptAt: null,
        autoReleaseAt: null,
        lastError: `自动释放时出现异常：${terminateError}`,
        lastMessage: `${label} 超过 ${autoReleaseMinutes} 分钟未使用，自动归还尝试失败，请尽快在「会话与诊断」手动核对并释放以保护 Compute Units`
      });
    } else {
      this.updateWaitlist({
        status: "auto_released",
        currentTarget: null,
        nextAttemptAt: null,
        autoReleaseAt: null,
        lastError: null,
        lastMessage: `${label} 因超过 ${autoReleaseMinutes} 分钟未确认使用，已自动归还以保护 Compute Units`
      });
    }
    try {
      await this.getOverview({ forceRefresh: true });
    } catch {}
  }
  async startWaitlist(input = {}) {
    if (this.waitlist.status === "claimed") {
      throw classifyColabError(new Error("当前已有已抢占待确认的 GPU 资源，请先点击「立即使用」或「立即归还」"), { defaultLayer: "runtime_allocation", source: "host_manager" });
    }
    const overview = await this.getOverview({ forceRefresh: false });
    if (overview.account.authState !== "AUTHENTICATED") {
      throw classifyColabError(new Error("HTTP 401: 请先登录 Google 账户后再开启 GPU 预约候补"), { defaultLayer: "google_auth", source: "host_manager" });
    }
    const rawTargets = input.targets ?? [];
    const normalized = this.normalizeProbeTargets(rawTargets.length > 0 ? rawTargets : [""]);
    if (normalized.length === 0) {
      throw classifyColabError(new Error("请至少选择一个目标 GPU 型号"), { defaultLayer: "runtime_allocation", source: "host_manager" });
    }
    const rawInterval = typeof input.intervalMinutes === "number" && Number.isFinite(input.intervalMinutes) ? input.intervalMinutes : DEFAULT_WAITLIST_INTERVAL_MINUTES;
    const intervalMinutes = Math.max(1, Math.min(60, Math.round(rawInterval)));
    const rawAutoRelease = typeof input.autoReleaseMinutes === "number" && Number.isFinite(input.autoReleaseMinutes) ? input.autoReleaseMinutes : DEFAULT_WAITLIST_AUTO_RELEASE_MINUTES;
    const autoReleaseMinutes = Math.max(5, Math.min(60, Math.round(rawAutoRelease)));
    this.stopAvailabilityProbe();
    this.clearWaitlistPolling();
    this.clearWaitlistAutoReleaseTimer();
    const gen = ++this.waitlistGeneration;
    const targetKeys = normalized.map((t) => t.targetKey);
    const nowIso = new Date().toISOString();
    this.updateWaitlist({
      status: "waiting",
      targets: targetKeys,
      intervalMinutes,
      autoReleaseMinutes,
      startedAt: nowIso,
      lastAttemptAt: null,
      nextAttemptAt: null,
      attemptCount: 0,
      currentTarget: targetKeys[0],
      claimedTarget: null,
      claimedSessionName: null,
      claimedEndpoint: null,
      claimedAt: null,
      autoReleaseAt: null,
      lastError: null,
      lastMessage: `已开启 GPU 预约候补：${targetKeys.join(" / ")}（每 ${intervalMinutes} 分钟重试，抢占后 ${autoReleaseMinutes} 分钟未确认自动归还）`
    });
    this.runWaitlistAttempt(gen);
    const synced = {
      ...overview,
      busyOperations: [...this.busyOps],
      waitlist: this.getWaitlistState()
    };
    return {
      ok: true,
      message: `已开启 GPU 预约候补（${targetKeys.join(" / ")}）`,
      overview: synced
    };
  }
  async stopWaitlist() {
    this.clearWaitlistPolling();
    if (this.waitlist.status === "claimed") {
      const overview2 = await this.getOverview({ forceRefresh: false });
      return {
        ok: true,
        message: "已停止候补轮询；已抢占的 GPU 仍在保留中，请点击「立即使用」或「立即归还」",
        warning: "不会静默终止已抢占的 GPU 实例。",
        overview: overview2
      };
    }
    this.waitlistGeneration++;
    this.clearWaitlistAutoReleaseTimer();
    this.updateWaitlist({
      status: "idle",
      currentTarget: null,
      nextAttemptAt: null,
      lastError: null,
      lastMessage: "已停止 GPU 预约候补"
    });
    const overview = await this.getOverview({ forceRefresh: false });
    return {
      ok: true,
      message: "已停止 GPU 预约候补",
      overview
    };
  }
  async acknowledgeWaitlist() {
    if (this.waitlist.status === "acknowledged") {
      const overview2 = await this.getOverview({ forceRefresh: false });
      return {
        ok: true,
        message: "已确认保留当前 GPU 运行时",
        overview: overview2
      };
    }
    if (this.waitlist.status !== "claimed") {
      throw classifyColabError(new Error("当前没有待确认的候补抢占资源"), { defaultLayer: "runtime_allocation", source: "host_manager" });
    }
    this.clearWaitlistPolling();
    this.clearWaitlistAutoReleaseTimer();
    const label = this.waitlist.claimedTarget ? `${this.waitlist.claimedTarget}${this.waitlist.claimedSessionName ? ` (${this.waitlist.claimedSessionName})` : ""}` : this.waitlist.claimedSessionName ?? "GPU";
    this.updateWaitlist({
      status: "acknowledged",
      currentTarget: null,
      nextAttemptAt: null,
      autoReleaseAt: null,
      lastError: null,
      lastMessage: `已确认使用 ${label}，已取消自动归还倒计时并保持连接`
    });
    const overview = await this.getOverview({ forceRefresh: true });
    return {
      ok: true,
      message: `已确认保留 ${label}，自动归还倒计时已取消`,
      target: this.waitlist.claimedSessionName ?? undefined,
      overview
    };
  }
  async releaseWaitlist() {
    this.waitlistGeneration++;
    this.clearWaitlistPolling();
    this.clearWaitlistAutoReleaseTimer();
    const sessionName = this.waitlist.claimedSessionName;
    const endpoint = this.waitlist.claimedEndpoint;
    const targetToTerminate = sessionName ?? endpoint;
    const wasClaimed = this.waitlist.status === "claimed" || this.waitlist.status === "acknowledged";
    if (wasClaimed && targetToTerminate) {
      await this.terminateRuntime({ target: targetToTerminate, confirmed: true });
    }
    this.updateWaitlist({
      status: "idle",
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
      lastError: null,
      lastMessage: wasClaimed && targetToTerminate ? `已归还并释放 ${targetToTerminate}，候补已重置` : "候补状态已重置"
    });
    const overview = await this.getOverview({ forceRefresh: true });
    return {
      ok: true,
      message: wasClaimed && targetToTerminate ? `已终止并归还候补抢占的 GPU（${targetToTerminate}），停止计费` : "已重置候补状态",
      target: targetToTerminate ?? undefined,
      overview
    };
  }
  activeProvider() {
    return this.mockProvider ?? this.liveProvider;
  }
  isMockMode() {
    return this.mockProvider !== null;
  }
  getMockScenario() {
    return this.mockProvider?.getScenario() ?? null;
  }
  setMockScenario(scenario) {
    if (scenario !== null && !this.allowMockMode) {
      throw new Error("Mock 测试模式未启用（生产构建默认关闭，需通过配置或 DSH_COLAB_ALLOW_MOCK=1 显式启用）");
    }
    this.waitlistGeneration++;
    this.clearWaitlistPolling();
    this.clearWaitlistAutoReleaseTimer();
    this.waitlist = createIdleWaitlistState();
    this.lastError = null;
    this.lastOverviewCache = null;
    this.lastWhoamiAt = 0;
    if (scenario === null) {
      this.mockProvider?.dispose();
      this.mockProvider = null;
      this.runtimeState = "DISCONNECTED";
      return { mode: "live", scenario: null };
    }
    if (!this.mockProvider) {
      this.mockProvider = new MockColabProvider(scenario);
    } else {
      this.mockProvider.setScenario(scenario);
    }
    this.runtimeState = scenario === "connected_gpu" || scenario === "multi_runtime" ? "CONNECTED" : "DISCONNECTED";
    return { mode: "mock", scenario };
  }
  setRuntimeState(next) {
    if (canTransitionRuntime(this.runtimeState, next)) {
      this.runtimeState = next;
    } else {
      this.runtimeState = next;
    }
  }
  recordError(err, layer, source = "colab_provider") {
    const classified = classifyColabError(err, { defaultLayer: layer, source });
    this.lastError = classified;
    this.store.appendDiagnostic(classified);
    return classified;
  }
  buildAccountSnapshot(raw, settings) {
    const authState = !raw.cliInstalled ? "UNAUTHENTICATED" : raw.account.authenticated ? "AUTHENTICATED" : raw.account.authState === "EXPIRED" ? "EXPIRED" : raw.account.error ? "ERROR" : "UNAUTHENTICATED";
    const rawEmail = raw.account.email ?? (authState === "AUTHENTICATED" ? this.cachedEmail : null);
    const maskedEmail = maskEmail(rawEmail);
    const accountKey = rawEmail ? `acct:${maskedEmail ?? "unknown"}:${rawEmail.length}` : null;
    this.cachedAccountKey = accountKey;
    if (authState === "AUTHENTICATED" && raw.account.email) {
      this.cachedEmail = raw.account.email;
      this.cachedScopes = raw.account.scopes ?? null;
      this.cachedExpiresIn = raw.account.expiresInSeconds ?? null;
      this.lastWhoamiAt = Date.now();
    } else if (authState !== "AUTHENTICATED") {
      this.cachedEmail = null;
      this.cachedScopes = null;
      this.cachedExpiresIn = null;
    }
    const switched = this.store.syncActiveAccount(accountKey);
    if (switched) {
      this.lastOverviewCache = null;
      this.lastError = null;
      this.recentCapacityLimitedGpus.clear();
    }
    const manualSub = settings.manualEstimate.subscriptionLabel.trim();
    const subscriptionTier = manualSub ? manualSub : null;
    const subscriptionProvenance = manualSub ? "manual_input" : "unavailable";
    return {
      authState,
      authProvider: raw.account.authProvider ?? settings.authProvider,
      displayName: maskedEmail ? maskedEmail.split("@")[0] : null,
      maskedEmail,
      accountKey,
      subscriptionTier,
      subscriptionProvenance,
      scopes: raw.account.scopes ?? this.cachedScopes,
      missingRequiredScopes: raw.missingRequiredScopes ?? [],
      tokenExpiresInSeconds: raw.account.expiresInSeconds ?? this.cachedExpiresIn,
      cliInstalled: raw.cliInstalled,
      cliVersion: raw.cliVersion,
      apiMode: raw.apiMode,
      authError: raw.account.error ?? raw.account.whoamiWarning ?? null
    };
  }
  buildQuotaSnapshot(rawCcu, fetchedAt, settings) {
    const manual = settings.manualEstimate;
    const hasOfficialCcu = rawCcu !== null;
    if (!hasOfficialCcu && manual.enabled) {
      const progress2 = calculateQuotaProgress({
        cycleGrantCu: manual.cycleGrantCu,
        cycleUsedCu: manual.cycleUsedCu,
        sameScope: true
      });
      return {
        provenance: "manual_input",
        currentBalance: manual.balanceCu,
        consumptionRateHourly: null,
        assignmentsCount: null,
        cycleGrantCu: manual.cycleGrantCu,
        cycleUsedCu: manual.cycleUsedCu,
        extraPurchasedCu: null,
        expiresAt: null,
        nextGrantAt: null,
        progressPercent: progress2.remainingPercent,
        progressValid: progress2.valid,
        fetchedAt,
        isStale: false
      };
    }
    if (!hasOfficialCcu) {
      return {
        provenance: "unavailable",
        progressPercent: null,
        progressValid: false,
        fetchedAt,
        isStale: false
      };
    }
    const snapshot = {
      provenance: "official_live",
      cycleGrantCu: manual.cycleGrantCu,
      cycleUsedCu: manual.cycleUsedCu,
      extraPurchasedCu: null,
      expiresAt: null,
      nextGrantAt: null,
      fetchedAt,
      isStale: false
    };
    if (Object.prototype.hasOwnProperty.call(rawCcu, "currentBalance")) {
      snapshot.currentBalance = rawCcu.currentBalance;
    }
    if (Object.prototype.hasOwnProperty.call(rawCcu, "consumptionRateHourly")) {
      snapshot.consumptionRateHourly = rawCcu.consumptionRateHourly;
    }
    if (Object.prototype.hasOwnProperty.call(rawCcu, "assignmentsCount")) {
      snapshot.assignmentsCount = rawCcu.assignmentsCount;
    }
    const progress = calculateQuotaProgress({
      cycleGrantCu: manual.cycleGrantCu,
      cycleUsedCu: manual.cycleUsedCu,
      sameScope: manual.cycleGrantCu !== null && manual.cycleUsedCu !== null
    });
    snapshot.progressPercent = progress.remainingPercent;
    snapshot.progressValid = progress.valid;
    return snapshot;
  }
  buildRuntimes(raw, accountKey, liveRateTotal) {
    const key = accountKey ?? "__anonymous__";
    const attached = this.store.getAttachedRuntime(key);
    const count = raw.sessions.length;
    const perSessionRate = liveRateTotal !== null && liveRateTotal > 0 && count === 1 ? liveRateTotal : null;
    const runtimes = raw.sessions.map((s) => {
      const target = s.name ?? s.endpoint;
      const isPlugin = this.store.isPluginCreated(s.name);
      const isAttached = Boolean(attached && (attached.endpoint === s.endpoint || s.name && attached.target === s.name));
      const startedAt = s.startedAt ?? this.store.getPluginCreatedAt(s.name);
      const lifecycleState = isAttached ? "CONNECTED" : "DISCONNECTED";
      return {
        id: s.endpoint,
        name: s.name,
        isOrphan: s.isOrphan,
        origin: isPlugin ? "plugin_managed" : "external",
        originLabel: isPlugin ? "Colab Manager 创建" : s.isOrphan ? "外部孤立会话" : "外部会话",
        endpoint: s.endpoint,
        accelerator: s.accelerator,
        hardwareLabel: s.hardwareLabel,
        variant: s.variant,
        shape: s.shape,
        supportsHighMemChoice: s.supportsHighMemChoice,
        lifecycleState,
        clientAttached: isAttached,
        kernelStatus: s.kernelStatus ?? null,
        startedAt,
        clientConnectedAt: isAttached ? attached?.attachedAt ?? null : null,
        consumptionRateHourly: perSessionRate,
        colabWebUrl: s.colabWebUrl,
        ...Object.prototype.hasOwnProperty.call(s, "tokenExpiresInSeconds") ? { tokenExpiresInSeconds: s.tokenExpiresInSeconds } : {},
        ...Object.prototype.hasOwnProperty.call(s, "lastExecution") ? { lastExecution: s.lastExecution } : {}
      };
    });
    let activeRuntime = runtimes.find((r) => r.clientAttached) ?? null;
    if (attached && !activeRuntime) {
      this.store.setAttachedRuntime(key, null);
      this.setRuntimeState("TERMINATED");
    } else if (activeRuntime) {
      this.setRuntimeState("CONNECTED");
    } else if (!this.busyOps.size) {
      this.setRuntimeState("DISCONNECTED");
    }
    return { runtimes, activeRuntime };
  }
  buildAccelerators(rawCcu, quota, runtimes, settings, accountKey) {
    const hasEligibleGpusKey = rawCcu !== null && Object.prototype.hasOwnProperty.call(rawCcu, "eligibleGpus");
    const hasEligibleTpusKey = rawCcu !== null && Object.prototype.hasOwnProperty.call(rawCcu, "eligibleTpus");
    const eligibleGpuSet = new Set(hasEligibleGpusKey && Array.isArray(rawCcu?.eligibleGpus) ? rawCcu.eligibleGpus.map((g) => g.toUpperCase()) : []);
    const eligibleTpuSet = new Set(hasEligibleTpusKey && Array.isArray(rawCcu?.eligibleTpus) ? rawCcu.eligibleTpus.map((t) => t.toUpperCase()) : []);
    const orderedCodes = [];
    if (hasEligibleGpusKey && Array.isArray(rawCcu?.eligibleGpus)) {
      for (const g of rawCcu.eligibleGpus) {
        const up = g.toUpperCase();
        if (!orderedCodes.includes(up))
          orderedCodes.push(up);
      }
    } else if (settings.manualEstimate.enabled) {
      for (const g of settings.defaultGpuPreference) {
        const up = g.toUpperCase();
        if (!orderedCodes.includes(up))
          orderedCodes.push(up);
      }
    }
    if (hasEligibleTpusKey && Array.isArray(rawCcu?.eligibleTpus)) {
      for (const t of rawCcu.eligibleTpus) {
        const up = t.toUpperCase();
        if (!orderedCodes.includes(up))
          orderedCodes.push(up);
      }
    }
    for (const r of runtimes) {
      const up = r.hardwareLabel.toUpperCase();
      if (!orderedCodes.includes(up))
        orderedCodes.push(up);
    }
    if (!orderedCodes.includes("CPU"))
      orderedCodes.push("CPU");
    const balanceCu = typeof quota.currentBalance === "number" && Number.isFinite(quota.currentBalance) ? quota.currentBalance : null;
    const liveRateTotal = typeof quota.consumptionRateHourly === "number" && Number.isFinite(quota.consumptionRateHourly) ? quota.consumptionRateHourly : null;
    const now = Date.now();
    const freshProbes = this.getFreshProbeResults(this.activeAccountKey(accountKey));
    return orderedCodes.map((code) => {
      const meta = getGpuCatalogEntry(code);
      const matching = runtimes.filter((r) => r.hardwareLabel.toUpperCase() === code);
      const connectedByPlugin = matching.some((r) => r.clientAttached);
      const isAllocating = this.busyOps.has(`create:${code}`);
      const isEligible = meta.variant === "CPU" ? true : meta.variant === "GPU" ? eligibleGpuSet.has(code) : eligibleTpuSet.has(code);
      const stdRec = freshProbes[code] ?? null;
      const hmRec = meta.highMemOnly ? null : freshProbes[`${code}:hm`] ?? null;
      const limitedAt = this.recentCapacityLimitedGpus.get(code);
      const recentlyLimited = limitedAt !== undefined && now - limitedAt < 5 * 60 * 1000;
      const customRate = settings.manualEstimate.customRatesCuPerHour[code];
      let rateCuPerHour = null;
      let rateProvenance = "unavailable";
      if (matching.length === 1 && runtimes.length === 1 && liveRateTotal !== null && liveRateTotal > 0) {
        rateCuPerHour = liveRateTotal;
        rateProvenance = "official_live";
      } else if (typeof customRate === "number" && Number.isFinite(customRate) && customRate > 0) {
        rateCuPerHour = customRate;
        rateProvenance = "manual_input";
      } else if (meta.referenceCuPerHour !== null) {
        rateCuPerHour = meta.referenceCuPerHour;
        rateProvenance = "local_estimate";
      }
      const est = estimateRemainingHours({
        remainingCu: balanceCu,
        burnRatePerHour: rateCuPerHour,
        rateProvenance
      });
      let availabilityState;
      let availabilityNote;
      if (isAllocating) {
        availabilityState = "ALLOCATING";
        availabilityNote = "正在向 Google Colab 申请分配…";
      } else if (connectedByPlugin) {
        availabilityState = "CONNECTED";
        availabilityNote = "当前插件已连接该运行时";
      } else if (matching.length > 0) {
        availabilityState = "CONNECTABLE";
        availabilityNote = `已有 ${matching.length} 个活跃运行时，可直接连接复用`;
      } else if (rawCcu === null && !settings.manualEstimate.enabled) {
        availabilityState = "UNKNOWN";
        availabilityNote = "需要授权后获取账户申请资格";
      } else if (!isEligible && meta.variant !== "CPU") {
        availabilityState = "NO_PERMISSION";
        availabilityNote = "当前账户未返回该硬件的申请权限";
      } else if (balanceCu !== null && balanceCu <= 0 && meta.variant !== "CPU") {
        availabilityState = "INSUFFICIENT_QUOTA";
        availabilityNote = "Compute Units 余额为 0";
      } else if (stdRec?.status === "available" || hmRec?.status === "available") {
        availabilityState = "AVAILABLE";
        const parts = [];
        if (stdRec?.status === "available") {
          parts.push(`${meta.highMemOnly ? "" : "标准版 "}${formatShortTime(stdRec.checkedAt)} 实测有资源`);
        }
        if (hmRec?.status === "available") {
          parts.push(`高内存 ${formatShortTime(hmRec.checkedAt)} 实测有资源`);
        }
        availabilityNote = `${parts.join("；")}，可直接申请`;
      } else if (stdRec?.status === "no_capacity" || hmRec?.status === "no_capacity" || recentlyLimited) {
        availabilityState = "NO_CAPACITY";
        const sample = hmRec?.status === "no_capacity" && !stdRec ? hmRec : stdRec?.status === "no_capacity" ? stdRec : hmRec;
        if (sample) {
          const codeLabel = sample.httpStatus ? ` (HTTP ${sample.httpStatus})` : "";
          availabilityNote = `${formatShortTime(sample.checkedAt)} 实测无容量${codeLabel}，可稍后重试或改选其他卡`;
        } else {
          availabilityNote = "近期分配被拒或库存紧张，可稍后重试";
        }
      } else {
        availabilityState = "ELIGIBLE";
        availabilityNote = "可申请，实际分配结果以官方为准";
      }
      return {
        code,
        displayName: meta.displayName,
        architecture: meta.architecture,
        vramLabel: meta.vramLabel,
        variant: meta.variant,
        highMemOnly: meta.highMemOnly,
        eligible: isEligible,
        inventoryKnown: Boolean(stdRec || hmRec),
        availabilityState,
        availabilityNote,
        rateCuPerHour,
        rateProvenance,
        estimatedHours: est.hours,
        estimatedProvenance: est.provenance,
        activeSessionCount: matching.length,
        connectedByPlugin,
        probeResult: stdRec,
        highMemProbeResult: hmRec
      };
    });
  }
  async getOverview(options = {}) {
    if (!options.forceRefresh && this.inflightOverview) {
      return this.inflightOverview;
    }
    const run = async () => {
      const settings = this.store.getSettings();
      const provider = this.activeProvider();
      const includeAccount = Date.now() - this.lastWhoamiAt > WHOAMI_CACHE_TTL_MS || !this.cachedEmail;
      try {
        const raw = await withSafeRetry(() => provider.fetchSnapshot({
          includeAccount,
          authProvider: settings.authProvider,
          signal: options.signal
        }), { idempotent: true, maxRetries: 1, baseDelayMs: 500, signal: options.signal });
        const account = this.buildAccountSnapshot(raw, settings);
        const quota = this.buildQuotaSnapshot(raw.ccu, raw.fetchedAt, settings);
        const liveRateTotal = typeof quota.consumptionRateHourly === "number" && Number.isFinite(quota.consumptionRateHourly) ? quota.consumptionRateHourly : null;
        const { runtimes, activeRuntime } = this.buildRuntimes(raw, account.accountKey ?? null, liveRateTotal);
        const accelerators = this.buildAccelerators(raw.ccu, quota, runtimes, settings, account.accountKey ?? null);
        const balanceNum = typeof quota.currentBalance === "number" && Number.isFinite(quota.currentBalance) ? quota.currentBalance : null;
        const lowBalanceWarning = balanceNum !== null && balanceNum <= settings.lowBalanceThresholdCu;
        const liveEst = estimateRemainingHours({
          remainingCu: balanceNum,
          burnRatePerHour: liveRateTotal,
          rateProvenance: "official_live"
        });
        const lowHoursWarning = liveEst.hours !== null && liveEst.hours <= settings.lowHoursThreshold;
        if (account.authState === "AUTHENTICATED") {
          this.lastError = null;
        } else if (account.authError) {
          this.lastError = classifyColabError(account.authError, { defaultLayer: "google_auth" });
        }
        const result = {
          fetchedAt: raw.fetchedAt,
          pluginVersion: PLUGIN_VERSION,
          mode: this.isMockMode() ? "mock" : "live",
          mockScenario: this.getMockScenario(),
          capabilities: provider.getCapabilities(),
          account,
          quota,
          accelerators,
          activeRuntime,
          runtimes,
          runtimeState: this.runtimeState,
          busyOperations: [...this.busyOps],
          lowBalanceWarning,
          lowHoursWarning,
          lastError: this.lastError,
          settings,
          availabilityProbe: this.buildProbeState(account.accountKey ?? null),
          waitlist: this.getWaitlistState()
        };
        this.lastOverviewCache = result;
        return result;
      } catch (err) {
        const diag = this.recordError(err, "local_client");
        this.setRuntimeState("ERROR");
        throw diag;
      }
    };
    const promise = run().finally(() => {
      if (this.inflightOverview === promise)
        this.inflightOverview = null;
    });
    this.inflightOverview = promise;
    return promise;
  }
  async getSessionsAndDiagnostics(signal) {
    const settings = this.store.getSettings();
    let overview = this.lastOverviewCache;
    let fetchErr = null;
    try {
      overview = await this.getOverview({ forceRefresh: true, signal });
    } catch (err) {
      fetchErr = isDiagnosticError(err) ? err : this.recordError(err, "local_client");
    }
    const runtimes = overview?.runtimes ?? [];
    const modelService = this.modelAdapter.inspect({
      enabled: settings.enableLocalModelAdapter,
      configPath: settings.localModelConfigPath,
      activeRuntimes: runtimes
    });
    const layers = [
      {
        layer: "google_auth",
        status: overview?.account.authState === "AUTHENTICATED" ? overview.account.missingRequiredScopes.length === 0 ? "ok" : "warning" : overview?.account.authState === "UNAUTHENTICATED" || overview?.account.authState === "EXPIRED" ? "error" : "unknown",
        summary: overview?.account.authState === "AUTHENTICATED" ? `已授权 (${overview.account.maskedEmail ?? overview.account.authProvider ?? "oauth2"})` : overview?.account.authError ?? "未登录或授权已失效"
      },
      {
        layer: "account_quota",
        status: overview?.quota.provenance === "official_live" ? overview.lowBalanceWarning ? "warning" : "ok" : overview?.quota.provenance === "manual_input" ? "warning" : "unknown",
        summary: typeof overview?.quota.currentBalance === "number" ? `剩余 ${overview.quota.currentBalance.toFixed(2)} CU（${overview.quota.provenance === "official_live" ? "官方实时" : "手动估算"}）` : "暂不可获取"
      },
      {
        layer: "runtime_allocation",
        status: this.recentCapacityLimitedGpus.size > 0 ? "warning" : "ok",
        summary: this.recentCapacityLimitedGpus.size > 0 ? `近期受限 GPU: ${[...this.recentCapacityLimitedGpus.keys()].join(", ")}` : `活跃云端实例 ${runtimes.length} 个`
      },
      {
        layer: "gpu_runtime",
        status: runtimes.length > 0 ? "ok" : "unknown",
        summary: runtimes.length > 0 ? runtimes.map((r) => `${r.name ?? r.endpoint.slice(0, 10)}(${r.hardwareLabel})`).join(", ") : "当前无云端 Runtime 运行"
      },
      {
        layer: "local_client",
        status: fetchErr ? "error" : overview?.activeRuntime ? "ok" : "unknown",
        summary: fetchErr ? fetchErr.title : overview?.activeRuntime ? `已附着 ${overview.activeRuntime.name ?? overview.activeRuntime.endpoint}` : "客户端未附着运行时"
      },
      {
        layer: "model_loading",
        status: !modelService.configured ? "not_applicable" : modelService.proxyState === "error" ? "error" : modelService.proxyState === "bootstrapping" ? "warning" : "ok",
        summary: !modelService.configured ? "未配置本地 Colab 模型服务" : modelService.lastSummary ?? `模型 ${modelService.configuredModel ?? "未知"} (${modelService.proxyState})`
      },
      {
        layer: "model_inference",
        status: !modelService.configured ? "not_applicable" : modelService.proxyState === "ready" ? "ok" : modelService.proxyState === "error" ? "error" : "unknown",
        summary: !modelService.configured ? "未配置本地模型推理代理" : modelService.runtimeDetected ? `检测到关联会话 ${modelService.sessionName} 存活` : "本地代理当前空闲（按需启动）"
      },
      {
        layer: "dsh_provider_config",
        status: !modelService.configured ? "not_applicable" : "ok",
        summary: modelService.configured ? `已识别本地代理 ${modelService.serviceName}（只读关联，未修改配置）` : "仅运行通用 Colab 资源管理模式"
      }
    ];
    const combinedDiagnostics = [
      ...this.store.getDiagnostics(),
      ...modelService.recentDiagnostics
    ].slice(0, 40);
    return {
      fetchedAt: new Date().toISOString(),
      mode: this.isMockMode() ? "mock" : "live",
      runtimes,
      modelService,
      layers,
      diagnostics: combinedDiagnostics,
      officialLinks: OFFICIAL_LINKS
    };
  }
  async createRuntime(input, signal) {
    if (input.confirmedCost !== true) {
      throw classifyColabError(new Error("创建新 Runtime 可能消耗 Compute Units，请先确认消耗提示"), {
        defaultLayer: "runtime_allocation",
        source: "host_manager"
      });
    }
    const normalized = normalizeCreateRequest(input);
    const lockKey = `create:${normalized.accelerator}`;
    if (this.busyOps.has(lockKey)) {
      throw classifyColabError(new Error(`正在申请 ${normalized.accelerator}，请勿重复点击`), {
        defaultLayer: "runtime_allocation",
        source: "host_manager"
      });
    }
    const settings = this.store.getSettings();
    this.busyOps.add(lockKey);
    this.setRuntimeState("ALLOCATING");
    try {
      const created = await this.activeProvider().createRuntime(normalized, {
        authProvider: settings.authProvider,
        signal
      });
      this.recentCapacityLimitedGpus.delete(normalized.accelerator);
      this.store.setProbeResult(this.activeAccountKey(), {
        targetKey: makeProbeTargetKey(normalized.accelerator, normalized.highMem),
        accelerator: normalized.accelerator,
        highMem: normalized.highMem,
        status: "available",
        checkedAt: new Date().toISOString(),
        httpStatus: 200,
        summary: "已成功分配",
        source: "allocate_attempt"
      });
      this.store.markPluginCreated(created.sessionName, created.accelerator);
      const overview = await this.getOverview({ forceRefresh: true, signal });
      const matched = overview.runtimes.find((r) => r.name === created.sessionName);
      if (matched) {
        const key = overview.account.accountKey ?? "__anonymous__";
        this.store.setAttachedRuntime(key, {
          target: matched.name ?? matched.endpoint,
          endpoint: matched.endpoint,
          accelerator: matched.hardwareLabel,
          attachedAt: new Date().toISOString()
        });
      }
      const synced = await this.getOverview({ forceRefresh: true, signal });
      return {
        ok: true,
        message: `已创建并连接 ${created.accelerator} 运行时（${created.sessionName}）`,
        target: created.sessionName,
        overview: synced
      };
    } catch (err) {
      const diag = this.recordError(err, "runtime_allocation");
      if (diag.code === "GPU_ALLOCATION_SERVICE_UNAVAILABLE" || diag.code === "GPU_ALLOCATION_REFUSED" || diag.code === "CONNECTION_TIMEOUT") {
        this.recentCapacityLimitedGpus.set(normalized.accelerator, Date.now());
        this.store.setProbeResult(this.activeAccountKey(), {
          targetKey: makeProbeTargetKey(normalized.accelerator, normalized.highMem),
          accelerator: normalized.accelerator,
          highMem: normalized.highMem,
          status: "no_capacity",
          checkedAt: new Date().toISOString(),
          httpStatus: diag.httpStatus ?? null,
          summary: diag.httpStatus ? `实测无容量 (HTTP ${diag.httpStatus})` : "实测无容量（分配超时）",
          source: "allocate_attempt"
        });
      }
      this.setRuntimeState("ERROR");
      throw diag;
    } finally {
      this.busyOps.delete(lockKey);
    }
  }
  async connectExistingRuntime(rawTarget, signal) {
    const target = validateTarget(rawTarget);
    const lockKey = `connect:${target}`;
    if (this.busyOps.has(lockKey)) {
      throw classifyColabError(new Error(`正在连接 ${target}，请稍候`), { defaultLayer: "local_client", source: "host_manager" });
    }
    this.busyOps.add(lockKey);
    this.setRuntimeState("CONNECTING");
    try {
      const overview = await this.getOverview({ forceRefresh: true, signal });
      const matched = overview.runtimes.find((r) => r.name === target || r.endpoint === target);
      if (!matched) {
        this.setRuntimeState("TERMINATED");
        throw this.recordError(new Error(`HTTP 404: Session '${target}' not found (runtime reclaimed)`), "gpu_runtime");
      }
      const key = overview.account.accountKey ?? "__anonymous__";
      this.store.setAttachedRuntime(key, {
        target: matched.name ?? matched.endpoint,
        endpoint: matched.endpoint,
        accelerator: matched.hardwareLabel,
        attachedAt: new Date().toISOString()
      });
      const synced = await this.getOverview({ forceRefresh: true, signal });
      return {
        ok: true,
        message: `已连接到已有 ${matched.hardwareLabel} 运行时（${matched.name ?? matched.endpoint}）`,
        target: matched.name ?? matched.endpoint,
        overview: synced
      };
    } finally {
      this.busyOps.delete(lockKey);
    }
  }
  async disconnectClient(signal) {
    this.setRuntimeState("DISCONNECTING");
    const current = this.lastOverviewCache ?? await this.getOverview({ forceRefresh: false, signal });
    const key = current.account.accountKey ?? "__anonymous__";
    const prev = this.store.getAttachedRuntime(key);
    this.store.setAttachedRuntime(key, null);
    this.setRuntimeState("DISCONNECTED");
    const overview = await this.getOverview({ forceRefresh: true, signal });
    return {
      ok: true,
      message: prev ? `已断开本地与 ${prev.target} 的连接` : "已断开本地客户端连接",
      warning: "注意：远程 Colab Runtime 仍在云端运行并持续消耗 Compute Units；如不再使用请执行「终止并释放」。",
      target: prev?.target,
      overview
    };
  }
  async reconnectRuntime(rawTarget, signal) {
    this.setRuntimeState("RECONNECTING");
    const overview = await this.getOverview({ forceRefresh: true, signal });
    const key = overview.account.accountKey ?? "__anonymous__";
    const targetHint = rawTarget?.trim() || this.store.getAttachedRuntime(key)?.target || overview.runtimes[0]?.name || overview.runtimes[0]?.endpoint;
    if (!targetHint) {
      this.setRuntimeState("DISCONNECTED");
      throw classifyColabError(new Error("HTTP 404: 云端没有可恢复的活跃 Runtime，已避免自动申请新 GPU"), {
        defaultLayer: "gpu_runtime",
        source: "host_manager"
      });
    }
    return this.connectExistingRuntime(targetHint, signal);
  }
  async terminateRuntime(params, signal) {
    if (params.confirmed !== true) {
      throw classifyColabError(new Error("终止并释放属于不可逆操作，必须经过用户二次确认"), {
        defaultLayer: "gpu_runtime",
        source: "host_manager"
      });
    }
    const target = validateTarget(params.target);
    const lockKey = `terminate:${target}`;
    if (this.busyOps.has(lockKey)) {
      throw classifyColabError(new Error(`正在终止 ${target}，请勿重复操作`), {
        defaultLayer: "gpu_runtime",
        source: "host_manager"
      });
    }
    const settings = this.store.getSettings();
    this.busyOps.add(lockKey);
    this.setRuntimeState("TERMINATING");
    try {
      await this.activeProvider().terminateRuntime(target, {
        authProvider: settings.authProvider,
        signal
      });
      this.store.unmarkPluginCreated(target);
      const currentKey = this.lastOverviewCache?.account.accountKey ?? "__anonymous__";
      const attached = this.store.getAttachedRuntime(currentKey);
      if (attached && (attached.target === target || attached.endpoint === target)) {
        this.store.setAttachedRuntime(currentKey, null);
      }
      if ((this.waitlist.status === "claimed" || this.waitlist.status === "acknowledged") && (target === this.waitlist.claimedSessionName || target === this.waitlist.claimedEndpoint)) {
        this.waitlistGeneration++;
        this.clearWaitlistPolling();
        this.clearWaitlistAutoReleaseTimer();
        this.updateWaitlist({
          status: "idle",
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
          lastError: null,
          lastMessage: `已终止并释放 ${target}，候补已重置`
        });
      }
      this.setRuntimeState("TERMINATED");
      const overview = await this.getOverview({ forceRefresh: true, signal });
      return {
        ok: true,
        message: `已终止并释放 Runtime（${target}），停止计费`,
        target,
        overview
      };
    } catch (err) {
      const diag = this.recordError(err, "gpu_runtime");
      this.setRuntimeState("ERROR");
      throw diag;
    } finally {
      this.busyOps.delete(lockKey);
    }
  }
  async switchGpu(input, signal) {
    if (input.confirmedRisk !== true) {
      throw classifyColabError(new Error("切换 GPU 前必须确认数据丢失、模型重载与额度消耗风险"), {
        defaultLayer: "runtime_allocation",
        source: "host_manager"
      });
    }
    if (input.releasePreviousTarget) {
      await this.terminateRuntime({ target: input.releasePreviousTarget, confirmed: true }, signal);
    }
    return this.createRuntime({
      accelerator: input.targetAccelerator,
      variant: input.variant,
      highMem: input.highMem,
      sessionName: input.sessionName,
      confirmedCost: true
    }, signal);
  }
  async restartKernel(sessionName, signal) {
    const safeName = validateSessionName(sessionName);
    const lockKey = `restart:${safeName}`;
    if (this.busyOps.has(lockKey)) {
      throw classifyColabError(new Error(`正在重启内核 ${safeName}`), { defaultLayer: "gpu_runtime", source: "host_manager" });
    }
    const settings = this.store.getSettings();
    this.busyOps.add(lockKey);
    try {
      await this.activeProvider().restartKernel(safeName, {
        authProvider: settings.authProvider,
        signal
      });
      const overview = await this.getOverview({ forceRefresh: true, signal });
      return {
        ok: true,
        message: `已重启会话 ${safeName} 的远程内核`,
        target: safeName,
        overview
      };
    } catch (err) {
      throw this.recordError(err, "gpu_runtime");
    } finally {
      this.busyOps.delete(lockKey);
    }
  }
  async getMetrics(sessionName, signal) {
    const safeName = validateSessionName(sessionName);
    const settings = this.store.getSettings();
    try {
      const metrics = await this.activeProvider().getMetrics(safeName, {
        authProvider: settings.authProvider,
        signal
      });
      const current = this.lastOverviewCache;
      const session = current?.runtimes.find((r) => r.name === safeName);
      let clientConnectedSeconds = null;
      let estimatedSessionCu = null;
      if (session?.clientConnectedAt) {
        clientConnectedSeconds = Math.max(0, Math.round((Date.now() - Date.parse(session.clientConnectedAt)) / 1000));
      }
      const uptime = metrics.runtimeUptimeSeconds ?? clientConnectedSeconds;
      if (uptime !== null && session?.consumptionRateHourly && session.consumptionRateHourly > 0) {
        estimatedSessionCu = Math.round(uptime / 3600 * session.consumptionRateHourly * 100) / 100;
      }
      return {
        ...metrics,
        clientConnectedSeconds,
        estimatedSessionCu
      };
    } catch (err) {
      const diag = this.recordError(err, "gpu_runtime");
      return {
        target: safeName,
        sampledAt: new Date().toISOString(),
        provenance: "unavailable",
        available: false,
        unavailableReason: diag.message,
        connectionHealthy: false
      };
    }
  }
  async startAuthLogin() {
    const settings = this.store.getSettings();
    return this.activeProvider().startAuthLogin({ authProvider: settings.authProvider });
  }
  async signOut(signal) {
    const settings = this.store.getSettings();
    const prevKey = this.lastOverviewCache?.account.accountKey ?? null;
    await this.activeProvider().signOut({ authProvider: settings.authProvider, signal });
    this.cachedEmail = null;
    this.cachedScopes = null;
    this.cachedExpiresIn = null;
    this.lastWhoamiAt = 0;
    this.lastError = null;
    this.lastOverviewCache = null;
    this.recentCapacityLimitedGpus.clear();
    this.stopAvailabilityProbe();
    this.waitlistGeneration++;
    this.clearWaitlistPolling();
    this.clearWaitlistAutoReleaseTimer();
    this.waitlist = createIdleWaitlistState();
    this.store.clearAccountCache(prevKey);
    this.store.clearDiagnostics();
    this.cachedAccountKey = null;
    this.setRuntimeState("DISCONNECTED");
    this.syncProbeScheduler();
    const overview = await this.getOverview({ forceRefresh: true, signal });
    return {
      ok: true,
      message: "已退出当前 Google 授权并清理本账户本地缓存",
      overview
    };
  }
  getSettings() {
    return this.store.getSettings();
  }
  updateSettings(patch) {
    const updated = this.store.updateSettings(patch);
    this.lastOverviewCache = null;
    this.syncProbeScheduler();
    return updated;
  }
  resetSettings() {
    const reset = this.store.resetSettings();
    this.lastOverviewCache = null;
    this.syncProbeScheduler();
    return reset;
  }
  clearCache() {
    this.lastWhoamiAt = 0;
    this.lastOverviewCache = null;
    this.recentCapacityLimitedGpus.clear();
    this.store.clearAccountCache();
    return { cleared: true };
  }
  clearDiagnostics() {
    this.lastError = null;
    this.store.clearDiagnostics();
    return { cleared: true };
  }
  dispose() {
    this.disposed = true;
    this.clearProbeTimer();
    this.probeAbortController?.abort();
    this.probeAbortController = null;
    this.probeRunning = false;
    this.waitlistGeneration++;
    this.clearWaitlistPolling();
    this.clearWaitlistAutoReleaseTimer();
    this.liveProvider.dispose();
    this.mockProvider?.dispose();
    this.busyOps.clear();
    this.inflightOverview = null;
  }
}
function isDiagnosticError(value) {
  return typeof value === "object" && value !== null && "code" in value && "layer" in value && "requestId" in value;
}

// src/index.ts
var name = "dsh-colab-manager";
var inject = [];
function jsonOk(value) {
  const safeValue = stripSecretFields(value);
  const payload = { ok: true, value: safeValue };
  return Response.json(payload, {
    status: 200,
    headers: { "cache-control": "no-store" }
  });
}
function jsonErr(err) {
  const diag = typeof err === "object" && err !== null && "code" in err && "layer" in err && "requestId" in err ? err : classifyColabError(err, { source: "host_manager", defaultLayer: "local_client" });
  const payload = { ok: false, error: stripSecretFields(diag) };
  return Response.json(payload, {
    status: 200,
    headers: { "cache-control": "no-store" }
  });
}
async function readJsonBody(request) {
  if (request.method === "GET" || request.method === "HEAD")
    return {};
  const text = await request.text();
  if (!text.trim())
    return {};
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("请求体不是合法的 JSON");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("请求体必须为 JSON 对象");
  }
  return parsed;
}
function apply(ctx, config = {}) {
  const manager = new ColabManagerHost(config);
  ctx.effect(() => () => {
    manager.dispose();
  }, "dsh-colab-manager: host lifecycle");
  ctx.inject(["connection"], (scopedCtx) => {
    const conn = scopedCtx.get("connection");
    const register = conn?.fetch?.register?.bind(conn.fetch);
    if (typeof register !== "function") {
      ctx.logger?.warn?.("[dsh-colab-manager] ctx.connection.fetch.register unavailable; routes not mounted");
      return;
    }
    const mount = (routePath, methods, handler) => {
      scopedCtx.effect(() => register({
        path: routePath,
        methods,
        requestBody: "buffered",
        fetch: async (request) => {
          try {
            return await handler(request);
          } catch (err) {
            return jsonErr(err);
          }
        }
      }), `dsh-colab-manager: ${routePath}`);
    };
    mount("/api/dsh-colab-manager/overview", ["GET", "POST"], async (request) => {
      const body = await readJsonBody(request);
      const value = await manager.getOverview({
        forceRefresh: Boolean(body.forceRefresh),
        signal: request.signal
      });
      return jsonOk(value);
    });
    mount("/api/dsh-colab-manager/sessions", ["GET", "POST"], async (request) => {
      const value = await manager.getSessionsAndDiagnostics(request.signal);
      return jsonOk(value);
    });
    mount("/api/dsh-colab-manager/runtime/create", ["POST"], async (request) => {
      const body = await readJsonBody(request);
      const value = await manager.createRuntime(body, request.signal);
      return jsonOk(value);
    });
    mount("/api/dsh-colab-manager/runtime/connect", ["POST"], async (request) => {
      const body = await readJsonBody(request);
      if (typeof body.target !== "string" || !body.target.trim()) {
        throw new Error("缺少 target 参数");
      }
      const value = await manager.connectExistingRuntime(body.target, request.signal);
      return jsonOk(value);
    });
    mount("/api/dsh-colab-manager/runtime/disconnect", ["POST"], async (request) => {
      const value = await manager.disconnectClient(request.signal);
      return jsonOk(value);
    });
    mount("/api/dsh-colab-manager/runtime/reconnect", ["POST"], async (request) => {
      const body = await readJsonBody(request);
      const target = typeof body.target === "string" ? body.target : undefined;
      const value = await manager.reconnectRuntime(target, request.signal);
      return jsonOk(value);
    });
    mount("/api/dsh-colab-manager/runtime/terminate", ["POST"], async (request) => {
      const body = await readJsonBody(request);
      if (typeof body.target !== "string" || !body.target.trim()) {
        throw new Error("缺少 target 参数");
      }
      const value = await manager.terminateRuntime({ target: body.target, confirmed: body.confirmed === true }, request.signal);
      return jsonOk(value);
    });
    mount("/api/dsh-colab-manager/runtime/switch", ["POST"], async (request) => {
      const body = await readJsonBody(request);
      const value = await manager.switchGpu(body, request.signal);
      return jsonOk(value);
    });
    mount("/api/dsh-colab-manager/runtime/restart-kernel", ["POST"], async (request) => {
      const body = await readJsonBody(request);
      if (typeof body.sessionName !== "string" || !body.sessionName.trim()) {
        throw new Error("缺少 sessionName 参数");
      }
      const value = await manager.restartKernel(body.sessionName, request.signal);
      return jsonOk(value);
    });
    mount("/api/dsh-colab-manager/runtime/metrics", ["POST"], async (request) => {
      const body = await readJsonBody(request);
      if (typeof body.sessionName !== "string" || !body.sessionName.trim()) {
        throw new Error("缺少 sessionName 参数");
      }
      const value = await manager.getMetrics(body.sessionName, request.signal);
      return jsonOk(value);
    });
    mount("/api/dsh-colab-manager/auth/login", ["POST"], async () => {
      const value = await manager.startAuthLogin();
      return jsonOk(value);
    });
    mount("/api/dsh-colab-manager/auth/logout", ["POST"], async (request) => {
      const value = await manager.signOut(request.signal);
      return jsonOk(value);
    });
    mount("/api/dsh-colab-manager/settings/get", ["GET", "POST"], async () => {
      return jsonOk(manager.getSettings());
    });
    mount("/api/dsh-colab-manager/settings/update", ["POST"], async (request) => {
      const body = await readJsonBody(request);
      return jsonOk(manager.updateSettings(body));
    });
    mount("/api/dsh-colab-manager/settings/reset", ["POST"], async () => {
      return jsonOk(manager.resetSettings());
    });
    mount("/api/dsh-colab-manager/cache/clear", ["POST"], async () => {
      return jsonOk(manager.clearCache());
    });
    mount("/api/dsh-colab-manager/diagnostics/clear", ["POST"], async () => {
      return jsonOk(manager.clearDiagnostics());
    });
    mount("/api/dsh-colab-manager/availability/probe", ["POST"], async (request) => {
      const body = await readJsonBody(request);
      const targets = Array.isArray(body.targets) ? body.targets.filter((x) => typeof x === "string") : undefined;
      return jsonOk(manager.startAvailabilityProbe(targets));
    });
    mount("/api/dsh-colab-manager/availability/stop", ["POST"], async () => {
      return jsonOk(manager.stopAvailabilityProbe());
    });
    mount("/api/dsh-colab-manager/availability/status", ["GET", "POST"], async () => {
      return jsonOk(manager.getAvailabilityProbeStatus());
    });
    mount("/api/dsh-colab-manager/waitlist/start", ["POST"], async (request) => {
      const body = await readJsonBody(request);
      return jsonOk(await manager.startWaitlist(body));
    });
    mount("/api/dsh-colab-manager/waitlist/stop", ["POST"], async () => {
      return jsonOk(await manager.stopWaitlist());
    });
    mount("/api/dsh-colab-manager/waitlist/acknowledge", ["POST"], async () => {
      return jsonOk(await manager.acknowledgeWaitlist());
    });
    mount("/api/dsh-colab-manager/waitlist/release", ["POST"], async () => {
      return jsonOk(await manager.releaseWaitlist());
    });
    mount("/api/dsh-colab-manager/waitlist/status", ["GET", "POST"], async () => {
      return jsonOk(manager.getWaitlistState());
    });
    mount("/api/dsh-colab-manager/mock/scenario", ["POST"], async (request) => {
      const body = await readJsonBody(request);
      const scenario = body.scenario === null ? null : typeof body.scenario === "string" ? body.scenario : null;
      return jsonOk(manager.setMockScenario(scenario));
    });
    ctx.logger?.info?.("[dsh-colab-manager] Host Fetch routes mounted under /api/dsh-colab-manager/*");
  });
}
export {
  withSafeRetry,
  transitionRuntime,
  transitionAuth,
  sumBurnRates,
  stripSecretFields,
  redactSensitiveText,
  name,
  maskEmail,
  inject,
  getGpuCatalogEntry,
  formatEstimatedDuration,
  formatElapsedClock,
  estimateRemainingHours,
  deriveConnectionBadge,
  classifyColabError,
  canTransitionRuntime,
  canTransitionAuth,
  calculateQuotaProgress,
  apply,
  PluginStateStore,
  MockColabProvider,
  LocalModelServiceAdapter,
  GPU_CATALOG,
  ColabManagerHost,
  ColabCliProvider
};
