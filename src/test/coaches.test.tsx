import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { useAuthStore } from '@/features/auth/store'
import { CoachesPage } from '@/pages/coaches'
import { certState, kpis, moved, weekLoad } from '@/pages/coaches/model'
import type { CoachProfile } from '@/features/coaches/queries'
import type { ClassLevel, Program, Venue } from '@/features/training/queries'

const ROOTS = ['http://localhost:8000/api/v1', 'http://localhost/api/v1']
const base = { description: null, is_active: true, used: 0 }
const promo = { promo_attendance_pct: 80, promo_material_pct: 100, promo_min_months: 4, promo_exam: true }

const level = (id: string, name: string, order: number): ClassLevel => ({
  ...base, ...promo, id, name, order_index: order, tier_id: 't', capacity: null, head_coach: null, discipline_ids: [],
})
const levels = [level('swift', 'Swift', 0), level('c1', 'Canopus 1', 1), level('sirius', 'Sirius', 2)]
const venues: Venue[] = [{ ...base, id: 'ls', name: 'Lucky Square Lt. 5', address: null, order_index: 0 }]
const slot = (weekday: number, start: string, end: string, class_level_id: string | null = null) => ({
  id: `${weekday}${start}${class_level_id}`, weekday, start_time: start, end_time: end, venue_id: 'ls', class_level_id,
})
const programs: Program[] = [
  { ...base, id: 'weekday', name: 'Reguler Weekday', kind: 'regular', order_index: 0, level_ids: ['swift', 'c1', 'sirius'],
    slots: [slot(0, '16:00:00', '18:00:00'), slot(3, '16:00:00', '18:00:00')] },
  { ...base, id: 'weekend', name: 'Reguler Weekend', kind: 'regular', order_index: 1, level_ids: ['swift', 'c1', 'sirius'],
    slots: [slot(5, '10:00:00', '12:00:00', 'swift'), slot(5, '10:00:00', '14:00:00', 'sirius')] },
  { ...base, id: 'fun', name: 'Fun Holiday', kind: 'seasonal', order_index: 2, level_ids: ['swift'],
    slots: [slot(1, '09:00:00', '10:30:00')] },
]
const coach = (id: string, name: string, extra: Partial<CoachProfile> = {}): CoachProfile => ({
  id, user_id: `u-${id}`, name, email: `${id}@x`, avatar: null, account_status: 'active', position: 'coach',
  status: 'active', specialization: null, phone: null, experience: null, bio: null, joined_year: 2021,
  is_public: false, public_order: 0, discipline_ids: [], program_ids: [], level_ids: [], certifications: [], ...extra,
})

describe('weekLoad', () => {
  it('counts the slots of the coach’s programs that meet a level the coach leads', () => {
    const c = coach('a', 'A', { level_ids: ['swift'], program_ids: ['weekday', 'weekend', 'fun'] })
    const load = weekLoad(c, programs, levels, venues)
    // Sen 2, Sel 1.5 (Fun Holiday, Swift only), Kam 2, Sab 2 (the Swift slot, not Sirius).
    expect(load.hours).toEqual([2, 1.5, 0, 2, 0, 2, 0])
    expect(load.total).toBe(7.5)
    expect(load.sessions.map((s) => s.when)).toEqual(['SEN & KAM 16–18', 'SEL 9–10:30', 'SAB 10–12'])
    // Every-level program: no level suffix; per-level slot: names the level.
    expect(load.sessions[0].what).toBe('Reguler Weekday')
    expect(load.sessions[2].what).toBe('Reguler Weekend · Swift')
    expect(load.sessions[0].where).toBe('Lucky Square Lt. 5')
  })

  it('is empty for a coach on leave or without a level', () => {
    expect(weekLoad(coach('a', 'A', { status: 'leave', level_ids: ['swift'], program_ids: ['weekday'] }), programs, levels, venues).total).toBe(0)
    expect(weekLoad(coach('a', 'A', { program_ids: ['weekday'] }), programs, levels, venues).total).toBe(0)
  })
})

