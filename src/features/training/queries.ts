import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/client'
import type { ApiSuccess } from '@/shared/api/types'

// ── Types ──────────────────────────────────────────────────────────────────

export interface Reference {
  id: string
  name: string
  description: string | null
  order_index: number
  is_active: boolean
  /** Rows pointing at this one; >0 means it can only be switched off. */
  used: number
}

export interface Discipline extends Reference {
  color: string | null
}
export type Tier = Discipline

export interface Venue extends Reference {
  address: string | null
}

export interface Coach {
  id: string
  name: string
}

export interface Promotion {
  /** Minimum attendance over the last three months, 0–100. */
  promo_attendance_pct: number
  /** Share of this class's required material at Mahir, 0–100. */
  promo_material_pct: number
  /** Minimum months in the class. */
  promo_min_months: number
  /** A level test by a coach is required. */
  promo_exam: boolean
}

export interface ClassLevel extends Reference, Promotion {
  tier_id: string
  capacity: number | null
  /** Short/marketing name shown next to the formal name, e.g. "Elite 4". */
  alias: string | null
  /** Training sessions per month, 1–31; null = not set. */
  sessions_per_month: number | null
  /** Coaches assigned to this class (decision #2: replaces head_coach_id
   *  with a join table so more than one coach can hold a level). Position 1
   *  is the lead coach; order in this array follows `position`. */
  coaches: Coach[]
  discipline_ids: string[]
  /** Count of members with status `active` in this level (excludes cuti/nonaktif). */
  member_count: number
  /** "Jadwal program terkait" on the level card (design line ~505): each
   *  active program this level is in, with ITS OWN schedule text — a level
   *  with "Jam berbeda" shows its own time, not the program's. */
  program_schedules: { program_id: string; program_name: string; text: string }[]
  /** Design "Program (bisa lebih dari satu)" toggles — every program
   *  (active or not) this level currently belongs to. */
  program_ids: string[]
}

export type ProgramKind = 'regular' | 'private' | 'seasonal' | 'event'

export interface Slot {
  weekday: number
  start_time: string
  end_time: string
  venue_id: string | null
  class_level_id: string | null
}

/** "Jam berbeda untuk level tertentu": one level's own start/end. */
export interface ScheduleOverride {
  class_level_id: string
  start_time: string
  end_time: string
}

/** The design form shape (kontrak kelola-pelatihan-v7.md §1) — the backend
 *  turns this into slots; the FE never computes a slot list itself. */
export interface Schedule {
  /** Weekdays the program meets (0=Senin..6=Minggu); empty = no fixed days. */
  days: number[]
  start_time: string | null
  end_time: string | null
  venue_id: string | null
  /** "Satu sesi bersama semua level": one combined slot per day. */
  together: boolean
  /** "Sesuai janji": no fixed schedule at all. */
  by_appointment: boolean
  overrides: ScheduleOverride[]
  /** e.g. "Sab & Min 10:00–14:00 · Lucky Square Lt. 5". */
  text: string
}

export interface Program extends Reference {
  kind: ProgramKind
  /** Classes that may join, in ladder order. */
  level_ids: string[]
  /** Raw slot rows; most FE code wants `schedule`/`schedule_text` instead. */
  slots: (Slot & { id: string; is_active: boolean })[]
  schedule: Schedule
  schedule_text: string
  /** Ditagih iuran bulanan (Keuangan → Tarif). Program musiman/acara dan "Latihan bersama" = false. */
  billed_monthly?: boolean
}

// ── Generic resource hooks ─────────────────────────────────────────────────

const ROOT = ['training']

function useInvalidate() {
  const qc = useQueryClient()
  // Everything under /training: a class level change alters tier and
  // discipline usage counts too.
  return () => qc.invalidateQueries({ queryKey: ROOT })
}

function resource<T extends Reference, In extends object>(path: string) {
  const key = [...ROOT, path]

  const useList = (enabled = true) =>
    useQuery({
      queryKey: key,
      enabled,
      queryFn: async () => (await apiClient.get<ApiSuccess<T[]>>(`/training/${path}`)).data.data,
    })

  const useCreate = () => {
    const invalidate = useInvalidate()
    return useMutation({
      mutationFn: async (body: In) =>
        (await apiClient.post<ApiSuccess<T>>(`/training/${path}`, body)).data.data,
      onSuccess: invalidate,
    })
  }

  const useUpdate = () => {
    const invalidate = useInvalidate()
    return useMutation({
      mutationFn: async ({ id, ...body }: Partial<In> & { id: string; is_active?: boolean }) =>
        (await apiClient.patch<ApiSuccess<T>>(`/training/${path}/${id}`, body)).data.data,
      onSuccess: invalidate,
    })
  }

  const useRemove = () => {
    const invalidate = useInvalidate()
    return useMutation({
      mutationFn: async (id: string) => {
        await apiClient.delete(`/training/${path}/${id}`)
      },
      onSuccess: invalidate,
    })
  }

  /**
   * Save a new sibling order: each item's position becomes its order_index;
   * only changed items are written. Not atomic, so the list is refetched on
   * settle to show what the server holds.
   */
  const useReorder = () => {
    const invalidate = useInvalidate()
    return useMutation({
      mutationFn: async (ordered: Reference[]) => {
        for (const [index, item] of ordered.entries()) {
          if (item.order_index !== index) {
            await apiClient.patch(`/training/${path}/${item.id}`, { order_index: index })
          }
        }
      },
      onSettled: invalidate,
    })
  }

  return { useList, useCreate, useUpdate, useRemove, useReorder }
}

export interface ColoredInput {
  name: string
  description?: string | null
  color?: string | null
}
export interface VenueInput {
  name: string
  description?: string | null
  address?: string | null
}
export interface ClassLevelInput {
  name: string
  tier_id: string
  description?: string | null
  capacity?: number | null
  alias?: string | null
  sessions_per_month?: number | null
  /** Replaces head_coach_id (decision #2): ordered list, position 1 = lead coach. */
  coach_ids?: string[]
  discipline_ids?: string[]
  /** Design "Program" toggles — joining/leaving updates this level's slots. */
  program_ids?: string[]
  promo_attendance_pct?: number
  promo_material_pct?: number
  promo_min_months?: number
  promo_exam?: boolean
}
export interface ProgramInput {
  name: string
  kind: ProgramKind
  description?: string | null
  level_ids?: string[]
  /** Design form shape; the backend turns it into slots. Omitted = no
   *  fixed schedule yet (Privat/Fun Holiday/Street Rolling style). */
  schedule?: {
    days: number[]
    start_time: string | null
    end_time: string | null
    venue_id: string | null
    together: boolean
    by_appointment: boolean
    overrides: ScheduleOverride[]
  }
}

export const disciplines = resource<Discipline, ColoredInput>('disciplines')
export const tiers = resource<Tier, ColoredInput>('tiers')
export const venues = resource<Venue, VenueInput>('venues')
export const classLevels = resource<ClassLevel, ClassLevelInput>('class-levels')
export const programs = resource<Program, ProgramInput>('programs')

export function useCoaches(enabled = true) {
  return useQuery({
    queryKey: [...ROOT, 'coaches'],
    enabled,
    queryFn: async () => (await apiClient.get<ApiSuccess<Coach[]>>('/training/coaches')).data.data,
  })
}
