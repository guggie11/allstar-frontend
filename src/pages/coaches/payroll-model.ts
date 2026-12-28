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
