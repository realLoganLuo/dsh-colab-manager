/**
 * Privacy & security helpers: email masking, secret/token redaction, and safe payload scrubbing.
 */

const SECRET_FIELD_NAMES = new Set([
  'token',
  'access_token',
  'accesstoken',
  'refresh_token',
  'refreshtoken',
  'id_token',
  'idtoken',
  'client_secret',
  'clientsecret',
  'authorization',
  'cookie',
  'set-cookie',
  'api_key',
  'apikey',
])

/** Mask email address for safe UI display & screenshots (e.g. `developer@example.com` -> `d***r@example.com`). */
export function maskEmail(email: string | null | undefined): string | null {
  if (typeof email !== 'string') return null
  const trimmed = email.trim()
  if (!trimmed) return null
  const atIndex = trimmed.indexOf('@')
  if (atIndex <= 0 || atIndex === trimmed.length - 1) return '***'
  const local = trimmed.slice(0, atIndex)
  const domain = trimmed.slice(atIndex + 1)
  if (local.length <= 1) return `*@${domain}`
  if (local.length === 2) return `${local[0]}*@${domain}`
  return `${local[0]}***${local[local.length - 1]}@${domain}`
}

/** Scrub OAuth tokens, bearer credentials, API keys, and local user paths from diagnostic text. */
export function redactSensitiveText(raw: string): string {
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, 'Bearer [REDACTED]')
    .replace(/ya29\.[A-Za-z0-9._-]{10,}/g, '[REDACTED_OAUTH_TOKEN]')
    .replace(/1\/\/[A-Za-z0-9._-]{10,}/g, '[REDACTED_REFRESH_TOKEN]')
    .replace(/sk-[A-Za-z0-9_-]{12,}/g, '[REDACTED_API_KEY]')
    .replace(/([?&](?:access_token|refresh_token|id_token|token|key)=)[^&\s"']+/gi, '$1[REDACTED]')
    .replace(
      /(["']?(?:access_token|refresh_token|id_token|client_secret|authorization|api_key|apiKey|token)["']?\s*[:=]\s*["']?)(?!Bearer\b)[^\s"',}\]]+/gi,
      '$1[REDACTED]',
    )
    .replace(/([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*(@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g, '$1***$2')
    .replace(/\/Users\/[^/\s"']+/g, '/Users/[USER]')
    .replace(/\/home\/[^/\s"']+/g, '/home/[USER]')
    .replace(/C:\\Users\\[^\\\s"']+/gi, 'C:\\Users\\[USER]')
    .trim()
}

/** Deep-clone an unknown object while dropping any keys matching secret credential names. */
export function stripSecretFields<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) {
    return value.map((item) => stripSecretFields(item)) as unknown as T
  }
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (SECRET_FIELD_NAMES.has(k.toLowerCase())) continue
    out[k] = stripSecretFields(v)
  }
  return out as T
}
