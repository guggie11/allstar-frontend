import type { ClassLevel, Program, Tier, Venue } from '@/features/training/queries'

/** The class ladder: tiers in order, each tier's classes in order. L1 is index 0. */
export function ladderOrder(levels: ClassLevel[], tiers: Tier[]): ClassLevel[] {
  const tierPos = new Map(tiers.map((t, i) => [t.id, i]))
  return [...levels].sort(
    (a, b) =>
      (tierPos.get(a.tier_id) ?? 99) - (tierPos.get(b.tier_id) ?? 99) ||
      a.order_index - b.order_index ||
      a.name.localeCompare(b.name),
  )
}

/**
 * The mark in a level's square (owner, 31 Des): levels of the HIGHEST tier
 * (Mahir, e.g. "Sirius Classic") get an icon ('top'); every other level is
 * numbered 1, 2, 3 … within its own discipline (first discipline_id), in
 * ladder order — "Canopus Classic 1–3" → 1–3, "Swift" → 1.
 */
export function levelMarks(levels: ClassLevel[], tiers: Tier[]): Map<string, number | 'top'> {
  // Highest order_index among ACTIVE tiers; a tie goes to the later tier id
  // order deterministically (sort, not API order).
  const active = [...tiers].filter((t) => t.is_active).sort((a, b) => a.order_index - b.order_index || a.id.localeCompare(b.id))
  const topTierId = active.length > 1 ? active[active.length - 1].id : null
  const counters = new Map<string, number>()
  const marks = new Map<string, number | 'top'>()
  for (const l of ladderOrder(levels, tiers)) {
    if (l.tier_id === topTierId) {
      marks.set(l.id, 'top')
      continue
    }
    const key = l.discipline_ids[0] ?? ''
    const n = (counters.get(key) ?? 0) + 1
    counters.set(key, n)
    marks.set(l.id, n)
  }
  return marks
}

/**
 * Badge and bar colours for a tier, from its own colour. The three colours of
 * design v3 keep the exact soft background and text the design uses; any
 * other colour gets the same treatment mixed in CSS.
 */
const KNOWN: Record<string, [string, string]> = {
  '#2e9e6b': ['#e8f4ed', '#1f7d52'],
  '#5b87a8': ['#eaf1f7', '#4a6f8c'],
  '#d8452a': ['#fdece8', '#c0402a'],
}
export function tierLook(color: string | null | undefined) {
  const base = (color ?? '#6c6e70').toLowerCase()
  const known = KNOWN[base]
  return {
    bar: base,
    soft: known?.[0] ?? `color-mix(in srgb, ${base} 12%, white)`,
    text: known?.[1] ?? `color-mix(in srgb, ${base} 80%, black)`,
  }
}

/** Stripe colour per program kind (design v3, board 09). */
export const KIND_STRIPE: Record<string, string> = {
  regular: '#1b1c1e',
  private: '#7ba7c7',
  seasonal: '#c99a1f',
  event: '#d8452a',
}

const SHORT = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']
const hhmm = (t: string) => t.slice(0, 5)

/**
 * When a program meets for one class: its own slots plus the all-class ones,
 * as "Sen & Kam · 16:00–18:00 · Lucky Square Lt. 5". Slots that share time
 * and place collapse into one line; lines are joined with "; ".
 */
// ── Weekly calendar (owner request, not on board 5.3; section 3 of the contract) ──

export interface WeekChip {
  programId: string
  programName: string
  /** Level name, or "Semua level" for a slot with class_level_id = null. */
  levelLabel: string
  levelId: string | null
  time: string
  venueId: string | null
  venueName: string
}

/**
 * One list of chips per weekday (index 0 = Senin .. 6 = Minggu), from
 * programs' slots directly (not generated sessions) — a slot without
 * sessions yet (new program) still shows up here, matching the contract's
 * "Data from programs/slots (not sessions)".
 */
export function weeklySlots(
  programList: Program[],
  levelList: Pick<ClassLevel, 'id' | 'name'>[],
  venueList: Pick<Venue, 'id' | 'name'>[],
  filter: { venueId: string | null; programId: string | null },
  /** The class ladder (ladderOrder output) — same-time chips of different
      levels must tie-break by ladder position (review B1), not by whatever
      order the backend's slots array happens to list them in. */
  ladder: Pick<ClassLevel, 'id'>[] = levelList,
): WeekChip[][] {
  const levelName = new Map(levelList.map((l) => [l.id, l.name]))
  const venueName = new Map(venueList.map((v) => [v.id, v.name]))
  const levelRank = new Map(ladder.map((l, i) => [l.id, i]))
  /** "Semua level" (class_level_id null) sorts before any named level. */
  const rank = (id: string | null) => (id === null ? -1 : (levelRank.get(id) ?? Number.MAX_SAFE_INTEGER))
  const days: WeekChip[][] = [[], [], [], [], [], [], []]
  for (const p of programList) {
    if (!p.is_active) continue
    if (filter.programId && p.id !== filter.programId) continue
    for (const s of p.slots) {
      if (!s.is_active) continue
      if (filter.venueId && s.venue_id !== filter.venueId) continue
      days[s.weekday]?.push({
        programId: p.id,
        programName: p.name,
        levelId: s.class_level_id,
        levelLabel: s.class_level_id ? (levelName.get(s.class_level_id) ?? '?') : 'Semua level',
        time: `${hhmm(s.start_time)}–${hhmm(s.end_time)}`,
        venueId: s.venue_id,
        venueName: s.venue_id ? (venueName.get(s.venue_id) ?? '—') : '—',
      })
    }
  }
  for (const list of days) {
    list.sort((a, b) => a.time.localeCompare(b.time) || rank(a.levelId) - rank(b.levelId) || a.programName.localeCompare(b.programName))
  }
  return days
}

export function scheduleFor(program: Program, levelId: string, venues: Venue[]): string {
  const slots = program.slots.filter((s) => s.class_level_id === null || s.class_level_id === levelId)
  if (slots.length === 0) {
    return program.kind === 'private' ? 'Sesuai janji' : 'Jadwal belum diatur'
  }
  const venueName = new Map(venues.map((v) => [v.id, v.name]))
  const groups = new Map<string, { days: number[]; time: string; venue: string | null }>()
  for (const s of slots) {
    const time = `${hhmm(s.start_time)}–${hhmm(s.end_time)}`
    const venue = s.venue_id ? (venueName.get(s.venue_id) ?? null) : null
    const key = `${time}|${venue}`
    const g = groups.get(key) ?? { days: [], time, venue }
    if (!g.days.includes(s.weekday)) g.days.push(s.weekday)
    groups.set(key, g)
  }
  return [...groups.values()]
    .map((g) => {
      const days = g.days.sort((a, b) => a - b).map((d) => SHORT[d])
      const dayText = days.length === 2 ? days.join(' & ') : days.join(', ')
      return [dayText, g.time, g.venue].filter(Boolean).join(' · ')
    })
    .join('; ')
}
