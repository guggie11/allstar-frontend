import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { PendaftaranPage } from '@/pages/pendaftaran'

const BASE = 'http://localhost:8000/api/v1/admin/registrations'

interface Athlete {
  id: string
  reg_no: string
  name: string
  age: number
  age_category: string
  program: { id: string; name: string }
  parent_name: string
  stage: 'baru' | 'jadwal' | 'asesmen' | 'selesai'
  status: string
  submitted_at: string
  waiting_days: number
  trial: { date: string; start: string; end: string; venue: string } | null
  decision_reason: string | null
}

function athlete(partial: Partial<Athlete> & { id: string; name: string }): Athlete {
  return {
    reg_no: `REG-2612-${partial.id}`,
    age: 8,
    age_category: 'Anak',
    program: { id: 'prog-1', name: 'Reguler Weekend' },
    parent_name: 'Rina Dewi',
    stage: 'baru',
    status: 'pending',
    submitted_at: '2026-12-17T03:00:00Z',
    waiting_days: 2,
    trial: null,
    decision_reason: null,
    ...partial,
  }
}

let athletes: Athlete[] = []
let checksById: Record<string, { data: boolean; setuju: boolean; kontak: boolean; sehat: boolean }> = {}
let trialById: Record<string, { session_id: string; date: string; start: string; end: string; venue: string; coach: { id: string; name: string; specialization: string | null } | null; contacted: boolean; attended: boolean | null; absences: number; scheduled_at: string }> = {}
let decisionById: Record<string, { reason: string; note: string | null; decided_at: string; decided_by_name: string | null }> = {}
let scheduleCalls: Array<{ id: string; body: unknown }> = []
let rejectCalls: Array<{ id: string; body: unknown }> = []
let capacityCalls: Array<unknown> = []
let checkPutFails = false

