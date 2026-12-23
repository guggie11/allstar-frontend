import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/client'
import type { ApiSuccess } from '@/shared/api/types'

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
}

export interface MemberFilters {
  status?: MemberStatus
  /** `GET /members?issue=` (ee9847b): overrides `status` server-side, same
   *  kind values as summary().issues[].kind. 422 on an unknown value. */
  issue?: MemberIssueKind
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
  kind: 'no_level' | 'no_program' | 'over_capacity' | 'cuti'
  label: string
  count: number
}
export type MemberIssueKind = MemberIssue['kind']
/** Same 4 values the backend accepts for `GET /members?issue=` (ee9847b). */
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

export function useMembers(filters: MemberFilters, enabled = true) {
  return useQuery({
    queryKey: [...KEY, 'list', filters],
    enabled,
    queryFn: async () =>
      (await apiClient.get<ApiSuccess<MemberListResponse>>('/members', { params: qs(filters) })).data.data,
    placeholderData: (prev) => prev,
  })
}

/**
 * "Perlu tindakan" tanpa satu jenis masalah dipilih: desain (tabDefs
 * 'tindakan' di AnggotaManagement.dc.html) menampilkan SATU daftar gabungan
 * dari keempat jenis (`issuesOf(m).length > 0`). Backend hanya memfilter
 * satu `issue` per permintaan (ee9847b), jadi di sini FE meminta keempat
 * jenis sekaligus dan menggabungkan hasilnya di klien (dedupe by id).
 * Trade-off yang disengaja: daftar gabungan ini TIDAK dipaginasi lewat
 * backend (diambil sampai 100 per jenis sekali jalan) — dilaporkan ke
 * owner/builder sebagai keterbatasan Tahap 1 untuk klub besar.
 */
export function useMembersByEachIssue(
  enabled: boolean,
  base: Pick<MemberFilters, 'level_id' | 'program_id' | 'search'>,
) {
  return useQueries({
    queries: ISSUE_KINDS.map((issue) => ({
      queryKey: [...KEY, 'list', 'by-issue', issue, base],
      enabled,
      queryFn: async () =>
        (
          await apiClient.get<ApiSuccess<MemberListResponse>>('/members', {
            params: qs({ ...base, issue, page: 1, page_size: 100 }),
          })
        ).data.data,
    })),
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
  return () => qc.invalidateQueries({ queryKey: KEY })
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
