import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { RiwayatLombaPage } from '@/pages/riwayat-lomba'
import { useAuthStore } from '@/features/auth/store'
import type { FamilyAthleteListItem, RaceHistoryOut, RaceOut } from '@/features/family/types'

const BASE = 'http://localhost:8000/api/v1/family'

function listItem(p: Partial<FamilyAthleteListItem> & { id: string; name: string }): FamilyAthleteListItem {
  return {
    first_name: p.name.split(' ')[0],
    initials: p.name.split(' ').map((w) => w[0]).slice(0, 2).join(''),
    reg_no: 'AS-2503-0117',
    status: 'active',
    is_self: false,
    program: { id: 'prog1', name: 'Reguler Weekday' },
    level: 'Canopus 1',
    coach: 'Sandri',
    submitted_at: '2026-03-04T03:00:00Z',
    age: 9,
    ...p,
  }
}

function athleteDetailOf(p: Partial<FamilyAthleteListItem> & { id: string; name: string }) {
  const base = listItem(p)
  return {
    ...base,
    sex: 'P' as const,
    birth_date: '2017-03-14',
    general: { nickname: null, birth_place: null, address: null, dominant_hand: null, updated_at: null, updated_by_role: null },
    school: null,
    health: { blood_type: null, allergy: null, health_condition: null, medication_carried: null, routine_medication: null, doctor: null, insurance: null, coach_message: null, height_cm: null, weight_kg: null, updated_at: null, updated_by_role: null },
    gear: { shoe: null, helmet: null, protector: null, jersey: null, registration_gear: 'advice', updated_at: null, updated_by_role: null },
    account_holder: { name: 'Hendra Qurani', relation: 'Ayah', phone: '081211114471', email: 'hendra@contoh.id', is_emergency_contact: true },
    contacts: [],
    injuries: [],
    consents: { media: { granted: false, updated_at: null }, internal: { granted: true, updated_at: null }, external_race: { granted: true, updated_at: null }, ai: { granted: false, updated_at: null } },
    documents: [],
    cover: null,
    photo_count: 0,
  }
}

function race(p: Partial<RaceOut> & { id: string; name: string; date: string }): RaceOut {
  return {
    location: null,
    discipline: 'Speed',
    coach_note: null,
    best_label: 'PERINGKAT 1',
    results: [],
    files: [],
    ...p,
  }
}

function emptyHistory(): RaceHistoryOut {
  return { stats: { races: 0, medals: { emas: 0, perak: 0, perunggu: 0 }, pb_200: null }, pb_chart: [], years: [], races: [] }
}

let athletesList: FamilyAthleteListItem[] = []
let detailsById: Record<string, ReturnType<typeof athleteDetailOf>> = {}
let racesById: Record<string, RaceHistoryOut> = {}
let reportCalls: Array<{ athleteId: string; body: unknown }> = []
let patchRaceCalls: Array<{ athleteId: string; raceId: string; body: unknown }> = []
let deleteRaceCalls: string[] = []
let patchResultCalls: Array<{ resultId: string; body: unknown }> = []
let deleteResultCalls: string[] = []

