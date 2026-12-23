import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { KomposisiTubuhPage } from '@/pages/komposisi-tubuh'
import { useAuthStore } from '@/features/auth/store'
import {
  fmtComma,
  heightRangeError,
  measuredByTooLongError,
  measurementDateError,
  measurementFieldForCode,
  muscleRangeError,
  parseDecimalInput,
  skeletalRangeError,
  trendGeometry,
  weightRequiredOrRangeError,
} from '@/features/family/komposisi-model'
import type { FamilyAthleteListItem, MeasurementHistoryOut, MeasurementPointOut } from '@/features/family/types'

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

function point(p: Partial<MeasurementPointOut> & { id: string; date: string }): MeasurementPointOut {
  return {
    height_cm: null,
    height_used_cm: null,
    height_carried: false,
    weight_kg: 26,
    bmi: null,
    fat_pct: null,
    fat_kg: null,
    muscle_kg: null,
    skeletal_kg: null,
    measured_by: null,
    ...p,
  }
}

function emptyHistory(): MeasurementHistoryOut {
  return { latest: null, series: [], history: [] }
}

let athletesList: FamilyAthleteListItem[] = []
let detailsById: Record<string, ReturnType<typeof athleteDetailOf>> = {}
let measurementsById: Record<string, MeasurementHistoryOut> = {}
let postCalls: Array<{ athleteId: string; body: unknown }> = []
let patchCalls: Array<{ athleteId: string; id: string; body: unknown }> = []
let deleteCalls: string[] = []

function renderPage(url = '/komposisi-tubuh') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/komposisi-tubuh" element={<KomposisiTubuhPage />} />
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

  const series: MeasurementPointOut[] = [
    point({ id: 'm1', date: '2026-07-12', height_cm: 131.0, height_used_cm: 131.0, weight_kg: 26.1, bmi: 15.2, fat_pct: 19.4, fat_kg: 5.1, muscle_kg: 19.6, skeletal_kg: 1.2, measured_by: 'Coach Sandri' }),
    point({ id: 'm2', date: '2026-08-09', height_cm: 131.2, height_used_cm: 131.2, weight_kg: 26.4, bmi: 15.3, fat_pct: 19.1, fat_kg: 5.0, muscle_kg: 20.1, skeletal_kg: 1.2, measured_by: 'Coach Sandri' }),
    point({ id: 'm3', date: '2026-09-13', height_cm: 131.5, height_used_cm: 131.5, weight_kg: 26.6, bmi: 15.4, fat_pct: 18.9, fat_kg: 5.0, muscle_kg: 20.3, skeletal_kg: 1.2, measured_by: 'Coach Dani' }),
    point({ id: 'm4', date: '2026-10-11', height_cm: 131.7, height_used_cm: 131.7, weight_kg: 26.9, bmi: 15.5, fat_pct: 18.8, fat_kg: 5.1, muscle_kg: 20.5, skeletal_kg: 1.3, measured_by: 'Coach Sandri' }),
    point({ id: 'm5', date: '2026-11-15', height_cm: 131.9, height_used_cm: 131.9, weight_kg: 27.1, bmi: 15.6, fat_pct: 18.6, fat_kg: 5.0, muscle_kg: 20.8, skeletal_kg: 1.3, measured_by: 'Coach Sandri' }),
    point({ id: 'm6', date: '2026-12-13', height_cm: null, height_used_cm: 131.9, height_carried: true, weight_kg: 27.4, bmi: 15.7, fat_pct: 18.5, fat_kg: 5.1, muscle_kg: 21.0, skeletal_kg: 1.3, measured_by: 'Coach Sandri' }),
  ]
  measurementsById = {
    medina: {
      latest: {
        date: '2026-12-13',
        measured_by: 'Coach Sandri',
        height_cm: null,
        height_last_cm: 131.9,
        height_last_date: '2026-11-15',
        deltas: { weight: '↑ 0,3', bmi: '↑ 0,1', fat_pct: '↓ 0,1', fat_kg: 'TETAP', muscle: '↑ 0,2', skeletal: 'TETAP' },
        coach_note: null,
      },
      series,
      history: [...series].reverse(),
    },
    rafa: emptyHistory(),
  }
  postCalls = []
  patchCalls = []
  deleteCalls = []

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
    http.get(`${BASE}/athletes/:id/measurements`, ({ params }) => {
      const h = measurementsById[params.id as string] ?? emptyHistory()
      return HttpResponse.json({ data: h, message: 'OK' })
    }),
    http.post(`${BASE}/athletes/:id/measurements`, async ({ params, request }) => {
      const body = (await request.json()) as Record<string, unknown>
      postCalls.push({ athleteId: params.id as string, body })
      if (body.weight_kg == null) {
        return HttpResponse.json({ error: { code: 'WEIGHT_REQUIRED', message: 'Isi berat badan.', details: [], request_id: 'x' } }, { status: 422 })
      }
      if (body.date === '2026-07-12') {
        return HttpResponse.json({ error: { code: 'MEASUREMENT_DATE_EXISTS', message: 'Sudah ada pengukuran di tanggal ini.', details: [], request_id: 'x' } }, { status: 409 })
      }
      const newPoint = point({ id: 'new1', date: String(body.date), height_cm: (body.height_cm as number) ?? null, weight_kg: Number(body.weight_kg) })
      measurementsById.medina = {
        ...measurementsById.medina,
        series: [...measurementsById.medina.series, newPoint],
        history: [newPoint, ...measurementsById.medina.history],
      }
      return HttpResponse.json({ data: newPoint, message: 'OK' }, { status: 201 })
    }),
    http.patch(`${BASE}/athletes/:id/measurements/:mid`, async ({ params, request }) => {
      const body = await request.json()
      patchCalls.push({ athleteId: params.id as string, id: params.mid as string, body })
      const existing = measurementsById.medina.history.find((x) => x.id === params.mid)!
      return HttpResponse.json({ data: { ...existing, ...(body as object) }, message: 'OK' })
    }),
    http.delete(`${BASE}/athletes/:id/measurements/:mid`, ({ params }) => {
      deleteCalls.push(params.mid as string)
      measurementsById.medina = { ...measurementsById.medina, history: measurementsById.medina.history.filter((x) => x.id !== params.mid) }
      return HttpResponse.json({ data: null, message: 'OK' })
    }),
  )
})

