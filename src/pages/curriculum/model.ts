import type { Measurement } from '@/features/curriculum/queries'

export const MEASUREMENTS: { value: Measurement; label: string; hint: string }[] = [
  { value: 'rubric', label: 'Rubrik', hint: 'Belum Bisa → Mahir' },
  { value: 'rubric_time', label: 'Rubrik + waktu', hint: 'Rubrik ditambah waktu tempuh' },
  { value: 'rubric_count', label: 'Rubrik + jumlah', hint: 'Rubrik ditambah jumlah cone atau percobaan' },
  { value: 'numeric', label: 'Angka', hint: 'Repetisi, detik, atau meter' },
  { value: 'scale', label: 'Skala 1–5', hint: 'Pengamatan pelatih' },
  { value: 'none', label: 'Tidak dinilai', hint: 'Cukup dicatat ikut' },
]

export function measurementLabel(value: string): string {
  return MEASUREMENTS.find((m) => m.value === value)?.label ?? value
}

/** Icons offered for a category; each must exist in lucide-react (tested). */
export const CATEGORY_ICONS = [
  'Footprints',
  'Sparkles',
  'Dumbbell',
  'Flame',
  'BookOpen',
  'Brain',
  'Timer',
  'Trophy',
  'HeartPulse',
  'Shield',
  'Zap',
  'Sun',
  'Plus',
]

export const DEFAULT_COLOR = '#d8452a'

/** The list with the item at `index` moved one step; null at either end. */
export function moved<T>(list: T[], index: number, direction: -1 | 1): T[] | null {
  const target = index + direction
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return null
  const next = [...list]
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
}

/** Read the API's error message, falling back to something useful. */
export function apiMessage(error: unknown, fallback: string): string {
  const message = (error as { response?: { data?: { error?: { message?: string } } } })
    ?.response?.data?.error?.message
  return message || fallback
}
