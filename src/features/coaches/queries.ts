import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/client'
import type { ApiSuccess } from '@/shared/api/types'

export type CoachPosition = 'head_coach' | 'coach' | 'assistant'
export type CoachStatus = 'active' | 'leave' | 'inactive'

export interface Certification {
  id: string
  name: string
  /** ISO date; null = does not expire. */
  valid_until: string | null
}

export interface CoachProfile {
  id: string
  user_id: string
  name: string
  email: string
  avatar: string | null
  /** "pending" until the invitation is accepted. */
  account_status: string
  /** True once the underlying account has been soft-deleted (Pengguna & akses). */
  account_deleted: boolean
  position: CoachPosition
  status: CoachStatus
  specialization: string | null
  phone: string | null
  experience: string | null
  bio: string | null
  joined_year: number | null
  is_public: boolean
  public_order: number
  discipline_ids: string[]
  program_ids: string[]
  /** Class levels this coach leads. */
  level_ids: string[]
  /** Class levels this assistant supports; only meaningful when position = 'assistant'. */
  assisted_level_ids: string[]
  certifications: Certification[]
  note: string | null
}

export interface CoachInput {
  name?: string
  position?: CoachPosition
  status?: CoachStatus
  specialization?: string | null
  phone?: string | null
  experience?: string | null
  bio?: string | null
  is_public?: boolean
  discipline_ids?: string[]
  program_ids?: string[]
  level_ids?: string[]
  assisted_level_ids?: string[]
  note?: string | null
}

export interface CoachCreated {
  coach: CoachProfile
  invite_sent: boolean
  /** Only when the email could not be sent. */
  invite_link: string | null
}

const PATH = '/training/coach-profiles'
const KEY = ['training', 'coach-profiles']

function useInvalidate() {
  const qc = useQueryClient()
  // Levels change lead coach too: refresh everything under /training.
  return () => qc.invalidateQueries({ queryKey: ['training'] })
}

export function useCoachProfiles() {
  return useQuery({
    queryKey: KEY,
    queryFn: async () => (await apiClient.get<ApiSuccess<CoachProfile[]>>(PATH)).data.data,
  })
}

export function useCreateCoach() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (body: CoachInput & { name: string; email: string }) =>
      (await apiClient.post<ApiSuccess<CoachCreated>>(PATH, body)).data.data,
    onSuccess: invalidate,
  })
}

export function useUpdateCoach() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async ({ id, ...body }: CoachInput & { id: string }) =>
      (await apiClient.patch<ApiSuccess<CoachProfile>>(`${PATH}/${id}`, body)).data.data,
    onSuccess: invalidate,
  })
}

export function useDeleteCoach() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`${PATH}/${id}`)
    },
    onSuccess: invalidate,
  })
}

export function useAddCertification() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async ({ id, ...body }: { id: string; name: string; valid_until: string | null }) =>
      (await apiClient.post<ApiSuccess<CoachProfile>>(`${PATH}/${id}/certifications`, body)).data.data,
    onSuccess: invalidate,
  })
}

export function useRemoveCertification() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async ({ id, certId }: { id: string; certId: string }) =>
      (await apiClient.delete<ApiSuccess<CoachProfile>>(`${PATH}/${id}/certifications/${certId}`)).data.data,
    onSuccess: invalidate,
  })
}

/** Landing-page order of the public coaches, saved in one request. */
export function useSetPublicOrder() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (coachIds: string[]) =>
      (await apiClient.put<ApiSuccess<CoachProfile[]>>(`${PATH}/public-order`, { coach_ids: coachIds })).data.data,
    onSettled: invalidate,
  })
}
