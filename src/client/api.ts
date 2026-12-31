/**
 * Client transport over DSH's document-relative `api/dsh-colab-manager/*` Fetch routes.
 * Works identically on Electron Desktop (IPC bridge) and Web HTTP.
 */
import type {
  AcceleratorResource,
  ActionResponse,
  ApiEnvelope,
  AvailabilityProbeState,
  CreateRuntimeInput,
  DiagnosticError,
  GpuMetricsSnapshot,
  MockScenarioId,
  OverviewResponse,
  PluginSettings,
  SessionsDiagnosticsResponse,
  StartWaitlistInput,
  SwitchGpuInput,
  WaitlistState,
} from '../shared/types.js'

export class ColabClientError extends Error {
  readonly diagnostic: DiagnosticError | null

  constructor(message: string, diagnostic: DiagnosticError | null = null) {
    super(message)
    this.name = 'ColabClientError'
    this.diagnostic = diagnostic
  }
}

async function callRoute<T>(
  path: string,
  body: Record<string, unknown> = {},
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    ...(signal ? { signal } : {}),
  })

  let parsed: ApiEnvelope<T> | null = null
  try {
    parsed = (await response.json()) as ApiEnvelope<T>
  } catch {
    parsed = null
  }

  if (!response.ok) {
    const diag = parsed && !parsed.ok ? parsed.error : null
    throw new ColabClientError(diag?.message ?? `HTTP ${response.status}`, diag)
  }
  if (!parsed || parsed.ok !== true) {
    const diag = parsed && !parsed.ok ? parsed.error : null
    throw new ColabClientError(diag?.message ?? '服务返回数据格式异常', diag)
  }
  return parsed.value
}

export function apiGetOverview(forceRefresh = false, signal?: AbortSignal): Promise<OverviewResponse> {
  return callRoute<OverviewResponse>('api/dsh-colab-manager/overview', { forceRefresh }, signal)
}

export function apiGetSessions(signal?: AbortSignal): Promise<SessionsDiagnosticsResponse> {
  return callRoute<SessionsDiagnosticsResponse>('api/dsh-colab-manager/sessions', {}, signal)
}

export function apiCreateRuntime(input: CreateRuntimeInput, signal?: AbortSignal): Promise<ActionResponse> {
  return callRoute<ActionResponse>('api/dsh-colab-manager/runtime/create', input as unknown as Record<string, unknown>, signal)
}

export function apiConnectRuntime(target: string, signal?: AbortSignal): Promise<ActionResponse> {
  return callRoute<ActionResponse>('api/dsh-colab-manager/runtime/connect', { target }, signal)
}

export function apiDisconnectRuntime(signal?: AbortSignal): Promise<ActionResponse> {
  return callRoute<ActionResponse>('api/dsh-colab-manager/runtime/disconnect', {}, signal)
}

export function apiReconnectRuntime(target?: string, signal?: AbortSignal): Promise<ActionResponse> {
  return callRoute<ActionResponse>('api/dsh-colab-manager/runtime/reconnect', target ? { target } : {}, signal)
}

export function apiTerminateRuntime(target: string, confirmed: boolean, signal?: AbortSignal): Promise<ActionResponse> {
  return callRoute<ActionResponse>('api/dsh-colab-manager/runtime/terminate', { target, confirmed }, signal)
}

export function apiSwitchGpu(input: SwitchGpuInput, signal?: AbortSignal): Promise<ActionResponse> {
  return callRoute<ActionResponse>('api/dsh-colab-manager/runtime/switch', input as unknown as Record<string, unknown>, signal)
}

export function apiRestartKernel(sessionName: string, signal?: AbortSignal): Promise<ActionResponse> {
  return callRoute<ActionResponse>('api/dsh-colab-manager/runtime/restart-kernel', { sessionName }, signal)
}

export function apiGetMetrics(sessionName: string, signal?: AbortSignal): Promise<GpuMetricsSnapshot> {
  return callRoute<GpuMetricsSnapshot>('api/dsh-colab-manager/runtime/metrics', { sessionName }, signal)
}

export function apiStartLogin(): Promise<{ readonly started: boolean; readonly message: string }> {
  return callRoute<{ readonly started: boolean; readonly message: string }>('api/dsh-colab-manager/auth/login', {})
}

export function apiSignOut(signal?: AbortSignal): Promise<ActionResponse> {
  return callRoute<ActionResponse>('api/dsh-colab-manager/auth/logout', {}, signal)
}

export function apiGetSettings(signal?: AbortSignal): Promise<PluginSettings> {
  return callRoute<PluginSettings>('api/dsh-colab-manager/settings/get', {}, signal)
}

export function apiUpdateSettings(patch: Partial<PluginSettings>): Promise<PluginSettings> {
  return callRoute<PluginSettings>('api/dsh-colab-manager/settings/update', patch as Record<string, unknown>)
}

export function apiResetSettings(): Promise<PluginSettings> {
  return callRoute<PluginSettings>('api/dsh-colab-manager/settings/reset', {})
}

export function apiClearCache(): Promise<{ readonly cleared: true }> {
  return callRoute<{ readonly cleared: true }>('api/dsh-colab-manager/cache/clear', {})
}

export function apiClearDiagnostics(): Promise<{ readonly cleared: true }> {
  return callRoute<{ readonly cleared: true }>('api/dsh-colab-manager/diagnostics/clear', {})
}

export function apiProbeAvailability(
  targets?: readonly string[],
  signal?: AbortSignal,
): Promise<{ readonly started: boolean; readonly state: AvailabilityProbeState }> {
  return callRoute(
    'api/dsh-colab-manager/availability/probe',
    targets && targets.length > 0 ? { targets: [...targets] } : {},
    signal,
  )
}

export function apiStopAvailabilityProbe(): Promise<{ readonly stopped: boolean; readonly state: AvailabilityProbeState }> {
  return callRoute('api/dsh-colab-manager/availability/stop', {})
}

export function apiGetAvailabilityStatus(
  signal?: AbortSignal,
): Promise<{ readonly state: AvailabilityProbeState; readonly accelerators: readonly AcceleratorResource[] }> {
  return callRoute('api/dsh-colab-manager/availability/status', {}, signal)
}

export function apiSetMockScenario(scenario: MockScenarioId | null): Promise<{ readonly mode: 'live' | 'mock'; readonly scenario: MockScenarioId | null }> {
  return callRoute('api/dsh-colab-manager/mock/scenario', { scenario })
}

export function apiStartWaitlist(input: StartWaitlistInput, signal?: AbortSignal): Promise<ActionResponse> {
  return callRoute<ActionResponse>('api/dsh-colab-manager/waitlist/start', input as unknown as Record<string, unknown>, signal)
}

export function apiStopWaitlist(signal?: AbortSignal): Promise<ActionResponse> {
  return callRoute<ActionResponse>('api/dsh-colab-manager/waitlist/stop', {}, signal)
}

export function apiAcknowledgeWaitlist(signal?: AbortSignal): Promise<ActionResponse> {
  return callRoute<ActionResponse>('api/dsh-colab-manager/waitlist/acknowledge', {}, signal)
}

export function apiReleaseWaitlist(signal?: AbortSignal): Promise<ActionResponse> {
  return callRoute<ActionResponse>('api/dsh-colab-manager/waitlist/release', {}, signal)
}

export function apiGetWaitlistStatus(signal?: AbortSignal): Promise<WaitlistState> {
  return callRoute<WaitlistState>('api/dsh-colab-manager/waitlist/status', {}, signal)
}
