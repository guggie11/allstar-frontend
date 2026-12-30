/**
 * Sesi latihan (4.4) + Dashboard coach (4.1) — API layer.
 *
 * Shapes mirror the real backend (sl-backend worktree, src/app/schemas/session.py
 * + src/app/api/v1/sessions/{router,service}.py), checked against the worktree
 * before this file's final revision. Every write endpoint already returns the
 * full, fresh `SessionDetail`, so mutations just replace the cached detail —
 * no separate invalidate+refetch round trip.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/client'
import type { ApiSuccess } from '@/shared/api/types'

export type SessionStatus = 'terjadwal' | 'berlangsung' | 'terkirim' | 'diliburkan'
export type AttendanceStatus = 'belum' | 'hadir' | 'telat' | 'izin' | 'alpa'
export type CheckinStatus = 'hadir' | 'telat'

export interface SessionWeekItem {
  id: string
  date: string
  start_time: string
  end_time: string
  status: SessionStatus
  /** Never null server-side: a slot with no class level comes back as "Semua level". */
  class_level_name: string
  program_name: string
  venue_name: string | null
  is_mine: boolean
  has_materials: boolean
  /** Check-in opens 60 min before start, club time (WIB) — review item 4. */
  opens_at: string
}

export interface SessionMaterial {
  material_id: string
  name: string
  minutes: number
  position: number
}

export interface SessionCoach {
  coach_profile_id: string
  name: string
  masuk_at: string | null
  pulang_at: string | null
  is_me: boolean
}

export interface AthleteScore {
  material_id: string
  score: number | null
  prev_score: number | null
}

export interface SessionAthlete {
  athlete_id: string
  name: string
  status: AttendanceStatus
  checked_in_at: string | null
  checked_in_by_name: string | null
  izin_reason: string | null
  scores: AthleteScore[]
  scores_complete: boolean
  /** RSVP "konfirmasi hadir" keluarga (kontrak jadwal-latihan.md) — informasi saja, tidak pernah dipakai untuk menghitung absensi. */
  rsvp: boolean
  /** true bila status izin ini diset oleh orang tua/atlet (bukan coach) — dari jadwal-latihan. */
  izin_by_family: boolean
}

export interface SessionDetail {
  id: string
  date: string
  start_time: string
  end_time: string
  status: SessionStatus
  class_level_id: string | null
  class_level_name: string
  program_id: string
  program_name: string
  venue_name: string | null
  has_materials: boolean
  materials: SessionMaterial[]
  coaches: SessionCoach[]
  athletes: SessionAthlete[]
  note: string | null
  incident: boolean
  incident_note: string | null
  sent_at: string | null
  sent_by_name: string | null
  editable_until: string | null
  is_locked: boolean
  can_send: boolean
  missing: string[]
  cancel_reason: string | null
  /** This actor is one of the session's assigned coaches (edit rights). */
  is_assigned: boolean
  /** This actor holds sessions.manage (view-all + Diliburkan), regardless of assignment. */
  can_manage: boolean
  my_coach_checked_in: boolean
  summary: Record<AttendanceStatus, number>
  /**
   * Check-in opens 60 min before start, club time (review item 4). Before
   * this instant, `is_locked` is true and `status` stays 'terjadwal' (a
   * read-only live preview) — NOT the same "locked" as the post-send 24h
   * window (`status === 'terkirim' && is_locked`). Use this (or `missing`,
   * which carries the exact opening time) to tell the two apart; don't
   * infer "pre-window" from `status === 'terjadwal'` alone, since that's
   * also briefly true for a few other states.
   */
  opens_at: string
}

export interface DashboardKpi {
  active_athletes: number
  attendance_pct_week: number | null
  sessions_sent: number
  sessions_total: number
  /** New active athletes in the coach's levels, last 7 days — always present; 0 just means "nothing new" (not "no data"). */
  active_athletes_delta: number
  /** Percentage points vs the previous Mon–Sun week; null when that week has no sent session to compare against (hide the delta). */
  attendance_pct_week_delta: number | null
}
export interface DashboardClass {
  class_level_id: string
  name: string
  member_count: number
  attendance_pct_week: number | null
}
export interface DashboardScheduleItem {
  session_id: string
  date: string
  start_time: string
  end_time: string
  class_level_name: string
  program_name: string
  venue_name: string | null
  status: SessionStatus
  is_today: boolean
}
export interface DashboardAttentionItem {
  athlete_id: string
  name: string
  reason: 'alpa_3x'
  detail: string
}

