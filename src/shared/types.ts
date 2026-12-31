/**
 * Core domain models for DSH Colab Manager (`dsh-colab-manager`).
 *
 * Design principles:
 * - Strictly separate data provenance (official_live, runtime_sampled, local_estimate, manual_input).
 * - Strictly preserve missing keys vs null/empty/zero for faithful UI rendering.
 * - Strictly separate auth, quota, runtime, local connection, and optional model-service layers.
 */

export type DataProvenance =
  | 'official_live'
  | 'runtime_sampled'
  | 'local_estimate'
  | 'manual_input'
  | 'unavailable'

export type AuthState =
  | 'UNAUTHENTICATED'
  | 'AUTHENTICATING'
  | 'AUTHENTICATED'
  | 'EXPIRED'
  | 'ERROR'

export type RuntimeLifecycleState =
  | 'DISCONNECTED'
  | 'ALLOCATING'
  | 'INITIALIZING'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'RECONNECTING'
  | 'DISCONNECTING'
  | 'TERMINATING'
  | 'TERMINATED'
  | 'EXPIRED'
  | 'ERROR'
  | 'UNKNOWN'

export type GpuAvailabilityState =
  | 'ELIGIBLE'
  | 'AVAILABLE'
  | 'CONNECTABLE'
  | 'ALLOCATING'
  | 'INITIALIZING'
  | 'CONNECTED'
  | 'IN_USE'
  | 'NO_CAPACITY'
  | 'NO_PERMISSION'
  | 'INSUFFICIENT_QUOTA'
  | 'UNAVAILABLE'
  | 'UNKNOWN'

export interface GpuProbeRecord {
  readonly targetKey: string
  readonly accelerator: string
  readonly highMem: boolean
  readonly status: 'available' | 'no_capacity' | 'error'
  readonly checkedAt: string
  readonly httpStatus?: number | null
  readonly summary: string
  readonly source: 'probe' | 'allocate_attempt'
}

export interface AvailabilityProbeSettings {
  readonly enabled: boolean
  readonly intervalMinutes: number
  readonly targets: readonly string[]
}

export interface AvailabilityProbeState {
  readonly running: boolean
  readonly currentTarget: string | null
  readonly completedCount: number
  readonly totalCount: number
  readonly lastCompletedAt: string | null
  readonly nextScheduledAt: string | null
  readonly lastError: string | null
  readonly results: Readonly<Record<string, GpuProbeRecord>>
}

export type WaitlistStatus =
  | 'idle'
  | 'waiting'
  | 'probing'
  | 'claimed'
  | 'acknowledged'
  | 'auto_released'
  | 'error'

export interface WaitlistState {
  readonly status: WaitlistStatus
  readonly targets: readonly string[]
  readonly intervalMinutes: number
  readonly autoReleaseMinutes: number
  readonly startedAt: string | null
  readonly lastAttemptAt: string | null
  readonly nextAttemptAt: string | null
  readonly attemptCount: number
  readonly currentTarget: string | null
  readonly claimedTarget: string | null
  readonly claimedSessionName: string | null
  readonly claimedEndpoint: string | null
  readonly claimedAt: string | null
  readonly autoReleaseAt: string | null
  readonly lastMessage: string | null
  readonly lastError: string | null
}

export interface StartWaitlistInput {
  readonly targets?: readonly string[]
  readonly intervalMinutes?: number
  readonly autoReleaseMinutes?: number
}

export type DiagnosticLayer =
  | 'google_auth'
  | 'account_quota'
  | 'runtime_allocation'
  | 'gpu_runtime'
  | 'local_client'
  | 'model_loading'
  | 'model_inference'
  | 'dsh_provider_config'

export type CapabilitySupportLevel = 'supported' | 'partial' | 'unsupported'

export interface CapabilityDescriptor {
  readonly level: CapabilitySupportLevel
  readonly reason: string
}

export interface ProviderCapabilities {
  readonly providerId: string
  readonly isMock: boolean
  readonly auth: CapabilityDescriptor
  readonly accountEntitlements: CapabilityDescriptor
  readonly quotaBalance: CapabilityDescriptor
  readonly eligibleAccelerators: CapabilityDescriptor
  readonly liveGpuInventory: CapabilityDescriptor
  readonly listRuntimes: CapabilityDescriptor
  readonly createRuntime: CapabilityDescriptor
  readonly connectRuntime: CapabilityDescriptor
  readonly disconnectRuntime: CapabilityDescriptor
  readonly terminateRuntime: CapabilityDescriptor
  readonly gpuMetrics: CapabilityDescriptor
}

