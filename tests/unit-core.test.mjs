import assert from 'node:assert/strict'
import test from 'node:test'
import {
  calculateQuotaProgress,
  classifyColabError,
  canTransitionAuth,
  canTransitionRuntime,
  deriveConnectionBadge,
  estimateRemainingHours,
  formatElapsedClock,
  formatEstimatedDuration,
  getGpuCatalogEntry,
  maskEmail,
  redactSensitiveText,
  stripSecretFields,
  sumBurnRates,
  transitionAuth,
  transitionRuntime,
  withSafeRetry,
} from '../lib/index.js'
import { formatOwnNumber, formatOwnText, MISSING_FIELD_LABEL } from '../src/client/field-display.ts'
import { en, interpolateLocale, zh } from '../src/client/locales.ts'

test('Compute Units & remaining time estimation covers all edge cases', () => {
  // Basic calculation: 500 CU / 10 CU/h = 50h
  const basic = estimateRemainingHours({ remainingCu: 500, burnRatePerHour: 10, rateProvenance: 'official_live' })
  assert.equal(basic.hours, 50)
  assert.equal(basic.reason, 'ok')
  assert.equal(basic.provenance, 'official_live')

  // Dynamic burn rate change
  const faster = estimateRemainingHours({ remainingCu: 500, burnRatePerHour: 20 })
  assert.equal(faster.hours, 25)

  // Zero balance
  const zeroBal = estimateRemainingHours({ remainingCu: 0, burnRatePerHour: 5 })
  assert.equal(zeroBal.hours, 0)
  assert.equal(zeroBal.reason, 'balance_zero')

  // Unknown balance
  const unkBal = estimateRemainingHours({ remainingCu: null, burnRatePerHour: 5 })
  assert.equal(unkBal.hours, null)
  assert.equal(unkBal.reason, 'balance_unknown')
  assert.equal(unkBal.provenance, 'unavailable')

  // Unknown rate
  const unkRate = estimateRemainingHours({ remainingCu: 300, burnRatePerHour: undefined })
  assert.equal(unkRate.hours, null)
  assert.equal(unkRate.reason, 'rate_unknown')

  // Zero rate (idle)
  const zeroRate = estimateRemainingHours({ remainingCu: 300, burnRatePerHour: 0 })
  assert.equal(zeroRate.hours, null)
  assert.equal(zeroRate.reason, 'rate_zero')

  // Expiry cap (balance allows 100h, but expires in 10h)
  const now = Date.parse('2026-12-29T00:00:00Z')
  const capped = estimateRemainingHours({
    remainingCu: 1000,
    burnRatePerHour: 10,
    expiresAtIso: '2026-12-29T10:00:00Z',
    nowMs: now,
  })
  assert.equal(capped.hours, 10)
  assert.equal(capped.cappedByExpiry, true)

  // Already expired
  const expired = estimateRemainingHours({
    remainingCu: 1000,
    burnRatePerHour: 10,
    expiresAtIso: '2026-12-28T00:00:00Z',
    nowMs: now,
  })
  assert.equal(expired.hours, 0)
  assert.equal(expired.reason, 'expired')

  // Multi-runtime combined burn rate
  assert.equal(sumBurnRates([6.8, 2.0, null, undefined]), 8.8)
  assert.equal(sumBurnRates([null, undefined]), null)
})

test('Quota progress bar only valid when grant and used share scope', () => {
  assert.deepEqual(
    calculateQuotaProgress({ cycleGrantCu: 1000, cycleUsedCu: 250, sameScope: true }),
    { valid: true, remainingPercent: 75 },
  )
  assert.deepEqual(
    calculateQuotaProgress({ cycleGrantCu: 1000, cycleUsedCu: 250, sameScope: false }),
    { valid: false, remainingPercent: null },
  )
  assert.deepEqual(
    calculateQuotaProgress({ cycleGrantCu: null, cycleUsedCu: 100, sameScope: true }),
    { valid: false, remainingPercent: null },
  )
})

test('Duration and clock formatting match zh-CN and en-US requirements', () => {
  assert.equal(formatEstimatedDuration(12 + 35 / 60, 'zh-CN'), '预计 12 小时 35 分钟')
  assert.equal(formatEstimatedDuration(53, 'zh-CN'), '预计 2 天 5 小时')
  assert.equal(formatEstimatedDuration(null, 'zh-CN'), '当前无法估算')
  assert.equal(formatEstimatedDuration(12 + 35 / 60, 'en-US'), 'Est. 12h 35m')
  assert.equal(formatEstimatedDuration(53, 'en-US'), 'Est. 2d 5h')
  assert.equal(formatEstimatedDuration(undefined, 'en-US'), 'Unable to estimate')
  assert.equal(formatElapsedClock(2 * 3600 + 35 * 60 + 21), '02:35:21')
  assert.equal(formatElapsedClock(null), '—')
})

