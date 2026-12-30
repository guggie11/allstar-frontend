/**
 * Keuangan · Honor & gaji — Tahap 1 (kontrak honor-tahap1.md, design
 * CoachManagement.dc.html "Kontrak & honor" + HonorManagement.dc.html
 * cycle card & "Komponen honor"). Scope: contract + components catalog +
 * pay-cycle settings only — no period calculation, slips or approval
 * flow (Tahap 2).
 *
 * Shapes verified field-by-field against hn-backend commit fe744ba
 * (src/app/schemas/payroll.py, src/app/api/v1/payroll/router.py).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/client'
import type { ApiSuccess } from '@/shared/api/types'

export type PayCycle = 'mingguan' | 'duamingguan' | 'bulanan'
/** Bulanan: tgl25|tgl20|akhir. Mingguan/dua-mingguan: jumat|sabtu|minggu. */
export type Cutoff = 'tgl25' | 'tgl20' | 'akhir' | 'jumat' | 'sabtu' | 'minggu'
/** Bulanan: tgl31|tgl28|tgl1. Mingguan/dua-mingguan: senin|selasa|rabu. */
export type Payday = 'tgl31' | 'tgl28' | 'tgl1' | 'senin' | 'selasa' | 'rabu'

export interface PayrollSettingsVersion {
  id: string
  cycle: PayCycle
  cutoff: Cutoff
  payday: Payday
  effective_from: string
  created_at: string
}

export interface PayrollPeriod {
  start: string
  end: string
  payday: string
}

export interface PayrollSettingsResponse {
  current: PayrollSettingsVersion
  /** A version already saved but not yet in effect (starts next period). */
  scheduled: PayrollSettingsVersion | null
  current_period: PayrollPeriod
  next_period_start: string
}

export interface PayrollSettingsInput {
  cycle: PayCycle
  cutoff: Cutoff
  payday: Payday
}

const SETTINGS_KEY = ['payroll', 'settings']

export function usePayrollSettings(enabled = true) {
  return useQuery({
    queryKey: SETTINGS_KEY,
    enabled,
    queryFn: async () => (await apiClient.get<ApiSuccess<PayrollSettingsResponse>>('/payroll/settings')).data.data,
  })
}

export function useUpdatePayrollSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: PayrollSettingsInput) =>
      (await apiClient.put<ApiSuccess<PayrollSettingsResponse>>('/payroll/settings', body)).data.data,
    onSuccess: () => qc.invalidateQueries({ queryKey: SETTINGS_KEY }),
  })
}

// ── Komponen honor (catalog) ──────────────────────────────────────────────

export type ComponentType = 'TETAP' | 'SATUAN' | 'PERSEN' | 'BONUS' | 'POTONGAN'
export type ComponentAudience = 'coach' | 'both'

export interface PayrollComponent {
  code: string
  name: string
  type: ComponentType
  unit: string | null
  source: string
  audience: ComponentAudience
  /** null = "belum diatur"; int rupiah, or percent int for PERSEN. */
  default_rate: number | null
  order_index: number
  used_count: number
}

const COMPONENTS_KEY = ['payroll', 'components']

export function usePayrollComponents(enabled = true) {
  return useQuery({
    queryKey: COMPONENTS_KEY,
    enabled,
    queryFn: async () => (await apiClient.get<ApiSuccess<PayrollComponent[]>>('/payroll/components')).data.data,
  })
}

export function useUpdateComponentRate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ code, default_rate }: { code: string; default_rate: number | null }) =>
      (await apiClient.patch<ApiSuccess<PayrollComponent>>(`/payroll/components/${code}`, { default_rate })).data.data,
    onSuccess: () => qc.invalidateQueries({ queryKey: COMPONENTS_KEY }),
  })
}

// ── Kontrak per orang ──────────────────────────────────────────────────────

export type PersonType = 'coach' | 'staff'
export type ContractKind = 'tetap' | 'paruh_waktu' | 'lepas'
export type PayrollScheme = 'CAMPURAN' | 'GAJI TETAP' | 'PER SESI' | 'PER EVENT' | 'BELUM DIATUR'

