import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { useAuthStore } from '@/features/auth/store'
import { TrainingPage } from '@/pages/training'
import { ladderOrder, scheduleFor } from '@/pages/training/model'
import type { ClassLevel, Discipline, Program, Tier, Venue } from '@/features/training/queries'

const ROOTS = ['http://localhost:8000/api/v1', 'http://localhost/api/v1']
const base = { description: null, is_active: true, used: 0 }
const promo = { promo_attendance_pct: 80, promo_material_pct: 100, promo_min_months: 4, promo_exam: true }

const tiers: Tier[] = [
  { ...base, id: 'p', name: 'Pemula', color: '#2e9e6b', order_index: 0 },
  { ...base, id: 'm', name: 'Menengah', color: '#5b87a8', order_index: 1 },
  { ...base, id: 'x', name: 'Mahir', color: '#d8452a', order_index: 2 },
]
const disciplines: Discipline[] = [
  { ...base, id: 'd1', name: 'Beginner', color: null, order_index: 0 },
  { ...base, id: 'd2', name: 'Classic Slalom', color: null, order_index: 1 },
  { ...base, id: 'd3', name: 'Battle Slide', color: null, order_index: 2, is_active: false },
]
const level = (id: string, name: string, tier_id: string, order_index: number, extra: Partial<ClassLevel> = {}): ClassLevel => ({
  ...base, ...promo, id, name, tier_id, order_index, capacity: 8, alias: null, sessions_per_month: null, coaches: [], discipline_ids: [], member_count: 0, program_schedules: [], ...extra,
})
// Listed, and numbered, against ladder order on purpose: the tier decides.
const levels: ClassLevel[] = [
  level('sirius', 'Sirius', 'x', 0, { capacity: 20, discipline_ids: ['d2'], member_count: 16 }),
  level('c1', 'Canopus 1', 'm', 1, { discipline_ids: ['d2'], coaches: [{ id: 'u1', name: 'Coach Dina' }], member_count: 5 }),
  level('swift', 'Swift', 'p', 9, { capacity: 20, discipline_ids: ['d1'], promo_attendance_pct: 75, promo_min_months: 3, member_count: 18 }),
]
const venues: Venue[] = [
  { ...base, id: 'v1', name: 'Lucky Square Lt. 5', address: null, order_index: 0 },
  { ...base, id: 'v2', name: 'Parkir P2 Trans Studio Mall', address: null, order_index: 1 },
]
const slot = (weekday: number, start: string, end: string, venue_id: string, class_level_id: string | null) => ({
  id: `${weekday}${start}${class_level_id}`, weekday, start_time: `${start}:00`, end_time: `${end}:00`, venue_id, class_level_id, is_active: true,
})
const emptySchedule = { days: [], start_time: null, end_time: null, venue_id: null, together: false, by_appointment: false, overrides: [] }
const programs: Program[] = [
  { ...base, id: 'wd', name: 'Reguler Weekday', kind: 'regular', order_index: 0, level_ids: ['swift', 'c1', 'sirius'],
    slots: [slot(0, '16:00', '18:00', 'v1', null), slot(3, '16:00', '18:00', 'v1', null)],
    schedule: { ...emptySchedule, text: 'Sen & Kam · 16:00–18:00 · Lucky Square Lt. 5' }, schedule_text: 'Sen & Kam · 16:00–18:00 · Lucky Square Lt. 5' },
  { ...base, id: 'we', name: 'Reguler Weekend', kind: 'regular', order_index: 1, level_ids: ['swift', 'c1'],
    slots: [slot(5, '10:00', '12:00', 'v1', 'swift'), slot(6, '10:00', '12:00', 'v1', 'swift'),
      slot(5, '10:00', '14:00', 'v1', 'c1'), slot(6, '10:00', '14:00', 'v1', 'c1')],
    schedule: { ...emptySchedule, text: 'Sab & Min · 10:00–14:00 · Lucky Square Lt. 5' }, schedule_text: 'Sab & Min · 10:00–14:00 · Lucky Square Lt. 5' },
  { ...base, id: 'pv', name: 'Privat', kind: 'private', order_index: 2, level_ids: ['c1'], slots: [],
    schedule: { ...emptySchedule, by_appointment: true, text: 'Sesuai janji' }, schedule_text: 'Sesuai janji' },
  { ...base, id: 'fh', name: 'Fun Holiday', kind: 'seasonal', order_index: 3, level_ids: ['swift'], slots: [], is_active: false,
    schedule: emptySchedule, schedule_text: 'Tanpa jadwal tetap' },
]
// Level card "jadwal program terkait" (design line ~505): each active program this
// level takes, with ITS OWN schedule text — the backend computes this directly
// (ClassLevelResponse.program_schedules), the FE no longer derives it from slots.
const scheduleOf = (level: ClassLevel) =>
  programs
    .filter((p) => p.is_active && p.level_ids.includes(level.id))
    .map((p) => ({ program_id: p.id, program_name: p.name, text: scheduleFor(p, level.id, venues) }))
