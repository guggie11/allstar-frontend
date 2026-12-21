import { describe, it, expect } from 'vitest'
import { formatPhoneDisplay, kidColorAt, KID_COLOR_PALETTE } from '@/features/family/model'

describe('formatPhoneDisplay — satu bentuk tampilan nomor HP (4-4-sisanya)', () => {
  it('08xxxxxxxxxx polos → dikelompokkan', () => {
    expect(formatPhoneDisplay('081211114444')).toBe('0812 1111 4444')
  })

  it('sudah mengandung spasi/tanda baca → dinormalkan ulang (bukan ditumpuk)', () => {
    expect(formatPhoneDisplay('0813 2222 3333')).toBe('0813 2222 3333')
    expect(formatPhoneDisplay('0813-2222-3333')).toBe('0813 2222 3333')
  })

  it('+62 diubah ke awalan 0', () => {
    expect(formatPhoneDisplay('+6281211114444')).toBe('0812 1111 4444')
  })

  it('62 tanpa + (tanpa tanda plus, format internasional) diubah ke awalan 0', () => {
    expect(formatPhoneDisplay('6281211114444')).toBe('0812 1111 4444')
  })

  it('panjang ganjil → grup terakhir memuat sisa digit, bukan dipotong', () => {
    expect(formatPhoneDisplay('0812345678')).toBe('0812 3456 78')
    expect(formatPhoneDisplay('08123')).toBe('0812 3')
  })

  it('nilai kosong/null → string kosong', () => {
    expect(formatPhoneDisplay('')).toBe('')
    expect(formatPhoneDisplay(null)).toBe('')
    expect(formatPhoneDisplay(undefined)).toBe('')
  })
})

describe('kidColorAt — warna avatar per anak, stabil berdasar urutan', () => {
  it('indeks 0 dan 1 memakai warna berbeda', () => {
    expect(kidColorAt(0)).not.toBe(kidColorAt(1))
  })

  it('indeks yang sama selalu menghasilkan warna yang sama (stabil)', () => {
    expect(kidColorAt(2)).toBe(kidColorAt(2))
  })

  it('indeks melebihi panjang palet berputar (modulo), bukan undefined', () => {
    expect(kidColorAt(KID_COLOR_PALETTE.length)).toBe(kidColorAt(0))
  })
})
