import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { QueryClientProvider, QueryClient } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { LoginPage } from '@/pages/login'
import { useAuthStore } from '@/features/auth/store'

const BASE = 'http://localhost:8000/api/v1'

function Where() {
  const loc = useLocation()
  return <div data-testid="where">{loc.pathname}</div>
}

function renderLogin() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/dashboard" element={<Where />} />
          <Route path="/daftar" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function loginAs(permissions: string[]) {
  server.use(
    http.post(`${BASE}/auth/login`, () =>
      HttpResponse.json({
        data: { access_token: 'tok', token_type: 'bearer', user: { id: '1', name: 'Test', email: 'a@b.com', status: 'active' } },
        message: 'OK',
      }),
    ),
    http.get(`${BASE}/auth/me`, () =>
      HttpResponse.json({ data: { id: '1', name: 'Test', email: 'a@b.com', status: 'active', roles: [], permissions }, message: 'OK' }),
    ),
  )
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Email'), 'a@b.com')
  await user.type(screen.getByLabelText('Kata sandi'), 'secret')
  await user.click(screen.getByRole('button', { name: /^masuk$/i }))
}

describe('post-login redirect by permission', () => {
  beforeEach(() => {
    useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false, isLoading: false })
  })

  it('sends a staff account (dashboard.read) to /dashboard', async () => {
    renderLogin()
    await loginAs(['dashboard.read'])
    expect(await screen.findByTestId('where')).toHaveTextContent('/dashboard')
  })

  it('sends a parent/athlete account (no dashboard.read) to /daftar', async () => {
    renderLogin()
    await loginAs(['registration.read'])
    expect(await screen.findByTestId('where')).toHaveTextContent('/daftar')
  })
})