function renderPage(url = '/riwayat-lomba') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/riwayat-lomba" element={<RiwayatLombaPage />} />
          <Route path="/daftar" element={<div>HALAMAN DAFTAR</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
  useAuthStore.setState({ user: { id: 'u1', name: 'Hendra Qurani', permissions: [] } as never, accessToken: 'tok', isAuthenticated: true, isLoading: false })

  const medina = listItem({ id: 'medina', name: 'Medina Qurani' })
  const rafa = listItem({ id: 'rafa', name: 'Rafa Qurani', age: 6, level: null, coach: null })
  athletesList = [medina, rafa]
  detailsById = { medina: athleteDetailOf(medina), rafa: athleteDetailOf(rafa) }

  racesById = {
    medina: {
      stats: { races: 2, medals: { emas: 1, perak: 0, perunggu: 1 }, pb_200: { ms: 24800, sub_text: 'dtk · −3,3 sejak 2025' } },
      pb_chart: [
        { race_id: 'r1', date: '2025-03-16', ms: 28100 },
        { race_id: 'r2', date: '2026-11-29', ms: 24800 },
      ],
      years: [2026, 2025],
      races: [
        race({
          id: 'r2', name: 'Kejuaraan Antarklub Seri 3', date: '2026-11-29', location: 'Bandung', discipline: 'Speed', best_label: 'EMAS',
          results: [
            { id: 'res1', event: 'sprint_200', event_label: 'Sprint 200 m', time_ms: 24800, result_label: '24,8 dtk', rank: 1, field_size: 14, rank_label: '1 dari 14', medal: 'emas', is_pb_new: true },
          ],
          files: [],
        }),
        race({
          id: 'r1', name: 'Fun Race Allstar', date: '2025-03-16', location: 'Lucky Square', discipline: 'Speed', best_label: 'PERUNGGU',
          results: [
            { id: 'res2', event: 'sprint_200', event_label: 'Sprint 200 m', time_ms: 28100, result_label: '28,1 dtk', rank: 3, field_size: 10, rank_label: '3 dari 10', medal: 'perunggu', is_pb_new: false },
          ],
          files: [],
        }),
      ],
    },
    rafa: emptyHistory(),
  }
  reportCalls = []
  patchRaceCalls = []
  deleteRaceCalls = []
  patchResultCalls = []
  deleteResultCalls = []

  server.use(
    http.get(`${BASE}/athletes`, () => HttpResponse.json({ data: athletesList, message: 'OK' })),
    http.get(`${BASE}/athletes/:id`, ({ params }) => {
      const d = detailsById[params.id as string]
      if (!d) return HttpResponse.json({ error: { code: 'ATHLETE_NOT_FOUND', message: 'Tidak ditemukan', details: [], request_id: 'x' } }, { status: 404 })
      return HttpResponse.json({ data: d, message: 'OK' })
    }),
    http.get(`${BASE}/members`, () =>
      HttpResponse.json({ data: { members: [{ user_id: 'u1', name: 'Hendra Qurani', relation: 'Ayah', email: 'hendra@contoh.id', phone: '081211114471', is_owner: true, is_me: true }], invitation: null, can_invite: true, invite_relation: 'Ibu', needs_relation: false }, message: 'OK' }),
    ),
    http.get(`${BASE}/athletes/:id/races`, ({ params }) => {
      const h = racesById[params.id as string] ?? emptyHistory()
      return HttpResponse.json({ data: h, message: 'OK' })
    }),
    http.post(`${BASE}/athletes/:id/races/results`, async ({ params, request }) => {
      const body = (await request.json()) as Record<string, unknown>
      reportCalls.push({ athleteId: params.id as string, body })
      if (!body.name) {
        return HttpResponse.json({ error: { code: 'RACE_NAME_REQUIRED', message: 'Isi nama lomba dulu.', details: [], request_id: 'x' } }, { status: 422 })
      }
      if (typeof body.name === 'string' && body.name.startsWith('__TOO_LONG__')) {
        return HttpResponse.json(
          { error: { code: 'RACE_NAME_TOO_LONG', message: 'Nama lomba terlalu panjang (maks. 150 huruf).', details: [], request_id: 'x' } },
          { status: 422 },
        )
      }
      if (typeof body.location === 'string' && body.location.startsWith('__TOO_LONG__')) {
        return HttpResponse.json(
          { error: { code: 'RACE_LOCATION_TOO_LONG', message: 'Lokasi terlalu panjang (maks. 150 huruf).', details: [], request_id: 'x' } },
          { status: 422 },
        )
      }
      if (typeof body.result_text === 'string' && body.result_text.startsWith('__TOO_LONG__')) {
        return HttpResponse.json(
          { error: { code: 'RACE_RESULT_TOO_LONG', message: 'Hasil lomba terlalu panjang (maks. 50 huruf).', details: [], request_id: 'x' } },
          { status: 422 },
        )
      }
      const newRace = race({
        id: 'new1',
        name: String(body.name),
        date: String(body.date),
        location: (body.location as string | null) ?? null,
        discipline: 'Speed',
        best_label: body.medal ? String(body.medal).toUpperCase() : 'PERINGKAT ' + String(body.rank ?? '—'),
        results: [
          {
            id: 'newres1',
            event: body.event as RaceOut['results'][number]['event'],
            event_label: 'Sprint 200 m',
            time_ms: body.time_seconds ? Math.round(Number(body.time_seconds) * 1000) : null,
            result_label: body.time_seconds ? `${body.time_seconds} dtk` : String(body.result_text ?? ''),
            rank: (body.rank as number) ?? null,
            field_size: (body.field_size as number) ?? null,
            rank_label: body.rank ? `${body.rank}` : '—',
            medal: (body.medal as RaceOut['results'][number]['medal']) ?? null,
            is_pb_new: false,
          },
        ],
        files: [],
      })
      racesById.medina = {
        ...racesById.medina,
        races: [newRace, ...racesById.medina.races],
        stats: { ...racesById.medina.stats, races: racesById.medina.stats.races + 1 },
      }
      return HttpResponse.json({ data: newRace, message: 'OK' }, { status: 201 })
    }),
    http.patch(`${BASE}/athletes/:id/races/:raceId`, async ({ params, request }) => {
      const body = await request.json()
      patchRaceCalls.push({ athleteId: params.id as string, raceId: params.raceId as string, body })
      const r = racesById.medina.races.find((x) => x.id === params.raceId)!
      return HttpResponse.json({ data: { ...r, ...(body as object) }, message: 'OK' })
    }),
    http.delete(`${BASE}/athletes/:id/races/:raceId`, ({ params }) => {
      deleteRaceCalls.push(params.raceId as string)
      racesById.medina = { ...racesById.medina, races: racesById.medina.races.filter((x) => x.id !== params.raceId) }
      return HttpResponse.json({ data: null, message: 'OK' })
    }),
    http.patch(`${BASE}/athletes/:id/races/:raceId/results/:resultId`, async ({ params, request }) => {
      const body = await request.json()
      patchResultCalls.push({ resultId: params.resultId as string, body })
      return HttpResponse.json({ data: racesById.medina.races[0], message: 'OK' })
    }),
    http.delete(`${BASE}/athletes/:id/races/:raceId/results/:resultId`, ({ params }) => {
      deleteResultCalls.push(params.resultId as string)
      return HttpResponse.json({ data: null, message: 'OK' })
    }),
  )
})