/**
 * Tahap 2 §1 "Sesi hari ini" card: the next upcoming (or currently running)
 * non-diliburkan session today, if any. Mirrors backend `DashboardTodayOut`
 * exactly (src/app/schemas/session.py) — session.py::coach_dashboard is the
 * source of truth for confirmed_count/remind_eligible_count/checkin_open,
 * the FE must not re-derive them.
 */
export interface DashboardToday {
  session_id: string
  status: SessionStatus
  date: string
  start_time: string
  end_time: string
  /** Indonesian weekday name, e.g. "Rabu" — uppercase in the UI to match the design. */
  day_name: string
  program_name: string
  /** "Semua kelas · Swift, Canopus, Sirius" for an all-level session, else the single level's name. */
  class_label: string
  venue_name: string | null
  /** Terdaftar: roster size. */
  roster_count: number
  /** Konfirmasi hadir: hadir/telat already checked in, PLUS belum-status athletes with a family RSVP — already the combined rule, do not recompute. */
  confirmed_count: number
  /** Izin: current status == izin (coach- or family-marked). */
  izin_count: number
  /** How many roster athletes `POST .../remind` would notify right now. */
  remind_eligible_count: number
  /** True once now >= start_time (club time). */
  started: boolean
  /** Same check-in window as Sesi latihan: false before the window opens or after the post-send lock — the roster chips are not clickable either way. */
  checkin_open: boolean
  /** Why the chips below are not clickable right now, or null when they are. */
  lock_reason: string | null
}

/** "Absensi malam ini" row (Tahap 2 §2) — at most 8, `today.roster_count` is the real total for "Lihat {n} atlet". */
export interface DashboardRosterItem {
  athlete_id: string
  name: string
  class_level_name: string | null
  /** Kehadiran bulan ini (current calendar month, WIB) — null when no countable session this month. */
  monthly_pct: number | null
  status: AttendanceStatus
  rsvp: boolean
  izin_by_family: boolean
}

export interface DashboardVenue {
  name: string
  note: string
}

export interface DashboardSummary {
  kpi: DashboardKpi
  classes: DashboardClass[]
  schedule: DashboardScheduleItem[]
  attention: DashboardAttentionItem[]
  today_session_id: string | null
  uji_level: { available: boolean; message: string }
  /** null when no session is scheduled for today (or no upcoming/running one — item 1). */
  today: DashboardToday | null
  roster: DashboardRosterItem[]
  /** "LOKASI LATIHAN" card — moved into the dashboard body since the sidebar is the shared app layout (item 6 deviation). */
  venues: DashboardVenue[]
}

const ROOT = ['sessions']

export function useWeekSessions(weekMonday: string, mine = true) {
  return useQuery({
    queryKey: [...ROOT, 'week', weekMonday, mine],
    queryFn: async () =>
      (
        await apiClient.get<ApiSuccess<{ week_start: string; items: SessionWeekItem[] }>>('/sessions', {
          params: { week: weekMonday, mine },
        })
      ).data.data.items,
  })
}

export function useSessionDetail(id: string | null) {
  return useQuery({
    queryKey: [...ROOT, 'detail', id],
    enabled: !!id,
    queryFn: async () => (await apiClient.get<ApiSuccess<SessionDetail>>(`/sessions/${id}`)).data.data,
    // Attendance changes as parents check in — refresh fairly often while the
    // page stays open rather than requiring a manual reload.
    refetchInterval: 20_000,
  })
}

export function useDashboardSummary() {
  return useQuery({
    queryKey: ['sessions', 'dashboard'],
    queryFn: async () => (await apiClient.get<ApiSuccess<DashboardSummary>>('/sessions/dashboard')).data.data,
  })
}

