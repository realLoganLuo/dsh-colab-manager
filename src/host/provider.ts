/**
 * Provider abstraction (`ColabProvider`) decoupling core business logic from
 * the concrete backend (`ColabCliProvider` for official google-colab-cli vs.
 * gated `MockColabProvider` for automated tests and explicit fault simulation).
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { accessSync, constants, existsSync, readFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { classifyColabError } from '../shared/errors.js'
import { redactSensitiveText } from '../shared/privacy.js'
import type {
  CreateRuntimeInput,
  GpuMetricsSnapshot,
  GpuProbeRecord,
  MockScenarioId,
  ProviderCapabilities,
} from '../shared/types.js'

const GPU_ALLOWLIST = new Set(['H100', 'G4', 'A100', 'L4', 'T4'])
const TPU_ALLOWLIST = new Set(['V6E1', 'V5E1'])
export const HIGH_MEM_ONLY = new Set(['H100', 'G4', 'L4', 'V5E1', 'V6E1'])
const SESSION_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/
const TARGET_RE = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/

export function makeProbeTargetKey(accelerator: string, highMem: boolean): string {
  const up = accelerator.trim().toUpperCase()
  return highMem && !HIGH_MEM_ONLY.has(up) ? `${up}:hm` : up
}

export function parseProbeTargetKey(rawKey: string): { readonly accelerator: string; readonly highMem: boolean; readonly targetKey: string } | null {
  const trimmed = rawKey.trim()
  if (!trimmed) return null
  const [accPart, shapePart] = trimmed.split(':')
  const accelerator = (accPart ?? '').trim().toUpperCase()
  if (!GPU_ALLOWLIST.has(accelerator)) return null
  const wantHm = (shapePart ?? '').trim().toLowerCase() === 'hm'
  const highMem = wantHm && !HIGH_MEM_ONLY.has(accelerator)
  return {
    accelerator,
    highMem,
    targetKey: makeProbeTargetKey(accelerator, highMem),
  }
}

export interface RawBridgeAccount {
  authenticated: boolean
  authState?: string
  authProvider?: string
  email?: string
  scopes?: string[]
  expiresInSeconds?: number
  error?: string
  whoamiWarning?: string
}

export interface RawBridgeCcu {
  currentBalance?: number | null
  consumptionRateHourly?: number | null
  assignmentsCount?: number | null
  eligibleGpus?: string[] | null
  eligibleTpus?: string[] | null
}

export interface RawBridgeSession {
  name: string | null
  isOrphan: boolean
  endpoint: string
  accelerator: string
  hardwareLabel: string
  variant: 'GPU' | 'TPU' | 'DEFAULT'
  shape: string
  supportsHighMemChoice: boolean
  colabWebUrl: string
  tokenExpiresInSeconds?: number | null
  kernelStatus?: string | null
  startedAt?: string | null
  lastExecution?: {
    file?: string | null
    cell?: string | null
    time?: string | null
  } | null
}

export interface RawProviderSnapshot {
  readonly fetchedAt: string
  readonly cliInstalled: boolean
  readonly cliVersion: string | null
  readonly apiMode: 'tunnel' | 'public' | 'mock'
  readonly account: RawBridgeAccount
  readonly ccu: RawBridgeCcu | null
  readonly sessions: RawBridgeSession[]
  readonly missingRequiredScopes?: string[]
}

export interface NormalizedCreateRequest {
  readonly accelerator: string
  readonly variant: 'GPU' | 'TPU' | 'CPU'
  readonly highMem: boolean
  readonly sessionName: string
}

export interface ColabProvider {
  getCapabilities(): ProviderCapabilities
  fetchSnapshot(options: {
    readonly includeAccount: boolean
    readonly authProvider: 'oauth2' | 'adc'
    readonly signal?: AbortSignal
  }): Promise<RawProviderSnapshot>
  listRuntimes(options: {
    readonly authProvider: 'oauth2' | 'adc'
    readonly signal?: AbortSignal
  }): Promise<{ readonly fetchedAt: string; readonly sessions: RawBridgeSession[] }>
  createRuntime(
    req: NormalizedCreateRequest,
    options: { readonly authProvider: 'oauth2' | 'adc'; readonly signal?: AbortSignal },
  ): Promise<{ readonly sessionName: string; readonly accelerator: string }>
  probeAcceleratorCapacity(
    req: NormalizedCreateRequest,
    options: { readonly authProvider: 'oauth2' | 'adc'; readonly signal?: AbortSignal },
  ): Promise<GpuProbeRecord>
  terminateRuntime(
    target: string,
    options: { readonly authProvider: 'oauth2' | 'adc'; readonly signal?: AbortSignal },
  ): Promise<void>
  restartKernel(
    sessionName: string,
    options: { readonly authProvider: 'oauth2' | 'adc'; readonly signal?: AbortSignal },
  ): Promise<void>
  getMetrics(
    sessionName: string,
    options: { readonly authProvider: 'oauth2' | 'adc'; readonly signal?: AbortSignal },
  ): Promise<GpuMetricsSnapshot>
  startAuthLogin(options: { readonly authProvider: 'oauth2' | 'adc' }): Promise<{ readonly started: boolean; readonly message: string }>
  signOut(options: { readonly authProvider: 'oauth2' | 'adc'; readonly signal?: AbortSignal }): Promise<{ readonly cleared: boolean }>
  dispose(): void
}

export function validateSessionName(raw: string): string {
  const trimmed = raw.trim()
  if (!SESSION_NAME_RE.test(trimmed)) {
    throw new Error('会话名仅支持字母、数字、点、下划线与短横线（1–64 个字符）')
  }
  return trimmed
}

export function validateTarget(raw: string): string {
  const trimmed = raw.trim()
  if (!TARGET_RE.test(trimmed)) {
    throw new Error('无效的 Runtime 标识或 Endpoint')
  }
  return trimmed
}

export function normalizeCreateRequest(req: CreateRuntimeInput): NormalizedCreateRequest {
  const accel = String(req.accelerator ?? '').trim().toUpperCase()
  let variant: 'GPU' | 'TPU' | 'CPU'
  if (accel === 'CPU' || accel === 'NONE') {
    variant = 'CPU'
  } else if (GPU_ALLOWLIST.has(accel)) {
    variant = 'GPU'
  } else if (TPU_ALLOWLIST.has(accel)) {
    variant = 'TPU'
  } else {
    throw new Error(`不支持的计算资源类型: ${accel || '(空)'}`)
  }

  if (req.variant && req.variant !== variant) {
    throw new Error(`硬件 ${accel} 与类型 ${req.variant} 不匹配`)
  }

  const highMem = Boolean(req.highMem) && !HIGH_MEM_ONLY.has(accel)
  const suffix = Math.random().toString(16).slice(2, 6)
  const sessionName = req.sessionName && req.sessionName.trim().length > 0
    ? validateSessionName(req.sessionName)
    : `dsh-cm-${accel.toLowerCase()}-${suffix}`

  return {
    accelerator: accel === 'NONE' ? 'CPU' : accel,
    variant,
    highMem,
    sessionName,
  }
}

function isExecutableFile(candidate: string): boolean {
  try {
    accessSync(candidate, constants.X_OK)
    return true
  } catch {
    return false
  }
}

export function resolveColabBinary(configured?: string): string | null {
  const home = os.homedir()
  const ext = process.platform === 'win32' ? '.exe' : ''
  const candidates = [
    configured,
    process.env.DSH_COLAB_BIN,
    path.join(home, '.local', 'bin', `colab${ext}`),
    path.join(home, '.local', 'share', 'uv', 'tools', 'google-colab-cli', 'bin', `colab${ext}`),
    '/opt/homebrew/bin/colab',
    '/usr/local/bin/colab',
  ].filter((x): x is string => typeof x === 'string' && x.trim().length > 0)

  for (const candidate of candidates) {
    if (isExecutableFile(candidate)) return candidate
  }
  return null
}

export function resolveColabPython(colabBin: string | null, configured?: string): string | null {
  if (configured && isExecutableFile(configured)) return configured
  if (process.env.DSH_COLAB_PYTHON && isExecutableFile(process.env.DSH_COLAB_PYTHON)) {
    return process.env.DSH_COLAB_PYTHON
  }

  if (colabBin && path.isAbsolute(colabBin) && existsSync(colabBin)) {
    try {
      const firstLine = readFileSync(colabBin, 'utf8').split(/\r?\n/, 1)[0] ?? ''
      if (firstLine.startsWith('#!')) {
        const shebang = firstLine.slice(2).trim().split(/\s+/)
        if (shebang[0] && isExecutableFile(shebang[0]) && !shebang[0].endsWith('/env')) {
          return shebang[0]
        }
      }
    } catch {
      // ignore and fall back
    }
  }

  const home = os.homedir()
  const uvPython = path.join(home, '.local', 'share', 'uv', 'tools', 'google-colab-cli', 'bin', 'python')
  if (isExecutableFile(uvPython)) return uvPython
  return null
}

function defaultBridgeScriptPath(): string {
  const here = path.dirname(fileURLToPath(import.meta.url))
  const candidates = [
    path.resolve(here, '..', 'scripts', 'colab_bridge.py'),
    path.resolve(here, '..', '..', 'scripts', 'colab_bridge.py'),
  ]
  for (const c of candidates) {
    if (existsSync(c)) return c
  }
  return candidates[0]
}

export interface ColabCliProviderOptions {
  readonly colabBin?: string
  readonly colabPython?: string
  readonly bridgeScriptPath?: string
  readonly commandTimeoutMs?: number
  readonly createTimeoutMs?: number
}

export class ColabCliProvider implements ColabProvider {
  private readonly colabBin: string | null
  private readonly colabPython: string | null
  private readonly bridgeScriptPath: string
  private readonly commandTimeoutMs: number
  private readonly createTimeoutMs: number
  private readonly children = new Set<ChildProcess>()
  private disposed = false

  constructor(options: ColabCliProviderOptions = {}) {
    this.colabBin = resolveColabBinary(options.colabBin)
    this.colabPython = resolveColabPython(this.colabBin, options.colabPython)
    this.bridgeScriptPath = options.bridgeScriptPath ?? defaultBridgeScriptPath()
    this.commandTimeoutMs = options.commandTimeoutMs ?? 30_000
    this.createTimeoutMs = options.createTimeoutMs ?? 55_000
  }

  getCapabilities(): ProviderCapabilities {
    const installed = Boolean(this.colabBin && this.colabPython)
    return {
      providerId: 'google-colab-cli',
      isMock: false,
      auth: {
        level: installed ? 'supported' : 'unsupported',
        reason: installed
          ? '官方 google-colab-cli OAuth2（系统 Keychain）或 ADC 认证'
          : '本机尚未检测到 google-colab-cli，请按引导安装或使用手动估算模式',
      },
      accountEntitlements: {
        level: 'partial',
        reason: '可获取已授权邮箱与 Scope；消费级接口不返回套餐名称、月度发放额与 90 天单笔到期日',
      },
      quotaBalance: {
        level: installed ? 'supported' : 'unsupported',
        reason: '通过官方 /tun/m/ccu-info 实时获取剩余 Compute Units 与当前消耗速率',
      },
      eligibleAccelerators: {
        level: installed ? 'supported' : 'unsupported',
        reason: '通过官方 /tun/m/ccu-info 实时获取账户有资格申请的 GPU/TPU 列表',
      },
      liveGpuInventory: {
        level: 'unsupported',
        reason: 'Google Colab 官方未提供实时 GPU 库存查询接口；实际分配以官方申请结果为准',
      },
      listRuntimes: {
        level: installed ? 'supported' : 'unsupported',
        reason: '通过官方 /tun/m/assignments 同步当前账户活跃 Runtime 列表',
      },
      createRuntime: {
        level: installed ? 'supported' : 'unsupported',
        reason: '通过官方 `colab new` 创建指定 GPU/TPU/CPU 运行时',
      },
      connectRuntime: {
        level: installed ? 'supported' : 'unsupported',
        reason: '附着至已有活跃 Runtime 并支持通过官方 `colab url` 在 DSH 内置浏览器打开',
      },
      disconnectRuntime: {
        level: 'supported',
        reason: '仅断开本插件客户端附着状态，不终止云端 VM',
      },
      terminateRuntime: {
        level: installed ? 'supported' : 'unsupported',
        reason: '通过官方 `colab stop` 终止云端 Runtime 并释放计算资源',
      },
      gpuMetrics: {
        level: installed ? 'partial' : 'unsupported',
        reason: '仅对用户选中的 IDLE 受管 Runtime 执行轻量只读采样，BUSY 或外部会话跳过采样以防干扰',
      },
    }
  }

  dispose(): void {
    this.disposed = true
    for (const child of this.children) {
      try {
        child.kill('SIGTERM')
      } catch {
        // ignore
      }
    }
    this.children.clear()
  }

  private runProcess(
    bin: string,
    args: string[],
    timeoutMs: number,
    signal?: AbortSignal,
    extraEnv: Record<string, string> = {},
  ): Promise<{ code: number; stdout: string; stderr: string }> {
    if (this.disposed) {
      return Promise.reject(new Error('Provider disposed'))
    }
    return new Promise((resolve, reject) => {
      const child = spawn(bin, args, {
        shell: false,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: {
          ...process.env,
          PYTHONUNBUFFERED: '1',
          NO_COLOR: '1',
          ...extraEnv,
        },
      })
      this.children.add(child)
      let stdout = ''
      let stderr = ''
      let settled = false

      const cleanup = () => {
        this.children.delete(child)
        if (timer) clearTimeout(timer)
        if (signal) signal.removeEventListener('abort', onAbort)
      }

      const onAbort = () => {
        if (settled) return
        settled = true
        try {
          child.kill('SIGTERM')
        } catch {
          // ignore
        }
        cleanup()
        reject(new Error('Request aborted'))
      }

      if (signal) {
        if (signal.aborted) {
          onAbort()
          return
        }
        signal.addEventListener('abort', onAbort, { once: true })
      }

      const timer = timeoutMs > 0
        ? setTimeout(() => {
            if (settled) return
            settled = true
            try {
              child.kill('SIGTERM')
            } catch {
              // ignore
            }
            cleanup()
            reject(new Error(`Connection timeout after ${Math.round(timeoutMs / 1000)}s`))
          }, timeoutMs)
        : null

      child.stdout.on('data', (c: Buffer) => { stdout += c.toString('utf8') })
      child.stderr.on('data', (c: Buffer) => { stderr += c.toString('utf8') })
      child.once('error', (err) => {
        if (settled) return
        settled = true
        cleanup()
        reject(new Error(`ENOENT: 无法启动 ${path.basename(bin)}: ${err.message}`))
      })
      child.once('exit', (code) => {
        if (settled) return
        settled = true
        cleanup()
        resolve({ code: code ?? 1, stdout, stderr })
      })
    })
  }

  private async runBridge<T>(args: string[], authProvider: 'oauth2' | 'adc', signal?: AbortSignal): Promise<T> {
    if (!this.colabPython) {
      throw new Error('ENOENT: 无法定位 google-colab-cli 的 Python 运行环境')
    }
    const res = await this.runProcess(
      this.colabPython,
      [this.bridgeScriptPath, '--auth', authProvider, ...args],
      this.commandTimeoutMs,
      signal,
    )
    const raw = res.stdout.trim()
    let parsed: { ok?: boolean; data?: T; error?: { code?: string; message?: string } } | null = null
    if (raw) {
      const lastLine = raw.split(/\r?\n/).pop() ?? raw
      try {
        parsed = JSON.parse(lastLine)
      } catch {
        parsed = null
      }
    }
    if (parsed && parsed.ok === true && parsed.data !== undefined) {
      return parsed.data
    }
    const detail = parsed?.error?.message || redactSensitiveText(res.stderr || res.stdout) || `Bridge exit ${res.code}`
    throw new Error(redactSensitiveText(detail))
  }

  async fetchSnapshot(options: {
    readonly includeAccount: boolean
    readonly authProvider: 'oauth2' | 'adc'
    readonly signal?: AbortSignal
  }): Promise<RawProviderSnapshot> {
    if (!this.colabBin || !this.colabPython) {
      return {
        fetchedAt: new Date().toISOString(),
        cliInstalled: false,
        cliVersion: null,
        apiMode: 'tunnel',
        account: {
          authenticated: false,
          authState: 'UNAUTHENTICATED',
          authProvider: options.authProvider,
          error: 'ENOENT: google-colab-cli 未安装',
        },
        ccu: null,
        sessions: [],
        missingRequiredScopes: ['https://www.googleapis.com/auth/colaboratory', 'https://www.googleapis.com/auth/userinfo.email'],
      }
    }

    const args = options.includeAccount ? ['overview', '--include-account'] : ['overview']
    const data = await this.runBridge<{
      fetchedAt: string
      cliVersion: string | null
      apiMode: 'tunnel' | 'public'
      account: RawBridgeAccount
      ccu: RawBridgeCcu | null
      activeSessions: RawBridgeSession[]
    }>(args, options.authProvider, options.signal)

    const scopes = Array.isArray(data.account.scopes) ? data.account.scopes : []
    const required = [
      'https://www.googleapis.com/auth/colaboratory',
      'https://www.googleapis.com/auth/userinfo.email',
    ]
    const missing = data.account.authenticated && scopes.length > 0
      ? required.filter((s) => !scopes.includes(s))
      : []

    return {
      fetchedAt: data.fetchedAt,
      cliInstalled: true,
      cliVersion: data.cliVersion,
      apiMode: data.apiMode,
      account: data.account,
      ccu: data.ccu,
      sessions: data.activeSessions,
      missingRequiredScopes: missing,
    }
  }

  async listRuntimes(options: {
    readonly authProvider: 'oauth2' | 'adc'
    readonly signal?: AbortSignal
  }): Promise<{ readonly fetchedAt: string; readonly sessions: RawBridgeSession[] }> {
    const data = await this.runBridge<{ fetchedAt: string; activeSessions: RawBridgeSession[] }>(
      ['sessions'],
      options.authProvider,
      options.signal,
    )
    return { fetchedAt: data.fetchedAt, sessions: data.activeSessions }
  }

  async createRuntime(
    req: NormalizedCreateRequest,
    options: { readonly authProvider: 'oauth2' | 'adc'; readonly signal?: AbortSignal },
  ): Promise<{ readonly sessionName: string; readonly accelerator: string }> {
    if (!this.colabBin) {
      throw new Error('ENOENT: 无法启动 colab，请先安装 google-colab-cli')
    }
    const args = ['--auth', options.authProvider, '--no-public-api', 'new', '-s', req.sessionName]
    if (req.variant === 'GPU') {
      args.push('--gpu', req.accelerator)
    } else if (req.variant === 'TPU') {
      args.push('--tpu', req.accelerator)
    }
    if (req.highMem) {
      args.push('--high-mem')
    }
    // Disable google-colab-cli's internal 3-retry exponential backoff (10s+20s+40s) so 503/capacity
    // failures fail fast in ~30-45s instead of hanging for 3+ minutes, honoring our no-auto-retry
    // policy on paid runtime creation.
    const res = await this.runProcess(
      this.colabBin,
      args,
      this.createTimeoutMs,
      options.signal,
      {
        COLAB_CLI_ASSIGN_RETRIES: '0',
        COLAB_CLI_REQUEST_TIMEOUT: '45',
      },
    )
    if (res.code !== 0) {
      throw new Error(redactSensitiveText(res.stderr || res.stdout) || `colab new 退出码 ${res.code}`)
    }
    return { sessionName: req.sessionName, accelerator: req.accelerator }
  }

  async probeAcceleratorCapacity(
    req: NormalizedCreateRequest,
    options: { readonly authProvider: 'oauth2' | 'adc'; readonly signal?: AbortSignal },
  ): Promise<GpuProbeRecord> {
    const targetKey = makeProbeTargetKey(req.accelerator, req.highMem)
    const checkedAt = new Date().toISOString()
    if (!this.colabBin) {
      return {
        targetKey,
        accelerator: req.accelerator,
        highMem: req.highMem,
        status: 'error',
        checkedAt,
        httpStatus: null,
        summary: '未检测到 google-colab-cli',
        source: 'probe',
      }
    }

    const args = ['--auth', options.authProvider, '--no-public-api', 'new', '-s', req.sessionName]
    if (req.variant === 'GPU') {
      args.push('--gpu', req.accelerator)
    } else if (req.variant === 'TPU') {
      args.push('--tpu', req.accelerator)
    }
    if (req.highMem) {
      args.push('--high-mem')
    }

    const res = await this.runProcess(
      this.colabBin,
      args,
      50_000,
      options.signal,
      {
        COLAB_CLI_ASSIGN_RETRIES: '0',
        COLAB_CLI_REQUEST_TIMEOUT: '40',
      },
    )

    if (res.code === 0) {
      // Immediately release the probe VM without propagating abort signal so we never leak a billable runtime.
      let releaseWarning = ''
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          await this.terminateRuntime(req.sessionName, { authProvider: options.authProvider })
          releaseWarning = ''
          break
        } catch (err) {
          releaseWarning = redactSensitiveText(err instanceof Error ? err.message : String(err))
        }
      }
      if (releaseWarning) {
        return {
          targetKey,
          accelerator: req.accelerator,
          highMem: req.highMem,
          status: 'available',
          checkedAt: new Date().toISOString(),
          httpStatus: 200,
          summary: `实测有资源（自动释放探测实例失败，请立即在会话页检查并释放 ${req.sessionName}）`,
          source: 'probe',
        }
      }
      return {
        targetKey,
        accelerator: req.accelerator,
        highMem: req.highMem,
        status: 'available',
        checkedAt: new Date().toISOString(),
        httpStatus: 200,
        summary: '实测有资源（探测实例已自动释放）',
        source: 'probe',
      }
    }

    const detail = redactSensitiveText(res.stderr || res.stdout) || `colab new 退出码 ${res.code}`
    const diag = classifyColabError(detail, { defaultLayer: 'runtime_allocation' })
    const isNoCapacity =
      diag.code === 'GPU_ALLOCATION_SERVICE_UNAVAILABLE'
      || diag.code === 'GPU_ALLOCATION_REFUSED'
      || diag.code === 'CONNECTION_TIMEOUT'

    if (isNoCapacity) {
      return {
        targetKey,
        accelerator: req.accelerator,
        highMem: req.highMem,
        status: 'no_capacity',
        checkedAt: new Date().toISOString(),
        httpStatus: diag.httpStatus ?? null,
        summary: diag.httpStatus ? `实测无容量 (HTTP ${diag.httpStatus})` : '实测无容量（分配超时）',
        source: 'probe',
      }
    }

    return {
      targetKey,
      accelerator: req.accelerator,
      highMem: req.highMem,
      status: 'error',
      checkedAt: new Date().toISOString(),
      httpStatus: diag.httpStatus ?? null,
      summary: diag.title,
      source: 'probe',
    }
  }

  async terminateRuntime(
    target: string,
    options: { readonly authProvider: 'oauth2' | 'adc'; readonly signal?: AbortSignal },
  ): Promise<void> {
    if (!this.colabBin) {
      throw new Error('ENOENT: 无法启动 colab，请先安装 google-colab-cli')
    }
    const safeTarget = validateTarget(target)
    const args = ['--auth', options.authProvider, '--no-public-api', 'stop', '-s', safeTarget]
    const res = await this.runProcess(this.colabBin, args, this.commandTimeoutMs, options.signal)
    if (res.code !== 0) {
      throw new Error(redactSensitiveText(res.stderr || res.stdout) || `colab stop 退出码 ${res.code}`)
    }
  }

  async restartKernel(
    sessionName: string,
    options: { readonly authProvider: 'oauth2' | 'adc'; readonly signal?: AbortSignal },
  ): Promise<void> {
    if (!this.colabBin) {
      throw new Error('ENOENT: 无法启动 colab，请先安装 google-colab-cli')
    }
    const safeName = validateSessionName(sessionName)
    const args = ['--auth', options.authProvider, '--no-public-api', 'restart-kernel', '-s', safeName]
    const res = await this.runProcess(this.colabBin, args, this.commandTimeoutMs, options.signal)
    if (res.code !== 0) {
      throw new Error(redactSensitiveText(res.stderr || res.stdout) || `colab restart-kernel 退出码 ${res.code}`)
    }
  }

  async getMetrics(
    sessionName: string,
    options: { readonly authProvider: 'oauth2' | 'adc'; readonly signal?: AbortSignal },
  ): Promise<GpuMetricsSnapshot> {
    const safeName = validateSessionName(sessionName)
    const raw = await this.runBridge<Omit<GpuMetricsSnapshot, 'provenance'>>(
      ['metrics', '--session', safeName],
      options.authProvider,
      options.signal,
    )
    return {
      ...raw,
      provenance: raw.available ? 'runtime_sampled' : 'unavailable',
    }
  }

  async startAuthLogin(options: { readonly authProvider: 'oauth2' | 'adc' }): Promise<{ readonly started: boolean; readonly message: string }> {
    if (!this.colabBin) {
      throw new Error('ENOENT: 未检测到 google-colab-cli，请先安装 `uv tool install google-colab-cli`')
    }
    if (options.authProvider === 'adc') {
      return {
        started: false,
        message: 'ADC 模式请在终端执行 `gcloud auth application-default login --scopes=openid,https://www.googleapis.com/auth/cloud-platform,https://www.googleapis.com/auth/userinfo.email,https://www.googleapis.com/auth/colaboratory` 完成授权，然后点击刷新。',
      }
    }
    // Launch official `colab sessions` non-blocking so InstalledAppFlow opens the system browser consent page.
    const child = spawn(this.colabBin, ['--auth', 'oauth2', 'sessions'], {
      shell: false,
      stdio: 'ignore',
      detached: true,
    })
    child.unref()
    return {
      started: true,
      message: '已启动官方 Google OAuth2 授权流程，请在弹出的系统浏览器中完成登录，完成后返回点击「刷新」。',
    }
  }

  async signOut(options: { readonly authProvider: 'oauth2' | 'adc'; readonly signal?: AbortSignal }): Promise<{ readonly cleared: boolean }> {
    if (options.authProvider === 'adc') {
      return { cleared: false }
    }
    return this.runBridge<{ cleared: boolean }>(['logout'], 'oauth2', options.signal)
  }
}

/**
 * Gated Mock Provider strictly for automated testing and explicit UI fault-injection.
 * NEVER enabled by default in production builds.
 */
