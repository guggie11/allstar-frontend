// Tes Beranda atlet/orang tua (Tahap A, kontrak beranda-atlet.md): ganti
// anak, nilai & tautan KPI, grafik jam, kartu komposisi + empty state,
// status accordion (varian pembayaran, kesehatan), gate pending/trial.
// Shapes mengikuti bh-backend commit 10da6c9 (schemas/family_home.py).
import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { BerandaPage } from '@/pages/beranda'
import { useAuthStore } from '@/features/auth/store'
import type { FamilyAthleteListItem } from '@/features/family/types'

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

function detailOf(p: Partial<FamilyAthleteListItem> & { id: string; name: string }) {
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

function homeOf(p: { status?: string; gated?: boolean }) {
  const status = p.status ?? 'active'
  if (p.gated) {
    return {
      today: '2026-12-30',
      gated: true,
      athlete: { id: 'medina', name: 'Medina Qurani', first_name: 'Medina', initials: 'MQ', status, level: null, program: { id: 'prog1', name: 'Reguler Weekday' }, coach: null, member_since: '2026-12-01T03:00:00Z', cover_photo_id: null },
      kpis: null,
      hours_week: null,
      measurement: { has_data: false, latest: null, trend: [] },
      payment: { has_invoice: false, status: 'none' as const, amount: null, due_date: null, reject_reason: null, next_due: null },
      health: { allergy: null, health_condition: null, blood_type: null, doctor: null, complete: false },
    }
  }
  return {
    today: '2026-12-30',
    gated: false,
    athlete: {
      id: 'medina', name: 'Medina Qurani', first_name: 'Medina', initials: 'MQ', status,
      level: { id: 'lv1', name: 'Canopus 1', alias: null }, program: { id: 'prog1', name: 'Reguler Weekday' },
      coach: { id: 'c1', name: 'Sandri' }, member_since: '2026-03-04T03:00:00Z', cover_photo_id: null,
    },
    kpis: { sessions_month_attended: 5, sessions_month_total: 7, races_this_year: 4, attendance_3mo_pct: 92 },
    hours_week: {
      bars: [
        { weekday: 0, date: '2026-12-14', hours: 2 }, { weekday: 1, date: '2026-12-15', hours: 0 }, { weekday: 2, date: '2026-12-16', hours: 2 },
        { weekday: 3, date: '2026-12-17', hours: 2 }, { weekday: 4, date: '2026-12-18', hours: 0 }, { weekday: 5, date: '2026-12-19', hours: 0 },
        { weekday: 6, date: '2026-12-20', hours: 0 },
      ],
      total_hours: 6,
      week_start: '2026-12-14',
      week_end: '2026-12-20',
    },
    payment: { has_invoice: true, status: 'lunas' as const, amount: 350000, due_date: '2026-12-10', reject_reason: null, next_due: '2027-01-10' },
    measurement: {
      has_data: true,
      latest: {
        date: '2026-12-13', measured_by: 'Coach Sandri', height_cm: null, height_last_cm: 131.9, height_last_date: '2026-11-15',
        deltas: { weight: '↑ 0,3', bmi: '↑ 0,1', fat_pct: '↓ 0,1', fat_kg: 'TETAP', muscle: '↑ 0,2', skeletal: 'TETAP' },
        coach_note: null,
      },
      trend: [
        { date: '2026-07-12', weight_kg: 26.1 }, { date: '2026-08-09', weight_kg: 26.4 }, { date: '2026-09-13', weight_kg: 26.6 },
        { date: '2026-10-11', weight_kg: 26.9 }, { date: '2026-11-15', weight_kg: 27.1 }, { date: '2026-12-13', weight_kg: 27.4 },
      ],
    },
    health: { allergy: 'Alergi udang', health_condition: 'Bawa inhaler saat latihan', blood_type: 'O', doctor: 'dr. Sinta', complete: true },
  }
}

let athletesList: FamilyAthleteListItem[] = []
let detailsById: Record<string, ReturnType<typeof detailOf>> = {}
let homesById: Record<string, ReturnType<typeof homeOf>> = {}

function renderPage(url = '/beranda') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/beranda" element={<BerandaPage />} />
          <Route path="/daftar" element={<div>HALAMAN DAFTAR</div>} />
          <Route path="/riwayat-lomba" element={<div>HALAMAN RIWAYAT LOMBA</div>} />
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
  detailsById = { medina: detailOf(medina), rafa: detailOf(rafa) }
  homesById = { medina: homeOf({}), rafa: homeOf({}) }

  server.use(
    http.get(`${BASE}/athletes`, () => HttpResponse.json({ data: athletesList, message: 'OK' })),
    http.get(`${BASE}/athletes/:id`, ({ params }) => {
      const d = detailsById[params.id as string]
      if (!d) return HttpResponse.json({ error: { code: 'ATHLETE_NOT_FOUND', message: 'Tidak ditemukan', details: [], request_id: 'x' } }, { status: 404 })
      return HttpResponse.json({ data: d, message: 'OK' })
    }),
    http.get(`${BASE}/athletes/:id/home`, ({ params }) => {
      const h = homesById[params.id as string]
      if (!h) return HttpResponse.json({ error: { code: 'ATHLETE_NOT_FOUND', message: 'Tidak ditemukan', details: [], request_id: 'x' } }, { status: 404 })
      return HttpResponse.json({ data: h, message: 'OK' })
    }),
  )
})