describe('Riwayat lomba — stats & PB', () => {
  it('menampilkan KPI (lomba, medali, PB) dan ringkasan grafik', async () => {
    renderPage()
    await expect(screen.findByRole('heading', { name: 'Riwayat lomba' })).resolves.toBeInTheDocument()
    expect(await screen.findByText('Medina Qurani · 9 tahun · Canopus 1 · Reguler Weekday · Coach Sandri')).toBeInTheDocument()
    expect(screen.getByText('Lomba diikuti')).toBeInTheDocument()
    expect(screen.getAllByText('2').length).toBeGreaterThan(0) // races count
    expect(screen.getByText('24,8', { selector: 'span[style*="font-size: 24px"]' })).toBeInTheDocument() // PB value
    expect(screen.getByText('dtk · −3,3 sejak 2025')).toBeInTheDocument()
    expect(screen.getByText('↓ 3,3 DTK SEJAK LOMBA PERTAMA')).toBeInTheDocument()
  })

  it('tanpa data lomba: empty state tampil, tanpa pecah', async () => {
    renderPage('/riwayat-lomba?anak=rafa')
    await expect(screen.findByRole('heading', { name: 'Riwayat lomba' })).resolves.toBeInTheDocument()
    expect(await screen.findByText('Belum ada lomba untuk filter ini.')).toBeInTheDocument()
    expect(screen.getByText('Belum ada data Sprint 200 m.')).toBeInTheDocument()
  })
})

describe('Riwayat lomba — detail & PB BARU', () => {
  it('menampilkan tabel hasil dengan PB BARU dan medali', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Riwayat lomba' })
    expect(await screen.findAllByText('Kejuaraan Antarklub Seri 3')).not.toHaveLength(0)
    expect(screen.getAllByText('PB BARU').length).toBeGreaterThan(0)
    expect(screen.getAllByText('24,8 dtk').length).toBeGreaterThan(0)
    expect(screen.getAllByText('1 dari 14').length).toBeGreaterThan(0)
  })

  it('klik lomba lain mengganti detail', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Riwayat lomba' })
    await user.click(screen.getByText('Fun Race Allstar'))
    expect(await screen.findByText('28,1 dtk')).toBeInTheDocument()
  })

  it('lokasi null: TIDAK menampilkan "Lokasi belum diisi" — render kosong (bug ditemukan di tes integrasi)', async () => {
    racesById.medina.races[0].location = null
    renderPage()
    await screen.findByRole('heading', { name: 'Riwayat lomba' })
    await screen.findAllByText('Kejuaraan Antarklub Seri 3')
    expect(screen.queryByText('Lokasi belum diisi')).not.toBeInTheDocument()
    expect(screen.queryByText(/^Lokasi/)).not.toBeInTheDocument()
  })
})