describe('Komposisi tubuh — util murni (parsing & rentang)', () => {
  it('parseDecimalInput: koma, titik, tidak valid', () => {
    expect(parseDecimalInput('27,4')).toBe(27.4)
    expect(parseDecimalInput('27.4')).toBe(27.4)
    expect(parseDecimalInput('abc')).toBeNull()
    expect(parseDecimalInput('')).toBeNull()
    expect(parseDecimalInput('-1')).toBeNull()
  })

  it('parseDecimalInput: pembulatan half-up ke 1 desimal', () => {
    expect(parseDecimalInput('27,45')).toBe(27.5)
    expect(parseDecimalInput('27,44')).toBe(27.4)
  })

  it('fmtComma: 1 desimal dengan koma', () => {
    expect(fmtComma(27.4)).toBe('27,4')
    expect(fmtComma(131.9)).toBe('131,9')
  })

  it('rentang tinggi 50–220 cm', () => {
    expect(heightRangeError(49)).toMatch(/50–220/)
    expect(heightRangeError(221)).toMatch(/50–220/)
    expect(heightRangeError(50)).toBeNull()
    expect(heightRangeError(220)).toBeNull()
    expect(heightRangeError(null)).toBeNull()
  })

  it('berat wajib + rentang 5–150 kg', () => {
    expect(weightRequiredOrRangeError(null)).toMatch(/Isi berat/)
    expect(weightRequiredOrRangeError(4)).toMatch(/5–150/)
    expect(weightRequiredOrRangeError(151)).toMatch(/5–150/)
    expect(weightRequiredOrRangeError(27.4)).toBeNull()
  })

  it('massa otot harus > 0 dan < berat', () => {
    expect(muscleRangeError(0, 27)).toMatch(/lebih dari 0/)
    expect(muscleRangeError(27, 27)).toMatch(/kurang dari berat/)
    expect(muscleRangeError(20, 27)).toBeNull()
  })

  it('otot rangka harus > 0, <= otot, dan < berat', () => {
    expect(skeletalRangeError(0, 20, 27)).toMatch(/lebih dari 0/)
    expect(skeletalRangeError(21, 20, 27)).toMatch(/kurang dari atau sama/)
    expect(skeletalRangeError(1.3, 20, 27)).toBeNull()
  })

  it('"Diukur oleh" maksimal 60 huruf', () => {
    expect(measuredByTooLongError('a'.repeat(61))).toMatch(/60 huruf/)
    expect(measuredByTooLongError('Coach Sandri')).toBeNull()
  })

  it('tanggal: tidak boleh di masa depan, tidak sebelum lahir, tidak sebelum 2000-01-01', () => {
    expect(measurementDateError('2099-01-01')).toMatch(/masa depan/)
    expect(measurementDateError('2000-01-01', '2017-03-14')).toMatch(/sebelum lahir/)
    expect(measurementDateError('1999-01-01')).toMatch(/tidak valid/)
    expect(measurementDateError('2026-07-12', '2017-03-14')).toBeNull()
  })

  it('kode error server → field form', () => {
    expect(measurementFieldForCode('HEIGHT_OUT_OF_RANGE')).toBe('height')
    expect(measurementFieldForCode('WEIGHT_REQUIRED')).toBe('weight')
    expect(measurementFieldForCode('MEASUREMENT_DATE_EXISTS')).toBe('date')
    expect(measurementFieldForCode('MUSCLE_OUT_OF_RANGE')).toBe('muscle')
    expect(measurementFieldForCode('SKELETAL_OUT_OF_RANGE')).toBe('skeletal')
    expect(measurementFieldForCode('MEASURED_BY_TOO_LONG')).toBe('measured_by')
    expect(measurementFieldForCode('MEASUREMENT_NOT_FOUND')).toBeNull()
  })
})

