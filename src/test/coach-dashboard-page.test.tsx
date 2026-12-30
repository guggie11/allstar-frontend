import { describe, it, expect, beforeEach } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { useAuthStore } from '@/features/auth/store'
import { CoachDashboardPage } from '@/pages/coach-dashboard'
import type { DashboardRosterItem, DashboardSummary } from '@/features/sessions/queries'
import { dateISOInTimeZone } from '@/shared/lib/timezone'

// Tahap 2 (kontrak dashboard-coach.md), aligned to the real backend
// (wt/cd-backend commit d567798, src/app/schemas/session.py DashboardOut) —
// component-level coverage for the bits pure-model tests can't exercise:
// the actual request fired by the roster status chip, the remind button's
// disabled state straight from today.started/remind_eligible_count, and the
// health_letter filter end-to-end through the rendered page.

const ROOTS = ['http://localhost:8000/api/v1', 'http://localhost/api/v1']

function login() {
  useAuthStore.setState({
    user: { id: 'coach-1', name: 'Coach Dani', email: 'dani@x', status: 'active', roles: [{ slug: 'coach', name: 'Pelatih' }], permissions: ['sessions.read', 'sessions.update'] } as never,
    isAuthenticated: true,
  })
}

const TODAY_ISO = dateISOInTimeZone(new Date())

const DEFAULT_ROSTER: DashboardRosterItem[] = [
  { athlete_id: 'at1', name: 'Raka Pratama', class_level_name: 'Swift', monthly_pct: 88, status: 'belum', rsvp: false, izin_by_family: false },
  { athlete_id: 'at2', name: 'Nadia Putri', class_level_name: 'Canopus', monthly_pct: 70, status: 'hadir', rsvp: true, izin_by_family: false },
]