describe('Riwayat lomba — chips filter', () => {
  it('filter tahun menyembunyikan lomba tahun lain dari daftar', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Riwayat lomba' })
    await user.click(screen.getByRole('button', { name: '2025' }))
    const list = document.querySelector('.rl-race-list') as HTMLElement
    expect(within(list).queryByText('Kejuaraan Antarklub Seri 3')).not.toBeInTheDocument()
    expect(within(list).getByText('Fun Race Allstar')).toBeInTheDocument()
    expect(screen.getByText('1 DARI 2 LOMBA')).toBeInTheDocument()
  })
})

describe('Riwayat lomba — form Laporkan hasil lomba', () => {
  it('validasi: nama lomba kosong → error, tidak memanggil server', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Riwayat lomba' })
    await user.click(screen.getByRole('button', { name: '+ Laporkan hasil lomba' }))
    await user.click(screen.getByRole('button', { name: 'Simpan hasil lomba' }))
    expect(await screen.findByText('Isi nama lomba dulu.')).toBeInTheDocument()
    expect(reportCalls).toHaveLength(0)
  })

  it('parsing detik "24,6" → payload time_seconds 24.6 (nomor timed)', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Riwayat lomba' })
    await user.click(screen.getByRole('button', { name: '+ Laporkan hasil lomba' }))
    await user.type(screen.getByPlaceholderText('mis. Kejuaraan antarklub'), 'Lomba Baru')
    const dateInput = screen.getByLabelText('Tanggal') as HTMLInputElement
    await user.clear(dateInput)
    await user.type(dateInput, '2026-06-01')
    await user.type(screen.getByPlaceholderText('mis. 24,6'), '24,6')
    await user.click(screen.getByRole('button', { name: 'Simpan hasil lomba' }))
    await waitFor(() => expect(reportCalls).toHaveLength(1))
    expect(reportCalls[0].body).toMatchObject({ name: 'Lomba Baru', date: '2026-06-01', event: 'sprint_200', time_seconds: 24.6 })
  })

  it('medali diprefill dari peringkat 1 → Emas, tetap bisa diubah manual', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Riwayat lomba' })
    await user.click(screen.getByRole('button', { name: '+ Laporkan hasil lomba' }))
    await user.type(screen.getByPlaceholderText('mis. 2 (opsional)'), '1')
    const medalSelect = screen.getByLabelText('Medali') as HTMLSelectElement
    expect(medalSelect.value).toBe('emas')
    await user.selectOptions(medalSelect, 'perak')
    expect(medalSelect.value).toBe('perak')
    // Mengubah peringkat lagi TIDAK menimpa pilihan manual pengguna.
    await user.clear(screen.getByPlaceholderText('mis. 2 (opsional)'))
    await user.type(screen.getByPlaceholderText('mis. 2 (opsional)'), '3')
    expect(medalSelect.value).toBe('perak')
  })

  it('nomor non-timed (slalom): placeholder & field berubah ke "Hasil (skor)"', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Riwayat lomba' })
    await user.click(screen.getByRole('button', { name: '+ Laporkan hasil lomba' }))
    const eventSelect = screen.getByDisplayValue('Sprint 200 m') as HTMLSelectElement
    await user.selectOptions(eventSelect, 'classic_slalom')
    expect(screen.getByPlaceholderText('mis. Skor 7,2')).toBeInTheDocument()
  })

  it('maxLength: Nama lomba & Lokasi 150, Hasil (skor) slalom 50', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Riwayat lomba' })
    await user.click(screen.getByRole('button', { name: '+ Laporkan hasil lomba' }))
    expect(screen.getByPlaceholderText('mis. Kejuaraan antarklub')).toHaveAttribute('maxLength', '150')
    expect(screen.getByPlaceholderText('mis. Bandung')).toHaveAttribute('maxLength', '150')
    const eventSelect = screen.getByDisplayValue('Sprint 200 m') as HTMLSelectElement
    await user.selectOptions(eventSelect, 'classic_slalom')
    expect(screen.getByPlaceholderText('mis. Skor 7,2')).toHaveAttribute('maxLength', '50')
  })

  it('server 422 RACE_NAME_TOO_LONG dipetakan ke error field Nama lomba (bukan error umum)', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Riwayat lomba' })
    await user.click(screen.getByRole('button', { name: '+ Laporkan hasil lomba' }))
    await user.type(screen.getByPlaceholderText('mis. Kejuaraan antarklub'), '__TOO_LONG__')
    const dateInput = screen.getByLabelText('Tanggal') as HTMLInputElement
    await user.clear(dateInput)
    await user.type(dateInput, '2026-06-01')
    await user.type(screen.getByPlaceholderText('mis. 24,6'), '24,6')
    await user.click(screen.getByRole('button', { name: 'Simpan hasil lomba' }))
    const nameInput = await screen.findByPlaceholderText('mis. Kejuaraan antarklub')
    expect(nameInput).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('Nama lomba terlalu panjang (maks. 150 huruf).')).toBeInTheDocument()
  })

  it('server 422 RACE_LOCATION_TOO_LONG dipetakan ke error field Lokasi', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Riwayat lomba' })
    await user.click(screen.getByRole('button', { name: '+ Laporkan hasil lomba' }))
    await user.type(screen.getByPlaceholderText('mis. Kejuaraan antarklub'), 'Lomba OK')
    const dateInput = screen.getByLabelText('Tanggal') as HTMLInputElement
    await user.clear(dateInput)
    await user.type(dateInput, '2026-06-01')
    await user.type(screen.getByPlaceholderText('mis. Bandung'), '__TOO_LONG__')
    await user.type(screen.getByPlaceholderText('mis. 24,6'), '24,6')
    await user.click(screen.getByRole('button', { name: 'Simpan hasil lomba' }))
    const locationInput = await screen.findByPlaceholderText('mis. Bandung')
    expect(locationInput).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('Lokasi terlalu panjang (maks. 150 huruf).')).toBeInTheDocument()
  })

  it('server 422 RACE_RESULT_TOO_LONG (nomor slalom) dipetakan ke error field Hasil (skor)', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Riwayat lomba' })
    await user.click(screen.getByRole('button', { name: '+ Laporkan hasil lomba' }))
    await user.type(screen.getByPlaceholderText('mis. Kejuaraan antarklub'), 'Lomba OK')
    const dateInput = screen.getByLabelText('Tanggal') as HTMLInputElement
    await user.clear(dateInput)
    await user.type(dateInput, '2026-06-01')
    const eventSelect = screen.getByDisplayValue('Sprint 200 m') as HTMLSelectElement
    await user.selectOptions(eventSelect, 'classic_slalom')
    await user.type(screen.getByPlaceholderText('mis. Skor 7,2'), '__TOO_LONG__')
    await user.click(screen.getByRole('button', { name: 'Simpan hasil lomba' }))
    const resultInput = await screen.findByPlaceholderText('mis. Skor 7,2')
    expect(resultInput).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('Hasil lomba terlalu panjang (maks. 50 huruf).')).toBeInTheDocument()
  })
})

