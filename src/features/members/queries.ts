import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/client'
import type { ApiSuccess } from '@/shared/api/types'
import type { MemberInvoiceStatus } from '@/features/finance/queries'

/** Anggota (Kelas + Anggota kontrak §Anggota). Shapes match the real backend
 *  (src/app/schemas/members.py, src/app/api/v1/members/{router,service}.py,
 *  worktree ka-backend commits a410708..4dbfa43) field by field. Tahap 1:
 *  no Hadir/Iuran/Pesan data yet — the UI shows "Belum tersedia" instead of
 *  inventing numbers. */

export type MemberStatus = 'active' | 'cuti' | 'nonaktif'
export type MemberSort = 'name' | '-name' | 'since' | '-since'

export interface MemberLevelRef {
  id: string
  name: string
  alias: string | null
}
export interface MemberProgramRef {
  id: string
  name: string
}
export interface MemberCoachRef {
  id: string
  name: string
}

export interface MemberListItem {
  id: string
  reg_no: string | null
  name: string
  age: number
  sex: 'L' | 'P'
  is_self: boolean
  parent_name: string | null
  phone: string | null
  level: MemberLevelRef | null
  program: MemberProgramRef | null
  coach: MemberCoachRef | null
  status: MemberStatus
  since: string
  /** Hadir% over the last 3 months (contract anggota-hadir.md), computed by
   *  the backend even for nonaktif members — this file is the one that
   *  decides to show "—" for nonaktif/null, not the backend. */
  attendance_pct: number | null
  /** Status iuran bulan berjalan (kontrak kelola-iuran.md §Frontend):
   *  "lunas"/"belum"/"terlambat"/"dispensasi" (cuti → chip DIBEKUKAN) or
   *  "none" when there is no invoice yet (billing starts Feb 2027). */
  invoice_status: MemberInvoiceStatus
}

export interface MemberListResponse {
  items: MemberListItem[]
  total: number
  page: number
  page_size: number
}

export interface MemberEvent {
  id: string
  kind: 'status' | 'level' | 'program' | 'coach'
  from_value: string | null
  to_value: string | null
  /** Human text (level/program/coach name, or the Indonesian status word)
   *  resolved server-side (bdceeac) — render these, not the raw ids/status
   *  in from_value/to_value. */
  from_label: string | null
  to_label: string | null
  reason: string | null
  by_user_name: string | null
  at: string
}

export interface FamilyAccount {
  user_id: string
  name: string
  relation: string | null
  phone: string
  is_owner: boolean
}

export interface MemberDetail {
  id: string
  reg_no: string | null
  name: string
  birth_date: string
  age: number
  sex: 'L' | 'P'
  is_self: boolean
  status: MemberStatus
  level: MemberLevelRef | null
  program: MemberProgramRef | null
  coach: MemberCoachRef | null
  coach_options: MemberCoachRef[]
  parent_name: string | null
  phone: string | null
  family_accounts: FamilyAccount[]
  since: string
  cuti_note: string | null
  nonaktif_reason: string | null
  history: MemberEvent[]
  /** Hadir% over the last 3 months (contract anggota-hadir.md); null when
   *  there is no countable (sent) session yet. Computed for nonaktif too —
   *  the UI shows "—" for nonaktif/null, not the backend. */
  attendance_pct: number | null
  /** Status iuran bulan berjalan (kontrak kelola-iuran.md). */
  invoice_status: MemberInvoiceStatus
}

export interface MemberFilters {
  status?: MemberStatus
  /** `GET /members?issue=` (ee9847b, c13e588): one kind, overrides `status`
   *  server-side, same values as summary().issues[].kind — plus `"any"`,
   *  the union of all four, paginated/sorted like the normal list. 422 on
   *  an unknown value. */
  issue?: MemberIssueParam
  level_id?: string
  program_id?: string
  coach_id?: string
  search?: string
  sort?: MemberSort
  page?: number
  page_size?: number
}

export interface MemberLevelSummary {
  id: string
  name: string
  alias: string | null
  capacity: number | null
  member_count: number
}
export interface MemberProgramSummary {
  id: string
  name: string
  member_count: number
}
export interface MemberIssue {
  /** One row of the "Perlu tindakan" summary. `count` is LEVELS for
   *  kind="over_capacity" (how many levels are over capacity), not
   *  members — `GET /members?issue=over_capacity` lists every MEMBER of
   *  those levels, so its `total` is usually a bigger number (c13e588). */
  kind: 'no_level' | 'no_program' | 'over_capacity' | 'cuti'
  label: string
  count: number
}
export type MemberIssueKind = MemberIssue['kind']
/** `?issue=` also accepts `"any"`: the union of all four (c13e588),
 *  paginated/sorted like the normal list — no matching summary row. */
