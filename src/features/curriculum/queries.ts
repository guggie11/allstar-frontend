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