export interface PayrollContractComponent {
  code: string
  name: string
  type: ComponentType
  unit: string | null
  audience: ComponentAudience
  /** Resolved amount actually used (override or catalog default); null if gp/ks not yet set. */
  amount: number | null
  /** 'tarif bawaan' when using the catalog default, 'khusus' when overridden. */
  source: 'tarif bawaan' | 'khusus'
}

export interface PayrollContractVersion {
  id: string
  kind: ContractKind
  contract_until: string | null
  bank_name: string | null
  bank_account_holder: string | null
  /** Already masked "····1234" by the server unless the caller holds
   *  payroll.bank.read or is viewing their own contract — a single field,
   *  no separate "masked" variant (router._contract_access decides). */
  bank_account_number: string | null
  note: string | null
  effective_from: string
  scheme: PayrollScheme
  components: PayrollContractComponent[]
}

export interface PayrollContractResponse {
  person_type: PersonType
  person_id: string
  name: string
  current: PayrollContractVersion | null
  scheduled: PayrollContractVersion | null
  next_period_start: string
  /** True when this person has no contract at all yet — the first save
   *  takes effect at the CURRENT period start, not the next one. */
  is_first: boolean
}

export interface PayrollContractComponentInput {
  code: string
  /** Required (non-null, >0) for gp; optional override otherwise (null = use catalog default). */
  amount?: number | null
}

export interface PayrollContractInput {
  kind: ContractKind
  contract_until: string | null
  bank_name: string | null
  bank_account_holder: string | null
  /** Full replace like every other field here (PUT always creates a new
   *  version row) — EXCEPT this one key: omit it entirely to keep the
   *  existing stored number unchanged (the server fills it in from the
   *  latest existing version). Send `null` to explicitly clear it, or a
   *  value to replace it. Only omittable when the viewer cannot see the
   *  full number (ContractCard; contract §Frontend review fix). */
  bank_account_number?: string | null
  note: string | null
  components: PayrollContractComponentInput[]
}

function contractKey(personType: PersonType, id: string) {
  return ['payroll', 'contracts', personType, id]
}

export function usePayrollContract(personType: PersonType, id: string | null) {
  return useQuery({
    queryKey: id ? contractKey(personType, id) : ['payroll', 'contracts', personType, 'none'],
    enabled: Boolean(id),
    queryFn: async () =>
      (await apiClient.get<ApiSuccess<PayrollContractResponse>>(`/payroll/contracts/${personType}/${id}`)).data.data,
  })
}

export function useUpdatePayrollContract(personType: PersonType, id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: PayrollContractInput) =>
      (await apiClient.put<ApiSuccess<PayrollContractResponse>>(`/payroll/contracts/${personType}/${id}`, body)).data.data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: contractKey(personType, id) })
      void qc.invalidateQueries({ queryKey: ['payroll', 'contracts', 'summary'] })
      void qc.invalidateQueries({ queryKey: COMPONENTS_KEY })
    },
  })
}

/** Summary row for the Coach & pegawai list / Honor & gaji "Penerima" list. */
export interface PayrollContractSummary {
  person_id: string
  name: string
  scheme: PayrollScheme
  kind: ContractKind | null
  contract_until: string | null
}

export function usePayrollContractsSummary(personType: PersonType) {
  return useQuery({
    queryKey: ['payroll', 'contracts', 'summary', personType],
    queryFn: async () =>
      (
        await apiClient.get<ApiSuccess<PayrollContractSummary[]>>('/payroll/contracts', {
          params: { person_type: personType },
        })
      ).data.data,
  })
}

// ── Periode honor — Tahap 2 (hitung, baris manual, ajukan, setujui, slip) ──
//
// Shapes follow the contract (honor-tahap2.md §API) ahead of the real
// backend router; re-verify against hp-backend's committed
// schemas/payroll.py + api/v1/payroll/router.py before Tahap 2 ships and
// adjust here if the real field names differ.

export type PayrollRunStatus = 'draf' | 'diajukan' | 'disetujui'
/** Mirrors the run's status at the time of calc; "BELUM DIATUR" when the
 *  person has no contract yet (Owner decision 3, contract honor-tahap2.md). */
export type PayrollPersonStatus = PayrollRunStatus | 'BELUM DIATUR'

