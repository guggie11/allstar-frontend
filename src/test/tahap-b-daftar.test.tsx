import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { DaftarPage } from '@/pages/daftar'
import { useAuthStore } from '@/features/auth/store'

// Tahap B — Daftar: field "Sudah member ALLSTAR" + "Level terakhir" di step
// anak, dan laporan (board 2.2) di halaman status setelah dipublikasikan.

const BASE = 'http://localhost:8000/api/v1'
const LEVELS = [{ id: 'l0', name: 'Swift' }, { id: 'l1', name: 'Canopus 1' }, { id: 'l2', name: 'Canopus 2' }]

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
  server.use(
    http.get(`${BASE}/registration/levels`, () => HttpResponse.json({ data: LEVELS, message: 'OK' })),
    http.get(`${BASE}/registration/programs`, () =>
      HttpResponse.json({ data: [{ id: 'p1', name: 'Reguler Weekend', kind: 'weekend', schedule: 'Sabtu & Minggu' }], message: 'OK' }),
    ),
  )
})

function meWithNoAthletes() {
  return {
    kind: 'parent', name: 'Rina Dewi', email: 'rina@test.com', phone: '0812 3456 7890', relation: 'Ibu', email_verified: true,
    athletes: [],
  }
}

describe('Daftar — field member lama (Tahap B)', () => {
  it('centang "Sudah member ALLSTAR" menampilkan select Level terakhir, wajib dipilih', async () => {
    const user = userEvent.setup()
    server.use(http.get(`${BASE}/registration/me`, () => HttpResponse.json({ data: meWithNoAthletes(), message: 'OK' })))
    renderAt('/daftar')
    await screen.findByText('Data diri')
    expect(screen.queryByRole('combobox', { name: /Level terakhir/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: 'Sudah member ALLSTAR' }))
    expect(await screen.findByRole('combobox', { name: /Level terakhir/ })).toBeInTheDocument()
    expect(screen.getByText('Coach tetap menilai ulang di sesi coba.')).toBeInTheDocument()
  })

  it('mengirim payload former_member & former_level_id sesuai kontrak', async () => {
    const user = userEvent.setup()
    let addedPayload: Record<string, unknown> | null = null
    server.use(
      http.get(`${BASE}/registration/me`, () => HttpResponse.json({ data: meWithNoAthletes(), message: 'OK' })),
      http.post(`${BASE}/registration/athletes`, async ({ request }) => {
        addedPayload = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({
          data: {
            id: 'a1', name: addedPayload.name, birth_date: addedPayload.birth_date, sex: addedPayload.sex, experience: addedPayload.experience,
            previous_club: null, gear: addedPayload.gear, health_condition: null, allergy: null, injury: null,
            emergency_same_as_account: true, emergency_name: null, emergency_phone: null, program_id: addedPayload.program_id,
            former_member: addedPayload.former_member, former_level_id: addedPayload.former_level_id,
            is_self: false, age: 10, age_category: 'Anak', program_name: 'Reguler Weekend', status: 'draft',
            reg_no: null, submitted_at: null, media_consent: false, trial: null, decision: null, report: null,
          },
          message: 'OK',
        })
      }),
    )
    renderAt('/daftar')
    await screen.findByText('Data diri')
    await user.type(screen.getByLabelText('Nama lengkap'), 'Budi Santoso')
    await user.type(screen.getByLabelText('Tanggal lahir'), '2015-01-01')
    await user.selectOptions(screen.getByLabelText('Jenis kelamin'), 'L')
    await user.click(screen.getByRole('checkbox', { name: 'Sudah member ALLSTAR' }))
    const levelSelect = await screen.findByRole('combobox', { name: /Level terakhir/ })
    await user.selectOptions(levelSelect, 'l1')
    await user.click(screen.getByRole('radio', { name: /Reguler Weekend/ }))
    await user.click(screen.getByRole('button', { name: /Simpan data anak/ }))
    await waitFor(() => expect(addedPayload).not.toBeNull())
    expect(addedPayload).toMatchObject({ former_member: true, former_level_id: 'l1' })
  })
})

