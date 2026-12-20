import { describe, it, expect } from 'vitest'
import {
  firstErrorKey,
  maxDateISOWIB,
  nowHMWIB,
  todayISOWIB,
  validateSlotForm,
  type SlotFormValues,
} from '@/features/registration-review/model'

// "Sekarang" tetap (bukan new Date() langsung) supaya tes deterministik:
// Sabtu, 19 Des 2026, 14:30 WIB.
const NOW = new Date('2026-12-19T07:30:00Z') // 07:30 UTC = 14:30 WIB

function values(partial: Partial<SlotFormValues> = {}): SlotFormValues {
  return { date: '2026-12-20', start: '10:00', end: '12:00', venueId: 'v1', capacity: 6, ...partial }
}

describe('validateSlotForm — mencerminkan aturan server POST /trial-sessions', () => {
  it('tidak ada error untuk nilai yang lengkap & valid', () => {
    expect(validateSlotForm(values(), NOW)).toEqual({})
  })

  it('tanggal wajib diisi', () => {
    expect(validateSlotForm(values({ date: '' }), NOW).date).toMatch(/Pilih tanggal/)
  })

  it('tanggal tidak boleh sebelum hari ini (WIB)', () => {
    expect(validateSlotForm(values({ date: '2026-12-18' }), NOW).date).toMatch(/90 hari/)
  })

  it('tanggal tidak boleh lebih dari 90 hari ke depan', () => {
    const max = maxDateISOWIB(NOW)
    expect(max).toBe('2027-03-19')
    expect(validateSlotForm(values({ date: '2027-03-20' }), NOW).date).toMatch(/90 hari/)
    expect(validateSlotForm(values({ date: max }), NOW).date).toBeUndefined()
  })

  it('jam mulai & selesai wajib diisi', () => {
    const errors = validateSlotForm(values({ start: '', end: '' }), NOW)
    expect(errors.start).toMatch(/jam mulai/)
    expect(errors.end).toMatch(/jam selesai/)
  })

  it('jam selesai harus setelah jam mulai', () => {
    expect(validateSlotForm(values({ start: '12:00', end: '12:00' }), NOW).end).toMatch(/setelah jam mulai/)
    expect(validateSlotForm(values({ start: '12:00', end: '10:00' }), NOW).end).toMatch(/setelah jam mulai/)
  })

  it('hari ini: jam mulai harus setelah jam sekarang WIB', () => {
    const today = todayISOWIB(NOW)
    expect(today).toBe('2026-12-19')
    expect(nowHMWIB(NOW)).toBe('14:30')
    expect(validateSlotForm(values({ date: today, start: '14:00', end: '16:00' }), NOW).start).toMatch(/jam sekarang/)
    expect(validateSlotForm(values({ date: today, start: '15:00', end: '16:00' }), NOW).start).toBeUndefined()
  })

  it('besok: jam berapa pun di pagi hari tetap valid (aturan "jam sekarang" hanya untuk hari ini)', () => {
    expect(validateSlotForm(values({ date: '2026-12-20', start: '00:15', end: '01:00' }), NOW).start).toBeUndefined()
  })

  it('tempat wajib dipilih', () => {
    expect(validateSlotForm(values({ venueId: '' }), NOW).venueId).toMatch(/Pilih tempat/)
  })

  it('kapasitas harus 1–30', () => {
    expect(validateSlotForm(values({ capacity: 0 }), NOW).capacity).toMatch(/1–30/)
    expect(validateSlotForm(values({ capacity: 31 }), NOW).capacity).toMatch(/1–30/)
    expect(validateSlotForm(values({ capacity: 1 }), NOW).capacity).toBeUndefined()
    expect(validateSlotForm(values({ capacity: 30 }), NOW).capacity).toBeUndefined()
  })

  it('firstErrorKey mengikuti urutan form (tanggal, jam mulai, jam selesai, tempat, kapasitas)', () => {
    expect(firstErrorKey(validateSlotForm(values({ date: '', venueId: '' }), NOW))).toBe('date')
    expect(firstErrorKey(validateSlotForm(values({ venueId: '', capacity: 0 }), NOW))).toBe('venueId')
    expect(firstErrorKey({})).toBeNull()
  })
})
