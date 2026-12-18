import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { DaftarPage } from '@/pages/daftar'
import { useAuthStore } from '@/features/auth/store'

const BASE = 'http://localhost:8000/api/v1'

interface Athlete {
  id: string
  name: string
  birth_date: string
  age: number
  age_category: string
  sex: string
  experience: string
  previous_club: string | null
  gear: string
  health_condition: string | null
  allergy: string | null
  injury: string | null
  emergency_same_as_account: boolean
  emergency_name: string | null
  emergency_phone: string | null
  program_id: string
  program_name: string
  status: string
  reg_no: string | null
  submitted_at: string | null
  media_consent: boolean
  is_self: boolean
}

function makeBackend() {
  let seq = 1
  const account = { kind: 'self' as 'self' | 'parent', name: '', email: '', phone: '', relation: null as string | null, email_verified: true }
  const athletes: Athlete[] = []
  const PROGRAM = { id: 'prog-1', name: 'Reguler Weekend', kind: 'weekend', schedule: 'Sabtu & Minggu · 10.00–12.00' }

  return {
    account,
    athletes,
    program: PROGRAM,
    reset() {
      Object.assign(account, { kind: 'self', name: '', email: '', phone: '', relation: null, email_verified: true })
      athletes.length = 0
    },
    nextId: () => `ath-${seq++}`,
  }
}