export class MockColabProvider implements ColabProvider {
  private scenario: MockScenarioId
  private balanceCu: number | null
  private sessions: RawBridgeSession[]
  private email: string

  constructor(scenario: MockScenarioId = 'healthy') {
    this.scenario = scenario
    this.balanceCu = 500
    this.sessions = []
    this.email = 'mock.developer@example.com'
    this.setScenario(scenario)
  }

  getScenario(): MockScenarioId {
    return this.scenario
  }

  setScenario(scenario: MockScenarioId): void {
    this.scenario = scenario
    this.email = 'mock.developer@example.com'
    this.sessions = []
    this.balanceCu = 520.5

    if (scenario === 'zero_balance') {
      this.balanceCu = 0
    } else if (scenario === 'connected_gpu') {
      this.sessions = [
        {
          name: 'dsh-cm-l4-demo',
          isOrphan: false,
          endpoint: 'm-s-mock-l4-001',
          accelerator: 'L4',
          hardwareLabel: 'L4',
          variant: 'GPU',
          shape: 'High-RAM',
          supportsHighMemChoice: false,
          colabWebUrl: 'https://colab.research.google.com/notebooks/empty.ipynb',
          kernelStatus: 'IDLE',
          startedAt: new Date(Date.now() - 24 * 60 * 1000).toISOString(),
        },
      ]
    } else if (scenario === 'multi_runtime') {
      this.sessions = [
        {
          name: 'dsh-cm-a100-01',
          isOrphan: false,
          endpoint: 'm-s-mock-a100-01',
          accelerator: 'A100',
          hardwareLabel: 'A100',
          variant: 'GPU',
          shape: 'High-RAM',
          supportsHighMemChoice: true,
          colabWebUrl: 'https://colab.research.google.com/notebooks/empty.ipynb',
          kernelStatus: 'IDLE',
          startedAt: new Date(Date.now() - 95 * 60 * 1000).toISOString(),
        },
        {
          name: 'dsh-qwen4',
          isOrphan: false,
          endpoint: 'm-s-mock-g4-ext',
          accelerator: 'G4',
          hardwareLabel: 'G4',
          variant: 'GPU',
          shape: 'Standard',
          supportsHighMemChoice: true,
          colabWebUrl: 'https://colab.research.google.com/notebooks/empty.ipynb',
          kernelStatus: 'BUSY (llama-server)',
          startedAt: new Date(Date.now() - 40 * 60 * 1000).toISOString(),
        },
      ]
    }
  }

