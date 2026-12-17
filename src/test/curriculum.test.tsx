import { describe, it, expect, beforeEach } from 'vitest'
import * as Lucide from 'lucide-react'
import { render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { useAuthStore } from '@/features/auth/store'
import { KurikulumTab } from '@/pages/master-data/tabs'
import { CATEGORY_ICONS, measurementLabel, moved } from '@/pages/curriculum/model'
import type { CurriculumCategory, CurriculumCategoryNode } from '@/features/curriculum/queries'

const API = 'http://localhost:8000/api/v1/curriculum/categories'
const BASES = [API, 'http://localhost/api/v1/curriculum/categories']

function row(over: Partial<CurriculumCategory>): CurriculumCategory {
  return {
    id: 'x',
    parent_id: null,
    code: 'x',
    name: 'X',
    description: null,
    color: '#d8452a',
    icon: 'Footprints',
    default_measurement: 'rubric',
    default_required: true,
    order_index: 0,
    is_active: true,
    ...over,
  }
}

const tree: CurriculumCategoryNode[] = [
  {
    ...row({ id: 't', code: 'teknik', name: 'Teknik', color: '#0f766e' }),
    children: [
      row({ id: 't1', parent_id: 't', code: 'teknik-pengereman', name: 'Pengereman', order_index: 0 }),
      row({
        id: 't2', parent_id: 't', code: 'teknik-mental', name: 'Mental',
        default_measurement: 'scale', default_required: false, order_index: 1,
        color: null, icon: null,
      }),
    ],
  },
  { ...row({ id: 'k', code: 'kosong', name: 'Kosong', order_index: 1 }), children: [] },
]

let patches: { id: string; body: Record<string, unknown> }[] = []
let posts: Record<string, unknown>[] = []

function login(permissions: string[]) {
  useAuthStore.setState({
    user: { id: 'u', name: 'U', email: 'u@x', status: 'active', roles: [], permissions } as never,
    isAuthenticated: true,
  })
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <KurikulumTab />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  patches = []
  posts = []
  server.use(
    ...BASES.flatMap((base) => [
      http.get(base, () => HttpResponse.json({ data: tree, message: 'ok' })),
      http.post(base, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>
        posts.push(body)
        return HttpResponse.json({ data: row({ id: 'new', ...body }), message: 'ok' }, { status: 201 })
      }),
      http.patch(`${base}/:id`, async ({ request, params }) => {
        const body = (await request.json()) as Record<string, unknown>
        patches.push({ id: String(params.id), body })
        return HttpResponse.json({ data: row({ id: String(params.id) }), message: 'ok' })
      }),
    ]),
  )
})