describe('Daftar — pre-fill member lama saat ubah draft (Owner review item 2)', () => {
  it('draft dengan former_member true: form "Ubah" terisi otomatis dari data server', async () => {
    const user = userEvent.setup()
    server.use(
      http.get(`${BASE}/registration/me`, () =>
        HttpResponse.json({
          data: {
            kind: 'parent', name: 'Rina Dewi', email: 'rina@test.com', phone: '0812 3456 7890', relation: 'Ibu', email_verified: true,
            athletes: [{
              id: 'a1', name: 'Budi Santoso', birth_date: '2015-01-01', sex: 'L', experience: 'none', previous_club: null, gear: 'complete',
              health_condition: null, allergy: null, injury: null, emergency_same_as_account: true, emergency_name: null, emergency_phone: null,
              program_id: 'p1', is_self: false, age: 11, age_category: 'Pra-remaja', program_name: 'Reguler Weekend', status: 'draft',
              reg_no: null, submitted_at: null, media_consent: false, trial: null, decision: null, report: null,
              former_member: true, former_level_id: 'l1', former_level: { id: 'l1', name: 'Canopus 1' },
            }],
          },
          message: 'OK',
        }),
      ),
    )
    renderAt('/daftar')
    await screen.findByText('Budi Santoso')
    await user.click(screen.getByRole('button', { name: 'Ubah' }))
    expect(await screen.findByRole('checkbox', { name: 'Sudah member ALLSTAR' })).toBeChecked()
    expect(await screen.findByRole('combobox', { name: /Level terakhir/ })).toHaveValue('l1')
  })

  it('uncheck "Sudah member ALLSTAR" lalu simpan: former_member false, former_level_id null', async () => {
    const user = userEvent.setup()
    let savedPayload: Record<string, unknown> | null = null
    server.use(
      http.get(`${BASE}/registration/me`, () =>
        HttpResponse.json({
          data: {
            kind: 'parent', name: 'Rina Dewi', email: 'rina@test.com', phone: '0812 3456 7890', relation: 'Ibu', email_verified: true,
            athletes: [{
              id: 'a1', name: 'Budi Santoso', birth_date: '2015-01-01', sex: 'L', experience: 'none', previous_club: null, gear: 'complete',
              health_condition: null, allergy: null, injury: null, emergency_same_as_account: true, emergency_name: null, emergency_phone: null,
              program_id: 'p1', is_self: false, age: 11, age_category: 'Pra-remaja', program_name: 'Reguler Weekend', status: 'draft',
              reg_no: null, submitted_at: null, media_consent: false, trial: null, decision: null, report: null,
              former_member: true, former_level_id: 'l1', former_level: { id: 'l1', name: 'Canopus 1' },
            }],
          },
          message: 'OK',
        }),
      ),
      http.put(`${BASE}/registration/athletes/a1`, async ({ request }) => {
        savedPayload = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({
          data: {
            id: 'a1', name: savedPayload.name, birth_date: savedPayload.birth_date, sex: savedPayload.sex, experience: savedPayload.experience,
            previous_club: null, gear: savedPayload.gear, health_condition: null, allergy: null, injury: null,
            emergency_same_as_account: true, emergency_name: null, emergency_phone: null, program_id: savedPayload.program_id,
            former_member: savedPayload.former_member, former_level_id: savedPayload.former_level_id, former_level: null,
            is_self: false, age: 11, age_category: 'Pra-remaja', program_name: 'Reguler Weekend', status: 'draft',
            reg_no: null, submitted_at: null, media_consent: false, trial: null, decision: null, report: null,
          },
          message: 'OK',
        })
      }),
    )
    renderAt('/daftar')
    await screen.findByText('Budi Santoso')
    await user.click(screen.getByRole('button', { name: 'Ubah' }))
    const checkbox = await screen.findByRole('checkbox', { name: 'Sudah member ALLSTAR' })
    expect(checkbox).toBeChecked()
    await user.click(checkbox)
    expect(screen.queryByRole('combobox', { name: /Level terakhir/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Simpan perubahan/ }))
    await waitFor(() => expect(savedPayload).not.toBeNull())
    expect(savedPayload).toMatchObject({ former_member: false, former_level_id: null })
  })

  it('ringkasan menampilkan nama level terakhir yang nyata (bukan teks generik)', async () => {
    const user = userEvent.setup()
    server.use(
      http.get(`${BASE}/registration/me`, () =>
        HttpResponse.json({
          data: {
            kind: 'parent', name: 'Rina Dewi', email: 'rina@test.com', phone: '0812 3456 7890', relation: 'Ibu', email_verified: true,
            athletes: [{
              id: 'a1', name: 'Budi Santoso', birth_date: '2015-01-01', sex: 'L', experience: 'none', previous_club: null, gear: 'complete',
              health_condition: null, allergy: null, injury: null, emergency_same_as_account: true, emergency_name: null, emergency_phone: null,
              program_id: 'p1', is_self: false, age: 11, age_category: 'Pra-remaja', program_name: 'Reguler Weekend', status: 'draft',
              reg_no: null, submitted_at: null, media_consent: false, trial: null, decision: null, report: null,
              former_member: true, former_level_id: 'l1', former_level: { id: 'l1', name: 'Canopus 1' },
            }],
          },
          message: 'OK',
        }),
      ),
    )
    renderAt('/daftar')
    await screen.findByText('Budi Santoso')
    await user.click(screen.getByRole('button', { name: 'Lanjut ke persetujuan →' }))
    await user.click(screen.getByRole('checkbox', { name: /Ketentuan Layanan/ }))
    await user.click(screen.getByRole('checkbox', { name: /Pernyataan risiko cedera/ }))
    await user.click(screen.getByRole('checkbox', { name: /Izin pengelolaan data anak/ }))
    await user.click(screen.getByRole('button', { name: 'Lihat ringkasan →' }))
    expect(await screen.findByText('Member lama · level terakhir Canopus 1')).toBeInTheDocument()
  })
})

