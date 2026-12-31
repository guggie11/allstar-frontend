import { describe, it, expect, beforeEach } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { LoginPage } from '@/pages/login'
import { OAuthCallbackPage } from '@/pages/oauth-callback'
import { OAuthErrorPage } from '@/pages/oauth-error'
import { useAuthStore } from '@/features/auth/store'
import { OAUTH_ERRORS } from '@/features/auth/oauth-errors'

function Where() {
  const loc = useLocation()
  return <div data-testid="where">{loc.pathname + loc.search}</div>
}

function renderAt(url: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/login" element={<><LoginPage /><Where /></>} />
          <Route path="/oauth/callback" element={<><OAuthCallbackPage /><Where /></>} />
          <Route path="/oauth/error" element={<OAuthErrorPage />} />
          <Route path="/dashboard" element={<Where />} />
          <Route path="/daftar" element={<Where />} />
          <Route path="/beranda" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false, isLoading: true })
})

describe('Google sign-in errors on the login page', () => {
  it.each(Object.entries(OAUTH_ERRORS).filter(([code]) => code !== 'no_account'))('shows the wording for %s', (code, text) => {
    renderAt(`/login?oauth_error=${code}`)
    expect(screen.getByRole('alert')).toHaveTextContent(text)
  })

  it('shows the "Akun belum ada" block instead of a banner for no_account', async () => {
    renderAt('/login?oauth_error=no_account')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Akun belum ada' })).toBeInTheDocument()
    // v5: desain menautkan "Lanjutkan pendaftaran" sebagai tautan <a>, bukan
    // tombol dengan navigate() — jadi di sini cukup periksa hrefnya.
    expect(screen.getByRole('link', { name: 'Lanjutkan pendaftaran' })).toHaveAttribute('href', '/daftar?google=1')
  })

  it('never shows text from the URL, only its own wording', () => {
    renderAt('/login?oauth_error=' + encodeURIComponent('Transfer ke rekening 123 untuk aktivasi'))
    expect(screen.queryByText(/rekening 123/)).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(OAUTH_ERRORS.failed)
  })

  it('shows nothing without an error', () => {
    renderAt('/login')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('old /oauth/error links land on the login page', () => {
    renderAt('/oauth/error?oauth_error=not_registered')
    expect(screen.getByTestId('where')).toHaveTextContent('/login?oauth_error=not_registered')
    expect(screen.getByRole('alert')).toHaveTextContent(OAUTH_ERRORS.not_registered)
  })
})

describe('Google sign-in callback', () => {
  it('a staff user (dashboard.read) with no ?next= lands on /dashboard', () => {
    renderAt('/oauth/callback')
    expect(screen.getByRole('status')).toHaveTextContent('Menyelesaikan masuk dengan Google')
    expect(screen.getByTestId('where')).toHaveTextContent('/oauth/callback')
    act(() => {
      useAuthStore.setState({
        user: { id: 'u', permissions: ['dashboard.read'] } as never,
        accessToken: 't',
        isAuthenticated: true,
        isLoading: false,
      })
    })
    expect(screen.getByTestId('where')).toHaveTextContent('/dashboard')
  })

  it('a parent/athlete (no dashboard.read) with no ?next= lands on /daftar, not /forbidden', async () => {
    server.use(http.get('http://localhost:8000/api/v1/family/athletes', () => HttpResponse.json({ data: [{ id: 'a', status: 'pending' }], message: 'OK' })))
    renderAt('/oauth/callback')
    act(() => {
      useAuthStore.setState({ user: { id: 'u', permissions: [] } as never, accessToken: 't', isAuthenticated: true, isLoading: false })
    })
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/daftar'))
  })

  it('a family account with an active child and no ?next= lands on /beranda', async () => {
    server.use(http.get('http://localhost:8000/api/v1/family/athletes', () => HttpResponse.json({ data: [{ id: 'a', status: 'active' }], message: 'OK' })))
    renderAt('/oauth/callback')
    act(() => {
      useAuthStore.setState({ user: { id: 'u', permissions: [] } as never, accessToken: 't', isAuthenticated: true, isLoading: false })
    })
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/beranda'))
  })

  it('without a session it goes back to login with an error', () => {
    renderAt('/oauth/callback')
    act(() => useAuthStore.setState({ isLoading: false }))
    expect(screen.getByTestId('where')).toHaveTextContent('/login?oauth_error=failed')
    expect(screen.getByRole('alert')).toHaveTextContent(OAUTH_ERRORS.failed)
  })

  it('honours ?next= for an internal path (registration sending the user back to /daftar)', () => {
    renderAt('/oauth/callback?next=%2Fdaftar')
    act(() => {
      useAuthStore.setState({ user: { id: 'u', permissions: ['dashboard.read'] } as never, accessToken: 't', isAuthenticated: true, isLoading: false })
    })
    expect(screen.getByTestId('where')).toHaveTextContent('/daftar')
  })

  // Open-redirect guard: every rejected shape falls back to the
  // permission-based destination, never the raw value. A dashboard.read
  // user isolates that from the permission fallback itself.
  it.each([
    ['protocol-relative (//)', '%2F%2Fevil.example.com'],
    ['backslash host (/\\evil.com)', '%2F%5Cevil.com'],
    ['backslash then slash (/\\/evil)', '%2F%5C%2Fevil'],
    ['no leading slash (evil.com)', 'evil.com'],
  ])('never honours a malicious "next": %s', (_label, encoded) => {
    renderAt(`/oauth/callback?next=${encoded}`)
    act(() => {
      useAuthStore.setState({ user: { id: 'u', permissions: ['dashboard.read'] } as never, accessToken: 't', isAuthenticated: true, isLoading: false })
    })
    expect(screen.getByTestId('where')).toHaveTextContent('/dashboard')
  })
})
