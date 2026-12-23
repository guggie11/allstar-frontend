import { describe, it, expect } from 'vitest'
import {
  eventLabel,
  fillLabel,
  formatDate,
  initials,
  isOverCapacity,
  rangeText,
  validateCoachInLevel,
  validateLevelMove,
  validateStatusChange,
} from '@/features/members/model'

describe('fillLabel', () => {
  it('shows count/capacity when capacity is set', () => {
    expect(fillLabel(8, 12)).toBe('8 / 12')
  })
  it('shows just the count when capacity is null (kontrak §Kelas)', () => {
    expect(fillLabel(8, null)).toBe('8')
  })
})

describe('isOverCapacity', () => {
  it('strictly > capacity (owner decision round 2 + backend over_capacity): exactly full is not over', () => {
    expect(isOverCapacity(12, 12)).toBe(false)
    expect(isOverCapacity(13, 12)).toBe(true)
    expect(isOverCapacity(11, 12)).toBe(false)
  })
  it('null capacity is never over', () => {
    expect(isOverCapacity(999, null)).toBe(false)
  })
})

describe('validateStatusChange — sabotage: reason required for cuti/nonaktif', () => {
  it('blocks cuti without a reason', () => {
    expect(validateStatusChange('active', 'cuti', '')).toMatch(/alasan cuti wajib/i)
  })
  it('blocks nonaktif without a reason', () => {
    expect(validateStatusChange('active', 'nonaktif', '   ')).toMatch(/alasan nonaktif wajib/i)
  })
  it('allows cuti with a reason', () => {
    expect(validateStatusChange('active', 'cuti', 'Cedera lutut')).toBeNull()
  })
  it('aktifkan kembali needs no reason', () => {
    expect(validateStatusChange('cuti', 'active', '')).toBeNull()
  })
  it('refuses the same status twice', () => {
    expect(validateStatusChange('active', 'active', '')).toMatch(/berbeda/i)
  })
})

describe('validateLevelMove', () => {
  it('requires a reason when the level changed', () => {
    expect(validateLevelMove(true, '')).toMatch(/alasan perubahan level/i)
    expect(validateLevelMove(true, 'hasil asesmen ulang')).toBeNull()
  })
  it('no reason needed when the level did not change', () => {
    expect(validateLevelMove(false, '')).toBeNull()
  })
})

describe('validateCoachInLevel — sabotage: coach list limited to the level', () => {
  it('accepts a coach that belongs to the level', () => {
    expect(validateCoachInLevel('c1', ['c1', 'c2'])).toBe(true)
  })
  it('rejects a coach from a different level', () => {
    expect(validateCoachInLevel('c3', ['c1', 'c2'])).toBe(false)
  })
  it('allows clearing the coach', () => {
    expect(validateCoachInLevel(null, ['c1'])).toBe(true)
    expect(validateCoachInLevel('', ['c1'])).toBe(true)
  })
})

describe('eventLabel — uses backend-resolved labels, not raw ids/status (bdceeac)', () => {
  it('builds "Kind: from → to" using from_label/to_label', () => {
    expect(
      eventLabel({
        id: 'e1',
        kind: 'level',
        from_value: 'uuid-canopus-1',
        to_value: 'uuid-sirius',
        from_label: 'Canopus 1',
        to_label: 'Sirius',
        reason: null,
        by_user_name: 'Admin',
        at: '2026-12-03T06:42:42Z',
      }),
    ).toBe('Level: Canopus 1 → Sirius')
  })
  it('appends the reason in parentheses when present', () => {
    expect(
      eventLabel({
        id: 'e2',
        kind: 'status',
        from_value: 'active',
        to_value: 'cuti',
        from_label: 'Aktif',
        to_label: 'Cuti',
        reason: 'Cedera lutut',
        by_user_name: 'Admin',
        at: '2026-12-03T06:42:42Z',
      }),
    ).toBe('Status: Aktif → Cuti (Cedera lutut)')
  })
  it('falls back to a dash when a label is missing (e.g. cleared)', () => {
    expect(
      eventLabel({
        id: 'e3',
        kind: 'coach',
        from_value: null,
        to_value: null,
        from_label: null,
        to_label: null,
        reason: null,
        by_user_name: null,
        at: '2026-12-03T06:42:42Z',
      }),
    ).toBe('Coach: — → —')
  })
})

describe('formatDate', () => {
  it('formats an ISO UTC datetime as "3 Des 2026"', () => {
    expect(formatDate('2026-12-03T06:42:42Z')).toBe('3 Des 2026')
  })
  it('falls back to a dash for an unparsable value', () => {
    expect(formatDate('')).toBe('—')
  })
})

describe('initials', () => {
  it('takes the first letter of up to two words', () => {
    expect(initials('Kirana Dewi')).toBe('KD')
    expect(initials('Medina')).toBe('M')
    expect(initials('Rafa Qurani Satu')).toBe('RQ')
  })
})

describe('rangeText', () => {
  it('formats the visible range', () => {
    expect(rangeText(1, 12, 12, 45)).toBe('Menampilkan 1–12 dari 45 anggota')
    expect(rangeText(2, 12, 12, 45)).toBe('Menampilkan 13–24 dari 45 anggota')
  })
  it('zero results', () => {
    expect(rangeText(1, 12, 0, 0)).toBe('0 anggota')
  })
})