test('GPU catalog resolves known and unknown hardware safely', () => {
  const h100 = getGpuCatalogEntry('h100')
  assert.equal(h100.code, 'H100')
  assert.equal(h100.variant, 'GPU')
  assert.equal(h100.highMemOnly, true)

  const g4 = getGpuCatalogEntry('G4')
  assert.equal(g4.highMemOnly, true)

  const a100 = getGpuCatalogEntry('A100')
  assert.equal(a100.highMemOnly, false)

  const l4 = getGpuCatalogEntry('L4')
  assert.equal(l4.highMemOnly, true)

  const custom = getGpuCatalogEntry('B200')
  assert.equal(custom.code, 'B200')
  assert.equal(custom.referenceCuPerHour, null)
})

test('Auth and Runtime state machines validate transitions and derive status badge', () => {
  assert.equal(canTransitionAuth('UNAUTHENTICATED', 'AUTHENTICATING'), true)
  assert.equal(transitionAuth('AUTHENTICATED', 'EXPIRED'), 'EXPIRED')
  assert.equal(canTransitionRuntime('DISCONNECTED', 'ALLOCATING'), true)
  assert.equal(transitionRuntime('CONNECTED', 'DISCONNECTING'), 'DISCONNECTING')
  assert.throws(() => transitionRuntime('DISCONNECTED', 'TERMINATING'))

  assert.equal(
    deriveConnectionBadge({ authState: 'UNAUTHENTICATED', runtimeState: 'DISCONNECTED', hasAttachedRuntime: false, hasError: false }),
    'unauthenticated',
  )
  assert.equal(
    deriveConnectionBadge({ authState: 'AUTHENTICATED', runtimeState: 'CONNECTED', hasAttachedRuntime: true, hasError: false }),
    'connected',
  )
  assert.equal(
    deriveConnectionBadge({ authState: 'AUTHENTICATED', runtimeState: 'ALLOCATING', hasAttachedRuntime: false, hasError: false }),
    'connecting',
  )
  assert.equal(
    deriveConnectionBadge({ authState: 'AUTHENTICATED', runtimeState: 'ERROR', hasAttachedRuntime: false, hasError: true }),
    'error',
  )
})

test('Error classifier covers all required Colab, proxy, HTTP, timeout, and auth failures', () => {
  const bootstrapLost = classifyColabError(
    '502: {"message":"Colab bootstrap failed (exit 1): RuntimeError(\\"Connection was lost.\\")","type":"colab_proxy_error"}',
  )
  assert.equal(bootstrapLost.code, 'COLAB_BOOTSTRAP_CONNECTION_LOST')
  assert.equal(bootstrapLost.layer, 'model_loading')
  assert.equal(bootstrapLost.httpStatus, 502)

  const connLost = classifyColabError('RuntimeError: Connection was lost.')
  assert.equal(connLost.code, 'RUNTIME_CONNECTION_LOST')
  assert.equal(connLost.layer, 'gpu_runtime')

  const auth401 = classifyColabError('HTTP 401: invalid_token')
  assert.equal(auth401.code, 'GOOGLE_AUTH_EXPIRED')
  assert.equal(auth401.retryable, false)

  const perm403 = classifyColabError('HTTP 403: PERMISSION_DENIED')
  assert.equal(perm403.code, 'GOOGLE_PERMISSION_DENIED')
  assert.equal(perm403.retryable, false)

  const cap412 = classifyColabError('HTTP 412: Allocation refused (precondition failed)')
  assert.equal(cap412.code, 'GPU_ALLOCATION_REFUSED')
  assert.equal(cap412.retryable, false)

  const rate429 = classifyColabError('HTTP 429 Too Many Requests; Retry-After: 45')
  assert.equal(rate429.code, 'RATE_LIMITED')
  assert.equal(rate429.retryable, true)
  assert.equal(rate429.retryAfterSeconds, 45)

  const timeout = classifyColabError('Connection timeout after 30s')
  assert.equal(timeout.code, 'CONNECTION_TIMEOUT')

  const dns = classifyColabError('ENOTFOUND colab.research.google.com')
  assert.equal(dns.code, 'NETWORK_ERROR')

  const reclaimed = classifyColabError('HTTP 404: Session not found (runtime reclaimed)')
  assert.equal(reclaimed.code, 'RUNTIME_RECLAIMED')
  assert.equal(reclaimed.retryable, false)

  const cliMissing = classifyColabError('ENOENT: 无法启动 colab')
  assert.equal(cliMissing.code, 'COLAB_CLI_NOT_FOUND')

  const assign503 = classifyColabError(
    'Failed to issue request POST https://colab.research.google.com/tun/m/assign?accelerator=A100&shape=hm: Service Unavailable (HTTP 503)',
    { defaultLayer: 'runtime_allocation' },
  )
  assert.equal(assign503.code, 'GPU_ALLOCATION_SERVICE_UNAVAILABLE')
  assert.equal(assign503.layer, 'runtime_allocation')
  assert.equal(assign503.httpStatus, 503)
  assert.match(assign503.title, /无可用容量/)
})

