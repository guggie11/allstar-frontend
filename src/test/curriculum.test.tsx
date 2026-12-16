import { describe, it, expect, beforeEach } from 'vitest'
import * as Lucide from 'lucide-react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { useAuthStore } from '@/features/auth/store'
import { CurriculumCategoriesPage } from '@/pages/curriculum'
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
      <CurriculumCategoriesPage />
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

describe('CurriculumCategoriesPage', () => {
  it('lists categories with their subcategories, measurement and required flag', async () => {
    login(['curriculum.read'])
    renderPage()
    const teknik = await screen.findByRole('region', { name: 'Teknik' })
    expect(within(teknik).getByText('Pengereman')).toBeInTheDocument()
    expect(within(teknik).getByText('Skala 1–5')).toBeInTheDocument()
    expect(within(teknik).getByText('Tidak wajib')).toBeInTheDocument()
    expect(screen.getByText(/2 kategori · 2 subkategori/)).toBeInTheDocument()
  })

  it('shows no editing controls to a coach who may only read', async () => {
    login(['curriculum.read'])
    renderPage()
    await screen.findByRole('region', { name: 'Teknik' })
    for (const name of [/^Kategori$/, /Ubah /, /Atur urutan/, /Subkategori/]) {
      expect(screen.queryByRole('button', { name })).toBeNull()
    }
  })

  it('refuses to delete a category that still has subcategories', async () => {
    login(['curriculum.read', 'curriculum.update', 'curriculum.delete'])
    renderPage()
    await screen.findByRole('region', { name: 'Teknik' })
    await userEvent.click(screen.getByRole('button', { name: 'Ubah Teknik' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/masih berisi 2 subkategori/)).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: /Hapus kategori/ })).toBeNull()
  })

  it('hides delete from someone without the delete permission', async () => {
    login(['curriculum.read', 'curriculum.update'])
    renderPage()
    await screen.findByRole('region', { name: 'Teknik' })
    await userEvent.click(screen.getByRole('button', { name: 'Ubah Kosong' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).queryByRole('button', { name: /Hapus/ })).toBeNull()
  })

  it('moving a subcategory down rewrites the order of its list', async () => {
    login(['curriculum.read', 'curriculum.update'])
    renderPage()
    await screen.findByRole('region', { name: 'Teknik' })
    expect(screen.queryByRole('button', { name: 'Turunkan Pengereman' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Atur urutan' }))
    await userEvent.click(screen.getByRole('button', { name: 'Turunkan Pengereman' }))
    await waitFor(() =>
      expect(patches).toEqual([
        { id: 't2', body: { order_index: 0 } },
        { id: 't1', body: { order_index: 1 } },
      ]),
    )
  })

  it('switches a subcategory off from its dialog instead of deleting it', async () => {
    login(['curriculum.read', 'curriculum.update'])
    renderPage()
    await screen.findByRole('region', { name: 'Teknik' })
    await userEvent.click(screen.getByRole('button', { name: 'Ubah Mental' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByLabelText(/Aktif/))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(patches).toHaveLength(1))
    expect(patches[0]).toMatchObject({ id: 't2', body: { is_active: false, parent_id: 't' } })
  })

  it('a new subcategory starts from its category and is sent under it', async () => {
    login(['curriculum.read', 'curriculum.create'])
    renderPage()
    const teknik = await screen.findByRole('region', { name: 'Teknik' })
    await userEvent.click(within(teknik).getByRole('button', { name: /Subkategori/ }))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText('Kategori')).toHaveValue('t')
    await userEvent.type(within(dialog).getByLabelText('Nama'), 'Lompat cone')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Tambah' }))

    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({
      name: 'Lompat cone',
      parent_id: 't',
      default_measurement: 'rubric',
      default_required: true,
    })
  })

  it('shows the reason when the server refuses a delete', async () => {
    login(['curriculum.read', 'curriculum.update', 'curriculum.delete'])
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
    await screen.findByRole('region', { name: 'Teknik' })
    await userEvent.click(screen.getByRole('button', { name: 'Ubah Kosong' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Hapus kategori ini' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Ya, hapus' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('masih dipakai data lain')
  })

  it('editing a subcategory keeps its inherited colour and never sends an icon', async () => {
    login(['curriculum.read', 'curriculum.update'])
    renderPage()
    await screen.findByRole('region', { name: 'Teknik' })
    await userEvent.click(screen.getByRole('button', { name: 'Ubah Mental' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText('Warna')).toHaveValue('#0f766e')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(patches).toHaveLength(1))
    expect(patches[0].body.color).toBe('#0f766e')
    expect(patches[0].body).not.toHaveProperty('icon')
  })

  it('editing a category sends its icon and status but no parent', async () => {
    login(['curriculum.read', 'curriculum.update'])
    renderPage()
    await screen.findByRole('region', { name: 'Teknik' })
    await userEvent.click(screen.getByRole('button', { name: 'Ubah Teknik' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(patches).toHaveLength(1))
    expect(patches[0].body).toMatchObject({ icon: 'Footprints', is_active: true })
    expect(patches[0].body).not.toHaveProperty('parent_id')
  })

  it('a server refusal is shown above the form, not under the name', async () => {
    login(['curriculum.read', 'curriculum.update'])
    server.use(
      ...BASES.map((base) =>
        http.patch(`${base}/:id`, () =>
          HttpResponse.json(
            { error: { code: 'VALIDATION_ERROR', message: 'Kategori induk tidak ditemukan' } },
            { status: 422 },
          ),
        ),
      ),
    )
    renderPage()
    await screen.findByRole('region', { name: 'Teknik' })
    await userEvent.click(screen.getByRole('button', { name: 'Ubah Mental' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }))
    const alert = await within(dialog).findByRole('alert')
    expect(alert).toHaveTextContent('Kategori induk tidak ditemukan')
    expect(alert.compareDocumentPosition(within(dialog).getByLabelText('Nama'))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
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
    await screen.findByRole('region', { name: 'Teknik' })
    const before = gets
    await userEvent.click(screen.getByRole('button', { name: 'Atur urutan' }))
    await userEvent.click(screen.getByRole('button', { name: 'Turunkan Pengereman' }))
    expect(await screen.findByText(/Urutan belum tersimpan semua/)).toBeInTheDocument()
    await waitFor(() => expect(gets).toBeGreaterThan(before))
  })
})
