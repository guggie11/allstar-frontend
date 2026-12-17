/**
 * Pelatihan studio (design v3 board 12): pure helpers, tested directly.
 */
import type { CurriculumCategoryNode, Material } from '@/features/curriculum/queries'
import type { PlanSession } from '@/features/plans/queries'
import type { ClassLevel, Program, Tier } from '@/features/training/queries'

export const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]
const DAY_SHORT = ['MIN', 'SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB']
const DAY_LONG = ['MINGGU', 'SENIN', 'SELASA', 'RABU', 'KAMIS', 'JUMAT', 'SABTU']
const MONTH_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES']

/** Categories offered at every tier (warm-up and enrichment), by seed code. */
export const ANY_TIER_CATEGORIES = ['pemanasan-pendinginan-pemulihan', 'tambahan-pengayaan']
export const WARMUP_CATEGORY = 'pemanasan-pendinginan-pemulihan'

const pad = (n: number) => String(n).padStart(2, '0')
const parse = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** "2027-01-01" for the month containing `d`. */
export function monthKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`
}
export function shiftMonth(key: string, by: number): string {
  const d = parse(key)
  return monthKey(new Date(d.getFullYear(), d.getMonth() + by, 1))
}
export function monthName(key: string): string {
  const d = parse(key)
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}
export function lastDay(key: string): string {
  const d = parse(key)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())}`
}
/** "SAB 2 JAN" */
export function dateShort(iso: string): string {
  const d = parse(iso)
  return `${DAY_SHORT[d.getDay()]} ${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`
}
/** "SABTU 2 JANUARI 2027" */
export function dateLong(iso: string): string {
  const d = parse(iso)
  return `${DAY_LONG[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()].toUpperCase()} ${d.getFullYear()}`
}
/** "10:00:00" → "10:00" */
export const hm = (t: string) => t.slice(0, 5)

export function sessionMinutes(s: Pick<PlanSession, 'start_time' | 'end_time'>): number {
  const m = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
  return m(s.end_time) - m(s.start_time)
}
export const usedMinutes = (s: PlanSession) => s.items.reduce((a, i) => a + (Number(i.minutes) || 0), 0)

/** "8 sesi · SAB & MIN 10:00–14:00 · Lucky Square Lt. 5" */
export function scheduleText(sessions: Pick<PlanSession, 'date' | 'start_time' | 'end_time' | 'venue_id'>[], venueName: (id: string | null) => string): string {
  if (!sessions.length) return 'Tidak ada jadwal program untuk level ini di bulan ini'
  const days = [...new Set(sessions.map((s) => DAY_SHORT[parse(s.date).getDay()]))]
  const times = [...new Set(sessions.map((s) => `${hm(s.start_time)}–${hm(s.end_time)}`))]
  const venues = [...new Set(sessions.map((s) => venueName(s.venue_id)).filter(Boolean))]
  return [`${sessions.length} sesi`, `${days.join(' & ')} ${times.join(', ')}`, ...venues].join(' · ')
}

/** Levels that train the discipline (a level without disciplines takes all). */
export function levelsFor(levels: ClassLevel[], disciplineId: string | null): ClassLevel[] {
  return levels
    .filter((l) => l.is_active)
    .filter((l) => !disciplineId || l.discipline_ids.length === 0 || l.discipline_ids.includes(disciplineId))
    .sort((a, b) => a.order_index - b.order_index)
}

/** Active programs that take the level (a program without levels takes all). */
export function programsFor(programs: Program[], levelId: string | null): Program[] {
  return programs
    .filter((p) => p.is_active && p.slots.length > 0)
    .filter((p) => !levelId || p.level_ids.length === 0 || p.level_ids.includes(levelId))
    .sort((a, b) => a.order_index - b.order_index)
}

/** "15 mnt · 8 putaran" → 15; nothing usable → 10. */
export function defaultMinutes(dose: string | null): number {
  const m = dose?.match(/(\d+)\s*(?:–|-)?\s*\d*\s*mnt/i)
  return m ? Number(m[1]) : 10
}

export interface Cat {
  id: string
  code: string
  name: string
  short: string
  color: string
}

/** Top category of every subcategory, with a short chip label ("Pemanasan"). */
export function categoryIndex(tree: CurriculumCategoryNode[]): { top: Cat[]; bySub: Map<string, Cat> } {
  const top = tree
    .filter((c) => c.is_active)
    .map((c) => ({ id: c.id, code: c.code, name: c.name, short: c.name.split(/[\s,/]+/)[0], color: c.color ?? '#a3a5a7' }))
  const byId = new Map(top.map((c) => [c.id, c]))
  const bySub = new Map<string, Cat>()
  for (const c of tree) for (const s of c.children) if (byId.has(c.id)) bySub.set(s.id, byId.get(c.id)!)
  return { top, bySub }
}

/**
 * The curriculum library for a class: active materials of the class's tier
 * (warm-up and enrichment from any tier), for the chosen discipline or
 * general ones.
 */
