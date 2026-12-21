// Daftar — alur orang tua: pilihan hubungan hanya Ayah/Ibu (tanpa Wali) dan
// sakelar "Undang {ayah|ibu} untuk ikut memantau (opsional)" (kontrak
// Keluarga & akses ayah-ibu, desain v6 papan 2.2 "inv2").
import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { DaftarPage } from '@/pages/daftar'
import { useAuthStore } from '@/features/auth/store'

const BASE = 'http://localhost:8000/api/v1'

function makeBackend() {
  const account = { kind: 'parent' as const, name: '', email: '', phone: '', relation: null as string | null, email_verified: true }
  const athletes: Array<Record<string, unknown>> = []
  const PROGRAM = { id: 'prog-1', name: 'Reguler Weekend', kind: 'weekend', schedule: 'Sabtu & Minggu · 10.00–12.00' }
  let seq = 1
  return {
    account,
    athletes,
    program: PROGRAM,
    nextId: () => `ath-${seq++}`,
  }
}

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

describe('Daftar (orang tua) — hubungan Ayah/Ibu tanpa Wali + undangan opsional', () => {
  const backend = makeBackend()
  let invitationCalls: Array<{ email: string }> = []
  let submitCalls: Array<unknown> = []
  let nextInvitationFails: { status: number; code: string; message: string } | null = null

  beforeEach(() => {
    backend.account.email_verified = true
    backend.athletes.length = 0
    invitationCalls = []
    submitCalls = []
    nextInvitationFails = null
    useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false, isLoading: false })
    server.use(
      http.get(`${BASE}/registration/programs`, () => HttpResponse.json({ data: [backend.program], message: 'OK' })),
      http.post(`${BASE}/registration/account`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>
        Object.assign(backend.account, { name: body.name, email: body.email, phone: body.phone, relation: body.relation })
        return HttpResponse.json(
          { data: { access_token: 'tok', token_type: 'bearer', user: { id: 'u1', name: body.name, email: body.email, status: 'active' } }, message: 'OK' },
          { status: 201 },
        )
      }),
      http.get(`${BASE}/auth/me`, () =>
        HttpResponse.json({ data: { id: 'u1', name: backend.account.name, email: backend.account.email, status: 'active', roles: [], permissions: [] }, message: 'OK' }),
      ),
      http.get(`${BASE}/registration/me`, () =>
        HttpResponse.json({ data: { ...backend.account, athletes: backend.athletes }, message: 'OK' }),
      ),
      http.post(`${BASE}/registration/athletes`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>
        const age = 2026 - Number((body.birth_date as string).slice(0, 4))
        const a = {
          id: backend.nextId(), name: body.name, birth_date: body.birth_date, age, age_category: 'Anak (7–9)',
          sex: body.sex, experience: body.experience, previous_club: body.previous_club ?? null, gear: body.gear,
          health_condition: body.health_condition ?? null, allergy: body.allergy ?? null, injury: body.injury ?? null,
          emergency_same_as_account: body.emergency_same_as_account, emergency_name: body.emergency_name ?? null,
          emergency_phone: body.emergency_phone ?? null, program_id: body.program_id, program_name: backend.program.name,
          status: 'draft', reg_no: null, submitted_at: null, media_consent: false, is_self: false,
        }
        backend.athletes.push(a)
        return HttpResponse.json({ data: a, message: 'OK' }, { status: 201 })
      }),
      http.post(`${BASE}/registration/submit`, async ({ request }) => {
        const body = await request.json()
        submitCalls.push(body)
        backend.athletes.forEach((a, i) => {
          a.status = 'pending'
          a.reg_no = `REG-2612-${String(i + 1).padStart(4, '0')}`
        })
        return HttpResponse.json({ data: { ...backend.account, athletes: backend.athletes }, message: 'OK' })
      }),
      http.post(`${BASE}/family/invitations`, async ({ request }) => {
        const body = (await request.json()) as { email: string }
        invitationCalls.push(body)
        if (nextInvitationFails) {
          return HttpResponse.json({ error: { code: nextInvitationFails.code, message: nextInvitationFails.message, details: [], request_id: 'x' } }, { status: nextInvitationFails.status })
        }
        return HttpResponse.json({ data: null, message: 'Undangan terkirim' }, { status: 201 })
      }),
    )
  })

  async function fillAkunAndKid(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: /Saya orang tua, ingin mendaftarkan anak/ }))
    await screen.findByRole('heading', { name: 'Buat akun orang tua' })
    await user.click(screen.getByRole('radio', { name: 'Ayah' }))
    await user.type(screen.getByLabelText(/^Nama lengkap/), 'Hendra Qurani')
    await user.type(screen.getByLabelText(/^Nomor handphone/), '081234567890')
    await user.type(screen.getByLabelText(/^Email/), 'hendra@contoh.id')
    await user.type(screen.getByLabelText(/^Kata sandi/), 'Rahasia123!')
  }

  it('pilihan hubungan hanya Ayah dan Ibu, tidak ada Wali', async () => {
    const user = userEvent.setup()
    renderAt('/daftar')
    await user.click(await screen.findByRole('button', { name: /Saya orang tua, ingin mendaftarkan anak/ }))
    await screen.findByRole('heading', { name: 'Buat akun orang tua' })
    const radios = screen.getAllByRole('radio')
    expect(radios.map((r) => r.textContent)).toEqual(['Ayah', 'Ibu'])
    expect(screen.queryByRole('radio', { name: 'Wali' })).not.toBeInTheDocument()
  })

  it('sakelar undangan tertutup secara default: teks "Bisa juga nanti..." tampil, tidak ada field email', async () => {
    const user = userEvent.setup()
    renderAt('/daftar')
    await user.click(await screen.findByRole('button', { name: /Saya orang tua, ingin mendaftarkan anak/ }))
    await screen.findByRole('heading', { name: 'Buat akun orang tua' })
    expect(screen.getByText(/Bisa juga nanti dari Profil anak/)).toBeInTheDocument()
    expect(screen.queryByLabelText(/^Email ibu/)).not.toBeInTheDocument()
  })

  it('mengaktifkan sakelar menampilkan field "Email {ayah|ibu}" sesuai hubungan terpilih', async () => {
    const user = userEvent.setup()
    renderAt('/daftar')
    await user.click(await screen.findByRole('button', { name: /Saya orang tua, ingin mendaftarkan anak/ }))
    await screen.findByRole('heading', { name: 'Buat akun orang tua' })
    await user.click(screen.getByRole('radio', { name: 'Ayah' }))
    await user.click(screen.getByRole('switch'))
    expect(screen.getByLabelText(/^Email ibu/)).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Ibu' }))
    expect(screen.getByLabelText(/^Email ayah/)).toBeInTheDocument()
  })

  it('sakelar ON tapi email kosong/tak valid memblokir langkah dengan error di field, bukan alert umum', async () => {
    const user = userEvent.setup()
    renderAt('/daftar')
    await user.click(await screen.findByRole('button', { name: /Saya orang tua, ingin mendaftarkan anak/ }))
    await screen.findByRole('heading', { name: 'Buat akun orang tua' })
    await user.type(screen.getByLabelText(/^Nama lengkap/), 'Hendra Qurani')
    await user.type(screen.getByLabelText(/^Nomor handphone/), '081234567890')
    await user.type(screen.getByLabelText(/^Email/), 'hendra@contoh.id')
    await user.type(screen.getByLabelText(/^Kata sandi/), 'Rahasia123!')
    await user.click(screen.getByRole('switch'))
    await user.click(screen.getByRole('button', { name: 'Buat akun & lanjut' }))

    const emailField = screen.getByLabelText(/^Email (ayah|ibu)/)
    expect(emailField).toHaveAttribute('aria-invalid', 'true')
    expect(emailField).toHaveFocus()
    const describedBy = emailField.getAttribute('aria-describedby')!
    expect(document.getElementById(describedBy)).toHaveTextContent('Isi email ayah/ibu atau matikan pilihan undangan.')
    // Tetap di langkah Akun (tidak lanjut ke Data anak).
    expect(screen.queryByRole('heading', { name: 'Data anak' })).not.toBeInTheDocument()

    await user.type(emailField, 'sari@contoh.id')
    await user.click(screen.getByRole('button', { name: 'Buat akun & lanjut' }))
    await screen.findByRole('heading', { name: 'Data anak' })
  })

  it('undangan dikirim SETELAH submit sukses, dan ringkasan menampilkan baris "Orang tua kedua"', async () => {
    const user = userEvent.setup()
    renderAt('/daftar')
    await fillAkunAndKid(user)
    await user.click(screen.getByRole('switch'))
    await user.type(screen.getByLabelText(/^Email ibu/), 'sari@contoh.id')
    await user.click(screen.getByRole('button', { name: 'Buat akun & lanjut' }))

    await screen.findByRole('heading', { name: 'Data anak' })
    await user.type(screen.getByLabelText(/^Nama lengkap/), 'Medina Qurani')
    await user.type(screen.getByLabelText(/^Tanggal lahir/), '2017-03-14')
    await user.selectOptions(screen.getByLabelText(/^Jenis kelamin/), 'P')
    await user.click(screen.getByRole('radio', { name: /Reguler Weekend/ }))
    await user.click(screen.getByRole('button', { name: 'Simpan data anak' }))

    await screen.findByRole('heading', { name: /tersimpan/ })
    await user.click(screen.getByRole('button', { name: /Lanjut ke persetujuan/ }))
    await screen.findByRole('heading', { name: 'Persetujuan' })
    await user.click(screen.getByRole('button', { name: 'Setujui ketiganya' }))
    await user.click(screen.getByRole('button', { name: 'Lihat ringkasan →' }))

    await screen.findByRole('heading', { name: 'Ringkasan pendaftaran' })
    expect(screen.getByText('Orang tua kedua')).toBeInTheDocument()
    expect(screen.getByText(/sari@contoh\.id · undangan dikirim setelah pendaftaran/)).toBeInTheDocument()
    expect(invitationCalls).toHaveLength(0) // belum dikirim sebelum submit

    await user.click(screen.getByRole('button', { name: /Kirim pendaftaran/ }))
    await screen.findByRole('heading', { name: /Halo, Ayah Hendra/ })
    expect(submitCalls).toHaveLength(1)
    await waitFor(() => expect(invitationCalls).toEqual([{ email: 'sari@contoh.id' }]))
  })

  it('kegagalan kirim undangan tidak menggagalkan pendaftaran (tetap ke status)', async () => {
    nextInvitationFails = { status: 409, code: 'INVITATION_EXISTS', message: 'Sudah ada undangan menunggu.' }
    const user = userEvent.setup()
    renderAt('/daftar')
    await fillAkunAndKid(user)
    await user.click(screen.getByRole('switch'))
    await user.type(screen.getByLabelText(/^Email ibu/), 'sari@contoh.id')
    await user.click(screen.getByRole('button', { name: 'Buat akun & lanjut' }))

    await screen.findByRole('heading', { name: 'Data anak' })
    await user.type(screen.getByLabelText(/^Nama lengkap/), 'Medina Qurani')
    await user.type(screen.getByLabelText(/^Tanggal lahir/), '2017-03-14')
    await user.selectOptions(screen.getByLabelText(/^Jenis kelamin/), 'P')
    await user.click(screen.getByRole('radio', { name: /Reguler Weekend/ }))
    await user.click(screen.getByRole('button', { name: 'Simpan data anak' }))
    await screen.findByRole('heading', { name: /tersimpan/ })
    await user.click(screen.getByRole('button', { name: /Lanjut ke persetujuan/ }))
    await screen.findByRole('heading', { name: 'Persetujuan' })
    await user.click(screen.getByRole('button', { name: 'Setujui ketiganya' }))
    await user.click(screen.getByRole('button', { name: 'Lihat ringkasan →' }))
    await screen.findByRole('heading', { name: 'Ringkasan pendaftaran' })
    await user.click(screen.getByRole('button', { name: /Kirim pendaftaran/ }))

    // Pendaftaran tetap sukses (ke status) walau undangan gagal.
    await screen.findByRole('heading', { name: /Halo, Ayah Hendra/ })
    expect(submitCalls).toHaveLength(1)
  })
})
