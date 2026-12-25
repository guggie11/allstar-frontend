/**
 * Keuangan · Iuran anggota (kontrak kelola-iuran.md, design
 * IuranManagement.dc.html). Turns the invoices API response + local draft
 * state (selection, filters) into the KPI cards, chart, arrears list and
 * status table the page renders. Pure, tested directly.
 *
 * Shapes in features/finance/queries.ts verified field-by-field against
 * iu-backend commit 0ad6637 (schemas/finance.py, api/v1/finance/router.py).
 */
import type { ClassLevel } from '@/features/training/queries'
import type {
  InvoiceArrearRow,
  InvoiceAthleteDetail,
  InvoiceHistoryItem,
  InvoiceMonthlyRate,
  InvoiceRow,
  InvoiceStatus,
  InvoiceStatusCounts,
  InvoiceSummary,
} from '@/features/finance/queries'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

export const rp = (v: number): string => 'Rp ' + Math.round(v).toLocaleString('id-ID')
export const rpShort = (v: number): string => {
  const n = v / 1e6
  return 'Rp ' + n.toFixed(n >= 10 ? 1 : 2).replace('.', ',') + ' jt'
}

/** "2027-02-01" -> "Feb 2027". */
export function monthShort(iso: string): string {
  const [y, m] = iso.split('-').map(Number)
  return `${MONTHS[m - 1]} ${y}`
}
/** "2027-02-01" -> "Februari 2027". */
const MONTHS_LONG = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]
export function monthLong(iso: string): string {
  const [y, m] = iso.split('-').map(Number)
  return `${MONTHS_LONG[m - 1]} ${y}`
}
/** "2027-02-10" -> "10 Feb". */
export function dueShort(iso: string): string {
  const [, m, d] = iso.split('-').map(Number)
  return `${Number(d)} ${MONTHS[m - 1]}`
}

export interface MonthOptionVM {
  value: string
  label: string
}

/** Union of months with invoices + issuable months, sorted ascending,
 *  deduped. The design's month picker shows both so admins can preview an
 *  issuable month before issuing it. */
export function buildMonthOptions(available: string[], issuable: string[]): MonthOptionVM[] {
  const all = [...new Set([...available, ...issuable])].sort()
  return all.map((value) => ({ value, label: monthShort(value) }))
}

export interface DashboardVM {
  collected: string
  target: string
  pct: string
  dueText: string
  paid: number
  total: number
  unpaid: number
  unpaidColor: string
  unpaidNote: string
  dispensasi: number
  arrearsCount: number | '—'
  arrearsColor: string
  arrearsNote: string
}

export function buildDashboard(summary: InvoiceSummary): DashboardVM {
  const arrearsAthletes = new Set(summary.arrears.map((a) => a.athlete_id)).size
  return {
    collected: rp(summary.collected),
    target: rpShort(summary.target),
    pct: `${summary.pct}%`,
    dueText: summary.overdue ? `JATUH TEMPO ${dueShort(summary.due_date).toUpperCase()} · LEWAT` : `JATUH TEMPO ${dueShort(summary.due_date).toUpperCase()}`,
    paid: summary.paid_count,
    total: summary.total_count,
    unpaid: summary.unpaid_count,
    unpaidColor: summary.unpaid_count && summary.overdue ? '#c0402a' : '#1b1c1e',
    unpaidNote: summary.unpaid_count
      ? summary.overdue
        ? `TERLAMBAT · ${rpShort(summary.unpaid_amount).toUpperCase()}`
        : 'BELUM JATUH TEMPO'
      : 'SEMUA BERES',
    dispensasi: summary.dispensasi_count,
    arrearsCount: arrearsAthletes || (summary.arrears.length ? summary.arrears.length : '—'),
    arrearsColor: summary.arrears.length ? '#96731a' : '#1b1c1e',
    arrearsNote: summary.arrears.length
      ? [...new Set(summary.arrears.map((a) => a.name.split(' ')[0]))].join(', ').toUpperCase()
      : 'TIDAK ADA',
  }
}