  getCapabilities(): ProviderCapabilities {
    const unsupported = this.scenario === 'unsupported_capability'
    return {
      providerId: `mock:${this.scenario}`,
      isMock: true,
      auth: { level: 'supported', reason: 'Mock test authentication' },
      accountEntitlements: { level: 'partial', reason: 'Mock account snapshot' },
      quotaBalance: { level: unsupported ? 'unsupported' : 'supported', reason: unsupported ? 'Mock unsupported capability' : 'Mock CCU balance' },
      eligibleAccelerators: { level: unsupported ? 'unsupported' : 'supported', reason: 'Mock eligible accelerators' },
      liveGpuInventory: { level: 'unsupported', reason: 'Google Colab does not expose real-time GPU inventory' },
      listRuntimes: { level: 'supported', reason: 'Mock active sessions' },
      createRuntime: { level: unsupported ? 'unsupported' : 'supported', reason: unsupported ? 'UnsupportedCapability: Mock disabled create' : 'Mock create runtime' },
      connectRuntime: { level: 'supported', reason: 'Mock connect runtime' },
      disconnectRuntime: { level: 'supported', reason: 'Mock disconnect client' },
      terminateRuntime: { level: unsupported ? 'unsupported' : 'supported', reason: 'Mock terminate runtime' },
      gpuMetrics: { level: unsupported ? 'unsupported' : 'supported', reason: 'Mock runtime telemetry' },
    }
  }