describe('curriculum model', () => {
  it('labels every measurement in Indonesian', () => {
    expect(measurementLabel('scale')).toBe('Skala 1–5')
    expect(measurementLabel('rubric_count')).toBe('Rubrik + jumlah')
  })

  it('moves an item one step and refuses to go past either end', () => {
    expect(moved(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c'])
    expect(moved(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b'])
    expect(moved(['a', 'b'], 0, -1)).toBeNull()
    expect(moved(['a', 'b'], 1, 1)).toBeNull()
  })

  it.each(CATEGORY_ICONS)('offers only real icons: %s', (name) => {
    expect((Lucide as unknown as Record<string, unknown>)[name]).toBeDefined()
  })
})

describe('Kurikulum table', () => {
  const tableRow = (name: string) => screen.getByRole('row', { name: new RegExp(name) })

  it('lists categories and subcategories with measurement and required flag', async () => {
    login(['curriculum.read'])
    renderPage()
    await screen.findByText('Pengereman')
    // Same measurement as its category reads as inherited, like the design.
    expect(within(tableRow('Pengereman')).getByText('Ikuti kategori')).toBeInTheDocument()
    expect(within(tableRow('Mental')).getByText('Skala 1–5')).toBeInTheDocument()
    expect(within(tableRow('Mental')).getByRole('cell', { name: 'Tidak' })).toBeInTheDocument()
    expect(screen.getByText(/4 BARIS · 4 AKTIF · 0 NONAKTIF/)).toBeInTheDocument()
  })

  it('a reader gets no editing controls and a locked switch', async () => {
    login(['curriculum.read'])
    renderPage()
    await screen.findByText('Pengereman')
    for (const name of [/^Ubah /, /^Hapus /, /^Naikkan /, /^Tambah /, /^Kategori$/]) {
      expect(screen.queryByRole('button', { name })).toBeNull()
    }
    expect(screen.getByRole('switch', { name: /Mental/ })).toBeDisabled()
  })

  it('moving a subcategory down rewrites the order of its list', async () => {
    login(['curriculum.read', 'curriculum.update'])
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Turunkan Pengereman' }))
    await waitFor(() =>
      expect(patches).toEqual([
        { id: 't2', body: { order_index: 0 } },
        { id: 't1', body: { order_index: 1 } },
      ]),
    )
  })

  it('the switch turns a subcategory off', async () => {
    login(['curriculum.read', 'curriculum.update'])
    renderPage()
    await userEvent.click(await screen.findByRole('switch', { name: 'Mental aktif' }))
    await waitFor(() => expect(patches).toEqual([{ id: 't2', body: { is_active: false } }]))
  })

  it('a category with subcategories is switched off, never deleted', async () => {
    login(['curriculum.read', 'curriculum.update', 'curriculum.delete'])
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Hapus Teknik' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/masih punya 2 subkategori/)).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Hapus permanen' })).toBeNull()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Nonaktifkan' }))
    await waitFor(() => expect(patches).toEqual([{ id: 't', body: { is_active: false } }]))
  })

  it('an unused category is deleted after confirmation', async () => {
    login(['curriculum.read', 'curriculum.delete'])
    let deleted = ''
    server.use(
      ...BASES.map((base) =>
        http.delete(`${base}/:id`, ({ params }) => {
          deleted = String(params.id)
          return HttpResponse.json({ data: { deleted: true }, message: 'ok' })
        }),
      ),
    )
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Hapus Kosong' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Hapus permanen' }))
    await waitFor(() => expect(deleted).toBe('k'))
  })

  it('shows the server reason when a delete is refused', async () => {
    login(['curriculum.read', 'curriculum.delete'])
    server.use(
      ...BASES.map((base) =>
        http.delete(`${base}/:id`, () =>
          HttpResponse.json(
            { error: { code: 'CONFLICT', message: "'Kosong' masih dipakai data lain." } },
            { status: 409 },
          ),
        ),
      ),
    )
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Hapus Kosong' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Hapus permanen' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('masih dipakai data lain')
  })

  it('a new subcategory starts from its category and is sent under it', async () => {
    login(['curriculum.read', 'curriculum.create'])
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Tambah subkategori di Teknik' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText('Kategori')).toHaveValue('t')
    await userEvent.type(within(dialog).getByLabelText('Nama'), 'Lompat cone')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Tambah' }))
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({ name: 'Lompat cone', parent_id: 't', default_required: true })
  })

  it('editing a subcategory keeps its inherited colour and never sends an icon', async () => {
    login(['curriculum.read', 'curriculum.update'])
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Ubah Mental' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText('Warna')).toHaveValue('#0f766e')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(patches).toHaveLength(1))
    expect(patches[0].body.color).toBe('#0f766e')
    expect(patches[0].body).not.toHaveProperty('icon')
  })

  it('a reorder that fails midway says so and reloads the saved order', async () => {
    login(['curriculum.read', 'curriculum.update'])
    let calls = 0
    let gets = 0
    server.use(
      ...BASES.flatMap((base) => [
        http.get(base, () => {
          gets += 1
          return HttpResponse.json({ data: tree, message: 'ok' })
        }),
        http.patch(`${base}/:id`, () => {
          calls += 1
          return calls === 1
            ? HttpResponse.json({ data: row({}), message: 'ok' })
            : HttpResponse.json({ error: { message: 'Server sibuk.' } }, { status: 503 })
        }),
      ]),
    )
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Turunkan Pengereman' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Daftar dimuat ulang dari server')
    await waitFor(() => expect(gets).toBeGreaterThan(1))
  })
})
