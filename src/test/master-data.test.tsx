import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { useAuthStore } from '@/features/auth/store'
import { MasterDataPage } from '@/pages/master-data'
import { scheduleSummary } from '@/pages/master-data/model'
import type { ClassLevel, Discipline, Program, Tier, Venue } from '@/features/training/queries'

const ROOTS = ['http://localhost:8000/api/v1', 'http://localhost/api/v1']
const base = { description: null, order_index: 0, is_active: true, used: 0 }

const venues: Venue[] = [{ ...base, id: 'v1', name: 'Lucky Square Lt. 5', address: 'Bandung', used: 12 }]
const tiers: Tier[] = [
  { ...base, id: 'p', name: 'Pemula', color: '#2e9e6b', used: 1 },
  { ...base, id: 'm', name: 'Menengah', color: '#5b87a8', order_index: 1, used: 2 },
  { ...base, id: 'x', name: 'Kosong', color: null, order_index: 2 },
]
const disciplines: Discipline[] = [
  { ...base, id: 'd1', name: 'Beginner', color: '#2e9e6b', used: 1 },
  { ...base, id: 'd2', name: 'Classic Slalom', color: '#5b87a8', order_index: 1 },
]
const levels: ClassLevel[] = [
  { ...base, id: 'swift', name: 'Swift', tier_id: 'p', capacity: 20, alias: null, sessions_per_month: null, coaches: [], discipline_ids: ['d1'], used: 2, member_count: 0 },
  { ...base, id: 'c1', name: 'Canopus 1', tier_id: 'm', capacity: 8, alias: null, sessions_per_month: null, coaches: [{ id: 'u1', name: 'Coach Dina' }], discipline_ids: [], order_index: 1, member_count: 0 },
  { ...base, id: 'c2', name: 'Canopus 2', tier_id: 'm', capacity: 8, alias: null, sessions_per_month: null, coaches: [], discipline_ids: [], order_index: 2, member_count: 0 },
]
const slot = (weekday: number, start: string, end: string, level: string | null) => ({
  id: `${weekday}${start}${level}`,
  weekday,
  start_time: `${start}:00`,
  end_time: `${end}:00`,
  venue_id: 'v1',
  class_level_id: level,
})
const programs: Program[] = [
  {
    ...base, id: 'wd', name: 'Reguler Weekday', kind: 'regular', level_ids: [],
    slots: [slot(0, '16:00', '18:00', null), slot(3, '16:00', '18:00', null)],
    schedule: { days: [0, 3], start_time: '16:00:00', end_time: '18:00:00', venue_id: 'v1', together: true, by_appointment: false, overrides: [], text: 'Sen & Kam · 16:00–18:00 · Lucky Square Lt. 5' },
    schedule_text: 'Sen & Kam · 16:00–18:00 · Lucky Square Lt. 5',
  },
  {
    ...base, id: 'pv', name: 'Privat', kind: 'private', order_index: 1, level_ids: [], slots: [],
    schedule: { days: [], start_time: null, end_time: null, venue_id: null, together: false, by_appointment: true, overrides: [], text: 'Sesuai janji' },
    schedule_text: 'Sesuai janji',
  },
]

let sent: { method: string; path: string; body: unknown }[] = []

function login(permissions: string[]) {
  useAuthStore.setState({
    user: { id: 'u', name: 'U', email: 'u@x', status: 'active', roles: [], permissions } as never,
    isAuthenticated: true,
  })
}

const ALL = [
  'curriculum.read',
  'training.read',
  'training.create',
  'training.update',
  'training.delete',
]

