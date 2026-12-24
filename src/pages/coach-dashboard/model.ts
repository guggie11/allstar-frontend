/**
 * Dashboard coach (4.1): pure helpers, tested directly.
 */
import type { DashboardScheduleItem } from '@/features/sessions/queries'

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
/** Monday of the week containing `d`, "YYYY-MM-DD". */
export function mondayOf(d: Date): string {
  const day = d.getDay()
  const diff = day === 0 ? -6 : 1 - day
  const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diff)
  return `${mon.getFullYear()}-${String(mon.getMonth() + 1).padStart(2, '0')}-${String(mon.getDate()).padStart(2, '0')}`
}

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