export interface PayrollKPIs {
  total: number
  honor_coach: number
  gaji_pegawai: number
  bonus: number
  potongan: number
}

export interface PayrollPersonRow {
  person_type: PersonType
  id: string
  name: string
  role: string
  scheme: PayrollScheme
  /** e.g. "6 komponen · gaji pokok, sesi, lembur" */
  component_summary: string
  total: number
  status: PayrollPersonStatus
  no_checkin_count: number
  /** Count of `menunggu` corrections for this person in this period — Tahap 3 (amber KOREKSI chip, design STP). */
  pending_corrections: number
}

export interface PayrollPeriodView {
  period: PayrollPeriod
  status: PayrollRunStatus
  kpis: PayrollKPIs
  people: PayrollPersonRow[]
  can_submit: boolean
  /** Indonesian reason why can_submit is false, e.g. "Periode belum selesai (tutup hitung 25 Des)". */
  submit_reason: string | null
  /** Set after "Kembalikan" until the run is re-submitted. */
  returned_note: string | null
}

/** Component code (gp/tj/jam/lb/ev/tr/pv/…) — look up the catalog (payroll.components) for its category/label. */
export type PayrollLineType = string

export interface PayrollSlipLine {
  type: PayrollLineType
  code: string | null
  name: string
  qty: number | null
  rate: number | null
  amount: number
  calc: string
  no_checkin: boolean
}

export type ManualLineKind = 'lembur' | 'bonus' | 'kasbon' | 'potongan' | 'komponen'

export interface PayrollManualLine {
  id: string
  kind: ManualLineKind
  /** Component code when kind === 'komponen' (pv/as/emas/perak/perunggu/pa/tr/ev). */
  code: string | null
  qty: number | null
  base_amount: number | null
  amount: number
  note: string
  calc: string
  created_at: string
}

export interface PayrollSessionRow {
  session_id: string
  date: string
  program: string
  duration_minutes: number | null
  no_checkin: boolean
}

export interface PayrollPersonDetail {
  person_type: PersonType
  id: string
  name: string
  role: string
  scheme: PayrollScheme
  status: PayrollPersonStatus
  lines: PayrollSlipLine[]
  manual_lines: PayrollManualLine[]
  total: number
  no_checkin_count: number
  sessions: PayrollSessionRow[]
  bank_name: string | null
  /** Masked unless payroll.bank.read or self (server decides, same as contract card). */
  bank_account_number: string | null
  bank_account_holder: string | null
  /** True once the run is no longer draf (frozen slip — manual lines can't change). */
  locked: boolean
  /** Corrections of this period for this person — Tahap 3 (admin KOREKSI block). */
  corrections: PayrollCorrection[]
}

export interface ManualLineInput {
  kind: ManualLineKind
  note: string
  /** Required for every kind: jam (lembur), rupiah (bonus/kasbon/potongan), or quantity (komponen). */
  qty?: number
  /** komponen only: one of pv/as/emas/perak/perunggu/pa/tr/ev. */
  code?: string
  /** komponen 'pv' only: rupiah base the percent is applied to. */
  base_amount?: number
}

export interface PayrollPeriodSummary {
  start: string
  end: string
  status: PayrollRunStatus
  total: number | null
}

function periodKey(periodStart: string) {
  return ['payroll', 'periods', periodStart]
}
function personKey(periodStart: string, personType: PersonType, id: string) {
  return ['payroll', 'periods', periodStart, 'people', personType, id]
}

export function usePayrollPeriod(periodStart: string) {
  return useQuery({
    queryKey: periodKey(periodStart),
    queryFn: async () => (await apiClient.get<ApiSuccess<PayrollPeriodView>>(`/payroll/periods/${periodStart}`)).data.data,
  })
}

export function usePayrollPeriodsList(limit = 12) {
  return useQuery({
    queryKey: ['payroll', 'periods', 'list', limit],
    queryFn: async () => (await apiClient.get<ApiSuccess<PayrollPeriodSummary[]>>('/payroll/periods', { params: { limit } })).data.data,
  })
}

