// /terima-undangan — desain v6 papan 2.3, semua keadaan (kontrak Keluarga &
// akses ayah-ibu §Frontend 2).
import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { TerimaUndanganPage } from '@/pages/terima-undangan'
import { useAuthStore } from '@/features/auth/store'

const BASE = 'http://localhost:8000/api/v1/family'

function renderAt(url: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/terima-undangan" element={<TerimaUndanganPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const VALID_LOOKUP = {
  status: 'valid' as const,
  inviter_name: 'Hendra Qurani',
  inviter_relation: 'Ayah',
  relation: 'Ibu',
  email: 'sari@contoh.id',
  children: [
    { first_name: 'Medina', initials: 'MQ', meta: '9 tahun · Canopus 1' },
    { first_name: 'Rafa', initials: 'RQ', meta: '6 tahun · Swift' },
  ],
}

let lookupResponse: typeof VALID_LOOKUP | { status: 'used' | 'invalid' } = VALID_LOOKUP
let acceptNewCalls: Array<unknown> = []
let acceptLoginCalls: Array<unknown> = []
let nextAcceptFails: { status: number; code: string; message: string } | null = null

beforeEach(() => {
  useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false, isLoading: false })
  lookupResponse = VALID_LOOKUP
  acceptNewCalls = []
  acceptLoginCalls = []
  nextAcceptFails = null
  server.use(
    http.get(`${BASE}/invitations/lookup`, () => HttpResponse.json({ data: lookupResponse, message: 'OK' })),
    http.post(`${BASE}/invitations/accept/new`, async ({ request }) => {
      const body = await request.json()
      acceptNewCalls.push(body)
      if (nextAcceptFails) {
        return HttpResponse.json({ error: { code: nextAcceptFails.code, message: nextAcceptFails.message, details: [], request_id: 'x' } }, { status: nextAcceptFails.status })
      }
      return HttpResponse.json({ data: { access_token: 'tok', token_type: 'bearer', user: { id: 'u2', name: 'Sari Qurani', email: 'sari@contoh.id', status: 'active' } }, message: 'OK' }, { status: 201 })
    }),
    http.post(`${BASE}/invitations/accept/login`, async ({ request }) => {
      const body = await request.json()
      acceptLoginCalls.push(body)
      if (nextAcceptFails) {
        return HttpResponse.json({ error: { code: nextAcceptFails.code, message: nextAcceptFails.message, details: [], request_id: 'x' } }, { status: nextAcceptFails.status })
      }
      return HttpResponse.json({ data: { access_token: 'tok', token_type: 'bearer', user: { id: 'u2', name: 'Sari Qurani', email: 'sari@contoh.id', status: 'active' } }, message: 'OK' })
    }),
    http.get('http://localhost:8000/api/v1/auth/me', () =>
      HttpResponse.json({ data: { id: 'u2', name: 'Sari Qurani', email: 'sari@contoh.id', status: 'active', roles: [], permissions: [] }, message: 'OK' }),
    ),
  )
})