  async fetchSnapshot(): Promise<RawProviderSnapshot> {
    if (this.scenario === 'network_error') {
      throw new Error('ENOTFOUND: Failed to establish a new connection to colab.research.google.com')
    }
    if (this.scenario === 'bootstrap_502') {
      throw new Error('502: {"message":"Colab bootstrap failed (exit 1): RuntimeError(\\"Connection was lost.\\")","type":"colab_proxy_error"}')
    }
    if (this.scenario === 'auth_expired') {
      return {
        fetchedAt: new Date().toISOString(),
        cliInstalled: true,
        cliVersion: '0.8.1-mock',
        apiMode: 'mock',
        account: {
          authenticated: false,
          authState: 'EXPIRED',
          authProvider: 'oauth2',
          error: 'HTTP 401: Token has been expired or revoked',
        },
        ccu: null,
        sessions: [],
        missingRequiredScopes: ['https://www.googleapis.com/auth/colaboratory'],
      }
    }

    const ccu: RawBridgeCcu = this.scenario === 'incomplete_data'
      ? { currentBalance: 320.0 } // Intentionally omits consumptionRateHourly, assignmentsCount, eligibleGpus!
      : {
          currentBalance: this.balanceCu,
          consumptionRateHourly: this.sessions.length === 0 ? 0 : this.sessions.length * 6.8,
          assignmentsCount: this.sessions.length,
          eligibleGpus: this.scenario === 'no_gpus' ? [] : ['H100', 'G4', 'A100', 'L4', 'T4'],
          eligibleTpus: this.scenario === 'no_gpus' ? [] : ['V6E1', 'V5E1'],
        }

    return {
      fetchedAt: new Date().toISOString(),
      cliInstalled: true,
      cliVersion: '0.8.1-mock',
      apiMode: 'mock',
      account: {
        authenticated: true,
        authState: 'AUTHENTICATED',
        authProvider: 'oauth2',
        email: this.email,
        scopes: [
          'https://www.googleapis.com/auth/colaboratory',
          'https://www.googleapis.com/auth/userinfo.email',
        ],
        expiresInSeconds: 3200,
      },
      ccu,
      sessions: structuredClone(this.sessions),
      missingRequiredScopes: [],
    }
  }