describe('Daftar — laporan di akun orang tua (board 2.2, Tahap B)', () => {
  it('diterima: menampilkan level awal, program, dan latihan pertama dari report', async () => {
    server.use(
      http.get(`${BASE}/registration/me`, () =>
        HttpResponse.json({
          data: {
            kind: 'parent', name: 'Rina Dewi', email: 'rina@test.com', phone: '0812', relation: 'Ibu', email_verified: true,
            athletes: [{
              id: 'a1', name: 'Kirana Dewi', birth_date: '2018-03-03', sex: 'P', experience: 'none', previous_club: null, gear: 'advice',
              health_condition: null, allergy: null, injury: null, emergency_same_as_account: true, emergency_name: null, emergency_phone: null,
              program_id: 'p1', is_self: false, age: 8, age_category: 'Anak', program_name: 'Reguler Weekend', status: 'accepted',
              reg_no: 'REG-2612-0051', submitted_at: '2026-12-10T03:00:00Z', media_consent: false, trial: null, decision: null,
              former_member: false, former_level_id: null,
              report: {
                result: 'diterima', level: 'Canopus 1', program: 'Reguler Weekend',
                first_session: { date: '2027-01-09', start: '10:00:00', end: '14:00:00', venue: 'Lucky Square Lt. 5' },
                coach_name: 'Dani',
                scores: [{ name: 'Meluncur maju', tier_name: 'Pemula', score: 4 }],
                note: 'Sudah bagus.', reason: null, advice: null,
              },
            }],
          },
          message: 'OK',
        }),
      ),
    )
    renderAt('/daftar')
    expect(await screen.findByText('Canopus 1')).toBeInTheDocument()
    expect(screen.getByText('Sabtu, 9 Januari 2027 · 10.00–14.00 · Lucky Square Lt. 5')).toBeInTheDocument()
    expect(screen.getByText('Tanpa biaya pendaftaran')).toBeInTheDocument()
  })

  it('ditolak (Tahap B, via report): menampilkan alasan & saran', async () => {
    server.use(
      http.get(`${BASE}/registration/me`, () =>
        HttpResponse.json({
          data: {
            kind: 'parent', name: 'Rina Dewi', email: 'rina@test.com', phone: '0812', relation: 'Ibu', email_verified: true,
            athletes: [{
              id: 'a1', name: 'Kirana Dewi', birth_date: '2018-03-03', sex: 'P', experience: 'none', previous_club: null, gear: 'advice',
              health_condition: null, allergy: null, injury: null, emergency_same_as_account: true, emergency_name: null, emergency_phone: null,
              program_id: 'p1', is_self: false, age: 8, age_category: 'Anak', program_name: 'Reguler Weekend', status: 'declined',
              reg_no: 'REG-2612-0051', submitted_at: '2026-12-10T03:00:00Z', media_consent: false, trial: null, decision: null,
              former_member: false, former_level_id: null,
              report: { result: 'ditolak', level: null, program: null, first_session: null, coach_name: 'Dani', scores: [], note: null, reason: 'Usia belum memenuhi', advice: 'Daftar lagi tahun depan.' },
            }],
          },
          message: 'OK',
        }),
      ),
    )
    renderAt('/daftar')
    expect(await screen.findByText('Usia belum memenuhi')).toBeInTheDocument()
    expect(screen.getByText(/Daftar lagi tahun depan\./)).toBeInTheDocument()
  })

  it('belum dipublikasikan (report null): tetap "Sesi coba", bukan laporan', async () => {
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
              trial: { date: '2026-12-26', start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5' },
              decision: null, former_member: false, former_level_id: null, report: null,
            }],
          },
          message: 'OK',
        }),
      ),
    )
    renderAt('/daftar')
    expect(await screen.findByText('Sesi coba dijadwalkan')).toBeInTheDocument()
    expect(screen.queryByText('Tanpa biaya pendaftaran')).not.toBeInTheDocument()
  })

  it('first_session & venue null (Owner review item 1/2): tidak crash, pakai fallback', async () => {
    server.use(
      http.get(`${BASE}/registration/me`, () =>
        HttpResponse.json({
          data: {
            kind: 'parent', name: 'Rina Dewi', email: 'rina@test.com', phone: '0812', relation: 'Ibu', email_verified: true,
            athletes: [{
              id: 'a1', name: 'Kirana Dewi', birth_date: '2018-03-03', sex: 'P', experience: 'none', previous_club: null, gear: 'advice',
              health_condition: null, allergy: null, injury: null, emergency_same_as_account: true, emergency_name: null, emergency_phone: null,
              program_id: 'p1', is_self: false, age: 8, age_category: 'Anak', program_name: 'Reguler Weekend', status: 'accepted',
              reg_no: 'REG-2612-0051', submitted_at: '2026-12-10T03:00:00Z', media_consent: false, trial: null, decision: null,
              former_member: false, former_level_id: null,
              report: {
                result: 'diterima', level: 'Swift', program: 'Reguler Weekend', first_session: null, coach_name: null,
                scores: [], note: null, reason: null, advice: null,
              },
            }],
          },
          message: 'OK',
        }),
      ),
    )
    renderAt('/daftar')
    expect(await screen.findByText('Dijadwalkan admin')).toBeInTheDocument()
  })
})

