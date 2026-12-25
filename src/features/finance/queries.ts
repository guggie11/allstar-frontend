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
  /** Ada submission bukti transfer `menunggu` untuk tagihan ini — kontrak
   *  pembayaran.md: admin tidak boleh ubah status manual sampai submission
   *  itu direview (409 "review the proof first"). Null bila tidak ada. */
  pending_submission_id: string | null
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
  /** Jumlah tagihan dengan submission `menunggu` bulan ini. */
  pending_count: number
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

/**
 * Keuangan Tahap 3 — Pembayaran orang tua (kontrak pembayaran.md, design
 * Pembayaran.dc.html / IuranManagement.dc.html dropzone "BUKTI TRANSFER").
 * Shapes verified field-by-field against pb-backend commit a3d43b5
 * (schemas/finance.py: ParentPaymentsPageOut, PaymentQueueOut,
 * PaymentDetailOut; api/v1/family/router.py + api/v1/finance/router.py).
 */
export type PaymentSubmissionStatus = 'menunggu' | 'diterima' | 'ditolak'

export interface BankAccount {
  bank_name: string
  account_number: string
  account_holder: string
}

/** schemas.finance.PaymentKidOut. */
export interface PaymentKid {
  athlete_id: string
  name: string
  initials: string
  color: string
  class_text: string | null
  fee_month: number | null
  status: 'lunas' | 'menunggu' | 'terlambat' | 'belum' | 'dispensasi' | 'none'
}

/** schemas.finance.PaymentSummaryOut. */
export interface PaymentSummary {
  total_unpaid: number
  late_text: string
  pending_count: number
  pending_amount: number
  next_due: string | null
}

/** schemas.finance.ActiveBillOut — `status` itself encodes locked (`menunggu`)
 *  vs overdue (`terlambat`), no separate booleans. */
export interface ActiveBill {
  invoice_id: string
  athlete_id: string
  athlete_name: string
  athlete_initials: string
  color: string
  title: string
  program_level_text: string
  due_date: string
  amount: number
  status: 'belum' | 'menunggu' | 'terlambat'
  reject_reason: string | null
}

/** schemas.finance.PaymentHistoryItemOut — `kids_text` is a ready-to-display
 *  joined string (backend builds it); `kid_ids` is the real filter key for
 *  "show only this kid's history" (owner follow-up: drop the substring hack). */
export interface PaymentHistoryItem {
  submission_id: string
  date: string
  title: string
  kids_text: string
  kid_ids: string[]
  amount: number
  status: PaymentSubmissionStatus
  reject_reason: string | null
  receipt_available: boolean
}

export interface RulePrice {
  program_name: string
  class_level_name: string
  amount: number
}

/** schemas.finance.PaymentRulesOut. */
export interface PaymentRules {
  due_day: number
  prices: RulePrice[]
  no_late_fee: boolean
  no_sibling_discount: boolean
}

/** schemas.finance.ParentPaymentsPageOut (`GET /family/payments`). */
export interface ParentPaymentsPage {
  kids: PaymentKid[]
  summary: PaymentSummary
  active_bills: ActiveBill[]
  history: PaymentHistoryItem[]
  rules: PaymentRules
  bank_account: BankAccount | null
  sender_name_default: string
}

const FAMILY_PAYMENTS_KEY = ['family', 'payments']

export function useFamilyPayments() {
  return useQuery({
    queryKey: FAMILY_PAYMENTS_KEY,
    queryFn: async () => (await apiClient.get<ApiSuccess<ParentPaymentsPage>>('/family/payments')).data.data,
  })
}

export interface SubmitPaymentInput {
  invoiceIds: string[]
  senderName: string
  transferDate: string
  file: File
}

/** schemas.finance.SubmitPaymentOut. */
export interface SubmitPaymentResult {
  id: string
  status: PaymentSubmissionStatus
  reference: string
  total_amount: number
}

export function useSubmitPayment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ invoiceIds, senderName, transferDate, file }: SubmitPaymentInput) => {
      const form = new FormData()
      // FastAPI `invoice_ids: list[uuid.UUID] = Form(...)` wants repeated
      // plain `invoice_ids` fields, not the `invoice_ids[]` bracket convention.
      invoiceIds.forEach((id) => form.append('invoice_ids', id))
      form.append('sender_name', senderName)
      form.append('transfer_date', transferDate)
      form.append('file', file)
      const res = await apiClient.post<ApiSuccess<SubmitPaymentResult>>('/family/payments', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      return res.data.data
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: FAMILY_PAYMENTS_KEY }),
  })
}