export interface AccountSnapshot {
  readonly authState: AuthState
  readonly authProvider?: string | null
  readonly displayName?: string | null
  readonly maskedEmail?: string | null
  readonly accountKey?: string | null
  readonly subscriptionTier?: string | null
  readonly subscriptionProvenance: DataProvenance
  readonly scopes?: readonly string[] | null
  readonly missingRequiredScopes: readonly string[]
  readonly tokenExpiresInSeconds?: number | null
  readonly cliInstalled: boolean
  readonly cliVersion?: string | null
  readonly apiMode?: 'tunnel' | 'public' | 'mock' | null
  readonly authError?: string | null
}

export interface QuotaSnapshot {
  readonly provenance: DataProvenance
  readonly currentBalance?: number | null
  readonly consumptionRateHourly?: number | null
  readonly assignmentsCount?: number | null
  readonly cycleGrantCu?: number | null
  readonly cycleUsedCu?: number | null
  readonly extraPurchasedCu?: number | null
  readonly expiresAt?: string | null
  readonly nextGrantAt?: string | null
  readonly progressPercent?: number | null
  readonly progressValid: boolean
  readonly fetchedAt: string
  readonly isStale: boolean
}

export interface AcceleratorResource {
  readonly code: string
  readonly displayName: string
  readonly architecture?: string | null
  readonly vramLabel: string
  readonly variant: 'GPU' | 'TPU' | 'CPU'
  readonly highMemOnly: boolean
  readonly eligible: boolean
  readonly inventoryKnown: boolean
  readonly availabilityState: GpuAvailabilityState
  readonly availabilityNote: string
  readonly rateCuPerHour: number | null
  readonly rateProvenance: DataProvenance
  readonly estimatedHours: number | null
  readonly estimatedProvenance: DataProvenance
  readonly activeSessionCount: number
  readonly connectedByPlugin: boolean
  readonly probeResult?: GpuProbeRecord | null
  readonly highMemProbeResult?: GpuProbeRecord | null
}

export type RuntimeOrigin = 'plugin_managed' | 'external'

export interface RuntimeSession {
  readonly id: string
  readonly name: string | null
  readonly isOrphan: boolean
  readonly origin: RuntimeOrigin
  readonly originLabel?: string
  readonly endpoint: string
  readonly accelerator: string
  readonly hardwareLabel: string
  readonly variant: 'GPU' | 'TPU' | 'DEFAULT'
  readonly shape: string
  readonly supportsHighMemChoice: boolean
  readonly lifecycleState: RuntimeLifecycleState
  readonly clientAttached: boolean
  readonly kernelStatus?: string | null
  readonly startedAt?: string | null
  readonly clientConnectedAt?: string | null
  readonly consumptionRateHourly?: number | null
  readonly colabWebUrl: string
  readonly tokenExpiresInSeconds?: number | null
  readonly lastExecution?: {
    readonly file?: string | null
    readonly cell?: string | null
    readonly time?: string | null
  } | null
}

export interface GpuMetricsSnapshot {
  readonly target: string
  readonly sampledAt: string
  readonly provenance: DataProvenance
  readonly available: boolean
  readonly unavailableReason?: string | null
  readonly gpuModel?: string | null
  readonly gpuUtilizationPercent?: number | null
  readonly vramTotalMb?: number | null
  readonly vramUsedMb?: number | null
  readonly vramFreeMb?: number | null
  readonly temperatureC?: number | null
  readonly powerWatts?: number | null
  readonly cpuUtilizationPercent?: number | null
  readonly systemRamTotalMb?: number | null
  readonly systemRamUsedMb?: number | null
  readonly diskTotalGb?: number | null
  readonly diskUsedGb?: number | null
  readonly runtimeUptimeSeconds?: number | null
  readonly clientConnectedSeconds?: number | null
  readonly estimatedSessionCu?: number | null
  readonly networkLatencyMs?: number | null
  readonly connectionHealthy: boolean
}

export interface DiagnosticError {
  readonly id: string
  readonly code: string
  readonly layer: DiagnosticLayer
  readonly severity: 'info' | 'warning' | 'error' | 'critical'
  readonly title: string
  readonly message: string
  readonly causes: readonly string[]
  readonly suggestions: readonly string[]
  readonly retryable: boolean
  readonly retryAfterSeconds?: number
  readonly httpStatus?: number
  readonly timestamp: string
  readonly requestId: string
  readonly technicalDetails: string
  readonly source: 'colab_provider' | 'model_adapter' | 'host_manager'
}

