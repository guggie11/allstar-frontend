import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { DaftarPage } from '@/pages/daftar'
import { useAuthStore } from '@/features/auth/store'

const BASE = 'http://localhost:8000/api/v1'

function renderAt(url: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/daftar" element={<DaftarPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  useAuthStore.setState({ user: { id: 'u1', name: 'Rina', permissions: [] } as never, accessToken: 'tok', isAuthenticated: true, isLoading: false })
})

describe('Status pendaftaran orang tua — trial & decision (kontrak /registration/me)', () => {
  it('kind parent: tombol "Profil anak" tampil di halaman status', async () => {
    server.use(
      http.get(`${BASE}/registration/me`, () =>
        HttpResponse.json({
          data: {
            kind: 'parent', name: 'Rina Dewi', email: 'rina@test.com', phone: '0812', relation: 'Ibu', email_verified: true,
            athletes: [{
              id: 'a1', name: 'Kirana Dewi', birth_date: '2018-03-03', sex: 'P', experience: 'none', previous_club: null, gear: 'advice',
              health_condition: null, allergy: null, injury: null, emergency_same_as_account: true, emergency_name: null, emergency_phone: null,
              program_id: 'p1', is_self: false, age: 8, age_category: 'Anak', program_name: 'Reguler Weekend', status: 'trial',
              reg_no: 'REG-2612-0051', submitted_at: '2026-12-10T03:00:00Z', media_consent: false,
              trial: { date: '2026-12-26', start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5', coach_name: 'Dani' },
              decision: null,
            }],
          },
          message: 'OK',
        }),
      ),
    )
    renderAt('/daftar')
    expect(await screen.findByRole('link', { name: 'Profil anak' })).toHaveAttribute('href', '/profil-anak')
    expect(screen.getByRole('button', { name: /Daftarkan anak lain/ })).toBeInTheDocument()
  })

  it('kind self (atlet dewasa): tombol "Profil saya" tampil, tanpa "Daftarkan anak lain"', async () => {
    server.use(
      http.get(`${BASE}/registration/me`, () =>
        HttpResponse.json({
          data: {
            kind: 'self', name: 'Bima Pratama', email: 'bima@test.com', phone: '0812', relation: null, email_verified: true,
            athletes: [{
              id: 'a9', name: 'Bima Pratama', birth_date: '2000-01-10', sex: 'L', experience: 'club', previous_club: null, gear: 'complete',
              health_condition: null, allergy: null, injury: null, emergency_same_as_account: true, emergency_name: null, emergency_phone: null,
              program_id: 'p1', is_self: true, age: 25, age_category: 'Dewasa', program_name: 'Reguler Weekend', status: 'active',
              reg_no: 'REG-2612-0070', submitted_at: '2026-12-01T03:00:00Z', media_consent: false, trial: null, decision: null,
            }],
          },
          message: 'OK',
        }),
      ),
    )
    renderAt('/daftar')
    expect(await screen.findByRole('link', { name: 'Profil saya' })).toHaveAttribute('href', '/profil-anak')
    expect(screen.queryByRole('button', { name: /Daftarkan anak lain/ })).not.toBeInTheDocument()
  })

  it('tahap jadwal menampilkan kartu "Sesi coba" dengan hari-tanggal, jam, tempat, coach', async () => {
    server.use(
      http.get(`${BASE}/registration/me`, () =>
        HttpResponse.json({
          data: {
            kind: 'parent', name: 'Rina Dewi', email: 'rina@test.com', phone: '0812', relation: 'Ibu', email_verified: true,
            athletes: [{
              id: 'a1', name: 'Kirana Dewi', birth_date: '2018-03-03', sex: 'P', experience: 'none', previous_club: null, gear: 'advice',
              health_condition: null, allergy: null, injury: null, emergency_same_as_account: true, emergency_name: null, emergency_phone: null,
              program_id: 'p1', is_self: false, age: 8, age_category: 'Anak', program_name: 'Reguler Weekend', status: 'trial',
              reg_no: 'REG-2612-0051', submitted_at: '2026-12-10T03:00:00Z', media_consent: false,
              trial: { date: '2026-12-26', start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5', coach_name: 'Dani' },
              decision: null,
            }],
          },
          message: 'OK',
        }),
      ),
    )
    renderAt('/daftar')
    expect(await screen.findByText('Lucky Square Lt. 5')).toBeInTheDocument()
    expect(screen.getByText('Dani')).toBeInTheDocument()
    expect(screen.getAllByText(/Sesi coba/).length).toBeGreaterThan(0)
  })

  it('tahap selesai (ditolak) menampilkan alasan & saran dari decision', async () => {
    server.use(
      http.get(`${BASE}/registration/me`, () =>
        HttpResponse.json({
          data: {
            kind: 'parent', name: 'Yuni Hidayat', email: 'yuni@test.com', phone: '0815', relation: 'Ibu', email_verified: true,
            athletes: [{
              id: 'a8', name: 'Fajar Hidayat', birth_date: '2014-02-15', sex: 'L', experience: 'self_taught', previous_club: null, gear: 'complete',
              health_condition: null, allergy: null, injury: null, emergency_same_as_account: true, emergency_name: null, emergency_phone: null,
              program_id: 'p1', is_self: false, age: 12, age_category: 'Pra-remaja', program_name: 'Fun Holiday', status: 'declined',
              reg_no: 'REG-2611-0028', submitted_at: '2026-11-20T03:00:00Z', media_consent: false,
              trial: null,
              decision: { reason: 'Tidak hadir sesi coba 2 kali', note: 'Silakan daftar lagi untuk periode berikutnya.' },
            }],
          },
          message: 'OK',
        }),
      ),
    )
    renderAt('/daftar')
    expect(await screen.findByText('Tidak hadir sesi coba 2 kali')).toBeInTheDocument()
    expect(screen.getByText(/Silakan daftar lagi untuk periode berikutnya\./)).toBeInTheDocument()
  })
})