levels.forEach((l) => { l.program_schedules = scheduleOf(l) })

let patches: { path: string; body: Record<string, unknown> }[] = []

function login(permissions: string[]) {
  useAuthStore.setState({
    user: { id: 'u', name: 'U', email: 'u@x', status: 'active', roles: [], permissions } as never,
    isAuthenticated: true,
  })
}
const MANAGER = ['training.read', 'training.update', 'curriculum.read']

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/training']}>
        <TrainingPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  patches = []
  const lists: Record<string, unknown[]> = {
    tiers, disciplines, venues, programs, 'class-levels': levels, coaches: [],
  }
  server.use(
    ...ROOTS.flatMap((root) => [
      http.get(`${root}/curriculum/categories`, () => HttpResponse.json({ data: [], message: 'ok' })),
      ...Object.entries(lists).map(([path, data]) =>
        http.get(`${root}/training/${path}`, () => HttpResponse.json({ data, message: 'ok' })),
      ),
      http.patch(`${root}/training/:path/:id`, async ({ request, params }) => {
        patches.push({ path: `${params.path}/${params.id}`, body: (await request.json()) as Record<string, unknown> })
        return HttpResponse.json({ data: levels[0], message: 'ok' })
      }),
    ]),
  )
})

describe('training model', () => {
  it('orders the ladder by tier, then by position inside the tier', () => {
    expect(ladderOrder(levels, tiers).map((l) => l.name)).toEqual(['Swift', 'Canopus 1', 'Sirius'])
  })

  it('reads a class its own slots plus the all-class ones', () => {
    expect(scheduleFor(programs[0], 'c1', venues)).toBe('Sen & Kam · 16:00–18:00 · Lucky Square Lt. 5')
    expect(scheduleFor(programs[1], 'swift', venues)).toBe('Sab & Min · 10:00–12:00 · Lucky Square Lt. 5')
    expect(scheduleFor(programs[1], 'c1', venues)).toBe('Sab & Min · 10:00–14:00 · Lucky Square Lt. 5')
    expect(scheduleFor(programs[2], 'c1', venues)).toBe('Sesuai janji')
    expect(scheduleFor(programs[3], 'swift', venues)).toBe('Jadwal belum diatur')
  })
})

/** A ladder step button: its name starts with the level mark (number or top-tier icon). */
const STEP = /^(\d|Level tertinggi)/

