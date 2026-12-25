/**
 * Keuangan · Tarif (kontrak tarif.md). Satu snapshot tarif ("TariffVersion")
 * menyimpan semua harga pasangan program x level + biaya lain, berlaku mulai
 * tanggal 1. Status dihitung backend: terjadwal / berlaku / selesai / dibatalkan.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/client'
import type { ApiSuccess } from '@/shared/api/types'

/** Backend menghitung status, selalu dalam huruf besar (app.api.v1.finance.service). */
export type TariffStatus = 'TERJADWAL' | 'BERLAKU' | 'SELESAI' | 'DIBATALKAN'

export interface TariffPrice {
  class_level_id: string
  program_id: string
  amount: number
}

/** Hanya biaya yang bisa diubah & tersimpan di versi; sisanya (pendaftaran,
 *  uji level, sesi pengganti) terkunci "Gratis" dan tidak pernah dikirim. */
export interface TariffFees {
  privat_sesi: number
  fun_holiday: number
  street_rolling: number
  /** Opsional: null = tidak ada denda. */
  denda: number | null
}

/** schemas.finance.VersionOut — tidak membawa daftar harga; harga hanya ada
 *  di current/pairs (pairs bawa current_price & scheduled_price). */
export interface TariffVersion {
  id: string
  /** ISO, selalu tanggal 1, mis. "2027-02-01". */
  effective_month: string
  status: TariffStatus
  fees: TariffFees
  notify_parents: boolean
  /** Jumlah keluarga yang diberi notifikasi saat dijadwalkan. */
  notified_count: number
  created_at: string
  cancelled_at: string | null
  /** Hanya versi TERJADWAL yang bisa dibatalkan (backend menghitung ini). */
  can_cancel: boolean
}

export interface TariffPair {
  program_id: string
  program_name: string
  class_level_id: string
  class_level_name: string
  /** Program ini dibuka untuk level ini (diatur di Kelola pelatihan). */
  open: boolean
  /** Atlet aktif dengan pasangan (program, level) ini, untuk hitung tagihan. */
  active_count: number
  current_price: number | null
  scheduled_price: number | null
}

export interface TariffKpis {
  active_athletes: number
  monthly_billing_now: number
  avg_per_athlete: number
  cheapest_price: number | null
  most_expensive_price: number | null
}

export interface TariffsResponse {
  current: TariffVersion | null
  scheduled: TariffVersion | null
  /** Semua versi, termasuk current/scheduled, terbaru dulu. */
  history: TariffVersion[]
  pairs: TariffPair[]
  /** Pilihan "Berlaku mulai", ISO tanggal 1, sudah difilter aturan H-30. */
  effective_options: string[]
  kpis: TariffKpis
}

export interface ScheduleTariffInput {
  effective_month: string
  prices: TariffPrice[]
  fees: TariffFees
  notify_parents: boolean
}

export const EMPTY_FEES: TariffFees = { privat_sesi: 0, fun_holiday: 0, street_rolling: 0, denda: null }

const KEY = ['finance', 'tariffs']

export function useTariffs() {
  return useQuery({
    queryKey: KEY,
    queryFn: async () => (await apiClient.get<ApiSuccess<TariffsResponse>>('/finance/tariffs')).data.data,
  })
}

export function useScheduleTariff() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: ScheduleTariffInput) =>
      (await apiClient.post<ApiSuccess<TariffVersion>>('/finance/tariffs', body)).data.data,
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}

export function useCancelTariff() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      await apiClient.post(`/finance/tariffs/${id}/cancel`)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}

/**
 * Keuangan · Iuran anggota (kontrak kelola-iuran.md, design
 * IuranManagement.dc.html). Tagihan bulanan per atlet + status pembayaran.
 * Shapes verified field-by-field against iu-backend (commit 0ad6637):
 * src/app/schemas/finance.py (InvoiceRowOut, InvoiceSummaryOut,
 * InvoiceListOut, ArrearsRowOut, MonthlyRateOut, InvoiceDetailOut,
 * InvoiceHistoryItemOut, StatusCountsOut) + api/v1/finance/router.py.
 */
export type InvoiceStatus = 'belum' | 'lunas' | 'dispensasi'
/** Anggota list/detail (`invoice_status`, members/service.py): status di
 *  atas, ditambah `terlambat` (belum + lewat jatuh tempo), `dibekukan`
 *  (cuti/nonaktif — selalu dibekukan, lepas dari tagihan yang mungkin ada)
 *  dan `none` (tidak ada tagihan, mis. sebelum Februari 2027). */
export type MemberInvoiceStatus = InvoiceStatus | 'terlambat' | 'dibekukan' | 'none'

export interface InvoiceRefOne {
  id: string
  name: string
}

/** Satu baris tabel status (schemas.finance.InvoiceRowOut). */
export interface InvoiceRow {
  id: string
  athlete_id: string
  reg_no: string | null
  name: string
  initials: string
  level: InvoiceRefOne | null
  program: InvoiceRefOne | null
  amount: number
  status: InvoiceStatus
  /** Computed backend-side: status == 'belum' dan hari ini (WIB) > due_date. */
  overdue: boolean
  /** Teks siap-tampil (backend `_invoice_note`): "Lunas {tgl} · {note}" /
   *  "Dibebaskan · {alasan}" / "Diingatkan {tgl}" / "Lewat jatuh tempo" /
   *  "Jatuh tempo {tgl}". */
  note: string
  last_reminded_at: string | null
}

/** Satu baris "Tunggakan" (schemas.finance.ArrearsRowOut). `months` sudah
 *  berupa label siap-tampil (mis. "Jan 2027"), terbaru dulu. */