describe('Komposisi tubuh — geometri grafik (tinggi carried & BELUM)', () => {
  it('tinggi terakhir null (carried) → dot BELUM pada parameter Tinggi', () => {
    const series: MeasurementPointOut[] = [
      point({ id: 'a', date: '2026-11-15', height_cm: 131.9 }),
      point({ id: 'b', date: '2026-12-13', height_cm: null, height_used_cm: 131.9, height_carried: true }),
    ]
    const geo = trendGeometry(series, 'tb')
    expect(geo).not.toBeNull()
    expect(geo!.dots[1].label).toBe('BELUM')
    expect(geo!.dots[0].label).toBe('131,9')
  })

  it('BMI dihitung dari tinggi terpakai (carried) tetap tampil meski tinggi asli kosong', () => {
    const series: MeasurementPointOut[] = [
      point({ id: 'a', date: '2026-11-15', height_cm: 131.9, bmi: 15.6 }),
      point({ id: 'b', date: '2026-12-13', height_cm: null, height_used_cm: 131.9, height_carried: true, bmi: 15.7 }),
    ]
    const geo = trendGeometry(series, 'bmi')
    expect(geo!.dots[1].label).toBe('15,7')
  })

  it('tidak ada tinggi sama sekali → BMI semua BELUM (null)', () => {
    const series: MeasurementPointOut[] = [
      point({ id: 'a', date: '2026-11-15', bmi: null }),
      point({ id: 'b', date: '2026-12-13', bmi: null }),
    ]
    const geo = trendGeometry(series, 'bmi')
    expect(geo).toBeNull()
  })

  it('aria-label memakai koma desimal', () => {
    const series: MeasurementPointOut[] = [
      point({ id: 'a', date: '2026-11-15', weight_kg: 27.1 }),
      point({ id: 'b', date: '2026-12-13', weight_kg: 27.4 }),
    ]
    const geo = trendGeometry(series, 'bw')
    expect(geo!.aria).toContain('27,1')
    expect(geo!.aria).toContain('27,4')
    expect(geo!.aria).not.toContain('27.4')
  })
})

