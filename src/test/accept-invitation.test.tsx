// /accept-invitation — restyle desain v6 papan 2.3 (kontrak
// undangan-google.md §Frontend 2): kartu undangan, "Lanjut dengan Google",
// pemisah "atau buat kata sandi", lalu form kata sandi yang sudah ada.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { AcceptInvitationPage } from '@/pages/accept-invitation'

const BASE = 'http://localhost:8000/api/v1/auth'

function renderAt(url: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/accept-invitation" element={<AcceptInvitationPage />} />
          <Route path="/login" element={<span data-testid="login-page">Masuk</span>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

let acceptCalls: Array<unknown> = []
let nextAcceptFails: { status: number; code: string; message: string } | null = null

beforeEach(() => {
  acceptCalls = []
  nextAcceptFails = null
  server.use(
    http.post(`${BASE}/accept-invitation`, async ({ request }) => {
      const body = await request.json()
      acceptCalls.push(body)
      if (nextAcceptFails) {
        return HttpResponse.json(
          { error: { code: nextAcceptFails.code, message: nextAcceptFails.message, details: [], request_id: 'x' } },
          { status: nextAcceptFails.status },
        )
      }
      return HttpResponse.json({ data: null, message: 'OK' })
    }),
  )
})

describe('Accept invitation — kartu undangan + tombol Google (desain 2.3)', () => {
  it('menampilkan kop undangan, tombol Google, dan pemisah "atau buat kata sandi"', () => {
    renderAt('/accept-invitation?token=abc')
    expect(screen.getByRole('heading', { name: 'Anda diundang ke Klub ALLSTAR Inline Skate' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Lanjut dengan Google/ })).toBeInTheDocument()
    expect(screen.getByText('atau buat kata sandi')).toBeInTheDocument()
  })

  it('owner fix: badge undangan netral "UNDANGAN AKUN" (halaman dipakai coach MAUPUN pegawai)', () => {
    renderAt('/accept-invitation?token=abc')
    expect(screen.getByText('UNDANGAN AKUN')).toBeInTheDocument()
    expect(screen.queryByText('UNDANGAN PEGAWAI')).not.toBeInTheDocument()
  })

  it('klik "Lanjut dengan Google" membawa token + kind=account ke start URL backend', async () => {
    const user = userEvent.setup()
    const real = window.location
    const stub = { ...buildLocationStub(real) }
    Object.defineProperty(window, 'location', { value: stub, writable: true, configurable: true })
    renderAt('/accept-invitation?token=abc')
    await user.click(screen.getByRole('button', { name: /Lanjut dengan Google/ }))
    expect(stub.href).toBe('/api/v1/auth/oauth/google?intent=invite&kind=account&token=abc')
    Object.defineProperty(window, 'location', { value: real, writable: true, configurable: true })
  })

  it('tanpa token → layar tidak berlaku', () => {
    renderAt('/accept-invitation')
    expect(screen.getByText('UNDANGAN TIDAK BERLAKU')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ke halaman Masuk' })).toBeInTheDocument()
  })
})

describe('Accept invitation — form kata sandi (sudah ada, direstyle)', () => {
  it('validasi kata sandi lemah tampil sebagai error field', async () => {
    const user = userEvent.setup()
    renderAt('/accept-invitation?token=abc')
    await user.type(screen.getByLabelText(/^Kata sandi/), 'lemah')
    await user.type(screen.getByLabelText(/^Ulangi kata sandi/), 'lemah')
    await user.click(screen.getByRole('button', { name: /Buat kata sandi/ }))
    expect(await screen.findByText(/Minimal 8 karakter/)).toBeInTheDocument()
    expect(acceptCalls).toHaveLength(0)
  })

  it('kata sandi tidak sama ditolak', async () => {
    const user = userEvent.setup()
    renderAt('/accept-invitation?token=abc')
    await user.type(screen.getByLabelText(/^Kata sandi/), 'Rahasia123!')
    await user.type(screen.getByLabelText(/^Ulangi kata sandi/), 'Lain123!')
    await user.click(screen.getByRole('button', { name: /Buat kata sandi/ }))
    expect(await screen.findByText('Kata sandi tidak sama')).toBeInTheDocument()
    expect(acceptCalls).toHaveLength(0)
  })

  it('submit sukses mengirim token + kata sandi, lalu layar berhasil → tautan ke Masuk', async () => {
    const user = userEvent.setup()
    renderAt('/accept-invitation?token=abc')
    await user.type(screen.getByLabelText(/^Kata sandi/), 'Rahasia123!')
    await user.type(screen.getByLabelText(/^Ulangi kata sandi/), 'Rahasia123!')
    await user.click(screen.getByRole('button', { name: /Buat kata sandi/ }))
    await waitFor(() => expect(acceptCalls).toEqual([{ token: 'abc', password: 'Rahasia123!' }]))
    expect(await screen.findByRole('heading', { name: 'Akun berhasil diaktifkan' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ke halaman Masuk' })).toHaveAttribute('href', '/login')
  })

  it('token kedaluwarsa/invalid dari server → layar tidak berlaku', async () => {
    nextAcceptFails = { status: 400, code: 'INVALID_TOKEN', message: 'Invalid or expired invitation token' }
    const user = userEvent.setup()
    renderAt('/accept-invitation?token=abc')
    await user.type(screen.getByLabelText(/^Kata sandi/), 'Rahasia123!')
    await user.type(screen.getByLabelText(/^Ulangi kata sandi/), 'Rahasia123!')
    await user.click(screen.getByRole('button', { name: /Buat kata sandi/ }))
    expect(await screen.findByText('UNDANGAN TIDAK BERLAKU')).toBeInTheDocument()
  })

  it('error server lain (bukan token) tampil sebagai alert, form tetap ada', async () => {
    nextAcceptFails = { status: 409, code: 'SOME_OTHER_ERROR', message: 'Sesuatu yang lain gagal' }
    const user = userEvent.setup()
    renderAt('/accept-invitation?token=abc')
    await user.type(screen.getByLabelText(/^Kata sandi/), 'Rahasia123!')
    await user.type(screen.getByLabelText(/^Ulangi kata sandi/), 'Rahasia123!')
    await user.click(screen.getByRole('button', { name: /Buat kata sandi/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Sesuatu yang lain gagal')
    expect(screen.getByLabelText(/^Kata sandi/)).toBeInTheDocument()
  })

  it('akun yang dinonaktifkan admin (403 ACCOUNT_DISABLED) menampilkan pesan backend, bukan layar tidak berlaku', async () => {
    nextAcceptFails = { status: 403, code: 'ACCOUNT_DISABLED', message: 'Akun ini sedang dinonaktifkan. Hubungi pengurus klub.' }
    const user = userEvent.setup()
    renderAt('/accept-invitation?token=abc')
    await user.type(screen.getByLabelText(/^Kata sandi/), 'Rahasia123!')
    await user.type(screen.getByLabelText(/^Ulangi kata sandi/), 'Rahasia123!')
    await user.click(screen.getByRole('button', { name: /Buat kata sandi/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Akun ini sedang dinonaktifkan')
    expect(screen.queryByText('UNDANGAN TIDAK BERLAKU')).not.toBeInTheDocument()
  })
})

describe('Accept invitation — kembali dari Google dengan ?oauth_error=… (tanpa token, sesuai backend)', () => {
  it('?oauth_error=email_mismatch menampilkan layar tersendiri dengan alamat yang disamarkan', async () => {
    renderAt('/accept-invitation?oauth_error=email_mismatch&masked=a%2A%2A%40contoh.id')
    expect(await screen.findByText('LANJUT DENGAN GOOGLE GAGAL')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Undangan ini untuk a**@contoh.id')
  })

  it('?oauth_error=expired menampilkan pesan generik di layar tersendiri', async () => {
    renderAt('/accept-invitation?oauth_error=expired')
    expect(await screen.findByText('LANJUT DENGAN GOOGLE GAGAL')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Waktu lanjut dengan Google habis')
  })

  it('?oauth_error=disabled menyebut akun nonaktif', async () => {
    renderAt('/accept-invitation?oauth_error=disabled')
    expect(await screen.findByText('LANJUT DENGAN GOOGLE GAGAL')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Akun ini sedang nonaktif')
  })
})

function buildLocationStub(real: Location) {
  return {
    href: real.href,
    origin: real.origin,
    protocol: real.protocol,
    host: real.host,
    hostname: real.hostname,
    port: real.port,
    pathname: real.pathname,
    search: real.search,
    hash: real.hash,
    assign: vi.fn(),
    replace: vi.fn(),
    reload: vi.fn(),
  }
}
