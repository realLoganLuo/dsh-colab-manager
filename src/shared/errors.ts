/**
 * Structured diagnostic error taxonomy covering Google Auth, Colab Quota, Runtime Allocation,
 * Kernel/WebSocket transport, Local Proxy/Model Bootstrap (`colab-qwen4`), and DSH Host layers.
 */
import { redactSensitiveText } from './privacy.js'
import type { DiagnosticError, DiagnosticLayer } from './types.js'

export interface ClassifyContext {
  readonly source?: DiagnosticError['source']
  readonly requestId?: string
  readonly defaultLayer?: DiagnosticLayer
  readonly httpStatus?: number
  readonly retryAfterSeconds?: number
}

function makeRequestId(): string {
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
}

function extractHttpStatus(text: string, fallback?: number): number | undefined {
  if (typeof fallback === 'number') return fallback
  const m = /\b(?:HTTP|status(?:\s+code)?)\s*[:=]?\s*(401|403|404|412|429|500|502|503|504)\b/i.exec(text)
    ?? /\b(401|403|412|429|502|503|504)\s*[:\-]\s*/.exec(text)
  return m ? Number(m[1]) : undefined
}

function extractRetryAfter(text: string, fallback?: number): number | undefined {
  if (typeof fallback === 'number' && Number.isFinite(fallback) && fallback > 0) return fallback
  const m = /retry[-_ ]after\s*[:=]\s*(\d+)/i.exec(text)
  return m ? Number(m[1]) : undefined
}