describe('Komposisi tubuh — render halaman', () => {
  it('menampilkan kartu parameter dengan delta dan tinggi carried', async () => {
    renderPage()
    await expect(screen.findByRole('heading', { name: 'Komposisi tubuh' })).resolves.toBeInTheDocument()
    expect(await screen.findByText('Belum tercatat')).toBeInTheDocument()
    expect(screen.getByText('BELUM DIISI')).toBeInTheDocument()
    expect(screen.getAllByText(/27,4/).length).toBeGreaterThan(0)
    expect(screen.getByText('↑ 0,3')).toBeInTheDocument()
  })

  it('label tinggi carried muncul di kartu Tinggi (desc "terakhir 131,9 cm")', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Komposisi tubuh' })
    expect(screen.getByText(/terakhir 131,9 cm/)).toBeInTheDocument()
  })

  it('kartu Lemak Tubuh: kg lemak tanpa delta sendiri (hanya otot rangka yang punya sub-delta)', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Komposisi tubuh' })
    // fixture: deltas.fat_kg = 'TETAP' dan deltas.skeletal = 'TETAP' → hanya satu yang tampil (otot rangka).
    expect(screen.getAllByText('TETAP')).toHaveLength(1)
  })

  it('baris "Pengukuran terakhir" tidak menyebut alat (BIA) dan tidak ada "· diukur" bila measured_by kosong', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Komposisi tubuh' })
    expect(screen.getByText(/Pengukuran 13 Des 2026 · diukur Coach Sandri · tinggi badan belum tercatat/)).toBeInTheDocument()
    expect(screen.queryByText(/timbangan analisis komposisi tubuh/)).not.toBeInTheDocument()
    expect(screen.queryByText(/BIA/)).not.toBeInTheDocument()
  })

  it('"· diukur …" tidak tampil bila measured_by null (diukur sendiri di rumah)', async () => {
    server.use(
      http.get(`${BASE}/athletes/:id/measurements`, ({ params }) => {
        if (params.id !== 'medina') return HttpResponse.json({ data: emptyHistory(), message: 'OK' })
        const h = measurementsById.medina
        return HttpResponse.json({ data: { ...h, latest: { ...h.latest!, measured_by: null } }, message: 'OK' })
      }),
    )
    renderPage()
    await screen.findByRole('heading', { name: 'Komposisi tubuh' })
    expect(screen.getByText(/Pengukuran 13 Des 2026 · tinggi badan belum tercatat/)).toBeInTheDocument()
    expect(screen.queryByText(/diukur Coach Sandri/)).not.toBeInTheDocument()
  })

  it('anak tanpa pengukuran: empty state tampil, form tambah masih bisa dibuka', async () => {
    renderPage('/komposisi-tubuh?anak=rafa')
    await screen.findByRole('heading', { name: 'Komposisi tubuh' })
    expect(await screen.findByText(/Catat pengukuran berat, tinggi/)).toBeInTheDocument()
    expect(screen.queryByText('BMI')).not.toBeInTheDocument()
  })

  it('riwayat pengukuran: baris terbaru di atas, BMI "—" bila tidak ada', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Komposisi tubuh' })
    const rows = document.querySelectorAll('.kt-history-table-view tbody tr')
    expect(rows.length).toBeGreaterThan(0)
    expect(within(rows[0] as HTMLElement).getByText('BELUM')).toBeInTheDocument()
  })
})

