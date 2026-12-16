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