describe('TrainingPage', () => {
  it('shows the ladder in order with tier badges, per-discipline numbers, an icon for the top tier, and opens on Swift', async () => {
    login(MANAGER)
    renderPage()
    const steps = await screen.findAllByRole('button', { pressed: undefined, name: STEP })
    expect(steps.map((s) => s.textContent)).toEqual([
      expect.stringContaining('1PEMULASwift'),
      expect.stringContaining('1MENENGAHCanopus 1'),
      expect.stringContaining('MAHIRSirius'),
    ])
    expect(steps[0]).toHaveAttribute('aria-pressed', 'true')
    expect(steps[2]).toHaveTextContent('Level puncak')
    expect(screen.getByText('Syarat naik dari Swift ke Canopus 1')).toBeInTheDocument()
    expect(screen.getByText('75%')).toBeInTheDocument()
    expect(screen.getByText('3 bln')).toBeInTheDocument()
  })

  it('ladder bar fill is wired to member_count/capacity, not hardcoded 0% (FE review L1)', async () => {
    login(MANAGER)
    renderPage()
    const steps = await screen.findAllByRole('button', { pressed: undefined, name: STEP })
    // Swift: 18/20 = 90%, not over capacity -> tier colour, not red.
    const swiftFill = steps[0].querySelector('.tp-bar > span') as HTMLElement
    expect(swiftFill.style.width).toBe('90%')
    expect(swiftFill.style.background).not.toBe('rgb(192, 64, 42)')
    // Canopus 1: 5/8 = 62.5% rounded to 63%.
    const c1Fill = steps[1].querySelector('.tp-bar > span') as HTMLElement
    expect(c1Fill.style.width).toBe('63%')
  })

  it('ladder bar clamps to 100% and turns red only when strictly over capacity (FE review L1)', async () => {
    const overLevels = levels.map((l) => (l.id === 'c1' ? { ...l, capacity: 8, member_count: 10 } : l))
    server.use(
      ...ROOTS.map((root) => http.get(`${root}/training/class-levels`, () => HttpResponse.json({ data: overLevels, message: 'ok' }))),
    )
    login(MANAGER)
    renderPage()
    const steps = await screen.findAllByRole('button', { pressed: undefined, name: STEP })
    const c1Fill = steps[1].querySelector('.tp-bar > span') as HTMLElement
    expect(c1Fill.style.width).toBe('100%')
    expect(c1Fill.style.background).toBe('rgb(192, 64, 42)')
  })

  it('ladder bar with no capacity shows no fill (0%)', async () => {
    const noCapLevels = levels.map((l) => (l.id === 'c1' ? { ...l, capacity: null } : l))
    server.use(
      ...ROOTS.map((root) => http.get(`${root}/training/class-levels`, () => HttpResponse.json({ data: noCapLevels, message: 'ok' }))),
    )
    login(MANAGER)
    renderPage()
    const steps = await screen.findAllByRole('button', { pressed: undefined, name: STEP })
    const c1Fill = steps[1].querySelector('.tp-bar > span') as HTMLElement
    expect(c1Fill.style.width).toBe('0%')
  })

  it('counts only active programs and disciplines, and invents no athlete numbers', async () => {
    login(MANAGER)
    renderPage()
    expect(await screen.findByText('3 / 4')).toBeInTheDocument()
    expect(screen.getByText('2 DISIPLIN AKTIF')).toBeInTheDocument()
    expect(screen.getByText(/39 DARI 48 KURSI/)).toBeInTheDocument()
    expect(screen.getByText('Belum ada atlet yang memenuhi syarat')).toBeInTheDocument()
    // Fun Holiday takes Swift but is switched off.
    const card = document.querySelector('.tp-level') as HTMLElement
    expect(within(card).getByText('Reguler Weekend')).toBeInTheDocument()
    expect(within(card).queryByText('Fun Holiday')).toBeNull()
  })

  it('filters the ladder by discipline and keeps per-discipline numbers', async () => {
    login(MANAGER)
    renderPage()
    const seg = await screen.findByRole('group', { name: 'Saring menurut disiplin' })
    await userEvent.click(await within(seg).findByRole('button', { name: /Classic Slalom/ }))
    const steps = screen.getAllByRole('button', { name: STEP })
    expect(steps.map((s) => s.textContent)).toEqual([
      expect.stringContaining('1MENENGAHCanopus 1'),
      expect.stringContaining('MAHIRSirius'),
    ])
    expect(within(steps[1]).getByRole('img', { name: 'Level tertinggi' })).toBeInTheDocument()
    // The open class is not in the filter, so the first one that is opens.
    expect(screen.getByText('Syarat naik dari Canopus 1 ke Sirius')).toBeInTheDocument()
    // Switched-off disciplines are not offered.
    expect(within(seg).queryByRole('button', { name: /Battle Slide/ })).toBeNull()
  })

  it('lists the active programs a class joins with its own times', async () => {
    login(MANAGER)
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /^1\s*MENENGAH/ }))
    const card = screen.getByText('Coach: Coach Dina').closest('.tp-level') as HTMLElement
    const rows = within(card).getAllByText(/^(Reguler|Privat|Fun)/)
    expect(rows.map((r) => r.textContent)).toEqual(['Reguler Weekday', 'Reguler Weekend', 'Privat'])
    expect(within(card).getByText('Sab & Min · 10:00–14:00 · Lucky Square Lt. 5')).toBeInTheDocument()
  })

  it('the top class has no move-up requirements', async () => {
    login(MANAGER)
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /^Level tertinggi/ }))
    expect(screen.getByText('Sirius adalah level puncak, tanpa syarat naik.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ubah syarat' })).toBeNull()
  })

  it('edits move-up requirements and saves them in one request', async () => {
    login(MANAGER)
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Ubah syarat' }))
    const att = screen.getByLabelText('Kehadiran minimal (%)')
    await userEvent.clear(att)
    await userEvent.type(att, '85')
    await userEvent.click(screen.getByRole('switch', { name: 'Wajib uji level' }))
    await userEvent.click(screen.getByRole('button', { name: 'Selesai' }))
    await waitFor(() => expect(patches).toHaveLength(1))
    expect(patches[0]).toEqual({
      path: 'class-levels/swift',
      body: { promo_attendance_pct: 85, promo_material_pct: 100, promo_min_months: 3, promo_exam: false },
    })
  })

  it('refuses a percentage above 100 without calling the server', async () => {
    login(MANAGER)
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Ubah syarat' }))
    const mat = screen.getByLabelText('Materi wajib dikuasai (%)')
    await userEvent.clear(mat)
    await userEvent.type(mat, '120')
    await userEvent.click(screen.getByRole('button', { name: 'Selesai' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('0–100')
    expect(patches).toHaveLength(0)
  })

  it('a discipline chip adds the discipline to the class', async () => {
    login(MANAGER)
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: '+ Classic Slalom' }))
    await waitFor(() =>
      expect(patches).toEqual([{ path: 'class-levels/swift', body: { discipline_ids: ['d1', 'd2'] } }]),
    )
  })

  it('removing the filtered discipline from the open class hands over to one still shown', async () => {
    login(MANAGER)
    renderPage()
    const seg = await screen.findByRole('group', { name: 'Saring menurut disiplin' })
    await userEvent.click(await within(seg).findByRole('button', { name: /Beginner/ }))
    expect(screen.getAllByRole('button', { name: STEP })).toHaveLength(1)
    // Swift loses Beginner on the server; the ladder refetches without it.
    levels[2] = { ...levels[2], discipline_ids: [] }
    try {
      await userEvent.click(screen.getByRole('button', { name: '✓ Beginner' }))
      expect(await screen.findByText('Belum ada level untuk disiplin ini.')).toBeInTheDocument()
      expect(screen.queryByText(/Syarat naik dari Swift/)).toBeNull()
    } finally {
      levels[2] = { ...levels[2], discipline_ids: ['d1'] }
    }
  })

  it('a reader sees everything but cannot change it', async () => {
    login(['training.read', 'curriculum.read'])
    renderPage()
    await screen.findByText('Syarat naik dari Swift ke Canopus 1')
    expect(screen.queryByRole('button', { name: 'Ubah syarat' })).toBeNull()
    expect(screen.getByRole('button', { name: '✓ Beginner' })).toBeDisabled()
    // The embedded "Kelola master data" (kontrak §2, review M5) is the same
    // component as /master-data — spot-check its Level tab is read-only too.
    const group = await screen.findByRole('group', { name: 'Data master' })
    const panel = await screen.findByRole('region', { name: 'Level' })
    expect(within(group).getByRole('button', { name: /^Level/ })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(within(panel).getAllByRole('switch').length).toBeGreaterThan(0))
    expect(within(panel).queryByRole('button', { name: /Tambah/ })).toBeNull()
    expect(within(panel).queryAllByRole('button', { name: /^Ubah / })).toHaveLength(0)
    expect(within(panel).queryAllByRole('button', { name: /^Hapus / })).toHaveLength(0)
    for (const sw of within(panel).getAllByRole('switch')) {
      expect(sw).toBeDisabled()
    }
  })

  it('has the master data section the header button jumps to', async () => {
    login(MANAGER)
    renderPage()
    const link = await screen.findByRole('link', { name: 'Kelola data master ↓' })
    expect(link).toHaveAttribute('href', '#kelola-master-data')
    expect(document.getElementById('kelola-master-data')).toHaveTextContent('Kelola master data')
    expect(await screen.findByRole('group', { name: 'Data master' })).toBeInTheDocument()
  })
})
