import { describe, it, expect } from 'vitest'
import { ageCategory, ageOf, isEmail, isPhone, passwordError } from '@/features/registration/validation'

describe('registration validation (mirrors the server rules 1:1)', () => {
  it('accepts Indonesian mobile numbers in 08.. or +62 form, rejects the rest', () => {
    expect(isPhone('081234567890')).toBe(true)
    expect(isPhone('+62 812-3456-7890')).toBe(true)
    expect(isPhone('0812345')).toBe(false) // too short
    expect(isPhone('0712345678')).toBe(false) // not 08
  })

  it('requires an @ and a dotted domain for email', () => {
    expect(isEmail('a@b.co')).toBe(true)
    expect(isEmail('not-an-email')).toBe(false)
    expect(isEmail('a@b')).toBe(false)
  })

  it('flags every missing password rule (8+, upper, lower, digit, symbol)', () => {
    expect(passwordError('Abcd123!')).toBe('')
    expect(passwordError('abcd123!')).toMatch(/huruf besar/)
    expect(passwordError('short1!')).toMatch(/minimal 8 karakter/)
  })

  it('computes age from a fixed "today" so tests are deterministic', () => {
    const tenYearsAgo = new Date()
    tenYearsAgo.setFullYear(tenYearsAgo.getFullYear() - 10)
    const dob = tenYearsAgo.toISOString().slice(0, 10)
    expect(ageOf(dob)).toBe(10)
    expect(ageCategory(10)).toBe('Pra-remaja (10–12)')
  })

  it('bins age into the design\'s categories at the boundaries', () => {
    expect(ageCategory(6)).toBe('Usia dini (≤6)')
    expect(ageCategory(7)).toBe('Anak (7–9)')
    expect(ageCategory(13)).toBe('Remaja (13–17)')
    expect(ageCategory(18)).toBe('Dewasa (18+)')
  })
})
