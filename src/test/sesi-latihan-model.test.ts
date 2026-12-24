import { describe, it, expect } from 'vitest'
import type { SessionAthlete, SessionDetail, SessionWeekItem } from '@/features/sessions/queries'
import {
  dateDes,
  dayShort,
  gradingProgress,
  hm,
  isEditable,
  isPresent,
  mondayOf,
  sendReadinessText,
  shiftWeek,
  tallyFromSummary,
  toStrip,
} from '@/pages/sesi-latihan/model'

function athlete(overrides: Partial<SessionAthlete> = {}): SessionAthlete {
  return {
    athlete_id: 'a1',
    name: 'Kirana Dewi',
    status: 'belum',
    checked_in_at: null,
    checked_in_by_name: null,
    izin_reason: null,
    scores: [],
    scores_complete: false,
    ...overrides,
  }
}

function detail(overrides: Partial<SessionDetail> = {}): SessionDetail {
  return {
    id: 's1',
    date: '2026-12-19',
    start_time: '10:00:00',
    end_time: '12:00:00',
    venue_name: 'Lucky Square Lt. 5',
    program_name: 'Reguler Weekend',
    class_level_name: 'Swift',
    class_level_id: 'swift',
    program_id: 'p1',
    status: 'berlangsung',
    has_materials: true,
    note: '',
    incident: false,
    incident_note: '',
    sent_at: null,
    sent_by_name: null,
    editable_until: null,
    is_locked: false,
    can_send: false,
    missing: [],
    cancel_reason: null,
    materials: [],
    coaches: [],
    athletes: [],
    is_assigned: true,
    can_manage: false,
    my_coach_checked_in: false,
    summary: { belum: 0, hadir: 0, telat: 0, izin: 0, alpa: 0 },
    ...overrides,
  }
}

describe('mondayOf / shiftWeek', () => {
  it('finds the Monday of the week containing a date', () => {
    expect(mondayOf(new Date(2026, 11, 19))).toBe('2026-12-14') // Sat 19 Dec -> Mon 14 Dec
    expect(mondayOf(new Date(2026, 11, 14))).toBe('2026-12-14') // Monday itself
    expect(mondayOf(new Date(2026, 11, 20))).toBe('2026-12-14') // Sunday -> previous Monday
  })
  it('shifts by whole weeks', () => {
    expect(shiftWeek('2026-12-14', 1)).toBe('2026-12-21')
    expect(shiftWeek('2026-12-14', -1)).toBe('2026-12-07')
  })
})

describe('date formatting', () => {
  it('dayShort / dateDes / hm', () => {
    expect(dayShort('2026-12-19')).toBe('SAB 19')
    expect(dateDes('2026-12-19')).toBe('19 DES')
    expect(hm('10:00:00')).toBe('10:00')
  })
})

describe('isPresent', () => {
  it('hadir and telat count as present; izin/alpa/belum do not', () => {
    expect(isPresent('hadir')).toBe(true)
    expect(isPresent('telat')).toBe(true)
    expect(isPresent('izin')).toBe(false)
    expect(isPresent('alpa')).toBe(false)
    expect(isPresent('belum')).toBe(false)
  })
})

describe('isEditable — sabotage: locked / unassigned / diliburkan cannot edit', () => {
  it('editable when assigned, open, and not locked', () => {
    expect(isEditable(detail({ is_assigned: true, is_locked: false, status: 'berlangsung' }))).toBe(true)
  })
  it('diliburkan is never editable', () => {
    expect(isEditable(detail({ status: 'diliburkan', is_locked: false, is_assigned: true }))).toBe(false)
  })
  it('locked (>24h after send) is not editable even if assigned', () => {
    expect(isEditable(detail({ status: 'terkirim', is_locked: true, is_assigned: true }))).toBe(false)
  })
  it('terkirim within the 24h window (not locked) is still editable', () => {
    expect(isEditable(detail({ status: 'terkirim', is_locked: false, is_assigned: true }))).toBe(true)
  })
  it('sabotage: an unassigned coach cannot edit even when the session is open', () => {
    expect(isEditable(detail({ status: 'berlangsung', is_locked: false, is_assigned: false }))).toBe(false)
  })
})

