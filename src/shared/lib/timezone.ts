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