export function usePayrollPersonDetail(periodStart: string, personType: PersonType, id: string | null) {
  return useQuery({
    queryKey: id ? personKey(periodStart, personType, id) : personKey(periodStart, personType, 'none'),
    enabled: Boolean(id),
    queryFn: async () =>
      (await apiClient.get<ApiSuccess<PayrollPersonDetail>>(`/payroll/periods/${periodStart}/people/${personType}/${id}`)).data.data,
  })
}

function useInvalidatePeriod(periodStart: string, personType: PersonType, id: string) {
  const qc = useQueryClient()
  return () => {
    void qc.invalidateQueries({ queryKey: periodKey(periodStart) })
    void qc.invalidateQueries({ queryKey: personKey(periodStart, personType, id) })
  }
}

export function useAddManualLine(periodStart: string, personType: PersonType, id: string) {
  const invalidate = useInvalidatePeriod(periodStart, personType, id)
  return useMutation({
    mutationFn: async (body: ManualLineInput) =>
      (
        await apiClient.post<ApiSuccess<PayrollManualLine>>(
          `/payroll/periods/${periodStart}/people/${personType}/${id}/manual-lines`,
          body,
        )
      ).data.data,
    onSuccess: invalidate,
  })
}

export function useDeleteManualLine(periodStart: string, personType: PersonType, id: string) {
  const invalidate = useInvalidatePeriod(periodStart, personType, id)
  return useMutation({
    mutationFn: async (lineId: string) =>
      (
        await apiClient.delete<ApiSuccess<null>>(
          `/payroll/periods/${periodStart}/people/${personType}/${id}/manual-lines/${lineId}`,
        )
      ).data.data,
    onSuccess: invalidate,
  })
}

export function useSubmitPeriod(periodStart: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => (await apiClient.post<ApiSuccess<PayrollPeriodView>>(`/payroll/periods/${periodStart}/submit`)).data.data,
    onSuccess: () => qc.invalidateQueries({ queryKey: periodKey(periodStart) }),
  })
}

export function useApprovePeriod(periodStart: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => (await apiClient.post<ApiSuccess<PayrollPeriodView>>(`/payroll/periods/${periodStart}/approve`)).data.data,
    onSuccess: () => qc.invalidateQueries({ queryKey: periodKey(periodStart) }),
  })
}

export function useReturnPeriod(periodStart: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (note: string) =>
      (await apiClient.post<ApiSuccess<PayrollPeriodView>>(`/payroll/periods/${periodStart}/return`, { note })).data.data,
    onSuccess: () => qc.invalidateQueries({ queryKey: periodKey(periodStart) }),
  })
}

export function payrollSlipPdfUrl(periodStart: string, personType: PersonType, id: string): string {
  return `/payroll/periods/${periodStart}/people/${personType}/${id}/slip.pdf`
}

// ── Honor saya — Tahap 3 ("Honor & pengajuan" coach/pegawai + koreksi) ────
//
// Shapes follow the contract (honor-tahap3.md §API) ahead of the real
// backend router; re-verify against hs-backend's committed
// schemas/payroll.py + api/v1/payroll/router.py before shipping and adjust
// here if the real field names differ.

export type PayrollCorrectionKind = 'tidak_tercatat' | 'durasi_salah' | 'menggantikan' | 'lainnya'
export type PayrollCorrectionStatus = 'menunggu' | 'diterima' | 'ditolak'

export interface PayrollCorrection {
  id: string
  session_id: string | null
  /** Short label for the referenced session, e.g. "12 Des · Canopus 3"; null when no session was picked. */
  session_label: string | null
  /** Honor Tahap 3: date + program of the correction's session, split out
   *  so the admin KOREKSI block can render them without re-parsing
   *  `session_label` — both null when no session was picked. */
  session_date?: string | null
  session_program?: string | null
  kind: PayrollCorrectionKind
  text: string
  status: PayrollCorrectionStatus
  admin_note: string | null
  manual_line_id: string | null
  created_at: string
  resolved_at: string | null
  /** Name of the coach/staff who raised it (server always sends it; in the self view it's always you). */
  person_name: string
}

export interface PayrollMePeriodSummary {
  start: string
  end: string
  payday: string
  status: PayrollRunStatus
  /** null when the person had no slip in that period at all (e.g. joined later). */
  total: number | null
}

