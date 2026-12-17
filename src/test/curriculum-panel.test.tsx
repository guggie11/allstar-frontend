import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { useAuthStore } from '@/features/auth/store'
import { CurriculumPanel } from '@/pages/training/curriculum/CurriculumPanel'
import type { CurriculumCategoryNode, Material } from '@/features/curriculum/queries'

const ROOTS = ['http://localhost:8000/api/v1', 'http://localhost/api/v1']
const base = { description: null, is_active: true, used: 0 }

const cat = (id: string, name: string, color: string, icon: string, children: [string, string, string?][]) => ({
  id, parent_id: null, code: id, name, description: null, color, icon, default_measurement: 'rubric',
  default_required: true, order_index: 0, is_active: true,
  children: children.map(([cid, cname, measure], i) => ({
    id: cid, parent_id: id, code: cid, name: cname, description: null, color, icon,
    default_measurement: measure ?? 'rubric', default_required: true, order_index: i, is_active: true,
  })),
}) as CurriculumCategoryNode

const tree = [
  cat('teknik', 'Teknik', '#1b1c1e', 'Footprints', [['posisi', 'Posisi & keseimbangan'], ['belok', 'Belok & crossover'], ['transisi', 'Transisi']]),
  cat('fisik', 'Fisik', '#1f7d52', 'Zap', [['kekuatan', 'Kekuatan', 'numeric']]),
]
const tiers = [
  { ...base, id: 'pml', name: 'Pemula', color: null, order_index: 0 },
  { ...base, id: 'mng', name: 'Menengah', color: null, order_index: 1 },
  { ...base, id: 'mhr', name: 'Mahir', color: null, order_index: 2 },
]
const disciplines = [
  { ...base, id: 'speed', name: 'Speed Slalom', color: null, order_index: 0 },
  { ...base, id: 'classic', name: 'Classic Slalom', color: null, order_index: 1 },
]
const material = (id: string, name: string, sub: string, tier: string, extra: Partial<Material> = {}): Material => ({
  id, subcategory_id: sub, name, tier_id: tier, measurement: null, required: true, objective: null, steps: [],
  mistakes: [], rubric: [], risk: 'low', protective_gear: null, equipment: null, dose: null, video_url: null,
  order_index: 0, is_active: true, discipline_ids: [], prerequisite_ids: [], code: null, modality: null,
  age_group: null, safety_notes: null, sources: null, video_note: null, prerequisite_note: null, unlock_note: null,
  ...extra,
})
const references = [
  { id: 'r1', code: 'S1', author: 'World Skate', title: 'Inline Freestyle Rules', year: '2025', used_for: null, url: 'https://ws.example/rules' },
  { id: 'r2', code: 'S3', author: null, title: 'Buku pelatih', year: null, used_for: null, url: null },
]
let materials: Material[] = []

let patches: { id: string; body: Record<string, unknown> }[] = []
let posts: Record<string, unknown>[] = []

function login(permissions: string[]) {
  useAuthStore.setState({
    user: { id: 'u', name: 'U', email: 'u@x', status: 'active', roles: [], permissions } as never,
    isAuthenticated: true,
  })
}
const HEAD_COACH = ['curriculum.read', 'curriculum.create', 'curriculum.update', 'curriculum.delete', 'training.read']

function renderPanel() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <CurriculumPanel />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  patches = []
  posts = []
  materials = [
    material('ready', 'Posisi siap', 'posisi', 'pml'),
    material('ck', 'Crossover kanan', 'belok', 'mng', { discipline_ids: ['speed'], prerequisite_ids: ['ready'] }),
    material('cl', 'Crossover kiri', 'belok', 'mng', {
      discipline_ids: ['speed'], prerequisite_ids: ['ck'], is_active: false,
      objective: 'Menikung ke kiri.', steps: ['Masuk rendah', 'Kaki kanan menyilang'],
      mistakes: [{ mistake: 'Bahu berputar', cue: 'Bahu sejajar lintasan' }],
      rubric: ['Belum menyilang', 'Melambat', 'Stabil 1 putaran', 'Cepat 3 putaran'],
      risk: 'medium', protective_gear: 'Helm, lutut', equipment: 'Cone', dose: '15 mnt', video_url: 'https://v.example/x',
    }),
    material('core', 'Core strength', 'kekuatan', 'pml', { required: false }),
  ]
  server.use(
    ...ROOTS.flatMap((root) => [
      http.get(`${root}/curriculum/categories`, () => HttpResponse.json({ data: tree, message: 'ok' })),
      http.get(`${root}/curriculum/materials`, () => HttpResponse.json({ data: materials, message: 'ok' })),
      http.get(`${root}/curriculum/references`, () => HttpResponse.json({ data: references, message: 'ok' })),
      http.get(`${root}/training/tiers`, () => HttpResponse.json({ data: tiers, message: 'ok' })),
      http.get(`${root}/training/disciplines`, () => HttpResponse.json({ data: disciplines, message: 'ok' })),
      http.patch(`${root}/curriculum/materials/:id`, async ({ request, params }) => {
        patches.push({ id: String(params.id), body: (await request.json()) as Record<string, unknown> })
        return HttpResponse.json({ data: materials[0], message: 'ok' })
      }),
      http.post(`${root}/curriculum/materials`, async ({ request }) => {
        posts.push((await request.json()) as Record<string, unknown>)
        return HttpResponse.json({ data: { ...materials[0], id: 'new' }, message: 'ok' }, { status: 201 })
      }),
    ]),
  )
})