  async listRuntimes(): Promise<{ readonly fetchedAt: string; readonly sessions: RawBridgeSession[] }> {
    if (this.scenario === 'network_error') {
      throw new Error('ENOTFOUND: Network unreachable')
    }
    return { fetchedAt: new Date().toISOString(), sessions: structuredClone(this.sessions) }
  }

  async createRuntime(req: NormalizedCreateRequest): Promise<{ readonly sessionName: string; readonly accelerator: string }> {
    if (this.scenario === 'unsupported_capability') {
      throw new Error('UnsupportedCapability: 当前测试模式不支持创建 Runtime')
    }
    if (this.scenario === 'zero_balance') {
      throw new Error('Insufficient compute units: balance is zero')
    }
    if (this.scenario === 'allocation_failed') {
      throw new Error('HTTP 412: Allocation refused (precondition failed). Too many active sessions or GPU capacity unavailable.')
    }
    const created: RawBridgeSession = {
      name: req.sessionName,
      isOrphan: false,
      endpoint: `m-s-mock-${req.accelerator.toLowerCase()}-${Date.now().toString(36)}`,
      accelerator: req.accelerator === 'CPU' ? 'NONE' : req.accelerator,
      hardwareLabel: req.accelerator,
      variant: req.variant === 'CPU' ? 'DEFAULT' : req.variant,
      shape: req.highMem || HIGH_MEM_ONLY.has(req.accelerator) ? 'High-RAM' : 'Standard',
      supportsHighMemChoice: !HIGH_MEM_ONLY.has(req.accelerator),
      colabWebUrl: 'https://colab.research.google.com/notebooks/empty.ipynb',
      kernelStatus: 'IDLE',
      startedAt: new Date().toISOString(),
    }
    this.sessions.push(created)
    return { sessionName: req.sessionName, accelerator: req.accelerator }
  }

