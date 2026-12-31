import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { useAuthStore } from '@/features/auth/store'
import { MasterDataPage } from '@/pages/master-data'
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
const levelBase = { promo_attendance_pct: 80, promo_material_pct: 100, promo_min_months: 4, promo_exam: true, program_schedules: [], program_ids: [] }
const levels: ClassLevel[] = [
  { ...base, ...levelBase, id: 'swift', name: 'Swift', tier_id: 'p', capacity: 20, alias: null, sessions_per_month: null, coaches: [], discipline_ids: ['d1'], used: 2, member_count: 0 },
  { ...base, ...levelBase, id: 'c1', name: 'Canopus 1', tier_id: 'm', capacity: 8, alias: null, sessions_per_month: null, coaches: [{ id: 'u1', name: 'Coach Dina' }], discipline_ids: [], order_index: 1, member_count: 0 },
  { ...base, ...levelBase, id: 'c2', name: 'Canopus 2', tier_id: 'm', capacity: 8, alias: null, sessions_per_month: null, coaches: [], discipline_ids: [], order_index: 2, member_count: 0 },
]
const emptySchedule = { days: [], start_time: null, end_time: null, venue_id: null, together: false, by_appointment: false, overrides: [] }
const programs: Program[] = [
  {
    ...base, id: 'wd', name: 'Reguler Weekday', kind: 'regular', level_ids: [], slots: [],
    schedule: { ...emptySchedule, text: 'Sen & Kam · 16:00–18:00 · Lucky Square Lt. 5' }, schedule_text: 'Sen & Kam · 16:00–18:00 · Lucky Square Lt. 5',
  },
  {
    ...base, id: 'pv', name: 'Privat', kind: 'private', order_index: 1, level_ids: [], slots: [],
    schedule: { ...emptySchedule, by_appointment: true, text: 'Sesuai janji' }, schedule_text: 'Sesuai janji',
  },
  {
    ...base, id: 'we', name: 'Reguler Weekend', kind: 'regular', order_index: 2, level_ids: ['swift', 'c1'], slots: [],
    schedule: {
      days: [5, 6], start_time: '10:00:00', end_time: '14:00:00', venue_id: 'v1', together: false, by_appointment: false,
      overrides: [{ class_level_id: 'swift', start_time: '10:00:00', end_time: '12:00:00' }],
      text: 'Sab & Min · 10:00–14:00 · Lucky Square Lt. 5',
    },
    schedule_text: 'Sab & Min · 10:00–14:00 · Lucky Square Lt. 5',
  },
  {
    ...base, id: 'bersama', name: 'Latihan bersama semua level', kind: 'regular', order_index: 3, level_ids: ['swift', 'c1'], slots: [],
    schedule: {
      days: [2], start_time: '18:30:00', end_time: '20:30:00', venue_id: 'v1', together: true, by_appointment: false, overrides: [],
      text: 'Rab · 18:30–20:30 · Lucky Square Lt. 5',
    },
    schedule_text: 'Rab · 18:30–20:30 · Lucky Square Lt. 5',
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

describe('MasterDataPage — tabs', () => {
  it('shows the design\'s segmented tab group, Level first, Kurikulum last, opens on Level', async () => {
    login(ALL)
    renderPage()
    const group = await screen.findByRole('group', { name: 'Data master' })
    await waitFor(() => expect(within(group).getAllByRole('button').map((t) => t.textContent)).toEqual(['Level3', 'Program4', 'Kategori2', 'Tempat1', 'Kurikulum0']))
    const tabs = within(group).getAllByRole('button')
    expect(tabs.map((t) => t.textContent)).toEqual(['Level3', 'Program4', 'Kategori2', 'Tempat1', 'Kurikulum0'])
    expect(tabs[0]).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('heading', { name: 'Kelola master data' })).toBeInTheDocument()
  })

  it('hides training tabs from someone who may only read the curriculum', async () => {
    login(['curriculum.read'])
    renderPage('program')
    const group = await screen.findByRole('group', { name: 'Data master' })
    const tabs = within(group).getAllByRole('button')
    expect(tabs).toHaveLength(1)
    expect(tabs[0]).toHaveTextContent('Kurikulum')
  })
})

describe('MasterDataPage — Tempat (design card list, inline edit)', () => {
  it('shows a card per venue with its usage, and edits it in place (no modal)', async () => {
    login(ALL)
    renderPage('tempat')
    const panel = await screen.findByRole('region', { name: 'Tempat' })
    expect(await within(panel).findByText('Lucky Square Lt. 5')).toBeInTheDocument()
    expect(within(panel).getByText('Dipakai: 12 slot jadwal')).toBeInTheDocument()

    await userEvent.click(within(panel).getByRole('button', { name: 'Ubah Lucky Square Lt. 5' }))
    expect(screen.queryByRole('dialog')).toBeNull() // inline, not a modal
    const name = within(panel).getByLabelText('Nama tempat')
    await userEvent.clear(name)
    await userEvent.type(name, 'GOR Pajajaran')
    await userEvent.click(within(panel).getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toEqual({ method: 'PATCH', path: 'venues/v1', body: { name: 'GOR Pajajaran', description: null, address: 'Bandung' } })
  })

  it('a used venue offers Nonaktifkan instead of delete, inline', async () => {
    login(ALL)
    renderPage('tempat')
    const panel = await screen.findByRole('region', { name: 'Tempat' })
    await userEvent.click(await within(panel).findByRole('button', { name: 'Hapus Lucky Square Lt. 5' }))
    expect(within(panel).getByRole('alert')).toHaveTextContent(/masih dipakai 12 slot jadwal/)
    expect(within(panel).queryByRole('button', { name: 'Ya, hapus' })).toBeNull()
    await userEvent.click(within(panel).getByRole('button', { name: 'Nonaktifkan' }))
    await waitFor(() => expect(sent).toEqual([{ method: 'PATCH', path: 'venues/v1', body: { is_active: false } }]))
  })

  it('shows the backend\'s real 409 message (not "Request failed with status code 409") in role=alert (review B3)', async () => {
    login(ALL)
    // A fresh venue with used=0 so "Ya, hapus" is offered (not just Nonaktifkan).
    server.use(
      ...ROOTS.flatMap((root) => [
        http.get(`${root}/training/venues`, () =>
          HttpResponse.json({ data: [{ ...base, id: 'v1', name: 'Lucky Square Lt. 5', address: 'Bandung', used: 0 }], message: 'ok' }),
        ),
        http.delete(`${root}/training/venues/v1`, () =>
          HttpResponse.json({ error: { code: 'CONFLICT', message: "'Lucky Square Lt. 5' masih dipakai 3 data. Nonaktifkan saja agar riwayat tetap utuh.", details: [], request_id: 'r1' } }, { status: 409 }),
        ),
      ]),
    )
    renderPage('tempat')
    const panel = await screen.findByRole('region', { name: 'Tempat' })
    await userEvent.click(await within(panel).findByRole('button', { name: 'Hapus Lucky Square Lt. 5' }))
    await userEvent.click(within(panel).getByRole('button', { name: 'Ya, hapus' }))
    expect(await within(panel).findByRole('alert')).toHaveTextContent(
      "'Lucky Square Lt. 5' masih dipakai 3 data. Nonaktifkan saja agar riwayat tetap utuh.",
    )
  })
})

describe('MasterDataPage — Kategori (design card list, inline edit)', () => {
  it('a used category offers Nonaktifkan instead of delete, using the backend\'s own usage count', async () => {
    login(ALL)
    renderPage('disiplin')
    const panel = await screen.findByRole('region', { name: 'Kategori' })
    await userEvent.click(await within(panel).findByRole('button', { name: 'Hapus Beginner' }))
    expect(within(panel).getByRole('alert')).toHaveTextContent('Beginner masih dipakai 1 level/materi kurikulum. Lepas dari sana dulu, atau nonaktifkan saja.')
    expect(within(panel).queryByRole('button', { name: 'Ya, hapus' })).toBeNull()
  })

  it('adds a category with a name and colour, inline', async () => {
    login(ALL)
    renderPage('disiplin')
    const panel = await screen.findByRole('region', { name: 'Kategori' })
    await userEvent.click(within(panel).getByRole('button', { name: /Tambah/ }))
    await userEvent.type(within(panel).getByLabelText('Nama kategori'), 'Freestyle')
    await userEvent.click(within(panel).getByRole('button', { name: 'Tambah' }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toEqual({ method: 'POST', path: 'disciplines', body: { name: 'Freestyle', color: '#5b87a8' } })
  })
})

describe('MasterDataPage — Level (design card list, inline edit)', () => {
  it('numbers class levels within their discipline (no coach text on the collapsed row)', async () => {
    login(ALL)
    renderPage('level')
    const swiftCard = (await screen.findByText('Swift')).closest('.mdc-card') as HTMLElement
    // Owner 31 Des: numbered within the level's own discipline, highest tier = icon.
    expect(swiftCard.querySelector('.mdc-no')).toHaveTextContent(/^1$/)
    expect(within(swiftCard).getByText('PEMULA')).toBeInTheDocument()
    const c2Card = screen.getByText('Canopus 2').closest('.mdc-card') as HTMLElement
    expect(c2Card.querySelector('.mdc-no')).toHaveTextContent(/^2$/)
    // The design's collapsed row (line ~193-196) has no coach text at all —
    // only edit mode offers the Coach chips (kontrak §2, "Reuse the same
    // components" + the design markup itself, not a regression).
    const c1Card = screen.getByText('Canopus 1').closest('.mdc-card') as HTMLElement
    await userEvent.click(within(c1Card).getByRole('button', { name: 'Ubah Canopus 1' }))
    const c1Form = (await screen.findByLabelText('Nama level')).closest('form') as HTMLElement
    expect(within(c1Form).getByRole('button', { name: '✓ Coach Dina' })).toBeInTheDocument()
  })

  it('"Kelola tingkat": a tier with class levels can only be switched off, inline', async () => {
    login(ALL)
    renderPage('level')
    await screen.findByText('Swift')
    await userEvent.click(screen.getByRole('button', { name: /Kelola tingkat/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Hapus tingkat Menengah' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Menengah masih dipakai 2 level/materi kurikulum. Lepas dari sana dulu, atau nonaktifkan saja.')
    await userEvent.click(screen.getByRole('button', { name: 'Nonaktifkan' }))
    await waitFor(() => expect(sent).toEqual([{ method: 'PATCH', path: 'tiers/m', body: { is_active: false } }]))
  })

  it('adds a class level with its tier, disciplines, coach and programs, inline', async () => {
    login(ALL)
    renderPage('level')
    const panel = await screen.findByRole('region', { name: 'Level' })
    await userEvent.click(within(panel).getByRole('button', { name: /Tambah/ }))
    const form = within(panel).getByLabelText('Nama level').closest('form') as HTMLElement
    await userEvent.type(within(form).getByLabelText('Nama level'), 'Canopus 4')
    await userEvent.selectOptions(within(form).getByLabelText('Tingkat'), 'm')
    await userEvent.type(within(form).getByLabelText('Kapasitas (maks. atlet)'), '8')
    await userEvent.click(within(form).getByRole('button', { name: /Coach Dina/ }))
    await userEvent.click(within(form).getByRole('button', { name: /Classic Slalom/ }))
    await userEvent.click(within(form).getByRole('button', { name: /Reguler Weekday/ }))
    await userEvent.click(within(form).getByRole('button', { name: 'Tambah' }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toEqual({
      method: 'POST',
      path: 'class-levels',
      body: {
        name: 'Canopus 4', tier_id: 'm', capacity: 8, alias: null, sessions_per_month: null, coach_ids: ['u1'],
        discipline_ids: ['d2'], program_ids: ['wd'], description: null,
        promo_attendance_pct: 80, promo_material_pct: 100, promo_exam: true,
      },
    })
  })

  it('sabotage: a level still holding athletes can only be switched off, not deleted', async () => {
    login(ALL)
    server.use(
      ...ROOTS.map((root) => http.get(`${root}/training/class-levels`, () =>
        HttpResponse.json({ data: levels.map((l) => (l.id === 'swift' ? { ...l, member_count: 4 } : l)), message: 'ok' }),
      )),
    )
    renderPage('level')
    const card = (await screen.findByText('Swift')).closest('.mdc-card') as HTMLElement
    await userEvent.click(within(card).getByRole('button', { name: 'Hapus Swift' }))
    expect(within(card).getByRole('alert')).toHaveTextContent('Swift masih punya 4 atlet. Pindahkan atlet ke level lain dulu sebelum menghapus.')
    expect(within(card).queryByRole('button', { name: 'Ya, hapus' })).toBeNull()
  })
})

describe('MasterDataPage — Program (design card list, inline edit, kontrak §1)', () => {
  it('shows the schedule text per program, and the status switch renders for every row', async () => {
    login(ALL)
    renderPage('program')
    const panel = await screen.findByRole('region', { name: 'Program' })
    const weekday = (await within(panel).findByText('Reguler Weekday')).closest('.mdc-card') as HTMLElement
    expect(within(weekday).getByText('Sen & Kam · 16:00–18:00 · Lucky Square Lt. 5')).toBeInTheDocument()
    expect(within(weekday).getByRole('switch', { name: 'Program Reguler Weekday aktif' })).toBeInTheDocument()
    const privat = within(panel).getByText('Privat').closest('.mdc-card') as HTMLElement
    expect(within(privat).getByText('Sesuai janji')).toBeInTheDocument()
  })

  it('saves the design-form schedule from the inline form (no modal)', async () => {
    login(ALL)
    renderPage('program')
    const panel = await screen.findByRole('region', { name: 'Program' })
    await userEvent.click(within(panel).getByRole('button', { name: /Tambah/ }))
    expect(screen.queryByRole('dialog')).toBeNull()
    await userEvent.type(within(panel).getByLabelText('Nama program'), 'Latihan Rabu')
    await userEvent.click(within(panel).getByRole('button', { name: /^\+ Rab$/ }))
    await userEvent.selectOptions(within(panel).getByLabelText('Jam mulai'), '10:00')
    await userEvent.selectOptions(within(panel).getByLabelText('Jam berakhir'), '12:00')
    await userEvent.click(within(panel).getByRole('button', { name: /Lucky Square/ }))
    await userEvent.click(within(panel).getByRole('button', { name: /^\+ Swift$/ }))
    await userEvent.click(within(panel).getByRole('button', { name: 'Tambah' }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0].body).toEqual({
      name: 'Latihan Rabu', kind: 'regular', description: null, level_ids: ['swift'],
      schedule: {
        days: [2], start_time: '10:00:00', end_time: '12:00:00', venue_id: 'v1',
        together: false, by_appointment: false, overrides: [],
      },
    })
  })

  it('"Sesuai janji" is an option in the Jam mulai select, like the design', async () => {
    login(ALL)
    renderPage('program')
    const panel = await screen.findByRole('region', { name: 'Program' })
    await userEvent.click(within(panel).getByRole('button', { name: /Tambah/ }))
    const startSelect = within(panel).getByLabelText('Jam mulai') as HTMLSelectElement
    expect(within(startSelect).getByRole('option', { name: 'Sesuai janji' })).toBeInTheDocument()
    await userEvent.selectOptions(startSelect, 'Sesuai janji')
    // Hari/Tempat/toggle disappear once the schedule is by-appointment.
    expect(within(panel).queryByRole('group', { name: 'Hari latihan' })).toBeNull()
    expect(within(panel).queryByRole('group', { name: 'Tempat latihan' })).toBeNull()
  })

  it('"Jam berbeda untuk level tertentu" only lists levels that join the program', async () => {
    login(ALL)
    renderPage('program')
    const panel = await screen.findByRole('region', { name: 'Program' })
    await userEvent.click(within(panel).getByRole('button', { name: /Tambah/ }))
    await userEvent.click(within(panel).getByRole('button', { name: /^\+ Canopus 1$/ }))
    await userEvent.click(within(panel).getByRole('button', { name: /Jam berbeda untuk level tertentu/ }))
    expect(within(panel).getByRole('group', { name: /Jam khusus Canopus 1/ })).toBeInTheDocument()
    expect(within(panel).queryByRole('group', { name: /Jam khusus Swift/ })).toBeNull()
    // Unticking the class removes the override section (nothing left to override).
    await userEvent.click(within(panel).getByRole('button', { name: /^✓ Canopus 1$/ }))
    expect(within(panel).queryByText(/Jam berbeda untuk level tertentu/)).toBeNull()
  })

  it('sabotage: refuses a schedule that ends before it starts without calling the server', async () => {
    login(ALL)
    renderPage('program')
    const panel = await screen.findByRole('region', { name: 'Program' })
    await userEvent.click(within(panel).getByRole('button', { name: /Tambah/ }))
    await userEvent.type(within(panel).getByLabelText('Nama program'), 'Salah')
    await userEvent.click(within(panel).getByRole('button', { name: /^\+ Rab$/ }))
    await userEvent.selectOptions(within(panel).getByLabelText('Jam mulai'), '12:00')
    await userEvent.selectOptions(within(panel).getByLabelText('Jam berakhir'), '09:00')
    await userEvent.click(within(panel).getByRole('button', { name: 'Tambah' }))
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Jam selesai harus setelah jam mulai')
    expect(sent).toHaveLength(0)
  })

  it('sabotage: a program still in use (backend `used`) can only be switched off, inline, with the backend-mirrored text', async () => {
    login(ALL)
    server.use(
      ...ROOTS.map((root) => http.get(`${root}/training/programs`, () =>
        HttpResponse.json({ data: programs.map((p) => (p.id === 'wd' ? { ...p, used: 5 } : p)), message: 'ok' }),
      )),
    )
    renderPage('program')
    const panel = await screen.findByRole('region', { name: 'Program' })
    const card = (await within(panel).findByText('Reguler Weekday')).closest('.mdc-card') as HTMLElement
    await userEvent.click(within(card).getByRole('button', { name: 'Hapus Reguler Weekday' }))
    expect(within(card).getByRole('alert')).toHaveTextContent("Program 'Reguler Weekday' masih dipakai 5 atlet dan/atau riwayat sesi. Nonaktifkan saja.")
    expect(within(card).queryByRole('button', { name: 'Ya, hapus' })).toBeNull()
  })

  it('round-trip: opening Reguler Weekend shows its real schedule, and saving unchanged sends it back unmodified (review B4)', async () => {
    login(ALL)
    renderPage('program')
    const panel = await screen.findByRole('region', { name: 'Program' })
    const card = (await within(panel).findByText('Reguler Weekend')).closest('.mdc-card') as HTMLElement
    await userEvent.click(within(card).getByRole('button', { name: 'Ubah Reguler Weekend' }))
    const form = (await within(panel).findByLabelText('Nama program')).closest('form') as HTMLElement
    // Hydrated exactly as the backend sent it: Sab+Min, 10:00-14:00, venue, not "together".
    expect(within(form).getByRole('button', { name: '✓ Sab' })).toBeInTheDocument()
    expect(within(form).getByRole('button', { name: '✓ Min' })).toBeInTheDocument()
    expect(within(form).getByLabelText('Jam mulai')).toHaveValue('10:00')
    expect(within(form).getByLabelText('Jam berakhir')).toHaveValue('14:00')
    expect(within(form).getByRole('button', { name: '✓ Lucky Square Lt. 5' })).toBeInTheDocument()
    expect(within(form).getByRole('switch', { name: 'Satu sesi bersama semua level' })).toHaveAttribute('aria-checked', 'false')
    // The override section opens automatically since the program already has
    // one (s.overrides.length > 0) — no extra click needed.
    const override = within(form).getByRole('group', { name: /Jam khusus Swift/ })
    expect(within(override).getByLabelText(/Jam mulai khusus/)).toHaveValue('10:00')
    expect(within(override).getByLabelText(/Jam berakhir khusus/)).toHaveValue('12:00')
    // Save with no changes — the schedule sent back must equal the original.
    await userEvent.click(within(form).getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0].body).toMatchObject({
      schedule: {
        days: [5, 6], start_time: '10:00:00', end_time: '14:00:00', venue_id: 'v1',
        together: false, by_appointment: false,
        overrides: [{ class_level_id: 'swift', start_time: '10:00:00', end_time: '12:00:00' }],
      },
    })
  })

  it('round-trip: Privat (by_appointment) hydrates as "Sesuai janji", no hari/tempat/override, saves unchanged (review B4)', async () => {
    login(ALL)
    renderPage('program')
    const panel = await screen.findByRole('region', { name: 'Program' })
    const card = (await within(panel).findByText('Privat')).closest('.mdc-card') as HTMLElement
    await userEvent.click(within(card).getByRole('button', { name: 'Ubah Privat' }))
    const form = (await within(panel).findByLabelText('Nama program')).closest('form') as HTMLElement
    expect(within(form).getByLabelText('Jam mulai')).toHaveValue('Sesuai janji')
    expect(within(form).queryByRole('group', { name: 'Hari latihan' })).toBeNull()
    expect(within(form).queryByRole('group', { name: 'Tempat latihan' })).toBeNull()
    expect(within(form).queryByText(/Jam berbeda untuk level tertentu/)).toBeNull()
    await userEvent.click(within(form).getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0].body).toMatchObject({ name: 'Privat', kind: 'private' })
    expect((sent[0].body as { schedule: unknown }).schedule).toEqual({
      by_appointment: true, days: [], start_time: null, end_time: null, venue_id: null,
      together: false, overrides: [],
    })
  })

  it('round-trip: "Latihan bersama semua level" (together) hydrates with the switch checked, no override section, saves unchanged (review B4)', async () => {
    login(ALL)
    renderPage('program')
    const panel = await screen.findByRole('region', { name: 'Program' })
    const card = (await within(panel).findByText('Latihan bersama semua level')).closest('.mdc-card') as HTMLElement
    await userEvent.click(within(card).getByRole('button', { name: 'Ubah Latihan bersama semua level' }))
    const form = (await within(panel).findByLabelText('Nama program')).closest('form') as HTMLElement
    expect(within(form).getByRole('button', { name: '✓ Rab' })).toBeInTheDocument()
    expect(within(form).getByLabelText('Jam mulai')).toHaveValue('18:30')
    expect(within(form).getByLabelText('Jam berakhir')).toHaveValue('20:30')
    expect(within(form).getByRole('button', { name: '✓ Lucky Square Lt. 5' })).toBeInTheDocument()
    expect(within(form).getByRole('switch', { name: 'Satu sesi bersama semua level' })).toHaveAttribute('aria-checked', 'true')
    // "together" hides the per-level override section entirely.
    expect(within(form).queryByText(/Jam berbeda untuk level tertentu/)).toBeNull()
    await userEvent.click(within(form).getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0].body).toMatchObject({
      schedule: {
        days: [2], start_time: '18:30:00', end_time: '20:30:00', venue_id: 'v1',
        together: true, by_appointment: false, overrides: [],
      },
    })
  })
})

describe('MasterDataPage — read-only (training.read only, review M5)', () => {
  it('no Tambah/Ubah/Hapus, switches disabled, across all four tabs', async () => {
    login(['training.read'])
    renderPage()
    const group = await screen.findByRole('group', { name: 'Data master' })
    for (const tab of ['Level', 'Program', 'Kategori', 'Tempat']) {
      await userEvent.click(within(group).getByRole('button', { name: new RegExp(`^${tab}`) }))
      const panel = await screen.findByRole('region', { name: tab })
      // Settle on real content before asserting absence of controls.
      await waitFor(() => expect(within(panel).getAllByRole('switch').length).toBeGreaterThan(0))
      expect(within(panel).queryByRole('button', { name: /Tambah/ })).toBeNull()
      expect(within(panel).queryAllByRole('button', { name: /^Ubah / })).toHaveLength(0)
      expect(within(panel).queryAllByRole('button', { name: /^Hapus / })).toHaveLength(0)
      for (const sw of within(panel).getAllByRole('switch')) {
        expect(sw).toBeDisabled()
      }
    }
  })
})
