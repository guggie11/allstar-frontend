import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { delay, http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { RolesPage } from '@/pages/roles'
import { columnFull, toggleColumn, toggleWithView } from '@/pages/roles/matrix'
import type { MatrixAction, MatrixCell, MatrixRow } from '@/pages/roles/matrix'
import { moduleCopy, orderRows } from '@/pages/roles/labels'

const ROOTS = ['http://localhost:8000/api/v1', 'http://localhost/api/v1']
const ACTIONS: MatrixAction[] = ['read', 'create', 'update', 'delete', 'approve']

const cell = (slug: string | null): MatrixCell => ({
  available: Boolean(slug), slug, id: slug ? `id-${slug}` : null, name: slug, is_dangerous: false, description: null,
})
function row(module: string, actions: MatrixAction[], extra: string[] = []): MatrixRow {
  const cells = Object.fromEntries(
    ACTIONS.map((a) => [a, cell(actions.includes(a) ? `${module}.${a}` : null)]),
  ) as Record<MatrixAction, MatrixCell>
  return { module, label: module, extra, cells }
}
const rows = [
  row('users', ['read', 'create', 'update', 'delete', 'approve'], ['users.assign_role']),
  row('training', ['read', 'create', 'update', 'delete']),
  row('dashboard', ['read']),
]

describe('matrix rules', () => {
  it('granting any action also grants view', () => {
    const next = toggleWithView(rows[1], new Set(), 'update')
    expect([...next].sort()).toEqual(['training.read', 'training.update'])
  })

  it('removing view clears the row but leaves extra permissions alone', () => {
    const held = new Set(['users.read', 'users.update', 'users.assign_role', 'training.read'])
    const next = toggleWithView(rows[0], held, 'read')
    expect([...next].sort()).toEqual(['training.read', 'users.assign_role'])
  })

  it('removing another action keeps view', () => {
    const next = toggleWithView(rows[1], new Set(['training.read', 'training.delete']), 'delete')
    expect([...next]).toEqual(['training.read'])
  })

  it('a column grants on every row that offers it, then takes it away', () => {
    const on = toggleColumn(rows, new Set(), 'create')
    expect([...on].sort()).toEqual(['training.create', 'training.read', 'users.create', 'users.read'])
    expect(columnFull(rows, on, 'create')).toBe(true)
    const off = toggleColumn(rows, on, 'create')
    expect([...off].sort()).toEqual(['training.read', 'users.read'])
  })

  it('names modules in Indonesian, club screens first, unknown modules kept', () => {
    expect(moduleCopy({ module: 'training', label: 'Training' }).label).toBe('Pelatihan')
    expect(moduleCopy({ module: 'brand_new', label: 'Brand New' })).toEqual({ label: 'Brand New', note: '' })
    expect(orderRows([row('zzz', ['read']), ...rows]).map((r) => r.module)).toEqual(['dashboard', 'training', 'users', 'zzz'])
  })
})

type RoleFixture = { id: string; name: string; slug: string; description: string | null; is_system: boolean; is_active: boolean; kind: string; user_count: number }
let roles: RoleFixture[] = []
let perms: Record<string, string[]> = {}
let puts: { roleId: string; ids: string[] }[] = []
let created: Record<string, unknown>[] = []
let duplicated: { id: string; body: unknown }[] = []
let failPut = false
let permGets: string[] = []
let deletes: string[] = []
let slowList = false
let listFails = false

const catalogue = rows.flatMap((r) => [...ACTIONS.map((a) => r.cells[a].slug).filter(Boolean), ...r.extra])
  .map((slug) => ({ id: `id-${slug}`, slug, name: slug, module: String(slug).split('.')[0], action: String(slug).split('.')[1] }))

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <RolesPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  roles = [
    { id: 'sa', name: 'Super Admin', slug: 'super-admin', description: 'Pemilik', is_system: true, is_active: true, kind: 'platform', user_count: 1 },
    { id: 'hc', name: 'Head Coach', slug: 'head-coach', description: 'Kurikulum', is_system: true, is_active: true, kind: 'built-in', user_count: 1 },
    { id: 'ad', name: 'Admin Keuangan', slug: 'admin-keuangan', description: null, is_system: false, is_active: true, kind: 'custom', user_count: 0 },
  ]
  perms = { sa: catalogue.map((p) => p.slug as string), hc: ['training.read', 'dashboard.read'], ad: [] }
  puts = []
  created = []
  duplicated = []
  failPut = false
  permGets = []
  deletes = []
  slowList = false
  listFails = false
  server.use(
    ...ROOTS.flatMap((root) => [
      http.get(`${root}/roles/`, async () => {
        // Snapshot first: a slow refetch must answer with the list as it was asked for.
        const snapshot = roles
        if (slowList) await delay(400)
        if (listFails) return HttpResponse.json({ error: { message: 'x' } }, { status: 500 })
        return HttpResponse.json({ data: snapshot, total: snapshot.length, page: 1, per_page: 100, message: 'OK' })
      }),
      http.get(`${root}/permissions/matrix`, () => HttpResponse.json({ data: { actions: ACTIONS, rows }, message: 'ok' })),
      http.get(`${root}/permissions/`, () => HttpResponse.json({ data: catalogue, message: 'ok' })),
      http.get(`${root}/users/`, () => HttpResponse.json({ data: [], total: 9, page: 1, per_page: 1, message: 'OK' })),
      http.get(`${root}/roles/:id/permissions`, ({ params }) => {
        permGets.push(String(params.id))
        return HttpResponse.json({ data: (perms[String(params.id)] ?? []).map((slug) => catalogue.find((c) => c.slug === slug)), message: 'ok' })
      }),
      http.delete(`${root}/roles/:id`, ({ params }) => {
        deletes.push(String(params.id))
        roles = roles.filter((r) => r.id !== String(params.id))
        return HttpResponse.json({ data: null, message: 'ok' })
      }),
      http.put(`${root}/roles/:id/permissions`, async ({ request, params }) => {
        if (failPut && params.id === 'ad') return HttpResponse.json({ error: { message: 'x' } }, { status: 500 })
        const body = (await request.json()) as { permission_ids: string[] }
        puts.push({ roleId: String(params.id), ids: body.permission_ids })
        perms[String(params.id)] = body.permission_ids.map((id) => id.replace(/^id-/, ''))
        return HttpResponse.json({ data: [], message: 'ok' })
      }),
      http.post(`${root}/roles/`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>
        created.push(body)
        const r = { id: 'new', name: String(body.name), slug: 'new', description: null, is_system: false, is_active: true, kind: 'custom', user_count: 0 }
        roles = [...roles, r]
        return HttpResponse.json({ data: r, message: 'ok' }, { status: 201 })
      }),
      http.post(`${root}/roles/:id/duplicate`, async ({ request, params }) => {
        duplicated.push({ id: String(params.id), body: await request.json() })
        const r = { id: 'dup', name: 'Salinan', slug: 'dup', description: null, is_system: false, is_active: true, kind: 'custom', user_count: 0 }
        roles = [...roles, r]
        return HttpResponse.json({ data: r, message: 'ok' }, { status: 201 })
      }),
    ]),
  )
})

