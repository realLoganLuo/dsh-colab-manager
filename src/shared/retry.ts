/**
 * Safe retry policy for idempotent read/query calls ONLY.
 *
 * Guarantees (Section 8):
 * - Finite max attempts with exponential backoff + random jitter.
 * - Respects `Retry-After` seconds when supplied by the server.
 * - Supports AbortSignal cancellation.
 * - NEVER allows auto-retrying paid mutations (createRuntime / terminateRuntime).
 */
import { classifyColabError } from './errors.js'

export interface SafeRetryOptions {
  /** Must be `true` only for strictly idempotent read queries. Non-idempotent mutations throw immediately. */
  readonly idempotent: boolean
  readonly maxRetries?: number
  readonly baseDelayMs?: number
  readonly maxDelayMs?: number
  readonly signal?: AbortSignal
  readonly sleep?: (ms: number, signal?: AbortSignal) => Promise<void>
  readonly random?: () => number
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(new Error('Request aborted'))
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(new Error('Request aborted'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export async function withSafeRetry<T>(
  operation: (attempt: number) => Promise<T>,
  options: SafeRetryOptions,
): Promise<T> {
  const maxRetries = options.idempotent ? Math.max(0, Math.min(options.maxRetries ?? 2, 4)) : 0
  const baseDelayMs = options.baseDelayMs ?? 400
  const maxDelayMs = options.maxDelayMs ?? 8000
  const sleep = options.sleep ?? defaultSleep
  const rand = options.random ?? Math.random

  let lastError: unknown
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (options.signal?.aborted) {
      throw new Error('Request aborted')
    }
    try {
      return await operation(attempt)
    } catch (err) {
      lastError = err
      if (attempt >= maxRetries) break
      const classified = classifyColabError(err)
      if (!classified.retryable) break

      let delayMs: number
      if (classified.retryAfterSeconds && classified.retryAfterSeconds > 0) {
        delayMs = Math.min(classified.retryAfterSeconds * 1000, maxDelayMs)
      } else {
        const exp = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt)
        const jitter = Math.round(exp * 0.25 * rand())
        delayMs = Math.min(maxDelayMs, exp + jitter)
      }
      await sleep(delayMs, options.signal)
    }
  }
  throw lastError
}
