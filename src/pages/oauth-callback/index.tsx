import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useAuthStore } from '@/features/auth/store'
import '@/shared/styles/brand.css'
import '../login/login.css'

/**
 * Google sends the browser here with the session in an httpOnly cookie, never
 * a token in the URL. AuthProvider already trades that cookie for a token on
 * load; this page waits for it rather than asking again (a second refresh
 * would reuse a rotated token and end every session).
 */
export function OAuthCallbackPage() {
  const navigate = useNavigate()
  const isLoading = useAuthStore((s) => s.isLoading)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)

  useEffect(() => {
    if (isLoading) return
    void navigate(isAuthenticated ? '/dashboard' : '/login?oauth_error=failed', { replace: true })
  }, [isLoading, isAuthenticated, navigate])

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