  async probeAcceleratorCapacity(req: NormalizedCreateRequest): Promise<GpuProbeRecord> {
    const targetKey = makeProbeTargetKey(req.accelerator, req.highMem)
    const checkedAt = new Date().toISOString()
    if (this.scenario === 'allocation_failed') {
      return {
        targetKey,
        accelerator: req.accelerator,
        highMem: req.highMem,
        status: 'no_capacity',
        checkedAt,
        httpStatus: 412,
        summary: '实测无容量 (HTTP 412)',
        source: 'probe',
      }
    }
    if (this.scenario === 'zero_balance') {
      return {
        targetKey,
        accelerator: req.accelerator,
        highMem: req.highMem,
        status: 'error',
        checkedAt,
        httpStatus: null,
        summary: 'Compute Units 额度不足',
        source: 'probe',
      }
    }
    if (this.scenario === 'unsupported_capability') {
      return {
        targetKey,
        accelerator: req.accelerator,
        highMem: req.highMem,
        status: 'error',
        checkedAt,
        httpStatus: null,
        summary: '当前 Provider 不支持检测',
        source: 'probe',
      }
    }
    if (this.scenario === 'network_error') {
      return {
        targetKey,
        accelerator: req.accelerator,
        highMem: req.highMem,
        status: 'error',
        checkedAt,
        httpStatus: null,
        summary: '网络连接或 DNS 解析失败',
        source: 'probe',
      }
    }
    // Simulate allocate + immediate terminate without leaving any session behind.
    return {
      targetKey,
      accelerator: req.accelerator,
      highMem: req.highMem,
      status: 'available',
      checkedAt,
      httpStatus: 200,
      summary: '实测有资源（探测实例已自动释放）',
      source: 'probe',
    }
  }