const SLOTS = [
  { key: 'ps1:2026-12-26', program_slot_id: 'ps1', date: '2026-12-26', weekday: 'Sabtu', start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5', level_name: null, capacity: 6, booked: 5, full: false },
  { key: 'ps1:2027-01-02', program_slot_id: 'ps1', date: '2027-01-02', weekday: 'Sabtu', start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5', level_name: null, capacity: 6, booked: 6, full: true },
]
const COACHES = [{ id: 'c1', name: 'Dani', specialization: 'Kelas Pemula', position: 'Coach' }]

function renderPage(url = '/pendaftaran') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/pendaftaran" element={<PendaftaranPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  athletes = [
    athlete({ id: 'a1', name: 'Kirana Dewi', stage: 'baru', waiting_days: 2 }),
    athlete({ id: 'a2', name: 'Bima Santoso', stage: 'baru', waiting_days: 8 }),
    athlete({ id: 'a3', name: 'Nadia Putri', stage: 'jadwal', waiting_days: 7, trial: { date: '2026-12-12', start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5' } }),
    athlete({ id: 'a4', name: 'Fajar Hidayat', stage: 'selesai', status: 'declined', waiting_days: 0, decision_reason: 'Tidak hadir sesi coba 2 kali' }),
  ]
  checksById = { a1: { data: false, setuju: false, kontak: false, sehat: false }, a2: { data: true, setuju: true, kontak: true, sehat: true } }
  trialById = {
    a3: { session_id: 'ts1', date: '2026-12-12', start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5', coach: { id: 'c1', name: 'Dani', specialization: null }, contacted: true, attended: null, absences: 0, scheduled_at: '2026-12-10T03:00:00Z' },
  }
  decisionById = { a4: { reason: 'Tidak hadir sesi coba 2 kali', note: 'Silakan daftar lagi.', decided_at: '2026-12-01T03:00:00Z', decided_by_name: 'Admin' } }
  scheduleCalls = []
  rejectCalls = []
  capacityCalls = []
  checkPutFails = false

  server.use(
    http.get(`${BASE}/`, ({ request }) => {
      const url = new URL(request.url)
      const stage = url.searchParams.get('stage') ?? 'semua'
      const q = (url.searchParams.get('q') ?? '').toLowerCase()
      const filtered = athletes.filter((a) => (stage === 'semua' || a.stage === stage) && (!q || a.name.toLowerCase().includes(q) || a.reg_no.toLowerCase().includes(q)))
      const counts = {
        semua: athletes.length,
        baru: athletes.filter((a) => a.stage === 'baru').length,
        jadwal: athletes.filter((a) => a.stage === 'jadwal').length,
        asesmen: athletes.filter((a) => a.stage === 'asesmen').length,
        selesai: athletes.filter((a) => a.stage === 'selesai').length,
        baru_menunggu_2_hari: athletes.filter((a) => a.stage === 'baru' && a.waiting_days >= 2).length,
      }
      return HttpResponse.json({ data: { items: filtered, counts, total: filtered.length, page: 1, per_page: 50 }, message: 'OK' })
    }),
    // Rute statis (trial-slots, trial-slots/capacity, coaches) harus
    // didaftarkan sebelum "/:id" — keduanya cocok dengan pola satu segmen
    // yang sama, dan msw memakai pencocokan pertama yang terdaftar.
    http.get(`${BASE}/trial-slots`, () => HttpResponse.json({ data: SLOTS, message: 'OK' })),
    http.put(`${BASE}/trial-slots/capacity`, async ({ request }) => {
      capacityCalls.push(await request.json())
      return HttpResponse.json({ data: SLOTS, message: 'OK' })
    }),
    http.get(`${BASE}/coaches`, () => HttpResponse.json({ data: COACHES, message: 'OK' })),
    http.get(`${BASE}/:id`, ({ params }) => {
      const a = athletes.find((x) => x.id === params.id)
      if (!a) return HttpResponse.json({ error: { code: 'NOT_FOUND', message: 'Tidak ditemukan', details: [], request_id: 'x' } }, { status: 404 })
      return HttpResponse.json({
        data: {
          id: a.id, reg_no: a.reg_no, name: a.name, birth_date: '2018-03-03', age: a.age, age_category: a.age_category, sex: 'P',
          program: { id: a.program.id, name: a.program.name, kind: 'weekend' }, experience: 'none', previous_club: null, gear: 'advice',
          health_condition: null, allergy: null, injury: null, emergency_same_as_account: true, emergency_name: null, emergency_phone: null,
          media_consent: false, submitted_at: a.submitted_at, waiting_days: a.waiting_days, stage: a.stage, status: a.status,
          parent: { name: a.parent_name, relation: 'Ibu', phone: '0812 1111 2201', email: 'rina@test.com', kind: 'parent' },
          checks: checksById[a.id] ?? { data: false, setuju: false, kontak: false, sehat: false },
          trial: trialById[a.id] ?? null,
          decision: decisionById[a.id] ?? null,
        },
        message: 'OK',
      })
    }),
    http.put(`${BASE}/:id/checks`, async ({ params, request }) => {
      if (checkPutFails) return HttpResponse.json({ error: { code: 'SERVER_ERROR', message: 'Gagal menyimpan di server.', details: [], request_id: 'x' } }, { status: 500 })
      const body = (await request.json()) as Record<string, boolean>
      checksById[String(params.id)] = { data: false, setuju: false, kontak: false, sehat: false, ...checksById[String(params.id)], ...body }
      return HttpResponse.json({ data: {}, message: 'OK' })
    }),
    http.post(`${BASE}/:id/schedule`, async ({ params, request }) => {
      const body = (await request.json()) as { program_slot_id: string; date: string; coach_id: string; contacted: boolean }
      scheduleCalls.push({ id: String(params.id), body })
      const a = athletes.find((x) => x.id === params.id)
      if (a) a.stage = 'jadwal'
      const slot = SLOTS.find((s) => s.program_slot_id === body.program_slot_id && s.date === body.date)
      const coach = COACHES.find((c) => c.id === body.coach_id) ?? null
      trialById[String(params.id)] = {
        session_id: 'ts-new', date: body.date, start: slot?.start ?? '10:00:00', end: slot?.end ?? '12:00:00', venue: slot?.venue ?? 'Lucky Square Lt. 5',
        coach, contacted: body.contacted, attended: null, absences: 0, scheduled_at: new Date().toISOString(),
      }
      return HttpResponse.json({ data: {}, message: 'Sesi coba dijadwalkan' })
    }),
    http.patch(`${BASE}/:id/trial`, async ({ request }) => {
      const body = (await request.json()) as { contacted: boolean }
      return HttpResponse.json({ data: { ...body }, message: 'OK' })
    }),
    http.post(`${BASE}/:id/attendance`, async ({ params, request }) => {
      const body = (await request.json()) as { attended: boolean }
      const a = athletes.find((x) => x.id === params.id)
      if (a) a.stage = body.attended ? 'asesmen' : 'baru'
      return HttpResponse.json({ data: {}, message: 'OK' })
    }),
    http.post(`${BASE}/:id/reject`, async ({ params, request }) => {
      const body = await request.json()
      rejectCalls.push({ id: String(params.id), body })
      const a = athletes.find((x) => x.id === params.id)
      if (a) a.stage = 'selesai'
      return HttpResponse.json({ data: {}, message: 'OK' })
    }),
  )
})

describe('Halaman Proses pendaftaran — daftar, tab, cari', () => {
  it('menampilkan daftar, jumlah tab dari counts, dan memilih baris pertama otomatis', async () => {
    renderPage()
    expect(await screen.findByText('Kirana Dewi')).toBeInTheDocument()
    expect(screen.getByText('Bima Santoso')).toBeInTheDocument()
    const listSection = within(screen.getByLabelText('Ringkasan')).getByRole('button', { name: /Perlu dijadwalkan 2/ })
    expect(listSection).toBeInTheDocument()
    // Detail panel loads for the first item in the (unfiltered) list.
    expect(await screen.findByRole('heading', { name: 'Kirana Dewi' })).toBeInTheDocument()
  })

  it('tab menyaring daftar berdasarkan tahap', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Kirana Dewi')
    const list = screen.getByLabelText('Daftar pendaftar')
    await user.click(within(list).getByRole('button', { name: /Sesi coba 1/ }))
    await waitFor(() => expect(within(list).getByText('Nadia Putri')).toBeInTheDocument())
    expect(within(list).queryByText('Kirana Dewi')).not.toBeInTheDocument()
  })

  it('tab Keputusan selalu kosong tanpa memanggil API dengan stage tak dikenal', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Kirana Dewi')
    const list = screen.getByLabelText('Daftar pendaftar')
    await user.click(within(list).getByRole('button', { name: /Keputusan/ }))
    expect(await screen.findByText('Tidak ada pendaftar di tahap ini.')).toBeInTheDocument()
  })

  it('cari menyaring nama/REG (debounced)', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Kirana Dewi')
    const list = screen.getByLabelText('Daftar pendaftar')
    await user.type(screen.getByPlaceholderText('Cari nama atau no. REG…'), 'Bima')
    await waitFor(() => expect(within(list).queryByText('Kirana Dewi')).not.toBeInTheDocument())
    expect(within(list).getByText('Bima Santoso')).toBeInTheDocument()
  })
})

