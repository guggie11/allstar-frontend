import { describe, it, expect, vi } from 'vitest'
import type { SessionAthlete, SessionDetail, SessionWeekItem } from '@/features/sessions/queries'
import {
  dateDes,
  dayShort,
  errorDetails,
  gradingProgress,
  hm,
  isEditable,
  isLockedAfterSend,
  isPreWindow,
  isPresent,
  mondayOf,
  sendReadinessText,
  sessionTitle,
  shiftWeek,
  tallyFromAthletes,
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
    opens_at: '2026-12-19T02:00:00Z',
    ...overrides,
  }
}

describe('mondayOf / shiftWeek', () => {
  it('finds the Monday of the week containing a date (noon UTC instants, TZ-independent)', () => {
    expect(mondayOf(new Date('2026-12-19T12:00:00Z'))).toBe('2026-12-14') // Sat 19 Dec -> Mon 14 Dec
    expect(mondayOf(new Date('2026-12-14T12:00:00Z'))).toBe('2026-12-14') // Monday itself
    expect(mondayOf(new Date('2026-12-20T12:00:00Z'))).toBe('2026-12-14') // Sunday -> previous Monday
  })
  it('shifts by whole weeks', () => {
    expect(shiftWeek('2026-12-14', 1)).toBe('2026-12-21')
    expect(shiftWeek('2026-12-14', -1)).toBe('2026-12-07')
  })
})

