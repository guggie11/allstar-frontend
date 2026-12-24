import { describe, it, expect } from 'vitest'
import { dateISOInTimeZone, dateTimeInTimeZone, hmInTimeZone } from '@/shared/lib/timezone'

describe('hmInTimeZone — review item 1: backend UTC datetimes shown in WIB, not raw UTC digits', () => {
  it('a naive (no-offset) UTC string converts to WIB', () => {
    expect(hmInTimeZone('2026-12-24T03:41:36')).toBe('10:41')
  })
  it('the same instant with a "Z" suffix gives the same result', () => {
    expect(hmInTimeZone('2026-12-24T03:41:36Z')).toBe('10:41')
  })
  it('an explicit +00:00 offset works the same as "Z"', () => {
    expect(hmInTimeZone('2026-12-24T03:41:36+00:00')).toBe('10:41')
  })
  it('across midnight: UTC evening rolls into WIB past-midnight, HH:MM only (no date)', () => {
    expect(hmInTimeZone('2026-12-24T18:30:00Z')).toBe('01:30') // next WIB day, but hm doesn't show the date
  })
  it('midnight itself renders 00:00, not 24:00 (Intl h23 quirk)', () => {
    expect(hmInTimeZone('2026-12-23T17:00:00Z')).toBe('00:00') // 17:00 UTC = 00:00 WIB
  })
  it('null/undefined render as an em dash placeholder', () => {
    expect(hmInTimeZone(null)).toBe('—')
    expect(hmInTimeZone(undefined)).toBe('—')
  })
})

describe('dateTimeInTimeZone', () => {
  it('formats a full WIB date + time for a backend datetime', () => {
    expect(dateTimeInTimeZone('2026-12-24T03:41:36Z')).toContain('10.41')
  })
  it('null renders the placeholder', () => {
    expect(dateTimeInTimeZone(null)).toBe('—')
  })
})

describe('dateISOInTimeZone', () => {
  it('reads the WIB calendar day for a UTC instant that has already rolled over', () => {
    expect(dateISOInTimeZone(new Date('2026-12-27T17:30:00Z'))).toBe('2026-12-28')
  })
})
