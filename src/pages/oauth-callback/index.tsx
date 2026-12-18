import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useAuthStore } from '@/features/auth/store'
import '@/shared/styles/brand.css'
import '../login/login.css'

/** Only an internal path ("/x"), never a protocol-relative one ("//evil.com"). */
function safeNext(raw: string | null): string | null {
  if (!raw) return null
  if (!raw.startsWith('/') || raw.startsWith('//')) return null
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
  const next = safeNext(params.get('next'))

  useEffect(() => {
    if (isLoading) return
    void navigate(isAuthenticated ? next ?? '/dashboard' : '/login?oauth_error=failed', { replace: true })
  }, [isLoading, isAuthenticated, next, navigate])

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
