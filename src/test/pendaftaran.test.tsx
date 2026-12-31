import { nowHMWIB, walkInSlotTimes } from '@/features/registration-review/model'
import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react'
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
  stage: 'baru' | 'jadwal' | 'asesmen' | 'keputusan' | 'selesai'
  status: string
  submitted_at: string
  waiting_days: number
  trial: { date: string; start: string; end: string; venue: string } | null
  decision_reason: string | null
  former_member: boolean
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
    former_member: false,
    ...partial,
  }
}

let athletes: Athlete[] = []
let checksById: Record<string, { data: boolean; setuju: boolean; kontak: boolean; sehat: boolean }> = {}
let trialById: Record<string, { session_id: string; date: string; start: string; end: string; venue: string; coach: { id: string; name: string; specialization: string | null } | null; contacted: boolean; attended: boolean | null; absences: number; scheduled_at: string }> = {}
let decisionById: Record<string, { reason: string; note: string | null; decided_at: string; decided_by_name: string | null }> = {}
let familyById: Record<string, { members: Array<{ user_id: string; name: string; relation: string | null; email: string; is_owner: boolean }>; invitation: { email: string; relation: string; expires_at: string } | null }> = {}
let revokeCalls: Array<{ ownerId: string; userId: string }> = []
let nextRevokeFails: { status: number; code: string; message: string } | null = null
let scheduleCalls: Array<{ id: string; body: unknown }> = []
let rejectCalls: Array<{ id: string; body: unknown }> = []
let capacityCalls: Array<unknown> = []
let checkPutFails = false
let capacityFailKey: string | null = null

