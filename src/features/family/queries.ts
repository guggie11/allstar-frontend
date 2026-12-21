import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/client'
import type { ApiSuccess } from '@/shared/api/types'
import type {
  AthleteContact,
  ConsentKind,
  ContactPayload,
  FamilyAthleteDetail,
  FamilyAthleteListItem,
  GearPayload,
  GeneralPayload,
  HealthPayload,
  InjuryPayload,
  SchoolPayload,
  SectionKey,
} from './types'

// GET /family/athletes — anak milik akun (non-draft), untuk pemilih anak.
export function useFamilyAthletes() {
  return useQuery({
    queryKey: ['family', 'athletes'],
    queryFn: async () => {
      const res = await apiClient.get<ApiSuccess<FamilyAthleteListItem[]>>('/family/athletes')
      return res.data.data
    },
  })
}

// GET /family/athletes/{id} — profil lengkap untuk satu anak.
export function useFamilyAthlete(id: string | undefined) {
  return useQuery({
    queryKey: ['family', 'athlete', id],
    queryFn: async () => {
      const res = await apiClient.get<ApiSuccess<FamilyAthleteDetail>>(`/family/athletes/${id}`)
      return res.data.data
    },
    enabled: !!id,
  })
}

type SectionPayloadOf<S extends SectionKey> = S extends 'general'
  ? GeneralPayload
  : S extends 'school'
    ? SchoolPayload
    : S extends 'health'
      ? HealthPayload
      : GearPayload

function invalidateAthlete(queryClient: ReturnType<typeof useQueryClient>, id: string) {
  void queryClient.invalidateQueries({ queryKey: ['family', 'athlete', id] })
  void queryClient.invalidateQueries({ queryKey: ['family', 'athletes'] })
}

// PUT /family/athletes/{id}/sections/{section}
export function useUpdateSection<S extends SectionKey>(athleteId: string, section: S) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: SectionPayloadOf<S>) => {
      const res = await apiClient.put<ApiSuccess<FamilyAthleteDetail>>(
        `/family/athletes/${athleteId}/sections/${section}`,
        payload,
      )
      return res.data.data
    },
    onSuccess: () => invalidateAthlete(queryClient, athleteId),
  })
}

// POST /family/athletes/{id}/contacts
export function useAddContact(athleteId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: ContactPayload) => {
      const res = await apiClient.post<ApiSuccess<AthleteContact>>(`/family/athletes/${athleteId}/contacts`, payload)
      return res.data.data
    },
    onSuccess: () => invalidateAthlete(queryClient, athleteId),
  })
}

// PUT /family/athletes/{id}/contacts/{cid}
export function useUpdateContact(athleteId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: ContactPayload }) => {
      const res = await apiClient.put<ApiSuccess<AthleteContact>>(`/family/athletes/${athleteId}/contacts/${id}`, payload)
      return res.data.data
    },
    onSuccess: () => invalidateAthlete(queryClient, athleteId),
  })
}

// DELETE /family/athletes/{id}/contacts/{cid}
export function useDeleteContact(athleteId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`/family/athletes/${athleteId}/contacts/${id}`)
    },
    onSuccess: () => invalidateAthlete(queryClient, athleteId),
  })
}

// POST /family/athletes/{id}/injuries
export function useReportInjury(athleteId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: InjuryPayload) => {
      const res = await apiClient.post<ApiSuccess<FamilyAthleteDetail>>(`/family/athletes/${athleteId}/injuries`, payload)
      return res.data.data
    },
    onSuccess: () => invalidateAthlete(queryClient, athleteId),
  })
}

// PUT /family/athletes/{id}/consents
export function useSetConsent(athleteId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { kind: ConsentKind; granted: boolean }) => {
      const res = await apiClient.put<ApiSuccess<FamilyAthleteDetail>>(`/family/athletes/${athleteId}/consents`, payload)
      return res.data.data
    },
    onSuccess: () => invalidateAthlete(queryClient, athleteId),
  })
}
