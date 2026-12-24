/**
 * Sesi latihan (4.4): pure helpers, tested directly (no API / React).
 */
import type { AttendanceStatus, SessionAthlete, SessionDetail, SessionStatus, SessionWeekItem } from '@/features/sessions/queries'
import { dateISOInTimeZone } from '@/shared/lib/timezone'

const DAY_SHORT = ['MIN', 'SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB']
const MONTH_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES']

const parse = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

/**
 * Monday of the week containing the WIB calendar day `iso` ("YYYY-MM-DD"),
 * as "YYYY-MM-DD". Pure string/UTC-noon arithmetic — no further timezone
 * conversion, since `iso` is already the correct calendar day.
 */
function mondayOfISODate(iso: string): string {
  const [y, m, day] = iso.split('-').map(Number)
  const noon = new Date(Date.UTC(y, m - 1, day, 12))
  const dow = noon.getUTCDay() // 0 = Sunday
  const diff = dow === 0 ? -6 : 1 - dow
  const mon = new Date(Date.UTC(y, m - 1, day + diff, 12))
  return `${mon.getUTCFullYear()}-${String(mon.getUTCMonth() + 1).padStart(2, '0')}-${String(mon.getUTCDate()).padStart(2, '0')}`
}

/**
 * Monday of the week containing `d`, as "YYYY-MM-DD" — computed from the
 * club's WIB calendar day (B3), not the browser's local timezone. A coach
 * whose phone is set to another timezone must still see the same week as
 * everyone else; only `dateISOInTimeZone` touches the real clock, the rest
 * is pure date-string arithmetic in UTC-noon to dodge DST edge cases.
 */
export function mondayOf(d: Date = new Date()): string {
  return mondayOfISODate(dateISOInTimeZone(d))
}
export function shiftWeek(mondayIso: string, weeks: number): string {
  const [y, m, day] = mondayIso.split('-').map(Number)
  const shifted = new Date(Date.UTC(y, m - 1, day + weeks * 7, 12))
  const shiftedIso = `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(shifted.getUTCDate()).padStart(2, '0')}`
  // Already a Monday in all real call sites, but re-anchoring is free and
  // keeps this safe even if a non-Monday string is ever passed in.
  return mondayOfISODate(shiftedIso)
}
/** "SEN 14" */
export function dayShort(iso: string): string {
  const d = parse(iso)
  return `${DAY_SHORT[d.getDay()]} ${d.getDate()}`
}
/** "14 DES" */
export function dateDes(iso: string): string {
  const d = parse(iso)
  return `${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`
}
export const hm = (t: string) => t.slice(0, 5)

export const STATUS_PILL: Record<SessionStatus, { label: string; bg: string; fg: string }> = {
  berlangsung: { label: 'BERLANGSUNG', bg: '#fdece8', fg: '#c0402a' },
  terjadwal: { label: 'TERJADWAL', bg: '#e9eaea', fg: '#4a4c4e' },
  terkirim: { label: 'TERKIRIM', bg: '#e8f4ed', fg: '#1f7d52' },
  diliburkan: { label: 'DILIBURKAN', bg: '#f4f4f4', fg: '#6c6e70' },
}

export const ATTENDANCE_PILL: Record<AttendanceStatus, { label: string; bg: string; fg: string }> = {
  belum: { label: 'BELUM CHECK-IN', bg: '#f4f4f4', fg: '#4a4c4e' },
  hadir: { label: 'HADIR', bg: '#e8f4ed', fg: '#1f7d52' },
  telat: { label: 'TELAT', bg: '#fbf3dd', fg: '#7a5c12' },
  izin: { label: 'IZIN', bg: '#e6eff6', fg: '#2f5f85' },
  alpa: { label: 'ALPA', bg: '#fdece8', fg: '#b53a22' },
}

export function isPresent(status: AttendanceStatus): boolean {
  return status === 'hadir' || status === 'telat'
}

/** "Reguler Weekend" for the program, "Swift" (or "Semua level") for the level. */
export function sessionTitle(s: Pick<SessionWeekItem, 'program_name'>): string {
  return s.program_name
}

/**
 * Editing (attendance/scores/notes/send) needs: not locked, not diliburkan,
 * and the actor assigned to the session (head-coach/admin with only
 * sessions.manage can view but not act, per the contract's row-level rule).
 */
export function isEditable(session: Pick<SessionDetail, 'status' | 'is_locked' | 'is_assigned'>): boolean {
  if (session.status === 'diliburkan') return false
  if (session.is_locked) return false
  return session.is_assigned
}

export function initials(name: string): string {
  return name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()
}

export interface Tally {
  hadir: number
  telat: number
  izin: number
  belumOrAlpa: number
  label: string
}
export function tallyFromSummary(summary: SessionDetail['summary'], editableOrFuture: boolean): Tally {
  return {
    hadir: summary.hadir ?? 0,
    telat: summary.telat ?? 0,
    izin: summary.izin ?? 0,
    belumOrAlpa: (summary.belum ?? 0) + (summary.alpa ?? 0),
    label: editableOrFuture ? 'BELUM' : 'ALPA',
  }
}

export interface MaterialProgress {
  name: string
  rated: number
  present: number
  pct: number
}
/** Backend scores every listed material (no separate "dinilai" flag — kontrak deviation, see report). */
export function gradingProgress(materials: SessionDetail['materials'], athletes: SessionAthlete[]): MaterialProgress[] {
  const present = athletes.filter((a) => isPresent(a.status))
  return materials
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((m) => {
      const rated = present.filter((a) => a.scores.find((s) => s.material_id === m.material_id)?.score != null).length
      return { name: m.name, rated, present: present.length, pct: present.length ? Math.round((rated / present.length) * 100) : 0 }
    })
}

/** Missing-items text for the send panel, matching the design's phrasing. */
export function sendReadinessText(detail: SessionDetail): { text: string; ready: boolean } {
  if (detail.status === 'terkirim') {
    return { text: 'Terkirim. Nilai sudah masuk ke Progres anak dan rekap absensi honor.', ready: true }
  }
  if (detail.status === 'terjadwal') return { text: 'Bisa dikirim setelah sesi berjalan.', ready: false }
  if (detail.status === 'diliburkan') return { text: 'Sesi diliburkan. Tidak ada laporan untuk dikirim.', ready: false }
  if (detail.can_send) {
    const unset = detail.athletes.filter((a) => a.status === 'belum').length
    const note = unset ? `${unset} atlet yang belum check-in akan tercatat Alpa dan check-in ditutup. ` : ''
    return { text: `Siap dikirim. ${note}Nilai masuk ke Progres anak.`, ready: true }
  }
  return { text: detail.missing.join(' · ') || 'Belum siap dikirim.', ready: false }
}

/** Week-strip entries from a flat list of session summaries. */
export function toStrip(sessions: SessionWeekItem[]): Array<SessionWeekItem & { label: string }> {
  return sessions
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.start_time.localeCompare(b.start_time))
    .map((s) => ({ ...s, label: `${dayShort(s.date)} DES` }))
}

/**
 * The API error's `details` list (e.g. SESSION_NOT_READY's per-athlete
 * missing-score reasons), scoped to one error code so a generic 500 doesn't
 * leak an unrelated details array into the UI (M4).
 */
export function errorDetails(error: unknown, expectedCode: string): string[] {
  const body = (error as { response?: { data?: { error?: { code?: string; details?: unknown[] } } } })?.response?.data?.error
  if (!body || body.code !== expectedCode || !Array.isArray(body.details)) return []
  return body.details.map(String)
}