export function useRequestDispensation() {
  return useMutation({
    mutationFn: async (body: { athlete_id?: string; note?: string }) => {
      await apiClient.post('/family/payments/dispensation-request', body)
    },
  })
}

export function familyReceiptUrl(submissionId: string): string {
  return `/family/payments/${submissionId}/receipt.pdf`
}

// --- Admin: verifikasi bukti transfer + kuitansi -------------------------

/** schemas.finance.PaymentQueueLineOut. */
export interface PaymentQueueLine {
  invoice_id: string
  athlete_name: string
  period_month: string
  amount: number
}

/** schemas.finance.PaymentQueueItemOut. */
export interface PaymentQueueItem {
  id: string
  family_root_user_id: string
  sender_name: string
  transfer_date: string
  total_amount: number
  reference: string
  status: PaymentSubmissionStatus
  created_at: string
  lines: PaymentQueueLine[]
}

/** schemas.finance.PaymentQueueOut (`GET /finance/payments`). */
export interface PaymentQueueResponse {
  rows: PaymentQueueItem[]
  pending_count: number
}

/** schemas.finance.PaymentDetailOut (PaymentQueueItemOut + review fields). */
export interface PaymentDetail extends PaymentQueueItem {
  reject_reason: string | null
  reviewed_at: string | null
  receipt_no: string | null
  proof_content_type: string
}

const ADMIN_PAYMENTS_KEY = ['finance', 'payments']

export function usePaymentsQueue(status?: PaymentSubmissionStatus) {
  return useQuery({
    queryKey: [...ADMIN_PAYMENTS_KEY, 'queue', status ?? 'all'],
    queryFn: async () =>
      (await apiClient.get<ApiSuccess<PaymentQueueResponse>>('/finance/payments', { params: { status } })).data.data,
  })
}

export function usePaymentDetail(id: string | null) {
  return useQuery({
    queryKey: [...ADMIN_PAYMENTS_KEY, 'detail', id],
    enabled: Boolean(id),
    queryFn: async () => (await apiClient.get<ApiSuccess<PaymentDetail>>(`/finance/payments/${id}`)).data.data,
  })
}

export function paymentProofUrl(id: string): string {
  return `/finance/payments/${id}/proof`
}

export function paymentReceiptUrl(id: string): string {
  return `/finance/payments/${id}/receipt.pdf`
}

function useInvalidatePayments() {
  const qc = useQueryClient()
  return () => {
    void qc.invalidateQueries({ queryKey: ADMIN_PAYMENTS_KEY })
    void qc.invalidateQueries({ queryKey: INVOICES_KEY })
  }
}

export function useAcceptPayment() {
  const invalidate = useInvalidatePayments()
  return useMutation({
    mutationFn: async (id: string) =>
      (await apiClient.post<ApiSuccess<PaymentDetail>>(`/finance/payments/${id}/accept`)).data.data,
    onSuccess: invalidate,
  })
}

export function useRejectPayment() {
  const invalidate = useInvalidatePayments()
  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) =>
      (await apiClient.post<ApiSuccess<PaymentDetail>>(`/finance/payments/${id}/reject`, { reason })).data.data,
    onSuccess: invalidate,
  })
}

export interface AttachProofInput {
  invoiceId: string
  senderName: string
  transferDate: string
  file: File
}

/** Admin menempel bukti (mis. dikirim via WhatsApp) untuk satu tagihan — dropzone "BUKTI TRANSFER {BLN}" di panel detail. */
export function useAttachInvoiceProof() {
  const invalidate = useInvalidatePayments()
  return useMutation({
    mutationFn: async ({ invoiceId, senderName, transferDate, file }: AttachProofInput) => {
      const form = new FormData()
      form.append('sender_name', senderName)
      form.append('transfer_date', transferDate)
      form.append('file', file)
      const res = await apiClient.post<ApiSuccess<PaymentDetail>>(`/finance/invoices/${invoiceId}/proof`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      return res.data.data
    },
    onSuccess: invalidate,
  })
}

// --- Rekening pembayaran (bank account), diedit di halaman Tarif ---------

const BANK_ACCOUNT_KEY = ['finance', 'bank-account']

export function useBankAccount() {
  return useQuery({
    queryKey: BANK_ACCOUNT_KEY,
    queryFn: async () => (await apiClient.get<ApiSuccess<BankAccount | null>>('/finance/bank-account')).data.data,
  })
}

export function useUpdateBankAccount() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: BankAccount) =>
      (await apiClient.put<ApiSuccess<BankAccount>>('/finance/bank-account', body)).data.data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: BANK_ACCOUNT_KEY })
      void qc.invalidateQueries({ queryKey: FAMILY_PAYMENTS_KEY })
    },
  })
}
