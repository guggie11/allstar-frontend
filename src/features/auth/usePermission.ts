import { useAuthStore } from '@/features/auth/store'
import { apiClient } from '@/shared/api/client'

interface PermissionCarrier {
  permissions?: string[]
  roles?: Array<{ slug?: string; name?: string }>
}

/**
 * Decide a single permission.
 *
 * Pure so it can be tested without a store. Fails closed: a payload without a
 * `permissions` array grants nothing. The previous implementation treated any
 * active user as holding every permission, which made every check in the UI
 * decorative.
 */
export function evaluatePermission(user: unknown, slug: string): boolean {
  if (!user) return false

  const carrier = user as PermissionCarrier

  // Super admin keeps blanket access regardless of explicit grants.
  if (carrier.roles?.some((r) => r.slug === 'super-admin' || r.name === 'Super Admin')) {
    return true
  }

  return Array.isArray(carrier.permissions) && carrier.permissions.includes(slug)
}

export function usePermission(slug: string): boolean {
  const user = useAuthStore((s) => s.user)
  return evaluatePermission(user, slug)
}

/**
 * Where a freshly authenticated user lands next.
 *
 * Staff accounts hold `dashboard.read`; parents and athletes never do, so
 * sending them to /dashboard would just bounce them straight to /forbidden.
 * Shared by the login form and the OAuth callback (src/pages/login,
 * src/pages/oauth-callback) so the rule can't drift between the two entry
 * points into the app.
 *
 * Coach-type accounts (coach / head-coach, review item 6) land on their own
 * Beranda (/coach — papan 4.1) instead of the admin dashboard, even though
 * they hold `dashboard.read` too (head-coach also runs Kelola pelatihan).
 * Super admin keeps going to /dashboard regardless of any coach role it
 * might also carry.
 */
export function postAuthDestination(user: unknown): string {
  const carrier = user as PermissionCarrier | null
  const isSuperAdmin = !!carrier?.roles?.some((r) => r.slug === 'super-admin' || r.name === 'Super Admin')
  const isCoachType = !isSuperAdmin && !!carrier?.roles?.some((r) => r.slug === 'coach' || r.slug === 'head-coach')
  if (isCoachType) return '/coach'
  return evaluatePermission(user, 'dashboard.read') ? '/dashboard' : '/daftar'
}

/**
 * postAuthDestination, plus one rule that needs the server: a family account
 * whose registration already went through (at least one child `active`) lands
 * on its Beranda instead of the Pendaftaran page it no longer needs. Pending/
 * trial/draft-only families and accounts without children keep going to
 * /daftar. If the child list cannot be read, fall back to /daftar — the
 * Pendaftaran page works for every family account.
 */
export async function resolvePostAuthDestination(user: unknown): Promise<string> {
  const base = postAuthDestination(user)
  if (base !== '/daftar') return base
  try {
    const res = await apiClient.get<{ data: Array<{ status?: string }> }>('/family/athletes')
    return res.data.data.some((a) => a.status === 'active') ? '/beranda' : base
  } catch (err) {
    console.warn('Daftar anak gagal dimuat setelah login; arahkan ke /daftar.', err)
    return base
  }
}

/**
 * Shape a /auth/me payload for the auth store.
 *
 * Copying only id/name/email/status silently dropped `roles` and
 * `permissions`, so every permission check saw an empty set — super admin
 * ended up with no admin tabs at all.
 */
export function toAuthUser(me: Record<string, unknown>) {
  return {
    id: me.id as string,
    name: me.name as string,
    email: me.email as string,
    status: me.status as string,
    roles: (me.roles as PermissionCarrier['roles']) ?? [],
    permissions: (me.permissions as string[]) ?? [],
  }
}
