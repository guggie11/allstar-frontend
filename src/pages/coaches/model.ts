/**
 * Coach & pegawai (design v6, board 5.4): what the page derives from coach
 * profiles, staff, class levels and program slots. Pure, so it is tested
 * directly.
 */
import type { CoachPosition, CoachProfile, CoachStatus } from '@/features/coaches/queries'
import type { Staff, StaffJob, StaffStatus } from '@/features/staff/queries'
import type { ClassLevel, Program, Venue } from '@/features/training/queries'

export const POSITION_LABEL: Record<CoachPosition, string> = {
  head_coach: 'Head Coach',
  coach: 'Coach',
  assistant: 'Asisten',
}
export const POSITION_LOOK: Record<CoachPosition, [string, string]> = {
  head_coach: ['#fdece8', '#c0402a'],
  coach: ['#e9eaea', '#4a4c4e'],
  assistant: ['#eaf1f7', '#4a6f8c'],
}
export const STATUS_LABEL: Record<CoachStatus | StaffStatus, string> = { active: 'Aktif', leave: 'Cuti', inactive: 'Nonaktif' }
export const STATUS_LOOK: Record<CoachStatus | StaffStatus, [string, string]> = {
  active: ['#e8f4ed', '#1f7d52'],
  leave: ['#fbf3dd', '#96731a'],
  inactive: ['#e9eaea', '#6c6e70'],
}
export const JOB_LABEL: Record<StaffJob, string> = {
  admin_ops: 'Admin operasional',
  social_media: 'Sosial media',
  cleaning: 'Kebersihan',
  other: 'Lainnya',
}
export const JOBS = Object.keys(JOB_LABEL) as StaffJob[]
/** The design gives every pegawai row the same tag colour, whatever the jabatan. */
export const STAFF_TAG: [string, string] = ['#f4f4f4', '#55575a']

export const DAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES']
export const EXPIRY_WARNING_DAYS = 90

