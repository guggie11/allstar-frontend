import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { useAuthStore } from '@/features/auth/store'
import { StudioPage } from '@/pages/studio'
import {
  categoryIndex,
  defaultMinutes,
  libraryFor,
  missingPrerequisites,
  reviewIssues,
  scheduleText,
} from '@/pages/studio/model'
import type { CurriculumCategoryNode, Material } from '@/features/curriculum/queries'
import type { Plan, PlanSession } from '@/features/plans/queries'
import type { ClassLevel, Discipline, Program, Tier } from '@/features/training/queries'

const ROOTS = ['http://localhost:8000/api/v1', 'http://localhost/api/v1']
const base = { description: null, is_active: true, used: 0 }
const promo = { promo_attendance_pct: 80, promo_material_pct: 100, promo_min_months: 4, promo_exam: true }

const tiers: Tier[] = [
  { ...base, id: 'pem', name: 'Pemula', order_index: 0, color: '#2e9e6b' },
  { ...base, id: 'men', name: 'Menengah', order_index: 1, color: '#5b87a8' },
] as Tier[]
const discs: Discipline[] = [
  { ...base, id: 'slalom', name: 'Speed Slalom', order_index: 0, color: null },
  { ...base, id: 'speed', name: 'Inline Speed Skating', order_index: 1, color: null },
]
const level = (id: string, name: string, tier: string, d: string[]): ClassLevel => ({
  ...base, ...promo, id, name, order_index: 0, tier_id: tier, capacity: 8, alias: null, sessions_per_month: null,
  coaches: [{ id: 'u-dewi', name: 'Dewi' }], discipline_ids: d, member_count: 0,
})
const levels = [level('c2', 'Canopus 2', 'men', ['slalom']), level('swift', 'Swift', 'pem', ['speed'])]
const programs: Program[] = [
  { ...base, id: 'weekend', name: 'Reguler Weekend', kind: 'regular', order_index: 0, level_ids: ['c2', 'swift'],
    slots: [{ id: 's1', weekday: 5, start_time: '10:00:00', end_time: '11:00:00', venue_id: null, class_level_id: null }] },
]
const sub = (id: string, parent: string) => ({
  id, parent_id: parent, code: `${parent}-${id}`, name: id, description: null, color: null, icon: null,
  default_measurement: 'rubric' as const, default_required: false, order_index: 0, is_active: true,
})
const cat = (id: string, code: string, name: string, color: string, subs: string[]): CurriculumCategoryNode => ({
  ...sub(id, ''), parent_id: null, code, name, color, children: subs.map((s) => sub(s, id)),
})
const tree = [
  cat('wu', 'pemanasan-pendinginan-pemulihan', 'Pemanasan, Pendinginan & Pemulihan', '#96731a', ['wu-a']),
  cat('tk', 'teknik', 'Teknik', '#1b1c1e', ['tk-a']),
]
const mat = (id: string, name: string, subId: string, tier: string, extra: Partial<Material> = {}): Material => ({
  id, name, subcategory_id: subId, tier_id: tier, measurement: null, required: false, objective: null, steps: [],
  mistakes: [], rubric: [], risk: 'low', protective_gear: null, equipment: null, dose: null, video_url: null, code: null,
  modality: null, age_group: null, safety_notes: null, sources: null, video_note: null, prerequisite_note: null,
  unlock_note: null, order_index: 0, is_active: true, discipline_ids: [], prerequisite_ids: [], ...extra,
})
const materials = [
  mat('warm', 'Pemanasan dinamis', 'wu-a', 'pem', { dose: '10 mnt' }),
  mat('cross', 'Crossover kanan', 'tk-a', 'men', { required: true, discipline_ids: ['slalom'], prerequisite_ids: ['basic'] }),
  mat('basic', 'Stance dasar', 'tk-a', 'men', { discipline_ids: ['slalom'] }),
  mat('low', 'Jalan bebek', 'tk-a', 'pem', { discipline_ids: ['slalom'] }),
  mat('other', 'Sprint 100 m', 'tk-a', 'men', { discipline_ids: ['speed'] }),
  mat('draft', 'Materi draft', 'tk-a', 'men', { is_active: false }),
]
const byId = new Map(materials.map((m) => [m.id, m]))
const ranks = new Map([['pem', 0], ['men', 1]])
const s = (items: [string, number][], coach_ids = ['u-dewi'], date = '2027-01-02'): PlanSession => ({
  date, start_time: '10:00:00', end_time: '11:00:00', venue_id: null, coach_ids,
  items: items.map(([material_id, minutes]) => ({ material_id, minutes })),
})

