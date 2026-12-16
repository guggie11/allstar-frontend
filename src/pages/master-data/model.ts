import type { ClassLevel, ProgramKind, Slot, Venue } from '@/features/training/queries'

export const KIND_LABELS: Record<ProgramKind, string> = {
  regular: 'Rutin',
  private: 'Privat',
  seasonal: 'Musiman',
  event: 'Event',
}

/** 0 = Senin, matching the backend (Python's date.weekday()). */
export const WEEKDAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu']
const SHORT = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']

const hhmm = (t: string) => t.slice(0, 5)

/**
 * "Sab & Min 10:00–12:00 (Swift), 10:00–14:00 (4 level) · Lucky Square Lt. 5"
 *
 * Slots are grouped by time range and level set, so a weekend program that
 * runs longer for upper classes still reads as one line.
 */
export function scheduleSummary(
  slots: Slot[],
  venues: Pick<Venue, 'id' | 'name'>[],
  levels: Pick<ClassLevel, 'id' | 'name'>[],
): string {
  if (slots.length === 0) return 'Tanpa jadwal tetap'
  const levelName = new Map(levels.map((l) => [l.id, l.name]))
  const venueName = new Map(venues.map((v) => [v.id, v.name]))

  const days = [...new Set(slots.map((s) => s.weekday))].sort()
  const byRange = new Map<string, Set<string | null>>()
  for (const s of slots) {
    const key = `${hhmm(s.start_time)}–${hhmm(s.end_time)}`
    if (!byRange.has(key)) byRange.set(key, new Set())
    byRange.get(key)!.add(s.class_level_id)
  }
  const ranges = [...byRange.entries()].map(([range, ids]) => {
    if (ids.has(null)) return range
    const names = [...ids].map((id) => levelName.get(id!) ?? '?')
    return `${range} (${names.length > 2 ? `${names.length} level` : names.join(', ')})`
  })
  const places = [...new Set(slots.map((s) => (s.venue_id ? venueName.get(s.venue_id) : null)))]
    .filter(Boolean)
    .join(', ')
  const dayText = days.map((d) => SHORT[d]).join(' & ')
  return `${dayText} ${ranges.join(', ')}${places ? ` · ${places}` : ''}`
}

/** The ids of `list` with the one at `index` moved a step; null at either end. */
export function reordered<T>(list: T[], index: number, direction: -1 | 1): T[] | null {
  const target = index + direction
  if (index < 0 || target < 0 || target >= list.length) return null
  const next = [...list]
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
}
