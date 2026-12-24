import { describe, it, expect } from 'vitest'
import type { ClassLevel, Program, Tier } from '@/features/training/queries'
import type { TariffFees, TariffKpis, TariffPair, TariffVersion } from '@/features/finance/queries'
import {
  buildFees,
  buildHistory,
  buildKpis,
  buildRows,
  buildSchedulePayload,
  digits,
  draftFromPairs,
  feeDraftFromFees,
  fmtInput,
  jt,
  monthLabel,
  parseAmount,
  pairKey,
  rb,
  rp,
  scheduleShort,
} from '@/pages/tarif/model'

function level(overrides: Partial<ClassLevel> = {}): ClassLevel {
  return {
    id: 'swift', name: 'Swift', description: null, order_index: 0, is_active: true, used: 0,
    tier_id: 't-beginner', capacity: null, alias: null, sessions_per_month: 8,
    coaches: [], discipline_ids: [], member_count: 0, program_schedules: [], program_ids: [],
    promo_attendance_pct: 80, promo_material_pct: 100, promo_min_months: 4, promo_exam: true,
    ...overrides,
  }
}
function tier(overrides: Partial<Tier> = {}): Tier {
  return { id: 't-beginner', name: 'Beginner', description: null, order_index: 0, is_active: true, used: 0, color: '#7ba7c7', ...overrides }
}
function program(overrides: Partial<Program> = {}): Program {
  return {
    id: 'weekday', name: 'Reguler Weekday', description: null, order_index: 0, is_active: true, used: 0,
    kind: 'regular', level_ids: [], slots: [],
    schedule: { days: [0, 3], start_time: '16:00', end_time: '18:00', venue_id: null, together: true, by_appointment: false, overrides: [], text: 'Sen & Kam 16:00-18:00' },
    schedule_text: 'Sen & Kam 16:00-18:00',
    ...overrides,
  }
}
function pair(overrides: Partial<TariffPair> = {}): TariffPair {
  return {
    class_level_id: 'swift', class_level_name: 'Swift', program_id: 'weekday', program_name: 'Reguler Weekday',
    open: true, active_count: 3, current_price: 300000, scheduled_price: null, ...overrides,
  }
}
function version(overrides: Partial<TariffVersion> = {}): TariffVersion {
  return {
    id: 'v1', effective_month: '2026-07-01', status: 'BERLAKU',
    fees: { privat_sesi: 450000, fun_holiday: 450000, street_rolling: 100000, denda: null },
    notify_parents: true, notified_count: 12, created_at: '2026-06-01T00:00:00Z', cancelled_at: null, can_cancel: false,
    ...overrides,
  }
}
function kpis(overrides: Partial<TariffKpis> = {}): TariffKpis {
  return { active_athletes: 45, monthly_billing_now: 10_000_000, avg_per_athlete: 222222, cheapest_price: 300000, most_expensive_price: 1000000, ...overrides }
}

describe('format helpers', () => {
  it('rp formats integer rupiah id-ID', () => {
    expect(rp(300000)).toBe('Rp 300.000')
  })
  it('jt abbreviates to juta', () => {
    expect(jt(1250000)).toBe('Rp 1,3 jt')
  })
  it('rb shows signed thousands', () => {
    expect(rb(50000)).toBe('+50 rb')
    expect(rb(-20000)).toBe('−20 rb')
  })
  it('digits strips non-numeric characters', () => {
    expect(digits('Rp 300.000')).toBe('300000')
  })
  it('fmtInput formats a raw digit string', () => {
    expect(fmtInput('300000')).toBe('300.000')
    expect(fmtInput('')).toBe('')
  })
  it('parseAmount parses or returns null', () => {
    expect(parseAmount('300.000')).toBe(300000)
    expect(parseAmount('')).toBeNull()
  })
  it('monthLabel renders "1 Feb 2027"', () => {
    expect(monthLabel('2027-02-01')).toBe('1 Feb 2027')
  })
  it('scheduleShort: appointment, days, none', () => {
    expect(scheduleShort(program({ schedule: { ...program().schedule, by_appointment: true } }))).toBe('SESUAI JANJI')
    expect(scheduleShort(program())).toBe('SEN & KAM')
    expect(scheduleShort(program({ schedule: { ...program().schedule, days: [] } }))).toBe('—')
  })
})

describe('draftFromPairs / feeDraftFromFees', () => {
  it('seeds a draft from open pairs only', () => {
    const pairs = [pair(), pair({ program_id: 'weekend', open: false, current_price: null })]
    const draft = draftFromPairs(pairs)
    expect(draft[pairKey('swift', 'weekday')]).toBe('300000')
    expect(draft[pairKey('swift', 'weekend')]).toBeUndefined()
  })
  it('seeds fee drafts, denda null -> empty string', () => {
    const fees: TariffFees = { privat_sesi: 450000, fun_holiday: 0, street_rolling: 100000, denda: null }
    expect(feeDraftFromFees(fees)).toEqual({ privat_sesi: '450000', fun_holiday: '0', street_rolling: '100000', denda: '' })
  })
})