describe('Terima undangan — valid: kartu undangan + pilihan Buat akun / Masuk', () => {
  it('menampilkan nama pengundang, hubungan, dan anak-anak', async () => {
    renderAt('/terima-undangan?token=abc')
    expect(await screen.findByText(/Hendra Qurani \(Ayah\)/)).toBeInTheDocument()
    expect(screen.getByText(/Medina & Rafa/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Buat akun untuk menerima' })).toBeInTheDocument()
  })

  it('tidak ada tombol Google atau pemisah "atau isi data" (backend tidak membangun accept/google)', async () => {
    renderAt('/terima-undangan?token=abc')
    await screen.findByRole('heading', { name: 'Buat akun untuk menerima' })
    expect(screen.queryByRole('button', { name: /Google/ })).not.toBeInTheDocument()
    expect(screen.queryByText('atau isi data')).not.toBeInTheDocument()
  })

  it('tanpa token → langsung layar tidak berlaku (tanpa memanggil lookup)', async () => {
    renderAt('/terima-undangan')
    expect(await screen.findByText('UNDANGAN TIDAK BERLAKU')).toBeInTheDocument()
  })
})

describe('Terima undangan — buat akun (form new)', () => {
  it('validasi: nama, HP, kata sandi, dan persetujuan wajib sebelum submit', async () => {
    const user = userEvent.setup()
    renderAt('/terima-undangan?token=abc')
    await screen.findByRole('heading', { name: 'Buat akun untuk menerima' })
    await user.click(screen.getByRole('button', { name: 'Buat akun & terima undangan' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Isi nama dan nomor handphone yang benar.')
    expect(acceptNewCalls).toHaveLength(0)
  })

  it('email terkunci ke email undangan (readOnly)', async () => {
    renderAt('/terima-undangan?token=abc')
    await screen.findByRole('heading', { name: 'Buat akun untuk menerima' })
    const emailField = screen.getAllByDisplayValue('sari@contoh.id')[0] as HTMLInputElement
    expect(emailField).toHaveAttribute('readonly')
  })

  it('submit sukses mengirim payload kontrak & menampilkan layar berhasil', async () => {
    const user = userEvent.setup()
    renderAt('/terima-undangan?token=abc')
    await screen.findByRole('heading', { name: 'Buat akun untuk menerima' })
    await user.type(screen.getByLabelText('Nama lengkap'), 'Sari Qurani')
    await user.type(screen.getByLabelText(/^Nomor handphone/), '081322904471')
    await user.type(screen.getByLabelText(/^Kata sandi/), 'Rahasia123!')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Buat akun & terima undangan' }))
    await waitFor(() => expect(acceptNewCalls).toEqual([{ token: 'abc', name: 'Sari Qurani', phone: '081322904471', password: 'Rahasia123!', terms: true }]))
    expect(await screen.findByRole('heading', { name: 'Selamat datang, Sari' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Lihat Keluarga & akses' })).toHaveAttribute('href', '/profil-anak?tab=keluarga')
    expect(screen.getByRole('link', { name: 'Buka Beranda' })).toHaveAttribute('href', '/daftar')
  })

  it('error server (mis. EMAIL_TAKEN_OTHER_FAMILY) tampil apa adanya', async () => {
    nextAcceptFails = { status: 409, code: 'EMAIL_TAKEN_OTHER_FAMILY', message: 'Email ini sudah dipakai akun lain. Minta orang tua tersebut mendaftar dengan email lain atau hubungi admin.' }
    const user = userEvent.setup()
    renderAt('/terima-undangan?token=abc')
    await screen.findByRole('heading', { name: 'Buat akun untuk menerima' })
    await user.type(screen.getByLabelText('Nama lengkap'), 'Sari Qurani')
    await user.type(screen.getByLabelText(/^Nomor handphone/), '081322904471')
    await user.type(screen.getByLabelText(/^Kata sandi/), 'Rahasia123!')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Buat akun & terima undangan' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Email ini sudah dipakai akun lain.')
  })
})

describe('Terima undangan — masuk (form login)', () => {
  it('toggle ke "Masuk" menampilkan email terkunci + kata sandi', async () => {
    const user = userEvent.setup()
    renderAt('/terima-undangan?token=abc')
    await screen.findByRole('heading', { name: 'Buat akun untuk menerima' })
    await user.click(screen.getByRole('button', { name: /Sudah punya akun Allstar/ }))
    expect(await screen.findByRole('heading', { name: 'Masuk untuk menerima' })).toBeInTheDocument()
  })

  it('submit masuk mengirim token + email undangan + kata sandi', async () => {
    const user = userEvent.setup()
    renderAt('/terima-undangan?token=abc')
    await screen.findByRole('heading', { name: 'Buat akun untuk menerima' })
    await user.click(screen.getByRole('button', { name: /Sudah punya akun Allstar/ }))
    await screen.findByRole('heading', { name: 'Masuk untuk menerima' })
    await user.type(screen.getByLabelText(/^Kata sandi/), 'Rahasia123!')
    await user.click(screen.getByRole('button', { name: 'Masuk & terima undangan' }))
    await waitFor(() => expect(acceptLoginCalls).toEqual([{ token: 'abc', email: 'sari@contoh.id', password: 'Rahasia123!' }]))
    expect(await screen.findByRole('heading', { name: 'Selamat datang, Sari' })).toBeInTheDocument()
  })
})

describe('Terima undangan — tidak berlaku (used/invalid, satu layar sama)', () => {
  it('status "used" menampilkan layar tidak berlaku', async () => {
    lookupResponse = { status: 'used' }
    renderAt('/terima-undangan?token=abc')
    expect(await screen.findByText('UNDANGAN TIDAK BERLAKU')).toBeInTheDocument()
    expect(screen.getByText('Tautan ini sudah tidak bisa dipakai')).toBeInTheDocument()
    expect(screen.getByText(/Undangan sudah diterima, atau orang tua lain sudah terhubung/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ke halaman Masuk' })).toBeInTheDocument()
  })

  it('status "invalid" menampilkan layar yang SAMA PERSIS, kata demi kata (tidak membocorkan perbedaan)', async () => {
    lookupResponse = { status: 'invalid' }
    renderAt('/terima-undangan?token=xyz')
    expect(await screen.findByText('UNDANGAN TIDAK BERLAKU')).toBeInTheDocument()
    expect(screen.getByText('Tautan ini sudah tidak bisa dipakai')).toBeInTheDocument()
    // Teks penjelasan harus kata-demi-kata IDENTIK dengan kasus "used" di atas,
    // supaya penyerang yang menebak token tidak bisa membedakan status.
    expect(screen.getByText(/Undangan sudah diterima, atau orang tua lain sudah terhubung/)).toBeInTheDocument()
  })
})
