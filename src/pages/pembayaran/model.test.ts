import { describe, expect, it } from 'vitest'
import type { ActiveBill, PaymentHistoryItem, PaymentKid, PaymentSummary } from '@/features/finance/queries'
import {
  buildBills,
  buildHistory,
  buildKidCards,
  buildKidChips,
  buildPickSummary,
  buildRates,
  buildReference,
  buildSummary,
  currentMonthLabel,
  rp,
  validatePaymentForm,
  validateProofFile,
} from './model'

const KIDS: PaymentKid[] = [
  { athlete_id: 'medina', name: 'Medina Qurani', initials: 'MQ', color: '#d8452a', class_text: 'Reguler Weekday · Canopus 1', fee_month: 350000, status: 'belum' },
  { athlete_id: 'rafa', name: 'Rafa Qurani', initials: 'RQ', color: '#2f5f85', class_text: 'Reguler Weekend · Swift', fee_month: 450000, status: 'terlambat' },
]

const BILLS: ActiveBill[] = [
  { invoice_id: 'rafa-des', athlete_id: 'rafa', athlete_name: 'Rafa Qurani', athlete_initials: 'RQ', color: '#2f5f85', title: 'Iuran Desember 2026', program_level_text: 'Reguler Weekend · Swift · jatuh tempo 10 Des 2026', due_date: '2026-12-10', amount: 450000, status: 'terlambat', reject_reason: 'Nominal kurang Rp 50.000' },
  { invoice_id: 'medina-jan', athlete_id: 'medina', athlete_name: 'Medina Qurani', athlete_initials: 'MQ', color: '#d8452a', title: 'Iuran Januari 2027', program_level_text: 'Reguler Weekday · Canopus 1 · jatuh tempo 10 Jan 2027', due_date: '2027-01-10', amount: 350000, status: 'belum', reject_reason: null },
  { invoice_id: 'rafa-jan', athlete_id: 'rafa', athlete_name: 'Rafa Qurani', athlete_initials: 'RQ', color: '#2f5f85', title: 'Iuran Januari 2027', program_level_text: 'Reguler Weekend · Swift · jatuh tempo 10 Jan 2027', due_date: '2027-01-10', amount: 450000, status: 'menunggu', reject_reason: null },
]

describe('rp', () => {
  it('formats rupiah with thousands separator', () => {
    expect(rp(450000)).toBe('Rp 450.000')
  })
})

describe('currentMonthLabel', () => {
  it('formats an ISO date as Indonesian "Bulan Tahun"', () => {
    expect(currentMonthLabel('2026-12-25')).toBe('Desember 2026')
    expect(currentMonthLabel('2027-01-05')).toBe('Januari 2027')
  })
})

describe('buildKidChips', () => {
  it('"Semua anak" is pressed when nothing filtered', () => {
    const chips = buildKidChips(KIDS, new Set())
    expect(chips[0]).toMatchObject({ name: 'Semua anak', pressed: true })
    expect(chips[1].pressed).toBe(false)
  })
  it('one kid pressed when that kid is shown', () => {
    const chips = buildKidChips(KIDS, new Set(['rafa']))
    expect(chips.find((c) => c.id === 'rafa')?.pressed).toBe(true)
    expect(chips.find((c) => c.id === 'medina')?.pressed).toBe(false)
    expect(chips[0].pressed).toBe(false)
  })
})

describe('buildKidCards', () => {
  it('maps status to label + colours', () => {
    const cards = buildKidCards(KIDS)
    expect(cards[0].status).toBe('BELUM JATUH TEMPO')
    expect(cards[1].status).toBe('TERLAMBAT')
    expect(cards[1].stFg).toBe('#b53a22')
  })
})

describe('buildSummary', () => {
  const base: PaymentSummary = { total_unpaid: 900000, late_text: 'Tidak ada tagihan terlambat', pending_count: 0, pending_amount: 0, next_due: '10 JAN 2027' }
  it('no late bills -> green note + next due date', () => {
    const s = buildSummary(base)
    expect(s.late).toBe('Tidak ada tagihan terlambat')
    expect(s.lateColor).toBe('#7fd1a6')
    expect(s.pending).toContain('JATUH TEMPO BERIKUTNYA')
  })
  it('late bills -> red note', () => {
    const s = buildSummary({ ...base, late_text: '1 tagihan terlambat · Rafa Desember' })
    expect(s.late).toBe('1 tagihan terlambat · Rafa Desember')
    expect(s.lateColor).toBe('#ff8a73')
  })
  it('pending amount takes priority over next due date', () => {
    const s = buildSummary({ ...base, pending_amount: 450000 })
    expect(s.pending).toBe('Rp 450.000 MENUNGGU VERIFIKASI ADMIN')
  })
})

describe('buildBills', () => {
  it('filters by shown kid and marks locked/late state', () => {
    const rows = buildBills(BILLS, new Set(['rafa']), KIDS, {})
    expect(rows).toHaveLength(2)
    const des = rows.find((r) => r.id === 'rafa-des')!
    expect(des.status).toBe('TERLAMBAT')
    expect(des.noteDisplay).toBe(true)
    expect(des.note).toContain('Nominal kurang')
    const jan = rows.find((r) => r.id === 'rafa-jan')!
    expect(jan.locked).toBe(true)
    expect(jan.status).toBe('MENUNGGU VERIFIKASI')
  })
  it('checkbox state reflects `picked`, locked rows never checked', () => {
    const rows = buildBills(BILLS, new Set(), KIDS, { 'rafa-des': true, 'rafa-jan': true })
    expect(rows.find((r) => r.id === 'rafa-des')?.checked).toBe(true)
    expect(rows.find((r) => r.id === 'rafa-jan')?.checked).toBe(false)
  })
})