describe('Daftar — headline + body kotak status Tahap B (Owner review item 3)', () => {
  function meWithReport(status: 'accepted' | 'declined', report: Record<string, unknown>) {
    return {
      kind: 'parent', name: 'Rina Dewi', email: 'rina@test.com', phone: '0812', relation: 'Ibu', email_verified: true,
      athletes: [{
        id: 'a1', name: 'Kirana Dewi', birth_date: '2018-03-03', sex: 'P', experience: 'none', previous_club: null, gear: 'advice',
        health_condition: null, allergy: null, injury: null, emergency_same_as_account: true, emergency_name: null, emergency_phone: null,
        program_id: 'p1', is_self: false, age: 8, age_category: 'Anak', program_name: 'Reguler Weekend', status,
        reg_no: 'REG-2612-0051', submitted_at: '2026-12-10T03:00:00Z', media_consent: false, trial: null, decision: null,
        former_member: false, former_level_id: null, report,
      }],
    }
  }

  it('diterima via Tahap B: headline "Diterima · level awal {level}", body ucapan selamat (bukan teks email generik)', async () => {
    server.use(
      http.get(`${BASE}/registration/me`, () =>
        HttpResponse.json({
          data: meWithReport('accepted', {
            result: 'diterima', level: 'Canopus 3', program: 'Reguler Weekend',
            first_session: { date: '2026-12-24', start: '16:00:00', end: '18:00:00', venue: 'Lucky Square Lt. 5' },
            coach_name: 'Rina Pratama', scores: [], note: null, reason: null, advice: null,
          }),
          message: 'OK',
        }),
      ),
    )
    renderAt('/daftar')
    expect(await screen.findByText('Diterima · level awal Canopus 3')).toBeInTheDocument()
    expect(screen.getByText('Selamat, Kirana diterima di Allstar. Datang di latihan pertama sesuai jadwal di bawah.')).toBeInTheDocument()
    expect(screen.queryByText(/Admin akan mengabari lewat email/)).not.toBeInTheDocument()
  })

  it('ditolak via Tahap B: headline "Perlu dibicarakan", body soal telepon (bukan "akan menghubungi untuk menjelaskan" lama)', async () => {
    server.use(
      http.get(`${BASE}/registration/me`, () =>
        HttpResponse.json({
          data: meWithReport('declined', {
            result: 'ditolak', level: null, program: null, first_session: null, coach_name: null,
            scores: [], note: null, reason: 'Usia belum memenuhi', advice: 'Daftar lagi tahun depan.',
          }),
          message: 'OK',
        }),
      ),
    )
    renderAt('/daftar')
    expect(await screen.findByText('Perlu dibicarakan')).toBeInTheDocument()
    expect(screen.getByText('Admin akan menghubungi lewat telepon untuk menjelaskan dan memberi pilihan program lain.')).toBeInTheDocument()
    expect(screen.getByText('Usia belum memenuhi')).toBeInTheDocument()
  })

  it('tolak Tahap A (tanpa report): teks lama tidak berubah', async () => {
    server.use(
      http.get(`${BASE}/registration/me`, () =>
        HttpResponse.json({
          data: {
            kind: 'parent', name: 'Rina Dewi', email: 'rina@test.com', phone: '0812', relation: 'Ibu', email_verified: true,
            athletes: [{
              id: 'a1', name: 'Fajar Hidayat', birth_date: '2014-02-15', sex: 'L', experience: 'self_taught', previous_club: null, gear: 'complete',
              health_condition: null, allergy: null, injury: null, emergency_same_as_account: true, emergency_name: null, emergency_phone: null,
              program_id: 'p1', is_self: false, age: 12, age_category: 'Pra-remaja', program_name: 'Fun Holiday', status: 'declined',
              reg_no: 'REG-2611-0028', submitted_at: '2026-11-20T03:00:00Z', media_consent: false, trial: null,
              decision: { reason: 'Tidak hadir sesi coba 2 kali', note: 'Silakan daftar lagi.' },
              former_member: false, former_level_id: null, report: null,
            }],
          },
          message: 'OK',
        }),
      ),
    )
    renderAt('/daftar')
    expect(await screen.findByText('Admin akan menghubungi untuk menjelaskan dan memberi pilihan lain.')).toBeInTheDocument()
    expect(screen.queryByText('Perlu dibicarakan')).not.toBeInTheDocument()
  })
})
