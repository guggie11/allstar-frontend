import { Navigate, useSearchParams } from 'react-router-dom'

/** Older links: the login page now shows Google sign-in errors itself. */
export function OAuthErrorPage() {
  const [params] = useSearchParams()
  const code = params.get('oauth_error') ?? 'failed'
  return <Navigate to={`/login?oauth_error=${encodeURIComponent(code)}`} replace />
}