describe('studio model', () => {
  const { bySub } = categoryIndex(tree)

  it('offers the class tier and discipline, plus warm-ups of any tier; never drafts', () => {
    const lib = libraryFor(materials, bySub, levels[0], 'slalom').map((m) => m.id)
    expect(lib.sort()).toEqual(['basic', 'cross', 'warm'])
  })

  it('reads the dose minutes', () => {
    expect(defaultMinutes('15 mnt · 8 putaran')).toBe(15)
    expect(defaultMinutes('10–12 mnt')).toBe(10)
    expect(defaultMinutes(null)).toBe(10)
  })

  it('flags prerequisites not planned earlier, only from the class tier up', () => {
    const plan = [s([['cross', 10]]), s([['basic', 10], ['cross', 10]])]
    expect(missingPrerequisites(plan, 0, 0, byId, ranks, 'men').map((m) => m.id)).toEqual(['basic'])
    expect(missingPrerequisites(plan, 1, 1, byId, ranks, 'men')).toEqual([])
    // A class a tier above the prerequisite assumes it mastered.
    const lowPre = new Map(byId)
    lowPre.set('cross', { ...byId.get('cross')!, prerequisite_ids: ['low'] })
    expect(missingPrerequisites(plan, 0, 0, lowPre, ranks, 'men')).toEqual([])
  })

  it('reviews: red for no coach and overtime, yellow for warm-up and prerequisites, blue for required', () => {
    const lib = libraryFor(materials, bySub, levels[0], 'slalom')
    const r = reviewIssues({
      sessions: [s([['warm', 10], ['basic', 10]]), s([['basic', 70]], []), s([])],
      byId, bySub, tierRank: ranks, level: levels[0], library: lib,
    })
    expect(r.issues.map((i) => [i.tag, i.session])).toEqual([
      ['COACH', 1], ['DURASI', 1], ['KESELAMATAN', 1], ['KOSONG', 2], ['WAJIB', null],
    ])
    expect([r.requiredPlanned, r.requiredTotal]).toEqual([0, 1])
  })

  it('describes the generated schedule', () => {
    expect(scheduleText([s([]), s([], [], '2027-01-09')], () => 'Lucky Square')).toBe('2 sesi · SAB 10:00–11:00 · Lucky Square')
    expect(scheduleText([], () => '')).toMatch(/Tidak ada jadwal/)
  })
})

// ── Page ──────────────────────────────────────────────────────────────────

let plan: Plan | null = null
let puts: Record<string, unknown>[] = []
let published = 0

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
        <StudioPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const summary = () =>
  plan
    ? [{ id: plan.id, class_level_id: plan.class_level_id, program_id: plan.program_id, month: plan.month,
        discipline_id: plan.discipline_id, status: plan.status, sessions_total: plan.sessions.length,
        sessions_filled: plan.sessions.filter((x) => x.items.length).length, updated_at: plan.updated_at }]
    : []

beforeEach(() => {
  plan = null
  puts = []
  published = 0
  const ok = (data: unknown) => HttpResponse.json({ data, message: 'ok' })
  server.use(
    ...ROOTS.flatMap((root) => [
      http.get(`${root}/training/disciplines`, () => ok(discs)),
      http.get(`${root}/training/tiers`, () => ok(tiers)),
      http.get(`${root}/training/class-levels`, () => ok(levels)),
      http.get(`${root}/training/programs`, () => ok(programs)),
      http.get(`${root}/training/venues`, () => ok([])),
      http.get(`${root}/training/coach-profiles`, () =>
        ok([{ id: 'p1', user_id: 'u-dewi', name: 'Dewi', status: 'active' }, { id: 'p2', user_id: 'u-andi', name: 'Andi', status: 'active' }]),
      ),
      http.get(`${root}/curriculum/categories`, () => ok(tree)),
      http.get(`${root}/curriculum/materials`, () => ok(materials)),
      http.get(`${root}/training/plans`, () => ok(summary())),
      http.get(`${root}/training/plans/preview`, () =>
        ok([s([], []), s([], [], '2027-01-09')].map(({ date, start_time, end_time, venue_id }) => ({ date, start_time, end_time, venue_id }))),
      ),
      http.post(`${root}/training/plans`, async ({ request }) => {
        const body = (await request.json()) as Record<string, string>
        plan = {
          id: 'plan1', class_level_id: body.class_level_id, program_id: body.program_id, month: body.month,
          discipline_id: body.discipline_id, status: 'draft', published_at: null, updated_at: '2026-12-17T00:00:00Z',
          sessions: [{ id: 'a', ...s([]) }, { id: 'b', ...s([], ['u-dewi'], '2027-01-09') }],
        }
        return HttpResponse.json({ data: plan, message: 'ok' }, { status: 201 })
      }),
      http.get(`${root}/training/plans/plan1`, () => ok(plan)),
      http.put(`${root}/training/plans/plan1`, async ({ request }) => {
        const body = (await request.json()) as { sessions: PlanSession[] }
        puts.push(body)
        plan = { ...plan!, status: 'draft', published_at: null, sessions: body.sessions.map((x, i) => ({ id: `n${i}`, ...x })) }
        return ok(plan)
      }),
      http.post(`${root}/training/plans/plan1/publish`, () => {
        published += 1
        plan = { ...plan!, status: 'published', published_at: '2026-12-17T10:00:00Z' }
        return ok(plan)
      }),
    ]),
  )
})