const tree$ = () => screen.getByRole('navigation', { name: 'Pohon kurikulum' })

describe('CurriculumPanel', () => {
  it('shows the design header and counts only active materials', async () => {
    login(HEAD_COACH)
    renderPanel()
    expect(await screen.findByText('KATEGORI → SUBKATEGORI → MATERI')).toBeInTheDocument()
    await waitFor(() =>
      expect([...document.querySelectorAll('.kp-counter')].map((e) => e.textContent)).toEqual([
        '3 materi aktif',
        '2 wajib naik level',
      ]),
    )
    // No approval step: no review counter, filter or legend.
    expect(screen.queryByText(/menunggu persetujuan/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Perlu review' })).toBeNull()
    expect(within(tree$()).queryByText('Menunggu review')).toBeNull()
  })

  it('opens on the first category and counts materials per category and subcategory', async () => {
    login(HEAD_COACH)
    renderPanel()
    const nav = await screen.findByRole('navigation', { name: 'Pohon kurikulum' })
    await within(nav).findByText('3 MATERI')
    expect(within(nav).getByText('1 MATERI')).toBeInTheDocument()
    expect(within(nav).getByRole('button', { name: /^Belok & crossover/ })).toHaveTextContent('2')
    // The first material is open, so its subcategory is expanded.
    expect(within(nav).getByRole('button', { name: /Posisi siap/ })).toBeInTheDocument()
  })

  it('a material shows its full card, and prerequisites link both ways', async () => {
    login(HEAD_COACH)
    renderPanel()
    await userEvent.click(await within(await screen.findByRole('navigation', { name: 'Pohon kurikulum' })).findByRole('button', { name: /^Belok & crossover/ }))
    await userEvent.click(within(tree$()).getByRole('button', { name: /Crossover kiri/ }))
    const card = screen.getByRole('article', { name: 'Crossover kiri' })
    expect(within(card).getByText('TEKNIK › BELOK & CROSSOVER')).toBeInTheDocument()
    expect(within(card).getByText('DRAFT')).toBeInTheDocument()
    expect(within(card).getByText('Speed Slalom')).toBeInTheDocument()
    expect(within(card).getByText('Rubrik')).toBeInTheDocument()
    expect(within(card).getByText('“Bahu sejajar lintasan”')).toBeInTheDocument()
    expect(within(card).getByText('Cepat 3 putaran')).toBeInTheDocument()
    expect(within(card).getByText('SEDANG')).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: 'Tautan video ↗' })).toHaveAttribute('href', 'https://v.example/x')

    await userEvent.click(within(card).getByRole('button', { name: 'Crossover kanan' }))
    const right = screen.getByRole('article', { name: 'Crossover kanan' })
    expect(within(right).getByRole('button', { name: 'Posisi siap' })).toBeInTheDocument()
    expect(within(right).getByRole('button', { name: 'Crossover kiri' })).toBeInTheDocument()
  })

  it('shows the workbook fields: code, modality, age, safety, video note, other readiness, sources', async () => {
    materials[0] = material('ready', 'Posisi siap', 'posisi', 'pml', {
      code: 'TK-01', modality: 'skates', age_group: '6–9', safety_notes: 'Mulai di permukaan rata.',
      video_note: 'Rekam dari samping', prerequisite_note: 'Mampu berhenti dengan andal', sources: 'S1; S3',
      unlock_note: 'Simulasi lomba',
      discipline_ids: ['classic', 'speed'],
    })
    login(HEAD_COACH)
    renderPanel()
    const card = await screen.findByRole('article', { name: 'Posisi siap' })
    expect(within(card).getByText('TK-01 · TEKNIK › POSISI & KESEIMBANGAN')).toBeInTheDocument()
    expect(within(card).getByText('Dengan inline skate')).toBeInTheDocument()
    expect(within(card).getByText('6–9 tahun')).toBeInTheDocument()
    expect(within(card).getByText('Mulai di permukaan rata.')).toBeInTheDocument()
    expect(within(card).getByText('Rekam dari samping')).toBeInTheDocument()
    expect(within(card).getByText('Mampu berhenti dengan andal')).toBeInTheDocument()
    // Leads to a material (Crossover kanan) and to something that is not one.
    expect(within(card).getByRole('button', { name: 'Crossover kanan' })).toBeInTheDocument()
    expect(within(card).getByText('Simulasi lomba')).toBeInTheDocument()
    expect(await within(card).findByRole('link', { name: /World Skate — Inline Freestyle Rules \(2025\)/ })).toHaveAttribute(
      'href', 'https://ws.example/rules',
    )
    expect(within(card).getByText('Buku pelatih')).toBeInTheDocument()
    // The tree row carries the code and discipline initials.
    expect(within(tree$()).getByRole('button', { name: /Posisi siap/ })).toHaveTextContent('TK-01 · PML · CS, SS')
  })

  it('a material without the workbook fields shows "Semua usia" and no safety box', async () => {
    login(HEAD_COACH)
    renderPanel()
    const card = await screen.findByRole('article', { name: 'Posisi siap' })
    expect(within(card).getByText('Semua usia')).toBeInTheDocument()
    expect(within(card).queryByText('CATATAN KESELAMATAN')).toBeNull()
    expect(within(card).queryByText('SUMBER')).toBeNull()
  })

  it('filters by discipline, level and draft status', async () => {
    login(HEAD_COACH)
    renderPanel()
    await screen.findByRole('navigation', { name: 'Pohon kurikulum' })
    const disc = screen.getByRole('group', { name: 'Disiplin' })
    await userEvent.click(await within(disc).findByRole('button', { name: 'Speed Slalom' }))
    expect(within(tree$()).getByRole('button', { name: /^Belok & crossover/ })).toHaveTextContent('2/2')
    expect(within(tree$()).queryByRole('button', { name: /Posisi siap/ })).toBeNull()

    await userEvent.click(within(disc).getByRole('button', { name: 'Semua' }))
    await userEvent.click(within(screen.getByRole('group', { name: 'Status' })).getByRole('button', { name: 'Belum aktif' }))
    expect(within(tree$()).getByRole('button', { name: /Crossover kiri/ })).toBeInTheDocument()
    expect(within(tree$()).queryByRole('button', { name: /Crossover kanan/ })).toBeNull()

    await userEvent.click(within(screen.getByRole('group', { name: 'Status' })).getByRole('button', { name: 'Semua' }))
    await userEvent.click(within(screen.getByRole('group', { name: 'Level' })).getByRole('button', { name: 'Pemula' }))
    expect(within(tree$()).getByRole('button', { name: /Core strength/ })).toBeInTheDocument()
    expect(within(tree$()).queryByRole('button', { name: /Crossover/ })).toBeNull()
  })

  it('the Head Coach activates a draft and flips "wajib naik level" in place', async () => {
    login(HEAD_COACH)
    renderPanel()
    await userEvent.click(await within(await screen.findByRole('navigation', { name: 'Pohon kurikulum' })).findByRole('button', { name: /^Belok & crossover/ }))
    await userEvent.click(within(tree$()).getByRole('button', { name: /Crossover kiri/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Aktifkan' }))
    await userEvent.click(screen.getByRole('switch', { name: 'Wajib naik level' }))
    await waitFor(() =>
      expect(patches).toEqual([
        { id: 'cl', body: { is_active: true } },
        { id: 'cl', body: { required: false } },
      ]),
    )
  })

  it('＋ on a subcategory adds a draft there with the card fields', async () => {
    login(HEAD_COACH)
    renderPanel()
    await userEvent.click(await screen.findByRole('button', { name: 'Tambah materi di Transisi' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText('Subkategori')).toHaveValue('transisi')
    await userEvent.type(within(dialog).getByLabelText('Nama materi'), 'Transisi depan ke belakang')
    // At Pemula a Menengah material cannot be a prerequisite.
    expect(within(dialog).getByLabelText('Level')).toHaveValue('pml')
    expect(within(dialog).queryByRole('checkbox', { name: 'Crossover kanan' })).toBeNull()
    await userEvent.selectOptions(within(dialog).getByLabelText('Level'), 'mng')
    expect(within(dialog).getByRole('checkbox', { name: 'Crossover kanan' })).toBeInTheDocument()
    await userEvent.type(within(dialog).getByLabelText('Langkah 1'), 'Putar pinggul')
    for (const [i, label] of ['Belum bisa', 'Dalam proses', 'Cukup baik', 'Mahir'].entries()) {
      await userEvent.type(within(dialog).getByLabelText(`Rubrik ${label}`), `r${i}`)
    }
    // Prerequisites offer the same tier or lower, never a higher one.
    expect(within(dialog).getByRole('checkbox', { name: 'Posisi siap' })).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Posisi siap' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Tambah' }))
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({
      name: 'Transisi depan ke belakang', subcategory_id: 'transisi', tier_id: 'mng', is_active: false,
      steps: ['Putar pinggul'], rubric: ['r0', 'r1', 'r2', 'r3'], prerequisite_ids: ['ready'], measurement: null,
    })
  })

  it('the dialog saves the workbook fields, and a long prerequisite list can be searched', async () => {
    materials = [
      ...materials,
      ...Array.from({ length: 12 }, (_, i) =>
        material(`m${i}`, `Materi tambahan ${i}`, 'posisi', 'pml', { code: `WU-${String(i + 10)}` }),
      ),
    ]
    login(HEAD_COACH)
    renderPanel()
    await userEvent.click(await screen.findByRole('button', { name: 'Tambah materi di Transisi' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Nama materi'), 'Materi baru')
    await userEvent.type(within(dialog).getByLabelText('Kode'), 'TK-99')
    await userEvent.selectOptions(within(dialog).getByLabelText('Modalitas'), 'no_skates')
    await userEvent.type(within(dialog).getByLabelText('Kelompok usia (kosong = semua)'), '16+')
    await userEvent.type(within(dialog).getByLabelText('Catatan keselamatan'), 'Awasi jarak')
    await userEvent.type(within(dialog).getByLabelText('Petunjuk video (bila belum ada tautan)'), 'Rekam depan')
    await userEvent.type(within(dialog).getByLabelText('Syarat lain (bukan materi)'), 'Lulus asesmen')
    await userEvent.type(within(dialog).getByLabelText('Sumber (kode referensi)'), 'S1')
    await userEvent.type(within(dialog).getByLabelText('Membuka (selain materi)'), 'Lomba')

    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'WU-10 · Materi tambahan 0' }))
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Cari prasyarat' }), 'wu-15')
    expect(within(dialog).getByRole('checkbox', { name: 'WU-15 · Materi tambahan 5' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('checkbox', { name: 'WU-11 · Materi tambahan 1' })).toBeNull()
    // A chosen prerequisite stays visible so it can be unticked.
    expect(within(dialog).getByRole('checkbox', { name: 'WU-10 · Materi tambahan 0' })).toBeChecked()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Tambah' }))
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({
      code: 'TK-99', modality: 'no_skates', age_group: '16+', safety_notes: 'Awasi jarak',
      video_note: 'Rekam depan', prerequisite_note: 'Lulus asesmen', sources: 'S1', unlock_note: 'Lomba', prerequisite_ids: ['m0'],
    })
  })

  it('a half-filled rubric is refused before the server sees it', async () => {
    login(HEAD_COACH)
    renderPanel()
    await userEvent.click(await screen.findByRole('button', { name: 'Tambah materi di Transisi' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Nama materi'), 'X')
    await userEvent.type(within(dialog).getByLabelText('Rubrik Mahir'), 'hanya satu')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Tambah' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('keempatnya')
    expect(posts).toHaveLength(0)
  })

  it('a reader sees the curriculum but cannot change it', async () => {
    login(['curriculum.read', 'training.read'])
    renderPanel()
    await screen.findByRole('navigation', { name: 'Pohon kurikulum' })
    await screen.findByRole('article')
    expect(screen.queryByRole('button', { name: /Tambah materi/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Ubah' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Atur kategori' })).toBeNull()
    expect(screen.getByRole('switch', { name: 'Wajib naik level' })).toBeDisabled()
  })

  it('categories are managed behind "Atur kategori"', async () => {
    login(HEAD_COACH)
    renderPanel()
    await userEvent.click(await screen.findByRole('button', { name: 'Atur kategori' }))
    expect(await screen.findByRole('table', { name: 'Kurikulum' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Pohon kurikulum' })).toBeNull()
  })
})
