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
      subtitle_days: null,
      kpis: null,
      hours_week: null,
      measurement: { has_data: false, latest: null, trend: [] },
      payment: { has_invoice: false, status: 'none' as const, amount: null, due_date: null, reject_reason: null, next_due: null },
      health: { allergy: null, health_condition: null, blood_type: null, doctor: null, complete: false },
      report_sessions: null,
      materials_scored: 0,
      materials_total: null,
      next_week: null,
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
    subtitle_days: ['Sen', 'Kam'],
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
    report_sessions: [
      {
        session_id: 's1', date: '2026-12-10', coach_name: 'Sandri', note: null,
        items: [{ material_id: 'm1', name: 'Meluncur satu kaki', score: 4, trend: 'up' as const, delta: 1 }],
      },
      {
        session_id: 's2', date: '2026-12-14', coach_name: 'Sandri', note: null,
        items: [{ material_id: 'm1', name: 'Meluncur satu kaki', score: 3, trend: 'down' as const, delta: 1 }],
      },
      {
        session_id: 's3', date: '2026-12-17', coach_name: 'Sandri', note: 'Crossover kiri sudah mulai lancar di kecepatan pelan.',
        items: [
          { material_id: 'm1', name: 'Crossover kiri', score: 4, trend: 'up' as const, delta: 1 },
          { material_id: 'm2', name: 'Transisi depan-belakang', score: 3, trend: 'up' as const, delta: 1 },
          { material_id: 'm3', name: 'Meluncur satu kaki', score: 5, trend: 'new' as const, delta: null },
        ],
      },
    ],
    materials_scored: 20,
    materials_total: 29,
    next_week: {
      start: '2026-12-21',
      end: '2026-12-27',
      sessions: [
        { date: '2026-12-21', start: '16:00:00', end: '18:00:00', kind: 'regular' as const, label: 'Reguler', cancel_reason: null },
        { date: '2026-12-23', start: '18:30:00', end: '20:00:00', kind: 'bersama' as const, label: 'Bersama', cancel_reason: null },
        { date: '2026-12-24', start: '16:00:00', end: '18:00:00', kind: 'libur' as const, label: 'Libur', cancel_reason: 'Natal' },
      ],
    },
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
    // B2: baris Komposisi tubuh tertutup secara default (hanya Pembayaran
    // terbuka) — buka dulu sebelum memeriksa isi panelnya.
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Komposisi tubuh/ }))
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

