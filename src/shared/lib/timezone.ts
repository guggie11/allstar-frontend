/**
 * Club-timezone (Asia/Jakarta / WIB) date helpers, shared across features.
 *
 * Extracted from the existing pattern in
 * src/features/family/race-model.ts:124 (`todayISOWIB`) so "today" means
 * the same calendar day for every coach regardless of the browser's local
 * timezone — important for sesi-latihan/coach-dashboard where "this week"
 * must follow the club's Jakarta clock, not wherever the coach's phone
 * happens to be set to.
 */

export const CLUB_TIME_ZONE = 'Asia/Jakarta'

/** "YYYY-MM-DD" for `d` as seen in `timeZone` (default: the club's WIB). */
export function dateISOInTimeZone(d: Date, timeZone: string = CLUB_TIME_ZONE): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d)
  const get = (t: string) => parts.find((p) => p.type === t)?.value
  return `${get('year')}-${get('month')}-${get('day')}`
}

/**
 * A string with no explicit UTC/offset marker, parsed as if it *were* UTC.
 *
 * `new Date("2026-12-24T03:41:36")` is parsed by JS as *local* time (ECMA-262
 * §21.4.3.2) — wrong when the backend meant UTC. Most of our datetime
 * fields do carry an offset (backend's `UTCDateTime` appends "Z"), but not
 * every field is guaranteed to (review item 1), so this is the one place
 * that decides how to read an ambiguous string.
 */
function parseBackendInstant(raw: string): Date {
  const hasOffset = /(Z|[+-]\d{2}:?\d{2})$/.test(raw)
  return new Date(hasOffset ? raw : `${raw}Z`)
}

/**
 * "HH:MM" in the club's WIB for a backend datetime (checked_in_at,
 * masuk_at, pulang_at, sent_at, editable_until, opens_at, ...). Not for
 * session start/end times — those are plain club-local "HH:MM:SS" strings
 * already (no timezone conversion needed, see sesi-latihan/model.ts `hm`).
 */
export function hmInTimeZone(raw: string | null | undefined, timeZone: string = CLUB_TIME_ZONE): string {
  if (!raw) return '—'
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(
    parseBackendInstant(raw),
  )
  const get = (t: string) => parts.find((p) => p.type === t)?.value
  return `${get('hour')}:${get('minute')}`
}

/** "24 Des 2026, 10:41" in the club's WIB for a backend datetime. */
export function dateTimeInTimeZone(raw: string | null | undefined, timeZone: string = CLUB_TIME_ZONE): string {
  if (!raw) return '—'
  return parseBackendInstant(raw).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone })
}