function renderPage(tab = '') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[`/master-data${tab ? `?tab=${tab}` : ''}`]}>
        <MasterDataPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  sent = []
  const lists: Record<string, unknown[]> = {
    venues, tiers, disciplines, 'class-levels': levels, programs,
    coaches: [{ id: 'u1', name: 'Coach Dina' }],
  }
  server.use(
    ...ROOTS.flatMap((root) => [
      http.get(`${root}/curriculum/categories`, () => HttpResponse.json({ data: [], message: 'ok' })),
      ...Object.entries(lists).map(([path, data]) =>
        http.get(`${root}/training/${path}`, () => HttpResponse.json({ data, message: 'ok' })),
      ),
      http.post(`${root}/training/:path`, async ({ request, params }) => {
        sent.push({ method: 'POST', path: String(params.path), body: await request.json() })
        return HttpResponse.json({ data: { ...base, id: 'new', name: 'n' }, message: 'ok' }, { status: 201 })
      }),
      http.patch(`${root}/training/:path/:id`, async ({ request, params }) => {
        sent.push({ method: 'PATCH', path: `${params.path}/${params.id}`, body: await request.json() })
        return HttpResponse.json({ data: { ...base, id: String(params.id), name: 'n' }, message: 'ok' })
      }),
    ]),
  )
})

describe('scheduleSummary', () => {
  const names = [{ id: 'v1', name: 'Lucky Square Lt. 5' }]
  const lv = ['Swift', 'Canopus 1', 'Canopus 2', 'Canopus 3', 'Sirius'].map((n) => ({ id: n, name: n }))

  it('reads a weekday program as one line', () => {
    expect(scheduleSummary(programs[0].slots, names, lv)).toBe('Sen & Kam 16:00–18:00 · Lucky Square Lt. 5')
  })

  it('groups a weekend program whose classes end at different times', () => {
    const slots = [
      ...[5, 6].map((d) => slot(d, '10:00', '12:00', 'Swift')),
      ...[5, 6].flatMap((d) => ['Canopus 1', 'Canopus 2', 'Canopus 3', 'Sirius'].map((l) => slot(d, '10:00', '14:00', l))),
    ]
    expect(scheduleSummary(slots, names, lv)).toBe(
      'Sab & Min 10:00–12:00 (Swift), 10:00–14:00 (4 level) · Lucky Square Lt. 5',
    )
  })

  it('says so when there is no fixed schedule', () => {
    expect(scheduleSummary([], names, lv)).toBe('Tanpa jadwal tetap')
  })
})

