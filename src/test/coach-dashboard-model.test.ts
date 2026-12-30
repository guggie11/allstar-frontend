import { describe, it, expect } from 'vitest'
import type { DashboardScheduleItem } from '@/features/sessions/queries'
import {
  attentionWithoutHealthLetter,
  canSendReminder,
  dateNum,
  dayName,
  formatDelta,
  fullDateMono,
  heroConfirmedCount,
  hm,
  isSameDate,
  mondayOf,
  nextCycleAction,
  pendingReminderCount,
  visibleRosterRows,
  weekGrid,
} from '@/pages/coach-dashboard/model'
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

describe('Tahap 2 — attentionWithoutHealthLetter (item 5)', () => {
  it('drops health_letter but keeps alpa_3x — surat sehat no longer exists in design v8', () => {
    const items = [
      { athlete_id: 'a1', name: 'A', reason: 'alpa_3x', detail: 'x' },
      { athlete_id: 'a2', name: 'B', reason: 'health_letter', detail: 'y' },
    ]
    expect(attentionWithoutHealthLetter(items)).toEqual([items[0]])
  })
})

describe('Tahap 2 — heroConfirmedCount (item 1)', () => {
  it('uses the RSVP plan before the session starts', () => {
    expect(heroConfirmedCount({ status: 'terjadwal', rsvp_confirmed_count: 39, present_count: 0 })).toBe(39)
  })
  it('switches to the real check-in count once the session is no longer terjadwal', () => {
    expect(heroConfirmedCount({ status: 'berlangsung', rsvp_confirmed_count: 39, present_count: 12 })).toBe(12)
    expect(heroConfirmedCount({ status: 'terkirim', rsvp_confirmed_count: 39, present_count: 44 })).toBe(44)
  })
})

describe('Tahap 2 — nextCycleAction (item 2: Belum → Hadir → Izin → Belum)', () => {
  it('belum/alpa -> check-in hadir', () => {
    expect(nextCycleAction('belum')).toBe('checkin_hadir')
    expect(nextCycleAction('alpa')).toBe('checkin_hadir')
  })
  it('hadir/telat -> izin', () => {
    expect(nextCycleAction('hadir')).toBe('izin')
    expect(nextCycleAction('telat')).toBe('izin')
  })
  it('izin -> undo (back to belum)', () => {
    expect(nextCycleAction('izin')).toBe('undo')
  })
})

describe('Tahap 2 — visibleRosterRows (item 2: at most 8 rows)', () => {
  it('caps at 8, in order', () => {
    const athletes = Array.from({ length: 12 }, (_, i) => ({ id: String(i) }))
    const rows = visibleRosterRows(athletes)
    expect(rows).toHaveLength(8)
    expect(rows[0].id).toBe('0')
    expect(rows[7].id).toBe('7')
  })
  it('a roster of 5 stays at 5', () => {
    const athletes = Array.from({ length: 5 }, (_, i) => ({ id: String(i) }))
    expect(visibleRosterRows(athletes)).toHaveLength(5)
  })
})

describe('Tahap 2 — pendingReminderCount / canSendReminder (item 3)', () => {
  const athlete = (over: Partial<{ rsvp: boolean; izin_by_family: boolean; status: 'belum' | 'hadir' }> = {}) =>
    ({ rsvp: false, izin_by_family: false, status: 'belum' as const, ...over })

  it('counts only athletes with no RSVP, no izin, and status belum', () => {
    const athletes = [athlete(), athlete({ rsvp: true }), athlete({ izin_by_family: true }), athlete({ status: 'hadir' })]
    expect(pendingReminderCount(athletes)).toBe(1)
  })
  it('disabled once the session has started, even with pending athletes', () => {
    expect(canSendReminder({ status: 'berlangsung', athletes: [athlete()] })).toBe(false)
  })
  it('disabled when nothing to send', () => {
    expect(canSendReminder({ status: 'terjadwal', athletes: [athlete({ rsvp: true })] })).toBe(false)
  })
  it('enabled: not started, and at least one pending family', () => {
    expect(canSendReminder({ status: 'terjadwal', athletes: [athlete()] })).toBe(true)
  })
})

describe('Tahap 2 — formatDelta (item 4: hide when no comparable data)', () => {
  it('null is hidden (not a 0)', () => {
    expect(formatDelta(null)).toBeNull()
  })
  it('positive gets a +, negative a − (en-dash, matching the design)', () => {
    expect(formatDelta(3)).toBe('+3')
    expect(formatDelta(-2, '%')).toBe('−2%')
  })
  it('zero is still shown explicitly (± matches "no change" without implying hidden/missing)', () => {
    expect(formatDelta(0)).toBe('±0')
  })
})