describe('mondayOf — sabotage (B3): club timezone (WIB), not the browser/system timezone', () => {
  const RealDate = Date
  function withSystemTime(iso: string, run: () => void) {
    vi.useFakeTimers()
    vi.setSystemTime(new RealDate(iso))
    try {
      run()
    } finally {
      vi.useRealTimers()
    }
  }

  it('Sunday 17:30 UTC — already Monday 00:30 WIB — resolves to the WIB Monday under TZ=UTC', () => {
    vi.stubEnv('TZ', 'UTC')
    withSystemTime('2026-12-27T17:30:00Z', () => {
      expect(mondayOf(new Date())).toBe('2026-12-28')
    })
    vi.unstubAllEnvs()
  })

  it('same instant resolves to the same WIB Monday under TZ=America/New_York', () => {
    vi.stubEnv('TZ', 'America/New_York')
    withSystemTime('2026-12-27T17:30:00Z', () => {
      expect(mondayOf(new Date())).toBe('2026-12-28')
    })
    vi.unstubAllEnvs()
  })

  it('does not depend on the default parameter alone: an explicit instant behaves the same under either TZ', () => {
    vi.stubEnv('TZ', 'UTC')
    expect(mondayOf(new Date('2026-12-27T17:30:00Z'))).toBe('2026-12-28')
    vi.stubEnv('TZ', 'America/New_York')
    expect(mondayOf(new Date('2026-12-27T17:30:00Z'))).toBe('2026-12-28')
    vi.unstubAllEnvs()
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

describe('isPreWindow vs isLockedAfterSend — review item 4: two different "locked" states, same is_locked flag', () => {
  it('pre-window preview: terjadwal + is_locked true + opens_at in the future', () => {
    const now = new Date('2026-12-19T01:00:00Z') // 08:00 WIB — before the session's opens_at (02:00Z/09:00 WIB)
    const d = detail({ status: 'terjadwal', is_locked: true, opens_at: '2026-12-19T02:00:00Z', missing: ['Check-in dibuka pukul 09:00 WIB.'] })
    expect(isPreWindow(d, now)).toBe(true)
    expect(isLockedAfterSend(d)).toBe(false)
  })

  it('locked after send: terkirim + is_locked true, well after the session (and its opens_at) already happened', () => {
    const now = new Date('2026-12-19T13:00:00Z') // after the session ended and the report was sent
    const d = detail({ status: 'terkirim', is_locked: true, opens_at: '2026-12-19T02:00:00Z', sent_at: '2026-12-19T12:30:00Z' })
    expect(isPreWindow(d, now)).toBe(false)
    expect(isLockedAfterSend(d)).toBe(true)
  })

  it('sabotage: never both at once — the two "locked" reasons are mutually exclusive by status', () => {
    const now = new Date('2026-12-19T13:00:00Z')
    const preWindow = detail({ status: 'terjadwal', is_locked: true, opens_at: '2099-01-01T02:00:00Z' })
    const afterSend = detail({ status: 'terkirim', is_locked: true, opens_at: '2026-12-19T02:00:00Z' })
    expect(isPreWindow(preWindow, now) && isLockedAfterSend(preWindow)).toBe(false)
    expect(isPreWindow(afterSend, now) && isLockedAfterSend(afterSend)).toBe(false)
  })

  it('a session cancelled before its window is not "pre-window" (no "Check-in dibuka" banner next to "diliburkan")', () => {
    const now = new Date('2026-12-19T01:00:00Z')
    const d = detail({ status: 'diliburkan', is_locked: true, opens_at: '2026-12-19T02:00:00Z', cancel_reason: 'Hujan deras' })
    expect(isPreWindow(d, now)).toBe(false)
    expect(isLockedAfterSend(d)).toBe(false)
  })

  it('once the window opens (now >= opens_at), isPreWindow flips to false even if status briefly lags', () => {
    const justOpened = new Date('2026-12-19T02:00:01Z')
    expect(isPreWindow(detail({ opens_at: '2026-12-19T02:00:00Z' }), justOpened)).toBe(false)
  })
})

describe('sessionTitle — review item 5: program + level, so same-day duplicates are distinguishable', () => {
  it('includes the level for a leveled class', () => {
    expect(sessionTitle({ program_name: 'Reguler Weekend', class_level_name: 'Canopus 2' })).toBe('Reguler Weekend · Canopus 2')
  })
  it('includes "Semua level" for an all-level session the same way', () => {
    expect(sessionTitle({ program_name: 'Latihan bersama', class_level_name: 'Semua level' })).toBe('Latihan bersama · Semua level')
  })
  it('sabotage: two same-day sessions with the same program name now render distinct titles', () => {
    const a = sessionTitle({ program_name: 'Reguler Weekend', class_level_name: 'Canopus 2' })
    const b = sessionTitle({ program_name: 'Reguler Weekend', class_level_name: 'Swift' })
    expect(a).not.toBe(b)
  })
})

describe('tallyFromSummary', () => {
  it('reads counts straight from the server summary; unset label depends on editable/future', () => {
    const t = tallyFromSummary({ belum: 2, hadir: 1, telat: 1, izin: 1, alpa: 0 }, true)
    expect(t).toMatchObject({ hadir: 1, telat: 1, izin: 1, belumOrAlpa: 2, label: 'BELUM' })
    expect(tallyFromSummary({ belum: 0, hadir: 1, telat: 0, izin: 0, alpa: 2 }, false).label).toBe('ALPA')
  })
})

describe('tallyFromAthletes — review item 3: Ringkasan must match the rendered roster, not the server summary', () => {
  it('counts statuses straight from the athletes array', () => {
    const roster = [
      athlete({ athlete_id: 'a1', status: 'hadir' }),
      athlete({ athlete_id: 'a2', status: 'telat' }),
      athlete({ athlete_id: 'a3', status: 'izin' }),
      athlete({ athlete_id: 'a4', status: 'belum' }),
      athlete({ athlete_id: 'a5', status: 'alpa' }),
    ]
    expect(tallyFromAthletes(roster, true)).toMatchObject({ hadir: 1, telat: 1, izin: 1, belumOrAlpa: 2, label: 'BELUM' })
  })

  it('sabotage: reflects an optimistic row the server summary has not caught up to yet', () => {
    // Simulates the moment right after onMutate flips a1 to 'hadir' but
    // before onSettled's server detail/invalidate lands — the server's
    // `summary` dict would still say belum:1 here.
    const roster = [athlete({ athlete_id: 'a1', status: 'hadir' })]
    expect(tallyFromAthletes(roster, true)).toMatchObject({ hadir: 1, belumOrAlpa: 0 })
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

describe('errorDetails — M4: SESSION_NOT_READY details surfaced in the send card', () => {
  function axiosLikeError(code: string, details: unknown) {
    return { response: { data: { error: { code, message: 'x', details } } } }
  }
  it('returns the details list for a matching error code', () => {
    const e = axiosLikeError('SESSION_NOT_READY', ['Anda belum absen masuk.', 'Penilaian belum lengkap untuk: Kirana Dewi.'])
    expect(errorDetails(e, 'SESSION_NOT_READY')).toEqual(['Anda belum absen masuk.', 'Penilaian belum lengkap untuk: Kirana Dewi.'])
  })
  it('is empty for a different error code (does not leak unrelated details)', () => {
    const e = axiosLikeError('VALIDATION_ERROR', ['something else'])
    expect(errorDetails(e, 'SESSION_NOT_READY')).toEqual([])
  })
  it('is empty when details is missing or not an array', () => {
    expect(errorDetails(axiosLikeError('SESSION_NOT_READY', undefined), 'SESSION_NOT_READY')).toEqual([])
    expect(errorDetails(axiosLikeError('SESSION_NOT_READY', 'not-an-array'), 'SESSION_NOT_READY')).toEqual([])
  })
  it('is empty for a non-axios error (network failure, plain Error, ...)', () => {
    expect(errorDetails(new Error('network down'), 'SESSION_NOT_READY')).toEqual([])
    expect(errorDetails(undefined, 'SESSION_NOT_READY')).toEqual([])
  })
})

describe('showRsvpChip (Jadwal latihan RSVP on the coach roster)', () => {
  it('shows while the athlete is still belum', async () => {
    const { showRsvpChip } = await import('@/pages/sesi-latihan/model')
    expect(showRsvpChip({ status: 'belum', izin_reason: null, rsvp: true })).toBe(true)
  })
  it('hides once the coach recorded a status, so it never contradicts ALPA/HADIR', async () => {
    const { showRsvpChip } = await import('@/pages/sesi-latihan/model')
    for (const status of ['hadir', 'telat', 'alpa', 'izin'] as const) {
      expect(showRsvpChip({ status, izin_reason: null, rsvp: true })).toBe(false)
    }
  })
  it('hides without an RSVP or with an izin reason', async () => {
    const { showRsvpChip } = await import('@/pages/sesi-latihan/model')
    expect(showRsvpChip({ status: 'belum', izin_reason: null, rsvp: false })).toBe(false)
    expect(showRsvpChip({ status: 'belum', izin_reason: 'Sakit', rsvp: true })).toBe(false)
  })
})