describe('buildPickSummary', () => {
  it('empty selection disables the button', () => {
    const vm = buildPickSummary([], '#d8452a')
    expect(vm.disabled).toBe(true)
    expect(vm.btn).toBe('Bayar')
  })
  it('non-empty selection sums amount and lists kid names', () => {
    const vm = buildPickSummary([BILLS[0], BILLS[1]], '#d8452a')
    expect(vm.label).toBe('2 tagihan dipilih (Rafa & Medina)')
    expect(vm.btn).toBe('Bayar Rp 800.000')
    expect(vm.disabled).toBe(false)
  })
})

describe('buildReference', () => {
  it('empty when nothing chosen', () => {
    expect(buildReference([], (t) => t.split(' ')[1].slice(0, 3).toUpperCase())).toBe('')
  })
  it('combines kid initials + month shorts, deduped', () => {
    const ref = buildReference([BILLS[0], BILLS[1]], (t) => t.split(' ')[1].slice(0, 3).toUpperCase())
    expect(ref).toBe('IURAN-RQ-MQ-DESJAN')
  })
})

describe('buildHistory', () => {
  const hist: PaymentHistoryItem[] = [
    { submission_id: 'h1', date: '11 Des 2026', title: 'Iuran Desember 2026', kids_text: 'Rafa', kid_ids: ['rafa'], amount: 400000, status: 'ditolak', reject_reason: 'Nominal kurang', receipt_available: false },
    { submission_id: 'h2', date: '4 Des 2026', title: 'Iuran Desember 2026', kids_text: 'Medina', kid_ids: ['medina'], amount: 350000, status: 'diterima', reject_reason: null, receipt_available: true },
  ]
  it('filters by shown kid using the backend kid_ids and maps status labels', () => {
    const rows = buildHistory(hist, new Set(['medina']), KIDS)
    expect(rows).toHaveLength(1)
    expect(rows[0].status).toBe('TERVERIFIKASI')
    expect(rows[0].receiptDisplay).toBe(true)
  })
  it('rejected rows show the reason, others do not', () => {
    const rows = buildHistory(hist, new Set(), KIDS)
    const rejected = rows.find((r) => r.id === 'h1')!
    expect(rejected.reasonDisplay).toBe(true)
    expect(rejected.reason).toBe('Nominal kurang')
    expect(rows.find((r) => r.id === 'h2')!.reasonDisplay).toBe(false)
  })
})

describe('buildRates', () => {
  it('maps program/level rows to rupiah', () => {
    const rows = buildRates([{ program_name: 'Reguler', class_level_name: 'Weekday', amount: 350000 }])
    expect(rows[0]).toEqual({ label: 'Reguler Weekday', amount: 'Rp 350.000' })
  })
  it('skips the level when empty (no trailing space, e.g. Privat)', () => {
    const rows = buildRates([{ program_name: 'Privat', class_level_name: '', amount: 900000 }])
    expect(rows[0]).toEqual({ label: 'Privat', amount: 'Rp 900.000' })
  })
})

describe('validatePaymentForm', () => {
  const ok = { chosenCount: 1, file: new File(['x'], 'bukti.jpg', { type: 'image/jpeg' }), senderName: 'Hendra', transferDate: '2026-12-20', todayISO: '2026-12-25' }
  it('passes with all fields present', () => {
    expect(validatePaymentForm(ok)).toBe('')
  })
  it('requires at least one chosen bill', () => {
    expect(validatePaymentForm({ ...ok, chosenCount: 0 })).toBe('Pilih tagihan dulu.')
  })
  it('requires sender name', () => {
    expect(validatePaymentForm({ ...ok, senderName: '  ' })).toBe('Isi nama pengirim.')
  })
  it('requires transfer date', () => {
    expect(validatePaymentForm({ ...ok, transferDate: '' })).toBe('Isi tanggal transfer.')
  })
  it('rejects a future transfer date (WIB)', () => {
    expect(validatePaymentForm({ ...ok, transferDate: '2026-12-26' })).toBe('Tanggal transfer tidak boleh di masa depan.')
  })
  it('requires a proof file', () => {
    expect(validatePaymentForm({ ...ok, file: null })).toBe('Unggah bukti transfer dulu.')
  })
})

describe('validateProofFile', () => {
  it('accepts jpg/png/webp/pdf under 10 MB', () => {
    expect(validateProofFile(new File(['x'], 'a.jpg', { type: 'image/jpeg' }))).toBe('')
    expect(validateProofFile(new File(['x'], 'a.pdf', { type: 'application/pdf' }))).toBe('')
  })
  it('rejects unsupported mime types', () => {
    expect(validateProofFile(new File(['x'], 'a.gif', { type: 'image/gif' }))).toContain('Format')
  })
  it('rejects files over 10 MB', () => {
    const big = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'a.jpg', { type: 'image/jpeg' })
    expect(validateProofFile(big)).toContain('maksimal 10 MB')
  })
})
