import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/client'
import { useAuthStore } from '@/features/auth/store'
import { toAuthUser } from '@/features/auth/usePermission'
import type { ApiSuccess, TokenData } from '@/shared/api/types'
import type {
  AccountCreatePayload,
  AthleteOut,
  AthletePayload,
  GoogleAccountCreatePayload,
  GoogleSignupDetails,
  LevelOption,
  ProgramOption,
  RegistrationOut,
  SubmitPayload,
} from './types'

// Shared by every endpoint that creates or renews the session (account
// creation, Google account creation): same pattern as useLogin — the token
// payload has no roles, so /auth/me is fetched once more after it.
async function completeAuth(data: TokenData) {
  const me = await apiClient.get<ApiSuccess<Record<string, unknown>>>('/auth/me', {
    headers: { Authorization: `Bearer ${data.access_token}` },
  })
  useAuthStore.getState().setAuth(toAuthUser(me.data.data), data.access_token)
}

// GET /registration/programs — public, shown before an account exists.
export function usePrograms() {
  return useQuery({
    queryKey: ['registration', 'programs'],
    queryFn: async () => {
      const res = await apiClient.get<ApiSuccess<ProgramOption[]>>('/registration/programs')
      return res.data.data
    },
  })
}

// GET /registration/levels — public, level kelas aktif untuk select "Level
// terakhir" (member lama, kontrak §Daftar).
export function useRegistrationLevels() {
  return useQuery({
    queryKey: ['registration', 'levels'],
    queryFn: async () => {
      const res = await apiClient.get<ApiSuccess<LevelOption[]>>('/registration/levels')
      return res.data.data
    },
  })
}

// POST /registration/account — manual step 1.
export function useCreateAccount() {
  return useMutation({
    mutationFn: async (payload: AccountCreatePayload) => {
      const res = await apiClient.post<ApiSuccess<TokenData>>('/registration/account', payload)
      return res.data.data
    },
    onSuccess: completeAuth,
  })
}

// GET /registration/google — name + email Google gave back after the
// `?intent=register` redirect. 410 REGISTRATION_GOOGLE_EXPIRED if the
// signup ticket is gone.
export function useGoogleSignupDetails(enabled: boolean) {
  return useQuery({
    queryKey: ['registration', 'google'],
    queryFn: async () => {
      const res = await apiClient.get<ApiSuccess<GoogleSignupDetails>>('/registration/google')
      return res.data.data
    },
    enabled,
    retry: false,
  })
}

// POST /registration/google/account — step 1 with Google.
export function useCreateGoogleAccount() {
  return useMutation({
    mutationFn: async (payload: GoogleAccountCreatePayload) => {
      const res = await apiClient.post<ApiSuccess<TokenData>>('/registration/google/account', payload)
      return res.data.data
    },
    onSuccess: completeAuth,
  })
}

// GET /registration/me — the signed-in account's own registration state.
export function useRegistrationMe(enabled = true) {
  return useQuery({
    queryKey: ['registration', 'me'],
    queryFn: async () => {
      const res = await apiClient.get<ApiSuccess<RegistrationOut>>('/registration/me')
      return res.data.data
    },
    enabled,
    retry: false,
  })
}

// POST /registration/resend-verification — needs an authenticated session;
// distinct from /auth/resend-verification (that one takes an email address
// for someone who is not signed in).
export function useResendRegistrationVerification() {
  return useMutation({
    mutationFn: async () => {
      const res = await apiClient.post<ApiSuccess<null>>('/registration/resend-verification')
      return res.data
    },
  })
}

function invalidateMe(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: ['registration', 'me'] })
}

// PATCH /registration/me {relation} — akun lama tanpa hubungan (NULL) harus
// memilih Ayah/Ibu sebelum bisa mengundang orang tua kedua (kontrak Keluarga
// & akses, §needs_relation).
export function usePatchRelation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (relation: 'Ayah' | 'Ibu') => {
      const res = await apiClient.patch<ApiSuccess<RegistrationOut>>('/registration/me', { relation })
      return res.data.data
    },
    onSuccess: () => {
      invalidateMe(queryClient)
      void queryClient.invalidateQueries({ queryKey: ['family', 'members'] })
    },
  })
}

// POST /registration/athletes
export function useAddAthlete() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: AthletePayload) => {
      const res = await apiClient.post<ApiSuccess<AthleteOut>>('/registration/athletes', payload)
      return res.data.data
    },
    onSuccess: () => invalidateMe(queryClient),
  })
}

// PUT /registration/athletes/{id}
export function useUpdateAthlete() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: AthletePayload }) => {
      const res = await apiClient.put<ApiSuccess<AthleteOut>>(`/registration/athletes/${id}`, payload)
      return res.data.data
    },
    onSuccess: () => invalidateMe(queryClient),
  })
}

// DELETE /registration/athletes/{id}
export function useDeleteAthlete() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`/registration/athletes/${id}`)
    },
    onSuccess: () => invalidateMe(queryClient),
  })
}

// POST /registration/submit
export function useSubmitRegistration() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: SubmitPayload) => {
      const res = await apiClient.post<ApiSuccess<RegistrationOut>>('/registration/submit', payload)
      return res.data.data
    },
    onSuccess: () => invalidateMe(queryClient),
  })
}
