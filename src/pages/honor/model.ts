/**
 * Keuangan · Honor & gaji — Tahap 1 (kontrak honor-tahap1.md, design
 * HonorManagement.dc.html: sidebar "Aturan honor", cycle card, "Komponen
 * honor" table). Pure view-model helpers, tested directly.
 *
 * Deviasi dari desain (data contoh -> Tahap 1 nyata):
 * - Desain penuh (HonorManagement.dc.html) juga menampilkan "Penerima"
 *   (daftar + slip per orang), KPI honor/bulan, tombol "Unduh rekap" dan
 *   alur persetujuan Owner. Itu semua perhitungan periode (Tahap 2) dan
 *   sengaja TIDAK dibangun di sini — honor-tahap1.md membatasi scope ke
 *   kontrak + komponen + siklus saja.
 */
import type { Cutoff, PayCycle, Payday, PayrollComponent } from '@/features/payroll/queries'
import { digits, fmtInput, monthLabel, parseAmount, rp } from '../coaches/payroll-model'

export const CYCLE_OPTIONS: { value: PayCycle; label: string }[] = [
  { value: 'mingguan', label: 'Mingguan' },
  { value: 'duamingguan', label: 'Dua mingguan' },
  { value: 'bulanan', label: 'Bulanan' },
]

const CUTOFF_LABEL: Record<Cutoff, string> = {
  tgl25: 'Tanggal 25', tgl20: 'Tanggal 20', akhir: 'Akhir bulan',
  jumat: 'Jumat', sabtu: 'Sabtu', minggu: 'Minggu',
}
const PAYDAY_LABEL: Record<Payday, string> = {
  tgl31: 'Tanggal 31', tgl28: 'Tanggal 28', tgl1: 'Tanggal 1',
  senin: 'Senin', selasa: 'Selasa', rabu: 'Rabu',
}

export function cutoffOptions(cycle: PayCycle): { value: Cutoff; label: string }[] {
  const codes: Cutoff[] = cycle === 'bulanan' ? ['tgl25', 'tgl20', 'akhir'] : ['jumat', 'sabtu', 'minggu']
  return codes.map((value) => ({ value, label: CUTOFF_LABEL[value] }))
}
export function paydayOptions(cycle: PayCycle): { value: Payday; label: string }[] {
  const codes: Payday[] = cycle === 'bulanan' ? ['tgl31', 'tgl28', 'tgl1'] : ['senin', 'selasa', 'rabu']
  return codes.map((value) => ({ value, label: PAYDAY_LABEL[value] }))
}
/** Default cutoff/payday when a cycle is first selected (honor-tahap1.md default bulanan/tgl25/tgl31). */
export function defaultsForCycle(cycle: PayCycle): { cutoff: Cutoff; payday: Payday } {
  return cycle === 'bulanan' ? { cutoff: 'tgl25', payday: 'tgl31' } : { cutoff: 'jumat', payday: 'senin' }
}
export function cutoffLabel(v: string): string {
  return CUTOFF_LABEL[v as Cutoff] ?? v
}
export function paydayLabel(v: string): string {
  return PAYDAY_LABEL[v as Payday] ?? v
}
export function cycleLabel(v: PayCycle): string {
  return CYCLE_OPTIONS.find((o) => o.value === v)?.label ?? v
}

export { digits, fmtInput, monthLabel, parseAmount, rp }

export interface ComponentRowVM {
  code: string
  name: string
  type: PayrollComponent['type']
  typeBg: string
  typeFg: string
  editable: boolean
  fixedText: string
  prefix: string
  unit: string
  val: string
  border: string
  bg: string
  changed: boolean
  used: number
  /** SUMBER ANGKA column (design HonorManagement.dc.html): where the
   *  amount comes from, e.g. "Absensi coach", "Input manual". */
  source: string
  /** No default rate set at all (ignoring any in-progress draft) — render
   *  the amber "Belum diatur" state, in both read-only AND edit mode
   *  (review fix: the edit-mode input used to show no hint at all). */
  unset: boolean
}

const TYPE_LOOK: Record<PayrollComponent['type'], [string, string]> = {
  TETAP: ['#e9eaea', '#4a4c4e'],
  SATUAN: ['#e6eff6', '#2f5f85'],
  PERSEN: ['#e6eff6', '#2f5f85'],
  BONUS: ['#e8f4ed', '#1f7d52'],
  POTONGAN: ['#fdece8', '#c0402a'],
}

/** gp is per-contract (edited in Kontrak & honor), ks is manual with no rate: both read-only here. */
const NOT_RATE_EDITABLE = new Set(['gp', 'ks'])

export function buildComponentRows(components: PayrollComponent[], draft: Record<string, string>): ComponentRowVM[] {
  return [...components]
    .sort((a, b) => a.order_index - b.order_index)
    .map((c) => {
      const editable = !NOT_RATE_EDITABLE.has(c.code)
      const draftVal = draft[c.code]
      const hasDraft = draftVal !== undefined
      const shown = hasDraft ? draftVal : c.default_rate != null ? String(c.default_rate) : ''
      const changed = editable && hasDraft && parseAmount(draftVal) !== c.default_rate
      const unset = editable && c.default_rate == null
      return {
        code: c.code,
        name: c.name,
        type: c.type,
        typeBg: TYPE_LOOK[c.type][0],
        typeFg: TYPE_LOOK[c.type][1],
        editable,
        fixedText: editable ? '' : c.code === 'gp' ? 'Per orang, sesuai kontrak' : 'Nominal per kejadian, diisi manual di slip',
        prefix: c.type === 'PERSEN' ? '' : 'Rp',
        unit: c.type === 'PERSEN' ? '%' : c.unit ?? '',
        val: shown === '' ? '' : fmtInput(shown),
        border: changed ? '#c99a2e' : unset ? '#c99a2e' : '#e2e3e3',
        bg: changed ? '#fbf3dd' : unset ? '#fbf3dd' : '#ffffff',
        changed,
        used: c.used_count,
        source: c.source,
        unset,
      }
    })
}

export interface CycleCardVM {
  periodLabel: string
  periodSub: string
  scheduledNotice: string | null
}

export function buildCycleCard(
  period: { start: string; end: string; payday: string },
  cutoff: string,
  payday: string,
  scheduled: { cycle: PayCycle; cutoff: string; payday: string; effective_from: string } | null,
): CycleCardVM {
  const periodLabel = `${monthLabel(period.start)} – ${monthLabel(period.end)}`
  const periodSub = `Tutup hitung ${cutoffLabel(cutoff).toLowerCase()} · dibayar ${paydayLabel(payday).toLowerCase()}`
  const scheduledNotice = scheduled
    ? `Perubahan siklus terjadwal: ${cycleLabel(scheduled.cycle)} · tutup hitung ${cutoffLabel(scheduled.cutoff).toLowerCase()} · dibayar ${paydayLabel(scheduled.payday).toLowerCase()}, berlaku mulai ${monthLabel(scheduled.effective_from)}.`
    : null
  return { periodLabel, periodSub, scheduledNotice }
}
