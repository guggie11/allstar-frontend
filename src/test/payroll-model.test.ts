import { describe, it, expect } from 'vitest'
import { periodName } from '@/pages/coaches/payroll-model'

// Honor Tahap 3 (kontrak honor-tahap3.md §Frontend): periodName never
// renders raw ISO dates — monthly-length periods (end-start >= 27 days)
// show the END month, shorter periods show a day range.
describe('periodName', () => {
  it('monthly period (bulanan) -> full Indonesian month + year of the END', () => {
    expect(periodName('2026-11-26', '2026-12-25', 'full')).toBe('Desember 2026')
  })

  it('monthly period -> short month + year for the pills', () => {
    expect(periodName('2026-11-26', '2026-12-25', 'short')).toBe('Des 2026')
  })

  it('previous monthly period uses its own end month', () => {
    expect(periodName('2026-10-26', '2026-11-25', 'short')).toBe('Nov 2026')
    expect(periodName('2026-10-26', '2026-11-25', 'full')).toBe('November 2026')
  })

  it('a weekly period (same month) -> day range on the end month', () => {
    expect(periodName('2026-12-19', '2026-12-25')).toBe('19–25 Des')
  })

  it('a biweekly period spanning two months -> both month abbreviations', () => {
    expect(periodName('2026-11-28', '2026-12-03')).toBe('28 Nov–3 Des')
  })

  it('never leaks a raw ISO date', () => {
    const out = [
      periodName('2026-11-26', '2026-12-25', 'full'),
      periodName('2026-11-26', '2026-12-25', 'short'),
      periodName('2026-12-19', '2026-12-25'),
    ].join(' ')
    expect(out).not.toMatch(/\d{4}-\d{2}-\d{2}/)
  })
})