const box = (name: string) => screen.findByRole('checkbox', { name })

describe('Role & izin page', () => {
  it('shows roles, counts and the matrix with Indonesian labels and dashes', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Role & izin' })).toBeInTheDocument()
    const list = screen.getByText('ROLE DI ALLSTAR').parentElement as HTMLElement
    expect(within(list).getAllByRole('button').map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false'])
    expect(await screen.findByText('9')).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Izin untuk role Super Admin' })).toBeInTheDocument()
    expect(screen.getByText('Pelatihan')).toBeInTheDocument()
    // Dashboard offers view only: four dashes on its row.
    const dash = screen.getByText('Ringkasan sesuai peran').closest('[role="row"]') as HTMLElement
    expect(within(dash).getAllByLabelText('Tidak berlaku')).toHaveLength(4)
  })

  it('locks the platform role', async () => {
    renderPage()
    // Wait until the role's permissions are in, so "disabled" is the lock and not the loading state.
    await waitFor(async () => expect(await box('ubah Pengguna')).toHaveAttribute('aria-checked', 'true'))
    expect(await box('ubah Pengguna')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'LIHAT' })).toBeDisabled()
    expect(screen.getByText('Bawaan · terkunci')).toBeInTheDocument()
    expect(screen.getByText('Super admin selalu punya akses penuh.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hapus role' })).not.toBeInTheDocument()
  })

  it('keeps edits per role, marks them, and saves every changed role at once', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: /Head Coach/ }))
    const save = screen.getByRole('button', { name: 'Simpan perubahan' })
    expect(save).toBeDisabled()

    await user.click(await box('ubah Pelatihan'))
    expect(await box('ubah Pelatihan')).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByText('Ada perubahan yang belum disimpan.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Admin Keuangan/ }))
    expect(screen.getByText('Ada perubahan yang belum disimpan di role lain.')).toBeInTheDocument()
    await user.click(await box('lihat Dashboard'))
    expect(screen.getAllByText('● BELUM DISIMPAN')).toHaveLength(2)

    await user.click(save)
    await waitFor(() => expect(puts).toHaveLength(2))
    const byRole = Object.fromEntries(puts.map((p) => [p.roleId, [...p.ids].sort()]))
    expect(byRole.hc).toEqual(['id-dashboard.read', 'id-training.read', 'id-training.update'])
    expect(byRole.ad).toEqual(['id-dashboard.read'])
    expect(await screen.findByText('Perubahan disimpan.')).toBeInTheDocument()
    expect(screen.queryByText('● BELUM DISIMPAN')).not.toBeInTheDocument()
  })

  it('keeps the edits of a role whose save failed and names it', async () => {
    const user = userEvent.setup()
    failPut = true
    renderPage()
    await user.click(await screen.findByRole('button', { name: /Admin Keuangan/ }))
    await user.click(await box('lihat Dashboard'))
    await user.click(screen.getByRole('button', { name: 'Simpan perubahan' }))
    expect(await screen.findByText(/Gagal menyimpan izin untuk Admin Keuangan/)).toBeInTheDocument()
    expect(await box('lihat Dashboard')).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByText('● BELUM DISIMPAN')).toBeInTheDocument()
  })

  it('Batalkan throws every draft away', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: /Head Coach/ }))
    await user.click(await box('hapus Pelatihan'))
    await user.click(screen.getByRole('button', { name: 'Batalkan' }))
    expect(await box('hapus Pelatihan')).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByRole('button', { name: 'Simpan perubahan' })).toBeDisabled()
  })

  it('a column header grants that action on every menu', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: /Admin Keuangan/ }))
    await screen.findByRole('table', { name: 'Izin untuk role Admin Keuangan' })
    await user.click(screen.getByRole('button', { name: 'BUAT' }))
    expect(await box('buat Pengguna')).toHaveAttribute('aria-checked', 'true')
    expect(await box('buat Pelatihan')).toHaveAttribute('aria-checked', 'true')
    expect(await box('lihat Pelatihan')).toHaveAttribute('aria-checked', 'true')
  })

  it('adds a role empty or as a copy, and validates the name', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Tambah role' }))
    await user.type(screen.getByLabelText('Nama role'), 'ab')
    await user.click(screen.getByRole('button', { name: 'Buat role' }))
    expect(screen.getByRole('alert')).toHaveTextContent('minimal 3 huruf')
    await user.clear(screen.getByLabelText('Nama role'))
    await user.type(screen.getByLabelText('Nama role'), 'head coach')
    await user.click(screen.getByRole('button', { name: 'Buat role' }))
    expect(screen.getByRole('alert')).toHaveTextContent('sudah ada')

    await user.clear(screen.getByLabelText('Nama role'))
    await user.type(screen.getByLabelText('Nama role'), 'Admin Pendaftaran')
    await user.selectOptions(screen.getByLabelText('Salin izin dari'), 'hc')
    await user.click(screen.getByRole('button', { name: 'Buat role' }))
    await waitFor(() => expect(duplicated).toEqual([{ id: 'hc', body: { name: 'Admin Pendaftaran' } }]))
    expect(created).toHaveLength(0)
    expect(await screen.findByRole('table', { name: 'Izin untuk role Salinan' })).toBeInTheDocument()
  })

  it('refuses to delete a role that still has users', async () => {
    const user = userEvent.setup()
    roles[2].user_count = 2
    renderPage()
    await user.click(await screen.findByRole('button', { name: /Admin Keuangan/ }))
    await user.click(screen.getByRole('button', { name: 'Hapus role' }))
    expect(screen.getByRole('button', { name: 'Pindahkan 2 pengguna dulu' })).toBeDisabled()
  })

  it('clears a failed-save message when moving to another role', async () => {
    const user = userEvent.setup()
    failPut = true
    renderPage()
    await user.click(await screen.findByRole('button', { name: /Admin Keuangan/ }))
    await user.click(await box('lihat Dashboard'))
    await user.click(screen.getByRole('button', { name: 'Simpan perubahan' }))
    expect(await screen.findByText(/Gagal menyimpan izin/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Head Coach/ }))
    expect(screen.queryByText(/Gagal menyimpan izin/)).not.toBeInTheDocument()
  })

  it('after deleting the open role, opens one that still exists', async () => {
    const user = userEvent.setup()
    // The API lists roles by name, so "Admin Keuangan" comes first.
    roles = [roles[2], roles[0], roles[1]]
    renderPage()
    await user.click(await screen.findByRole('button', { name: /Admin Keuangan/ }))
    await screen.findByRole('table', { name: 'Izin untuk role Admin Keuangan' })
    await user.click(screen.getByRole('button', { name: 'Hapus role' }))
    const before = permGets.length
    slowList = true
    await user.click(screen.getByRole('button', { name: 'Yakin hapus?' }))
    await waitFor(() => expect(deletes).toEqual(['ad']))
    expect(await screen.findByRole('table', { name: 'Izin untuk role Super Admin' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('button', { name: /Admin Keuangan/ })).not.toBeInTheDocument())
    expect(permGets.slice(before)).not.toContain('ad')
  })

  it('opens a role created from scratch straight away', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('table', { name: 'Izin untuk role Super Admin' })
    slowList = true
    await user.click(screen.getByRole('button', { name: 'Tambah role' }))
    await user.type(screen.getByLabelText('Nama role'), 'Admin Pendaftaran')
    await user.click(screen.getByRole('button', { name: 'Buat role' }))
    await waitFor(() => expect(created).toEqual([{ name: 'Admin Pendaftaran' }]))
    // Never falls back to another role's matrix while the list refetches.
    await waitFor(() => expect(screen.queryByRole('table', { name: 'Izin untuk role Super Admin' })).not.toBeInTheDocument())
    expect(await screen.findByRole('table', { name: 'Izin untuk role Admin Pendaftaran' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Admin Pendaftaran/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('never reopens a deleted role, even if the list fails to refresh', async () => {
    const user = userEvent.setup()
    roles = [roles[2], roles[0], roles[1]]
    renderPage()
    await user.click(await screen.findByRole('button', { name: /Admin Keuangan/ }))
    await screen.findByRole('table', { name: 'Izin untuk role Admin Keuangan' })
    await user.click(screen.getByRole('button', { name: 'Hapus role' }))
    listFails = true
    await user.click(screen.getByRole('button', { name: 'Yakin hapus?' }))
    await waitFor(() => expect(deletes).toEqual(['ad']))
    expect(await screen.findByRole('table', { name: 'Izin untuk role Super Admin' })).toBeInTheDocument()
  })
})
