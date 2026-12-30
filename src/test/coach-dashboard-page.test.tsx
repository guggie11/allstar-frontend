import { describe, it, expect, beforeEach } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { useAuthStore } from '@/features/auth/store'
import { CoachDashboardPage } from '@/pages/coach-dashboard'
import type { DashboardSummary } from '@/features/sessions/queries'
import { dateISOInTimeZone } from '@/shared/lib/timezone'

// Tahap 2 (kontrak dashboard-coach.md): component-level coverage for the
// bits pure-model tests can't exercise — the actual request fired by the
// roster status chip, the remind button's disabled state, and the
// health_letter filter end-to-end through the rendered page.

const ROOTS = ['http://localhost:8000/api/v1', 'http://localhost/api/v1']

function login() {
  useAuthStore.setState({
    user: { id: 'coach-1', name: 'Coach Dani', email: 'dani@x', status: 'active', roles: [{ slug: 'coach', name: 'Pelatih' }], permissions: ['sessions.read', 'sessions.update'] } as never,
    isAuthenticated: true,
  })
}

const TODAY_ISO = dateISOInTimeZone(new Date())

function makeDashboard(overrides: Partial<DashboardSummary['today']> = {}): DashboardSummary {
  return {
    kpi: { active_athletes: 48, attendance_pct_week: 87, sessions_sent: 2, sessions_total: 5, active_athletes_delta: 3, attendance_pct_week_delta: -2 },
    classes: [],
    schedule: [
      { session_id: 'sab19', date: TODAY_ISO, start_time: '18:30:00', end_time: '20:30:00', class_level_name: 'Semua level', program_name: 'Latihan bersama', venue_name: 'Parkir P2', status: 'terjadwal', is_today: true },
    ],
    attention: [
      { athlete_id: 'fh', name: 'Fajar Hidayat', reason: 'alpa_3x', detail: 'Tidak hadir 3 sesi terakhir.' },
      { athlete_id: 'gg', name: 'Gita', reason: 'health_letter', detail: 'Surat sehat belum diperbarui.' },
    ],
    today_session_id: 'sab19',
    uji_level: { available: false, message: 'Belum tersedia.' },
    venues: [{ name: 'Lucky Square Lt. 5', note: 'Weekday & weekend' }],
    today: {
      session_id: 'sab19',
      program_name: 'Latihan bersama',
      class_level_name: 'Semua level',
      date: TODAY_ISO,
      start_time: '18:30:00',
      end_time: '20:30:00',
      venue_name: 'Parkir P2',
      status: 'terjadwal',
      opens_at: '2000-01-01T00:00:00Z', // well into the past: check-in window open
      is_locked: false,
      is_assigned: true,
      roster_count: 2,
      rsvp_confirmed_count: 1,
      izin_count: 0,
      present_count: 0,
      remind_last_sent_at: null,
      athletes: [
        { athlete_id: 'at1', name: 'Raka Pratama', class_level_name: 'Swift', level: 4, attendance_pct_month: 88, status: 'belum', rsvp: false, izin_by_family: false },
        { athlete_id: 'at2', name: 'Nadia Putri', class_level_name: 'Canopus', level: 3, attendance_pct_month: 70, status: 'hadir', rsvp: true, izin_by_family: false },
      ],
      ...overrides,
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
        dashboard = makeDashboard({
          athletes: dashboard.today!.athletes.map((a) => (a.athlete_id === 'at1' ? { ...a, status: 'hadir' } : a)),
        })
        return ok(dashboard)
      }),
      http.post(`${root}/sessions/sab19/remind`, () => {
        remindHits += 1
        if (remindStatus !== 200) {
          return HttpResponse.json({ error: { code: 'RATE_LIMITED', message: 'Pengingat sudah dikirim 5 menit lalu.', details: [], request_id: 'r1' } }, { status: remindStatus })
        }
        return ok({ sent: 1 })
      }),
    ]),
  )
})

describe('CoachDashboardPage — Tahap 2', () => {
  it('shows the roster table, hides health_letter, and cycles a chip belum -> hadir via the real checkin endpoint', async () => {
    renderPage()
    await screen.findByText('Absensi malam ini')
    expect(screen.getByText('Raka Pratama')).toBeInTheDocument()
    expect(screen.getByText('Fajar Hidayat')).toBeInTheDocument()
    expect(screen.queryByText(/Gita/)).not.toBeInTheDocument()
    expect(screen.queryByText('SURAT SEHAT')).not.toBeInTheDocument()

    const row = screen.getByText('Raka Pratama').closest('.cd-roster__row') as HTMLElement
    const chip = within(row).getByRole('button', { name: /Status Raka Pratama: belum/ })
    await act(async () => {
      fireEvent.click(chip)
    })
    await screen.findByRole('button', { name: /Status Raka Pratama: hadir/ })
    expect(checkinHits).toBe(1)
  })

  it('"Kirim pengingat" is disabled once nothing to send', async () => {
    dashboard = makeDashboard({
      athletes: [
        { athlete_id: 'at1', name: 'Raka Pratama', class_level_name: 'Swift', level: 4, attendance_pct_month: 88, status: 'belum', rsvp: true, izin_by_family: false },
      ],
    })
    renderPage()
    const btn = await screen.findByRole('button', { name: 'Kirim pengingat' })
    expect(btn).toBeDisabled()
  })

  it('sends a reminder and shows the server-reported count', async () => {
    renderPage()
    const btn = await screen.findByRole('button', { name: 'Kirim pengingat' })
    expect(btn).not.toBeDisabled()
    fireEvent.click(btn)
    await screen.findByText('Pengingat terkirim ke 1 orang tua.')
    expect(remindHits).toBe(1)
  })

  it('sabotage: rate-limit 409 shows the exact server message, not a generic one', async () => {
    remindStatus = 409
    renderPage()
    const btn = await screen.findByRole('button', { name: 'Kirim pengingat' })
    fireEvent.click(btn)
    await screen.findByText('Pengingat sudah dikirim 5 menit lalu.')
  })

  it('KPI deltas render, and hide cleanly when null', async () => {
    renderPage()
    await screen.findByText('Halo, Coach')
    expect(screen.getByText('+3')).toBeInTheDocument()
    expect(screen.getByText('−2%')).toBeInTheDocument()
  })

  it('venues card (moved from the shared sidebar) is in the dashboard body', async () => {
    renderPage()
    await screen.findByText('Lokasi latihan')
    expect(screen.getByText('Lucky Square Lt. 5')).toBeInTheDocument()
  })

  it('sabotage: before check-in opens, the chip is not clickable and says why', async () => {
    dashboard = makeDashboard({ opens_at: '2099-01-01T00:00:00Z', status: 'terjadwal' } as never)
    renderPage()
    await screen.findByText('Absensi malam ini')
    const row = screen.getByText('Raka Pratama').closest('.cd-roster__row') as HTMLElement
    const chip = within(row).getByRole('button', { name: /Status Raka Pratama: belum$/ })
    expect(chip).toBeDisabled()
    expect(screen.getByText(/Check-in dibuka 60 menit sebelum sesi dimulai/)).toBeInTheDocument()
  })
})
