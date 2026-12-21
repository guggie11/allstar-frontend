import { useMutation, useQuery } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/client'
import { useAuthStore } from '@/features/auth/store'
import { toAuthUser } from '@/features/auth/usePermission'
import type { ApiSuccess, TokenData } from '@/shared/api/types'
import type { AcceptGooglePayload, AcceptLoginPayload, AcceptNewPayload, InvitationLookup } from './types'

// Sama dengan pola registration/queries completeAuth: respons terima
// undangan sama bentuknya dengan TokenResponse pendaftaran akun.
async function completeAuth(data: TokenData) {
  const me = await apiClient.get<ApiSuccess<Record<string, unknown>>>('/auth/me', {
    headers: { Authorization: `Bearer ${data.access_token}` },
  })
  useAuthStore.getState().setAuth(toAuthUser(me.data.data), data.access_token)
}

// GET /family/invitations/lookup?token= — publik, tanpa login.
export function useInvitationLookup(token: string | null) {
  return useQuery({
    queryKey: ['invitation', 'lookup', token],
    queryFn: async () => {
      const res = await apiClient.get<ApiSuccess<InvitationLookup>>('/family/invitations/lookup', {
        params: { token },
      })
      return res.data.data
    },
    enabled: !!token,
    retry: false,
  })
}

// POST /family/invitations/accept/new — buat akun & terima undangan.
export function useAcceptNew() {
  return useMutation({
    mutationFn: async (payload: AcceptNewPayload) => {
      const res = await apiClient.post<ApiSuccess<TokenData>>('/family/invitations/accept/new', payload)
      return res.data.data
    },
    onSuccess: completeAuth,
  })
}

// POST /family/invitations/accept/login — masuk & terima undangan.
export function useAcceptLogin() {
  return useMutation({
    mutationFn: async (payload: AcceptLoginPayload) => {
      const res = await apiClient.post<ApiSuccess<TokenData>>('/family/invitations/accept/login', payload)
      return res.data.data
    },
    onSuccess: completeAuth,
  })
}

// POST /family/invitations/accept/google — memakai tiket Google (cookie
// allstar_signup) yang sama dengan alur Google pendaftaran biasa.
export function useAcceptGoogle() {
  return useMutation({
    mutationFn: async (payload: AcceptGooglePayload) => {
      const res = await apiClient.post<ApiSuccess<TokenData>>('/family/invitations/accept/google', payload)
      return res.data.data
    },
    onSuccess: completeAuth,
  })
}