  async terminateRuntime(target: string): Promise<void> {
    if (this.scenario === 'unsupported_capability') {
      throw new Error('UnsupportedCapability: 当前测试模式不支持释放 Runtime')
    }
    const before = this.sessions.length
    this.sessions = this.sessions.filter((s) => s.name !== target && s.endpoint !== target)
    if (this.sessions.length === before && this.scenario === 'runtime_reclaimed') {
      throw new Error('HTTP 404: Session not found (runtime reclaimed)')
    }
  }

  async restartKernel(sessionName: string): Promise<void> {
    const found = this.sessions.find((s) => s.name === sessionName)
    if (!found) throw new Error(`HTTP 404: Session '${sessionName}' not found`)
  }

  async getMetrics(sessionName: string): Promise<GpuMetricsSnapshot> {
    if (this.scenario === 'unsupported_capability') {
      return {
        target: sessionName,
        sampledAt: new Date().toISOString(),
        provenance: 'unavailable',
        available: false,
        unavailableReason: 'UnsupportedCapability: Mock 场景未启用监控',
        connectionHealthy: false,
      }
    }
    if (this.scenario === 'runtime_reclaimed') {
      throw new Error('HTTP 404: Session not found (runtime reclaimed)')
    }
    const found = this.sessions.find((s) => s.name === sessionName)
    if (!found) {
      return {
        target: sessionName,
        sampledAt: new Date().toISOString(),
        provenance: 'unavailable',
        available: false,
        unavailableReason: '会话不存在',
        connectionHealthy: false,
      }
    }
    return {
      target: sessionName,
      sampledAt: new Date().toISOString(),
      provenance: 'runtime_sampled',
      available: true,
      gpuModel: `NVIDIA ${found.hardwareLabel} (Mock)`,
      gpuUtilizationPercent: 34,
      vramTotalMb: found.hardwareLabel === 'A100' ? 40960 : 24576,
      vramUsedMb: 9216,
      vramFreeMb: found.hardwareLabel === 'A100' ? 31744 : 15360,
      temperatureC: 54,
      powerWatts: 112.4,
      cpuUtilizationPercent: 18.5,
      systemRamTotalMb: 52428,
      systemRamUsedMb: 8420,
      diskTotalGb: 112.6,
      diskUsedGb: 31.4,
      runtimeUptimeSeconds: 1840,
      networkLatencyMs: 142,
      connectionHealthy: true,
    }
  }

  async startAuthLogin(): Promise<{ readonly started: boolean; readonly message: string }> {
    this.setScenario('healthy')
    return { started: true, message: 'Mock 授权已恢复为已登录状态。' }
  }

  async signOut(): Promise<{ readonly cleared: boolean }> {
    this.setScenario('auth_expired')
    return { cleared: true }
  }

  dispose(): void {
    this.sessions = []
  }
}