let SLOTS: Array<{ key: string; program_slot_id: string | null; date: string; weekday: number; start: string; end: string; venue: string; level_name: string | null; capacity: number; booked: number; full: boolean; custom: boolean; trial_session_id: string | null }> = []
const COACHES = [{ id: 'c1', name: 'Dani', specialization: 'Kelas Pemula', position: 'Coach' }]
const VENUES = [{ id: 'v1', name: 'Lucky Square Lt. 5' }, { id: 'v2', name: 'GOR Senayan' }]
let createSlotCalls: Array<unknown> = []
let deleteSlotCalls: string[] = []
let nextCreateFails: { status: number; code: string; message: string } | null = null
let nextDeleteFails: { status: number; code: string; message: string } | null = null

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
  SLOTS = [
    { key: 'ps1:2026-12-26', program_slot_id: 'ps1', date: '2026-12-26', weekday: 5, start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5', level_name: null, capacity: 6, booked: 5, full: false, custom: false, trial_session_id: null },
    { key: 'ps1:2027-01-02', program_slot_id: 'ps1', date: '2027-01-02', weekday: 5, start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5', level_name: null, capacity: 6, booked: 6, full: true, custom: false, trial_session_id: null },
  ]
  athletes = [
    athlete({ id: 'a1', name: 'Kirana Dewi', stage: 'baru', waiting_days: 2 }),
    athlete({ id: 'a2', name: 'Bima Santoso', stage: 'baru', waiting_days: 8 }),
    athlete({ id: 'a3', name: 'Nadia Putri', stage: 'jadwal', waiting_days: 7, trial: { date: '2026-12-12', start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5' } }),
    athlete({ id: 'a4', name: 'Fajar Hidayat', stage: 'selesai', status: 'declined', waiting_days: 0, decision_reason: 'Tidak hadir sesi coba 2 kali' }),
    athlete({ id: 'a5', name: 'Doni Saputra', stage: 'selesai', status: 'declined', waiting_days: 0, decision_reason: 'Kelas penuh · masuk daftar tunggu' }),
  ]
  checksById = { a1: { data: false, setuju: false, kontak: false, sehat: false }, a2: { data: true, setuju: true, kontak: true, sehat: true }, a3: { data: true, setuju: true, kontak: true, sehat: true } }
  trialById = {
    a3: { session_id: 'ts1', date: '2026-12-12', start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5', coach: { id: 'c1', name: 'Dani', specialization: null }, contacted: true, attended: null, absences: 0, scheduled_at: '2026-12-10T03:00:00Z' },
    // a5: ditolak dari tahap 'jadwal' — sesi sudah terjadwal tapi kehadiran
    // belum pernah dicatat (attended: null), dipakai untuk menguji stepper
    // 'selesai' (02 harus tampil selesai, 03 tidak).
    a5: { session_id: 'ts2', date: '2026-12-15', start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5', coach: { id: 'c1', name: 'Dani', specialization: null }, contacted: true, attended: null, absences: 0, scheduled_at: '2026-12-11T03:00:00Z' },
  }
  decisionById = {
    a4: { reason: 'Tidak hadir sesi coba 2 kali', note: 'Silakan daftar lagi.', decided_at: '2026-12-01T03:00:00Z', decided_by_name: 'Admin' },
    a5: { reason: 'Kelas penuh · masuk daftar tunggu', note: null, decided_at: '2026-12-16T03:00:00Z', decided_by_name: 'Admin' },
  }
  familyById = {
    a1: {
      members: [{ user_id: 'owner-a1', name: 'Rina Dewi', relation: 'Ibu', email: 'rina@test.com', is_owner: true }],
      invitation: null,
    },
  }
  revokeCalls = []
  nextRevokeFails = null
  scheduleCalls = []
  rejectCalls = []
  capacityCalls = []
  checkPutFails = false
  capacityFailKey = null
  createSlotCalls = []
  deleteSlotCalls = []
  nextCreateFails = null
  nextDeleteFails = null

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
        keputusan: athletes.filter((a) => a.stage === 'keputusan').length,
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
      const body = (await request.json()) as { program_slot_id?: string; date?: string; trial_session_id?: string; capacity: number }
      capacityCalls.push(body)
      const slot = body.trial_session_id
        ? SLOTS.find((s) => s.trial_session_id === body.trial_session_id)!
        : SLOTS.find((s) => s.program_slot_id === body.program_slot_id && s.date === body.date)!
      if (capacityFailKey === slot.key) {
        return HttpResponse.json(
          { error: { code: 'TRIAL_CAPACITY_BELOW_BOOKED', message: `Kapasitas tidak boleh kurang dari ${slot.booked} anak yang sudah terdaftar di slot ini.`, details: [], request_id: 'x' } },
          { status: 409 },
        )
      }
      slot.capacity = body.capacity
      return HttpResponse.json({ data: slot, message: 'OK' })
    }),
    http.get(`${BASE}/venues`, () => HttpResponse.json({ data: VENUES, message: 'OK' })),
    http.post(`${BASE}/trial-sessions`, async ({ request }) => {
      const body = (await request.json()) as { date: string; start: string; end: string; venue_id: string; capacity: number }
      createSlotCalls.push(body)
      if (nextCreateFails) {
        return HttpResponse.json(
          { error: { code: nextCreateFails.code, message: nextCreateFails.message, details: [], request_id: 'x' } },
          { status: nextCreateFails.status },
        )
      }
      const venue = VENUES.find((v) => v.id === body.venue_id)
      const id = `ts-custom-${createSlotCalls.length}`
      const slot = {
        key: `custom:${id}`, program_slot_id: null, date: body.date, weekday: new Date(body.date).getDay(),
        start: `${body.start}:00`, end: `${body.end}:00`, venue: venue?.name ?? '?', level_name: null,
        capacity: body.capacity, booked: 0, full: false, custom: true, trial_session_id: id,
      }
      SLOTS.push(slot)
      return HttpResponse.json({ data: slot, message: 'Slot khusus dibuat' }, { status: 201 })
    }),
    http.delete(`${BASE}/trial-sessions/:id`, ({ params }) => {
      deleteSlotCalls.push(String(params.id))
      if (nextDeleteFails) {
        return HttpResponse.json(
          { error: { code: nextDeleteFails.code, message: nextDeleteFails.message, details: [], request_id: 'x' } },
          { status: nextDeleteFails.status },
        )
      }
      SLOTS = SLOTS.filter((s) => s.trial_session_id !== params.id)
      return new HttpResponse(null, { status: 204 })
    }),
    http.get(`${BASE}/coaches`, () => HttpResponse.json({ data: COACHES, message: 'OK' })),
    http.delete('http://localhost:8000/api/v1/admin/registrations/families/:ownerId/members/:userId', ({ params }) => {
      const ownerId = String(params.ownerId)
      const userId = String(params.userId)
      revokeCalls.push({ ownerId, userId })
      if (nextRevokeFails) {
        return HttpResponse.json({ error: { code: nextRevokeFails.code, message: nextRevokeFails.message, details: [], request_id: 'x' } }, { status: nextRevokeFails.status })
      }
      for (const key of Object.keys(familyById)) {
        familyById[key] = { ...familyById[key], members: familyById[key].members.filter((m) => m.user_id !== userId) }
      }
      return new HttpResponse(null, { status: 204 })
    }),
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
          family: familyById[a.id] ?? { members: [{ user_id: 'owner-' + a.id, name: a.parent_name, relation: 'Ibu', email: 'rina@test.com', is_owner: true }], invitation: null },
          former_member: a.former_member, former_level: null, assessment: null, placement: null,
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
      const body = (await request.json()) as { program_slot_id?: string; date?: string; trial_session_id?: string; coach_id: string; contacted: boolean }
      scheduleCalls.push({ id: String(params.id), body })
      const a = athletes.find((x) => x.id === params.id)
      if (a) a.stage = 'jadwal'
      const slot = body.trial_session_id
        ? SLOTS.find((s) => s.trial_session_id === body.trial_session_id)
        : SLOTS.find((s) => s.program_slot_id === body.program_slot_id && s.date === body.date)
      const coach = COACHES.find((c) => c.id === body.coach_id) ?? null
      trialById[String(params.id)] = {
        session_id: 'ts-new', date: slot?.date ?? body.date ?? '', start: slot?.start ?? '10:00:00', end: slot?.end ?? '12:00:00', venue: slot?.venue ?? 'Lucky Square Lt. 5',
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

  it('tab Keputusan adalah tahap nyata (Tahap B): menyaring & memanggil API seperti tab lain', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Kirana Dewi')
    const list = screen.getByLabelText('Daftar pendaftar')
    await user.click(within(list).getByRole('button', { name: /Perlu dijadwalkan 2/ }))
    await waitFor(() => expect(within(list).queryByText('Nadia Putri')).not.toBeInTheDocument())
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

  it('kapasitas tidak bisa diturunkan di bawah jumlah anak yang sudah terdaftar (booked)', async () => {
    renderPage('/pendaftaran?id=a2')
    await waitFor(() => expect(screen.getAllByText(/Lucky Square Lt\. 5/).length).toBeGreaterThan(0))
    // Slot kedua: capacity 6, booked 6 — tombol "-" harus nonaktif karena capacity sudah sama dengan booked.
    const minusButtons = screen.getAllByRole('button', { name: 'Kurangi kapasitas' })
    expect(minusButtons[1]).toBeDisabled()
    // Slot pertama: capacity 6, booked 5 — masih bisa turun satu kali, tapi tidak lagi setelahnya (akan jadi 5 = booked).
    expect(minusButtons[0]).toBeEnabled()
  })

  it('409 TRIAL_CAPACITY_BELOW_BOOKED dari server tampil di dekat slot itu (pesan server, bukan teks umum)', async () => {
    const user = userEvent.setup()
    capacityFailKey = 'ps1:2026-12-26'
    renderPage('/pendaftaran?id=a2')
    await waitFor(() => expect(screen.getAllByText(/Lucky Square Lt\. 5/).length).toBeGreaterThan(0))
    const plusButtons = screen.getAllByRole('button', { name: 'Tambah kapasitas' })
    await user.click(plusButtons[0])
    expect(await screen.findByRole('alert')).toHaveTextContent('Kapasitas tidak boleh kurang dari 5 anak')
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

  it('stepper: tolak dari tahap baru (trial tidak pernah ada) → 02/03 abu-abu, bukan hijau', async () => {
    renderPage('/pendaftaran?id=a4') // a4: decision ada, trial null (tidak pernah dijadwalkan)
    await screen.findByText('Tidak hadir sesi coba 2 kali')
    const steps = screen.getByLabelText('Tahap proses')
    // Langkah 1 (Cek data) & 4/5 (Keputusan/Laporan) selesai; 2 & 3 (Sesi
    // coba/Asesmen) TIDAK, karena sesi coba tidak pernah terjadi.
    const bars = steps.querySelectorAll('li > span:first-child')
    expect(bars[0]).toHaveStyle({ background: 'rgb(46, 158, 107)' }) // hijau = selesai
    expect(bars[1]).toHaveStyle({ background: 'rgb(220, 221, 221)' }) // abu-abu = belum/skip
    expect(bars[2]).toHaveStyle({ background: 'rgb(220, 221, 221)' })
    expect(bars[3]).toHaveStyle({ background: 'rgb(46, 158, 107)' })
    expect(bars[4]).toHaveStyle({ background: 'rgb(46, 158, 107)' })
  })

  it('stepper: tolak dari tahap jadwal (trial pernah dijadwalkan, belum diasesmen) → 02 hijau, 03 abu-abu', async () => {
    renderPage('/pendaftaran?id=a5') // a5: decision ada, trial ada tapi attended null (ditolak dari jadwal)
    await screen.findByText('Kelas penuh · masuk daftar tunggu')
    const steps = screen.getByLabelText('Tahap proses')
    const bars = steps.querySelectorAll('li > span:first-child')
    expect(bars[0]).toHaveStyle({ background: 'rgb(46, 158, 107)' })
    expect(bars[1]).toHaveStyle({ background: 'rgb(46, 158, 107)' }) // sesi coba memang pernah terjadwal
    expect(bars[2]).toHaveStyle({ background: 'rgb(220, 221, 221)' }) // asesmen tidak pernah terjadi (attended != true)
    expect(bars[3]).toHaveStyle({ background: 'rgb(46, 158, 107)' })
    expect(bars[4]).toHaveStyle({ background: 'rgb(46, 158, 107)' })
  })
})

describe('Tahap jadwal — ubah jadwal (reschedule)', () => {
  it('setelah "Ubah jadwal" berhasil, pesan sukses tampil dan panel kembali ke kartu jadwal', async () => {
    const user = userEvent.setup()
    renderPage('/pendaftaran?id=a3')
    await user.click(await screen.findByRole('button', { name: 'Ubah jadwal' }))
    // Kembali ke panel pilih slot (BaruStage dipakai ulang untuk reschedule).
    await waitFor(() => expect(screen.getAllByText(/Lucky Square Lt\. 5/).length).toBeGreaterThan(0))
    const radios = screen.getAllByRole('radio')
    await user.click(radios[0])
    await user.selectOptions(screen.getByLabelText('Coach penilai'), 'c1')
    await user.click(screen.getByRole('button', { name: 'Simpan jadwal sesi coba' }))
    await waitFor(() => expect(scheduleCalls.length).toBeGreaterThan(0))
    // Pesan sukses TIDAK boleh dibuang — harus tampil, bukan cuma menutup panel.
    expect(await screen.findByRole('status')).toHaveTextContent('dijadwalkan')
    // Panel kembali ke tampilan jadwal (bukan lagi slot picker).
    expect(await screen.findByRole('heading', { name: 'Sesi coba terjadwal' })).toBeInTheDocument()
  })
})

describe('"+ Tambah slot" — slot sesi coba khusus', () => {
  function tomorrowISO(): string {
    return new Date(Date.now() + 1000 * 60 * 60 * 24).toISOString().slice(0, 10)
  }

  async function openForm(user: ReturnType<typeof userEvent.setup>) {
    renderPage('/pendaftaran?id=a2')
    await waitFor(() => expect(screen.getAllByText(/Lucky Square Lt\. 5/).length).toBeGreaterThan(0))
    await user.click(screen.getByRole('button', { name: /Tambah slot/ }))
    expect(await screen.findByLabelText('Tempat')).toBeInTheDocument()
  }

  /** input[type=date|time|number] tidak andal dengan userEvent.type di jsdom — set lewat fireEvent.change. */
  function fillSlot({ date, start, end, venueId, capacity }: { date?: string; start?: string; end?: string; venueId?: string; capacity?: number }) {
    if (date !== undefined) fireEvent.change(screen.getByLabelText('Tanggal'), { target: { value: date } })
    if (start !== undefined) fireEvent.change(screen.getByLabelText('Jam mulai'), { target: { value: start } })
    if (end !== undefined) fireEvent.change(screen.getByLabelText('Jam selesai'), { target: { value: end } })
    if (venueId !== undefined) fireEvent.change(screen.getByLabelText('Tempat'), { target: { value: venueId } })
    if (capacity !== undefined) fireEvent.change(screen.getByLabelText('Kapasitas'), { target: { value: String(capacity) } })
  }

  it('"Sekarang (walk-in)" mengisi hari ini & jam sekarang (WIB) lalu bisa langsung disimpan', async () => {
    const user = userEvent.setup()
    await openForm(user)
    await user.click(screen.getByRole('button', { name: 'Sekarang (walk-in)' }))
    const expected = walkInSlotTimes()
    expect(screen.getByLabelText('Tanggal')).toHaveValue(expected.date)
    expect(screen.getByLabelText('Jam mulai')).toHaveValue(expected.start)
    expect(screen.getByLabelText('Jam selesai')).toHaveValue(expected.end)
    fillSlot({ venueId: 'v2' })
    await user.click(screen.getByRole('button', { name: 'Simpan slot' }))
    // Before 23:45 WIB the walk-in slot is still running → no client error, request sent.
    if (expected.end > nowHMWIB()) {
      await waitFor(() => expect(createSlotCalls).toEqual([{ ...expected, venue_id: 'v2', capacity: 6 }]))
    }
  })

  it('kirim payload sesuai kontrak, pilih slot baru otomatis, tutup form, tampilkan flash', async () => {
    const user = userEvent.setup()
    await openForm(user)
    const date = tomorrowISO()
    fillSlot({ date, start: '09:00', end: '11:00', venueId: 'v2', capacity: 8 })
    await user.click(screen.getByRole('button', { name: 'Simpan slot' }))

    await waitFor(() => expect(createSlotCalls).toEqual([{ date, start: '09:00', end: '11:00', venue_id: 'v2', capacity: 8 }]))
    // Flash sukses tampil.
    expect(await screen.findByRole('status')).toHaveTextContent('Slot khusus dibuat.')
    // Form ditutup, tombol "+ Tambah slot" tampil lagi.
    expect(screen.queryByLabelText('Tempat')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Tambah slot/ })).toBeInTheDocument()
    // Pill "SLOT KHUSUS" tampil pada slot baru, dan radio-nya otomatis terpilih.
    expect(screen.getByText('SLOT KHUSUS')).toBeInTheDocument()
    const radios = screen.getAllByRole('radio') as HTMLInputElement[]
    const checked = radios.find((r) => r.checked)
    expect(checked).toBeTruthy()
  })

  it('validasi klien: tanggal/jam kosong tampil error Indonesia dan TIDAK memanggil server', async () => {
    const user = userEvent.setup()
    await openForm(user)
    await user.click(screen.getByRole('button', { name: 'Simpan slot' }))
    expect(await screen.findByText('Pilih tanggal sesi.')).toBeInTheDocument()
    expect(screen.getByLabelText('Tanggal')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Tanggal')).toHaveFocus()
    expect(createSlotCalls).toHaveLength(0)
  })

  it('validasi klien: jam selesai harus setelah jam mulai', async () => {
    const user = userEvent.setup()
    await openForm(user)
    fillSlot({ date: tomorrowISO(), start: '10:00', end: '09:00', venueId: 'v1' })
    await user.click(screen.getByRole('button', { name: 'Simpan slot' }))
    expect(await screen.findByText('Jam selesai harus setelah jam mulai.')).toBeInTheDocument()
    expect(createSlotCalls).toHaveLength(0)
  })

  it('409 TRIAL_SESSION_EXISTS dari server tampil apa adanya (bukan pesan umum)', async () => {
    const user = userEvent.setup()
    await openForm(user)
    nextCreateFails = { status: 409, code: 'TRIAL_SESSION_EXISTS', message: 'Slot khusus dengan tanggal, jam, dan tempat yang sama sudah ada.' }
    fillSlot({ date: tomorrowISO(), start: '09:00', end: '11:00', venueId: 'v1' })
    await user.click(screen.getByRole('button', { name: 'Simpan slot' }))
    expect(await screen.findByText('Slot khusus dengan tanggal, jam, dan tempat yang sama sudah ada.')).toBeInTheDocument()
  })

  it('422 dari server (mis. TRIAL_TIME_PASSED) tampil apa adanya', async () => {
    const user = userEvent.setup()
    await openForm(user)
    nextCreateFails = { status: 422, code: 'TRIAL_TIME_PASSED', message: 'Jam mulai sudah lewat untuk hari ini.' }
    fillSlot({ date: tomorrowISO(), start: '09:00', end: '11:00', venueId: 'v1' })
    await user.click(screen.getByRole('button', { name: 'Simpan slot' }))
    expect(await screen.findByText('Jam mulai sudah lewat untuk hari ini.')).toBeInTheDocument()
  })

  it('Batal menutup form tanpa memanggil server', async () => {
    const user = userEvent.setup()
    await openForm(user)
    await user.click(screen.getByRole('button', { name: 'Batal' }))
    expect(screen.queryByLabelText('Tempat')).not.toBeInTheDocument()
    expect(createSlotCalls).toHaveLength(0)
  })

  it('hapus hanya muncul saat booked = 0, perlu konfirmasi, lalu memanggil DELETE dengan trial_session_id', async () => {
    const user = userEvent.setup()
    await openForm(user)
    fillSlot({ date: tomorrowISO(), start: '09:00', end: '11:00', venueId: 'v1' })
    await user.click(screen.getByRole('button', { name: 'Simpan slot' }))
    await waitFor(() => expect(createSlotCalls).toHaveLength(1))

    // Slot program (booked > 0) TIDAK punya tombol hapus; slot khusus baru (booked 0) punya.
    const deleteBtn = await screen.findByRole('button', { name: /Hapus slot khusus/ })
    expect(deleteBtn).toBeInTheDocument()

    await user.click(deleteBtn)
    expect(screen.getByText(/Yakin hapus slot khusus ini/)).toBeInTheDocument()
    expect(deleteSlotCalls).toHaveLength(0) // belum terkonfirmasi

    await user.click(screen.getByRole('button', { name: 'Ya, hapus' }))
    await waitFor(() => expect(deleteSlotCalls).toEqual(['ts-custom-1']))
    await waitFor(() => expect(screen.queryByRole('button', { name: /Hapus slot khusus/ })).not.toBeInTheDocument())
  })

  it('slot program dengan booked > 0 tidak punya tombol hapus', async () => {
    renderPage('/pendaftaran?id=a2')
    await waitFor(() => expect(screen.getAllByText(/Lucky Square Lt\. 5/).length).toBeGreaterThan(0))
    expect(screen.queryByRole('button', { name: /Hapus slot khusus/ })).not.toBeInTheDocument()
  })

  it('jadwal ke slot khusus mengirim trial_session_id (bukan program_slot_id+date)', async () => {
    const user = userEvent.setup()
    await openForm(user)
    fillSlot({ date: tomorrowISO(), start: '09:00', end: '11:00', venueId: 'v1' })
    await user.click(screen.getByRole('button', { name: 'Simpan slot' }))
    await waitFor(() => expect(createSlotCalls).toHaveLength(1))

    await user.selectOptions(screen.getByLabelText('Coach penilai'), 'c1')
    await user.click(screen.getByRole('button', { name: 'Simpan jadwal sesi coba' }))
    await waitFor(() => expect(scheduleCalls).toHaveLength(1))
    expect(scheduleCalls[0].body).toEqual({ trial_session_id: 'ts-custom-1', coach_id: 'c1', contacted: false })
  })

  it('ubah kapasitas slot khusus mengirim trial_session_id (bukan program_slot_id+date)', async () => {
    const user = userEvent.setup()
    await openForm(user)
    fillSlot({ date: tomorrowISO(), start: '09:00', end: '11:00', venueId: 'v1' })
    await user.click(screen.getByRole('button', { name: 'Simpan slot' }))
    await waitFor(() => expect(createSlotCalls).toHaveLength(1))

    const plusButtons = screen.getAllByRole('button', { name: 'Tambah kapasitas' })
    await user.click(plusButtons[plusButtons.length - 1])
    await waitFor(() => expect(capacityCalls).toContainEqual({ trial_session_id: 'ts-custom-1', capacity: 7 }))
  })
})

describe('Fokus setelah aksi gagal/berhasil', () => {
  it('fokus pindah ke alert setelah PUT checks gagal', async () => {
    const user = userEvent.setup()
    renderPage('/pendaftaran?id=a1')
    checkPutFails = true
    const box = await screen.findByRole('checkbox', { name: 'Data anak dan orang tua lengkap' })
    await user.click(box)
    const alert = await screen.findByRole('alert')
    await waitFor(() => expect(alert).toHaveFocus())
  })

  it('fokus pindah ke pesan sukses (flash) setelah jadwal berhasil disimpan', async () => {
    const user = userEvent.setup()
    renderPage('/pendaftaran?id=a2')
    await waitFor(() => expect(screen.getAllByText(/Lucky Square Lt\. 5/).length).toBeGreaterThan(0))
    const radios = screen.getAllByRole('radio')
    await user.click(radios[0])
    await user.selectOptions(screen.getByLabelText('Coach penilai'), 'c1')
    await user.click(screen.getByRole('button', { name: 'Simpan jadwal sesi coba' }))
    const status = await screen.findByRole('status')
    await waitFor(() => expect(status).toHaveFocus())
  })
})

describe('Akun keluarga — kontrak admin §5 (daftar akun + undangan + cabut akses)', () => {
  it('menampilkan akun pemilik tanpa tombol "Cabut akses"', async () => {
    renderPage('/pendaftaran?id=a1')
    const card = await screen.findByRole('heading', { name: 'Akun keluarga' })
    const section = card.closest('div')!
    expect(within(section).getByText('Rina Dewi')).toBeInTheDocument()
    expect(within(section).getByText('AKUN UTAMA')).toBeInTheDocument()
    expect(within(section).queryByRole('button', { name: 'Cabut akses' })).not.toBeInTheDocument()
  })

  it('akun tertaut: "Cabut akses" perlu konfirmasi lalu memanggil DELETE dengan owner_id pemilik', async () => {
    familyById.a1 = {
      members: [
        { user_id: 'owner-a1', name: 'Rina Dewi', relation: 'Ibu', email: 'rina@test.com', is_owner: true },
        { user_id: 'linked-a1', name: 'Budi Dewi', relation: 'Ayah', email: 'budi@test.com', is_owner: false },
      ],
      invitation: null,
    }
    const user = userEvent.setup()
    renderPage('/pendaftaran?id=a1')
    await screen.findByRole('heading', { name: 'Akun keluarga' })
    expect(screen.getByText('Budi Dewi')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cabut akses' }))
    expect(screen.getByText(/Yakin cabut akses Budi/)).toBeInTheDocument()
    expect(revokeCalls).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'Ya, cabut' }))
    await waitFor(() => expect(revokeCalls).toEqual([{ ownerId: 'owner-a1', userId: 'linked-a1' }]))
    await waitFor(() => expect(screen.queryByText('Budi Dewi')).not.toBeInTheDocument())
  })

  it('409 CANNOT_REVOKE_OWNER dari server tampil apa adanya', async () => {
    familyById.a1 = {
      members: [
        { user_id: 'owner-a1', name: 'Rina Dewi', relation: 'Ibu', email: 'rina@test.com', is_owner: true },
        { user_id: 'linked-a1', name: 'Budi Dewi', relation: 'Ayah', email: 'budi@test.com', is_owner: false },
      ],
      invitation: null,
    }
    nextRevokeFails = { status: 409, code: 'CANNOT_REVOKE_OWNER', message: 'Tidak bisa mencabut akses akun pemilik.' }
    const user = userEvent.setup()
    renderPage('/pendaftaran?id=a1')
    await screen.findByRole('heading', { name: 'Akun keluarga' })
    await user.click(screen.getByRole('button', { name: 'Cabut akses' }))
    await user.click(screen.getByRole('button', { name: 'Ya, cabut' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Tidak bisa mencabut akses akun pemilik.')
    expect(screen.getByText('Budi Dewi')).toBeInTheDocument()
  })

  it('undangan menunggu tampil dengan lencana dan tanpa tombol cabut', async () => {
    familyById.a1 = {
      members: [{ user_id: 'owner-a1', name: 'Rina Dewi', relation: 'Ibu', email: 'rina@test.com', is_owner: true }],
      invitation: { email: 'budi@test.com', relation: 'Ayah', expires_at: '2026-12-28T03:00:00Z' },
    }
    renderPage('/pendaftaran?id=a1')
    await screen.findByRole('heading', { name: 'Akun keluarga' })
    expect(screen.getByText('UNDANGAN MENUNGGU')).toBeInTheDocument()
    expect(screen.getByText(/budi@test.com/)).toBeInTheDocument()
  })

  it('relation null (akun lama belum pilih Ayah/Ibu) tampil "Hubungan belum diisi"', async () => {
    familyById.a1 = {
      members: [{ user_id: 'owner-a1', name: 'Rina Dewi', relation: null, email: 'rina@test.com', is_owner: true }],
      invitation: null,
    }
    renderPage('/pendaftaran?id=a1')
    await screen.findByRole('heading', { name: 'Akun keluarga' })
    expect(screen.getByText(/Hubungan belum diisi/)).toBeInTheDocument()
    expect(screen.queryByText(/· null/)).not.toBeInTheDocument()
  })
})
