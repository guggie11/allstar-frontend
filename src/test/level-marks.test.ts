import { describe, it, expect } from 'vitest'
import { levelMarks } from '@/pages/training/model'
import type { ClassLevel, Tier } from '@/features/training/queries'

const tier = (id: string, order_index: number) => ({ id, name: id, color: null, order_index, is_active: true, used: 0, description: null }) as Tier
const lvl = (id: string, tier_id: string, disc: string, order_index: number) =>
  ({ id, name: id, tier_id, discipline_ids: [disc], order_index }) as unknown as ClassLevel

describe('levelMarks — nomor per disiplin, tingkat tertinggi = ikon (owner 31 Des)', () => {
  it('Classic & Slide masing-masing 1–3, Sirius = ikon, Swift = 1', () => {
    const tiers = [tier('pemula', 0), tier('menengah', 1), tier('mahir', 2)]
    const levels = [
      lvl('swift', 'pemula', 'general', 0),
      lvl('canopus-classic-1', 'menengah', 'classic', 1),
      lvl('canopus-classic-2', 'menengah', 'classic', 2),
      lvl('canopus-classic-3', 'menengah', 'classic', 3),
      lvl('sirius-classic', 'mahir', 'classic', 4),
      lvl('canopus-slide-1', 'menengah', 'slide', 5),
      lvl('canopus-slide-2', 'menengah', 'slide', 6),
      lvl('canopus-slide-3', 'menengah', 'slide', 7),
      lvl('sirius-slide', 'mahir', 'slide', 8),
    ]
    expect(Object.fromEntries(levelMarks(levels, tiers))).toEqual({
      swift: 1,
      'canopus-classic-1': 1,
      'canopus-classic-2': 2,
      'canopus-classic-3': 3,
      'sirius-classic': 'top',
      'canopus-slide-1': 1,
      'canopus-slide-2': 2,
      'canopus-slide-3': 3,
      'sirius-slide': 'top',
    })
  })

  it('satu tingkat saja: tidak ada ikon, semua bernomor', () => {
    const marks = levelMarks([lvl('a', 't', 'd', 0), lvl('b', 't', 'd', 1)], [tier('t', 0)])
    expect([...marks.values()]).toEqual([1, 2])
  })

  it('tingkat tertinggi yang nonaktif tidak dipakai; tingkat aktif tertinggi yang dapat ikon', () => {
    const tiers = [tier('pemula', 0), tier('menengah', 1), { ...tier('arsip', 5), is_active: false }]
    const marks = levelMarks([lvl('a', 'pemula', 'd', 0), lvl('b', 'menengah', 'd', 1), lvl('c', 'arsip', 'd', 2)], tiers)
    expect(marks.get('b')).toBe('top')
    expect(marks.get('c')).toBe(2)
  })
})
