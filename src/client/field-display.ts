/**
 * Strict field-presence display utilities:
 * - Missing key on object (`!Object.hasOwn(obj, key)` or non-object) -> `无字段`
 * - Present key with `null` / `""` -> honest empty placeholder (never `0` and never `无字段`)
 * - Present key with `0` or `false` -> rendered faithfully as `0` / `false`
 */

export const MISSING_FIELD_LABEL = '无字段'

export type OwnFieldResult<T = unknown> =
  | { readonly present: false }
  | { readonly present: true; readonly value: T }

export function readOwnField<T = unknown>(obj: unknown, key: string): OwnFieldResult<T> {
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) {
    return { present: false }
  }
  if (!Object.prototype.hasOwnProperty.call(obj, key)) {
    return { present: false }
  }
  return { present: true, value: (obj as Record<string, unknown>)[key] as T }
}

export function formatOwnText(obj: unknown, key: string, emptyFallback = '暂不可获取'): string {
  const res = readOwnField(obj, key)
  if (!res.present) return MISSING_FIELD_LABEL
  const val = res.value
  if (val === null || val === undefined || val === '') return emptyFallback
  if (typeof val === 'boolean') return val ? 'true' : 'false'
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : emptyFallback
  if (Array.isArray(val)) return val.length === 0 ? emptyFallback : val.join(', ')
  return String(val)
}

export function formatOwnNumber(
  obj: unknown,
  key: string,
  digits = 2,
  unit = '',
  emptyFallback = '暂不可获取',
): string {
  const res = readOwnField(obj, key)
  if (!res.present) return MISSING_FIELD_LABEL
  const val = res.value
  if (val === null || val === undefined || val === '') return emptyFallback
  if (typeof val !== 'number' || !Number.isFinite(val)) return String(val)
  const formatted = val.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
  return unit ? `${formatted} ${unit}` : formatted
}
