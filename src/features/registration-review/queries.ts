import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import { apiClient } from '@/shared/api/client'
import type { ApiErrorBody, ApiSuccess } from '@/shared/api/types'
import type {
  AssessmentMaterial,
  AssessmentPayload,
  Coach,
  CapacityPayload,
  CreateTrialSlotPayload,
  DecisionPayload,
  LevelRef,
  RegistrationDetail,
  RegistrationListData,
  ReviewChecks,
  SchedulePayload,
  StageFilter,
  TrialSlot,
  Venue,
} from './types'

const BASE = '/admin/registrations'

/** Kode error server (lihat registration.py) yang berarti "state sudah
 * berubah di server" — refetch detail supaya UI tidak menampilkan form basi. */
function apiCode(err: unknown): string | undefined {
  if (axios.isAxiosError(err)) {
    const body = err.response?.data as ApiErrorBody | undefined
    return body?.error?.code
  }
  return undefined
}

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
    mutationFn: async (payload: CapacityPayload) => {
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
    mutationFn: async (payload: SchedulePayload) => {
      const res = await apiClient.post<ApiSuccess<RegistrationDetail>>(`${BASE}/${id}/schedule`, payload)
      return res.data.data
    },
    onSuccess: () => invalidate(queryClient, id),
  })
}

// GET /admin/registrations/venues
export function useVenues() {
  return useQuery({
    queryKey: ['admin-registrations', 'venues'],
    queryFn: async () => {
      const res = await apiClient.get<ApiSuccess<Venue[]>>(`${BASE}/venues`)
      return res.data.data
    },
  })
}

// POST /admin/registrations/trial-sessions — bikin slot sesi coba khusus (semua program).
export function useCreateTrialSlot(athleteId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: CreateTrialSlotPayload) => {
      const res = await apiClient.post<ApiSuccess<TrialSlot>>(`${BASE}/trial-sessions`, payload)
      return res.data.data
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-registrations', 'trial-slots', athleteId] })
    },
  })
}

// DELETE /admin/registrations/trial-sessions/{id} — hanya slot khusus & booked = 0.
export function useDeleteTrialSlot(athleteId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (trialSessionId: string) => {
      await apiClient.delete(`${BASE}/trial-sessions/${trialSessionId}`)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-registrations', 'trial-slots', athleteId] })
    },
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

// DELETE /admin/registrations/families/{owner_id}/members/{user_id} —
// cabut akses akun ayah/ibu tertaut (bukan pemilik; akun pemilik → 409
// CANNOT_REVOKE_OWNER, tombol tidak pernah ditampilkan untuknya).
export function useRevokeFamilyMember(id: string, ownerId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (userId: string) => {
      await apiClient.delete(`/admin/registrations/families/${ownerId}/members/${userId}`)
    },
    onSuccess: () => invalidate(queryClient, id),
  })
}

// ---- Tahap B: asesmen, penempatan & keputusan, laporan ----------------

// GET /admin/registrations/assessment-materials — kurikulum Teknik + Trik
// aktif saja, terurut tier.order, top, subcategory, material.
export function useAssessmentMaterials() {
  return useQuery({
    queryKey: ['admin-registrations', 'assessment-materials'],
    queryFn: async () => {
      const res = await apiClient.get<ApiSuccess<AssessmentMaterial[]>>(`${BASE}/assessment-materials`)
      return res.data.data
    },
    staleTime: 5 * 60 * 1000,
  })
}

// GET /admin/registrations/levels — level kelas aktif, terurut order_index.
export function useAdminLevels() {
  return useQuery({
    queryKey: ['admin-registrations', 'levels'],
    queryFn: async () => {
      const res = await apiClient.get<ApiSuccess<LevelRef[]>>(`${BASE}/levels`)
      return res.data.data
    },
    staleTime: 5 * 60 * 1000,
  })
}

// PUT /admin/registrations/{id}/assessment — upsert (replace skor).
export function useSaveAssessment(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: AssessmentPayload) => {
      const res = await apiClient.put<ApiSuccess<RegistrationDetail>>(`${BASE}/${id}/assessment`, payload)
      return res.data.data
    },
    onSuccess: () => invalidate(queryClient, id),
    // REGISTRATION_STAGE_INVALID: stage sudah berubah di server sejak form
    // "Ubah asesmen" dibuka (mis. admin lain sudah menyimpan keputusan) —
    // muat ulang detail supaya UI balik ke tahap sebenarnya, bukan form
    // asesmen basi. ALREADY_DECIDED juga ditangani sama kalau backend
    // suatu saat mengirim kode itu untuk PUT /assessment.
    onError: (err) => {
      const code = apiCode(err)
      if (code === 'REGISTRATION_STAGE_INVALID' || code === 'ALREADY_DECIDED') invalidate(queryClient, id)
    },
  })
}

// POST /admin/registrations/{id}/decision
export function useSaveDecision(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: DecisionPayload) => {
      const res = await apiClient.post<ApiSuccess<RegistrationDetail>>(`${BASE}/${id}/decision`, payload)
      return res.data.data
    },
    onSuccess: () => invalidate(queryClient, id),
    // ALREADY_DECIDED: admin lain sudah menyimpan keputusan duluan — muat
    // ulang detail supaya form tidak lagi menampilkan tahap "keputusan" basi.
    onError: (err) => {
      if (apiCode(err) === 'ALREADY_DECIDED') invalidate(queryClient, id)
    },
  })
}

// POST /admin/registrations/{id}/report — publikasikan laporan ke akun orang tua.
export function usePublishReport(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const res = await apiClient.post<ApiSuccess<RegistrationDetail>>(`${BASE}/${id}/report`, {})
      return res.data.data
    },
    onSuccess: () => invalidate(queryClient, id),
    // REPORT_ALREADY_PUBLISHED: admin lain sudah mengirim laporan ini —
    // muat ulang supaya tombol "Tampilkan di akun orang tua" hilang.
    onError: (err) => {
      if (apiCode(err) === 'REPORT_ALREADY_PUBLISHED') invalidate(queryClient, id)
    },
  })
}

// PATCH /admin/registrations/{id}/report {called}
export function useSetReportCalled(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (called: boolean) => {
      const res = await apiClient.patch<ApiSuccess<RegistrationDetail>>(`${BASE}/${id}/report`, { called })
      return res.data.data
    },
    onSuccess: () => invalidate(queryClient, id),
  })
}
