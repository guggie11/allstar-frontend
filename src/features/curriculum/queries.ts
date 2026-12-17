import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/client'
import type { ApiSuccess } from '@/shared/api/types'

export type Measurement =
  | 'rubric'
  | 'rubric_time'
  | 'rubric_count'
  | 'numeric'
  | 'scale'
  | 'none'

export interface CurriculumCategory {
  id: string
  parent_id: string | null
  code: string
  name: string
  description: string | null
  color: string | null
  icon: string | null
  default_measurement: Measurement
  default_required: boolean
  order_index: number
  is_active: boolean
}

export interface CurriculumCategoryNode extends CurriculumCategory {
  children: CurriculumCategory[]
}

export interface CategoryInput {
  name?: string
  parent_id?: string | null
  description?: string | null
  color?: string | null
  icon?: string | null
  default_measurement?: Measurement
  default_required?: boolean
  order_index?: number
  is_active?: boolean
}

const KEY = ['curriculum', 'categories']

export function useCurriculumCategories() {
  return useQuery({
    queryKey: KEY,
    queryFn: async () => {
      const res = await apiClient.get<ApiSuccess<CurriculumCategoryNode[]>>(
        '/curriculum/categories',
      )
      return res.data.data
    },
  })
}

function useInvalidate() {
  const qc = useQueryClient()
  // Returned so the mutation stays pending until the list has refetched.
  return () => qc.invalidateQueries({ queryKey: KEY })
}

export function useCreateCurriculumCategory() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (payload: CategoryInput & { name: string }) => {
      const res = await apiClient.post<ApiSuccess<CurriculumCategory>>(
        '/curriculum/categories',
        payload,
      )
      return res.data.data
    },
    onSuccess: invalidate,
  })
}

export function useUpdateCurriculumCategory() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async ({ id, ...payload }: CategoryInput & { id: string }) => {
      const res = await apiClient.patch<ApiSuccess<CurriculumCategory>>(
        `/curriculum/categories/${id}`,
        payload,
      )
      return res.data.data
    },
    onSuccess: invalidate,
  })
}

/**
 * Save a new sibling order: each item's position becomes its order_index,
 * and only items whose stored value differs are written. Swapping two
 * numbers is not enough when siblings share an order_index.
 *
 * Not atomic: a failure midway leaves earlier writes in place. The list is
 * refetched on settle so the screen shows what the server holds.
 */
export function useReorderCurriculum() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (ordered: CurriculumCategory[]) => {
      for (const [index, item] of ordered.entries()) {
        if (item.order_index !== index) {
          await apiClient.patch(`/curriculum/categories/${item.id}`, { order_index: index })
        }
      }
    },
    // Settled, not success: a half-applied reorder must still be shown as it is.
    onSettled: invalidate,
  })
}

export function useDeleteCurriculumCategory() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`/curriculum/categories/${id}`)
    },
    onSuccess: invalidate,
  })
}

// ── Materials (design v3 board 07/08) ──────────────────────────────────────

export type Risk = 'low' | 'medium' | 'high'
export type Modality = 'skates' | 'no_skates'

export interface Mistake {
  mistake: string
  cue: string
}

export interface Material {
  id: string
  subcategory_id: string
  name: string
  tier_id: string
  /** null = the subcategory's default. */
  measurement: Measurement | null
  required: boolean
  objective: string | null
  steps: string[]
  mistakes: Mistake[]
  /** Belum bisa, Dalam proses, Cukup baik, Mahir. */
  rubric: string[]
  risk: Risk
  protective_gear: string | null
  equipment: string | null
  dose: string | null
  video_url: string | null
  /** Workbook code, e.g. WU-01. */
  code: string | null
  modality: Modality | null
  /** Planning age group, e.g. "6–9"; null = every age. */
  age_group: string | null
  safety_notes: string | null
  /** Reference codes, e.g. "S1; S3" (see useReferences). */
  sources: string | null
  /** What to film while there is no video link. */
  video_note: string | null
  /** Readiness that is not another material. */
  prerequisite_note: string | null
  /** What it leads to that is not another material. */
  unlock_note: string | null
  order_index: number
  /** false = draft: kept, not offered in sessions. */
  is_active: boolean
  discipline_ids: string[]
  prerequisite_ids: string[]
}

export type MaterialInput = Partial<Omit<Material, 'id'>>

const MATERIALS = ['curriculum', 'materials']

export function useMaterials() {
  return useQuery({
    queryKey: MATERIALS,
    queryFn: async () =>
      (await apiClient.get<ApiSuccess<Material[]>>('/curriculum/materials')).data.data,
  })
}

function useInvalidateMaterials() {
  const qc = useQueryClient()
  // Tiers and disciplines count the materials that use them.
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: MATERIALS }),
      qc.invalidateQueries({ queryKey: ['training'] }),
    ])
}

export function useCreateMaterial() {
  const invalidate = useInvalidateMaterials()
  return useMutation({
    mutationFn: async (body: MaterialInput & { name: string; subcategory_id: string; tier_id: string }) =>
      (await apiClient.post<ApiSuccess<Material>>('/curriculum/materials', body)).data.data,
    onSuccess: invalidate,
  })
}

export function useUpdateMaterial() {
  const invalidate = useInvalidateMaterials()
  return useMutation({
    mutationFn: async ({ id, ...body }: MaterialInput & { id: string }) =>
      (await apiClient.patch<ApiSuccess<Material>>(`/curriculum/materials/${id}`, body)).data.data,
    onSuccess: invalidate,
  })
}

export function useDeleteMaterial() {
  const invalidate = useInvalidateMaterials()
  return useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`/curriculum/materials/${id}`)
    },
    onSuccess: invalidate,
  })
}

export interface Reference {
  id: string
  code: string
  author: string | null
  title: string
  year: string | null
  used_for: string | null
  url: string | null
}

/** Sources the curriculum was built from; materials cite them by code. */
export function useReferences() {
  return useQuery({
    queryKey: ['curriculum', 'references'],
    queryFn: async () =>
      (await apiClient.get<ApiSuccess<Reference[]>>('/curriculum/references')).data.data,
    staleTime: 5 * 60_000,
  })
}
