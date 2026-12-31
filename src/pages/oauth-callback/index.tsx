import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useAuthStore } from '@/features/auth/store'
import { postAuthDestination, resolvePostAuthDestination } from '@/features/auth/usePermission'
import '@/shared/styles/brand.css'
import '../login/login.css'

/**
 * Only a same-origin internal path ("/x") is ever honoured, never one that
 * would make the browser leave the app:
 *  - "//evil.com" is protocol-relative (no scheme needed, browser treats it
 *    as a new host).
 *  - "/\evil.com" and "/\/evil" — a leading backslash right after the first
 *    slash. Some browsers (notably older Chromium/WebKit paths and most
 *    URL parsers) silently normalise a backslash to a forward slash, so
 *    "/\evil.com" becomes "//evil.com" by the time it reaches the address
 *    bar — the same open-redirect as the double-slash case, just spelled
 *    differently.
 */
function safeNext(raw: string | null): string | null {
  if (!raw) return null
  if (raw[0] !== '/') return null
  if (raw[1] === '/' || raw[1] === '\\') return null
  return raw
}

/**
 * Google sends the browser here with the session in an httpOnly cookie, never
 * a token in the URL. AuthProvider already trades that cookie for a token on
 * load; this page waits for it rather than asking again (a second refresh
 * would reuse a rotated token and end every session).
 */
export function OAuthCallbackPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const isLoading = useAuthStore((s) => s.isLoading)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const user = useAuthStore((s) => s.user)
  const next = safeNext(params.get('next'))

  useEffect(() => {
    if (isLoading) return
    // No ?next= (plain "sign in with Google", not a registration hand-off):
    // same rule as the password form — dashboard.read decides, or this
    // parent/athlete account ends up at /forbidden instead of /daftar.
    // A family account with an active child goes to /beranda instead.
    if (!isAuthenticated) {
      void navigate('/login?oauth_error=failed', { replace: true })
      return
    }
    if (next) {
      void navigate(next, { replace: true })
      return
    }
    // Staff/coach destinations need no server round-trip.
    const base = postAuthDestination(user)
    if (base !== '/daftar') {
      void navigate(base, { replace: true })
      return
    }
    let cancelled = false
    void resolvePostAuthDestination(user).then((dest) => {
      if (!cancelled) void navigate(dest, { replace: true })
    })
    return () => {
      cancelled = true
    }
  }, [isLoading, isAuthenticated, next, user, navigate])

  return (
    <div className="lg">
      <main className="lg-main" style={{ minHeight: '100vh' }}>
        <div className="lg-card" role="status" style={{ alignItems: 'center', textAlign: 'center', gap: 16 }}>
          <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
          <p className="lg-sub">Menyelesaikan masuk dengan Google…</p>
        </div>
      </main>
    </div>
  )
}