/**
 * "Kirim pengingat" (Tahap 2 item 3, new endpoint): in-app notification to
 * families with no RSVP, no izin and status belum, for a session that has
 * not started yet. Invalidates the dashboard so the roster's rsvp/izin
 * state (nothing actually changes server-side on the roster, but a coach
 * may re-check) and any future "last sent" display stay fresh.
 */
export function useSendReminder(sessionId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () =>
      (await apiClient.post<ApiSuccess<{ sent: number }>>(`/sessions/${sessionId}/remind`)).data.data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['sessions', 'dashboard'] })
    },
  })
}

function useApplyDetail(sessionId: string) {
  const qc = useQueryClient()
  return (detail: SessionDetail) => {
    qc.setQueryData([...ROOT, 'detail', sessionId], detail)
    void qc.invalidateQueries({ queryKey: [...ROOT, 'week'] })
    void qc.invalidateQueries({ queryKey: ['sessions', 'dashboard'] })
  }
}

/** Patch one athlete row in the cached detail; no-op if the detail isn't cached yet. */
function patchAthlete(detail: SessionDetail, athleteId: string, patch: (a: SessionAthlete) => SessionAthlete): SessionDetail {
  return { ...detail, athletes: detail.athletes.map((a) => (a.athlete_id === athleteId ? patch(a) : a)) }
}

interface OptimisticContext {
  previous: SessionDetail | undefined
}

/**
 * Shared optimistic-update plumbing (B1, contract): cancel the in-flight
 * detail query first (otherwise its 20s refetchInterval could land mid-flight
 * and clobber the optimistic write with stale data), snapshot the previous
 * detail to roll back to on error, and let the caller supply the actual
 * patch. `onSettled` re-applies the server's own detail on success (the
 * source of truth replaces the optimistic guess) or invalidates on failure
 * (the rollback already restored the snapshot, so this just re-syncs in the
 * background in case something else changed server-side meanwhile).
 */
function useOptimisticMutation<TVars>(sessionId: string, patch: (detail: SessionDetail, vars: TVars) => SessionDetail) {
  const qc = useQueryClient()
  const detailKey = [...ROOT, 'detail', sessionId]
  return {
    onMutate: async (vars: TVars): Promise<OptimisticContext> => {
      await qc.cancelQueries({ queryKey: detailKey })
      const previous = qc.getQueryData<SessionDetail>(detailKey)
      if (previous) qc.setQueryData(detailKey, patch(previous, vars))
      return { previous }
    },
    onError: (_err: unknown, _vars: TVars, context: OptimisticContext | undefined) => {
      if (context?.previous) qc.setQueryData(detailKey, context.previous)
    },
    onSettled: (data: SessionDetail | undefined, error: unknown) => {
      if (data) qc.setQueryData(detailKey, data)
      void qc.invalidateQueries({ queryKey: [...ROOT, 'week'] })
      void qc.invalidateQueries({ queryKey: ['sessions', 'dashboard'] })
      if (error) void qc.invalidateQueries({ queryKey: detailKey })
    },
  }
}

export function useCheckIn(sessionId: string) {
  const optimistic = useOptimisticMutation<{ athlete_id: string; status: CheckinStatus }>(sessionId, (detail, vars) =>
    patchAthlete(detail, vars.athlete_id, (a) => ({
      ...a,
      status: vars.status,
      checked_in_at: new Date().toISOString(),
      checked_in_by_name: a.checked_in_by_name ?? 'Anda',
    })),
  )
  return useMutation({
    mutationFn: async (body: { athlete_id: string; status: CheckinStatus }) =>
      (await apiClient.post<ApiSuccess<SessionDetail>>(`/sessions/${sessionId}/athletes/${body.athlete_id}/checkin`, { status: body.status }))
        .data.data,
    ...optimistic,
  })
}

