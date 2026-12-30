import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/client'
import type { ApiSuccess } from '@/shared/api/types'
import type { AthleteAttendanceOut, FamilyScheduleOut, IzinPayload } from './jadwal-types'

// --- Jadwal latihan (papan 3.2, kontrak jadwal-latihan.md) ----------------

// GET /family/schedule?from=YYYY-MM-DD&to=YYYY-MM-DD (maks 42 hari)
export function useFamilySchedule(from: string, to: string) {
  return useQuery({
    queryKey: ['family', 'schedule', from, to],
    queryFn: async () => {
      const res = await apiClient.get<ApiSuccess<FamilyScheduleOut>>('/family/schedule', { params: { from, to } })
      return res.data.data
    },
  })
}

function invalidateSchedule(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: ['family', 'schedule'] })
}

// POST /family/athletes/{id}/sessions/{session_id}/confirm — RSVP "konfirmasi hadir".
export function useConfirmSession(athleteId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (sessionId: string) => {
      await apiClient.post(`/family/athletes/${athleteId}/sessions/${sessionId}/confirm`)
    },
    onSuccess: () => invalidateSchedule(queryClient),
  })
}

// DELETE /family/athletes/{id}/sessions/{session_id}/confirm — batalkan RSVP.
export function useCancelConfirm(athleteId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (sessionId: string) => {
      await apiClient.delete(`/family/athletes/${athleteId}/sessions/${sessionId}/confirm`)
    },
    onSuccess: () => invalidateSchedule(queryClient),
  })
}

// POST /family/athletes/{id}/sessions/{session_id}/izin {reason, note?}
export function useSubmitIzin(athleteId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ sessionId, payload }: { sessionId: string; payload: IzinPayload }) => {
      await apiClient.post(`/family/athletes/${athleteId}/sessions/${sessionId}/izin`, payload)
    },
    onSuccess: () => invalidateSchedule(queryClient),
  })
}

// DELETE /family/athletes/{id}/sessions/{session_id}/izin — hanya bila diset keluarga & sebelum mulai.
export function useCancelIzin(athleteId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (sessionId: string) => {
      await apiClient.delete(`/family/athletes/${athleteId}/sessions/${sessionId}/izin`)
    },
    onSuccess: () => invalidateSchedule(queryClient),
  })
}

// GET /family/athletes/{id}/attendance — 3 bulan kalender terakhir (WIB).
export function useAthleteAttendance(athleteId: string | undefined) {
  return useQuery({
    queryKey: ['family', 'attendance', athleteId],
    queryFn: async () => {
      const res = await apiClient.get<ApiSuccess<AthleteAttendanceOut>>(`/family/athletes/${athleteId}/attendance`)
      return res.data.data
    },
    enabled: !!athleteId,
  })
}
