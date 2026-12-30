import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/client'
import type { ApiSuccess } from '@/shared/api/types'
import type {
  AthleteContact,
  BerandaHomeOut,
  ConsentKind,
  ContactPayload,
  DocumentItem,
  DocumentKey,
  FamilyAthleteDetail,
  FamilyAthleteListItem,
  FamilyMembersOut,
  GearPayload,
  GeneralPayload,
  HealthPayload,
  InjuryPayload,
  MeasurementHistoryOut,
  MeasurementPayload,
  MeasurementPointOut,
  PhotoItem,
  RaceFileOut,
  RaceHistoryOut,
  RaceOut,
  ReportResultPayload,
  SchoolPayload,
  SectionKey,
  SendInvitationPayload,
  UpdateMeasurementPayload,
  UpdateRacePayload,
  UpdateResultPayload,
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

// --- Dokumen (Tahap 3) ---------------------------------------------------

// PUT /family/athletes/{id}/documents/{key} multipart `file` (+ `valid_until` untuk health_letter)
export function useUpdateDocument(athleteId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ key, file, validUntil }: { key: DocumentKey; file: File; validUntil?: string }) => {
      const form = new FormData()
      form.append('file', file)
      if (validUntil) form.append('valid_until', validUntil)
      // axios menambahkan "; boundary=..." sendiri untuk FormData — pola yang
      // sama dipakai di features/profile & features/settings.
      const res = await apiClient.put<ApiSuccess<DocumentItem>>(`/family/athletes/${athleteId}/documents/${key}`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      return res.data.data
    },
    onSuccess: () => invalidateAthlete(queryClient, athleteId),
  })
}

// DELETE /family/athletes/{id}/documents/{key}
export function useDeleteDocument(athleteId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (key: DocumentKey) => {
      await apiClient.delete(`/family/athletes/${athleteId}/documents/${key}`)
    },
    onSuccess: () => invalidateAthlete(queryClient, athleteId),
  })
}

// --- Galeri foto (Tahap 3) -------------------------------------------------

// GET /family/athletes/{id}/photos — terbaru dulu
export function usePhotos(athleteId: string, enabled = true) {
  return useQuery({
    queryKey: ['family', 'photos', athleteId],
    queryFn: async () => {
      const res = await apiClient.get<ApiSuccess<PhotoItem[]>>(`/family/athletes/${athleteId}/photos`)
      return res.data.data
    },
    enabled: enabled && !!athleteId,
  })
}

function invalidatePhotos(queryClient: ReturnType<typeof useQueryClient>, athleteId: string) {
  void queryClient.invalidateQueries({ queryKey: ['family', 'photos', athleteId] })
  invalidateAthlete(queryClient, athleteId)
}

// POST /family/athletes/{id}/photos multipart `file` — satu per request (FE mengirim berurutan)
export function useUploadPhoto(athleteId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData()
      form.append('file', file)
      // Lihat catatan di useUpdateDocument.
      const res = await apiClient.post<ApiSuccess<PhotoItem>>(`/family/athletes/${athleteId}/photos`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      return res.data.data
    },
    onSuccess: () => invalidatePhotos(queryClient, athleteId),
  })
}

// PUT /family/athletes/{id}/photos/{photoId}/cover
export function useSetCoverPhoto(athleteId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (photoId: string) => {
      await apiClient.put(`/family/athletes/${athleteId}/photos/${photoId}/cover`)
    },
    onSuccess: () => invalidatePhotos(queryClient, athleteId),
  })
}

// DELETE /family/athletes/{id}/photos/{photoId}
export function useDeletePhoto(athleteId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (photoId: string) => {
      await apiClient.delete(`/family/athletes/${athleteId}/photos/${photoId}`)
    },
    onSuccess: () => invalidatePhotos(queryClient, athleteId),
  })
}

// --- Riwayat lomba (papan 3.6) -------------------------------------------

function invalidateRaces(queryClient: ReturnType<typeof useQueryClient>, athleteId: string) {
  void queryClient.invalidateQueries({ queryKey: ['family', 'races', athleteId] })
}

// GET /family/athletes/{id}/races
export function useRaceHistory(athleteId: string) {
  return useQuery({
    queryKey: ['family', 'races', athleteId],
    queryFn: async () => {
      const res = await apiClient.get<ApiSuccess<RaceHistoryOut>>(`/family/athletes/${athleteId}/races`)
      return res.data.data
    },
    enabled: !!athleteId,
  })
}

// POST /family/athletes/{id}/races/results — buat race (find-or-create by nama+tanggal) + tambah hasil, 201 RaceOut
export function useReportRaceResult(athleteId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: ReportResultPayload) => {
      const res = await apiClient.post<ApiSuccess<RaceOut>>(`/family/athletes/${athleteId}/races/results`, payload)
      return res.data.data
    },
    onSuccess: () => invalidateRaces(queryClient, athleteId),
  })
}

