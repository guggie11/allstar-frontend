/**
 * Dashboard coach (4.1): pure helpers, tested directly.
 */
import type { AttendanceStatus, DashboardScheduleItem, DashboardTodayAthlete, DashboardTodaySession } from '@/features/sessions/queries'
import { mondayOf } from '@/pages/sesi-latihan/model'

const DAY_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
const MONTH_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES']
const DAY_LONG = ['MIN', 'SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB']

const parse = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const hm = (t: string) => t.slice(0, 5)
export function dayName(iso: string): string {
  return DAY_SHORT[parse(iso).getDay()]
}
export function dateNum(iso: string): number {
  return parse(iso).getDate()
}
export function fullDateMono(iso: string): string {
  const d = parse(iso)
  return `${DAY_LONG[d.getDay()]}, ${d.getDate()} ${MONTH_SHORT[d.getMonth()]} ${d.getFullYear()}`
}
export function isSameDate(a: string, b: Date): boolean {
  return a.slice(0, 10) === `${b.getFullYear()}-${String(b.getMonth() + 1).padStart(2, '0')}-${String(b.getDate()).padStart(2, '0')}`
}
// Re-exported so callers only need one import; the actual WIB-aware
// implementation lives in sesi-latihan/model.ts (B3: one shared helper,
// not a second copy of the week-boundary math).
export { mondayOf }

export interface WeekDay {
  date: string
  sessions: { title: string; time: string }[]
}

/** Groups the flat `schedule` list into one entry per day of its week (Mon–Sun). */
export function weekGrid(schedule: DashboardScheduleItem[], now: Date): WeekDay[] {
  const monday = mondayOf(now)
  const start = parse(monday)
  const days: WeekDay[] = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    return { date: iso, sessions: [] }
  })
  for (const s of schedule) {
    const day = days.find((d) => d.date === s.date.slice(0, 10))
    if (day) day.sessions.push({ title: s.class_level_name === 'Semua level' ? s.program_name : s.class_level_name, time: `${hm(s.start_time)}–${hm(s.end_time)}` })
  }
  return days
}

// ── Tahap 2 (kontrak dashboard-coach.md) ────────────────────────────────────

/** Item 5: surat sehat (health_letter) no longer exists in design v8 — this dashboard only shows alpa_3x. */
export function attentionWithoutHealthLetter<T extends { reason: string }>(items: T[]): T[] {
  return items.filter((a) => a.reason !== 'health_letter')
}

/**
 * Item 1: "Konfirmasi hadir" on the hero card. Before the session starts it's
 * the family's RSVP plan (rsvp_confirmed); once attendance has actually been
 * recorded (status no longer 'terjadwal') the real check-in count is the more
 * truthful number, so the hero switches to `present_count` instead of
 * leaving a stale pre-session plan on screen during/after the session.
 */
export function heroConfirmedCount(session: Pick<DashboardTodaySession, 'status' | 'rsvp_confirmed_count' | 'present_count'>): number {
  return session.status === 'terjadwal' ? session.rsvp_confirmed_count : session.present_count
}

/** Item 2: the status chip cycles Belum → Hadir → Izin → Belum (design). 'telat' and 'alpa' fold into the nearest step. */
export type CycleAction = 'checkin_hadir' | 'izin' | 'undo'
export function nextCycleAction(status: AttendanceStatus): CycleAction {
  if (status === 'izin') return 'undo'
  if (status === 'hadir' || status === 'telat') return 'izin'
  return 'checkin_hadir' // 'belum' or 'alpa'
}

/** Item 2: "Lihat {n} atlet ↗" — at most 8 rows shown inline. */
export function visibleRosterRows<T>(athletes: T[], max = 8): T[] {
  return athletes.slice(0, max)
}

/**
 * Item 3: "Kirim pengingat" is disabled once nothing to send — every roster
 * athlete already has an RSVP, an izin, or a recorded status — or once the
 * session has started (status no longer 'terjadwal').
 */
export function pendingReminderCount(athletes: Pick<DashboardTodayAthlete, 'rsvp' | 'izin_by_family' | 'status'>[]): number {
  return athletes.filter((a) => !a.rsvp && !a.izin_by_family && a.status === 'belum').length
}
export function canSendReminder(session: Pick<DashboardTodaySession, 'status' | 'athletes'>): boolean {
  if (session.status !== 'terjadwal') return false
  return pendingReminderCount(session.athletes) > 0
}

/** Item 4: KPI delta formatting — hidden (undefined) when there's no comparable data. */
export function formatDelta(n: number | null, suffix = ''): string | null {
  if (n == null) return null
  const sign = n > 0 ? '+' : n < 0 ? '−' : '±'
  return `${sign}${Math.abs(n)}${suffix}`
}
