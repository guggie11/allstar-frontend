import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/client'
import type { ApiSuccess } from '@/shared/api/types'
import type {
  AthleteContact,
  ConsentKind,
  ContactPayload,
  FamilyAthleteDetail,
  FamilyAthleteListItem,
  FamilyMembersOut,
  GearPayload,
  GeneralPayload,
  HealthPayload,
  InjuryPayload,
  SchoolPayload,
  SectionKey,
  SendInvitationPayload,
} from './types'

function invalidateMembers(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: ['family', 'members'] })
}

// GET /family/members — keluarga-wide (tidak per anak): akun ayah/ibu yang
// terhubung + undangan menunggu (bila ada).
export function useFamilyMembers() {
  return useQuery({
    queryKey: ['family', 'members'],
    queryFn: async () => {
      const res = await apiClient.get<ApiSuccess<FamilyMembersOut>>('/family/members')
      return res.data.data
    },
  })
}

// POST /family/invitations {email}
export function useSendInvitation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: SendInvitationPayload) => {
      const res = await apiClient.post<ApiSuccess<null>>('/family/invitations', payload)
      return res.data
    },
    onSuccess: () => invalidateMembers(queryClient),
  })
}

// POST /family/invitations/{id}/resend
export function useResendInvitation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await apiClient.post<ApiSuccess<null>>(`/family/invitations/${id}/resend`)
      return res.data
    },
    onSuccess: () => invalidateMembers(queryClient),
  })
}

// DELETE /family/invitations/{id}
export function useCancelInvitation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`/family/invitations/${id}`)
    },
    onSuccess: () => invalidateMembers(queryClient),
  })
}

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
