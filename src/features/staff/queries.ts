import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/client'
import type { ApiSuccess } from '@/shared/api/types'

export type StaffJob = 'admin_ops' | 'social_media' | 'cleaning' | 'other'
export type StaffStatus = 'active' | 'leave' | 'inactive'

export interface StaffDocument {
  id: string
  name: string
  /** ISO date; null = no expiry. */
  valid_until: string | null
}

export interface StaffAccount {
  user_id: string
  email: string
  account_status: string
  role_names: string[]
  /** True once the underlying account has been soft-deleted (Pengguna & akses). */
  deleted: boolean
}

export interface Staff {
  id: string
  name: string
  job: StaffJob
  duties: string | null
  phone: string | null
  work_hours: string | null
  status: StaffStatus
  joined_year: number | null
  note: string | null
  documents: StaffDocument[]
  account: StaffAccount | null
}

/**
 * Create/update response: same Staff shape, plus invite fields set only when
 * `account_email` just created a brand-new account (same contract as Coach).
 */
export interface StaffSaved extends Staff {
  invite_sent?: boolean | null
  /** Only when the email could not be sent. */
  invite_link?: string | null
}

export interface StaffInput {
  name?: string
  job?: StaffJob
  duties?: string | null
  phone?: string | null
  work_hours?: string | null
  status?: StaffStatus
  joined_year?: number | null
  note?: string | null
  /** null/'' lepas tautan akun; selain itu harus cocok user yang ada. */
  account_email?: string | null
}

const PATH = '/training/staff'
const KEY = ['training', 'staff']

function useInvalidate() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['training'] })
}

export function useStaffList() {
  return useQuery({
    queryKey: KEY,
    queryFn: async () => (await apiClient.get<ApiSuccess<Staff[]>>(PATH)).data.data,
  })
}

export function useCreateStaff() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (body: StaffInput & { name: string; job: StaffJob }) =>
      (await apiClient.post<ApiSuccess<StaffSaved>>(PATH, body)).data.data,
    onSuccess: invalidate,
  })
}

export function useUpdateStaff() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async ({ id, ...body }: StaffInput & { id: string }) =>
      (await apiClient.patch<ApiSuccess<StaffSaved>>(`${PATH}/${id}`, body)).data.data,
    onSuccess: invalidate,
  })
}

export function useDeleteStaff() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`${PATH}/${id}`)
    },
    onSuccess: invalidate,
  })
}

export function useAddStaffDocument() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async ({ id, ...body }: { id: string; name: string; valid_until: string | null }) =>
      (await apiClient.post<ApiSuccess<Staff>>(`${PATH}/${id}/documents`, body)).data.data,
    onSuccess: invalidate,
  })
}

export function useRemoveStaffDocument() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async ({ id, docId }: { id: string; docId: string }) =>
      (await apiClient.delete<ApiSuccess<Staff>>(`${PATH}/${id}/documents/${docId}`)).data.data,
    onSuccess: invalidate,
  })
}
