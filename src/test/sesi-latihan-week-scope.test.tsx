import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { useAuthStore } from '@/features/auth/store'
import { SesiLatihanPage } from '@/pages/sesi-latihan'

// A Head Coach / admin (sessions.manage) must see every session of the week, not only the ones
// they coach — otherwise they cannot follow up or mark a session diliburkan. A coach sees only theirs.
const ROOTS = ['http://localhost:8000/api/v1', 'http://localhost/api/v1']
let mineParams: (string | null)[] = []

function login(roles: { slug: string; name: string }[], permissions: string[]) {
  useAuthStore.setState({ user: { id: 'u1', name: 'U', email: 'u@x', status: 'active', roles, permissions } as never, isAuthenticated: true })
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/sesi-latihan']}>
        <SesiLatihanPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  mineParams = []
  server.use(
    ...ROOTS.map((root) =>
      http.get(`${root}/sessions`, ({ request }) => {
        mineParams.push(new URL(request.url).searchParams.get('mine'))
        return HttpResponse.json({ data: { week_start: '2026-12-21', items: [] }, message: 'ok' })
      }),
    ),
  )
})

describe('Sesi latihan — week list scope', () => {
  it('a coach asks for their own sessions only (mine=true)', async () => {
    login([{ slug: 'coach', name: 'Pelatih' }], ['sessions.read', 'sessions.update'])
    renderPage()
    await screen.findByText('Belum ada sesi minggu ini.')
    expect(mineParams).toContain('true')
    expect(mineParams).not.toContain('false')
  })

  it('a Head Coach with sessions.manage asks for all sessions (mine=false)', async () => {
    login([{ slug: 'head-coach', name: 'Head Coach' }], ['sessions.read', 'sessions.update', 'sessions.manage'])
    renderPage()
    await screen.findByText('Belum ada sesi minggu ini.')
    expect(mineParams).toContain('false')
    expect(mineParams).not.toContain('true')
  })

  it('super admin (blanket access) asks for all sessions (mine=false)', async () => {
    login([{ slug: 'super-admin', name: 'Super Admin' }], [])
    renderPage()
    await screen.findByText('Belum ada sesi minggu ini.')
    expect(mineParams).toContain('false')
  })
})