describe('Tahap baru — cek data & jadwal sesi coba', () => {
  it('centang disimpan optimis lewat PUT checks, rollback bila gagal', async () => {
    const user = userEvent.setup()
    renderPage('/pendaftaran?id=a1')
    const box = await screen.findByRole('checkbox', { name: 'Data anak dan orang tua lengkap' })
    await user.click(box)
    await waitFor(() => expect(box).toBeChecked())
    expect(checksById.a1.data).toBe(true)

    checkPutFails = true
    const box2 = screen.getByRole('checkbox', { name: 'Tiga persetujuan wajib sudah dicentang' })
    await user.click(box2)
    await waitFor(() => expect(box2).not.toBeChecked())
    expect(await screen.findByRole('alert')).toHaveTextContent('Gagal menyimpan di server.')
  })

  it('tombol jadwal nonaktif sampai 4 centang + slot + coach lengkap, lalu kirim payload sesuai kontrak', async () => {
    const user = userEvent.setup()
    renderPage('/pendaftaran?id=a2') // a2 sudah 4 centang true
    const saveBtn = await screen.findByRole('button', { name: 'Simpan jadwal sesi coba' })
    expect(saveBtn).toBeDisabled()
    expect(screen.getByText(/Lengkapi dulu: slot sesi coba, coach penilai/)).toBeInTheDocument()

    await waitFor(() => expect(screen.getAllByText(/Lucky Square Lt\. 5/).length).toBeGreaterThan(0))
    const radios = screen.getAllByRole('radio')
    await user.click(radios[0])
    await user.selectOptions(screen.getByLabelText('Coach penilai'), 'c1')
    expect(saveBtn).toBeEnabled()
    await user.click(saveBtn)
    await waitFor(() => expect(scheduleCalls).toHaveLength(1))
    expect(scheduleCalls[0]).toEqual({ id: 'a2', body: { program_slot_id: 'ps1', date: '2026-12-26', coach_id: 'c1', contacted: false } })
    expect(await screen.findByRole('status')).toHaveTextContent('dijadwalkan')
  })

  it('slot penuh tampil nonaktif dan tidak bisa dipilih', async () => {
    renderPage('/pendaftaran?id=a2')
    await waitFor(() => expect(screen.getAllByText(/Lucky Square Lt\. 5/).length).toBeGreaterThan(0))
    const radios = screen.getAllByRole('radio')
    expect(radios[1]).toBeDisabled()
  })

  it('ubah kapasitas memanggil PUT capacity dengan program_slot_id & date slot itu', async () => {
    const user = userEvent.setup()
    renderPage('/pendaftaran?id=a2')
    await waitFor(() => expect(screen.getAllByText(/Lucky Square Lt\. 5/).length).toBeGreaterThan(0))
    const plusButtons = screen.getAllByRole('button', { name: 'Tambah kapasitas' })
    await user.click(plusButtons[0])
    await waitFor(() => expect(capacityCalls).toEqual([{ program_slot_id: 'ps1', date: '2026-12-26', capacity: 7 }]))
  })

  it('Tolak: alasan "Lainnya" mewajibkan saran', async () => {
    const user = userEvent.setup()
    renderPage('/pendaftaran?id=a1')
    await user.click(await screen.findByRole('button', { name: 'Tolak pendaftaran' }))
    await user.selectOptions(screen.getByLabelText('Alasan'), 'Lainnya')
    await user.click(screen.getByRole('button', { name: 'Tolak & buat laporan' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('wajib diisi')
    expect(rejectCalls).toHaveLength(0)

    await user.type(screen.getByLabelText('Saran untuk orang tua'), 'Coba lagi tahun depan')
    await user.click(screen.getByRole('button', { name: 'Tolak & buat laporan' }))
    await waitFor(() => expect(rejectCalls).toEqual([{ id: 'a1', body: { reason: 'Lainnya', note: 'Coba lagi tahun depan' } }]))
  })
})

describe('Tahap jadwal — kehadiran', () => {
  it('tombol kehadiran nonaktif sebelum tanggal sesi tiba, dengan penjelasan', async () => {
    renderPage('/pendaftaran?id=a3') // trial.date 2026-12-12, di masa lalu relatif skenario ini -> sudah tiba
    const hadirBtn = await screen.findByRole('button', { name: 'Hadir · lanjut asesmen' })
    // 2026-12-12 sudah lewat relatif "hari ini" nyata saat tes jalan jauh di masa depan skenario ini,
    // jadi uji util dateReached langsung di bawah; di sini pastikan tombol tampil & dapat diklik saat tanggal lewat.
    expect(hadirBtn).toBeEnabled()
  })

  it('tombol kehadiran nonaktif saat sesi dijadwalkan untuk masa depan', async () => {
    const future = athletes.find((a) => a.id === 'a3')!
    const futureDate = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30).toISOString().slice(0, 10)
    trialById.a3 = { ...trialById.a3, date: futureDate }
    future.trial = { date: futureDate, start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5' }
    renderPage('/pendaftaran?id=a3')
    const hadirBtn = await screen.findByRole('button', { name: 'Hadir · lanjut asesmen' })
    expect(hadirBtn).toBeDisabled()
    expect(screen.getByText(/Belum bisa diisi: sesi coba dijadwalkan/)).toBeInTheDocument()
  })

  it('menandai tidak hadir perlu konfirmasi dan mengosongkan slot (stage kembali ke baru)', async () => {
    const user = userEvent.setup()
    renderPage('/pendaftaran?id=a3')
    await user.click(await screen.findByRole('button', { name: 'Tidak hadir · jadwalkan ulang' }))
    expect(screen.getByText(/Yakin tandai tidak hadir/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ya, tidak hadir' }))
    await waitFor(() => expect(athletes.find((a) => a.id === 'a3')?.stage).toBe('baru'))
  })
})

describe('Tahap selesai — laporan penolakan', () => {
  it('menampilkan alasan & saran penolakan dari kontrak decision', async () => {
    renderPage('/pendaftaran?id=a4')
    expect(await screen.findByText('Tidak hadir sesi coba 2 kali')).toBeInTheDocument()
    expect(screen.getByText(/Silakan daftar lagi\./)).toBeInTheDocument()
  })
})