function renderAt(url: string, qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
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

describe('Daftar — self registration, manual account', () => {
  const backend = makeBackend()

  beforeEach(() => {
    backend.reset()
    useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false, isLoading: false })
    server.use(
      http.get(`${BASE}/registration/programs`, () =>
        HttpResponse.json({ data: [backend.program], message: 'OK' }),
      ),
      http.post(`${BASE}/registration/account`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>
        Object.assign(backend.account, { kind: body.kind, name: body.name, email: body.email, phone: body.phone, relation: body.relation, email_verified: true })
        return HttpResponse.json(
          { data: { access_token: 'tok', token_type: 'bearer', user: { id: 'u1', name: body.name, email: body.email, status: 'active' } }, message: 'OK' },
          { status: 201 },
        )
      }),
      http.get(`${BASE}/auth/me`, () =>
        HttpResponse.json({ data: { id: 'u1', name: backend.account.name, email: backend.account.email, status: 'active', roles: [], permissions: [] }, message: 'OK' }),
      ),
      http.get(`${BASE}/registration/me`, () =>
        HttpResponse.json({
          data: { ...backend.account, athletes: backend.athletes },
          message: 'OK',
        }),
      ),
      http.post(`${BASE}/registration/athletes`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>
        const age = 2026 - Number((body.birth_date as string).slice(0, 4))
        const a: Athlete = {
          id: backend.nextId(),
          name: body.name as string,
          birth_date: body.birth_date as string,
          age,
          age_category: age >= 18 ? 'Dewasa (18+)' : 'Anak (7–9)',
          sex: body.sex as string,
          experience: body.experience as string,
          previous_club: (body.previous_club as string) ?? null,
          gear: body.gear as string,
          health_condition: (body.health_condition as string) ?? null,
          allergy: (body.allergy as string) ?? null,
          injury: (body.injury as string) ?? null,
          emergency_same_as_account: body.emergency_same_as_account as boolean,
          emergency_name: (body.emergency_name as string) ?? null,
          emergency_phone: (body.emergency_phone as string) ?? null,
          program_id: body.program_id as string,
          program_name: backend.program.name,
          status: 'draft',
          reg_no: null,
          submitted_at: null,
          media_consent: false,
          is_self: true,
        }
        backend.athletes.push(a)
        return HttpResponse.json({ data: a, message: 'OK' }, { status: 201 })
      }),
      http.post(`${BASE}/registration/submit`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>
        if (!backend.account.email_verified) {
          return HttpResponse.json(
            { error: { code: 'REGISTRATION_EMAIL_UNVERIFIED', message: 'Verifikasi email dulu sebelum mengirim pendaftaran.', details: [], request_id: 'x' } },
            { status: 403 },
          )
        }
        backend.athletes.forEach((a, i) => {
          a.status = 'pending'
          a.reg_no = `REG-2612-${String(i + 1).padStart(4, '0')}`
        })
        return HttpResponse.json({ data: { ...backend.account, athletes: backend.athletes, media: body.media }, message: 'OK' })
      }),
    )
  })

  it('walks pilih → akun → data diri → persetujuan → ringkasan → status', async () => {
    const user = userEvent.setup()
    renderAt('/daftar')

    // 1 · Pilih
    await user.click(await screen.findByRole('button', { name: /Saya mendaftar untuk diri sendiri/ }))

    // 2 · Akun — submitting empty shows validation, never calls the API
    const submitAkun = await screen.findByRole('button', { name: 'Buat akun & lanjut' })
    await user.click(submitAkun)
    expect(await screen.findByText('Isi nama lengkap.')).toBeInTheDocument()

    await user.type(screen.getByLabelText(/^Nama lengkap/), 'Budi Santoso')
    await user.type(screen.getByLabelText(/^Nomor handphone/), '081234567890')
    await user.type(screen.getByLabelText(/^Email/), 'budi@example.com')
    await user.type(screen.getByLabelText(/^Kata sandi/), 'Rahasia123!')
    await user.click(submitAkun)

    // 3 · Data diri (self) — invalid dob (too young for self) is rejected
    expect(await screen.findByRole('heading', { name: 'Data diri atlet' })).toBeInTheDocument()
    await user.type(screen.getByLabelText(/^Nama lengkap/), 'Budi Santoso')
    const dob = screen.getByLabelText(/^Tanggal lahir/)
    await user.type(dob, '2015-01-01') // ~11 years old
    await user.selectOptions(screen.getByLabelText(/^Jenis kelamin/), 'L')
    await user.click(screen.getByRole('radio', { name: /Reguler Weekend/ }))
    const saveKid = screen.getByRole('button', { name: 'Simpan & lanjut' })
    await user.click(saveKid)
    expect(await screen.findByText('Atlet di bawah 18 tahun didaftarkan oleh orang tua.')).toBeInTheDocument()

    await user.clear(dob)
    await user.type(dob, '2000-01-01') // ~26 years old, valid for self
    await user.type(screen.getByLabelText(/^Nama kontak darurat/), 'Ayah Budi')
    await user.type(screen.getByLabelText(/^Nomor telepon/), '081200000000')
    await user.click(saveKid)

    // 4 · Persetujuan — required consents are enforced
    expect(await screen.findByRole('heading', { name: 'Persetujuan' })).toBeInTheDocument()
    const lanjut = screen.getByRole('button', { name: 'Lihat ringkasan →' })
    await user.click(lanjut)
    expect(await screen.findByText('Centang ketiga persetujuan wajib untuk melanjutkan.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Setujui ketiganya' }))
    await user.click(lanjut)

    // 5 · Ringkasan
    expect(await screen.findByRole('heading', { name: 'Ringkasan pendaftaran' })).toBeInTheDocument()
    expect(screen.getByText('Biaya pendaftaran: Gratis')).toBeInTheDocument()
    expect(screen.queryByText(/rekening/i)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Kirim pendaftaran/ }))

    // 6 · Status
    expect(await screen.findByRole('heading', { name: /Halo, Budi/ })).toBeInTheDocument()
    expect(screen.getByText('Menunggu konfirmasi')).toBeInTheDocument()
  }, 20000)

  it('a11y: failed Akun submit marks the field invalid, links the message, and focuses it', async () => {
    const user = userEvent.setup()
    renderAt('/daftar')
    await user.click(await screen.findByRole('button', { name: /Saya mendaftar untuk diri sendiri/ }))

    const submitAkun = await screen.findByRole('button', { name: 'Buat akun & lanjut' })
    await user.click(submitAkun)

    const nameInput = screen.getByLabelText(/^Nama lengkap/)
    expect(nameInput).toHaveAttribute('aria-invalid', 'true')
    expect(nameInput).toHaveAttribute('aria-describedby', 'daftar-akun-nama-error')
    expect(document.getElementById('daftar-akun-nama-error')).toHaveTextContent('Isi nama lengkap.')
    expect(nameInput).toHaveFocus()
  })

  it('a11y: failed "Lihat ringkasan" focuses the consent alert (error not tied to a field)', async () => {
    const user = userEvent.setup()
    renderAt('/daftar')
    await user.click(await screen.findByRole('button', { name: /Saya mendaftar untuk diri sendiri/ }))
    await user.type(screen.getByLabelText(/^Nama lengkap/), 'Budi Santoso')
    await user.type(screen.getByLabelText(/^Nomor handphone/), '081234567890')
    await user.type(screen.getByLabelText(/^Email/), 'budi2@example.com')
    await user.type(screen.getByLabelText(/^Kata sandi/), 'Rahasia123!')
    await user.click(screen.getByRole('button', { name: 'Buat akun & lanjut' }))

    await screen.findByRole('heading', { name: 'Data diri atlet' })
    await user.type(screen.getByLabelText(/^Nama lengkap/), 'Budi Santoso')
    await user.type(screen.getByLabelText(/^Tanggal lahir/), '2000-01-01')
    await user.selectOptions(screen.getByLabelText(/^Jenis kelamin/), 'L')
    await user.click(screen.getByRole('radio', { name: /Reguler Weekend/ }))
    await user.type(screen.getByLabelText(/^Nama kontak darurat/), 'Ayah Budi')
    await user.type(screen.getByLabelText(/^Nomor telepon/), '081200000000')
    await user.click(screen.getByRole('button', { name: 'Simpan & lanjut' }))

    await screen.findByRole('heading', { name: 'Persetujuan' })
    await user.click(screen.getByRole('button', { name: 'Lihat ringkasan →' }))
    const alert = await screen.findByRole('alert', { name: '' })
    expect(alert).toHaveTextContent('Centang ketiga persetujuan wajib untuk melanjutkan.')
    expect(alert).toHaveFocus()
  })

  it('rejects an age above the server MAX_AGE (70) and accepts the boundary', async () => {
    const user = userEvent.setup()
    const thisYear = new Date().getFullYear()
    renderAt('/daftar')
    await user.click(await screen.findByRole('button', { name: /Saya mendaftar untuk diri sendiri/ }))
    await user.type(screen.getByLabelText(/^Nama lengkap/), 'Sepuh Tua')
    await user.type(screen.getByLabelText(/^Nomor handphone/), '081234567890')
    await user.type(screen.getByLabelText(/^Email/), 'sepuh@example.com')
    await user.type(screen.getByLabelText(/^Kata sandi/), 'Rahasia123!')
    await user.click(screen.getByRole('button', { name: 'Buat akun & lanjut' }))

    await screen.findByRole('heading', { name: 'Data diri atlet' })
    await user.type(screen.getByLabelText(/^Nama lengkap/), 'Sepuh Tua')
    const dob = screen.getByLabelText(/^Tanggal lahir/)
    await user.type(dob, `${thisYear - 71}-01-01`) // 71 years old — over MAX_AGE
    await user.selectOptions(screen.getByLabelText(/^Jenis kelamin/), 'L')
    await user.click(screen.getByRole('radio', { name: /Reguler Weekend/ }))
    await user.type(screen.getByLabelText(/^Nama kontak darurat/), 'Kontak')
    await user.type(screen.getByLabelText(/^Nomor telepon/), '081200000000')
    const saveKid = screen.getByRole('button', { name: 'Simpan & lanjut' })
    await user.click(saveKid)
    expect(await screen.findByText('Usia maksimal 70 tahun.')).toBeInTheDocument()

    await user.clear(dob)
    await user.type(dob, `${thisYear - 70}-01-01`) // exactly 70 — the boundary itself is allowed
    await user.click(saveKid)
    expect(await screen.findByRole('heading', { name: 'Persetujuan' })).toBeInTheDocument()
  })

  it('does not show the no_account wording on /daftar (server only sends it to /login)', async () => {
    renderAt('/daftar?google=1&oauth_error=no_account')
    await screen.findByRole('heading', { name: /Buat akun/ })
    expect(screen.queryByText(/Akun Google ini belum terdaftar/)).not.toBeInTheDocument()
  })
})

