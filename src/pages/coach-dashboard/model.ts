/**
 * Dashboard coach (4.1): pure helpers, tested directly.
 */
import type { AttendanceStatus, DashboardScheduleItem, DashboardToday } from '@/features/sessions/queries'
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

/**
 * Item 5: the backend's `attention[].reason` is now `Literal["alpa_3x"]`
 * only (health_letter/surat sehat removed server-side too), so this is a
 * harmless defensive no-op against a stale cached response rather than the
 * actual guard — kept so a regression on either side (FE cache or BE type)
 * still has a test catching it.
 */
export function attentionWithoutHealthLetter<T extends { reason: string }>(items: T[]): T[] {
  return items.filter((a) => a.reason !== 'health_letter')
}

/** Item 2: the status chip cycles Belum → Hadir → Izin → Belum (design). 'telat' and 'alpa' fold into the nearest step. */
export type CycleAction = 'checkin_hadir' | 'izin' | 'undo'
export function nextCycleAction(status: AttendanceStatus): CycleAction {
  if (status === 'izin') return 'undo'
  if (status === 'hadir' || status === 'telat') return 'izin'
  return 'checkin_hadir' // 'belum' or 'alpa'
}

/** Item 2: "Lihat {n} atlet ↗" — at most 8 rows shown inline (the backend already caps `roster` at 8; this is a defensive client-side cap too). */
export function visibleRosterRows<T>(athletes: T[], max = 8): T[] {
  return athletes.slice(0, max)
}

/**
 * Item 3: "Kirim pengingat" is disabled once the session has started, or
 * once there's nothing to send — both come straight from the backend
 * (`today.started` / `today.remind_eligible_count`), never re-derived here.
 */
export function canSendReminder(today: Pick<DashboardToday, 'started' | 'remind_eligible_count'>): boolean {
  return !today.started && today.remind_eligible_count > 0
}

/** Item 4: "Atlet aktif" delta — always present; shown only when there's actually something new (> 0), never a "+0". */
export function formatActiveDelta(n: number): string | null {
  return n > 0 ? `+${n}` : null
}

/** Item 4: "Kehadiran minggu ini" delta (percentage points) — null means no comparable previous week (hide it); rounded to the nearest whole pp. */
export function formatAttendanceDelta(n: number | null): string | null {
  if (n == null) return null
  const rounded = Math.round(n)
  if (rounded === 0) return '±0%'
  const sign = rounded > 0 ? '+' : '−'
  return `${sign}${Math.abs(rounded)}%`
}