export function classifyColabError(
  rawError: unknown,
  context: ClassifyContext = {},
): DiagnosticError {
  const rawText = rawError instanceof Error ? `${rawError.name}: ${rawError.message}` : String(rawError ?? 'Unknown error')
  const sanitized = redactSensitiveText(rawText)
  const status = extractHttpStatus(sanitized, context.httpStatus)
  const retryAfterSeconds = extractRetryAfter(sanitized, context.retryAfterSeconds)
  const requestId = context.requestId ?? makeRequestId()
  const timestamp = new Date().toISOString()
  const source = context.source ?? 'colab_provider'

  const build = (partial: Omit<DiagnosticError, 'id' | 'timestamp' | 'requestId' | 'technicalDetails' | 'source' | 'httpStatus' | 'retryAfterSeconds'> & {
    httpStatus?: number
    retryAfterSeconds?: number
  }): DiagnosticError => ({
    id: `err_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp,
    requestId,
    technicalDetails: sanitized.slice(0, 1600),
    source,
    ...partial,
    ...(partial.httpStatus ?? status ? { httpStatus: partial.httpStatus ?? status } : {}),
    ...(partial.retryAfterSeconds ?? retryAfterSeconds ? { retryAfterSeconds: partial.retryAfterSeconds ?? retryAfterSeconds } : {}),
  })

  // 1. Colab CLI missing
  if (/ENOENT|无法启动\s+colab|command not found.*colab|No module named ['"]colab_cli['"]/i.test(sanitized)) {
    return build({
      code: 'COLAB_CLI_NOT_FOUND',
      layer: 'local_client',
      severity: 'error',
      title: '未检测到官方 google-colab-cli',
      message: '本机尚未安装或无法定位官方 `google-colab-cli`（colab 命令）。',
      causes: ['尚未安装 `google-colab-cli`', '安装路径未在常见路径或 `DSH_COLAB_BIN` 中'],
      suggestions: [
        '执行 `uv tool install google-colab-cli` 或 `pip install google-colab-cli` 安装官方 CLI',
        '如无需本机 CLI，可开启“离线手动估算模式”并通过官方 Colab 网页管理资源',
      ],
      retryable: false,
    })
  }

  // 2. Model bootstrap / colab_proxy_error (Layer 6/7 — distinguish from GPU disconnect!)
  if (/Colab bootstrap failed|colab_proxy_error|DSH_COLAB_READY|llama-server/i.test(sanitized)) {
    const connLost = /Connection was lost/i.test(sanitized)
    return build({
      code: connLost ? 'COLAB_BOOTSTRAP_CONNECTION_LOST' : 'COLAB_PROXY_BOOTSTRAP_ERROR',
      layer: 'model_loading',
      severity: 'error',
      title: connLost ? '模型启动阶段连接中断 (Bootstrap Connection Lost)' : 'Colab 模型代理启动失败 (colab_proxy_error)',
      message: connLost
        ? '云端 Runtime 启动模型期间 Jupyter WebSocket 连接中断；这发生在模型引导层，不代表 Google 认证失效或额度耗尽。'
        : '本地 Colab 模型代理未能完成云端模型引导或隧道握手，返回 502。',
      causes: [
        connLost ? '长时间模型下载/加载期间 `jupyter_kernel_client` WebSocket 中断' : '云端模型引导脚本退出或隧道尚未就绪',
        '网络波动或本地代理超时导致模型层返回 HTTP 502',
      ],
      suggestions: [
        '先在「活跃会话」核对云端 GPU Runtime 是否仍存活或残留孤立会话，避免重复申请 GPU',
        '如存在残留的 `dsh-qwen4` 异常会话，先确认后执行「终止并释放」，再重试模型请求',
      ],
      retryable: true,
      httpStatus: status ?? 502,
    })
  }

  // 3. RuntimeError: Connection was lost (Layer 4/5)
  if (/Connection was lost|WebSocket.*closed|RemoteDisconnected/i.test(sanitized)) {
    return build({
      code: 'RUNTIME_CONNECTION_LOST',
      layer: 'gpu_runtime',
      severity: 'error',
      title: '与 Colab Runtime 的连接已中断',
      message: '远程内核通道连接丢失（Connection was lost），但云端 Runtime 可能仍在运行或正在被回收。',
      causes: ['本地网络或代理短暂抖动导致 WebSocket 断开', 'Google Colab 后端重启或回收了该运行时'],
      suggestions: [
        '先点击「刷新」核查云端真实 Runtime 状态，不要直接重复申请新 GPU',
        '若云端实例仍存活，优先使用「重新连接」恢复附着',
      ],
      retryable: true,
    })
  }

  // 4. Auth 401 / expired / revoked / missing scopes
  if (
    status === 401
    || /invalid_grant|invalid_token|Token has been expired|revoked|No access token|Unauthenticated|credentials/i.test(sanitized)
  ) {
    return build({
      code: 'GOOGLE_AUTH_EXPIRED',
      layer: 'google_auth',
      severity: 'error',
      title: 'Google 授权已失效或未登录',
      message: '当前 Google OAuth 凭据无效、已过期或已被撤销，需要重新授权。',
      causes: ['首次使用尚未完成 Google OAuth 登录', '授权令牌已过期或用户在 Google 账户中撤销了权限'],
      suggestions: [
        '点击「重新授权」完成官方 Google OAuth2 登录流程',
        '若使用 ADC 模式，请确认已授予 `colaboratory` 与 `userinfo.email` Scope',
      ],
      retryable: false,
      httpStatus: 401,
    })
  }

  // 5. Auth 403 / forbidden / scope missing
  if (status === 403 || /PERMISSION_DENIED|SERVICE_DISABLED|Forbidden/i.test(sanitized)) {
    return build({
      code: 'GOOGLE_PERMISSION_DENIED',
      layer: 'google_auth',
      severity: 'error',
      title: 'Google 接口权限受限 (HTTP 403)',
      message: '当前凭据无权访问目标 Colab 接口，或缺少必要 OAuth Scope。',
      causes: ['账户尚未在 colab.research.google.com 接受最新服务条款', 'OAuth 令牌缺少 `colaboratory` 权限或错误启用了 Public API 模式'],
      suggestions: [
        '使用浏览器打开 colab.research.google.com 登录一次以确认服务条款',
        '在设置中保持官方消费级 `oauth2` 通道，勿强制开启需要 GCP Quota Project 的 Public API',
      ],
      retryable: false,
      httpStatus: 403,
    })
  }

  // 6. Quota / Compute Units insufficient
  if (/insufficient.*compute|out of compute units|balance.*zero|额度不足|余额为\s*0/i.test(sanitized)) {
    return build({
      code: 'COMPUTE_UNITS_INSUFFICIENT',
      layer: 'account_quota',
      severity: 'warning',
      title: 'Compute Units 额度不足',
      message: '当前账户剩余 Compute Units 不足，无法分配付费 GPU 运行时。',
      causes: ['当前周期 Compute Units 已耗尽或已过 90 天有效期'],
      suggestions: [
        '在官方 Colab 页面核查账户订阅状态与 Compute Units 明细',
        '先释放不再使用的活跃 GPU 会话，或临时切换至标准 CPU 运行时',
      ],
      retryable: false,
    })
  }

  // 7. 412 / TooManyAssignments / GPU capacity unavailable
  if (
    status === 412
    || /TooManyAssignments|Allocation refused|precondition failed|Unable to allocate Colab GPU|no.*capacity|GPU.*unavailable/i.test(sanitized)
  ) {
    return build({
      code: 'GPU_ALLOCATION_REFUSED',
      layer: 'runtime_allocation',
      severity: 'warning',
      title: 'GPU 分配被拒绝或当前容量受限 (HTTP 412)',
      message: 'Google Colab 拒绝了本次运行时分配：可能已达到并发会话上限，或目标 GPU 当前库存紧张。',
      causes: ['当前账户同时运行的会话数达到平台限制', '所选高端 GPU（如 H100 / G4 / A100）当前区域容量不足'],
      suggestions: [
        '先在「活跃会话」检查并释放闲置或孤立的 Runtime',
        '等待片刻后手动重试，或改选其他有申请资格的 GPU（如 L4 / T4）',
      ],
      retryable: false,
      httpStatus: 412,
    })
  }

  // 8. Runtime reclaimed / 404
  if (status === 404 || /Session.*not found|runtime.*reclaimed|runtime.*pruned|已回收/i.test(sanitized)) {
    return build({
      code: 'RUNTIME_RECLAIMED',
      layer: 'gpu_runtime',
      severity: 'warning',
      title: '远程 Runtime 已被平台回收或不存在',
      message: '该 Colab 运行时在云端已结束（可能因空闲超时、达到最长运行时限或资源回收）。',
      causes: ['超出空闲或最大会话时长被 Google Colab 回收', '在其他设备或浏览器标签页中被手动终止'],
      suggestions: ['点击「刷新」同步最新云端会话列表', '如需继续工作，请手动重新申请并连接新的 Runtime'],
      retryable: false,
      httpStatus: 404,
    })
  }

  // 9. Rate limit 429
  if (status === 429 || /Too Many Requests|rate limit/i.test(sanitized)) {
    return build({
      code: 'RATE_LIMITED',
      layer: context.defaultLayer ?? 'runtime_allocation',
      severity: 'warning',
      title: '触发 Google 请求频率限制 (HTTP 429)',
      message: '短时间内请求过于频繁，已被远端限流。',
      causes: ['连续多次手动刷新或并发请求触发频率保护'],
      suggestions: [
        retryAfterSeconds ? `请等待至少 ${retryAfterSeconds} 秒后再重试` : '请等待 30–60 秒后再手动刷新',
        '在设置中适当调大刷新间隔或切换为手动刷新',
      ],
      retryable: true,
      httpStatus: 429,
      retryAfterSeconds,
    })
  }

  // 10. HTTP 502 / 503 / 504 / 500
  if (status && status >= 500 && status <= 504) {
    const isAssign503 = status === 503 && (
      context.defaultLayer === 'runtime_allocation'
      || /\/tun\/m\/assign|Failed to issue request POST.*assign/i.test(sanitized)
    )
    if (isAssign503) {
      return build({
        code: 'GPU_ALLOCATION_SERVICE_UNAVAILABLE',
        layer: 'runtime_allocation',
        severity: 'warning',
        title: 'Google Colab 暂时无法分配该 GPU 规格 (HTTP 503)',
        message: 'Google Colab 分配接口返回 503 Service Unavailable：所选 GPU 型号或高内存规格当前容量紧张或后端瞬时不可用。',
        causes: [
          '目标高端 GPU（如 A100 / H100 / G4）或勾选的高内存（High-RAM）规格当前区域暂无可用库存',
          'Google Colab 分配服务短时过载返回 503',
        ],
        suggestions: [
          '尝试取消勾选「高内存」后重新申请标准规格',
          '或先改选 L4 / T4 等库存更充裕的 GPU，稍后再尝试 A100 / H100',
          '点击「刷新」确认云端无残留实例后再手动重试',
        ],
        retryable: true,
        httpStatus: 503,
      })
    }
    return build({
      code: `HTTP_${status}`,
      layer: status === 502 ? 'model_inference' : (context.defaultLayer ?? 'gpu_runtime'),
      severity: 'error',
      title: `远端网关或服务异常 (HTTP ${status})`,
      message: status === 502
        ? '网关收到无效响应（HTTP 502）。若是模型服务返回，请先区分模型代理异常与 GPU Runtime 状态。'
        : `Google Colab 或中间代理返回服务端错误（HTTP ${status}）。`,
      causes: ['Google Colab 边缘代理或后端服务瞬时波动', '本地 HTTP/HTTPS 代理不稳定或远端服务正在重启'],
      suggestions: ['先刷新查看真实 Runtime 状态', '检查本地网络/代理连通性后手动重试安全查询请求'],
      retryable: true,
      httpStatus: status,
    })
  }

  // 11. Timeout
  if (/timed out|timeout|ETIMEDOUT|操作超时/i.test(sanitized)) {
    return build({
      code: 'CONNECTION_TIMEOUT',
      layer: context.defaultLayer ?? 'local_client',
      severity: 'error',
      title: '连接或分配请求超时',
      message: '等待远端响应超过时限。若为创建请求，请先查询云端实际状态以防重复分配！',
      causes: ['网络延迟过高或代理链路阻断', '目标 GPU 队列分配耗时较长'],
      suggestions: [
        '优先点击「刷新」核实云端是否已经成功分配了会话，切勿盲目重复点击创建',
        '检查系统代理与到 colab.research.google.com 的连通性',
      ],
      retryable: true,
    })
  }

  // 12. DNS / Network unreachable
  if (/ENOTFOUND|ECONNREFUSED|ECONNRESET|EAI_AGAIN|NameResolutionError|Failed to establish a new connection|network/i.test(sanitized)) {
    return build({
      code: 'NETWORK_ERROR',
      layer: 'local_client',
      severity: 'error',
      title: '网络连接或 DNS 解析失败',
      message: '本机无法连接到 Google Colab 服务，请检查网络或代理配置。',
      causes: ['本地无网络连接或 DNS 解析失败', '代理工具未运行或端口不可用'],
      suggestions: ['确认可以访问 https://colab.research.google.com', '修复网络或代理后点击「重试」'],
      retryable: true,
    })
  }

  // 13. Unsupported capability
  if (/UnsupportedCapability|不支持此能力/i.test(sanitized)) {
    return build({
      code: 'UNSUPPORTED_CAPABILITY',
      layer: context.defaultLayer ?? 'local_client',
      severity: 'info',
      title: '当前 Provider 或官方接口不支持该能力',
      message: sanitized,
      causes: ['Google Colab 消费级接口未开放此项官方能力'],
      suggestions: ['使用面板提供的官方网页跳转或手动降级方案'],
      retryable: false,
    })
  }

  return build({
    code: 'UNKNOWN_ERROR',
    layer: context.defaultLayer ?? 'local_client',
    severity: 'error',
    title: '操作执行失败',
    message: sanitized || '发生未知错误',
    causes: ['远端返回未分类错误或本地子进程异常退出'],
    suggestions: ['展开下方技术详情并复制脱敏日志以定位根因', '刷新状态确认当前资源未受影响后重试'],
    retryable: false,
  })
}
