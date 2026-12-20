import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/client'
import type { ApiSuccess } from '@/shared/api/types'
import type {
  Coach,
  RegistrationDetail,
  RegistrationListData,
  ReviewChecks,
  StageFilter,
  TrialSlot,
} from './types'

const BASE = '/admin/registrations'

// GET /admin/registrations/
export function useRegistrationList(stage: StageFilter, q: string, enabled = true) {
  return useQuery({
    queryKey: ['admin-registrations', 'list', stage, q],
    queryFn: async () => {
      const res = await apiClient.get<ApiSuccess<RegistrationListData>>(`${BASE}/`, {
        params: { stage, q: q || undefined, per_page: 50 },
      })
      return res.data.data
    },
    enabled,
    placeholderData: (prev) => prev,
  })
}

// GET /admin/registrations/{id}
export function useRegistrationDetail(id: string | null) {
  return useQuery({
    queryKey: ['admin-registrations', 'detail', id],
    queryFn: async () => {
      const res = await apiClient.get<ApiSuccess<RegistrationDetail>>(`${BASE}/${id}`)
      return res.data.data
    },
    enabled: Boolean(id),
  })
}

function invalidate(queryClient: ReturnType<typeof useQueryClient>, id: string) {
  void queryClient.invalidateQueries({ queryKey: ['admin-registrations', 'detail', id] })
  void queryClient.invalidateQueries({ queryKey: ['admin-registrations', 'list'] })
}

// PUT /admin/registrations/{id}/checks
export function useUpdateChecks(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: ReviewChecks) => {
      const res = await apiClient.put<ApiSuccess<RegistrationDetail>>(`${BASE}/${id}/checks`, payload)
      return res.data.data
    },
    onSuccess: () => invalidate(queryClient, id),
  })
}

// GET /admin/registrations/trial-slots?athlete_id=
export function useTrialSlots(athleteId: string | null) {
  return useQuery({
    queryKey: ['admin-registrations', 'trial-slots', athleteId],
    queryFn: async () => {
      const res = await apiClient.get<ApiSuccess<TrialSlot[]>>(`${BASE}/trial-slots`, {
        params: { athlete_id: athleteId },
      })
      return res.data.data
    },
    enabled: Boolean(athleteId),
  })
}

// PUT /admin/registrations/trial-slots/capacity
export function useUpdateCapacity(athleteId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { program_slot_id: string; date: string; capacity: number }) => {
      const res = await apiClient.put<ApiSuccess<TrialSlot>>(`${BASE}/trial-slots/capacity`, payload)
      return res.data.data
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-registrations', 'trial-slots', athleteId] })
    },
  })
}

// POST /admin/registrations/{id}/schedule
export function useScheduleTrial(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { program_slot_id: string; date: string; coach_id: string; contacted: boolean }) => {
      const res = await apiClient.post<ApiSuccess<RegistrationDetail>>(`${BASE}/${id}/schedule`, payload)
      return res.data.data
    },
    onSuccess: () => invalidate(queryClient, id),
  })
}

// PATCH /admin/registrations/{id}/trial
export function useUpdateTrialContact(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { contacted: boolean }) => {
      const res = await apiClient.patch<ApiSuccess<RegistrationDetail>>(`${BASE}/${id}/trial`, payload)
      return res.data.data
    },
    onSuccess: () => invalidate(queryClient, id),
  })
}

// POST /admin/registrations/{id}/attendance
export function useRecordAttendance(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { attended: boolean }) => {
      const res = await apiClient.post<ApiSuccess<RegistrationDetail>>(`${BASE}/${id}/attendance`, payload)
      return res.data.data
    },
    onSuccess: () => invalidate(queryClient, id),
  })
}

// POST /admin/registrations/{id}/reject
export function useRejectRegistration(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { reason: string; note: string | null }) => {
      const res = await apiClient.post<ApiSuccess<RegistrationDetail>>(`${BASE}/${id}/reject`, payload)
      return res.data.data
    },
    onSuccess: () => invalidate(queryClient, id),
  })
}

// GET /admin/registrations/coaches
export function useReviewCoaches() {
  return useQuery({
    queryKey: ['admin-registrations', 'coaches'],
    queryFn: async () => {
      const res = await apiClient.get<ApiSuccess<Coach[]>>(`${BASE}/coaches`)
      return res.data.data
    },
  })
}