describe('MasterDataPage', () => {
  it('shows the five tabs to management, Kurikulum last, and opens on Program', async () => {
    login(ALL)
    renderPage()
    const tabs = await screen.findAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual([
      expect.stringContaining('1. Program'),
      expect.stringContaining('2. Level'),
      expect.stringContaining('3. Disiplin'),
      expect.stringContaining('4. Tempat'),
      expect.stringContaining('5. Kurikulum'),
    ])
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    expect(await screen.findByText(/3 TINGKAT · 3 KELAS/)).toBeInTheDocument()
  })

  it('hides training tabs from someone who may only read the curriculum', async () => {
    login(['curriculum.read'])
    renderPage('program')
    const tabs = await screen.findAllByRole('tab')
    expect(tabs).toHaveLength(1)
    expect(tabs[0]).toHaveTextContent('Kurikulum')
  })

  it('numbers class levels across tiers and shows their coach', async () => {
    login(ALL)
    renderPage('level')
    const swift = await screen.findByRole('row', { name: /Swift/ })
    expect(within(swift).getByText(/L1 · Beginner/)).toBeInTheDocument()
    expect(within(screen.getByRole('row', { name: /Canopus 2/ })).getByText(/^L3/)).toBeInTheDocument()
    expect(within(screen.getByRole('row', { name: /Canopus 1/ })).getByRole('cell', { name: 'Coach Dina' })).toBeInTheDocument()
  })

  it('a tier with class levels can only be switched off', async () => {
    login(ALL)
    renderPage('level')
    await userEvent.click(await screen.findByRole('button', { name: 'Hapus Menengah' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/masih punya 2 level kelas/)).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Nonaktifkan' }))
    await waitFor(() => expect(sent).toEqual([{ method: 'PATCH', path: 'tiers/m', body: { is_active: false } }]))
  })

  it('adds a class level under the chosen tier with its disciplines and coach', async () => {
    login(ALL)
    renderPage('level')
    await userEvent.click(await screen.findByRole('button', { name: 'Tambah level kelas di Menengah' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Nama kelas'), 'Canopus 4')
    await userEvent.type(within(dialog).getByLabelText('Kapasitas atlet'), '8')
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /Coach Dina/ }))
    await userEvent.click(within(dialog).getByLabelText('Classic Slalom'))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Tambah' }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toEqual({
      method: 'POST',
      path: 'class-levels',
      body: {
        name: 'Canopus 4', tier_id: 'm', capacity: 8, alias: null, sessions_per_month: null, coach_ids: ['u1'],
        discipline_ids: ['d2'], description: null,
      },
    })
  })

  it('a used discipline offers Nonaktifkan instead of delete', async () => {
    login(ALL)
    renderPage('disiplin')
    await userEvent.click(await screen.findByRole('button', { name: 'Hapus Beginner' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/masih dipakai 1 level kelas/)).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Hapus permanen' })).toBeNull()
  })

  it('shows the program schedule and saves the design-form schedule from the dialog', async () => {
    login(ALL)
    renderPage('program')
    const weekday = await screen.findByRole('row', { name: /Reguler Weekday/ })
    expect(within(weekday).getByText('Rutin')).toBeInTheDocument()
    expect(within(screen.getByRole('row', { name: /Privat/ })).getByText('tanpa jadwal tetap')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /^Program$/ }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Nama program'), 'Latihan Rabu')
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Swift' }))
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Rab' }))
    await userEvent.selectOptions(within(dialog).getByLabelText('Jam mulai'), '10:00')
    await userEvent.selectOptions(within(dialog).getByLabelText('Jam selesai'), '12:00')
    await userEvent.selectOptions(within(dialog).getByLabelText('Tempat latihan'), 'v1')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Tambah' }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0].body).toEqual({
      name: 'Latihan Rabu', kind: 'regular', description: null, level_ids: ['swift'],
      schedule: {
        days: [2], start_time: '10:00:00', end_time: '12:00:00', venue_id: 'v1',
        together: false, by_appointment: false, overrides: [],
      },
    })
  })

  it('does not offer a switched-off venue or level to join', async () => {
    login(ALL)
    server.use(
      ...ROOTS.flatMap((root) => [
        http.get(`${root}/training/venues`, () =>
          HttpResponse.json({
            data: [...venues, { ...base, id: 'v2', name: 'Tutup', address: null, is_active: false }],
            message: 'ok',
          }),
        ),
        http.get(`${root}/training/class-levels`, () =>
          HttpResponse.json({ data: [...levels, { ...levels[0], id: 'old', name: 'Lama', is_active: false }], message: 'ok' }),
        ),
      ]),
    )
    renderPage('program')
    await userEvent.click(await screen.findByRole('button', { name: /^Program$/ }))
    const dialog = await screen.findByRole('dialog')
    // A switched-off class is not offered to join either.
    expect(within(dialog).queryByRole('checkbox', { name: 'Lama' })).toBeNull()
    expect(within(within(dialog).getByLabelText('Tempat latihan')).queryByText('Tutup')).toBeNull()
  })

  it('"Jam berbeda untuk level tertentu" only lists levels that join the program', async () => {
    login(ALL)
    renderPage('program')
    await userEvent.click(await screen.findByRole('button', { name: /^Program$/ }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Canopus 1' }))
    await userEvent.click(within(dialog).getByRole('button', { name: /Jam berbeda untuk level tertentu/ }))
    expect(within(dialog).getByRole('group', { name: /Jam khusus Canopus 1/ })).toBeInTheDocument()
    expect(within(dialog).queryByRole('group', { name: /Jam khusus Swift/ })).toBeNull()
    // Unticking the class removes the override section (nothing left to override).
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Canopus 1' }))
    expect(within(dialog).queryByText(/Jam berbeda untuk level tertentu/)).toBeNull()
  })

  it('refuses a schedule that ends before it starts without calling the server', async () => {
    login(ALL)
    renderPage('program')
    await userEvent.click(await screen.findByRole('button', { name: /^Program$/ }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Nama program'), 'Salah')
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Rab' }))
    await userEvent.selectOptions(within(dialog).getByLabelText('Jam mulai'), '12:00')
    await userEvent.selectOptions(within(dialog).getByLabelText('Jam selesai'), '09:00')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Tambah' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Jam selesai harus setelah jam mulai')
    expect(sent).toHaveLength(0)
  })
})
