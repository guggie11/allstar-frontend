import { describe, it, expect } from 'vitest'
import { documentMeta, documentStatusPill, maxValidUntilISOWIB, monthYearShortUpperWIB, validateUploadFile, validUntilError } from '@/features/family/model'
import type { DocumentItem } from '@/features/family/types'

function doc(overrides: Partial<DocumentItem>): DocumentItem {
  return { key: 'birth_cert', label: 'Akta kelahiran', required: true, status: 'missing', file: null, ...overrides }
}

describe('documentStatusPill', () => {
  it('belum diunggah & wajib → PERLU (warn)', () => {
    expect(documentStatusPill(doc({ status: 'missing', required: true }))).toEqual({ label: 'PERLU', bg: '#fff3df', fg: '#8a5a00' })
  })
  it('belum diunggah & opsional → OPSIONAL (none)', () => {
    expect(documentStatusPill(doc({ status: 'missing', required: false }))).toEqual({ label: 'OPSIONAL', bg: '#f4f4f4', fg: '#6c6e70' })
  })
  it('dokumen biasa terunggah → ADA (ok)', () => {
    expect(documentStatusPill(doc({ key: 'school_card', status: 'uploaded', file: { id: 'f', content_type: 'image/jpeg', uploaded_at: '2026-01-01T00:00:00Z', valid_until: null, is_pdf: false } }))).toEqual({
      label: 'ADA', bg: '#e8f5ee', fg: '#1f7d52',
    })
  })
  it('surat sehat berlaku → BERLAKU (ok)', () => {
    expect(
      documentStatusPill(doc({ key: 'health_letter', status: 'uploaded', file: { id: 'f', content_type: 'image/jpeg', uploaded_at: '2026-01-01T00:00:00Z', valid_until: '2099-01-01', is_pdf: false } })),
    ).toEqual({ label: 'BERLAKU', bg: '#e8f5ee', fg: '#1f7d52' })
  })
  it('surat sehat segera habis → SEGERA HABIS (warn)', () => {
    expect(
      documentStatusPill(doc({ key: 'health_letter', status: 'expiring', file: { id: 'f', content_type: 'image/jpeg', uploaded_at: '2026-01-01T00:00:00Z', valid_until: '2027-01-10', is_pdf: false } })),
    ).toEqual({ label: 'SEGERA HABIS', bg: '#fff3df', fg: '#8a5a00' })
  })
  it('surat sehat habis → HABIS (warn)', () => {
    expect(
      documentStatusPill(doc({ key: 'health_letter', status: 'expired', file: { id: 'f', content_type: 'image/jpeg', uploaded_at: '2026-01-01T00:00:00Z', valid_until: '2020-01-01', is_pdf: false } })),
    ).toEqual({ label: 'HABIS', bg: '#fff3df', fg: '#8a5a00' })
  })
})

describe('documentMeta', () => {
  it('belum ada file → BELUM DIUNGGAH', () => {
    expect(documentMeta(doc({ status: 'missing', file: null }))).toBe('BELUM DIUNGGAH')
  })
  it('dokumen biasa → DIUNGGAH <BLN TAHUN>', () => {
    expect(documentMeta(doc({ key: 'school_card', status: 'uploaded', file: { id: 'f', content_type: 'image/jpeg', uploaded_at: '2026-12-13T03:00:00Z', valid_until: null, is_pdf: false } }))).toBe('DIUNGGAH DES 2026')
  })
  it('surat sehat dengan valid_until → BERLAKU S/D <TGL>', () => {
    expect(
      documentMeta(doc({ key: 'health_letter', status: 'uploaded', file: { id: 'f', content_type: 'image/jpeg', uploaded_at: '2026-07-05T03:00:00Z', valid_until: '2027-01-10', is_pdf: false } })),
    ).toBe('BERLAKU S/D 10 JAN 2027')
  })
})

describe('monthYearShortUpperWIB', () => {
  it('format "DES 2026" dari timestamp UTC (WIB)', () => {
    expect(monthYearShortUpperWIB('2026-12-13T17:30:00Z')).toBe('DES 2026') // 00:30 WIB 14 Des tapi bulan sama
  })
  it('string kosong/null → kosong', () => {
    expect(monthYearShortUpperWIB(null)).toBe('')
  })
})

describe('validateUploadFile', () => {
  function file(type: string, sizeBytes: number): File {
    return new File([new Uint8Array(sizeBytes)], 'x', { type })
  }

  it('menerima JPG/PNG/WebP untuk foto', () => {
    expect(validateUploadFile(file('image/jpeg', 1000), 'image')).toBeNull()
    expect(validateUploadFile(file('image/png', 1000), 'image')).toBeNull()
    expect(validateUploadFile(file('image/webp', 1000), 'image')).toBeNull()
  })
  it('menolak PDF untuk foto (hanya gambar)', () => {
    expect(validateUploadFile(file('application/pdf', 1000), 'image')).toMatch(/Format tidak didukung/)
  })
  it('menerima PDF untuk dokumen', () => {
    expect(validateUploadFile(file('application/pdf', 1000), 'document')).toBeNull()
  })
  it('menolak HEIC/tipe lain', () => {
    expect(validateUploadFile(file('image/heic', 1000), 'image')).toMatch(/Format tidak didukung/)
  })
  it('menolak file > 10 MB (pesan sama dengan kontrak server)', () => {
    const big = file('image/jpeg', 10 * 1024 * 1024 + 1)
    expect(validateUploadFile(big, 'image')).toBe('Ukuran file maksimal 10 MB.')
  })
  it('menerima tepat 10 MB', () => {
    const exact = file('image/jpeg', 10 * 1024 * 1024)
    expect(validateUploadFile(exact, 'image')).toBeNull()
  })
})

describe('validUntilError / maxValidUntilISOWIB', () => {
  it('kosong → tidak error (wajib-isi dicek terpisah)', () => {
    expect(validUntilError('')).toBeNull()
  })
  it('hari ini + 3 tahun (1095 hari) → masih diterima', () => {
    expect(validUntilError(maxValidUntilISOWIB())).toBeNull()
  })
  it('lebih dari 3 tahun ke depan → pesan identik kontrak server VALID_UNTIL_TOO_FAR', () => {
    const tooFar = new Date(maxValidUntilISOWIB())
    tooFar.setUTCDate(tooFar.getUTCDate() + 1)
    const iso = tooFar.toISOString().slice(0, 10)
    expect(validUntilError(iso)).toBe('Tanggal berlaku maksimal 3 tahun dari sekarang.')
  })
})