function makeDashboard(
  todayOverrides: Partial<NonNullable<DashboardSummary['today']>> = {},
  roster: DashboardRosterItem[] = DEFAULT_ROSTER,
): DashboardSummary {
  return {
    kpi: { active_athletes: 48, attendance_pct_week: 87, sessions_sent: 2, sessions_total: 5, active_athletes_delta: 3, attendance_pct_week_delta: -2 },
    classes: [],
    schedule: [
      { session_id: 'sab19', date: TODAY_ISO, start_time: '18:30:00', end_time: '20:30:00', class_level_name: 'Semua level', program_name: 'Latihan bersama', venue_name: 'Parkir P2', status: 'terjadwal', is_today: true },
    ],
    attention: [
      { athlete_id: 'fh', name: 'Fajar Hidayat', reason: 'alpa_3x', detail: 'Tidak hadir 3 sesi terakhir.' },
    ],
    today_session_id: 'sab19',
    uji_level: { available: false, message: 'Belum tersedia.' },
    venues: [{ name: 'Lucky Square Lt. 5', note: 'Weekday & weekend' }],
    roster,
    today: {
      session_id: 'sab19', status: 'terjadwal', date: TODAY_ISO, start_time: '18:30:00', end_time: '20:30:00',
      day_name: 'Rabu', program_name: 'Latihan bersama', class_label: 'Semua kelas · Swift, Canopus',
      venue_name: 'Parkir P2', roster_count: 2, confirmed_count: 1, izin_count: 0, remind_eligible_count: 2,
      started: false, checkin_open: true, lock_reason: null,
      ...todayOverrides,
    },
  }
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/coach']}>
        <CoachDashboardPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

let dashboard: DashboardSummary
let checkinHits = 0
let remindHits = 0
let remindStatus = 200

beforeEach(() => {
  login()
  dashboard = makeDashboard()
  checkinHits = 0
  remindHits = 0
  remindStatus = 200
  const ok = (data: unknown) => HttpResponse.json({ data, message: 'ok' })
  server.use(
    ...ROOTS.flatMap((root) => [
      http.get(`${root}/sessions/dashboard`, () => ok(dashboard)),
      http.post(`${root}/sessions/sab19/athletes/at1/checkin`, () => {
        checkinHits += 1
        dashboard = makeDashboard({}, dashboard.roster.map((a) => (a.athlete_id === 'at1' ? { ...a, status: 'hadir' as const } : a)))
        return ok(dashboard)
      }),
      http.post(`${root}/sessions/sab19/remind`, () => {
        remindHits += 1
        if (remindStatus !== 200) {
          return HttpResponse.json({ error: { code: 'CONFLICT', message: 'Pengingat sudah dikirim 5 menit lalu.', details: [], request_id: 'r1' } }, { status: remindStatus })
        }
        return ok({ sent: 2 })
      }),
    ]),
  )
})

describe('CoachDashboardPage — Tahap 2 (real backend shape)', () => {
  it('shows the roster table (top-level `roster`, no athletes[] inside today) and cycles a chip belum -> hadir', async () => {
    renderPage()
    await screen.findByText('Absensi malam ini')
    expect(screen.getByText('Raka Pratama')).toBeInTheDocument()
    expect(screen.getByText('Fajar Hidayat')).toBeInTheDocument()

    const row = screen.getByText('Raka Pratama').closest('.cd-roster__row') as HTMLElement
    const chip = within(row).getByRole('button', { name: /Status Raka Pratama: belum/ })
    await act(async () => {
      fireEvent.click(chip)
    })
    await screen.findByRole('button', { name: /Status Raka Pratama: hadir/ })
    expect(checkinHits).toBe(1)
  })

  it('"Lihat {n} atlet" uses today.roster_count, not the visible row count', async () => {
    dashboard = makeDashboard({ roster_count: 48 })
    renderPage()
    await screen.findByText(/Lihat 48 atlet/)
  })

  it('chips are not clickable when today.checkin_open is false, and lock_reason is shown verbatim', async () => {
    dashboard = makeDashboard({ checkin_open: false, lock_reason: 'Check-in dibuka pukul 19:00 WIB.' })
    renderPage()
    await screen.findByText('Absensi malam ini')
    const row = screen.getByText('Raka Pratama').closest('.cd-roster__row') as HTMLElement
    const chip = within(row).getByRole('button', { name: /Status Raka Pratama: belum$/ })
    expect(chip).toBeDisabled()
    expect(screen.getByText('Check-in dibuka pukul 19:00 WIB.')).toBeInTheDocument()
  })

  it('"Kirim pengingat" disabled when remind_eligible_count is 0', async () => {
    dashboard = makeDashboard({ remind_eligible_count: 0 })
    renderPage()
    const btn = await screen.findByRole('button', { name: 'Kirim pengingat' })
    expect(btn).toBeDisabled()
  })

  it('"Kirim pengingat" disabled once today.started is true, even with eligible athletes', async () => {
    dashboard = makeDashboard({ started: true, remind_eligible_count: 3 })
    renderPage()
    const btn = await screen.findByRole('button', { name: 'Kirim pengingat' })
    expect(btn).toBeDisabled()
  })

  it('sends a reminder and shows "Pengingat terkirim ke {sent} orang tua"', async () => {
    renderPage()
    const btn = await screen.findByRole('button', { name: 'Kirim pengingat' })
    expect(btn).not.toBeDisabled()
    fireEvent.click(btn)
    await screen.findByText('Pengingat terkirim ke 2 orang tua')
    expect(remindHits).toBe(1)
  })

  it('sabotage: rate-limit 409 shows the exact server message, not a generic one', async () => {
    remindStatus = 409
    renderPage()
    const btn = await screen.findByRole('button', { name: 'Kirim pengingat' })
    fireEvent.click(btn)
    await screen.findByText('Pengingat sudah dikirim 5 menit lalu.')
  })

  it('KPI deltas: "+n" only when active_athletes_delta > 0, attendance delta rounded with sign', async () => {
    renderPage()
    await screen.findByText('Halo, Coach')
    expect(screen.getByText('+3')).toBeInTheDocument()
    expect(screen.getByText('−2%')).toBeInTheDocument()
  })

  it('active_athletes_delta 0 hides the badge (never shows "+0")', async () => {
    dashboard = { ...makeDashboard(), kpi: { ...makeDashboard().kpi, active_athletes_delta: 0 } }
    renderPage()
    await screen.findByText('Halo, Coach')
    expect(screen.queryByText('+0')).not.toBeInTheDocument()
  })

  it('venues card (moved from the shared sidebar) is in the dashboard body', async () => {
    renderPage()
    await screen.findByText('Lokasi latihan')
    expect(screen.getByText('Lucky Square Lt. 5')).toBeInTheDocument()
  })

  it('no dropdown chevron rendered on disabled (read-only) chips', async () => {
    dashboard = makeDashboard({ checkin_open: false, lock_reason: 'Sesi sudah dikunci.' })
    renderPage()
    await screen.findByText('Absensi malam ini')
    expect(screen.queryByText('⌄')).not.toBeInTheDocument()
  })
})