describe('certificates and KPIs', () => {
  const today = new Date(2026, 11, 17)
  it('marks a certificate expiring within 90 days, and an expired one', () => {
    expect(certState('2027-12-31', today)).toBe('valid')
    expect(certState('2027-03-16', today)).toBe('expiring')
    expect(certState('2026-12-01', today)).toBe('expired')
    expect(certState(null, today)).toBe('valid')
  })

  it('a level is uncovered when no active coach leads it', () => {
    const cs = [
      coach('a', 'A', { level_ids: ['swift'] }),
      coach('b', 'B', { level_ids: ['c1'], status: 'leave', position: 'head_coach',
        certifications: [{ id: 'x', name: 'P3K', valid_until: '2027-01-30' }] }),
    ]
    const k = kpis(cs, levels, () => ({ hours: [], total: 3, sessions: [] }), today)
    expect(k.uncovered.map((l) => l.name)).toEqual(['Canopus 1', 'Sirius'])
    expect([k.active, k.heads, k.onLeave, k.hours]).toEqual([1, 1, 1, 3])
    expect(k.expiring).toEqual(['B'])
  })

  it('moves a public coach within the landing-page order', () => {
    const cs = [coach('a', 'A', { is_public: true, public_order: 1 }), coach('b', 'B', { is_public: true, public_order: 2 }), coach('c', 'C')]
    expect(moved(cs, 'b', -1)).toEqual(['b', 'a'])
    expect(moved(cs, 'a', -1)).toBeNull()
    expect(moved(cs, 'c', 1)).toBeNull()
  })
})

// ── Page ───────────────────────────────────────────────────────────────────

let coaches: CoachProfile[] = []
let patches: { id: string; body: Record<string, unknown> }[] = []
let posts: Record<string, unknown>[] = []
let orders: unknown[] = []
let deletes: string[] = []
let createReply: Record<string, unknown> = {}

function login(permissions: string[]) {
  useAuthStore.setState({
    user: { id: 'me', name: 'Me', email: 'me@x', status: 'active', roles: [], permissions } as never,
    isAuthenticated: true,
  })
}
const MANAGE = ['training.read', 'training.create', 'training.update', 'training.delete']

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <CoachesPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  patches = []
  posts = []
  orders = []
  deletes = []
  coaches = [
    coach('hc', 'Rina Head', { position: 'head_coach', level_ids: ['sirius'], program_ids: ['weekend'], is_public: true, public_order: 1,
      specialization: 'Speed Slalom', phone: '0812', experience: '8 tahun melatih', bio: 'Pembina atlet Pro',
      certifications: [{ id: 'c1', name: 'Lisensi pelatih', valid_until: '2099-12-31' }] }),
    coach('b', 'Budi Coach', { level_ids: ['swift'], program_ids: ['weekday'], is_public: true, public_order: 2 }),
    coach('as', 'Sari Asisten', { position: 'assistant', status: 'leave' }),
  ]
  createReply = { coach: coach('new', 'Coach Baru'), invite_sent: false, invite_link: 'https://x/accept-invitation?token=abc' }
  server.use(
    ...ROOTS.flatMap((root) => [
      http.get(`${root}/training/coach-profiles`, () => HttpResponse.json({ data: coaches, message: 'ok' })),
      http.get(`${root}/training/class-levels`, () => HttpResponse.json({ data: levels, message: 'ok' })),
      http.get(`${root}/training/programs`, () => HttpResponse.json({ data: programs, message: 'ok' })),
      http.get(`${root}/training/venues`, () => HttpResponse.json({ data: venues, message: 'ok' })),
      http.get(`${root}/training/disciplines`, () =>
        HttpResponse.json({ data: [{ ...base, id: 'ss', name: 'Speed Slalom', color: null, order_index: 0 }], message: 'ok' })),
      http.put(`${root}/training/coach-profiles/public-order`, async ({ request }) => {
        orders.push(await request.json())
        return HttpResponse.json({ data: coaches, message: 'ok' })
      }),
      http.patch(`${root}/training/coach-profiles/:id`, async ({ request, params }) => {
        patches.push({ id: String(params.id), body: (await request.json()) as Record<string, unknown> })
        return HttpResponse.json({ data: coaches[0], message: 'ok' })
      }),
      http.post(`${root}/training/coach-profiles`, async ({ request }) => {
        posts.push((await request.json()) as Record<string, unknown>)
        return HttpResponse.json({ data: createReply, message: 'ok' }, { status: 201 })
      }),
      http.delete(`${root}/training/coach-profiles/:id`, ({ params }) => {
        deletes.push(String(params.id))
        return HttpResponse.json({ data: { deleted: true }, message: 'ok' })
      }),
    ]),
  )
})

const list = () => screen.getByRole('region', { name: 'Daftar coach' })

