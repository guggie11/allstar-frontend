import { describe, expect, it } from 'vitest'
import type { Program, Slot } from '@/features/training/queries'
import { weeklySlots } from './model'

function program(partial: Partial<Program> & { id: string; slots: Program['slots'] }): Program {
  return {
    name: partial.id,
    description: null,
    order_index: 0,
    is_active: true,
    used: 0,
    kind: 'regular',
    level_ids: [],
    schedule: { days: [], start_time: null, end_time: null, venue_id: null, together: false, by_appointment: false, overrides: [], text: 'Tanpa jadwal tetap' },
    schedule_text: 'Tanpa jadwal tetap',
    ...partial,
  }
}

function slot(partial: Partial<Slot> & { id: string; is_active?: boolean }): Slot & { id: string; is_active: boolean } {
  return {
    weekday: 0,
    start_time: '10:00:00',
    end_time: '12:00:00',
    venue_id: null,
    class_level_id: null,
    is_active: true,
    ...partial,
  }
}

const levels = [
  { id: 'swift', name: 'Swift' },
  { id: 'c1', name: 'Canopus 1' },
]
const venues = [
  { id: 'lucky', name: 'Lucky Square Lt. 5' },
  { id: 'tsm', name: 'Parkir P2 Trans Studio Mall' },
]

describe('weeklySlots', () => {
  it('buckets slots by weekday, Senin at index 0', () => {
    const days = weeklySlots(
      [
        program({
          id: 'weekday',
          name: 'Reguler Weekday',
          slots: [
            slot({ id: 's1', weekday: 0, start_time: '16:00:00', end_time: '18:00:00', venue_id: 'lucky' }),
            slot({ id: 's2', weekday: 3, start_time: '16:00:00', end_time: '18:00:00', venue_id: 'lucky' }),
          ],
        }),
      ],
      levels,
      venues,
      { venueId: null, programId: null },
    )
    expect(days).toHaveLength(7)
    expect(days[0]).toHaveLength(1)
    expect(days[0][0].programName).toBe('Reguler Weekday')
    expect(days[0][0].levelLabel).toBe('Semua level')
    expect(days[0][0].time).toBe('16:00–18:00')
    expect(days[0][0].venueName).toBe('Lucky Square Lt. 5')
    expect(days[3]).toHaveLength(1)
  })

  it('labels a slot with class_level_id as that level, not "Semua level"', () => {
    const days = weeklySlots(
      [
        program({
          id: 'weekend',
          name: 'Reguler Weekend',
          slots: [
            slot({ id: 's1', weekday: 5, start_time: '10:00:00', end_time: '12:00:00', venue_id: 'lucky', class_level_id: 'swift' }),
            slot({ id: 's2', weekday: 5, start_time: '10:00:00', end_time: '14:00:00', venue_id: 'lucky', class_level_id: 'c1' }),
          ],
        }),
      ],
      levels,
      venues,
      { venueId: null, programId: null },
    )
    expect(days[5].map((c) => c.levelLabel)).toEqual(['Swift', 'Canopus 1'])
  })

  it('excludes inactive programs', () => {
    const days = weeklySlots(
      [
        program({
          id: 'off',
          name: 'Off',
          is_active: false,
          slots: [slot({ id: 's1', weekday: 1, start_time: '10:00:00', end_time: '11:00:00' })],
        }),
      ],
      levels,
      venues,
      { venueId: null, programId: null },
    )
    expect(days[1]).toHaveLength(0)
  })

  it('excludes inactive slots (schedule changed, sessions already generated)', () => {
    const days = weeklySlots(
      [
        program({
          id: 'wd',
          name: 'Reguler Weekday',
          slots: [
            slot({ id: 's1', weekday: 1, start_time: '10:00:00', end_time: '11:00:00', is_active: false }),
            slot({ id: 's2', weekday: 1, start_time: '14:00:00', end_time: '15:00:00', is_active: true }),
          ],
        }),
      ],
      levels,
      venues,
      { venueId: null, programId: null },
    )
    expect(days[1]).toHaveLength(1)
    expect(days[1][0].time).toBe('14:00–15:00')
  })

  it('filters by venue and by program', () => {
    const list = [
      program({
        id: 'a',
        name: 'A',
        slots: [slot({ id: 's1', weekday: 2, start_time: '10:00:00', end_time: '11:00:00', venue_id: 'lucky' })],
      }),
      program({
        id: 'b',
        name: 'B',
        slots: [slot({ id: 's2', weekday: 2, start_time: '18:30:00', end_time: '20:30:00', venue_id: 'tsm' })],
      }),
    ]
    expect(weeklySlots(list, levels, venues, { venueId: 'tsm', programId: null })[2].map((c) => c.programName)).toEqual(['B'])
    expect(weeklySlots(list, levels, venues, { venueId: null, programId: 'a' })[2].map((c) => c.programName)).toEqual(['A'])
  })

  it('sorts chips within a day by time', () => {
    const days = weeklySlots(
      [
        program({
          id: 'a',
          name: 'A',
          slots: [
            slot({ id: 's1', weekday: 2, start_time: '18:30:00', end_time: '20:30:00' }),
            slot({ id: 's2', weekday: 2, start_time: '10:00:00', end_time: '11:00:00' }),
          ],
        }),
      ],
      levels,
      venues,
      { venueId: null, programId: null },
    )
    expect(days[2].map((c) => c.time)).toEqual(['10:00–11:00', '18:30–20:30'])
  })
})