export interface TrendBarVM {
  month: string
  label: string
  pct: string
  h: string
  belumPct: string
  belumH: string
  monthColor: string
  bg: string
  aria: string
}

/** Trend bars for "Tingkat pelunasan per bulan" (max 6, oldest to newest). */
export function buildTrend(rates: InvoiceMonthlyRate[], selectedMonth: string): TrendBarVM[] {
  return [...rates]
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-6)
    .map((r) => {
      const on = r.month === selectedMonth
      const short = r.label.split(' ')[0].slice(0, 3).toUpperCase()
      return {
        month: r.month,
        label: short,
        pct: `${r.lunas_pct}%`,
        h: `${Math.max(4, Math.round(r.lunas_pct * 0.8))}px`,
        belumPct: `${r.belum_pct}%`,
        belumH: `${Math.max(4, Math.round(r.belum_pct * 0.8))}px`,
        monthColor: on ? '#1b1c1e' : '#6c6e70',
        bg: on ? '#f4f4f4' : 'transparent',
        aria: `${short}: ${r.lunas_pct} persen lunas, ${r.belum_pct} persen belum lunas`,
      }
    })
}

export interface AvgStatVM {
  label: string
  value: string
  note: string
  color: string
}

export function buildAvgStats(rates: InvoiceMonthlyRate[]): AvgStatVM[] {
  if (rates.length === 0) return []
  const sorted = [...rates].sort((a, b) => a.month.localeCompare(b.month))
  const avgL = Math.round(sorted.reduce((t, r) => t + r.lunas_pct, 0) / sorted.length)
  const avgB = Math.round(sorted.reduce((t, r) => t + r.belum_pct, 0) / sorted.length)
  const shortOf = (r: InvoiceMonthlyRate) => r.label.split(' ')[0].slice(0, 3)
  const stats: AvgStatVM[] = [
    { label: 'Rata-rata lunas', value: `${avgL}%`, note: `${sorted.length} BULAN TERAKHIR`, color: '#1f7d52' },
    { label: 'Rata-rata belum lunas', value: `${avgB}%`, note: 'TANPA DISPENSASI', color: '#c0402a' },
  ]
  if (sorted.length >= 2) {
    const last = sorted[sorted.length - 1]
    const prev = sorted[sorted.length - 2]
    const delta = Math.round(last.lunas_pct - prev.lunas_pct)
    stats.push({
      label: `${shortOf(last)} vs ${shortOf(prev)}`,
      value: `${delta > 0 ? '+' : ''}${delta} poin`,
      note: `${Math.round(last.lunas_pct)}% LUNAS ${shortOf(last).toUpperCase()}`,
      color: delta < 0 ? '#c0402a' : '#1f7d52',
    })
  }
  return stats
}

export interface ArrearRowVM {
  athleteId: string
  name: string
  level: string
  months: string
  amount: string
  color: string
}

export function buildArrears(arrears: InvoiceArrearRow[]): ArrearRowVM[] {
  return arrears.map((a) => ({
    athleteId: a.athlete_id,
    name: a.name,
    level: a.level ?? '—',
    months: a.months.map((m) => m.split(' ')[0].toUpperCase()).join(' · '),
    amount: rp(a.amount).replace('Rp ', ''),
    color: a.months.length > 1 ? '#c0402a' : '#1b1c1e',
  }))
}

export const STATUS_FILTER_LABEL: Record<InvoiceStatus, string> = {
  belum: 'Belum bayar',
  lunas: 'Sudah bayar',
  dispensasi: 'Dispensasi',
}

export interface StatusFilterVM {
  key: 'semua' | InvoiceStatus
  label: string
  n: number
}

export function buildStatusFilters(counts: InvoiceStatusCounts): StatusFilterVM[] {
  return [
    { key: 'semua', label: 'Semua', n: counts.all },
    { key: 'belum', label: 'Belum bayar', n: counts.belum },
    { key: 'lunas', label: 'Sudah bayar', n: counts.lunas },
    { key: 'dispensasi', label: 'Dispensasi', n: counts.dispensasi },
  ]
}

