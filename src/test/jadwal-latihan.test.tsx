import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { JadwalLatihanPage } from '@/pages/jadwal-latihan'
import { useAuthStore } from '@/features/auth/store'
import { mondayOfISO, shiftDaysISO, todayISOWIB } from '@/features/family/jadwal-model'
import type { FamilyAthleteListItem } from '@/features/family/types'
import type { FamilyScheduleOut, ScheduleSession } from '@/features/family/jadwal-types'

const BASE = 'http://localhost:8000/api/v1/family'

// Tanggal dihitung relatif ke "hari ini" (WIB) — tidak pernah di-hardcode,
// supaya suite ini tidak kedaluwarsa (kontrak: "never hardcode a date that
// can pass").
//
// "Hari ini" dipatok ke Rabu 10.00 WIB pada minggu berjalan (hanya `Date`
// yang dipalsukan): tes memakai TODAY+1..+4 dan mengklik item di kalender
// "Minggu ini" — pada Kamis–Minggu tanggal itu jatuh ke minggu depan dan
// tidak terlihat, sehingga tes gagal tergantung hari CI berjalan.
{
  const realMonday = mondayOfISO(todayISOWIB())
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${shiftDaysISO(realMonday, 2)}T10:00:00+07:00`))
}
afterAll(() => { vi.useRealTimers() })
const TODAY = todayISOWIB()
const MONDAY = mondayOfISO(TODAY)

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

function sess(p: Partial<ScheduleSession> & { session_id: string; athlete_id: string; date: string }): ScheduleSession {
  return {
    start: '16:00:00',
    end: '18:00:00',
    program: 'Reguler Weekday',
    level: 'Canopus 1',
    venue: 'Lucky Square Lt. 5',
    coaches: ['Coach Sandri'],
    status: 'terjadwal',
    materials_title: 'Crossover kiri',
    my_status: 'none',
    izin_reason: null,
    can_act: true,
    ...p,
  }
}

let athletesList: FamilyAthleteListItem[] = []
let schedule: FamilyScheduleOut = { athletes: [], sessions: [] }
let confirmCalls: string[] = []
let cancelConfirmCalls: string[] = []
let izinCalls: Array<{ athleteId: string; sessionId: string; body: unknown }> = []
let cancelIzinCalls: string[] = []

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/jadwal-latihan']}>
        <Routes>
          <Route path="/jadwal-latihan" element={<JadwalLatihanPage />} />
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
  const rafa = listItem({ id: 'rafa', name: 'Rafa Qurani', age: 6, level: 'Swift', coach: 'Dani' })
  athletesList = [medina, rafa]

  const nextMedinaDate = shiftDaysISO(TODAY, 2)
  const nextRafaDate = shiftDaysISO(TODAY, 3)
  schedule = {
    athletes: [
      { athlete_id: 'medina', name: 'Medina Qurani', initials: 'MQ', program: 'Reguler Weekday', level: 'Canopus 1' },
      { athlete_id: 'rafa', name: 'Rafa Qurani', initials: 'RQ', program: 'Reguler Weekend', level: 'Swift' },
    ],
    sessions: [
      sess({ session_id: 's-medina-next', athlete_id: 'medina', date: nextMedinaDate }),
      sess({ session_id: 's-rafa-next', athlete_id: 'rafa', date: nextRafaDate, program: 'Reguler Weekend', level: 'Swift' }),
      sess({ session_id: 's-medina-started', athlete_id: 'medina', date: TODAY, status: 'berlangsung', can_act: false, my_status: 'hadir' }),
      sess({ session_id: 's-medina-libur', athlete_id: 'medina', date: shiftDaysISO(TODAY, 1), status: 'diliburkan', can_act: false }),
    ],
  }
  confirmCalls = []
  cancelConfirmCalls = []
  izinCalls = []
  cancelIzinCalls = []

  server.use(
    http.get(`${BASE}/athletes`, () => HttpResponse.json({ data: athletesList, message: 'OK' })),
    http.get(`${BASE}/schedule`, () => HttpResponse.json({ data: schedule, message: 'OK' })),
    http.get(`${BASE}/athletes/:id/attendance`, ({ params }) => {
      const id = params.id as string
      const pct = id === 'medina' ? 92 : 60
      return HttpResponse.json({
        data: { hadir: pct === 92 ? 11 : 6, izin: 1, alpa: pct === 92 ? 0 : 3, total: pct === 92 ? 12 : 10, pct, meets_level_req: pct >= 80, per_month: [], recent: [] },
        message: 'OK',
      })
    }),
    http.post(`${BASE}/athletes/:id/sessions/:sid/confirm`, ({ params }) => {
      confirmCalls.push(`${params.id}:${params.sid}`)
      schedule = { ...schedule, sessions: schedule.sessions.map((s) => (s.session_id === params.sid ? { ...s, my_status: 'konfirmasi' } : s)) }
      return HttpResponse.json({ data: null, message: 'OK' })
    }),
    http.delete(`${BASE}/athletes/:id/sessions/:sid/confirm`, ({ params }) => {
      cancelConfirmCalls.push(`${params.id}:${params.sid}`)
      return HttpResponse.json({ data: null, message: 'OK' })
    }),
    http.post(`${BASE}/athletes/:id/sessions/:sid/izin`, async ({ params, request }) => {
      izinCalls.push({ athleteId: params.id as string, sessionId: params.sid as string, body: await request.json() })
      return HttpResponse.json({ data: null, message: 'OK' })
    }),
    http.delete(`${BASE}/athletes/:id/sessions/:sid/izin`, ({ params }) => {
      cancelIzinCalls.push(`${params.sid}`)
      return HttpResponse.json({ data: null, message: 'OK' })
    }),
  )
})

describe('Jadwal latihan — kartu sesi berikutnya & kalender', () => {
  it('menampilkan kartu "sesi berikutnya" untuk tiap anak', async () => {
    renderPage()
    await waitFor(() => expect(screen.getAllByText(/SESI BERIKUTNYA/)).toHaveLength(2))
    expect(screen.getByTestId('next-s-medina-next')).toBeInTheDocument()
    expect(screen.getByTestId('next-s-rafa-next')).toBeInTheDocument()
  })

  it('filter anak: memilih satu anak menyembunyikan kartu & item kalender anak lain', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => expect(screen.getAllByText(/SESI BERIKUTNYA/)).toHaveLength(2))
    await user.click(within(screen.getByRole('group', { name: 'Tampilkan anak' })).getByRole('button', { name: /Medina/ }))
    await waitFor(() => expect(screen.getAllByText(/SESI BERIKUTNYA/)).toHaveLength(1))
    expect(screen.getByTestId('next-s-medina-next')).toBeInTheDocument()
    expect(screen.queryByTestId('next-s-rafa-next')).not.toBeInTheDocument()
    // Kembali ke "Semua anak"
    await user.click(screen.getByRole('button', { name: 'Semua anak' }))
    await waitFor(() => expect(screen.getAllByText(/SESI BERIKUTNYA/)).toHaveLength(2))
  })

  it('navigasi minggu: tombol berikutnya/sebelumnya mengganti label rentang minggu', async () => {
    const user = userEvent.setup()
    renderPage()
    const heading = () => document.getElementById('cal-h')!
    await waitFor(() => expect(heading().textContent).toMatch(/Minggu ini ·/))
    const before = heading().textContent
    await user.click(screen.getByRole('button', { name: 'Minggu berikutnya' }))
    await waitFor(() => expect(heading().textContent).not.toBe(before))
    await user.click(screen.getByRole('button', { name: 'Minggu ini' }))
    await waitFor(() => expect(heading().textContent).toMatch(/Minggu ini ·/))
  })
})

describe('Jadwal latihan — konfirmasi hadir', () => {
  it('klik "Konfirmasi hadir" memanggil POST confirm untuk anak yg benar, lalu tombol berubah jadi "Hadir dikonfirmasi"', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => expect(screen.getAllByText(/SESI BERIKUTNYA/)).toHaveLength(2))
    // Pilih kartu sesi berikutnya Rafa secara eksplisit.
    await user.click(screen.getByTestId('next-s-rafa-next'))
    await user.click(await screen.findByRole('button', { name: 'Konfirmasi hadir' }))
    await waitFor(() => expect(confirmCalls).toEqual(['rafa:s-rafa-next']))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Hadir dikonfirmasi ✓' })).toBeInTheDocument())
  })

  it('selama status IZIN, tombol "Konfirmasi hadir" disembunyikan — hanya "Batalkan izin"', async () => {
    schedule = {
      ...schedule,
      sessions: [...schedule.sessions, sess({ session_id: 's-medina-izin', athlete_id: 'medina', date: shiftDaysISO(TODAY, 4), my_status: 'izin', izin_reason: 'Sakit' })],
    }
    server.use(http.get(`${BASE}/schedule`, () => HttpResponse.json({ data: schedule, message: 'OK' })))
    renderPage()
    await waitFor(() => expect(screen.getAllByText(/SESI BERIKUTNYA/)).toHaveLength(2))
    await user_click_item('s-medina-izin')
    expect(await screen.findByRole('button', { name: 'Batalkan izin' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Konfirmasi hadir' })).not.toBeInTheDocument()
  })

  async function user_click_item(testId: string) {
    const user = userEvent.setup()
    await user.click(await screen.findByTestId(`item-${testId}`))
  }
})

describe('Jadwal latihan — izin tidak hadir', () => {
  it('validasi: tombol Kirim tanpa memilih alasan menampilkan error, tidak memanggil API', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => expect(screen.getAllByText(/SESI BERIKUTNYA/)).toHaveLength(2))
    await user.click(screen.getByTestId('next-s-medina-next'))
    await user.click(await screen.findByRole('button', { name: 'Izin tidak hadir' }))
    await user.click(screen.getByRole('button', { name: 'Kirim izin' }))
    expect(await screen.findByText('Pilih alasan dulu.')).toBeInTheDocument()
    expect(izinCalls).toHaveLength(0)
  })

  it('submit dengan alasan terpilih mengirim POST izin lalu menutup form', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => expect(screen.getAllByText(/SESI BERIKUTNYA/)).toHaveLength(2))
    await user.click(screen.getByTestId('next-s-medina-next'))
    await user.click(await screen.findByRole('button', { name: 'Izin tidak hadir' }))
    await user.click(screen.getByRole('radio', { name: 'Sakit' }))
    await user.click(screen.getByRole('button', { name: 'Kirim izin' }))
    await waitFor(() => expect(izinCalls).toEqual([{ athleteId: 'medina', sessionId: 's-medina-next', body: { reason: 'sakit', note: null } }]))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Kirim izin' })).not.toBeInTheDocument())
  })

  it('"Batal" menutup form izin tanpa mengirim apa pun', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => expect(screen.getAllByText(/SESI BERIKUTNYA/)).toHaveLength(2))
    await user.click(screen.getByTestId('next-s-medina-next'))
    await user.click(await screen.findByRole('button', { name: 'Izin tidak hadir' }))
    await user.click(screen.getByRole('button', { name: 'Batal' }))
    expect(screen.queryByRole('button', { name: 'Kirim izin' })).not.toBeInTheDocument()
    expect(izinCalls).toHaveLength(0)
  })
})

describe('Jadwal latihan — aksi dinonaktifkan setelah mulai / diliburkan / dicatat coach', () => {
  it('sesi yang sudah berlangsung & dicatat coach tidak menampilkan tombol konfirmasi/izin', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => expect(screen.getAllByText(/SESI BERIKUTNYA/)).toHaveLength(2))
    await user.click(await screen.findByTestId('item-s-medina-started'))
    expect(await screen.findByText(/Kehadiran sudah dicatat oleh coach/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Konfirmasi hadir' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Izin tidak hadir' })).not.toBeInTheDocument()
  })

  it('sesi diliburkan menampilkan notice LIBUR dan tidak ada tombol aksi', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => expect(screen.getAllByText(/SESI BERIKUTNYA/)).toHaveLength(2))
    await user.click(await screen.findByTestId('item-s-medina-libur'))
    expect(await screen.findByText(/Klub libur/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Konfirmasi hadir' })).not.toBeInTheDocument()
  })
})

describe('Jadwal latihan — riwayat kehadiran', () => {
  it('menampilkan persen & garis syarat ≥80% per anak', async () => {
    renderPage()
    await waitFor(() => expect(screen.getByText('92%')).toBeInTheDocument())
    expect(screen.getByText('60%')).toBeInTheDocument()
    expect(screen.getByTestId('att-req-medina')).toHaveTextContent('MEMENUHI SYARAT')
    expect(screen.getByTestId('att-req-rafa')).toHaveTextContent('DI BAWAH SYARAT')
  })

  it('pct null (belum ada sesi dihitung): tampil "—", bukan 0%, tanpa garis syarat', async () => {
    server.use(
      http.get(`${BASE}/athletes/:id/attendance`, () =>
        HttpResponse.json({ data: { hadir: 0, izin: 0, alpa: 0, total: 0, pct: null, meets_level_req: false, per_month: [], recent: [] }, message: 'OK' }),
      ),
    )
    renderPage()
    await waitFor(() => expect(screen.getAllByText('—')).toHaveLength(2))
    expect(screen.getAllByText('Belum ada sesi yang dihitung')).toHaveLength(2)
    expect(screen.queryByText('0%')).not.toBeInTheDocument()
    expect(screen.queryByTestId('att-req-medina')).not.toBeInTheDocument()
  })
})

describe('Jadwal latihan — status kosong', () => {
  it('tidak ada atlet aktif: tampil pesan kosong, bukan halaman kalender', async () => {
    athletesList = []
    server.use(http.get(`${BASE}/athletes`, () => HttpResponse.json({ data: [], message: 'OK' })))
    renderPage()
    expect(await screen.findByTestId('empty-no-active')).toBeInTheDocument()
  })

  it('anak aktif tapi tanpa sesi: kartu "sesi berikutnya" kosong', async () => {
    schedule = { athletes: [schedule.athletes[0]], sessions: [] }
    athletesList = [athletesList[0]]
    server.use(
      http.get(`${BASE}/athletes`, () => HttpResponse.json({ data: athletesList, message: 'OK' })),
      http.get(`${BASE}/schedule`, () => HttpResponse.json({ data: schedule, message: 'OK' })),
    )
    renderPage()
    expect(await screen.findByTestId('empty-next')).toBeInTheDocument()
  })
})

// Sanity: ketidakhadiran rentang tanggal statis (semua tanggal dihitung
// relatif `todayISOWIB()`), supaya suite ini tidak kedaluwarsa di CI.
describe('Jadwal latihan — tanggal relatif (tidak hardcode)', () => {
  it('MONDAY selalu hari Senin dari minggu berisi hari ini', () => {
    expect(mondayOfISO(MONDAY)).toBe(MONDAY)
  })
})
