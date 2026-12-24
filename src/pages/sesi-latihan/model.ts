/**
 * Sesi latihan (4.4): pure helpers, tested directly (no API / React).
 */
import type { AttendanceStatus, SessionAthlete, SessionDetail, SessionStatus, SessionWeekItem } from '@/features/sessions/queries'

const DAY_SHORT = ['MIN', 'SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB']
const MONTH_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES']

const parse = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** Monday of the week containing `d`, as "YYYY-MM-DD". */
export function mondayOf(d: Date): string {
  const day = d.getDay() // 0 = Sunday
  const diff = day === 0 ? -6 : 1 - day
  const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diff)
  return `${mon.getFullYear()}-${String(mon.getMonth() + 1).padStart(2, '0')}-${String(mon.getDate()).padStart(2, '0')}`
}
export function shiftWeek(mondayIso: string, weeks: number): string {
  const d = parse(mondayIso)
  return mondayOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() + weeks * 7))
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
