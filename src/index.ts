/**
 * DSH Colab Manager (`dsh-colab-manager`) Host Cordis plugin entry.
 *
 * Mounts carrier-neutral Fetch routes under `/api/dsh-colab-manager/*` using
 * DSH's official `ctx.connection.fetch.register` API so Electron Desktop IPC
 * and Web HTTP both run behind DSH's owner authentication & origin-trust fence.
 */
import { classifyColabError } from './shared/errors.js'
import { stripSecretFields } from './shared/privacy.js'
import type {
  ApiEnvelope,
  CreateRuntimeInput,
  DiagnosticError,
  MockScenarioId,
  PluginSettings,
  StartWaitlistInput,
  SwitchGpuInput,
} from './shared/types.js'
import { ColabManagerHost, type ColabManagerHostOptions } from './host/manager.js'

export const name = 'dsh-colab-manager'

// Wait dynamically for `connection` via `ctx.inject(['connection'], ...)` so headless profiles never block.
export const inject: string[] = []

export interface ColabManagerPluginConfig extends ColabManagerHostOptions {}

interface ConnectionFetchRoute {
  readonly path: string
  readonly methods: readonly ('GET' | 'HEAD' | 'POST')[]
  readonly requestBody: 'buffered' | 'stream'
  readonly fetch: (request: Request) => Promise<Response>
}

interface HostConnectionLike {
  readonly fetch?: {
    register(route: ConnectionFetchRoute): () => void | Promise<void>
  }
}

interface CordisContextLike {
  inject(deps: readonly string[], callback: (ctx: CordisContextLike) => void | (() => void)): unknown
  effect(callback: () => void | (() => void | Promise<void>), label?: string): void
  get(key: string): unknown
  logger?: {
    info?: (...args: unknown[]) => void
    warn?: (...args: unknown[]) => void
    error?: (...args: unknown[]) => void
  }
}

function jsonOk<T>(value: T): Response {
  const safeValue = stripSecretFields(value)
  const payload: ApiEnvelope<T> = { ok: true, value: safeValue }
  return Response.json(payload, {
    status: 200,
    headers: { 'cache-control': 'no-store' },
  })
}

function jsonErr(err: unknown): Response {
  const diag: DiagnosticError =
    typeof err === 'object' && err !== null && 'code' in err && 'layer' in err && 'requestId' in err
      ? (err as DiagnosticError)
      : classifyColabError(err, { source: 'host_manager', defaultLayer: 'local_client' })
  const payload: ApiEnvelope<never> = { ok: false, error: stripSecretFields(diag) }
  return Response.json(payload, {
    status: 200,
    headers: { 'cache-control': 'no-store' },
  })
}

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  if (request.method === 'GET' || request.method === 'HEAD') return {}
  const text = await request.text()
  if (!text.trim()) return {}
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('请求体不是合法的 JSON')
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('请求体必须为 JSON 对象')
  }
  return parsed as Record<string, unknown>
}

