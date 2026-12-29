/**
 * Honor & pengajuan (coach/pegawai) — Tahap 3 (kontrak honor-tahap3.md,
 * design HonorSaya.dc.html). Scope: the person's own slip (draft or
 * approved) + KPI strip + correction requests only.
 *
 * Deviasi dari desain (data contoh -> Tahap 3 nyata):
 * - Desain penuh (HonorSaya.dc.html) juga menampilkan "Pengajuan"
 *   (penggantian biaya, pembelian perlengkapan, pinjam aset, struk, aturan
 *   Rp 1 jt Owner) dan KPI "Perlengkapan dipinjam". Owner approved "gas"
 *   (29 Des 2026) scopes that OUT to a later phase — sengaja TIDAK
 *   dibangun di sini, tidak ada tombol mati untuk itu.
 */
import type {
  ManualLineKind,
  PayrollCorrection,
  PayrollCorrectionKind,
  PayrollMeKpis,
  PayrollMePeriodSummary,
  PayrollSessionRow,
  PayrollSlipLine,
  PayrollManualLine,
  PayrollRunStatus,
} from '@/features/payroll/queries'
import { monthLabel, rp } from '../coaches/payroll-model'

export { rp, monthLabel }

// ── KPI strip ──────────────────────────────────────────────────────────────

export interface MeKpiVM {
  label: string
  value: string
  note: string
  bg: string
  fg: string
  sub: string
  border: string
}

export function buildMeKpis(kpis: PayrollMeKpis, periodLabel: string, payday: string | null, status: PayrollRunStatus): MeKpiVM[] {
  const paydayLabel = payday ? monthLabel(payday).toUpperCase() : null
  const honorNote = status === 'draf' && paydayLabel ? `DRAF · CAIR ${paydayLabel}` : status === 'diajukan' ? 'DIAJUKAN KE OWNER' : paydayLabel ? `DIBAYAR ${paydayLabel}` : 'DISETUJUI'
  return [
    { label: `Honor ${periodLabel}`, value: rp(kpis.total), note: honorNote, bg: '#1b1c1e', fg: '#ffffff', sub: '#b9babb', border: '#1b1c1e' },
    { label: `Sesi ${periodLabel}`, value: String(kpis.sessions), note: 'REGULER + LATIHAN BERSAMA', bg: '#ffffff', fg: '#1b1c1e', sub: '#6c6e70', border: '#e2e3e3' },
    {
      label: 'Menunggu jawaban', value: String(kpis.pending_corrections), note: 'KOREKSI',
      bg: kpis.pending_corrections ? '#fbf3dd' : '#ffffff', fg: kpis.pending_corrections ? '#96731a' : '#1b1c1e', sub: '#6c6e70',
      border: kpis.pending_corrections ? '#f0e2b6' : '#e2e3e3',
    },
  ]
}

// ── Period pills ───────────────────────────────────────────────────────────

export interface PeriodPillVM {
  start: string
  label: string
  bg: string
  fg: string
}

export function buildPeriodPills(periods: PayrollMePeriodSummary[], selected: string): PeriodPillVM[] {
  return periods.map((p) => ({
    start: p.start,
    label: monthLabel(p.start),
    bg: p.start === selected ? '#ffffff' : 'transparent',
    fg: p.start === selected ? '#1b1c1e' : '#6c6e70',
  }))
}

// ── Slip ───────────────────────────────────────────────────────────────────

const STATUS_LOOK: Record<PayrollRunStatus, [string, string, string]> = {
  draf: ['DRAF', '#fbf3dd', '#96731a'],
  diajukan: ['DIAJUKAN', '#e6eff6', '#2f5f85'],
  disetujui: ['DISETUJUI', '#e8f4ed', '#1f7d52'],
}

export interface SlipHeaderVM {
  st: string
  stBg: string
  stFg: string
  info: string
}

export function buildSlipHeader(
  status: PayrollRunStatus,
  period: { start: string; end: string },
  payday: string,
  bankName: string | null,
  bankAccountNumber: string | null,
): SlipHeaderVM {
  const [st, stBg, stFg] = STATUS_LOOK[status]
  if (status === 'draf') {
    return { st, stBg, stFg, info: `Hitung ${monthLabel(period.start)}–${monthLabel(period.end)} · dibayar ${monthLabel(payday)} · menunggu persetujuan Owner` }
  }
  if (status === 'diajukan') {
    return { st, stBg, stFg, info: `Diajukan ke Owner · hitung ${monthLabel(period.start)}–${monthLabel(period.end)}` }
  }
  return { st, stBg, stFg, info: `Dibayar ${monthLabel(payday)} ke rekening ${bankName ?? '—'} ${bankAccountNumber ?? '—'}` }
}

const LINE_CATEGORY_LOOK: Record<string, [string, string]> = {
  TETAP: ['#e9eaea', '#4a4c4e'],
  SATUAN: ['#e6eff6', '#2f5f85'],
  PERSEN: ['#e6eff6', '#2f5f85'],
  BONUS: ['#e8f4ed', '#1f7d52'],
  POTONGAN: ['#fdece8', '#c0402a'],
  MANUAL: ['#fbf3dd', '#96731a'],
}

