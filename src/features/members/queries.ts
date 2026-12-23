import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/client'
import type { ApiSuccess } from '@/shared/api/types'

/** Anggota (Kelas + Anggota kontrak §Anggota). Tahap 1: no Hadir/Iuran/Pesan
 *  data yet — those fields are intentionally absent from this contract, the
 *  UI shows "Belum tersedia" instead of inventing numbers. */

export type MemberStatus = 'active' | 'cuti' | 'nonaktif'

export interface Ref {
  id: string
  name: string
}

export interface MemberListItem {
  id: string
  member_no: string
  name: string
  age: number
  parent_name: string | null
  level: Ref | null
  program: Ref | null
  coach: Ref | null
  status: MemberStatus
  since: string | null
}

export interface MemberEvent {
  id: string
  /** e.g. "status", "level", "program", "coach". */
  kind: string
  from_value: string | null
  to_value: string | null
  reason: string | null
  by_user_name: string
  at: string
}

export interface MemberDetail extends MemberListItem {
  phone: string | null
  /** Existing family-account data (read-only here; managed under Keluarga). */
  family: {
    parent_name: string | null
    phone: string | null
    siblings: string[]
    accounts_note: string
  }
  events: MemberEvent[]
}

export interface MemberFilters {
  status?: MemberStatus | 'tindakan' | 'semua'
  level_id?: string
  program_id?: string
  coach_id?: string
  q?: string
  page?: number
  page_size?: number
}

export interface MemberListResponse {
  items: MemberListItem[]
  total: number
  page: number
  page_size: number
}

export interface MemberLevelSummary {
  level_id: string
  level_name: string
  capacity: number | null
  active: number
  cuti: number
}

export interface MemberProgramSummary {
  program_id: string
  program_name: string
  active: number
}

export interface MemberSummary {
  total: number
  active: number
  cuti: number
  nonaktif: number
  new_this_month: number
  assessment_done: number
  assessment_total: number
  by_level: MemberLevelSummary[]
  by_program: MemberProgramSummary[]
  issues: {
    no_level: number
    no_program: number
    over_capacity: number
    cuti: number
  }
}

const KEY = ['members']

function qs(filters: MemberFilters): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  if (filters.status && filters.status !== 'semua') out.status = filters.status
  if (filters.level_id) out.level_id = filters.level_id
  if (filters.program_id) out.program_id = filters.program_id
  if (filters.coach_id) out.coach_id = filters.coach_id
  if (filters.q) out.q = filters.q
  out.page = filters.page ?? 1
  out.page_size = filters.page_size ?? 12
  return out
}

export function useMembers(filters: MemberFilters) {
  return useQuery({
    queryKey: [...KEY, 'list', filters],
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
  return () => qc.invalidateQueries({ queryKey: KEY })
}

export interface MoveMemberBody {
  id: string
  level_id?: string
  program_id?: string
  coach_id?: string | null
  /** Required when level_id changes without a level test (kontrak §Anggota). */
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

export interface BulkMoveBody {
  ids: string[]
  program_id: string
}

export function useBulkMoveProgram() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (body: BulkMoveBody) =>
      (await apiClient.post<ApiSuccess<{ moved: number }>>('/members/bulk-move-program', body)).data.data,
    onSuccess: invalidate,
  })
}

export interface ChangeStatusBody {
  id: string
  status: MemberStatus
  /** Required for cuti/nonaktif (kontrak §3: reason wajib). */
  reason?: string
  cuti_months?: number
}

export function useChangeMemberStatus() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async ({ id, ...body }: ChangeStatusBody) =>
      (await apiClient.post<ApiSuccess<MemberDetail>>(`/members/${id}/status`, body)).data.data,
    onSuccess: invalidate,
  })
}
