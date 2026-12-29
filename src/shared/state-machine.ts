/**
 * Deterministic lifecycle state machines for Auth & Runtime connections.
 */
import type { AuthState, RuntimeLifecycleState } from './types.js'

const AUTH_TRANSITIONS: Readonly<Record<AuthState, ReadonlySet<AuthState>>> = {
  UNAUTHENTICATED: new Set(['AUTHENTICATING', 'AUTHENTICATED', 'ERROR']),
  AUTHENTICATING: new Set(['AUTHENTICATED', 'UNAUTHENTICATED', 'ERROR']),
  AUTHENTICATED: new Set(['EXPIRED', 'UNAUTHENTICATED', 'AUTHENTICATING', 'ERROR']),
  EXPIRED: new Set(['AUTHENTICATING', 'AUTHENTICATED', 'UNAUTHENTICATED', 'ERROR']),
  ERROR: new Set(['AUTHENTICATING', 'AUTHENTICATED', 'UNAUTHENTICATED', 'EXPIRED']),
}

const RUNTIME_TRANSITIONS: Readonly<Record<RuntimeLifecycleState, ReadonlySet<RuntimeLifecycleState>>> = {
  DISCONNECTED: new Set(['ALLOCATING', 'CONNECTING', 'RECONNECTING', 'CONNECTED', 'ERROR', 'UNKNOWN']),
  ALLOCATING: new Set(['INITIALIZING', 'CONNECTING', 'CONNECTED', 'DISCONNECTED', 'ERROR', 'UNKNOWN']),
  INITIALIZING: new Set(['CONNECTING', 'CONNECTED', 'TERMINATED', 'ERROR', 'UNKNOWN']),
  CONNECTING: new Set(['CONNECTED', 'DISCONNECTED', 'ERROR', 'EXPIRED', 'UNKNOWN']),
  CONNECTED: new Set(['DISCONNECTING', 'TERMINATING', 'RECONNECTING', 'DISCONNECTED', 'TERMINATED', 'EXPIRED', 'ERROR', 'UNKNOWN']),
  RECONNECTING: new Set(['CONNECTED', 'DISCONNECTED', 'TERMINATED', 'EXPIRED', 'ERROR', 'UNKNOWN']),
  DISCONNECTING: new Set(['DISCONNECTED', 'CONNECTED', 'ERROR']),
  TERMINATING: new Set(['TERMINATED', 'DISCONNECTED', 'ERROR', 'UNKNOWN']),
  TERMINATED: new Set(['DISCONNECTED', 'ALLOCATING', 'CONNECTING', 'UNKNOWN']),
  EXPIRED: new Set(['DISCONNECTED', 'ALLOCATING', 'CONNECTING', 'RECONNECTING', 'UNKNOWN']),
  ERROR: new Set(['DISCONNECTED', 'ALLOCATING', 'CONNECTING', 'RECONNECTING', 'TERMINATING', 'CONNECTED', 'UNKNOWN']),
  UNKNOWN: new Set(['DISCONNECTED', 'ALLOCATING', 'INITIALIZING', 'CONNECTING', 'CONNECTED', 'RECONNECTING', 'TERMINATING', 'TERMINATED', 'EXPIRED', 'ERROR']),
}

export function canTransitionAuth(from: AuthState, to: AuthState): boolean {
  if (from === to) return true
  return AUTH_TRANSITIONS[from].has(to)
}

export function transitionAuth(from: AuthState, to: AuthState): AuthState {
  if (!canTransitionAuth(from, to)) {
    throw new Error(`Invalid auth state transition: ${from} -> ${to}`)
  }
  return to
}

export function canTransitionRuntime(from: RuntimeLifecycleState, to: RuntimeLifecycleState): boolean {
  if (from === to) return true
  return RUNTIME_TRANSITIONS[from].has(to)
}

export function transitionRuntime(from: RuntimeLifecycleState, to: RuntimeLifecycleState): RuntimeLifecycleState {
  if (!canTransitionRuntime(from, to)) {
    throw new Error(`Invalid runtime state transition: ${from} -> ${to}`)
  }
  return to
}

export type StatusBarBadgeKind = 'unauthenticated' | 'connected' | 'connecting' | 'error' | 'disconnected'

export function deriveConnectionBadge(params: {
  readonly authState: AuthState
  readonly runtimeState: RuntimeLifecycleState
  readonly hasAttachedRuntime: boolean
  readonly hasError: boolean
}): StatusBarBadgeKind {
  if (params.authState === 'UNAUTHENTICATED' || params.authState === 'EXPIRED') {
    return 'unauthenticated'
  }
  if (
    params.runtimeState === 'ALLOCATING'
    || params.runtimeState === 'INITIALIZING'
    || params.runtimeState === 'CONNECTING'
    || params.runtimeState === 'RECONNECTING'
  ) {
    return 'connecting'
  }
  if (params.hasAttachedRuntime && params.runtimeState === 'CONNECTED') {
    return 'connected'
  }
  if (params.hasError || params.runtimeState === 'ERROR' || params.authState === 'ERROR') {
    return 'error'
  }
  return 'disconnected'
}