export interface ModelServiceLayerStatus {
  readonly configured: boolean
  readonly adapterEnabled: boolean
  readonly serviceName: string | null
  readonly sessionName: string | null
  readonly configuredModel: string | null
  readonly gpuPreference: readonly string[]
  readonly runtimeDetected: boolean
  readonly proxyState: 'disabled' | 'not_configured' | 'idle' | 'ready' | 'bootstrapping' | 'error'
  readonly lastEventTime: string | null
  readonly lastSummary: string | null
  readonly recentDiagnostics: readonly DiagnosticError[]
  readonly note: string
}

export interface ManualEstimateSettings {
  readonly enabled: boolean
  readonly subscriptionLabel: string
  readonly balanceCu: number | null
  readonly cycleGrantCu: number | null
  readonly cycleUsedCu: number | null
  readonly customRatesCuPerHour: Record<string, number>
}

export type MockScenarioId =
  | 'healthy'
  | 'zero_balance'
  | 'no_gpus'
  | 'connected_gpu'
  | 'allocation_failed'
  | 'runtime_reclaimed'
  | 'auth_expired'
  | 'multi_runtime'
  | 'network_error'
  | 'bootstrap_502'
  | 'incomplete_data'
  | 'unsupported_capability'

export interface PluginSettings {
  readonly defaultGpuPreference: readonly string[]
  readonly refreshIntervalSeconds: number
  readonly showStatusBar: boolean
  readonly lowBalanceThresholdCu: number
  readonly lowHoursThreshold: number
  readonly notifyConnectionError: boolean
  readonly language: 'auto' | 'zh-CN' | 'en-US'
  readonly authProvider: 'oauth2' | 'adc'
  readonly enableLocalModelAdapter: boolean
  readonly localModelConfigPath: string
  readonly manualEstimate: ManualEstimateSettings
  readonly availabilityProbe: AvailabilityProbeSettings
}

export interface LayerHealthSummary {
  readonly layer: DiagnosticLayer
  readonly status: 'ok' | 'warning' | 'error' | 'unknown' | 'not_applicable'
  readonly summary: string
}

export interface OverviewResponse {
  readonly fetchedAt: string
  readonly pluginVersion: string
  readonly mode: 'live' | 'mock'
  readonly mockScenario: MockScenarioId | null
  readonly capabilities: ProviderCapabilities
  readonly account: AccountSnapshot
  readonly quota: QuotaSnapshot
  readonly accelerators: readonly AcceleratorResource[]
  readonly activeRuntime: RuntimeSession | null
  readonly runtimes: readonly RuntimeSession[]
  readonly runtimeState: RuntimeLifecycleState
  readonly busyOperations: readonly string[]
  readonly lowBalanceWarning: boolean
  readonly lowHoursWarning: boolean
  readonly lastError: DiagnosticError | null
  readonly settings: PluginSettings
  readonly availabilityProbe: AvailabilityProbeState
  readonly waitlist: WaitlistState
}

export interface SessionsDiagnosticsResponse {
  readonly fetchedAt: string
  readonly mode: 'live' | 'mock'
  readonly runtimes: readonly RuntimeSession[]
  readonly modelService: ModelServiceLayerStatus
  readonly layers: readonly LayerHealthSummary[]
  readonly diagnostics: readonly DiagnosticError[]
  readonly officialLinks: {
    readonly colabHome: string
    readonly manageSessions: string
    readonly tos: string
    readonly faq: string
    readonly googleAiPlans: string
  }
}

export interface CreateRuntimeInput {
  readonly accelerator: string
  readonly variant?: 'GPU' | 'TPU' | 'CPU'
  readonly highMem?: boolean
  readonly sessionName?: string
  readonly confirmedCost?: boolean
}

export interface ConnectRuntimeInput {
  readonly target: string
}

export interface SwitchGpuInput {
  readonly targetAccelerator: string
  readonly variant?: 'GPU' | 'TPU' | 'CPU'
  readonly highMem?: boolean
  readonly sessionName?: string
  readonly releasePreviousTarget?: string | null
  readonly confirmedRisk?: boolean
}

export interface ActionResponse {
  readonly ok: true
  readonly message: string
  readonly warning?: string
  readonly target?: string
  readonly overview: OverviewResponse
}

export type ApiEnvelope<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: DiagnosticError }