describe('Beranda — ganti anak', () => {
  it('memilih anak lain lewat pemilih anak memuat data anak itu', async () => {
    const user = userEvent.setup()
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Medina Qurani' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Rafa/ }))
    expect(await screen.findByRole('heading', { name: 'Rafa Qurani' })).toBeInTheDocument()
  })
})

describe('Beranda — KPI', () => {
  it('menampilkan nilai KPI dan subteks sesuai kontrak', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    expect(screen.getByText('Sesi bulan ini')).toBeInTheDocument()
    expect(screen.getByText('5')).toBeInTheDocument()
    expect(screen.getByText('dari 7 tercatat')).toBeInTheDocument()
    expect(screen.getByText('4')).toBeInTheDocument()
    expect(screen.getByText('92%')).toBeInTheDocument()
    expect(screen.getByText('≥80% ✓')).toBeInTheDocument()
  })

  it('KPI bertaut: lomba → /riwayat-lomba, sesi & kehadiran → /jadwal-latihan', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    expect(screen.getByText('Lomba diikuti').closest('a')).toHaveAttribute('href', '/riwayat-lomba')
    expect(screen.getByText('Sesi bulan ini').closest('a')).toHaveAttribute('href', '/jadwal-latihan')
    expect(screen.getByText('Kehadiran').closest('a')).toHaveAttribute('href', '/jadwal-latihan')
  })

  it('kehadiran di bawah 80% tampil merah, bukan hijau', async () => {
    homesById.medina = { ...homeOf({}), kpis: { sessions_month_attended: 6, sessions_month_total: 8, races_this_year: 0, attendance_3mo_pct: 65 } }
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    expect(screen.getByText('di bawah 80%')).toBeInTheDocument()
  })
})

describe('Beranda — jam latihan', () => {
  it('menampilkan total jam dan rentang tanggal minggu ini', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    expect(screen.getByText('6 j')).toBeInTheDocument()
    expect(screen.getByText((_, el) => el?.textContent === 'minggu ini14–20 Des')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /Jam latihan minggu ini/ })).toBeInTheDocument()
  })
})