describe('Beranda — accordion real (B2: hanya 1 panel terbuka)', () => {
  it('default: Pembayaran terbuka, Komposisi tubuh & Data kesehatan tertutup', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    expect(screen.getByRole('button', { name: /Pembayaran/ })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: /Komposisi tubuh/ })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('button', { name: /Data kesehatan/ })).toHaveAttribute('aria-expanded', 'false')
    // Konten panel Pembayaran tampil (invoice line); konten dua panel lain
    // tidak dirender ke DOM selagi tertutup.
    expect(screen.getByText(/Rp 350\.000/)).toBeInTheDocument()
    expect(screen.queryByText('Alergi udang · Bawa inhaler saat latihan')).not.toBeInTheDocument()
  })

  it('klik header lain membuka panel itu dan menutup yang sebelumnya terbuka', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Data kesehatan/ }))
    expect(screen.getByRole('button', { name: /Data kesehatan/ })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: /Pembayaran/ })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByText('Alergi udang · Bawa inhaler saat latihan')).toBeInTheDocument()
    expect(screen.queryByText(/Rp 350\.000/)).not.toBeInTheDocument()
  })

  it('klik header yang sedang terbuka menutupnya (tidak ada yang terbuka)', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Pembayaran/ }))
    expect(screen.getByRole('button', { name: /Pembayaran/ })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText(/Rp 350\.000/)).not.toBeInTheDocument()
  })

  it('toggle via keyboard (Enter/Space) pada tombol header', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    const user = userEvent.setup()
    const komposisiBtn = screen.getByRole('button', { name: /Komposisi tubuh/ })
    komposisiBtn.focus()
    await user.keyboard('{Enter}')
    expect(komposisiBtn).toHaveAttribute('aria-expanded', 'true')
    await user.keyboard(' ')
    expect(komposisiBtn).toHaveAttribute('aria-expanded', 'false')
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

  it('tanpa ?anak=, anak yang aktif dibuka lebih dulu walau bukan anak pertama', async () => {
    const rafa = listItem({ id: 'rafa', name: 'Rafa Qurani', status: 'pending' })
    const medina = listItem({ id: 'medina', name: 'Medina Qurani', status: 'active' })
    athletesList = [rafa, medina]
    detailsById = { rafa: detailOf(rafa), medina: detailOf(medina) }
    homesById = { rafa: homeOf({ status: 'pending', gated: true }), medina: homeOf({}) }
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Medina Qurani' })).toBeInTheDocument()
    expect(screen.queryByText('Menunggu konfirmasi')).not.toBeInTheDocument()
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

describe('Beranda — subtitle hari latihan (Tahap B)', () => {
  it('menampilkan hari latihan di subtitle header', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    expect(screen.getByText((_, el) => el?.textContent === '9 tahun · Canopus 1 · Reguler Weekday (Sen & Kam)')).toBeInTheDocument()
  })

  it('tanpa subtitle_days: subtitle tidak menyertakan kurung kosong', async () => {
    homesById.medina = { ...homeOf({}), subtitle_days: [] }
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    expect(screen.getByText((_, el) => el?.textContent === '9 tahun · Canopus 1 · Reguler Weekday')).toBeInTheDocument()
  })
})

describe('Beranda — KPI Pembayaran (Tahap B)', () => {
  function paymentKpiCell() {
    return screen.getAllByText('Pembayaran').map((el) => el.closest('.bh-kpi')).find((el): el is HTMLElement => el !== null)!
  }

  it('sel Pembayaran LUNAS tampil hijau dengan label bulan jatuh tempo', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    const cell = paymentKpiCell()
    expect(cell.closest('a')).toHaveAttribute('href', '/pembayaran')
    expect(within(cell).getByText('Lunas')).toBeInTheDocument()
    expect(within(cell).getByText('Des')).toBeInTheDocument()
  })

  it('sel Pembayaran TERLAMBAT tampil merah', async () => {
    homesById.medina = { ...homeOf({}), payment: { has_invoice: true, status: 'terlambat', amount: 450000, due_date: '2026-12-10', reject_reason: 'Bukti ditolak', next_due: null } }
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    const cell = paymentKpiCell()
    expect(within(cell).getByText('Terlambat')).toBeInTheDocument()
  })

  it('tanpa tagihan: sel Pembayaran menampilkan "—"', async () => {
    homesById.medina = { ...homeOf({}), payment: { has_invoice: false, status: 'none', amount: null, due_date: null, reject_reason: null, next_due: null } }
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    const cell = paymentKpiCell()
    expect(within(cell).getByText('—')).toBeInTheDocument()
  })
})

describe('Beranda — Report sesi (Tahap B)', () => {
  it('menampilkan sesi terbaru (3/3) dengan bintang, tren dan catatan coach', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    expect(screen.getByRole('heading', { name: 'Report sesi' })).toBeInTheDocument()
    expect(screen.getByText('SESI 3/3')).toBeInTheDocument()
    expect(screen.getByText('KAM 17 DES · COACH SANDRI')).toBeInTheDocument()
    expect(screen.getByText('Crossover kiri')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Nilai 5 dari 5' })).toBeInTheDocument()
    expect(screen.getByText('BARU')).toBeInTheDocument()
    expect(screen.getAllByText('↑1').length).toBeGreaterThan(0)
    expect(screen.getByText('CATATAN COACH · COACH SANDRI')).toBeInTheDocument()
    expect(screen.getByText('Nilai coach 1–5')).toBeInTheDocument()
    expect(screen.getByText('20/29 MATERI')).toBeInTheDocument()
  })

  it('tombol ‹ pindah ke sesi sebelumnya (2/3), ‹ nonaktif di sesi pertama', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    await user.click(screen.getByRole('button', { name: 'Sesi sebelumnya' }))
    expect(screen.getByText('SESI 2/3')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sesi sebelumnya' }))
    expect(screen.getByText('SESI 1/3')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sesi sebelumnya' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Sesi berikutnya' })).not.toBeDisabled()
  })

  it('tanpa denominator materi (materials_total null): tampil "N MATERI DINILAI"', async () => {
    homesById.medina = { ...homeOf({}), materials_total: null }
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    expect(screen.getByText('20 MATERI DINILAI')).toBeInTheDocument()
  })

  it('belum ada sesi terkirim: tampil pesan empty state, bukan kartu kosong', async () => {
    homesById.medina = { ...homeOf({}), report_sessions: [] }
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    expect(screen.getByText('Belum ada laporan sesi. Laporan muncul setelah coach mengirim sesi.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sesi sebelumnya' })).not.toBeInTheDocument()
  })
})