export interface PayrollMeKpis {
  total: number
  /** Regular-hour + latihan bersama sessions counted in the current period. */
  sessions: number
  pending_corrections: number
}

export interface PayrollMeResponse {
  person_type: PersonType
  id: string
  name: string
  role: string
  /** Current period first, then up to 12 previous. */
  periods: PayrollMePeriodSummary[]
  kpis: PayrollMeKpis
}

export function usePayrollMe(enabled = true) {
  return useQuery({
    queryKey: ['payroll', 'me'],
    enabled,
    retry: false,
    queryFn: async () => (await apiClient.get<ApiSuccess<PayrollMeResponse>>('/payroll/me')).data.data,
  })
}

/** Same shape as the admin `PayrollPersonDetail` (period boundaries come
 *  from the matching row in `PayrollMeResponse.periods`, not duplicated
 *  here — the server's MePeriodDetailOut has no `period` field). */
export interface PayrollMePeriodDetail {
  person_type: PersonType
  id: string
  name: string
  role: string
  scheme: PayrollScheme
  status: PayrollRunStatus
  lines: PayrollSlipLine[]
  manual_lines: PayrollManualLine[]
  total: number
  no_checkin_count: number
  sessions: PayrollSessionRow[]
  corrections: PayrollCorrection[]
  bank_name: string | null
  bank_account_number: string | null
  bank_account_holder: string | null
  locked: boolean
}

function mePeriodKey(periodStart: string) {
  return ['payroll', 'me', 'periods', periodStart]
}

export function usePayrollMePeriod(periodStart: string | null) {
  return useQuery({
    queryKey: periodStart ? mePeriodKey(periodStart) : ['payroll', 'me', 'periods', 'none'],
    enabled: Boolean(periodStart),
    queryFn: async () =>
      (await apiClient.get<ApiSuccess<PayrollMePeriodDetail>>(`/payroll/me/periods/${periodStart}`)).data.data,
  })
}

export function payrollMeSlipPdfUrl(periodStart: string): string {
  return `/payroll/me/periods/${periodStart}/slip.pdf`
}

export interface CorrectionInput {
  session_id?: string | null
  kind: PayrollCorrectionKind
  text: string
}

export function useCreateCorrection(periodStart: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: CorrectionInput) =>
      (
        await apiClient.post<ApiSuccess<PayrollCorrection>>(`/payroll/me/periods/${periodStart}/corrections`, body)
      ).data.data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: mePeriodKey(periodStart) })
      void qc.invalidateQueries({ queryKey: ['payroll', 'me'] })
    },
  })
}

/** Body of accept — `line` reuses `ManualLineInput` (server's `CorrectionLineIn`
 *  subclasses `ManualLineIn` verbatim: contract "reuse add_manual_line validation"). */
export interface CorrectionAcceptInput {
  note?: string
  line?: ManualLineInput | null
}

function useInvalidateCorrections(periodStart: string, personType: PersonType, id: string) {
  const qc = useQueryClient()
  return () => {
    void qc.invalidateQueries({ queryKey: periodKey(periodStart) })
    void qc.invalidateQueries({ queryKey: personKey(periodStart, personType, id) })
  }
}

export function useAcceptCorrection(periodStart: string, personType: PersonType, id: string) {
  const invalidate = useInvalidateCorrections(periodStart, personType, id)
  return useMutation({
    mutationFn: async ({ correctionId, ...body }: CorrectionAcceptInput & { correctionId: string }) =>
      (
        await apiClient.post<ApiSuccess<PayrollCorrection>>(
          `/payroll/periods/${periodStart}/corrections/${correctionId}/accept`,
          body,
        )
      ).data.data,
    onSuccess: invalidate,
  })
}

export function useRejectCorrection(periodStart: string, personType: PersonType, id: string) {
  const invalidate = useInvalidateCorrections(periodStart, personType, id)
  return useMutation({
    mutationFn: async ({ correctionId, note }: { correctionId: string; note: string }) =>
      (
        await apiClient.post<ApiSuccess<PayrollCorrection>>(
          `/payroll/periods/${periodStart}/corrections/${correctionId}/reject`,
          { note },
        )
      ).data.data,
    onSuccess: invalidate,
  })
}
