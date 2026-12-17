import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/client'
import type { ApiSuccess } from '@/shared/api/types'

export type PlanStatus = 'draft' | 'published'

export interface PlanItem {
  material_id: string
  minutes: number
}

export interface PlanSession {
  date: string
  /** "HH:MM:SS" */
  start_time: string
  end_time: string
  venue_id: string | null
  coach_ids: string[]
  items: PlanItem[]
}

export interface Plan {
  id: string
  class_level_id: string
  program_id: string
  /** First day of the month, ISO. */
  month: string
  discipline_id: string | null
  status: PlanStatus
  published_at: string | null
  updated_at: string
  sessions: (PlanSession & { id: string })[]
}

export interface PlanSummary {
  id: string
  class_level_id: string
  program_id: string
  month: string
  discipline_id: string | null
  status: PlanStatus
  sessions_total: number
  sessions_filled: number
  updated_at: string
}

export type SlotSession = Pick<PlanSession, 'date' | 'start_time' | 'end_time' | 'venue_id'>

const ROOT = ['training', 'plans']

export function usePlans(month: string) {
  return useQuery({
    queryKey: [...ROOT, 'list', month],
    queryFn: async () =>
      (await apiClient.get<ApiSuccess<PlanSummary[]>>('/training/plans', { params: { month } })).data.data,
  })
}

export function usePlanPreview(levelId: string | null, programId: string | null, month: string) {
  return useQuery({
    queryKey: [...ROOT, 'preview', levelId, programId, month],
    enabled: !!levelId && !!programId,
    queryFn: async () =>
      (
        await apiClient.get<ApiSuccess<SlotSession[]>>('/training/plans/preview', {
          params: { class_level_id: levelId, program_id: programId, month },
        })
      ).data.data,
  })
}

export function usePlan(id: string | null) {
  return useQuery({
    queryKey: [...ROOT, 'one', id],
    enabled: !!id,
    queryFn: async () => (await apiClient.get<ApiSuccess<Plan>>(`/training/plans/${id}`)).data.data,
  })
}

function useStore() {
  const qc = useQueryClient()
  return (plan: Plan) => {
    qc.setQueryData([...ROOT, 'one', plan.id], plan)
    void qc.invalidateQueries({ queryKey: [...ROOT, 'list'] })
  }
}

export function useCreatePlan() {
  const store = useStore()
  return useMutation({
    mutationFn: async (body: { class_level_id: string; program_id: string; month: string; discipline_id: string | null }) =>
      (await apiClient.post<ApiSuccess<Plan>>('/training/plans', body)).data.data,
    onSuccess: store,
  })
}

export function useSavePlan() {
  const store = useStore()
  return useMutation({
    mutationFn: async ({ id, ...body }: { id: string; discipline_id: string | null; sessions: PlanSession[] }) =>
      (await apiClient.put<ApiSuccess<Plan>>(`/training/plans/${id}`, body)).data.data,
    onSuccess: store,
  })
}

export function usePublishPlan() {
  const store = useStore()
  return useMutation({
    mutationFn: async (id: string) => (await apiClient.post<ApiSuccess<Plan>>(`/training/plans/${id}/publish`)).data.data,
    onSuccess: store,
  })
}