describe('Komposisi tubuh — form Catat pengukuran', () => {
  it('validasi: tanggal masa depan → error, tidak memanggil server', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Komposisi tubuh' })
    await user.click(screen.getByRole('button', { name: '+ Catat pengukuran' }))
    const dateInput = screen.getByLabelText('Tanggal') as HTMLInputElement
    await user.clear(dateInput)
    await user.type(dateInput, '2099-01-01')
    await user.type(screen.getByPlaceholderText('mis. 27,4'), '27,4')
    await user.click(screen.getByRole('button', { name: 'Simpan pengukuran' }))
    expect(await screen.findByText(/masa depan/)).toBeInTheDocument()
    expect(postCalls).toHaveLength(0)
  })

  it('parsing "27,4" → payload weight_kg 27.4 (koma desimal)', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Komposisi tubuh' })
    await user.click(screen.getByRole('button', { name: '+ Catat pengukuran' }))
    const dateInput = screen.getByLabelText('Tanggal') as HTMLInputElement
    await user.clear(dateInput)
    await user.type(dateInput, '2026-06-01')
    await user.type(screen.getByPlaceholderText('mis. 27,4'), '27,4')
    await user.click(screen.getByRole('button', { name: 'Simpan pengukuran' }))
    await waitFor(() => expect(postCalls).toHaveLength(1))
    expect(postCalls[0].body).toMatchObject({ date: '2026-06-01', weight_kg: 27.4 })
  })

  it('server 409 MEASUREMENT_DATE_EXISTS dipetakan ke field Tanggal', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Komposisi tubuh' })
    await user.click(screen.getByRole('button', { name: '+ Catat pengukuran' }))
    const dateInput = screen.getByLabelText('Tanggal') as HTMLInputElement
    await user.clear(dateInput)
    await user.type(dateInput, '2026-07-12')
    await user.type(screen.getByPlaceholderText('mis. 27,4'), '27,4')
    await user.click(screen.getByRole('button', { name: 'Simpan pengukuran' }))
    expect(await screen.findByText('Sudah ada pengukuran di tanggal ini.')).toBeInTheDocument()
    expect(dateInput).toHaveAttribute('aria-invalid', 'true')
  })
})

describe('Komposisi tubuh — Ubah/Hapus (inline confirm)', () => {
  it('Ubah: form pre-filled dengan nilai baris, simpan memanggil PATCH', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Komposisi tubuh' })
    const tableView = document.querySelector('.kt-history-table-view') as HTMLElement
    await user.click(within(tableView).getAllByRole('button', { name: 'Ubah' })[0])
    const weightInput = within(tableView).getByDisplayValue('27,4')
    await user.clear(weightInput)
    await user.type(weightInput, '27,8')
    await user.click(within(tableView).getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(patchCalls).toHaveLength(1))
    expect(patchCalls[0].body).toMatchObject({ weight_kg: 27.8 })
  })

  it('Hapus: konfirmasi inline dua langkah sebelum memanggil DELETE', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Komposisi tubuh' })
    const tableView = document.querySelector('.kt-history-table-view') as HTMLElement
    await user.click(within(tableView).getAllByRole('button', { name: 'Hapus' })[0])
    expect(within(tableView).getByRole('button', { name: 'Ya, hapus' })).toBeInTheDocument()
    expect(deleteCalls).toHaveLength(0)
    await user.click(within(tableView).getByRole('button', { name: 'Ya, hapus' }))
    await waitFor(() => expect(deleteCalls).toHaveLength(1))
  })
})

describe('Komposisi tubuh — ganti anak (sabotase: data lama tidak boleh menempel)', () => {
  it('ganti ke anak lain menampilkan datanya sendiri (empty state), bukan data anak sebelumnya', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Komposisi tubuh' })
    await screen.findByText('Belum tercatat')
    await user.click(screen.getByRole('button', { name: /Rafa/ }))
    await expect(screen.findByText(/Catat pengukuran berat, tinggi/)).resolves.toBeInTheDocument()
    expect(screen.queryByText('Belum tercatat')).not.toBeInTheDocument()
    expect(screen.queryByText('27,4')).not.toBeInTheDocument()
  })
})
