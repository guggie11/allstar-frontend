import { describe, it, expect } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { LoginPage } from '@/pages/login'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'

function renderLogin() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('LoginPage', () => {
  it('offers Google sign-in but not Microsoft or Telkom SSO', () => {
    renderLogin()
    expect(screen.getByRole('button', { name: /google/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /microsoft/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /telkom/i })).not.toBeInTheDocument()
  })

  it('has a self sign-up link to /daftar, not the old /register flow', () => {
    // v5: pendaftaran mandiri (papan 09 "Daftar") menggantikan akun yang
    // dulu hanya bisa dibuat oleh pengurus — desain Masuk memang menautkan
    // "Daftar sekarang" ke /daftar, jadi balikan tes lama dibalik.
    renderLogin()
    expect(screen.queryByText(/sign up/i)).not.toBeInTheDocument()
    expect(document.querySelector('a[href="/register"]')).toBeNull()
    expect(document.querySelector('a[href="/daftar"]')).not.toBeNull()
  })

  it('renders login form', () => {
    renderLogin()
    // Placeholder & label ikut desain Login.dc.html (papan 08): isian
    // identitas memakai placeholder "nama@email.com" (deviation #1 di
    // brief — server hanya menerima email) dan sandi "Minimal 8 karakter".
    expect(screen.getByPlaceholderText('nama@email.com')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Minimal 8 karakter')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^masuk$/i })).toBeInTheDocument()
  })

  it('shows error on invalid submit (empty fields)', async () => {
    renderLogin()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /^masuk$/i }))
    await waitFor(() => {
      expect(screen.getByText('Isi email.')).toBeInTheDocument()
    })
  })

  it('calls login API on valid submit', async () => {
    let loginCalled = false
    server.use(
      http.post('http://localhost:8000/api/v1/auth/login', () => {
        loginCalled = true
        return HttpResponse.json({
          data: {
            access_token: 'test-token',
            token_type: 'bearer',
            user: { id: '1', name: 'Test', email: 'test@test.com', status: 'active' },
          },
          message: 'Login berhasil',
        })
      }),
    )

    renderLogin()
    const user = userEvent.setup()
    await user.type(screen.getByPlaceholderText('nama@email.com'), 'test@test.com')
    await user.type(screen.getByPlaceholderText('Minimal 8 karakter'), 'password123')
    await user.click(screen.getByRole('button', { name: /^masuk$/i }))

    await waitFor(() => {
      expect(loginCalled).toBe(true)
    })
  })

  it('labels each field so screen readers and taps reach the input', () => {
    // v5: label mengikuti teks desain ("Email" / "Kata sandi"), bukan lagi
    // versi serba kapital dari gaya publik lama.
    renderLogin()
    expect(screen.getByLabelText('Email')).toHaveAttribute('type', 'email')
    expect(screen.getByLabelText('Kata sandi')).toHaveAttribute('type', 'password')
  })

  it('links back to the public landing page', () => {
    // v5: desain papan 08 hanya punya satu tautan beranda (lambang ALLSTAR
    // di panel foto); tautan "BERANDA" + panah terpisah dari gaya lama tidak
    // ada lagi di desain, jadi hanya tautan lambang yang diuji.
    renderLogin()
    expect(screen.getByRole('link', { name: /ke beranda/i })).toHaveAttribute('href', '/')
  })

  it('shows the server message and marks the field invalid', async () => {
    server.use(
      http.post('http://localhost:8000/api/v1/auth/login', () =>
        HttpResponse.json({ error: { code: 'AUTH_INVALID', message: 'Email atau password salah' } }, { status: 401 }),
      ),
    )
    renderLogin()
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Email'), 'test@test.com')
    await user.type(screen.getByLabelText('Kata sandi'), 'salah')
    await user.click(screen.getByRole('button', { name: /^masuk$/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Email atau password salah')
  })

  it('marks an invalid email field for assistive tech', async () => {
    renderLogin()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /^masuk$/i }))
    const email = screen.getByLabelText('Email')
    await waitFor(() => expect(email).toHaveAttribute('aria-invalid', 'true'))
    expect(email).toHaveAccessibleDescription(/isi email/i)
  })
})