test('Safe retry policy respects idempotency, exponential backoff, Retry-After, and AbortSignal', async () => {
  const delays = []
  let attempts = 0
  const result = await withSafeRetry(
    async () => {
      attempts++
      if (attempts < 3) throw new Error('HTTP 503 Service Unavailable')
      return 'recovered'
    },
    {
      idempotent: true,
      maxRetries: 2,
      baseDelayMs: 100,
      random: () => 0.5,
      sleep: async (ms) => { delays.push(ms) },
    },
  )
  assert.equal(result, 'recovered')
  assert.equal(attempts, 3)
  assert.deepEqual(delays, [113, 225])

  // Non-idempotent mutation NEVER retries
  let mutAttempts = 0
  await assert.rejects(
    () => withSafeRetry(
      async () => {
        mutAttempts++
        throw new Error('HTTP 503 Service Unavailable')
      },
      { idempotent: false, maxRetries: 3, sleep: async () => {} },
    ),
  )
  assert.equal(mutAttempts, 1)

  // Retry-After respected
  const raDelays = []
  let raAttempts = 0
  await assert.rejects(
    () => withSafeRetry(
      async () => {
        raAttempts++
        throw new Error('HTTP 429 Too Many Requests Retry-After: 2')
      },
      {
        idempotent: true,
        maxRetries: 1,
        maxDelayMs: 5000,
        sleep: async (ms) => { raDelays.push(ms) },
      },
    ),
  )
  assert.deepEqual(raDelays, [2000])

  // AbortSignal cancellation stops immediately
  const ac = new AbortController()
  ac.abort()
  await assert.rejects(
    () => withSafeRetry(async () => 'never', { idempotent: true, signal: ac.signal }),
    /aborted/i,
  )
})

test('Privacy helpers mask emails, redact secrets/tokens, and strip secret object fields', () => {
  assert.equal(maskEmail('developer88@example.com'), 'd***8@example.com')
  assert.equal(maskEmail('ab@example.com'), 'a*@example.com')
  assert.equal(maskEmail('a@example.com'), '*@example.com')
  assert.equal(maskEmail(null), null)

  const dirty = 'Authorization: Bearer secret_token_123456 ya29.a0AfH6SM_REALTOKEN /Users/alice/work alice@example.com'
  const clean = redactSensitiveText(dirty)
  assert.doesNotMatch(clean, /secret_token_123456/)
  assert.doesNotMatch(clean, /ya29\.a0AfH6SM/)
  assert.doesNotMatch(clean, /\/Users\/alice/)
  assert.doesNotMatch(clean, /alice@example\.com/)
  assert.match(clean, /Bearer \[REDACTED\]/)

  const scrubbed = stripSecretFields({
    name: 's1',
    token: 'TOP_SECRET',
    nested: { refresh_token: 'R_SECRET', keep: 42 },
  })
  assert.deepEqual(scrubbed, { name: 's1', nested: { keep: 42 } })
})

test('Field presence helpers strictly separate missing keys (无字段) from null/empty/zero', () => {
  assert.equal(formatOwnText({}, 'missingKey'), MISSING_FIELD_LABEL)
  assert.equal(formatOwnText(null, 'missingKey'), MISSING_FIELD_LABEL)
  assert.equal(formatOwnText({ a: null }, 'a', '暂不可获取'), '暂不可获取')
  assert.equal(formatOwnText({ a: '' }, 'a', '暂不可获取'), '暂不可获取')
  assert.equal(formatOwnText({ n: 0 }, 'n'), '0')
  assert.equal(formatOwnText({ b: false }, 'b'), 'false')
  assert.equal(formatOwnNumber({}, 'currentBalance', 2, 'CU'), MISSING_FIELD_LABEL)
  assert.equal(formatOwnNumber({ currentBalance: 0 }, 'currentBalance', 2, 'CU'), '0.00 CU')
  assert.equal(formatOwnNumber({ currentBalance: null }, 'currentBalance', 2, 'CU', '暂不可获取'), '暂不可获取')
})

test('Internationalization dictionaries have full zh-CN / en-US key parity', () => {
  const zhKeys = Object.keys(zh).sort()
  const enKeys = Object.keys(en).sort()
  assert.deepEqual(enKeys, zhKeys)
  assert.equal(interpolateLocale(zh['account.updatedAt'], { time: '12:00:00' }), '最后更新：12:00:00')
  assert.equal(interpolateLocale(en['account.updatedAt'], { time: '12:00:00' }), 'Updated: 12:00:00')
})