export function initials(name: string): string {
  return name
    .replace(/[[\]]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

const minutes = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}
/** "16:00" → "16", "18:30" → "18:30". */
const short = (t: string) => (t.slice(3, 5) === '00' ? String(Number(t.slice(0, 2))) : t.slice(0, 5))

export interface WeekSession {
  when: string
  what: string
  where: string
}

export interface WeekLoad {
  /** Hours per day, Senin first. */
  hours: number[]
  total: number
  sessions: WeekSession[]
}

/**
 * Weekly hours from the slots of the coach's programs that meet with a level
 * the coach leads (or, for an assistant, a level they assist on — they sit
 * in on the same sessions as the main coach). A slot for one level counts
 * when the coach leads/assists that level; a slot for the whole program
 * counts when the coach leads/assists any of the program's levels (or the
 * program takes every level). A coach on leave or switched off, or with no
 * level to lead or assist, has no schedule.
 */
export function weekLoad(
  coach: CoachProfile,
  programs: Program[],
  levels: ClassLevel[],
  venues: Venue[],
): WeekLoad {
  const hours = [0, 0, 0, 0, 0, 0, 0]
  const taught = [...coach.level_ids, ...coach.assisted_level_ids]
  if (coach.status !== 'active' || taught.length === 0) return { hours, total: 0, sessions: [] }
  const levelName = new Map(levels.map((l) => [l.id, l.name]))
  const venueName = new Map(venues.map((v) => [v.id, v.name]))
  const mine = new Set(taught)
  const groups = new Map<string, { days: number[]; start: string; end: string; what: string; where: string }>()

  for (const program of programs.filter((p) => coach.program_ids.includes(p.id) && p.is_active)) {
    const programLevels = program.level_ids.length ? program.level_ids : levels.map((l) => l.id)
    const allLevels = levels.filter((l) => l.is_active).every((l) => programLevels.includes(l.id))
    for (const slot of program.slots) {
      const meets = slot.class_level_id ? [slot.class_level_id] : programLevels
      const led = meets.filter((id) => mine.has(id))
      if (led.length === 0) continue
      hours[slot.weekday] += (minutes(slot.end_time) - minutes(slot.start_time)) / 60
      const suffix = slot.class_level_id || !allLevels ? ` · ${led.map((id) => levelName.get(id)).join(', ')}` : ''
      const what = program.name + suffix
      const where = (slot.venue_id && venueName.get(slot.venue_id)) || ''
      const key = [what, slot.start_time, slot.end_time, where].join('|')
      const g = groups.get(key) ?? { days: [], start: slot.start_time, end: slot.end_time, what, where }
      g.days.push(slot.weekday)
      groups.set(key, g)
    }
  }
  const sessions = [...groups.values()]
    .sort((a, b) => Math.min(...a.days) - Math.min(...b.days) || a.start.localeCompare(b.start))
    .map((g) => ({
      when: `${g.days.sort().map((d) => DAYS[d].toUpperCase()).join(' & ')} ${short(g.start)}–${short(g.end)}`,
      what: g.what,
      where: g.where,
    }))
  const round = (n: number) => Math.round(n * 10) / 10
  return { hours: hours.map(round), total: round(hours.reduce((a, b) => a + b, 0)), sessions }
}

export type CertState = 'valid' | 'expiring' | 'expired'

/** "Today" as a date-only value in WIB (UTC+7), independent of the browser's local timezone. */
export function wibToday(now = new Date()): Date {
  const wib = new Date(now.getTime() + 7 * 3_600_000)
  return new Date(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate())
}

/** Days from today (WIB) to the expiry date (negative once expired). */
export function daysLeft(validUntil: string, today = wibToday()): number {
  const end = new Date(`${validUntil}T00:00:00`)
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.round((end.getTime() - start.getTime()) / 86_400_000)
}

export function certState(validUntil: string | null, today = wibToday()): CertState {
  if (!validUntil) return 'valid'
  const left = daysLeft(validUntil, today)
  if (left < 0) return 'expired'
  return left <= EXPIRY_WARNING_DAYS ? 'expiring' : 'valid'
}

export const CERT_LOOK: Record<CertState, [string, string, string]> = {
  valid: ['BERLAKU', '#e8f4ed', '#1f7d52'],
  expiring: ['SEGERA HABIS', '#fbf3dd', '#96731a'],
  expired: ['KEDALUWARSA', '#fdece8', '#c0402a'],
}

/** "2027-12-31" → "DES 2027". */
export function monthYear(iso: string | null): string {
  if (!iso) return 'TANPA BATAS'
  const [y, m] = iso.split('-')
  return `${MONTHS[Number(m) - 1]} ${y}`
}

export interface Kpi {
  active: number
  heads: number
  assistants: number
  hours: number
  /** "—" when there is no athlete count to compute a ratio from (always, for now). */
  ratio: string
  /** Active class levels without an active lead coach, ladder order. */
  uncovered: ClassLevel[]
  staffCount: number
  staffNoAccount: number
  /** Coaches/pegawai with a certificate or document expiring within 90 days (WIB), or already expired. */
  expiring: string[]
  publicCount: number
}

export function kpis(
  coaches: CoachProfile[],
  staff: Staff[],
  levels: ClassLevel[],
  load: (c: CoachProfile) => WeekLoad,
  today = wibToday(),
): Kpi {
  const active = coaches.filter((c) => c.status === 'active')
  // Assistants do not hold a main level, so they never cover one.
  const covered = new Set(active.flatMap((c) => c.level_ids))
  const coachExpiring = coaches.filter((c) => c.certifications.some((x) => certState(x.valid_until, today) !== 'valid'))
  const staffExpiring = staff.filter((s) => s.documents.some((x) => certState(x.valid_until, today) !== 'valid'))
  return {
    active: active.length,
    heads: coaches.filter((c) => c.position === 'head_coach').length,
    assistants: coaches.filter((c) => c.position === 'assistant').length,
    hours: Math.round(active.reduce((a, c) => a + load(c).total, 0) * 10) / 10,
    ratio: '—',
    uncovered: levels.filter((l) => l.is_active && !covered.has(l.id)),
    staffCount: staff.length,
    staffNoAccount: staff.filter((s) => !s.account || s.account.deleted).length,
    expiring: [...coachExpiring.map((c) => c.name), ...staffExpiring.map((s) => s.name)],
    publicCount: coaches.filter((c) => c.is_public).length,
  }
}

/** Public coaches in landing-page order. */
export function publicOrder(coaches: CoachProfile[]): CoachProfile[] {
  return coaches.filter((c) => c.is_public).sort((a, b) => a.public_order - b.public_order)
}

/** The public order after moving one coach up (-1) or down (+1); null at the edge. */
export function moved(coaches: CoachProfile[], id: string, dir: -1 | 1): string[] | null {
  const ids = publicOrder(coaches).map((c) => c.id)
  const i = ids.indexOf(id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= ids.length) return null
  ;[ids[i], ids[j]] = [ids[j], ids[i]]
  return ids
}
