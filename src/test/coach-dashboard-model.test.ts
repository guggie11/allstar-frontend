import { describe, it, expect } from 'vitest'
import type { DashboardScheduleItem } from '@/features/sessions/queries'
import { dateNum, dayName, fullDateMono, hm, isSameDate, mondayOf, weekGrid } from '@/pages/coach-dashboard/model'
import { dateISOInTimeZone } from '@/shared/lib/timezone'

describe('coach dashboard model', () => {
  it('dayName / dateNum', () => {
    expect(dayName('2026-12-16')).toBe('Rab')
    expect(dateNum('2026-12-16')).toBe(16)
  })
  it('hm trims seconds', () => {
    expect(hm('18:30:00')).toBe('18:30')
  })
  it('fullDateMono formats like the design eyebrow', () => {
    expect(fullDateMono('2026-12-19T10:42:00')).toBe('SAB, 19 DES 2026')
  })
  it('isSameDate compares an ISO date string against a Date', () => {
    expect(isSameDate('2026-12-19', new Date(2026, 11, 19))).toBe(true)
    expect(isSameDate('2026-12-19', new Date(2026, 11, 20))).toBe(false)
  })
  it('mondayOf matches the sesi-latihan helper (B3: WIB, noon-UTC instant for determinism)', () => {
    expect(mondayOf(new Date('2026-12-19T12:00:00Z'))).toBe('2026-12-14')
  })
})

describe('weekGrid', () => {
  it('buckets the flat schedule list into one entry per day of the week', () => {
    const schedule: DashboardScheduleItem[] = [
      { session_id: 's1', date: '2026-12-16', start_time: '18:30:00', end_time: '20:30:00', class_level_name: 'Semua level', program_name: 'Latihan bersama', venue_name: 'Parkir P2', status: 'terjadwal', is_today: false },
      { session_id: 's2', date: '2026-12-19', start_time: '10:00:00', end_time: '12:00:00', class_level_name: 'Swift', program_name: 'Reguler Weekend', venue_name: 'Lucky Square', status: 'terjadwal', is_today: true },
    ]
    const grid = weekGrid(schedule, new Date('2026-12-19T12:00:00Z')) // Saturday 19 Dec -> week of Mon 14 Dec
    expect(grid).toHaveLength(7)
    expect(grid[0].date).toBe('2026-12-14')
    const wed = grid.find((d) => d.date === '2026-12-16')
    expect(wed?.sessions).toEqual([{ title: 'Latihan bersama', time: '18:30–20:30' }])
    const sat = grid.find((d) => d.date === '2026-12-19')
    expect(sat?.sessions).toEqual([{ title: 'Swift', time: '10:00–12:00' }])
    const empty = grid.find((d) => d.date === '2026-12-15')
    expect(empty?.sessions).toEqual([])
  })

  it('sabotage: a session dated for today lands in today\'s column, not just the hero card', () => {
    // Mirrors the real backend: `schedule` only covers Mon..Sun of the
    // requesting week, with is_today flagging the matching row — so a mock
    // (or dashboard caller) must keep `now` and the schedule dates in the
    // same week, or the grid silently renders 7 empty columns while a stale
    // "today" session still shows in the hero card by id alone. "Today" is
    // the club's WIB calendar day (B3), matching what the backend means by
    // `is_today` — not the test runner's local day.
    const now = new Date() // real wall-clock "today", like the live dashboard page uses
    const todayIso = dateISOInTimeZone(now)
    const schedule: DashboardScheduleItem[] = [
      { session_id: 'today', date: todayIso, start_time: '18:30:00', end_time: '20:30:00', class_level_name: 'Semua level', program_name: 'Latihan bersama', venue_name: 'Parkir P2', status: 'terjadwal', is_today: true },
    ]
    const grid = weekGrid(schedule, now)
    const todayCol = grid.find((d) => d.date === todayIso)
    expect(todayCol?.sessions).toEqual([{ title: 'Latihan bersama', time: '18:30–20:30' }])
    expect(grid.filter((d) => d.sessions.length > 0)).toHaveLength(1)
  })
})