describe('Pelatihan studio page', () => {
  it('creates the month plan, fills a session, and publishes it', async () => {
    login(['training.read', 'training.create', 'training.update'])
    const user = userEvent.setup()
    renderPage()

    // Step 1: the level list follows the discipline.
    const levelsGroup = await screen.findByRole('radiogroup', { name: /Level untuk Speed Slalom/ })
    expect(within(levelsGroup).getAllByRole('radio').map((r) => r.textContent)).toEqual([expect.stringContaining('Canopus 2')])
    expect(await screen.findByText('2 sesi · SAB 10:00–11:00')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Lanjut ke sesi →' }))

    // Step 2: the library holds the class's materials only.
    const lib = await screen.findByRole('region', { name: 'Pustaka kurikulum' })
    expect(within(lib).queryByText('Sprint 100 m')).not.toBeInTheDocument()
    expect(within(lib).queryByText('Materi draft')).not.toBeInTheDocument()
    expect(within(lib).queryByText('Jalan bebek')).not.toBeInTheDocument()
    await user.click(within(lib).getByRole('button', { name: 'Tambah Pemanasan dinamis ke sesi 1' }))
    await user.click(within(lib).getByRole('button', { name: 'Tambah Crossover kanan ke sesi 1' }))
    const editor = screen.getByRole('region', { name: 'Sesi 1' })
    expect(within(editor).getByText('20 / 60 MNT')).toBeInTheDocument()
    // Crossover needs Stance dasar first.
    expect(within(editor).getByText('PRASYARAT')).toBeInTheDocument()
    expect(screen.getByText('DRAFT · BELUM DISIMPAN')).toBeInTheDocument()

    // Session state is in words, not only the dot's colour.
    expect(screen.getByRole('button', { name: /Sesi 1.*perlu perhatian/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Sesi 2.*kosong/ })).toBeInTheDocument()

    // Copy into session 2.
    await user.click(screen.getByRole('button', { name: /Sesi 2/ }))
    await user.click(screen.getByRole('button', { name: 'salin dari sesi sebelumnya' }))
    expect(within(screen.getByRole('region', { name: 'Sesi 2' })).getByText('Crossover kanan')).toBeInTheDocument()

    // Step 3: publish saves first, then publishes.
    await user.click(screen.getByRole('button', { name: 'Review rencana →' }))
    expect(screen.getAllByText(/Crossover kanan butuh Stance dasar terlebih dahulu/)).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Simpan & terbitkan' }))
    await waitFor(() => expect(published).toBe(1))
    expect(puts).toHaveLength(1)
    expect((puts[0].sessions as PlanSession[]).map((x) => x.items.map((i) => [i.material_id, i.minutes]))).toEqual([
      [['warm', 10], ['cross', 10]],
      [['warm', 10], ['cross', 10]],
    ])
    expect(await screen.findByText('TERBIT')).toBeInTheDocument()
    // The API sends UTC with a "Z"; the note shows it in the reader's time zone.
    const expected = new Date('2026-12-17T10:00:00Z').toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
    expect(screen.getByText(new RegExp(`sudah diterbitkan\\s+${expected.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))).toBeInTheDocument()
  })

  it('will not publish with a session without a coach', async () => {
    login(['training.read', 'training.create', 'training.update'])
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Lanjut ke sesi →' }))
    const lib = await screen.findByRole('region', { name: 'Pustaka kurikulum' })
    await user.click(within(lib).getByRole('button', { name: 'Tambah Pemanasan dinamis ke sesi 1' }))
    await user.click(screen.getByRole('button', { name: '✓ Dewi' }))
    expect(screen.getByRole('button', { name: /Sesi 1.*perlu perhatian/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '+ Dewi' }))
    expect(screen.getByRole('button', { name: /Sesi 1.*lengkap/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '✓ Dewi' }))
    // Over the session's 60 minutes: said in words in the review table too.
    await user.clear(screen.getByLabelText(/Durasi Pemanasan dinamis \(menit\)/))
    await user.type(screen.getByLabelText(/Durasi Pemanasan dinamis \(menit\)/), '90')
    expect(screen.getByRole('button', { name: /Sesi 1.*melebihi durasi/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Review rencana →' }))
    expect(screen.getByText('Sesi 1 belum ada coach bertugas.')).toBeInTheDocument()
    expect(screen.getByRole('row', { name: /Sesi 1.*90\/60 menit, melebihi durasi/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Simpan & terbitkan' })).toBeDisabled()
  })

  it('lets a reader look but not plan', async () => {
    login(['training.read'])
    plan = {
      id: 'plan1', class_level_id: 'c2', program_id: 'weekend', month: '2027-01-01', discipline_id: 'slalom', status: 'published',
      published_at: '2026-12-17T10:00:00Z', updated_at: '2026-12-17T10:00:00Z',
      sessions: [{ id: 'a', ...s([['warm', 10]]) }],
    }
    const user = userEvent.setup()
    renderPage()
    expect(await screen.findByText('TERBIT · 1 SESI')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Lanjut ke sesi →' }))
    const lib = await screen.findByRole('region', { name: 'Pustaka kurikulum' })
    expect(within(lib).queryByRole('button', { name: /^Tambah/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Simpan draft' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Hapus Pemanasan/ })).not.toBeInTheDocument()
  })
})
