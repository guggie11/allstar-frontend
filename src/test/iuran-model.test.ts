import { describe, it, expect } from 'vitest'
import type { InvoiceArrearRow, InvoiceAthleteDetail, InvoiceMonthlyRate, InvoiceRow, InvoiceStatusCounts } from '@/features/finance/queries'
import {
  buildArrears,
  buildAvgStats,
  buildDashboard,
  buildDetail,
  buildMonthOptions,
  buildRows,
  buildStatusFilters,
  buildTrend,
  dueShort,
  monthLong,
  monthShort,
  rp,
  rpShort,
} from '@/pages/iuran/model'

function row(overrides: Partial<InvoiceRow> = {}): InvoiceRow {
  return {
    id: 'inv1',
    athlete_id: 'a1',
    reg_no: 'AS-26001',
    name: 'Kirana Dewi',
    initials: 'KD',
    level: { id: 'swift', name: 'Swift' },
    program: { id: 'we', name: 'Weekend' },
    amount: 450000,
    status: 'belum',
    overdue: false,
    note: 'Jatuh tempo 10 Feb',
    last_reminded_at: null,
    ...overrides,
  }
}

describe('format helpers', () => {
  it('rp formats integer rupiah id-ID', () => {
    expect(rp(450000)).toBe('Rp 450.000')
  })
  it('rpShort abbreviates to juta', () => {
    expect(rpShort(12_500_000)).toBe('Rp 12,5 jt')
  })
  it('monthShort renders "Feb 2027"', () => {
    expect(monthShort('2027-02-01')).toBe('Feb 2027')
  })
  it('monthLong renders "Februari 2027"', () => {
    expect(monthLong('2027-02-01')).toBe('Februari 2027')
  })
  it('dueShort renders "10 Feb"', () => {
    expect(dueShort('2027-02-10')).toBe('10 Feb')
  })
})

describe('buildMonthOptions', () => {
  it('unions available + issuable, sorted ascending, deduped', () => {
    const opts = buildMonthOptions(['2027-02-01'], ['2027-02-01', '2027-03-01'])
    expect(opts.map((o) => o.value)).toEqual(['2027-02-01', '2027-03-01'])
    expect(opts[0].label).toBe('Feb 2027')
  })
})

describe('buildDashboard', () => {
  const summary = {
    target: 10_000_000, collected: 7_000_000, pct: 70, paid_count: 7, unpaid_count: 3, unpaid_amount: 1_350_000,
    dispensasi_count: 1, total_count: 10, overdue: false, due_date: '2027-02-10',
    arrears: [], monthly_rates: [],
  }

  it('not overdue: unpaid note is "BELUM JATUH TEMPO"', () => {
    const d = buildDashboard(summary)
    expect(d.unpaidNote).toBe('BELUM JATUH TEMPO')
    expect(d.unpaidColor).toBe('#1b1c1e')
  })
  it('overdue with unpaid: red + amount note', () => {
    const d = buildDashboard({ ...summary, overdue: true })
    expect(d.unpaidColor).toBe('#c0402a')
    expect(d.unpaidNote).toContain('TERLAMBAT')
  })
  it('no unpaid: "SEMUA BERES"', () => {
    const d = buildDashboard({ ...summary, unpaid_count: 0 })
    expect(d.unpaidNote).toBe('SEMUA BERES')
  })
  it('no arrears: "TIDAK ADA"', () => {
    const d = buildDashboard(summary)
    expect(d.arrearsNote).toBe('TIDAK ADA')
    expect(d.arrearsColor).toBe('#1b1c1e')
  })
})

describe('buildTrend', () => {
  const rates: InvoiceMonthlyRate[] = [
    { month: '2026-12-01', label: 'Desember 2026', lunas_pct: 90, belum_pct: 10 },
    { month: '2027-01-01', label: 'Januari 2027', lunas_pct: 80, belum_pct: 20 },
    { month: '2027-02-01', label: 'Februari 2027', lunas_pct: 70, belum_pct: 30 },
  ]
  it('sorts oldest to newest, caps at 6, highlights the selected month', () => {
    const trend = buildTrend(rates, '2027-01-01')
    expect(trend.map((t) => t.month)).toEqual(['2026-12-01', '2027-01-01', '2027-02-01'])
    expect(trend[1].monthColor).toBe('#1b1c1e')
    expect(trend[0].monthColor).toBe('#6c6e70')
    expect(trend[0].label).toBe('DES')
  })
})