export function apply(ctx: CordisContextLike, config: ColabManagerPluginConfig = {}): void {
  const manager = new ColabManagerHost(config)
  ctx.effect(() => () => {
    manager.dispose()
  }, 'dsh-colab-manager: host lifecycle')

  ctx.inject(['connection'], (scopedCtx) => {
    const conn = scopedCtx.get('connection') as HostConnectionLike | undefined
    const register = conn?.fetch?.register?.bind(conn.fetch)
    if (typeof register !== 'function') {
      ctx.logger?.warn?.('[dsh-colab-manager] ctx.connection.fetch.register unavailable; routes not mounted')
      return
    }

    const mount = (
      routePath: string,
      methods: readonly ('GET' | 'POST')[],
      handler: (request: Request) => Promise<Response>,
    ) => {
      scopedCtx.effect(
        () => register({
          path: routePath,
          methods,
          requestBody: 'buffered',
          fetch: async (request) => {
            try {
              return await handler(request)
            } catch (err) {
              return jsonErr(err)
            }
          },
        }),
        `dsh-colab-manager: ${routePath}`,
      )
    }

    mount('/api/dsh-colab-manager/overview', ['GET', 'POST'], async (request) => {
      const body = await readJsonBody(request)
      const value = await manager.getOverview({
        forceRefresh: Boolean(body.forceRefresh),
        signal: request.signal,
      })
      return jsonOk(value)
    })

    mount('/api/dsh-colab-manager/sessions', ['GET', 'POST'], async (request) => {
      const value = await manager.getSessionsAndDiagnostics(request.signal)
      return jsonOk(value)
    })

    mount('/api/dsh-colab-manager/runtime/create', ['POST'], async (request) => {
      const body = await readJsonBody(request) as unknown as CreateRuntimeInput
      const value = await manager.createRuntime(body, request.signal)
      return jsonOk(value)
    })

    mount('/api/dsh-colab-manager/runtime/connect', ['POST'], async (request) => {
      const body = await readJsonBody(request)
      if (typeof body.target !== 'string' || !body.target.trim()) {
        throw new Error('缺少 target 参数')
      }
      const value = await manager.connectExistingRuntime(body.target, request.signal)
      return jsonOk(value)
    })

    mount('/api/dsh-colab-manager/runtime/disconnect', ['POST'], async (request) => {
      const value = await manager.disconnectClient(request.signal)
      return jsonOk(value)
    })

    mount('/api/dsh-colab-manager/runtime/reconnect', ['POST'], async (request) => {
      const body = await readJsonBody(request)
      const target = typeof body.target === 'string' ? body.target : undefined
      const value = await manager.reconnectRuntime(target, request.signal)
      return jsonOk(value)
    })

    mount('/api/dsh-colab-manager/runtime/terminate', ['POST'], async (request) => {
      const body = await readJsonBody(request)
      if (typeof body.target !== 'string' || !body.target.trim()) {
        throw new Error('缺少 target 参数')
      }
      const value = await manager.terminateRuntime(
        { target: body.target, confirmed: body.confirmed === true },
        request.signal,
      )
      return jsonOk(value)
    })

    mount('/api/dsh-colab-manager/runtime/switch', ['POST'], async (request) => {
      const body = await readJsonBody(request) as unknown as SwitchGpuInput
      const value = await manager.switchGpu(body, request.signal)
      return jsonOk(value)
    })

    mount('/api/dsh-colab-manager/runtime/restart-kernel', ['POST'], async (request) => {
      const body = await readJsonBody(request)
      if (typeof body.sessionName !== 'string' || !body.sessionName.trim()) {
        throw new Error('缺少 sessionName 参数')
      }
      const value = await manager.restartKernel(body.sessionName, request.signal)
      return jsonOk(value)
    })

    mount('/api/dsh-colab-manager/runtime/metrics', ['POST'], async (request) => {
      const body = await readJsonBody(request)
      if (typeof body.sessionName !== 'string' || !body.sessionName.trim()) {
        throw new Error('缺少 sessionName 参数')
      }
      const value = await manager.getMetrics(body.sessionName, request.signal)
      return jsonOk(value)
    })

    mount('/api/dsh-colab-manager/auth/login', ['POST'], async () => {
      const value = await manager.startAuthLogin()
      return jsonOk(value)
    })

    mount('/api/dsh-colab-manager/auth/logout', ['POST'], async (request) => {
      const value = await manager.signOut(request.signal)
      return jsonOk(value)
    })

    mount('/api/dsh-colab-manager/settings/get', ['GET', 'POST'], async () => {
      return jsonOk(manager.getSettings())
    })

    mount('/api/dsh-colab-manager/settings/update', ['POST'], async (request) => {
      const body = await readJsonBody(request) as Partial<PluginSettings>
      return jsonOk(manager.updateSettings(body))
    })

    mount('/api/dsh-colab-manager/settings/reset', ['POST'], async () => {
      return jsonOk(manager.resetSettings())
    })

    mount('/api/dsh-colab-manager/cache/clear', ['POST'], async () => {
      return jsonOk(manager.clearCache())
    })

    mount('/api/dsh-colab-manager/diagnostics/clear', ['POST'], async () => {
      return jsonOk(manager.clearDiagnostics())
    })

    mount('/api/dsh-colab-manager/availability/probe', ['POST'], async (request) => {
      const body = await readJsonBody(request)
      const targets = Array.isArray(body.targets)
        ? body.targets.filter((x): x is string => typeof x === 'string')
        : undefined
      return jsonOk(manager.startAvailabilityProbe(targets))
    })

    mount('/api/dsh-colab-manager/availability/stop', ['POST'], async () => {
      return jsonOk(manager.stopAvailabilityProbe())
    })

    mount('/api/dsh-colab-manager/availability/status', ['GET', 'POST'], async () => {
      return jsonOk(manager.getAvailabilityProbeStatus())
    })

    mount('/api/dsh-colab-manager/waitlist/start', ['POST'], async (request) => {
      const body = await readJsonBody(request) as unknown as StartWaitlistInput
      return jsonOk(await manager.startWaitlist(body))
    })

    mount('/api/dsh-colab-manager/waitlist/stop', ['POST'], async () => {
      return jsonOk(await manager.stopWaitlist())
    })

    mount('/api/dsh-colab-manager/waitlist/acknowledge', ['POST'], async () => {
      return jsonOk(await manager.acknowledgeWaitlist())
    })

    mount('/api/dsh-colab-manager/waitlist/release', ['POST'], async () => {
      return jsonOk(await manager.releaseWaitlist())
    })

    mount('/api/dsh-colab-manager/waitlist/status', ['GET', 'POST'], async () => {
      return jsonOk(manager.getWaitlistState())
    })

    mount('/api/dsh-colab-manager/mock/scenario', ['POST'], async (request) => {
      const body = await readJsonBody(request)
      const scenario = body.scenario === null ? null : (typeof body.scenario === 'string' ? body.scenario as MockScenarioId : null)
      return jsonOk(manager.setMockScenario(scenario))
    })

    ctx.logger?.info?.('[dsh-colab-manager] Host Fetch routes mounted under /api/dsh-colab-manager/*')
  })
}

export { ColabManagerHost } from './host/manager.js'
export { ColabCliProvider, MockColabProvider } from './host/provider.js'
export { PluginStateStore } from './host/settings-store.js'
export { LocalModelServiceAdapter } from './host/model-service-adapter.js'
export * from './shared/estimator.js'
export * from './shared/errors.js'
export * from './shared/privacy.js'
export * from './shared/retry.js'
export * from './shared/state-machine.js'
export type * from './shared/types.js'
