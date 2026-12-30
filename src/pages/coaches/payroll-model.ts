/**
 * Shared number/date formatting for the payroll feature (Kontrak & honor
 * card + /keuangan/honor), mirroring pages/tarif/model.ts conventions.
 */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

export const rp = (v: number): string => 'Rp ' + Math.round(v).toLocaleString('id-ID')
export const digits = (v: string): string => v.replace(/[^0-9]/g, '')
export const fmtInput = (v: string): string => {
  const d = digits(v)
  return d ? Number(d).toLocaleString('id-ID') : ''
}
/** null = empty or not a number. */
export const parseAmount = (v: string): number | null => {
  const n = parseInt(digits(v), 10)
  return isNaN(n) ? null : n
}

/** "2027-01-15" -> "15 Jan 2027". Falls back to the raw string if unparsable. */
export function monthLabel(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '')
  if (!m) return iso
  const [, y, mo, d] = m
  return `${Number(d)} ${MONTHS[Number(mo) - 1]} ${y}`
}

const MONTHS_FULL = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

function parseIso(iso: string): { y: number; mo: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '')
  if (!m) return null
  const [, y, mo, d] = m
  return { y: Number(y), mo: Number(mo), d: Number(d) }
}

function daysUTC(p: { y: number; mo: number; d: number }): number {
  return Date.UTC(p.y, p.mo - 1, p.d) / 86_400_000
}

/** Honor Tahap 3 (kontrak honor-tahap3.md §Frontend): human period name for
 *  the KPI strip and period pills — never the raw `start`/`end` ISO dates.
 *  - Monthly-length periods (end−start ≥ 27 days): the month of the period
 *    END, e.g. "Desember 2026" (`variant: 'full'`) / "Des 2026" (`'short'`,
 *    used by the pills).
 *  - Shorter periods (weekly/biweekly): a day range on the end month, e.g.
 *    "19–25 Des" (spans two months: "28 Nov–3 Des").
 *  No `cycle` parameter: the day span already tells monthly from
 *  weekly/biweekly periods apart (contract wording), and WIB periods are
 *  never ambiguous with the data already in hand.
 */
export function periodName(start: string, end: string, variant: 'full' | 'short' = 'full'): string {
  const s = parseIso(start)
  const e = parseIso(end)
  if (!s || !e) return monthLabel(end || start)

  const spanDays = daysUTC(e) - daysUTC(s) + 1
  if (spanDays >= 27) {
    const months = variant === 'full' ? MONTHS_FULL : MONTHS
    return `${months[e.mo - 1]} ${e.y}`
  }
  if (s.mo === e.mo) return `${s.d}–${e.d} ${MONTHS[e.mo - 1]}`
  return `${s.d} ${MONTHS[s.mo - 1]}–${e.d} ${MONTHS[e.mo - 1]}`
}