describe('Riwayat lomba — Ubah/Hapus (inline confirm)', () => {
  it('Ubah lomba: form pre-filled, simpan memanggil PATCH', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Riwayat lomba' })
    await screen.findAllByText('Kejuaraan Antarklub Seri 3')
    await user.click(screen.getAllByRole('button', { name: 'Ubah' })[0])
    const nameInput = screen.getByDisplayValue('Kejuaraan Antarklub Seri 3')
    await user.clear(nameInput)
    await user.type(nameInput, 'Nama Diubah')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(patchRaceCalls).toHaveLength(1))
    expect(patchRaceCalls[0].body).toMatchObject({ name: 'Nama Diubah' })
  })

  it('Hapus lomba: konfirmasi inline dua langkah sebelum memanggil DELETE', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Riwayat lomba' })
    await screen.findAllByText('Kejuaraan Antarklub Seri 3')
    await user.click(screen.getAllByRole('button', { name: 'Hapus' })[0])
    expect(screen.getByText(/Yakin hapus lomba ini/)).toBeInTheDocument()
    expect(deleteRaceCalls).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'Ya, hapus' }))
    await waitFor(() => expect(deleteRaceCalls).toEqual(['r2']))
  })
})

describe('Riwayat lomba — ganti anak (sabotase: data lama tidak boleh menempel)', () => {
  it('ganti ke anak lain menampilkan datanya sendiri, bukan data anak sebelumnya', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Riwayat lomba' })
    await screen.findAllByText('Kejuaraan Antarklub Seri 3')
    await user.click(screen.getByRole('button', { name: /Rafa/ }))
    await expect(screen.findByText('Belum ada lomba untuk filter ini.')).resolves.toBeInTheDocument()
    expect(screen.queryByText('Kejuaraan Antarklub Seri 3')).not.toBeInTheDocument()
    expect(screen.queryByText('24,8')).not.toBeInTheDocument()
  })
})