export interface MeSlipLineVM {
  key: string
  type: string
  typeBg: string
  typeFg: string
  label: string
  calc: string
  amt: string
  fg: string
}

export function buildMeSlipLines(lines: PayrollSlipLine[], catalogByCode: Record<string, string>): MeSlipLineVM[] {
  return lines.map((l, i) => {
    const category = (l.code && catalogByCode[l.code]) || 'SATUAN'
    const t = LINE_CATEGORY_LOOK[category] ?? LINE_CATEGORY_LOOK.SATUAN
    return {
      key: `${l.code ?? l.type}-${i}`,
      type: category,
      typeBg: t[0],
      typeFg: t[1],
      label: l.name,
      calc: l.calc,
      amt: l.amount === 0 ? '—' : rp(l.amount),
      fg: l.amount < 0 ? '#c0402a' : category === 'BONUS' ? '#1f7d52' : '#1b1c1e',
    }
  })
}

const MANUAL_KIND_LABEL: Record<ManualLineKind, string> = {
  lembur: 'Lembur',
  bonus: 'Bonus lain',
  kasbon: 'Kasbon',
  potongan: 'Potongan lain',
  komponen: 'Komponen lain',
}

export function buildMeManualLines(lines: PayrollManualLine[], catalogNameByCode: Record<string, string>): MeSlipLineVM[] {
  return lines.map((l) => ({
    key: l.id,
    type: 'MANUAL',
    typeBg: LINE_CATEGORY_LOOK.MANUAL[0],
    typeFg: LINE_CATEGORY_LOOK.MANUAL[1],
    label: l.kind === 'komponen' && l.code ? (catalogNameByCode[l.code] ?? l.code) : MANUAL_KIND_LABEL[l.kind],
    calc: l.note,
    amt: rp(l.amount),
    fg: l.amount < 0 ? '#c0402a' : '#1b1c1e',
  }))
}

// ── Koreksi ──────────────────────────────────────────────────────────────

export const CORRECTION_KIND_OPTIONS: { value: PayrollCorrectionKind; label: string }[] = [
  { value: 'tidak_tercatat', label: 'Sesi tidak tercatat' },
  { value: 'durasi_salah', label: 'Durasi salah' },
  { value: 'menggantikan', label: 'Menggantikan coach lain' },
  { value: 'lainnya', label: 'Lainnya' },
]

export function sessionOptionLabel(s: PayrollSessionRow): string {
  return `${monthLabel(s.date)} · ${s.program}`
}

export const NO_SESSION_OPTION = 'Lainnya / tanpa sesi'

const CORRECTION_STATUS_LOOK: Record<string, [string, string]> = {
  menunggu: ['MENUNGGU ADMIN', '#96731a'],
  diterima: ['DITERIMA', '#1f7d52'],
  ditolak: ['DITOLAK', '#c0402a'],
}

export interface CorrectionVM {
  id: string
  st: string
  fg: string
  bg: string
  at: string
  text: string
  adminNote: string | null
}

export function buildCorrections(corrections: PayrollCorrection[]): CorrectionVM[] {
  return corrections.map((c) => {
    const [st, fg] = CORRECTION_STATUS_LOOK[c.status] ?? CORRECTION_STATUS_LOOK.menunggu
    const bg = c.status === 'menunggu' ? '#fbf3dd' : c.status === 'diterima' ? '#e8f4ed' : '#fdece8'
    const prefix = c.session_label ? `${c.session_label} · ` : ''
    return {
      id: c.id,
      st,
      fg,
      bg,
      at: monthLabel(c.created_at.slice(0, 10)),
      text: `${prefix}${c.text}`,
      adminNote: c.admin_note,
    }
  })
}

export interface CorrectionFormState {
  /** Chosen session's display label (e.g. "12 Des · Canopus 3"), or '' for
   *  "Lainnya / tanpa sesi" — the backend's session list for this endpoint
   *  (SessionRowOut) carries no id to reference, so the picker is for
   *  context only: the label is folded into `text` on submit and
   *  `session_id` is always sent as null (deviation, see report). */
  sessionLabel: string
  kind: PayrollCorrectionKind
  text: string
}

export const EMPTY_CORRECTION_FORM: CorrectionFormState = { sessionLabel: '', kind: 'tidak_tercatat', text: '' }

/** Validates the correction form; returns an Indonesian error, or null if ready to submit. */
export function validateCorrectionForm(form: CorrectionFormState): string | null {
  if (!form.text.trim()) return 'Tulis keterangan supaya admin bisa memeriksa absensinya.'
  return null
}

/** `session_id` is always null (see `CorrectionFormState.sessionLabel` doc);
 *  the chosen session's label is folded into `text` so the admin still has
 *  the context to match it against absensi. */
export function correctionFormToInput(form: CorrectionFormState): { session_id: null; kind: PayrollCorrectionKind; text: string } {
  const prefix = form.sessionLabel ? `${form.sessionLabel} · ` : ''
  return { session_id: null, kind: form.kind, text: `${prefix}${form.text.trim()}` }
}