describe('buildRows', () => {
  const levels = [level()]
  const tiers = [tier()]
  const progs = [program()]

  it('open pair unchanged: no highlight, shows per-session estimate', () => {
    const draft = draftFromPairs([pair()])
    const result = buildRows(levels, tiers, progs, [pair()], draft)
    expect(result.changed).toBe(0)
    expect(result.invalid).toBe(0)
    const cell = result.rows[0].cells[0]
    expect(cell.open).toBe(true)
    expect(cell.note).toContain('/SESI')
  })

  it('changed price highlights yellow and counts affected athletes', () => {
    const draft = { [pairKey('swift', 'weekday')]: '350000' }
    const result = buildRows(levels, tiers, progs, [pair()], draft)
    expect(result.changed).toBe(1)
    expect(result.affected).toBe(3)
    expect(result.rows[0].cells[0].bg).toBe('#fbf3dd')
  })

  it('closed pair renders "Tidak dibuka", excluded from billing', () => {
    const result = buildRows(levels, tiers, progs, [pair({ open: false })], {})
    expect(result.rows[0].cells[0].open).toBe(false)
    expect(result.billNow).toBe(0)
  })

  it('empty price on an open pair is invalid ("ISI HARGA")', () => {
    const result = buildRows(levels, tiers, progs, [pair()], { [pairKey('swift', 'weekday')]: '' })
    expect(result.invalid).toBe(1)
    expect(result.rows[0].cells[0].note).toBe('ISI HARGA')
  })

  it('Rp 0 on an open pair is invalid too (backend requires amount ≥ 1)', () => {
    const result = buildRows(levels, tiers, progs, [pair()], { [pairKey('swift', 'weekday')]: '0' })
    expect(result.invalid).toBe(1)
    expect(result.rows[0].cells[0].note).toBe('ISI HARGA')
  })

  it('tier color falls back to a stable palette when the tier has none', () => {
    const result = buildRows(levels, [tier({ color: null })], progs, [pair()], {})
    expect(result.rows[0].color).toBe('#7ba7c7')
  })
})

describe('buildFees', () => {
  const current: TariffFees = { privat_sesi: 450000, fun_holiday: 450000, street_rolling: 100000, denda: null }

  it('unchanged fees: no diff', () => {
    const draft = feeDraftFromFees(current)
    const result = buildFees(current, draft)
    expect(result.changed).toBe(0)
  })
  it('changed fee is flagged with a diff string', () => {
    const draft = { ...feeDraftFromFees(current), street_rolling: '150000' }
    const result = buildFees(current, draft)
    expect(result.changed).toBe(1)
    expect(result.diffs[0]).toContain('Street Rolling')
  })
  it('clearing a fee to empty (denda) counts as a change when it had a value', () => {
    const withDenda = { ...current, denda: 50000 }
    const draft = { ...feeDraftFromFees(withDenda), denda: '' }
    const result = buildFees(withDenda, draft)
    expect(result.changed).toBe(1)
  })
  it('locked fees are always present and not editable', () => {
    const result = buildFees(current, feeDraftFromFees(current))
    const locked = result.rows.filter((r) => r.locked)
    expect(locked.length).toBe(3)
    expect(locked.every((r) => r.lockText === 'Gratis')).toBe(true)
  })
})

describe('buildKpis', () => {
  it('shows "Belum ada" when nothing changed', () => {
    const result = buildKpis(kpis(), 10_000_000, 0, false)
    expect(result[3].value).toBe('Belum ada')
  })
  it('shows the after-change preview when something changed', () => {
    const result = buildKpis(kpis(), 10_500_000, 3, true)
    expect(result[3].label).toBe('Setelah perubahan')
    expect(result[3].sub).toContain('3 ATLET TERDAMPAK')
  })
  it('passes through backend-computed KPI values verbatim', () => {
    const result = buildKpis(kpis({ active_athletes: 45 }), 10_000_000, 0, false)
    expect(result[0].value).toBe('45')
    expect(result[1].value).toBe(jt(10_000_000))
  })
})

describe('buildHistory', () => {
  it('sorts newest effective_month first and maps status labels', () => {
    const history = [
      version({ id: 'old', effective_month: '2026-01-01', status: 'SELESAI' }),
      version({ id: 'new', effective_month: '2026-07-01', status: 'BERLAKU' }),
    ]
    const rows = buildHistory(history)
    expect(rows.map((r) => r.id)).toEqual(['new', 'old'])
    expect(rows[0].st).toBe('BERLAKU')
  })
  it('only a version the backend flags can_cancel can be cancelled', () => {
    const rows = buildHistory([
      version({ id: 'v1', status: 'TERJADWAL', can_cancel: true }),
      version({ id: 'v2', status: 'BERLAKU', can_cancel: false }),
    ])
    expect(rows.find((r) => r.id === 'v1')?.canCancel).toBe(true)
    expect(rows.find((r) => r.id === 'v2')?.canCancel).toBe(false)
  })
})

describe('buildSchedulePayload', () => {
  it('only includes open pairs and parses drafts to numbers', () => {
    const pairs = [pair(), pair({ program_id: 'weekend', open: false })]
    const draft = { [pairKey('swift', 'weekday')]: '350000' }
    const feeDraft = { privat_sesi: '450000', fun_holiday: '', street_rolling: '100000', denda: '' }
    const payload = buildSchedulePayload(pairs, draft, feeDraft, '2027-02-01', true)
    expect(payload.prices).toEqual([{ class_level_id: 'swift', program_id: 'weekday', amount: 350000 }])
    expect(payload.fees.denda).toBeNull()
    expect(payload.fees.street_rolling).toBe(100000)
    expect(payload.effective_month).toBe('2027-02-01')
    expect(payload.notify_parents).toBe(true)
  })
})
