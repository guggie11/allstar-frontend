import { describe, it, expect } from 'vitest'
import { buildComponentRows, buildCycleCard, cutoffOptions, defaultsForCycle, paydayOptions } from '@/pages/honor/model'
import type { PayrollComponent } from '@/features/payroll/queries'

const comp = (over: Partial<PayrollComponent> = {}): PayrollComponent => ({
  code: 's3', name: 'Sesi reguler 3 jam', type: 'SATUAN', unit: '/sesi', source: 'Absensi coach',
  audience: 'coach', default_rate: 125000, order_index: 3, used_count: 4, ...over,
})

describe('cutoffOptions / paydayOptions', () => {
  it('bulanan has tanggal-based options, others weekday-based', () => {
    expect(cutoffOptions('bulanan').map((o) => o.value)).toEqual(['tgl25', 'tgl20', 'akhir'])
    expect(cutoffOptions('mingguan').map((o) => o.value)).toEqual(['jumat', 'sabtu', 'minggu'])
    expect(paydayOptions('bulanan').map((o) => o.value)).toEqual(['tgl31', 'tgl28', 'tgl1'])
    expect(paydayOptions('duamingguan').map((o) => o.value)).toEqual(['senin', 'selasa', 'rabu'])
  })

  it('defaultsForCycle matches honor-tahap1.md defaults', () => {
    expect(defaultsForCycle('bulanan')).toEqual({ cutoff: 'tgl25', payday: 'tgl31' })
    expect(defaultsForCycle('mingguan')).toEqual({ cutoff: 'jumat', payday: 'senin' })
  })
})

describe('buildComponentRows', () => {
  it('shows "Belum diatur" styling markers when default_rate is null', () => {
    const rows = buildComponentRows([comp({ code: 'tj', default_rate: null })], {})
    expect(rows[0].val).toBe('')
    expect(rows[0].unset).toBe(true)
    expect(rows[0].border).toBe('#c99a2e')
    expect(rows[0].bg).toBe('#fbf3dd')
  })

  it('gp and ks are not rate-editable (gp is per-contract, ks is manual)', () => {
    const rows = buildComponentRows(
      [comp({ code: 'gp', type: 'TETAP', default_rate: null }), comp({ code: 'ks', type: 'POTONGAN', default_rate: null })],
      {},
    )
    expect(rows.every((r) => !r.editable)).toBe(true)
    // gp/ks are never rate-editable, so "unset" (the empty-rate amber hint
    // for editable inputs) does not apply to them.
    expect(rows.every((r) => !r.unset)).toBe(true)
  })

  it('flags a changed rate against the catalog default', () => {
    const rows = buildComponentRows([comp({ default_rate: 125000 })], { s3: '150000' })
    expect(rows[0].changed).toBe(true)
    expect(rows[0].val).toBe('150.000')
    expect(rows[0].unset).toBe(false)
  })

  it('carries the catalog SUMBER ANGKA (source) field through', () => {
    const rows = buildComponentRows([comp({ source: 'Absensi coach' })], {})
    expect(rows[0].source).toBe('Absensi coach')
  })

  it('percent components show % as unit/prefix', () => {
    const rows = buildComponentRows([comp({ code: 'pv', type: 'PERSEN', unit: 'dari iuran privat', default_rate: 35 })], {})
    expect(rows[0].prefix).toBe('')
    expect(rows[0].unit).toBe('%')
  })

  it('sorts by catalog order and carries used_count through', () => {
    const rows = buildComponentRows([comp({ code: 'b', order_index: 2 }), comp({ code: 'a', order_index: 1 })], {})
    expect(rows.map((r) => r.code)).toEqual(['a', 'b'])
    expect(rows[0].used).toBe(4)
  })
})

describe('buildCycleCard', () => {
  it('builds a period label and a scheduled-change notice when a version is pending', () => {
    const vm = buildCycleCard(
      { start: '2026-12-26', end: '2027-01-25', payday: 'tgl31' },
      'tgl25',
      'tgl31',
      { cycle: 'mingguan', cutoff: 'jumat', payday: 'senin', effective_from: '2027-01-26' },
    )
    expect(vm.periodLabel).toContain('26 Des 2026')
    expect(vm.scheduledNotice).toContain('Mingguan')
    expect(vm.scheduledNotice).toContain('26 Jan 2027')
  })

  it('scheduledNotice is null when there is no pending change', () => {
    const vm = buildCycleCard({ start: '2026-12-26', end: '2027-01-25', payday: 'tgl31' }, 'tgl25', 'tgl31', null)
    expect(vm.scheduledNotice).toBeNull()
  })
})
