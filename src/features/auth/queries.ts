import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/client'
import { useAuthStore } from './store'
import { toAuthUser } from './usePermission'
import type { ApiSuccess, TokenData } from '@/shared/api/types'

// POST /auth/login
export function useLogin() {
  const setAuth = useAuthStore((s) => s.setAuth)

  return useMutation({
    mutationFn: async (credentials: { email: string; password: string }) => {
      const res = await apiClient.post<ApiSuccess<TokenData>>('/auth/login', credentials)
      const data = res.data.data

      // The login payload carries no roles or permissions, so the UI would be
      // permission-blind until the next reload. Fetch the full identity once.
      const me = await apiClient.get<ApiSuccess<Record<string, unknown>>>('/auth/me', {
        headers: { Authorization: `Bearer ${data.access_token}` },
      })
      return { ...data, user: toAuthUser(me.data.data) }
    },
    onSuccess: (data) => {
      setAuth(data.user, data.access_token)
    },
  })
}

// POST /auth/logout
// The browser session ends even if the server call fails (offline, expired
// token): leaving a user "half signed in" is worse than a stale server token,
// which expires on its own. Cached queries go too, so the next person on this
// device never sees the previous user's data.
export function useLogout() {
  const clearAuth = useAuthStore((s) => s.clearAuth)
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async () => {
      await apiClient.post('/auth/logout')
    },
    onSettled: () => {
      clearAuth()
      queryClient.clear()
    },
  })
}

// POST /auth/forgot-password
export function useForgotPassword() {
  return useMutation({
    mutationFn: async (payload: { email: string }) => {
      const res = await apiClient.post<ApiSuccess<null>>('/auth/forgot-password', payload)
      return res.data
    },
  })
}

// POST /auth/reset-password
export function useResetPassword() {
  return useMutation({
    mutationFn: async (payload: { token: string; password: string }) => {
      const res = await apiClient.post<ApiSuccess<null>>('/auth/reset-password', payload)
      return res.data
    },
  })
}

// POST /auth/accept-invitation
export function useAcceptInvitation() {
  return useMutation({
    mutationFn: (data: { token: string; password: string }) =>
      apiClient.post('/auth/accept-invitation', data).then((r) => r.data),
  })
}

// GET /auth/verify-email?token=TOKEN
export function useVerifyEmail() {
  return useMutation({
    mutationFn: async (token: string) => {
      const res = await apiClient.get<ApiSuccess<null>>('/auth/verify-email', {
        params: { token },
      })
      return res.data
    },
  })
}

// POST /auth/resend-verification
export function useResendVerification() {
  return useMutation({
    mutationFn: async (payload: { email: string }) => {
      const res = await apiClient.post<ApiSuccess<null>>('/auth/resend-verification', payload)
      return res.data
    },
  })
}
