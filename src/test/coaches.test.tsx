import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { useAuthStore } from '@/features/auth/store'
import { CoachesPage } from '@/pages/coaches'
import { certState, kpis, moved, weekLoad, wibToday } from '@/pages/coaches/model'
import type { CoachProfile } from '@/features/coaches/queries'
import type { Staff } from '@/features/staff/queries'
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
  id, user_id: `u-${id}`, name, email: `${id}@x`, avatar: null, account_status: 'active', account_deleted: false, position: 'coach',
  status: 'active', specialization: null, phone: null, experience: null, bio: null, joined_year: 2021,
  is_public: false, public_order: 0, discipline_ids: [], program_ids: [], level_ids: [], assisted_level_ids: [],
  certifications: [], note: null, ...extra,
})
const staffMember = (id: string, name: string, extra: Partial<Staff> = {}): Staff => ({
  id, name, job: 'admin_ops', duties: null, phone: null, work_hours: null, status: 'active', joined_year: 2022,
  note: null, documents: [], account: null, ...extra,
})

describe('weekLoad', () => {
  it('counts the slots of the coach’s programs that meet a level the coach leads', () => {
    const c = coach('a', 'A', { level_ids: ['swift'], program_ids: ['weekday', 'weekend', 'fun'] })
    const load = weekLoad(c, programs, levels, venues)
    expect(load.hours).toEqual([2, 1.5, 0, 2, 0, 2, 0])
    expect(load.total).toBe(7.5)
    expect(load.sessions.map((s) => s.when)).toEqual(['SEN & KAM 16–18', 'SEL 9–10:30', 'SAB 10–12'])
    expect(load.sessions[0].what).toBe('Reguler Weekday')
    expect(load.sessions[2].what).toBe('Reguler Weekend · Swift')
    expect(load.sessions[0].where).toBe('Lucky Square Lt. 5')
  })

  it('is empty for a coach on leave or without a level', () => {
    expect(weekLoad(coach('a', 'A', { status: 'leave', level_ids: ['swift'], program_ids: ['weekday'] }), programs, levels, venues).total).toBe(0)
    expect(weekLoad(coach('a', 'A', { program_ids: ['weekday'] }), programs, levels, venues).total).toBe(0)
  })

  it('an assistant gets the schedule of the level(s) they assist on', () => {
    const asst = coach('vk', 'Vicky', { position: 'assistant', level_ids: [], assisted_level_ids: ['swift'], program_ids: ['weekday'] })
    const load = weekLoad(asst, programs, levels, venues)
    expect(load.total).toBe(4)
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

  it('wibToday is independent of the local timezone (always UTC+7 date-only)', () => {
    // 2026-12-17T17:30:00Z is 2026-12-18 00:30 WIB → the WIB date is the 18th.
    const d = wibToday(new Date('2026-12-17T17:30:00Z'))
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 11, 18])
  })

  it('a level is uncovered when no active coach leads it (assistants never cover one)', () => {
    const cs = [
      coach('a', 'A', { level_ids: ['swift'] }),
      coach('b', 'B', { level_ids: ['c1'], status: 'leave', position: 'head_coach',
        certifications: [{ id: 'x', name: 'P3K', valid_until: '2027-01-30' }] }),
      coach('v', 'V', { position: 'assistant', assisted_level_ids: ['sirius'] }),
    ]
    const k = kpis(cs, [], levels, () => ({ hours: [], total: 3, sessions: [] }), today)
    expect(k.uncovered.map((l) => l.name)).toEqual(['Canopus 1', 'Sirius'])
    expect([k.active, k.heads, k.assistants, k.hours]).toEqual([2, 1, 1, 6])
    expect(k.ratio).toBe('—')
  })

  it('perlu diperpanjang combines coach certificates and pegawai documents expiring within 90 days WIB', () => {
    const cs = [coach('a', 'A', { certifications: [{ id: 'c', name: 'X', valid_until: '2027-03-01' }] })]
    const staff = [
      staffMember('s1', 'Rina', { documents: [{ id: 'd', name: 'Kontrak', valid_until: '2027-01-01' }] }),
      staffMember('s2', 'Budi', { documents: [{ id: 'd2', name: 'Kontrak', valid_until: '2028-01-01' }] }),
    ]
    const k = kpis(cs, staff, levels, () => ({ hours: [], total: 0, sessions: [] }), today)
    expect(k.expiring.sort()).toEqual(['A', 'Rina'].sort())
  })

  it('pegawai KPI counts staff and those without a linked account', () => {
    const staff = [staffMember('s1', 'Rina', { account: { user_id: 'u1', email: 'r@x', account_status: 'active', role_names: ['Admin'], deleted: false } }), staffMember('s2', 'Budi')]
    const k = kpis([], staff, levels, () => ({ hours: [], total: 0, sessions: [] }), today)
    expect(k.staffCount).toBe(2)
    expect(k.staffNoAccount).toBe(1)
  })

  it('a staff whose linked account was soft-deleted counts as "tanpa akun aplikasi"', () => {
    const staff = [
      staffMember('s1', 'Rina', { account: { user_id: 'u1', email: 'r@x', account_status: 'active', role_names: ['Admin'], deleted: true } }),
      staffMember('s2', 'Budi'),
    ]
    const k = kpis([], staff, levels, () => ({ hours: [], total: 0, sessions: [] }), today)
    expect(k.staffNoAccount).toBe(2)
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
let staffList: Staff[] = []
let patches: { id: string; body: Record<string, unknown> }[] = []
let staffPatches: { id: string; body: Record<string, unknown> }[] = []
let posts: Record<string, unknown>[] = []
let staffPosts: Record<string, unknown>[] = []
let orders: unknown[] = []
let deletes: string[] = []
let staffDeletes: string[] = []
let createReply: Record<string, unknown> = {}
let staffCreateReply: Record<string, unknown> = {}
let staffPatchReply: Record<string, unknown> = {}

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
  staffPatches = []
  posts = []
  staffPosts = []
  orders = []
  deletes = []
  staffDeletes = []
  coaches = [
    coach('hc', 'Rina Head', { position: 'head_coach', level_ids: ['sirius'], program_ids: ['weekend'], is_public: true, public_order: 1,
      specialization: 'Speed Slalom', phone: '081200001111', account_status: 'pending', experience: '8 tahun melatih', bio: 'Pembina atlet Pro',
      certifications: [{ id: 'c1', name: 'Lisensi pelatih', valid_until: '2099-12-31' }] }),
    coach('b', 'Budi Coach', { level_ids: ['swift'], program_ids: ['weekday'], is_public: true, public_order: 2 }),
    coach('as', 'Sari Asisten', { position: 'assistant', status: 'leave' }),
  ]
  staffList = [
    staffMember('rina-adm', 'Rina Admin', { job: 'admin_ops', duties: 'Pendaftaran & buku kas', work_hours: 'Sen–Sab · 09.00–17.00', phone: '081300002222',
      account: { user_id: 'u-rina', email: 'rina@x.com', account_status: 'pending', role_names: ['Admin operasional'], deleted: false } }),
    staffMember('bersih', 'Petugas Kebersihan', { job: 'cleaning', duties: 'Kebersihan area latihan', work_hours: 'Sen–Sab · 07.00–12.00' }),
  ]
  createReply = { coach: coach('new', 'Coach Baru'), invite_sent: false, invite_link: 'https://x/accept-invitation?token=abc' }
  staffCreateReply = staffMember('new-staff', 'Pegawai Baru')
  staffPatchReply = staffList[0]
  server.use(
    ...ROOTS.flatMap((root) => [
      http.get(`${root}/training/coach-profiles`, () => HttpResponse.json({ data: coaches, message: 'ok' })),
      http.get(`${root}/training/staff`, () => HttpResponse.json({ data: staffList, message: 'ok' })),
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
      http.patch(`${root}/training/staff/:id`, async ({ request, params }) => {
        staffPatches.push({ id: String(params.id), body: (await request.json()) as Record<string, unknown> })
        return HttpResponse.json({ data: staffPatchReply, message: 'ok' })
      }),
      http.post(`${root}/training/staff`, async ({ request }) => {
        staffPosts.push((await request.json()) as Record<string, unknown>)
        return HttpResponse.json({ data: staffCreateReply, message: 'ok' }, { status: 201 })
      }),
      http.delete(`${root}/training/staff/:id`, ({ params }) => {
        staffDeletes.push(String(params.id))
        return HttpResponse.json({ data: { deleted: true }, message: 'ok' })
      }),
    ]),
  )
})

const list = () => screen.getByRole('region', { name: 'Daftar coach dan pegawai' })

describe('CoachesPage', () => {
  it('shows the KPIs, the combined list, and defaults to the first coach', async () => {
    login(MANAGE)
    renderPage()
    const card = await screen.findByRole('article', { name: 'Rina Head' })
    expect(within(card).getByText('Speed Slalom', { selector: '.cm-profile__spec' })).toBeInTheDocument()
    const kpi = screen.getByRole('region', { name: 'Ringkasan' })
    expect(within(kpi).getByText('Coach aktif')).toBeInTheDocument()
    expect(within(kpi).getByText('Pegawai')).toBeInTheDocument()
    const staffKpi = within(kpi).getByText('Pegawai').closest('.cm-kpi')!
    expect(within(staffKpi as HTMLElement).getByText('2')).toBeInTheDocument() // Pegawai count
    expect(within(list()).getByRole('button', { name: /Rina Admin/ })).toBeInTheDocument()
    expect(within(list()).getByRole('button', { name: /Petugas Kebersihan/ })).toBeInTheDocument()
  })

  it('filters Semua / Coach / Pegawai with exact counts', async () => {
    login(MANAGE)
    renderPage()
    await screen.findByRole('article', { name: 'Rina Head' })
    const group = within(screen.getByRole('group', { name: 'Saring daftar' }))
    expect(group.getByRole('button', { name: /Semua/ })).toHaveTextContent('5')
    expect(group.getByRole('button', { name: /^Coach/ })).toHaveTextContent('3')
    expect(group.getByRole('button', { name: /Pegawai/ })).toHaveTextContent('2')

    await userEvent.click(group.getByRole('button', { name: /Pegawai/ }))
    expect(within(list()).getByRole('button', { name: /Rina Admin/ })).toBeInTheDocument()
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

  it('an assistant edits LEVEL YANG DIDAMPINGI, not LEVEL YANG DIPEGANG', async () => {
    login(MANAGE)
    renderPage()
    await userEvent.click(await within(list()).findByRole('button', { name: /Sari Asisten/ }))
    const card = screen.getByRole('article', { name: 'Sari Asisten' })
    expect(within(card).getByText('LEVEL YANG DIDAMPINGI')).toBeInTheDocument()
    expect(within(card).getByText(/Asisten mendampingi coach utama/)).toBeInTheDocument()
    await userEvent.click(within(card).getByRole('button', { name: '+ Sirius' }))
    await waitFor(() => expect(patches).toEqual([{ id: 'as', body: { assisted_level_ids: ['sirius'] } }]))
  })

  it('a coach who leads a level cannot be deleted, only switched off', async () => {
    login(MANAGE)
    renderPage()
    await userEvent.click(await within(list()).findByRole('button', { name: /Budi Coach/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Hapus atau nonaktifkan' }))
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Budi Coach masih memegang Swift')
    expect(alert).not.toHaveTextContent('slip honor')
    expect(within(alert).queryByRole('button', { name: 'Ya, hapus' })).toBeNull()
    await userEvent.click(within(alert).getByRole('button', { name: 'Nonaktifkan' }))
    await waitFor(() => expect(patches).toEqual([{ id: 'b', body: { status: 'inactive' } }]))
  })

  it('a pegawai can always be deleted (deactivate/delete box, no level lock)', async () => {
    login(MANAGE)
    renderPage()
    await userEvent.click(await within(list()).findByRole('button', { name: /Petugas Kebersihan/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Hapus atau nonaktifkan' }))
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Hapus Petugas Kebersihan permanen? Data dan dokumennya ikut terhapus.')
    expect(alert).not.toHaveTextContent('slip honor')
    await userEvent.click(within(alert).getByRole('button', { name: 'Ya, hapus' }))
    await waitFor(() => expect(staffDeletes).toEqual(['bersih']))
    await waitFor(() => expect(within(list()).queryByRole('button', { name: /Petugas Kebersihan/ })).toBeNull())
  })

  it('pegawai detail shows TUGAS, JAM KERJA, DOKUMEN, CATATAN and the linked-account card', async () => {
    login(MANAGE)
    renderPage()
    await userEvent.click(await within(list()).findByRole('button', { name: /Rina Admin/ }))
    const card = screen.getByRole('article', { name: 'Rina Admin' })
    expect(within(card).getByText('TUGAS')).toBeInTheDocument()
    expect(within(card).getAllByText('Pendaftaran & buku kas').length).toBeGreaterThanOrEqual(2)
    expect(within(card).getByText('JAM KERJA')).toBeInTheDocument()
    expect(within(card).getByText('Tanpa absen masuk/pulang.')).toBeInTheDocument()
    expect(within(card).getByText('DOKUMEN')).toBeInTheDocument()
    expect(within(card).getByText('CATATAN')).toBeInTheDocument()
    expect(within(card).getByText('Akun manajemen: Admin operasional')).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: /Atur di Pengguna & akses/ })).toHaveAttribute('href', '/users')
  })

  it('pegawai without an account shows "Tanpa akun aplikasi" and no link', async () => {
    login(MANAGE)
    renderPage()
    await userEvent.click(await within(list()).findByRole('button', { name: /Petugas Kebersihan/ }))
    const card = screen.getByRole('article', { name: 'Petugas Kebersihan' })
    expect(within(card).getByText('Tanpa akun aplikasi')).toBeInTheDocument()
    expect(within(card).queryByRole('link', { name: /Atur di Pengguna & akses/ })).toBeNull()
  })

  it('coach account card reads "Akun aplikasi: Head coach" with a link', async () => {
    login(MANAGE)
    renderPage()
    const card = await screen.findByRole('article', { name: 'Rina Head' })
    expect(within(card).getByText('Akun aplikasi: Head coach')).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: /Atur di Pengguna & akses/ })).toHaveAttribute('href', '/users')
  })

  it('phone numbers are grouped 4-4-rest, and a pending invitation is flagged in the meta line', async () => {
    login(MANAGE)
    renderPage()
    const card = await screen.findByRole('article', { name: 'Rina Head' })
    expect(within(card).getByText(/0812 0000 1111/)).toBeInTheDocument()
    expect(within(card).getByText(/undangan belum diterima/)).toBeInTheDocument()

    await userEvent.click(await within(list()).findByRole('button', { name: /Rina Admin/ }))
    const staffCard = screen.getByRole('article', { name: 'Rina Admin' })
    expect(within(staffCard).getByText(/0813 0000 2222/)).toBeInTheDocument()
    expect(within(staffCard).getByText(/undangan belum diterima/)).toBeInTheDocument()
  })

  it('a linked pegawai account with no role shown as "Akun aplikasi: belum ada peran"', async () => {
    staffList = [...staffList, staffMember('no-role', 'Tanpa Peran', {
      account: { user_id: 'u-nr', email: 'nr@x.com', account_status: 'active', role_names: [], deleted: false },
    })]
    login(MANAGE)
    renderPage()
    await userEvent.click(await within(list()).findByRole('button', { name: /Tanpa Peran/ }))
    const card = screen.getByRole('article', { name: 'Tanpa Peran' })
    expect(within(card).getByText('Akun aplikasi: belum ada peran')).toBeInTheDocument()
    expect(within(card).getByText('Akun ini belum diberi peran. Atur perannya di Pengguna & akses.')).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: /Atur di Pengguna & akses/ })).toHaveAttribute('href', '/users')
  })

  it('the page eyebrow never shows the design\'s sample-data or unbuilt-Kontrak markers', async () => {
    login(MANAGE)
    renderPage()
    await screen.findByRole('article', { name: 'Rina Head' })
    expect(screen.getByText('PROFIL · PENUGASAN · DOKUMEN')).toBeInTheDocument()
    expect(screen.queryByText(/DATA CONTOH/)).toBeNull()
    expect(screen.queryByText(/^PROFIL · KONTRAK/)).toBeNull()
  })

  it('deleting a coach who holds no level says the account stays, minus the coach role', async () => {
    login(MANAGE)
    renderPage()
    await userEvent.click(await within(list()).findByRole('button', { name: /Sari Asisten/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Hapus atau nonaktifkan' }))
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Hapus profil coach Sari Asisten? Akunnya tetap ada, hanya tidak lagi menjadi coach.')
    expect(within(alert).getByRole('button', { name: 'Ya, hapus' })).toBeInTheDocument()
  })

  it('a coach with a soft-deleted account: badge, account card, and the landing switch disabled', async () => {
    // 'hc' is also account_status 'pending' (set in beforeEach): once the account is
    // deleted the pending-invite note/actions must disappear, only AKUN DIHAPUS remains.
    coaches = coaches.map((c) => (c.id === 'hc' ? { ...c, account_deleted: true } : c))
    login(MANAGE)
    renderPage()
    const row = await within(list()).findByRole('button', { name: /Rina Head/ })
    expect(within(row).getByText('AKUN DIHAPUS')).toBeInTheDocument()
    const card = screen.getByRole('article', { name: 'Rina Head' })
    expect(within(card).getByText('AKUN DIHAPUS')).toBeInTheDocument()
    expect(within(card).queryByText(/undangan belum diterima/)).toBeNull()
    expect(within(card).getByText('Akun sudah dihapus')).toBeInTheDocument()
    expect(within(card).getByText('Akun login orang ini sudah dihapus di Pengguna & akses. Data di halaman ini tetap tersimpan.')).toBeInTheDocument()
    expect(within(card).queryByRole('link', { name: /Atur di Pengguna & akses/ })).toBeNull()
    const toggle = within(card).getByRole('switch', { name: 'Tampilkan di landing page' })
    expect(toggle).toBeDisabled()
    expect(toggle).toHaveAttribute('title', 'Akun sudah dihapus')
  })

  it('maps a 409 COACH_ACCOUNT_DELETED from the public toggle to an Indonesian alert', async () => {
    // Race: client still thinks the account is live, server has meanwhile
    // deleted it and rejects turning the coach public again.
    login(MANAGE)
    server.use(
      ...ROOTS.map((root) =>
        http.patch(`${root}/training/coach-profiles/:id`, () =>
          HttpResponse.json(
            { error: { code: 'COACH_ACCOUNT_DELETED', message: 'Akun coach ini sudah dihapus, tidak bisa ditampilkan di halaman publik.', details: [], request_id: 'x' } },
            { status: 409 },
          )),
      ),
    )
    renderPage()
    await userEvent.click(await within(list()).findByRole('button', { name: /Budi Coach/ }))
    const card = screen.getByRole('article', { name: 'Budi Coach' })
    await userEvent.click(within(card).getByRole('switch', { name: 'Tampilkan di landing page' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Akun coach ini sudah dihapus, tidak bisa ditampilkan di halaman publik.')
  })

  it('a pegawai with a soft-deleted linked account: badge and account card, no link', async () => {
    staffList = staffList.map((s) => (s.id === 'rina-adm' ? { ...s, account: { ...s.account!, deleted: true } } : s))
    login(MANAGE)
    renderPage()
    await userEvent.click(await within(list()).findByRole('button', { name: /Rina Admin/ }))
    const card = screen.getByRole('article', { name: 'Rina Admin' })
    expect(within(card).getByText('AKUN DIHAPUS')).toBeInTheDocument()
    expect(within(card).getByText('Akun sudah dihapus')).toBeInTheDocument()
    expect(within(card).queryByRole('link', { name: /Atur di Pengguna & akses/ })).toBeNull()
  })

  it('editing another field does not resend a stale account_email of a soft-deleted account', async () => {
    staffList = staffList.map((s) => (s.id === 'rina-adm' ? { ...s, account: { ...s.account!, deleted: true } } : s))
    login(MANAGE)
    renderPage()
    await userEvent.click(await within(list()).findByRole('button', { name: /Rina Admin/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Ubah profil' }))
    const form = screen.getByRole('article', { name: 'Ubah profil' })
    const spec = within(form).getByLabelText('Tugas')
    await userEvent.clear(spec)
    await userEvent.type(spec, 'Tugas baru')
    await userEvent.click(within(form).getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(staffPatches).toHaveLength(1))
    expect(staffPatches[0].body).not.toHaveProperty('account_email')
    expect(staffPatches[0].body.duties).toBe('Tugas baru')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('changing the account email field sends the new value', async () => {
    login(MANAGE)
    renderPage()
    await userEvent.click(await within(list()).findByRole('button', { name: /Rina Admin/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Ubah profil' }))
    const form = screen.getByRole('article', { name: 'Ubah profil' })
    const email = within(form).getByLabelText('Email akun (opsional)')
    await userEvent.clear(email)
    await userEvent.type(email, 'baru@x.com')
    await userEvent.click(within(form).getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(staffPatches).toHaveLength(1))
    expect(staffPatches[0].body.account_email).toBe('baru@x.com')
  })

  it('clearing the account email field unlinks it with an empty string', async () => {
    login(MANAGE)
    renderPage()
    await userEvent.click(await within(list()).findByRole('button', { name: /Rina Admin/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Ubah profil' }))
    const form = screen.getByRole('article', { name: 'Ubah profil' })
    const email = within(form).getByLabelText('Email akun (opsional)')
    await userEvent.clear(email)
    await userEvent.click(within(form).getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(staffPatches).toHaveLength(1))
    expect(staffPatches[0].body.account_email).toBe('')
  })

  it('Kinerja is a static placeholder; Kontrak & honor is now the live payroll card', async () => {
    login(MANAGE)
    renderPage()
    const card = await screen.findByRole('article', { name: 'Rina Head' })
    expect(within(card).getByText('Muncul setelah absensi & penilaian berjalan.')).toBeInTheDocument()
    // MANAGE (training.*) does not include payroll.read, and this login is
    // not the person themselves: the Kontrak & honor card is hidden, not a
    // placeholder (honor-tahap1.md: "visible with payroll.read or self").
    expect(within(card).queryByText('Kontrak & honor')).not.toBeInTheDocument()
    expect(screen.queryByText(/Honor & gaji Desember/)).toBeNull()
  })

  it('adding a pegawai sends the staff payload exactly, with an optional account email', async () => {
    login(MANAGE)
    renderPage()
    await screen.findByRole('article', { name: 'Rina Head' })
    await userEvent.click(screen.getByRole('button', { name: /Tambah orang/ }))
    const form = screen.getByRole('article', { name: 'Orang baru' })
    await userEvent.selectOptions(within(form).getByLabelText('Kelompok'), 'staff')
    await userEvent.type(within(form).getByLabelText('Nama lengkap'), 'Pegawai Baru')
    await userEvent.selectOptions(within(form).getByLabelText('Jabatan'), 'social_media')
    await userEvent.type(within(form).getByLabelText('Tugas'), 'Konten Instagram')
    await userEvent.type(within(form).getByLabelText('Email akun (opsional)'), 'akun@x.com')
    await userEvent.click(within(form).getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(staffPosts).toHaveLength(1))
    expect(staffPosts[0]).toMatchObject({
      name: 'Pegawai Baru', job: 'social_media', status: 'active', duties: 'Konten Instagram', account_email: 'akun@x.com',
    })
  })

  it('rejects an invalid account email client-side before submitting', async () => {
    login(MANAGE)
    renderPage()
    await screen.findByRole('article', { name: 'Rina Head' })
    await userEvent.click(screen.getByRole('button', { name: /Tambah orang/ }))
    const form = screen.getByRole('article', { name: 'Orang baru' })
    await userEvent.selectOptions(within(form).getByLabelText('Kelompok'), 'staff')
    await userEvent.type(within(form).getByLabelText('Nama lengkap'), 'X')
    await userEvent.type(within(form).getByLabelText('Email akun (opsional)'), 'bukan-email')
    await userEvent.click(within(form).getByRole('button', { name: 'Simpan' }))
    expect(within(form).getByText('Format email tidak valid')).toBeInTheDocument()
    expect(staffPosts).toHaveLength(0)
  })

  it('shows the helper text explaining a new email gets an account and an invitation', async () => {
    login(MANAGE)
    renderPage()
    await screen.findByRole('article', { name: 'Rina Head' })
    await userEvent.click(screen.getByRole('button', { name: /Tambah orang/ }))
    const form = screen.getByRole('article', { name: 'Orang baru' })
    await userEvent.selectOptions(within(form).getByLabelText('Kelompok'), 'staff')
    expect(
      within(form).getByText(
        'Isi email bila pegawai perlu masuk aplikasi. Jika belum punya akun, akun dibuat dan undangan dikirim ke email ini. Kontrak dan gaji diatur nanti di Honor & gaji.',
      ),
    ).toBeInTheDocument()
  })

  it('adding a pegawai with a brand-new email shows the sent-invite banner', async () => {
    staffCreateReply = { ...staffMember('new-staff', 'Pegawai Baru'), invite_sent: true, invite_link: null }
    login(MANAGE)
    renderPage()
    await screen.findByRole('article', { name: 'Rina Head' })
    await userEvent.click(screen.getByRole('button', { name: /Tambah orang/ }))
    const form = screen.getByRole('article', { name: 'Orang baru' })
    await userEvent.selectOptions(within(form).getByLabelText('Kelompok'), 'staff')
    await userEvent.type(within(form).getByLabelText('Nama lengkap'), 'Pegawai Baru')
    await userEvent.type(within(form).getByLabelText('Email akun (opsional)'), 'baru@x.com')
    await userEvent.click(within(form).getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(staffPosts).toHaveLength(1))
    expect(await screen.findByRole('status')).toHaveTextContent('Undangan login sudah dikirim ke email Pegawai Baru.')
  })

  it('adding a pegawai whose invite mail failed shows the copyable link banner', async () => {
    staffCreateReply = {
      ...staffMember('new-staff', 'Pegawai Baru'),
      invite_sent: false,
      invite_link: 'https://x/accept-invitation?token=staff',
    }
    login(MANAGE)
    renderPage()
    await screen.findByRole('article', { name: 'Rina Head' })
    await userEvent.click(screen.getByRole('button', { name: /Tambah orang/ }))
    const form = screen.getByRole('article', { name: 'Orang baru' })
    await userEvent.selectOptions(within(form).getByLabelText('Kelompok'), 'staff')
    await userEvent.type(within(form).getByLabelText('Nama lengkap'), 'Pegawai Baru')
    await userEvent.type(within(form).getByLabelText('Email akun (opsional)'), 'baru@x.com')
    await userEvent.click(within(form).getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(staffPosts).toHaveLength(1))
    expect(await screen.findByLabelText('Tautan undangan')).toHaveValue('https://x/accept-invitation?token=staff')
  })

  it('an existing linked account shows no invite banner (backend sends invite_sent: null)', async () => {
    // Real backend shape (training/staff.py): invite_sent/invite_link are null when no invitation was made.
    staffCreateReply = { ...staffMember('new-staff', 'Pegawai Baru'), invite_sent: null, invite_link: null }
    login(MANAGE)
    renderPage()
    await screen.findByRole('article', { name: 'Rina Head' })
    await userEvent.click(screen.getByRole('button', { name: /Tambah orang/ }))
    const form = screen.getByRole('article', { name: 'Orang baru' })
    await userEvent.selectOptions(within(form).getByLabelText('Kelompok'), 'staff')
    await userEvent.type(within(form).getByLabelText('Nama lengkap'), 'Pegawai Baru')
    await userEvent.type(within(form).getByLabelText('Email akun (opsional)'), 'sudah-ada@x.com')
    await userEvent.click(within(form).getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(staffPosts).toHaveLength(1))
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('adding a coach needs an email, and shows the invite link when no mail was sent', async () => {
    login(MANAGE)
    renderPage()
    await screen.findByRole('article', { name: 'Rina Head' })
    await userEvent.click(screen.getByRole('button', { name: /Tambah orang/ }))
    const form = screen.getByRole('article', { name: 'Orang baru' })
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

  it('a reader sees everyone but cannot change them', async () => {
    login(['training.read'])
    renderPage()
    const card = await screen.findByRole('article', { name: 'Rina Head' })
    expect(screen.queryByRole('button', { name: /Tambah orang/ })).toBeNull()
    expect(within(card).queryByRole('button', { name: 'Ubah profil' })).toBeNull()
    expect(within(card).getByRole('button', { name: '✓ Sirius' })).toBeDisabled()
  })
})