describe('CoachesPage', () => {
  it('shows the KPIs, the list and the first coach’s card', async () => {
    login(MANAGE)
    renderPage()
    const card = await screen.findByRole('article', { name: 'Rina Head' })
    expect(within(card).getByText('Speed Slalom', { selector: '.cm-profile__spec' })).toBeInTheDocument()
    expect(within(card).getByText('0812 · BERGABUNG 2021 · 8 TAHUN MELATIH')).toBeInTheDocument()
    expect(within(card).getByText('SAB 10–14')).toBeInTheDocument()
    expect(within(card).getByText('Reguler Weekend · Sirius')).toBeInTheDocument()
    const kpi = screen.getByRole('region', { name: 'Ringkasan' })
    // Budi and Rina are active; Sari is on leave. Canopus 1 has nobody.
    expect(within(kpi).getByText('1 HEAD COACH · 1 CUTI')).toBeInTheDocument()
    expect(within(kpi).getByText('CANOPUS 1')).toBeInTheDocument()
    expect(within(list()).getAllByRole('button', { pressed: false }).length).toBeGreaterThan(0)
  })

  it('filters the list', async () => {
    login(MANAGE)
    renderPage()
    await screen.findByRole('article', { name: 'Rina Head' })
    await userEvent.click(within(screen.getByRole('group', { name: 'Filter status' })).getByRole('button', { name: 'Cuti' }))
    expect(within(list()).getByRole('button', { name: /Sari Asisten/ })).toBeInTheDocument()
    expect(within(list()).queryByRole('button', { name: /Budi Coach/ })).toBeNull()
  })

  it('giving a level to a coach sends the full set, and the chip names its current owner', async () => {
    login(MANAGE)
    renderPage()
    await userEvent.click(await within(list()).findByRole('button', { name: /Budi Coach/ }))
    const card = screen.getByRole('article', { name: 'Budi Coach' })
    const sirius = within(card).getByRole('button', { name: '+ Sirius' })
    expect(sirius).toHaveAttribute('title', 'Saat ini dipegang Rina Head')
    await userEvent.click(sirius)
    await waitFor(() => expect(patches).toEqual([{ id: 'b', body: { level_ids: ['swift', 'sirius'] } }]))
  })

  it('a coach who leads a level cannot be deleted, only switched off', async () => {
    login(MANAGE)
    renderPage()
    await userEvent.click(await within(list()).findByRole('button', { name: /Budi Coach/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Hapus atau nonaktifkan coach' }))
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Budi Coach masih memegang Swift')
    expect(within(alert).queryByRole('button', { name: 'Ya, hapus' })).toBeNull()
    await userEvent.click(within(alert).getByRole('button', { name: 'Nonaktifkan' }))
    await waitFor(() => expect(patches).toEqual([{ id: 'b', body: { status: 'inactive' } }]))
  })

  it('a coach without levels can be deleted', async () => {
    login(MANAGE)
    renderPage()
    await userEvent.click(await within(list()).findByRole('button', { name: /Sari Asisten/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Hapus atau nonaktifkan coach' }))
    await userEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Ya, hapus' }))
    await waitFor(() => expect(deletes).toEqual(['as']))
    // Gone from the list at once, before the refetch.
    await waitFor(() => expect(within(list()).queryByRole('button', { name: /Sari Asisten/ })).toBeNull())
    expect(screen.queryByRole('article', { name: 'Sari Asisten' })).toBeNull()
  })

  it('adding a coach needs an email, and shows the invite link when no mail was sent', async () => {
    login(MANAGE)
    renderPage()
    await screen.findByRole('article', { name: 'Rina Head' })
    await userEvent.click(screen.getByRole('button', { name: '+ Tambah coach' }))
    const form = screen.getByRole('article', { name: 'Coach baru' })
    await userEvent.type(within(form).getByLabelText('Nama lengkap'), 'Coach Baru')
    await userEvent.click(within(form).getByRole('button', { name: 'Simpan' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Email wajib diisi')
    expect(posts).toHaveLength(0)

    await userEvent.type(within(form).getByLabelText('Email (untuk login)'), 'baru@x.com')
    await userEvent.selectOptions(within(form).getByLabelText('Peran'), 'assistant')
    await userEvent.click(within(form).getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({ name: 'Coach Baru', email: 'baru@x.com', position: 'assistant', status: 'active' })
    expect(await screen.findByLabelText('Tautan undangan')).toHaveValue('https://x/accept-invitation?token=abc')
  })

  it('moves a public coach up the landing-page order in one request', async () => {
    login(MANAGE)
    renderPage()
    await userEvent.click(await within(list()).findByRole('button', { name: /Budi Coach/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Naikkan urutan tampil' }))
    await waitFor(() => expect(orders).toEqual([{ coach_ids: ['b', 'hc'] }]))
  })

  it('a reader sees coaches but cannot change them', async () => {
    login(['training.read'])
    renderPage()
    const card = await screen.findByRole('article', { name: 'Rina Head' })
    expect(screen.queryByRole('button', { name: '+ Tambah coach' })).toBeNull()
    expect(within(card).queryByRole('button', { name: 'Ubah profil' })).toBeNull()
    expect(within(card).getByRole('button', { name: '✓ Sirius' })).toBeDisabled()
  })
})
