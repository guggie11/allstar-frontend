import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { PendaftaranPage } from '@/pages/pendaftaran'
import { usePermission } from '@/features/auth/usePermission'

const BASE = 'http://localhost:8000/api/v1/admin/registrations'

// Sama seperti PermissionRoute di src/app/router.tsx: tanpa `registration.review`
// halaman /pendaftaran tidak pernah dirender, pengguna dilempar ke /forbidden.
const granted = new Set<string>()
vi.mock('@/features/auth/usePermission', () => ({
  usePermission: (slug: string) => granted.has(slug),
}))

function PermissionRoute({ children, permission }: { children: React.ReactNode; permission: string }) {
  const allowed = usePermission(permission)
  if (!allowed) return <Navigate to="/forbidden" replace />
  return <>{children}</>
}

function renderAt(url: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route
            path="/pendaftaran"
            element={
              <PermissionRoute permission="registration.review">
                <PendaftaranPage />
              </PermissionRoute>
            }
          />
          <Route path="/forbidden" element={<div>halaman-forbidden</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Izin halaman /pendaftaran', () => {
  it('tanpa registration.review dilempar ke /forbidden', () => {
    granted.clear()
    renderAt('/pendaftaran')
    expect(screen.getByText('halaman-forbidden')).toBeInTheDocument()
    expect(screen.queryByText('Proses pendaftaran')).not.toBeInTheDocument()
  })

  it('dengan registration.review merender halaman', async () => {
    granted.clear()
    granted.add('registration.review')
    server.use(
      http.get(`${BASE}/`, () => HttpResponse.json({ data: { items: [], counts: { semua: 0, baru: 0, jadwal: 0, asesmen: 0, keputusan: 0, selesai: 0, baru_menunggu_2_hari: 0 }, total: 0, page: 1, per_page: 50 }, message: 'OK' })),
    )
    renderAt('/pendaftaran')
    expect(await screen.findByText('Proses pendaftaran')).toBeInTheDocument()
  })
})
