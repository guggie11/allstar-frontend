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