describe('buildAvgStats', () => {
  it('empty rates -> no stats (not enough history yet)', () => {
    expect(buildAvgStats([])).toEqual([])
  })
  it('computes averages + month-over-month delta with >= 2 months', () => {
    const rates: InvoiceMonthlyRate[] = [
      { month: '2027-01-01', label: 'Januari 2027', lunas_pct: 80, belum_pct: 20 },
      { month: '2027-02-01', label: 'Februari 2027', lunas_pct: 70, belum_pct: 30 },
    ]
    const stats = buildAvgStats(rates)
    expect(stats[0].value).toBe('75%')
    expect(stats[2].value).toBe('-10 poin')
    expect(stats[2].color).toBe('#c0402a')
  })
})

describe('buildArrears', () => {
  it('multiple owed months are red, a single month is dark', () => {
    const arrears: InvoiceArrearRow[] = [
      { athlete_id: 'a1', name: 'Fajar Hidayat', level: 'Sirius', months: ['Des 2026', 'Jan 2027'], amount: 900000 },
      { athlete_id: 'a2', name: 'Salsa Nabila', level: 'Swift', months: ['Jan 2027'], amount: 450000 },
    ]
    const rows = buildArrears(arrears)
    expect(rows[0].color).toBe('#c0402a')
    expect(rows[1].color).toBe('#1b1c1e')
    expect(rows[0].months).toBe('DES · JAN')
  })
})

describe('buildStatusFilters', () => {
  it('builds Semua + 3 status chips with counts', () => {
    const counts: InvoiceStatusCounts = { all: 11, belum: 3, lunas: 7, dispensasi: 1 }
    const filters = buildStatusFilters(counts)
    expect(filters).toEqual([
      { key: 'semua', label: 'Semua', n: 11 },
      { key: 'belum', label: 'Belum bayar', n: 3 },
      { key: 'lunas', label: 'Sudah bayar', n: 7 },
      { key: 'dispensasi', label: 'Dispensasi', n: 1 },
    ])
  })
})

describe('buildRows', () => {
  it('maps status + overdue to a red note colour only when belum & overdue', () => {
    const rows = buildRows([row({ status: 'belum', overdue: true, note: 'Lewat jatuh tempo' })])
    expect(rows[0].noteColor).toBe('#c0402a')
    expect(rows[0].canRemind).toBe(true)
  })
  it('lunas rows are not remindable', () => {
    const rows = buildRows([row({ status: 'lunas', note: 'Lunas 3 Feb · transfer' })])
    expect(rows[0].canRemind).toBe(false)
    expect(rows[0].noteColor).toBe('#6c6e70')
  })
  it('missing level/program render "—"', () => {
    const rows = buildRows([row({ level: null, program: null })])
    expect(rows[0].level).toBe('—')
    expect(rows[0].program).toBe('—')
  })
})

describe('buildDetail', () => {
  it('undefined detail -> null', () => {
    expect(buildDetail(undefined)).toBeNull()
  })
  it('maps parent/phone/amount/history (raw history fields -> display text)', () => {
    const detail: InvoiceAthleteDetail = {
      athlete_id: 'a1',
      name: 'Kirana Dewi',
      parent_name: 'Budi Dewi',
      phone: '0812-xxxx-1200',
      other_parents: [],
      amount: 450000,
      period_month: '2027-02-01',
      history: [
        { id: 'h1', period_month: '2027-02-01', label: 'Februari 2027', status: 'lunas', amount: 450000, paid_at: '2027-02-03', paid_note: 'transfer', waived_reason: null },
        { id: 'h2', period_month: '2027-01-01', label: 'Januari 2027', status: 'dispensasi', amount: 450000, paid_at: null, paid_note: null, waived_reason: 'disetujui admin' },
        { id: 'h3', period_month: '2026-12-01', label: 'Desember 2026', status: 'belum', amount: 450000, paid_at: null, paid_note: null, waived_reason: null },
      ],
    }
    const vm = buildDetail(detail)
    expect(vm?.parentName).toBe('Budi Dewi')
    expect(vm?.amount).toBe('Rp 450.000')
    expect(vm?.history[0].label).toBe('LUNAS')
    expect(vm?.history[0].detail).toBe('Dibayar 3 Feb · transfer')
    expect(vm?.history[1].detail).toBe('Dibebaskan · disetujui admin')
    expect(vm?.history[2].detail).toBe('Belum dibayar')
  })

  it('maps other_parents (second linked parent) with phone fallback', () => {
    const detail: InvoiceAthleteDetail = {
      athlete_id: 'a1',
      name: 'Kirana Dewi',
      parent_name: 'Budi Dewi',
      phone: '0812-xxxx-1200',
      other_parents: [
        { name: 'Rina Dewi', phone: '0813-xxxx-1300' },
        { name: 'Wali Lain', phone: null },
      ],
      amount: 450000,
      period_month: '2027-02-01',
      history: [],
    }
    const vm = buildDetail(detail)
    expect(vm?.otherParents).toEqual([
      { name: 'Rina Dewi', phone: '0813-xxxx-1300' },
      { name: 'Wali Lain', phone: '—' },
    ])
  })
})
