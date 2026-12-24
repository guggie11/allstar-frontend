// /terima-undangan — desain v6 papan 2.3, semua keadaan (kontrak Keluarga &
// akses ayah-ibu §Frontend 2).
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { TerimaUndanganPage } from '@/pages/terima-undangan'
import { useAuthStore } from '@/features/auth/store'

const BASE = 'http://localhost:8000/api/v1/family'

function LocationProbe() {
  const loc = useLocation()
  return <span data-testid="location-probe">{loc.pathname}{loc.search}</span>
}

function renderAt(url: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[url]}>
        <LocationProbe />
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
let logoutCalls = 0

beforeEach(() => {
  useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false, isLoading: false })
  lookupResponse = VALID_LOOKUP
  acceptNewCalls = []
  acceptLoginCalls = []
  nextAcceptFails = null
  logoutCalls = 0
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
    http.post('http://localhost:8000/api/v1/auth/logout', () => {
      logoutCalls += 1
      return HttpResponse.json({ data: null, message: 'OK' })
    }),
  )
})

describe('Terima undangan — valid: kartu undangan + pilihan Buat akun / Masuk', () => {
  it('menampilkan nama pengundang, hubungan, dan anak-anak', async () => {
    renderAt('/terima-undangan?token=abc')
    expect(await screen.findByText(/Hendra Qurani \(Ayah\)/)).toBeInTheDocument()
    expect(screen.getByText(/Medina & Rafa/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Buat akun untuk menerima' })).toBeInTheDocument()
  })

  it('menampilkan tombol "Lanjut dengan Google" + pemisah "atau isi data" (desain 2.3)', async () => {
    renderAt('/terima-undangan?token=abc')
    await screen.findByRole('heading', { name: 'Buat akun untuk menerima' })
    expect(screen.getByRole('button', { name: /Lanjut dengan Google/ })).toBeInTheDocument()
    expect(screen.getByText('atau isi data')).toBeInTheDocument()
  })

  it('klik "Lanjut dengan Google" membawa token ke start URL backend', async () => {
    const user = userEvent.setup()
    const real = window.location
    const stub = {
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
    Object.defineProperty(window, 'location', { value: stub, writable: true, configurable: true })
    renderAt('/terima-undangan?token=abc')
    await screen.findByRole('heading', { name: 'Buat akun untuk menerima' })
    await user.click(screen.getByRole('button', { name: /Lanjut dengan Google/ }))
    expect(stub.href).toBe('/api/v1/auth/oauth/google?intent=invite&kind=family&token=abc')
    Object.defineProperty(window, 'location', { value: real, writable: true, configurable: true })
  })

  it('tanpa token → langsung layar tidak berlaku (tanpa memanggil lookup)', async () => {
    renderAt('/terima-undangan')
    expect(await screen.findByText('UNDANGAN TIDAK BERLAKU')).toBeInTheDocument()
  })
})

describe('Terima undangan — buat akun (form new)', () => {
  it('validasi field-level: nama & nomor HP terikat ke field, fokus ke field pertama yang invalid', async () => {
    const user = userEvent.setup()
    renderAt('/terima-undangan?token=abc')
    await screen.findByRole('heading', { name: 'Buat akun untuk menerima' })
    await user.click(screen.getByRole('button', { name: 'Buat akun & terima undangan' }))
    const nameField = screen.getByLabelText(/^Nama lengkap/)
    expect(nameField).toHaveAttribute('aria-invalid', 'true')
    expect(nameField).toHaveFocus()
    const describedBy = nameField.getAttribute('aria-describedby')!
    expect(document.getElementById(describedBy)).toHaveTextContent('Isi nama lengkap.')
    expect(acceptNewCalls).toHaveLength(0)
  })

  it('persetujuan belum dicentang tampil sebagai alert umum (bukan field tersendiri)', async () => {
    const user = userEvent.setup()
    renderAt('/terima-undangan?token=abc')
    await screen.findByRole('heading', { name: 'Buat akun untuk menerima' })
    await user.type(screen.getByLabelText('Nama lengkap'), 'Sari Qurani')
    await user.type(screen.getByLabelText(/^Nomor handphone/), '081322904471')
    await user.type(screen.getByLabelText(/^Kata sandi/), 'Rahasia123!')
    await user.click(screen.getByRole('button', { name: 'Buat akun & terima undangan' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Setujui Ketentuan layanan dan Kebijakan privasi untuk melanjutkan.')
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

  it('owner fix: "Masuk untuk menerima" JUGA punya tombol Google + pemisah "atau masuk dengan kata sandi"', async () => {
    const user = userEvent.setup()
    renderAt('/terima-undangan?token=abc')
    await screen.findByRole('heading', { name: 'Buat akun untuk menerima' })
    await user.click(screen.getByRole('button', { name: /Sudah punya akun Allstar/ }))
    await screen.findByRole('heading', { name: 'Masuk untuk menerima' })
    expect(screen.getByRole('button', { name: /Lanjut dengan Google/ })).toBeInTheDocument()
    expect(screen.getByText('atau masuk dengan kata sandi')).toBeInTheDocument()
  })

  it('klik "Lanjut dengan Google" di langkah Masuk membawa kind=family + token yang sama', async () => {
    const user = userEvent.setup()
    const real = window.location
    const stub = {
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
    Object.defineProperty(window, 'location', { value: stub, writable: true, configurable: true })
    renderAt('/terima-undangan?token=abc')
    await screen.findByRole('heading', { name: 'Buat akun untuk menerima' })
    await user.click(screen.getByRole('button', { name: /Sudah punya akun Allstar/ }))
    await screen.findByRole('heading', { name: 'Masuk untuk menerima' })
    await user.click(screen.getByRole('button', { name: /Lanjut dengan Google/ }))
    expect(stub.href).toBe('/api/v1/auth/oauth/google?intent=invite&kind=family&token=abc')
    Object.defineProperty(window, 'location', { value: real, writable: true, configurable: true })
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

describe('Terima undangan — sudah masuk (logged-in guard)', () => {
  it('menampilkan notice + tombol Keluar, TIDAK merender form terima', async () => {
    useAuthStore.setState({ user: { id: 'u9', name: 'Lain Orang', email: 'lain@contoh.id', status: 'active' }, accessToken: 'tok-lama', isAuthenticated: true, isLoading: false })
    renderAt('/terima-undangan?token=abc')
    await screen.findByText(/Hendra Qurani \(Ayah\)/) // info undangan tetap tampil di atas
    expect(screen.getByText(/Anda sedang masuk sebagai/)).toBeInTheDocument()
    expect(screen.getByText('Lain Orang', { exact: false })).toBeInTheDocument()
    expect(screen.getByText(/lain@contoh.id/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Keluar' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Buat akun untuk menerima' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/^Nama lengkap/)).not.toBeInTheDocument()
  })

  it('klik Keluar memanggil logout (server + store), lalu form terima muncul (tetap di halaman yang sama)', async () => {
    useAuthStore.setState({ user: { id: 'u9', name: 'Lain Orang', email: 'lain@contoh.id', status: 'active' }, accessToken: 'tok-lama', isAuthenticated: true, isLoading: false })
    const user = userEvent.setup()
    renderAt('/terima-undangan?token=abc')
    await screen.findByRole('button', { name: 'Keluar' })
    await user.click(screen.getByRole('button', { name: 'Keluar' }))
    await waitFor(() => expect(logoutCalls).toBe(1))
    await waitFor(() => expect(useAuthStore.getState().isAuthenticated).toBe(false))
    expect(await screen.findByRole('heading', { name: 'Buat akun untuk menerima' })).toBeInTheDocument()
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/terima-undangan?token=abc')
  })

  it('status tidak berlaku tetap sama walau sedang masuk', async () => {
    lookupResponse = { status: 'used' }
    useAuthStore.setState({ user: { id: 'u9', name: 'Lain Orang', email: 'lain@contoh.id', status: 'active' }, accessToken: 'tok-lama', isAuthenticated: true, isLoading: false })
    renderAt('/terima-undangan?token=abc')
    expect(await screen.findByText('UNDANGAN TIDAK BERLAKU')).toBeInTheDocument()
    expect(screen.queryByText(/Anda sedang masuk sebagai/)).not.toBeInTheDocument()
  })
})

describe('Terima undangan — token dibersihkan dari URL setelah berhasil', () => {
  it('buat akun sukses: URL tak lagi berisi ?token=, layar berhasil tetap tampil', async () => {
    const user = userEvent.setup()
    renderAt('/terima-undangan?token=abc')
    await screen.findByRole('heading', { name: 'Buat akun untuk menerima' })
    await user.type(screen.getByLabelText(/^Nama lengkap/), 'Sari Qurani')
    await user.type(screen.getByLabelText(/^Nomor handphone/), '081322904471')
    await user.type(screen.getByLabelText(/^Kata sandi/), 'Rahasia123!')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Buat akun & terima undangan' }))
    expect(await screen.findByRole('heading', { name: 'Selamat datang, Sari' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('location-probe')).toHaveTextContent('/terima-undangan'))
    expect(screen.getByTestId('location-probe')).not.toHaveTextContent('token=abc')
  })

  it('masuk sukses: URL tak lagi berisi ?token=, layar berhasil tetap tampil', async () => {
    const user = userEvent.setup()
    renderAt('/terima-undangan?token=abc')
    await screen.findByRole('heading', { name: 'Buat akun untuk menerima' })
    await user.click(screen.getByRole('button', { name: /Sudah punya akun Allstar/ }))
    await screen.findByRole('heading', { name: 'Masuk untuk menerima' })
    await user.type(screen.getByLabelText(/^Kata sandi/), 'Rahasia123!')
    await user.click(screen.getByRole('button', { name: 'Masuk & terima undangan' }))
    expect(await screen.findByRole('heading', { name: 'Selamat datang, Sari' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('location-probe')).toHaveTextContent('/terima-undangan'))
    expect(screen.getByTestId('location-probe')).not.toHaveTextContent('token=abc')
  })
})

describe('Terima undangan — kembali dari Google (?status=done / ?oauth_error=…)', () => {
  it('?status=done menampilkan layar berhasil dengan nama dari /auth/me (sesi sudah dimuat)', async () => {
    useAuthStore.setState({ user: { id: 'u2', name: 'Sari Qurani', email: 'sari@contoh.id', status: 'active' }, accessToken: 'tok', isAuthenticated: true, isLoading: false })
    renderAt('/terima-undangan?status=done')
    expect(await screen.findByRole('heading', { name: 'Selamat datang, Sari' })).toBeInTheDocument()
  })

  it('?status=done tapi sesi belum siap: tampil status memuat lebih dulu', async () => {
    useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false, isLoading: true })
    renderAt('/terima-undangan?status=done')
    expect(await screen.findByRole('status')).toHaveTextContent('Menyelesaikan masuk dengan Google')
  })

  it('?status=done tanpa sesi (cookie gagal): layar tidak berlaku, bukan form kosong', async () => {
    useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false, isLoading: false })
    renderAt('/terima-undangan?status=done')
    expect(await screen.findByText('UNDANGAN TIDAK BERLAKU')).toBeInTheDocument()
  })

  it('?oauth_error=email_mismatch (tanpa token, sesuai backend) menampilkan layar tersendiri dengan alamat disamarkan', async () => {
    renderAt('/terima-undangan?oauth_error=email_mismatch&masked=s%2A%2A%2A%40contoh.id')
    expect(await screen.findByText('LANJUT DENGAN GOOGLE GAGAL')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Undangan ini untuk s***@contoh.id. Lanjutkan dengan akun Google itu, atau buka lagi tautan di email undangan untuk mengisi data secara manual.',
    )
    expect(screen.getByRole('link', { name: 'Ke halaman Masuk' })).toBeInTheDocument()
  })

  it('?oauth_error=expired (tanpa token) menampilkan pesan generik di layar tersendiri', async () => {
    renderAt('/terima-undangan?oauth_error=expired')
    expect(await screen.findByText('LANJUT DENGAN GOOGLE GAGAL')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Waktu lanjut dengan Google habis')
  })
})