export function useUndoCheckIn(sessionId: string) {
  const optimistic = useOptimisticMutation<string>(sessionId, (detail, athleteId) =>
    patchAthlete(detail, athleteId, (a) => ({ ...a, status: 'belum', checked_in_at: null, checked_in_by_name: null })),
  )
  return useMutation({
    mutationFn: async (athleteId: string) =>
      (await apiClient.post<ApiSuccess<SessionDetail>>(`/sessions/${sessionId}/athletes/${athleteId}/checkin/undo`)).data.data,
    ...optimistic,
  })
}

export function useIzin(sessionId: string) {
  const optimistic = useOptimisticMutation<{ athlete_id: string; reason: string }>(sessionId, (detail, vars) =>
    patchAthlete(detail, vars.athlete_id, (a) => ({ ...a, status: 'izin', izin_reason: vars.reason || null })),
  )
  return useMutation({
    mutationFn: async (body: { athlete_id: string; reason: string }) =>
      (
        await apiClient.post<ApiSuccess<SessionDetail>>(`/sessions/${sessionId}/athletes/${body.athlete_id}/izin`, {
          reason: body.reason || null,
        })
      ).data.data,
    ...optimistic,
  })
}

export function useScoreUpsert(sessionId: string) {
  const optimistic = useOptimisticMutation<{ athlete_id: string; material_id: string; score: number }>(sessionId, (detail, vars) =>
    patchAthlete(detail, vars.athlete_id, (a) => ({
      ...a,
      scores: a.scores.some((s) => s.material_id === vars.material_id)
        ? a.scores.map((s) => (s.material_id === vars.material_id ? { ...s, score: vars.score } : s))
        : [...a.scores, { material_id: vars.material_id, score: vars.score, prev_score: null }],
    })),
  )
  return useMutation({
    mutationFn: async (body: { athlete_id: string; material_id: string; score: number }) =>
      (
        await apiClient.post<ApiSuccess<SessionDetail>>(`/sessions/${sessionId}/athletes/${body.athlete_id}/scores`, {
          scores: [{ material_id: body.material_id, score: body.score }],
        })
      ).data.data,
    ...optimistic,
  })
}

export function useCoachMasuk(sessionId: string) {
  const apply = useApplyDetail(sessionId)
  return useMutation({
    mutationFn: async () => (await apiClient.post<ApiSuccess<SessionDetail>>(`/sessions/${sessionId}/coach/checkin`)).data.data,
    onSuccess: apply,
  })
}

export function useCoachPulang(sessionId: string) {
  const apply = useApplyDetail(sessionId)
  return useMutation({
    mutationFn: async () => (await apiClient.post<ApiSuccess<SessionDetail>>(`/sessions/${sessionId}/coach/checkout`)).data.data,
    onSuccess: apply,
  })
}

export function useCoachUndo(sessionId: string) {
  const apply = useApplyDetail(sessionId)
  return useMutation({
    mutationFn: async () => (await apiClient.post<ApiSuccess<SessionDetail>>(`/sessions/${sessionId}/coach/undo`)).data.data,
    onSuccess: apply,
  })
}

export function useSaveNote(sessionId: string) {
  const apply = useApplyDetail(sessionId)
  return useMutation({
    mutationFn: async (body: { note: string; incident: boolean; incident_note: string }) =>
      (
        await apiClient.patch<ApiSuccess<SessionDetail>>(`/sessions/${sessionId}/note`, {
          note: body.note || null,
          incident: body.incident,
          incident_note: body.incident_note || null,
        })
      ).data.data,
    onSuccess: apply,
  })
}

export function useSendReport(sessionId: string) {
  const apply = useApplyDetail(sessionId)
  return useMutation({
    mutationFn: async () => (await apiClient.post<ApiSuccess<SessionDetail>>(`/sessions/${sessionId}/send`)).data.data,
    onSuccess: apply,
  })
}

export function useDiliburkan(sessionId: string) {
  const apply = useApplyDetail(sessionId)
  return useMutation({
    mutationFn: async (reason: string) =>
      (await apiClient.post<ApiSuccess<SessionDetail>>(`/sessions/${sessionId}/diliburkan`, { reason })).data.data,
    onSuccess: apply,
  })
}