describe('tallyFromSummary', () => {
  it('reads counts straight from the server summary; unset label depends on editable/future', () => {
    const t = tallyFromSummary({ belum: 2, hadir: 1, telat: 1, izin: 1, alpa: 0 }, true)
    expect(t).toMatchObject({ hadir: 1, telat: 1, izin: 1, belumOrAlpa: 2, label: 'BELUM' })
    expect(tallyFromSummary({ belum: 0, hadir: 1, telat: 0, izin: 0, alpa: 2 }, false).label).toBe('ALPA')
  })
})

describe('gradingProgress — kontrak deviation: backend scores every listed material', () => {
  it('counts rated present athletes per material, ordered by position', () => {
    const materials = [
      { material_id: 'warmup', name: 'Pemanasan', minutes: 10, position: 0 },
      { material_id: 'tstop', name: 'T-stop', minutes: 10, position: 1 },
    ]
    const roster = [
      athlete({ athlete_id: 'a1', status: 'hadir', scores: [{ material_id: 'tstop', score: 4, prev_score: 3 }, { material_id: 'warmup', score: null, prev_score: null }] }),
      athlete({ athlete_id: 'a2', status: 'hadir', scores: [{ material_id: 'tstop', score: null, prev_score: null }, { material_id: 'warmup', score: null, prev_score: null }] }),
      athlete({ athlete_id: 'a3', status: 'izin', scores: [] }),
    ]
    const progress = gradingProgress(materials, roster)
    expect(progress.map((p) => p.name)).toEqual(['Pemanasan', 'T-stop'])
    expect(progress[1]).toMatchObject({ name: 'T-stop', rated: 1, present: 2, pct: 50 })
  })
})

describe('sendReadinessText — sabotage: send disabled until ready', () => {
  it('terjadwal (future) cannot be sent yet', () => {
    expect(sendReadinessText(detail({ status: 'terjadwal' })).ready).toBe(false)
  })
  it('diliburkan cannot be sent', () => {
    expect(sendReadinessText(detail({ status: 'diliburkan' })).ready).toBe(false)
  })
  it('blocked while can_send is false, surfacing the server missing reasons', () => {
    const r = sendReadinessText(detail({ status: 'berlangsung', can_send: false, missing: ['Penilaian belum lengkap untuk: Kirana Dewi.', 'Anda belum absen masuk.'] }))
    expect(r.ready).toBe(false)
    expect(r.text).toContain('Penilaian belum lengkap')
    expect(r.text).toContain('belum absen masuk')
  })
  it('ready once can_send is true', () => {
    const r = sendReadinessText(detail({ status: 'berlangsung', can_send: true, athletes: [athlete({ status: 'hadir' })] }))
    expect(r.ready).toBe(true)
    expect(r.text).toMatch(/siap dikirim/i)
  })
  it('already-sent sessions report as done', () => {
    expect(sendReadinessText(detail({ status: 'terkirim' })).ready).toBe(true)
  })
})

describe('toStrip', () => {
  it('sorts by date then start time and adds a day label', () => {
    const list: SessionWeekItem[] = [
      { id: 'b', date: '2026-12-16', start_time: '18:30:00', end_time: '20:30:00', venue_name: 'V', program_name: 'Latihan bersama', class_level_name: 'Semua level', status: 'terkirim', is_mine: true, has_materials: true },
      { id: 'a', date: '2026-12-14', start_time: '16:00:00', end_time: '18:00:00', venue_name: 'V', program_name: 'Reguler', class_level_name: 'Swift', status: 'terkirim', is_mine: true, has_materials: true },
    ]
    const strip = toStrip(list)
    expect(strip.map((s) => s.id)).toEqual(['a', 'b'])
    expect(strip[0].label).toBe('SEN 14 DES')
  })
})
