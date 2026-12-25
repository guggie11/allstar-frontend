import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { useAuthStore } from '@/features/auth/store'
import { TarifPage } from '@/pages/tarif'
import type { ClassLevel, Program, Tier } from '@/features/training/queries'
import type { TariffFees, TariffPair, TariffVersion } from '@/features/finance/queries'

const ROOTS = ['http://localhost:8000/api/v1', 'http://localhost/api/v1', 'http://localhost:3000/api/v1']

const LEVELS: ClassLevel[] = [
  {
    id: 'swift', name: 'Swift', description: null, order_index: 0, is_active: true, used: 0,
    tier_id: 'beginner', capacity: null, alias: null, sessions_per_month: 8, coaches: [], discipline_ids: [],
    member_count: 20, program_schedules: [], program_ids: [],
    promo_attendance_pct: 80, promo_material_pct: 100, promo_min_months: 4, promo_exam: true,
  },
]
const TIERS: Tier[] = [
  { id: 'beginner', name: 'Beginner', description: null, order_index: 0, is_active: true, used: 0, color: '#7ba7c7' },
]
const PROGRAMS: Program[] = [
  {
    id: 'weekday', name: 'Reguler Weekday', description: null, order_index: 0, is_active: true, used: 0,
    kind: 'regular', level_ids: [], slots: [],
    schedule: { days: [0, 3], start_time: '16:00', end_time: '18:00', venue_id: null, together: true, by_appointment: false, overrides: [], text: 'x' },
    schedule_text: 'x', billed_monthly: true,
  },
  {
    id: 'fun', name: 'Fun Holiday', description: null, order_index: 1, is_active: true, used: 0,
    kind: 'seasonal', level_ids: [], slots: [],
    schedule: { days: [], start_time: null, end_time: null, venue_id: null, together: true, by_appointment: false, overrides: [], text: '' },
    schedule_text: '', billed_monthly: false,
  },
]
const FEES: TariffFees = { privat_sesi: 450000, fun_holiday: 450000, street_rolling: 100000, denda: null }
const CURRENT: TariffVersion = {
  id: 'v1', effective_month: '2026-07-01', status: 'BERLAKU', fees: FEES, notify_parents: true,
  notified_count: 40, created_at: '2026-06-01T00:00:00Z', cancelled_at: null, can_cancel: false,
}
const PAIRS: TariffPair[] = [
  { class_level_id: 'swift', class_level_name: 'Swift', program_id: 'weekday', program_name: 'Reguler Weekday', open: true, active_count: 3, current_price: 300000, scheduled_price: null },
]

function tariffsPayload() {
  return {
    current: CURRENT,
    scheduled: null,
    history: [CURRENT],
    pairs: PAIRS,
    effective_options: ['2027-02-01', '2027-03-01', '2027-04-01'],
    kpis: { active_athletes: 45, monthly_billing_now: 900000, avg_per_athlete: 300000, cheapest_price: 300000, most_expensive_price: 300000 },
  }
}

function login(permissions: string[]) {
  useAuthStore.setState({
    user: { id: 'me', name: 'Me', email: 'me@x', status: 'active', roles: [], permissions } as never,
    isAuthenticated: true,
  })
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <TarifPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

let scheduleBodies: Record<string, unknown>[] = []

beforeEach(() => {
  scheduleBodies = []
  server.use(
    ...ROOTS.flatMap((root) => [
      http.get(`${root}/training/class-levels`, () => HttpResponse.json({ data: LEVELS, message: 'ok' })),
      http.get(`${root}/training/tiers`, () => HttpResponse.json({ data: TIERS, message: 'ok' })),
      http.get(`${root}/training/programs`, () => HttpResponse.json({ data: PROGRAMS, message: 'ok' })),
      http.get(`${root}/finance/tariffs`, () => HttpResponse.json({ data: tariffsPayload(), message: 'ok' })),
      http.post(`${root}/finance/tariffs`, async ({ request }) => {
        scheduleBodies.push((await request.json()) as Record<string, unknown>)
        return HttpResponse.json({ data: { id: 'v2', effective_month: '2027-02-01', status: 'TERJADWAL', notified_count: 1 }, message: 'ok' }, { status: 201 })
      }),
    ]),
  )
})

describe('TarifPage — "Beri tahu orang tua"', () => {
  it('is checked by default, and schedules with notify_parents: true', async () => {
    login(['finance.read', 'finance.update'])
    renderPage()
    const checkbox = await screen.findByRole('checkbox', { name: 'Beri tahu orang tua' })
    expect(checkbox).toBeChecked()

    // Ubah satu harga supaya tombol jadwalkan aktif (ada perubahan).
    const input = screen.getByRole('textbox', { name: 'Iuran Swift Reguler Weekday per bulan' })
    await userEvent.clear(input)
    await userEvent.type(input, '350000')

    await userEvent.click(screen.getByRole('button', { name: 'Jadwalkan tarif baru' }))
    await waitFor(() => expect(scheduleBodies).toHaveLength(1))
    expect(scheduleBodies[0].notify_parents).toBe(true)
  })

  it('unchecking it schedules with notify_parents: false', async () => {
    login(['finance.read', 'finance.update'])
    renderPage()
    const checkbox = await screen.findByRole('checkbox', { name: 'Beri tahu orang tua' })
    await userEvent.click(checkbox)
    expect(checkbox).not.toBeChecked()

    const input = screen.getByRole('textbox', { name: 'Iuran Swift Reguler Weekday per bulan' })
    await userEvent.clear(input)
    await userEvent.type(input, '350000')

    await userEvent.click(screen.getByRole('button', { name: 'Jadwalkan tarif baru' }))
    await waitFor(() => expect(scheduleBodies).toHaveLength(1))
    expect(scheduleBodies[0].notify_parents).toBe(false)
  })
})

describe('TarifPage — hanya baca (tanpa finance.update)', () => {
  it('shows prices but cannot edit or schedule', async () => {
    login(['finance.read'])
    renderPage()
    const input = await screen.findByRole('textbox', { name: 'Iuran Swift Reguler Weekday per bulan' })
    expect(input).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Jadwalkan tarif baru' })).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Beri tahu orang tua' })).not.toBeInTheDocument()
  })
})

describe('TarifPage — kolom program', () => {
  it('only programs billed monthly get a column (Fun Holiday stays in Biaya lain)', async () => {
    login(['finance.read', 'finance.update'])
    renderPage()
    const table = await screen.findByRole('table', { name: 'Tarif iuran per level dan program' })
    expect(within(table).getByText('Reguler Weekday')).toBeInTheDocument()
    expect(within(table).queryByText('Fun Holiday')).not.toBeInTheDocument()
  })
})