describe('Beranda — komposisi tubuh', () => {
  it('menampilkan kartu komposisi dengan berat dan tren', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    expect(screen.getByRole('heading', { name: 'Komposisi tubuh' })).toBeInTheDocument()
    expect(screen.getAllByText('27,4').length).toBeGreaterThan(0)
    expect(screen.getByRole('img', { name: /Berat badan 6 bulan/ })).toBeInTheDocument()
    expect(screen.getByText('Belum tercatat')).toBeInTheDocument()
  })

  it('tanpa pengukuran: tidak ada kartu komposisi, baris accordion menampilkan ajakan mencatat', async () => {
    homesById.medina = { ...homeOf({}), measurement: { has_data: false, latest: null, trend: [] } }
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    expect(screen.queryByRole('heading', { name: 'Komposisi tubuh' })).not.toBeInTheDocument()
    expect(screen.getByText('Belum ada pengukuran')).toBeInTheDocument()
  })
})

describe('Beranda — accordion status', () => {
  it('pembayaran LUNAS tampil hijau', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    expect(screen.getByText('LUNAS', { exact: true })).toBeInTheDocument()
  })

  it('pembayaran TERLAMBAT menampilkan jumlah dan alasan penolakan bila ada', async () => {
    homesById.medina = { ...homeOf({}), payment: { has_invoice: true, status: 'terlambat', amount: 450000, due_date: '2026-12-10', reject_reason: 'Bukti 11 Des ditolak, kurang Rp 50.000', next_due: null } }
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    expect(screen.getByText('TERLAMBAT', { exact: true })).toBeInTheDocument()
    expect(screen.getByText('Bukti 11 Des ditolak, kurang Rp 50.000')).toBeInTheDocument()
  })

  it('belum ada tagihan: baris pembayaran menampilkan info tagihan pertama', async () => {
    homesById.medina = { ...homeOf({}), payment: { has_invoice: false, status: 'none', amount: null, due_date: null, reject_reason: null, next_due: null } }
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    expect(screen.getByText('Tagihan pertama terbit setelah latihan pertama dimulai.')).toBeInTheDocument()
  })

  it('kesehatan LENGKAP vs PERLU DILENGKAPI', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    expect(screen.getByText('LENGKAP')).toBeInTheDocument()

    homesById.rafa = { ...homeOf({}), health: { allergy: null, health_condition: null, blood_type: null, doctor: null, complete: false } }
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Rafa/ }))
    await waitFor(() => expect(screen.getByText('PERLU DILENGKAPI')).toBeInTheDocument())
  })
})

describe('Beranda — gerbang status pending/trial', () => {
  it('status pending: tampil kartu status pendaftaran, tidak ada KPI/jam latihan', async () => {
    athletesList = [listItem({ id: 'medina', name: 'Medina Qurani', status: 'pending' })]
    homesById.medina = homeOf({ status: 'pending', gated: true })
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    expect(screen.getByText('Menunggu konfirmasi')).toBeInTheDocument()
    expect(screen.queryByText('Sesi bulan ini')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Jam latihan' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Lihat status pendaftaran' })).toHaveAttribute('href', '/daftar')
  })

  it('status trial: tampil kartu "Sesi coba dijadwalkan"', async () => {
    athletesList = [listItem({ id: 'medina', name: 'Medina Qurani', status: 'trial' })]
    homesById.medina = homeOf({ status: 'trial', gated: true })
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    expect(screen.getByText('Sesi coba dijadwalkan')).toBeInTheDocument()
  })
})

describe('Beranda — sidebar', () => {
  it('item "Beranda" aktif dan bertaut ke /beranda', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    const nav = screen.getByRole('navigation', { name: 'Menu atlet' })
    const link = within(nav).getByText('Beranda').closest('a')
    expect(link).toHaveAttribute('aria-current', 'page')
    expect(link).toHaveAttribute('href', '/beranda')
  })
})

describe('Beranda — akun tanpa anak', () => {
  it('tampil ajakan ke Pendaftaran, bukan pesan "Gagal memuat"', async () => {
    athletesList = []
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Belum ada pendaftaran' })).toBeInTheDocument()
    expect(screen.getByText('Buka Pendaftaran').closest('a')).toHaveAttribute('href', '/daftar')
    expect(screen.queryByText('Gagal memuat')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Coba lagi' })).not.toBeInTheDocument()
  })
})