export function libraryFor(
  materials: Material[],
  bySub: Map<string, Cat>,
  level: ClassLevel,
  disciplineId: string | null,
): Material[] {
  return materials.filter((m) => {
    if (!m.is_active) return false
    const cat = bySub.get(m.subcategory_id)
    if (!cat) return false
    const tierOk = m.tier_id === level.tier_id || ANY_TIER_CATEGORIES.includes(cat.code)
    const discOk = !disciplineId || m.discipline_ids.length === 0 || m.discipline_ids.includes(disciplineId)
    return tierOk && discOk
  })
}

export type IssueTag = 'KOSONG' | 'COACH' | 'DURASI' | 'KESELAMATAN' | 'PRASYARAT' | 'WAJIB'
export interface Issue {
  tag: IssueTag
  text: string
  /** Session index to open; null = the plan as a whole. */
  session: number | null
}
export const ISSUE_LOOK: Record<IssueTag, [string, string]> = {
  KOSONG: ['#e9eaea', '#4a4c4e'],
  COACH: ['#fdece8', '#c0402a'],
  DURASI: ['#fdece8', '#c0402a'],
  KESELAMATAN: ['#fbf3dd', '#96731a'],
  PRASYARAT: ['#fbf3dd', '#96731a'],
  WAJIB: ['#eaf1f7', '#4a6f8c'],
}
/** Red: the server refuses to publish with these. */
export const BLOCKING: IssueTag[] = ['COACH', 'DURASI']

/**
 * Prerequisites of the item not planned earlier in the month. Only those at
 * the class's tier or above count: lower-tier ones are assumed mastered.
 */
export function missingPrerequisites(
  sessions: PlanSession[],
  si: number,
  ii: number,
  byId: Map<string, Material>,
  tierRank: Map<string, number>,
  levelTierId: string,
): Material[] {
  const item = byId.get(sessions[si].items[ii].material_id)
  if (!item) return []
  const seen = new Set<string>()
  sessions.forEach((s, a) =>
    s.items.forEach((x, b) => {
      if (a < si || (a === si && b < ii)) seen.add(x.material_id)
    }),
  )
  const floor = tierRank.get(levelTierId) ?? 0
  return item.prerequisite_ids
    .map((id) => byId.get(id))
    .filter((p): p is Material => !!p && (tierRank.get(p.tier_id) ?? 0) >= floor && !seen.has(p.id))
}

export function reviewIssues(args: {
  sessions: PlanSession[]
  byId: Map<string, Material>
  bySub: Map<string, Cat>
  tierRank: Map<string, number>
  level: ClassLevel
  library: Material[]
}): { issues: Issue[]; requiredTotal: number; requiredPlanned: number } {
  const { sessions, byId, bySub, tierRank, level, library } = args
  const issues: Issue[] = []
  sessions.forEach((s, i) => {
    const label = `Sesi ${i + 1} (${dateShort(s.date).toLowerCase()})`
    if (!s.items.length) {
      issues.push({ tag: 'KOSONG', text: `${label} belum punya materi.`, session: i })
      return
    }
    if (!s.coach_ids.length) issues.push({ tag: 'COACH', text: `Sesi ${i + 1} belum ada coach bertugas.`, session: i })
    const used = usedMinutes(s)
    const cap = sessionMinutes(s)
    if (used > cap) issues.push({ tag: 'DURASI', text: `Sesi ${i + 1}: ${used} menit, melebihi ${cap} menit jadwal.`, session: i })
    const warm = s.items.some((x) => bySub.get(byId.get(x.material_id)?.subcategory_id ?? '')?.code === WARMUP_CATEGORY)
    if (!warm) issues.push({ tag: 'KESELAMATAN', text: `Sesi ${i + 1} tidak ada pemanasan.`, session: i })
    s.items.forEach((x, b) => {
      const miss = missingPrerequisites(sessions, i, b, byId, tierRank, level.tier_id)
      if (miss.length) {
        issues.push({
          tag: 'PRASYARAT',
          text: `Sesi ${i + 1}: ${byId.get(x.material_id)?.name} butuh ${miss.map((m) => m.name).join(', ')} terlebih dahulu.`,
          session: i,
        })
      }
    })
  })
  const required = library.filter((m) => m.required && m.tier_id === level.tier_id)
  const planned = new Set(sessions.flatMap((s) => s.items.map((x) => x.material_id)))
  const missing = required.filter((m) => !planned.has(m.id))
  for (const m of missing) issues.push({ tag: 'WAJIB', text: `Materi wajib ${m.name} belum dijadwalkan bulan ini.`, session: null })
  return { issues, requiredTotal: required.length, requiredPlanned: required.length - missing.length }
}

export function tierRanks(tiers: Tier[]): Map<string, number> {
  return new Map([...tiers].sort((a, b) => a.order_index - b.order_index).map((t, i) => [t.id, i]))
}