export interface InvoiceRowVM {
  id: string
  athleteId: string
  name: string
  regNo: string
  initials: string
  level: string
  program: string
  amount: string
  status: InvoiceStatus
  note: string
  noteColor: string
  canRemind: boolean
  pendingSubmissionId: string | null
}

export function buildRows(rows: InvoiceRow[]): InvoiceRowVM[] {
  return rows.map((r) => ({
    id: r.id,
    athleteId: r.athlete_id,
    name: r.name,
    regNo: r.reg_no ?? '—',
    initials: r.initials,
    level: r.level?.name ?? '—',
    program: r.program?.name ?? '—',
    amount: rp(r.amount).replace('Rp ', ''),
    status: r.status,
    note: r.pending_submission_id ? 'Menunggu verifikasi bukti transfer' : r.note,
    noteColor: r.pending_submission_id ? '#8a5a00' : r.status === 'belum' && r.overdue ? '#c0402a' : '#6c6e70',
    canRemind: r.status === 'belum' && !r.pending_submission_id,
    pendingSubmissionId: r.pending_submission_id,
  }))
}

export interface HistoryRowVM {
  monthIso: string
  month: string
  detail: string
  label: string
  bg: string
  fg: string
}

const HISTORY_LOOK: Record<InvoiceStatus, [string, string, string]> = {
  lunas: ['LUNAS', '#e8f4ed', '#1f7d52'],
  belum: ['BELUM', '#fdece8', '#c0402a'],
  dispensasi: ['DISPENSASI', '#eaf1f7', '#4a6f8c'],
}

/** "3 Feb" from an ISO date (backend's `_fmt_day_month`). */
function fmtDayMonth(iso: string): string {
  const [, m, d] = iso.split('-').map(Number)
  return `${Number(d)} ${MONTHS[m - 1]}`
}

/** Mirrors backend `_invoice_note` (service.py) for a history item, which
 *  only carries raw fields (status/paid_at/paid_note/waived_reason), not a
 *  pre-formatted string — "belum" items here never carry due-date/reminder
 *  context (only the table row does), so they just read "Belum dibayar". */
function historyDetail(h: InvoiceHistoryItem): string {
  if (h.status === 'lunas') {
    const base = h.paid_at ? `Dibayar ${fmtDayMonth(h.paid_at)}` : 'Lunas'
    return h.paid_note ? `${base} · ${h.paid_note}` : base
  }
  if (h.status === 'dispensasi') {
    return h.waived_reason ? `Dibebaskan · ${h.waived_reason}` : 'Dibebaskan'
  }
  return 'Belum dibayar'
}

export function buildHistory(history: InvoiceHistoryItem[]): HistoryRowVM[] {
  return history.map((h) => {
    const [label, bg, fg] = HISTORY_LOOK[h.status]
    const [short, year] = h.label.split(' ')
    return {
      monthIso: h.period_month,
      month: `${short.slice(0, 3).toUpperCase()} ${year.slice(2)}`,
      detail: historyDetail(h),
      label,
      bg,
      fg,
    }
  })
}

export interface OtherParentVM {
  name: string
  phone: string
}

export interface DetailVM {
  parentName: string
  phone: string
  otherParents: OtherParentVM[]
  amount: string
  history: HistoryRowVM[]
}

export function buildDetail(detail: InvoiceAthleteDetail | undefined): DetailVM | null {
  if (!detail) return null
  return {
    parentName: detail.parent_name ?? '—',
    phone: detail.phone ?? '—',
    otherParents: detail.other_parents.map((p) => ({ name: p.name, phone: p.phone ?? '—' })),
    amount: rp(detail.amount),
    history: buildHistory(detail.history),
  }
}

/** Level filter options, "Semua level" + active levels. */
export function buildLevelOptions(levels: ClassLevel[]): { value: string; label: string }[] {
  return [{ value: '', label: 'Semua level' }, ...levels.filter((l) => l.is_active).map((l) => ({ value: l.id, label: l.name }))]
}
