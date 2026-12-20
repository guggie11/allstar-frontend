import { describe, it, expect } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { LoginPage } from '@/pages/login'
import { ForgotPasswordPage } from '@/pages/forgot-password'
import { server } from './mocks/server'

const BASE = 'http://localhost:8000/api/v1'

function renderLogin() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/dashboard" element={<div>dashboard</div>} />
          <Route path="/daftar" element={<div>daftar</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function renderForgot() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/forgot-password']}>
        <Routes>
          <Route path="/login" element={<div>login</div>} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('LoginPage — gaya desain v5 (papan 08 "Masuk")', () => {
  it('shows/hides the password with the toggle button (desain: tombol Lihat/Sembunyi)', async () => {
    renderLogin()
    const user = userEvent.setup()
    const pw = screen.getByPlaceholderText('Minimal 8 karakter')
    expect(pw).toHaveAttribute('type', 'password')
    expect(screen.getByRole('button', { name: 'Tampilkan kata sandi' })).toHaveAttribute('aria-pressed', 'false')
    await user.click(screen.getByRole('button', { name: 'Tampilkan kata sandi' }))
    expect(pw).toHaveAttribute('type', 'text')
    expect(screen.getByRole('button', { name: 'Sembunyikan kata sandi' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'Sembunyikan kata sandi' }))
    expect(pw).toHaveAttribute('type', 'password')
  })

  // Deviation #2 (brief): server belum punya opsi "ingat saya" (sesi selalu
  // disimpan lewat cookie refresh) — kotak centang yang tidak melakukan
  // apa-apa dihilangkan sepenuhnya, bukan ditampilkan dan diabaikan.
  it('has no "ingat saya di perangkat ini" checkbox (server has no such option)', () => {
    renderLogin()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.queryByText(/ingat saya/i)).not.toBeInTheDocument()
  })

  // Deviation #3 (brief): jangan menolak sandi <8 karakter di klien — akun
  // lama bisa punya sandi lebih pendek. Sabotase: isi sandi 4 karakter dan
  // pastikan panggilan API tetap terjadi, bukan diblokir validasi klien.
  it('does not block a short password at submit time (legacy accounts)', async () => {
    let called = false
    server.use(
      http.post(`${BASE}/auth/login`, () => {
        called = true
        return HttpResponse.json({
          data: { access_token: 't', token_type: 'bearer', user: { id: '1', name: 'T', email: 'a@b.com', status: 'active' } },
          message: 'OK',
        })
      }),
    )
    renderLogin()
    const user = userEvent.setup()
    await user.type(screen.getByPlaceholderText('nama@email.com'), 'a@b.com')
    await user.type(screen.getByPlaceholderText('Minimal 8 karakter'), 'abcd')
    await user.click(screen.getByRole('button', { name: /^masuk$/i }))
    await waitFor(() => expect(called).toBe(true))
    expect(screen.queryByText(/minimal 8 karakter/i)).not.toBeInTheDocument()
  })

  it('only complains "Isi kata sandi." for an empty password, never a length rule', async () => {
    renderLogin()
    const user = userEvent.setup()
    await user.type(screen.getByPlaceholderText('nama@email.com'), 'a@b.com')
    await user.click(screen.getByRole('button', { name: /^masuk$/i }))
    expect(await screen.findByText('Isi kata sandi.')).toBeInTheDocument()
  })

  it('the forgot-password link points at the dedicated /forgot-password route', () => {
    renderLogin()
    expect(screen.getByRole('link', { name: 'Lupa kata sandi?' })).toHaveAttribute('href', '/forgot-password')
  })
})

describe('ForgotPasswordPage — tata letak sama (panel foto + kartu)', () => {
  it('renders the same photo-panel + tabs layout as /login', () => {
    renderForgot()
    expect(screen.getByRole('link', { name: /ke beranda/i })).toHaveAttribute('href', '/')
    expect(screen.getByRole('heading', { name: 'Atur ulang kata sandi' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '← Kembali ke Masuk' })).toHaveAttribute('href', '/login')
  })

  it('never reveals whether the email is registered, success or not', async () => {
    server.use(http.post(`${BASE}/auth/forgot-password`, () => HttpResponse.json({ data: null, message: 'OK' })))
    renderForgot()
    const user = userEvent.setup()
    await user.type(screen.getByPlaceholderText('nama@email.com'), 'ada@email.com')
    await user.click(screen.getByRole('button', { name: /kirim tautan/i }))
    expect(await screen.findByRole('status')).toHaveTextContent('Tautan atur ulang sudah dikirim ke')
  })

  it('shows the same "sudah terkirim" status even when the server call fails', async () => {
    server.use(
      http.post(`${BASE}/auth/forgot-password`, () =>
        HttpResponse.json({ error: { code: 'SERVER_ERROR', message: 'boom', details: [], request_id: 'x' } }, { status: 500 }),
      ),
    )
    renderForgot()
    const user = userEvent.setup()
    await user.type(screen.getByPlaceholderText('nama@email.com'), 'tidakterdaftar@email.com')
    await user.click(screen.getByRole('button', { name: /kirim tautan/i }))
    expect(await screen.findByRole('status')).toHaveTextContent('Tautan atur ulang sudah dikirim ke')
  })
})