export type MemberIssueParam = MemberIssueKind | 'any'
/** The 4 real issue kinds (summary rows); used to render the chip picker. */
export const ISSUE_KINDS: MemberIssueKind[] = ['no_level', 'no_program', 'over_capacity', 'cuti']

export interface MemberSummary {
  active: number
  cuti: number
  nonaktif: number
  total: number
  new_this_month: number
  per_level: MemberLevelSummary[]
  per_program: MemberProgramSummary[]
  issues: MemberIssue[]
  /** KPI number for "Perlu tindakan" (bdceeac): distinct members matched
   *  by `?issue=any`, NOT a sum of issues[].count — that double-counts a
   *  member matching more than one kind, and over_capacity's count there
   *  is LEVELS, not members. */
  needs_action_members: number
}

const KEY = ['members']

function qs(filters: MemberFilters): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  // issue overrides status server-side too (ee9847b); mirrored here so the
  // query key / cache entry reflects what the server actually applied.
  if (filters.issue) out.issue = filters.issue
  else if (filters.status) out.status = filters.status
  if (filters.level_id) out.level_id = filters.level_id
  if (filters.program_id) out.program_id = filters.program_id
  if (filters.coach_id) out.coach_id = filters.coach_id
  if (filters.search) out.search = filters.search
  out.sort = filters.sort ?? 'name'
  out.page = filters.page ?? 1
  out.page_size = filters.page_size ?? 20
  return out
}

/**
 * "Perlu tindakan" tanpa satu jenis masalah dipilih: `GET /members?issue=any`
 * (c13e588) adalah UNION keempat jenis, dipaginasi/diurutkan seperti daftar
 * biasa — satu permintaan, bukan 4 digabung di klien lagi.
 */
export function useMembers(filters: MemberFilters, enabled = true) {
  return useQuery({
    queryKey: [...KEY, 'list', filters],
    enabled,
    queryFn: async () =>
      (await apiClient.get<ApiSuccess<MemberListResponse>>('/members', { params: qs(filters) })).data.data,
    placeholderData: (prev) => prev,
  })
}

export function useMemberSummary() {
  return useQuery({
    queryKey: [...KEY, 'summary'],
    queryFn: async () => (await apiClient.get<ApiSuccess<MemberSummary>>('/members/summary')).data.data,
  })
}

export function useMember(id: string | null) {
  return useQuery({
    queryKey: [...KEY, 'detail', id],
    enabled: Boolean(id),
    queryFn: async () => (await apiClient.get<ApiSuccess<MemberDetail>>(`/members/${id}`)).data.data,
  })
}

function useInvalidate() {
  const qc = useQueryClient()
  // Moving/changing status/bulk-moving members changes a level's isi kelas
  // (member_count) shown on Kelola pelatihan — refresh ['training'] too
  // (same pattern as features/coaches/queries.ts useInvalidate, FE review M1).
  return () => {
    qc.invalidateQueries({ queryKey: KEY })
    qc.invalidateQueries({ queryKey: ['training'] })
  }
}

/** PATCH /members/:id/move body (schemas.members.MemberMoveIn). Omitted =
 *  untouched; `level_id: null` clears the level (and the coach with it).
 *  `reason` is required by the backend when level_id changes. */
export interface MoveMemberBody {
  id: string
  level_id?: string | null
  program_id?: string | null
  coach_profile_id?: string | null
  reason?: string
}

export function useMoveMember() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async ({ id, ...body }: MoveMemberBody) =>
      (await apiClient.patch<ApiSuccess<MemberDetail>>(`/members/${id}/move`, body)).data.data,
    onSuccess: invalidate,
  })
}

/** POST /members/bulk-move body (schemas.members.BulkMoveIn). */
export interface BulkMoveBody {
  athlete_ids: string[]
  program_id: string
}
export interface BulkMoveSkip {
  athlete_id: string
  code: string
  message: string
}
export interface BulkMoveResult {
  moved: number
  skipped: BulkMoveSkip[]
}

export function useBulkMoveProgram() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (body: BulkMoveBody) =>
      (await apiClient.post<ApiSuccess<BulkMoveResult>>('/members/bulk-move', body)).data.data,
    onSuccess: invalidate,
  })
}

/** POST /members/:id/status body (schemas.members.MemberStatusIn). No time
 *  limit on cuti (owner decision): no `cuti_months`, no end date in the UI. */
export interface ChangeStatusBody {
  id: string
  status: MemberStatus
  reason?: string
}

export function useChangeMemberStatus() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async ({ id, ...body }: ChangeStatusBody) =>
      (await apiClient.post<ApiSuccess<MemberDetail>>(`/members/${id}/status`, body)).data.data,
    onSuccess: invalidate,
  })
}