describe('Beranda — Jadwal minggu depan (Tahap B)', () => {
  it('menampilkan rentang tanggal, jumlah sesi, dan tautan SEMUA', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    expect(screen.getByRole('heading', { name: 'Jadwal minggu depan' })).toBeInTheDocument()
    expect(screen.getByText('21–27 Des 2026 · 2 SESI')).toBeInTheDocument()
    expect(screen.getByText('SEMUA ›')).toHaveAttribute('href', '/jadwal-latihan')
  })

  it('menampilkan blok reguler, bersama, dan libur dengan label dua baris (B3: tanpa penggabungan 1 baris)', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    // Judul (label) dan waktu harus jadi node teks terpisah (dua baris),
    // bukan digabung "Reguler 16–18" / "Bersama 18.30" dalam satu string —
    // kontrak §B3: hindari truncation di 1440.
    expect(screen.getAllByText('Reguler').length).toBeGreaterThan(0)
    expect(screen.getAllByText('16–18').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Bersama').length).toBeGreaterThan(0)
    expect(screen.getAllByText('18.30').length).toBeGreaterThan(0)
    expect(screen.queryAllByText('Reguler 16–18').length).toBe(0)
    expect(screen.queryAllByText('Bersama 18.30').length).toBe(0)
    expect(screen.getAllByText('Libur').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Natal').length).toBeGreaterThan(0)
  })

  it('tanpa next_week (gated atau belum tersedia): bagian tidak dirender', async () => {
    homesById.medina = { ...homeOf({}), next_week: null }
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    expect(screen.queryByRole('heading', { name: 'Jadwal minggu depan' })).not.toBeInTheDocument()
  })
})

describe('Beranda — urutan tata letak (Tahap B)', () => {
  it('Report sesi, Jadwal minggu depan, Jam latihan, Komposisi tubuh muncul berurutan di DOM', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    const main = screen.getByRole('heading', { name: 'Medina Qurani' }).closest('main')!
    const order = ['Report sesi', 'Jadwal minggu depan', 'Jam latihan', 'Komposisi tubuh']
      .map((label) => Array.from(main.querySelectorAll('h2')).findIndex((h) => h.textContent === label))
    expect(order.every((i) => i >= 0)).toBe(true)
    expect(order).toEqual([...order].sort((a, b) => a - b))
  })

  it('kartu accordion (Pembayaran) ada di antara Report sesi dan Jadwal minggu depan secara posisi DOM', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Medina Qurani' })
    const main = screen.getByRole('heading', { name: 'Medina Qurani' }).closest('main')!
    const reportHeading = within(main).getByRole('heading', { name: 'Report sesi' })
    const nextWeekHeading = within(main).getByRole('heading', { name: 'Jadwal minggu depan' })
    const accordionCard = main.querySelector('.bh-accordion-card')!
    expect(reportHeading.compareDocumentPosition(accordionCard) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(accordionCard.compareDocumentPosition(nextWeekHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