// PATCH /family/athletes/{id}/races/{raceId}
export function useUpdateRace(athleteId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ raceId, payload }: { raceId: string; payload: UpdateRacePayload }) => {
      const res = await apiClient.patch<ApiSuccess<RaceOut>>(`/family/athletes/${athleteId}/races/${raceId}`, payload)
      return res.data.data
    },
    onSuccess: () => invalidateRaces(queryClient, athleteId),
  })
}

// DELETE /family/athletes/{id}/races/{raceId}
export function useDeleteRace(athleteId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (raceId: string) => {
      await apiClient.delete(`/family/athletes/${athleteId}/races/${raceId}`)
    },
    onSuccess: () => invalidateRaces(queryClient, athleteId),
  })
}

// PATCH /family/athletes/{id}/races/{raceId}/results/{resultId}
export function useUpdateRaceResult(athleteId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ raceId, resultId, payload }: { raceId: string; resultId: string; payload: UpdateResultPayload }) => {
      const res = await apiClient.patch<ApiSuccess<RaceOut>>(`/family/athletes/${athleteId}/races/${raceId}/results/${resultId}`, payload)
      return res.data.data
    },
    onSuccess: () => invalidateRaces(queryClient, athleteId),
  })
}

// DELETE /family/athletes/{id}/races/{raceId}/results/{resultId} — hapus hasil terakhir menghapus race juga (server)
export function useDeleteRaceResult(athleteId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ raceId, resultId }: { raceId: string; resultId: string }) => {
      await apiClient.delete(`/family/athletes/${athleteId}/races/${raceId}/results/${resultId}`)
    },
    onSuccess: () => invalidateRaces(queryClient, athleteId),
  })
}

// POST /family/athletes/{id}/races/{raceId}/files multipart `file` — satu per request, berurutan (pola sama Galeri)
export function useUploadRaceFile(athleteId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ raceId, file }: { raceId: string; file: File }) => {
      const form = new FormData()
      form.append('file', file)
      const res = await apiClient.post<ApiSuccess<RaceFileOut>>(`/family/athletes/${athleteId}/races/${raceId}/files`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      return res.data.data
    },
    onSuccess: () => invalidateRaces(queryClient, athleteId),
  })
}

// DELETE /family/athletes/{id}/races/{raceId}/files/{fileId}
export function useDeleteRaceFile(athleteId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ raceId, fileId }: { raceId: string; fileId: string }) => {
      await apiClient.delete(`/family/athletes/${athleteId}/races/${raceId}/files/${fileId}`)
    },
    onSuccess: () => invalidateRaces(queryClient, athleteId),
  })
}

// --- Komposisi tubuh (papan 3.5) -------------------------------------------

function invalidateMeasurements(queryClient: ReturnType<typeof useQueryClient>, athleteId: string) {
  // Kunci query per-anak (queryKey menyertakan athleteId) supaya ganti anak
  // tidak pernah menampilkan data pengukuran anak sebelumnya (kontrak sabotase).
  void queryClient.invalidateQueries({ queryKey: ['family', 'measurements', athleteId] })
}

// GET /family/athletes/{id}/measurements
export function useMeasurements(athleteId: string) {
  return useQuery({
    queryKey: ['family', 'measurements', athleteId],
    queryFn: async () => {
      const res = await apiClient.get<ApiSuccess<MeasurementHistoryOut>>(`/family/athletes/${athleteId}/measurements`)
      return res.data.data
    },
    enabled: !!athleteId,
  })
}

// POST /family/athletes/{id}/measurements
export function useAddMeasurement(athleteId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: MeasurementPayload) => {
      const res = await apiClient.post<ApiSuccess<MeasurementPointOut>>(`/family/athletes/${athleteId}/measurements`, payload)
      return res.data.data
    },
    onSuccess: () => invalidateMeasurements(queryClient, athleteId),
  })
}

// PATCH /family/athletes/{id}/measurements/{mid}
export function useUpdateMeasurement(athleteId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: UpdateMeasurementPayload }) => {
      const res = await apiClient.patch<ApiSuccess<MeasurementPointOut>>(`/family/athletes/${athleteId}/measurements/${id}`, payload)
      return res.data.data
    },
    onSuccess: () => invalidateMeasurements(queryClient, athleteId),
  })
}

// --- Beranda atlet/orang tua (Tahap A, kontrak beranda-atlet.md) ----------

// GET /family/athletes/{id}/home — satu panggilan agregat untuk seluruh
// halaman Beranda (header, KPI, jam latihan, komposisi, pembayaran, kesehatan).
export function useBerandaHome(athleteId: string | undefined) {
  return useQuery({
    queryKey: ['family', 'beranda-home', athleteId],
    queryFn: async () => {
      const res = await apiClient.get<ApiSuccess<BerandaHomeOut>>(`/family/athletes/${athleteId}/home`)
      return res.data.data
    },
    enabled: !!athleteId,
  })
}

// DELETE /family/athletes/{id}/measurements/{mid}
export function useDeleteMeasurement(athleteId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`/family/athletes/${athleteId}/measurements/${id}`)
    },
    onSuccess: () => invalidateMeasurements(queryClient, athleteId),
  })
}