export interface InvoiceArrearRow {
  athlete_id: string
  name: string
  level: string | null
  months: string[]
  amount: number
}

/** schemas.finance.MonthlyRateOut — `label` sudah "Bulan Tahun" (backend
 *  `_month_label`, Indonesian full month name). */
export interface InvoiceMonthlyRate {
  month: string
  label: string
  lunas_pct: number
  belum_pct: number
}

/** schemas.finance.StatusCountsOut: `all` (bukan `total`) = belum+lunas+dispensasi. */
export interface InvoiceStatusCounts {
  all: number
  belum: number
  lunas: number
  dispensasi: number
}

/** schemas.finance.InvoiceSummaryOut. */
export interface InvoiceSummary {
  target: number
  collected: number
  pct: number
  paid_count: number
  unpaid_count: number
  unpaid_amount: number
  dispensasi_count: number
  total_count: number
  overdue: boolean
  due_date: string
  arrears: InvoiceArrearRow[]
  monthly_rates: InvoiceMonthlyRate[]
}

/** schemas.finance.InvoiceListOut — months/status_counts hidup di level atas
 *  (bukan di dalam `summary`). */
export interface InvoicesResponse {
  month: string
  rows: InvoiceRow[]
  summary: InvoiceSummary
  months_available: string[]
  issuable_months: string[]
  status_counts: InvoiceStatusCounts
}

export interface InvoiceFilters {
  month: string
  status?: InvoiceStatus
  level_id?: string
  q?: string
}

/** schemas.finance.InvoiceHistoryItemOut: raw fields, bukan teks jadi — FE
 *  membangun baris tampilan sendiri (lihat pages/iuran/model.ts buildHistory,
 *  mirror dari backend `_invoice_note`). */
export interface InvoiceHistoryItem {
  id: string
  period_month: string
  label: string
  status: InvoiceStatus
  amount: number
  paid_at: string | null
  paid_note: string | null
  waived_reason: string | null
}

/** schemas.finance.OtherParentOut — orang tua kedua yang tertaut (kosong
 *  bila atlet dewasa self-registered atau hanya satu orang tua). */
export interface OtherParent {
  name: string
  phone: string | null
}

/** schemas.finance.InvoiceDetailOut. */
export interface InvoiceAthleteDetail {
  athlete_id: string
  name: string
  parent_name: string | null
  phone: string | null
  other_parents: OtherParent[]
  amount: number
  period_month: string | null
  /** 6 tagihan terakhir, terbaru dulu. */
  history: InvoiceHistoryItem[]
}

const INVOICES_KEY = ['finance', 'invoices']

export function useInvoices(filters: InvoiceFilters) {
  return useQuery({
    queryKey: [...INVOICES_KEY, 'list', filters],
    queryFn: async () =>
      (
        await apiClient.get<ApiSuccess<InvoicesResponse>>('/finance/invoices', {
          params: { month: filters.month, status: filters.status, level_id: filters.level_id, q: filters.q },
        })
      ).data.data,
    placeholderData: (prev) => prev,
  })
}

export function useInvoiceAthleteDetail(athleteId: string | null) {
  return useQuery({
    queryKey: [...INVOICES_KEY, 'athlete', athleteId],
    enabled: Boolean(athleteId),
    queryFn: async () =>
      (await apiClient.get<ApiSuccess<InvoiceAthleteDetail>>(`/finance/invoices/athletes/${athleteId}`)).data.data,
  })
}

/** schemas.finance.InvoicePatchIn (`PATCH /finance/invoices/{id}`). */
export interface PatchInvoiceBody {
  id: string
  status: InvoiceStatus
  paid_at?: string
  paid_note?: string
  waived_reason?: string
}

function useInvalidateInvoices() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: INVOICES_KEY })
}

export function usePatchInvoice() {
  const invalidate = useInvalidateInvoices()
  return useMutation({
    mutationFn: async ({ id, ...body }: PatchInvoiceBody) =>
      (await apiClient.patch<ApiSuccess<InvoiceRow>>(`/finance/invoices/${id}`, body)).data.data,
    onSuccess: invalidate,
  })
}

export interface BulkInvoiceSkip {
  id: string
  code: string
  message: string
}

/** schemas.finance.BulkInvoiceOut. */
export interface BulkInvoiceResult {
  updated: number
  skipped: BulkInvoiceSkip[]
}

export function useBulkMarkPaid() {
  const invalidate = useInvalidateInvoices()
  return useMutation({
    mutationFn: async (ids: string[]) =>
      (await apiClient.post<ApiSuccess<BulkInvoiceResult>>('/finance/invoices/bulk', { ids, action: 'lunas' })).data.data,
    onSuccess: invalidate,
  })
}

export interface RemindResult {
  sent: number
  skipped: number
}

export function useRemindInvoices() {
  const invalidate = useInvalidateInvoices()
  return useMutation({
    mutationFn: async (ids: string[]) =>
      (await apiClient.post<ApiSuccess<RemindResult>>('/finance/invoices/remind', { ids })).data.data,
    onSuccess: invalidate,
  })
}

export interface IssueInvoicesResult {
  created: number
  existing: number
  skipped_no_price: number
  skipped_inactive: number
}

export function useIssueInvoices() {
  const invalidate = useInvalidateInvoices()
  return useMutation({
    mutationFn: async (month: string) =>
      (await apiClient.post<ApiSuccess<IssueInvoicesResult>>('/finance/invoices/issue', { month })).data.data,
    onSuccess: invalidate,
  })
}
