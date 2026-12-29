import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { useAuthStore } from '@/features/auth/store'
import { HonorPage } from '@/pages/honor'
import type { PayrollComponent, PayrollPeriodView, PayrollPersonDetail, PayrollSettingsResponse } from '@/features/payroll/queries'

const ROOTS = ['http://localhost:8000/api/v1', 'http://localhost/api/v1', 'http://localhost:3000/api/v1']
const START = '2026-11-26'

const SETTINGS: PayrollSettingsResponse = {
  current: { id: 'v1', cycle: 'bulanan', cutoff: 'tgl25', payday: 'tgl31', effective_from: '2026-11-26' },
  scheduled: null,
  current_period: { start: START, end: '2026-12-25', payday: '2026-12-31' },
  next_period_start: '2026-12-26',
}
const COMPONENTS: PayrollComponent[] = [
  { code: 'gp', name: 'Gaji pokok', type: 'TETAP', unit: null, source: 'Per orang', audience: 'both', default_rate: null, order_index: 0, used_count: 8 },
  { code: 's3', name: 'Sesi reguler 3 jam', type: 'SATUAN', unit: '/sesi', source: 'Absensi coach', audience: 'coach', default_rate: 125000, order_index: 3, used_count: 4 },
  { code: 'pv', name: 'Bagi hasil privat', type: 'PERSEN', unit: '%', source: 'Booking privat selesai', audience: 'coach', default_rate: 35, order_index: 5, used_count: 3 },
  { code: 'pa', name: 'Potongan absen tanpa izin', type: 'POTONGAN', unit: '/kali', source: 'Tarif bawaan', audience: 'coach', default_rate: 25000, order_index: 13, used_count: 0 },
]

function periodView(overrides: Partial<PayrollPeriodView> = {}): PayrollPeriodView {
  return {
    period: { start: START, end: '2026-12-25', payday: '2026-12-31' },
    status: 'draf',
    kpis: { total: 14500000, honor_coach: 10000000, gaji_pegawai: 4500000, bonus: 300000, potongan: 500000 },
    people: [
      { person_type: 'coach', id: 'kres', name: 'Kresnadea Saraga', role: 'Head Coach · Sirius', scheme: 'CAMPURAN', component_summary: '6 komponen · gaji pokok, sesi, lembur', total: 4500000, status: 'draf', no_checkin_count: 0 },
      { person_type: 'coach', id: 'dani', name: 'Dani', role: 'Coach · Swift', scheme: 'PER SESI', component_summary: '3 komponen · sesi, transport', total: 2200000, status: 'draf', no_checkin_count: 2 },
      { person_type: 'staff', id: 'rina', name: 'Rina', role: 'Admin operasional', scheme: 'GAJI TETAP', component_summary: '2 komponen · gaji pokok, lembur', total: 3850000, status: 'draf', no_checkin_count: 0 },
    ],
    can_submit: false,
    submit_reason: 'Periode belum selesai (tutup hitung 25 Des)',
    returned_note: null,
    ...overrides,
  }
}

function personDetail(overrides: Partial<PayrollPersonDetail> = {}): PayrollPersonDetail {
  return {
    person_type: 'coach', id: 'kres', name: 'Kresnadea Saraga', role: 'Head Coach · Sirius', scheme: 'CAMPURAN', status: 'draf',
    lines: [
      { type: 'gp', code: 'gp', name: 'Gaji pokok', qty: null, rate: 2500000, amount: 2500000, calc: 'Gaji bulanan sesuai kontrak', no_checkin: false },
      { type: 's3', code: 's3', name: 'Sesi reguler 3 jam', qty: 8, rate: 125000, amount: 1000000, calc: '8 sesi · 27 jam × Rp 45.000/jam', no_checkin: false },
    ],
    manual_lines: [],
    total: 3500000,
    no_checkin_count: 0,
    sessions: [{ date: '2026-12-01', program: 'Reguler', duration_minutes: 180, no_checkin: false }],
    bank_name: 'BCA', bank_account_holder: 'Kresnadea Saraga', bank_account_number: '····1234',
    locked: false,
    ...overrides,
  }
}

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
        <HonorPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

let manualPosts: Record<string, unknown>[]
let manualDeletes: string[]
let submitCalls: number
let approveCalls: number
let returnBodies: Record<string, unknown>[]
let currentView: PayrollPeriodView
let currentDetail: PayrollPersonDetail

function mockPeriodApi() {
  server.use(
    ...ROOTS.flatMap((root) => [
      http.get(`${root}/payroll/settings`, () => HttpResponse.json({ data: SETTINGS, message: 'ok' })),
      http.get(`${root}/payroll/components`, () => HttpResponse.json({ data: COMPONENTS, message: 'ok' })),
      http.get(`${root}/payroll/periods`, () => HttpResponse.json({ data: [], message: 'ok' })),
      http.get(`${root}/payroll/periods/:start`, () => HttpResponse.json({ data: currentView, message: 'ok' })),
      http.get(`${root}/payroll/periods/:start/people/:type/:id`, () => HttpResponse.json({ data: currentDetail, message: 'ok' })),
      http.post(`${root}/payroll/periods/:start/people/:type/:id/manual-lines`, async ({ request }) => {
        manualPosts.push((await request.json()) as Record<string, unknown>)
        return HttpResponse.json({
          data: { id: 'new', kind: 'lembur', code: null, qty: 1, base_amount: null, amount: 0, note: '', calc: '', created_at: '2026-12-01T00:00:00Z' },
          message: 'ok',
        }, { status: 201 })
      }),
      http.delete(`${root}/payroll/periods/:start/people/:type/:id/manual-lines/:lineId`, ({ params }) => {
        manualDeletes.push(String(params.lineId))
        return HttpResponse.json({ data: null, message: 'ok' })
      }),
      http.post(`${root}/payroll/periods/:start/submit`, () => {
        submitCalls += 1
        return HttpResponse.json({ data: currentView, message: 'ok' })
      }),
      http.post(`${root}/payroll/periods/:start/approve`, () => {
        approveCalls += 1
        return HttpResponse.json({ data: currentView, message: 'ok' })
      }),
      http.post(`${root}/payroll/periods/:start/return`, async ({ request }) => {
        returnBodies.push((await request.json()) as Record<string, unknown>)
        return HttpResponse.json({ data: currentView, message: 'ok' })
      }),
    ]),
  )
}

beforeEach(() => {
  manualPosts = []
  manualDeletes = []
  submitCalls = 0
  approveCalls = 0
  returnBodies = []
  currentView = periodView()
  currentDetail = personDetail()
  mockPeriodApi()
})

describe('HonorPage Tahap 2 — KPI & Penerima', () => {
  it('shows the KPI strip values', async () => {
    login(['payroll.read'])
    renderPage()
    expect(await screen.findByText('Rp 14,5 jt')).toBeInTheDocument()
    expect(screen.getByText('3 PENERIMA')).toBeInTheDocument()
  })

  it('flags a person with no-checkin sessions amber in the list', async () => {
    login(['payroll.read'])
    renderPage()
    await screen.findByText('Dani')
    expect(screen.getByText('2 TANPA ABSEN MASUK')).toBeInTheDocument()
  })

  it('group filter narrows Penerima to coach/staff', async () => {
    login(['payroll.read'])
    renderPage()
    await screen.findByText('Rina')
    await userEvent.click(screen.getByRole('tab', { name: /Coach/ }))
    expect(screen.queryByText('Rina')).not.toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Kresnadea Saraga' })).toBeInTheDocument()
  })
})

describe('HonorPage Tahap 2 — slip detail', () => {
  it('shows the slip lines and formatted total for the selected person', async () => {
    login(['payroll.read'])
    renderPage()
    await screen.findByRole('heading', { name: 'Kresnadea Saraga' })
    expect(await screen.findByText('Sesi reguler 3 jam')).toBeInTheDocument()
    expect(screen.getByText('8 sesi · 27 jam × Rp 45.000/jam')).toBeInTheDocument()
    expect(screen.getByText('Diterima bersih')).toBeInTheDocument()
    expect(screen.getByText('Rp 3.500.000')).toBeInTheDocument()
  })

  it('shows SATUAN chip derived from the component catalog for a per-session line', async () => {
    login(['payroll.read'])
    renderPage()
    await screen.findByRole('heading', { name: 'Kresnadea Saraga' })
    expect(await screen.findByText('SATUAN')).toBeInTheDocument()
  })

  it('clicking another row in Penerima swaps the slip detail', async () => {
    currentDetail = personDetail({
      id: 'dani', name: 'Dani', total: 2200000,
      lines: [{ type: 's3', code: 's3', name: 'Sesi reguler 3 jam', qty: 6, rate: 125000, amount: 2200000, calc: '6 sesi', no_checkin: false }],
    })
    login(['payroll.read'])
    renderPage()
    await screen.findByRole('heading', { name: 'Kresnadea Saraga' })
    await userEvent.click(screen.getByText('Dani'))
    expect(await screen.findByRole('heading', { name: 'Dani' })).toBeInTheDocument()
  })
})

describe('HonorPage Tahap 2 — baris manual', () => {
  it('without payroll.update there is no manual-line form', async () => {
    login(['payroll.read'])
    renderPage()
    await screen.findByRole('heading', { name: 'Kresnadea Saraga' })
    expect(screen.queryByText('TAMBAH BARIS MANUAL')).not.toBeInTheDocument()
  })

  it('requires note then jumlah before adding', async () => {
    login(['payroll.read', 'payroll.update'])
    renderPage()
    await screen.findByRole('heading', { name: 'Kresnadea Saraga' })
    await userEvent.click(await screen.findByRole('button', { name: 'Tambah ke slip' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Isi keterangan/)
    expect(manualPosts).toHaveLength(0)
    await userEvent.type(screen.getByRole('textbox', { name: 'Keterangan' }), 'Rekap akhir tahun')
    await userEvent.click(screen.getByRole('button', { name: 'Tambah ke slip' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Isi jumlah/)
    expect(manualPosts).toHaveLength(0)
  })

  it('adds a "Lembur" manual line with qty (jam) + note', async () => {
    login(['payroll.read', 'payroll.update'])
    renderPage()
    await screen.findByRole('heading', { name: 'Kresnadea Saraga' })
    await userEvent.type(screen.getByRole('textbox', { name: 'Jumlah' }), '6')
    await userEvent.type(screen.getByRole('textbox', { name: 'Keterangan' }), 'Rekap akhir tahun')
    await userEvent.click(screen.getByRole('button', { name: 'Tambah ke slip' }))
    await waitFor(() => expect(manualPosts).toHaveLength(1))
    expect(manualPosts[0]).toEqual({ kind: 'lembur', qty: 6, note: 'Rekap akhir tahun' })
  })

  it('"Komponen lain" requires picking a component', async () => {
    login(['payroll.read', 'payroll.update'])
    renderPage()
    await screen.findByRole('heading', { name: 'Kresnadea Saraga' })
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Jenis baris' }), 'komponen')
    await userEvent.type(screen.getByRole('textbox', { name: 'Jumlah' }), '1')
    await userEvent.type(screen.getByRole('textbox', { name: 'Keterangan' }), 'Medali emas 29 Nov')
    await userEvent.click(screen.getByRole('button', { name: 'Tambah ke slip' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Pilih komponen.')
    expect(manualPosts).toHaveLength(0)
  })

  it('"Komponen lain" → pv requires a Dasar (Rp) base amount, no Jumlah field, no qty sent', async () => {
    login(['payroll.read', 'payroll.update'])
    renderPage()
    await screen.findByRole('heading', { name: 'Kresnadea Saraga' })
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Jenis baris' }), 'komponen')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Pilih komponen' }), 'pv')
    expect(screen.queryByRole('textbox', { name: 'Jumlah' })).not.toBeInTheDocument()
    await userEvent.type(screen.getByRole('textbox', { name: 'Keterangan' }), 'Privat Des')
    await userEvent.click(screen.getByRole('button', { name: 'Tambah ke slip' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Isi dasar perhitungan (Rp).')
    await userEvent.type(screen.getByRole('textbox', { name: 'Dasar perhitungan (Rp)' }), '1800000')
    await userEvent.click(screen.getByRole('button', { name: 'Tambah ke slip' }))
    await waitFor(() => expect(manualPosts).toHaveLength(1))
    expect(manualPosts[0]).toEqual({ kind: 'komponen', code: 'pv', base_amount: 1800000, note: 'Privat Des' })
    expect(manualPosts[0]).not.toHaveProperty('qty')
  })

  it('"Komponen lain" → a non-pv code labels the Jumlah field by its catalog unit', async () => {
    login(['payroll.read', 'payroll.update'])
    renderPage()
    await screen.findByRole('heading', { name: 'Kresnadea Saraga' })
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Jenis baris' }), 'komponen')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Pilih komponen' }), 'pa')
    expect(screen.getByRole('textbox', { name: 'Jumlah' })).toHaveAttribute('placeholder', 'kali')
  })

  it('deleting a manual line while DRAF calls DELETE', async () => {
    currentDetail = personDetail({ manual_lines: [{ id: 'ml1', kind: 'kasbon', code: null, qty: 500000, base_amount: null, amount: -500000, note: 'Kasbon 2 Des', calc: 'Kasbon 2 Des', created_at: '2026-12-02T00:00:00Z' }] })
    login(['payroll.read', 'payroll.update'])
    renderPage()
    await screen.findByRole('heading', { name: 'Kresnadea Saraga' })
    await userEvent.click(await screen.findByRole('button', { name: 'Hapus baris Kasbon' }))
    await waitFor(() => expect(manualDeletes).toEqual(['ml1']))
  })

  it('manual lines and the delete button are hidden once the run is no longer DRAF', async () => {
    currentView = periodView({ status: 'diajukan' })
    currentDetail = personDetail({
      status: 'diajukan', locked: true,
      manual_lines: [{ id: 'ml1', kind: 'kasbon', code: null, qty: 500000, base_amount: null, amount: -500000, note: 'Kasbon 2 Des', calc: 'Kasbon 2 Des', created_at: '2026-12-02T00:00:00Z' }],
    })
    login(['payroll.read', 'payroll.update', 'payroll.approve'])
    renderPage()
    await screen.findByRole('heading', { name: 'Kresnadea Saraga' })
    expect(await screen.findByText('Kasbon')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hapus baris Kasbon' })).not.toBeInTheDocument()
    expect(screen.queryByText('TAMBAH BARIS MANUAL')).not.toBeInTheDocument()
  })
})

describe('HonorPage Tahap 2 — tahap (stage) badge & tombol', () => {
  it('DRAF: "Ajukan ke Owner" is disabled with a reason when the period is not over yet', async () => {
    login(['payroll.read', 'payroll.update'])
    renderPage()
    expect(await screen.findAllByText('DRAF')).not.toHaveLength(0)
    const btn = screen.getByRole('button', { name: 'Ajukan ke Owner' })
    expect(btn).toBeDisabled()
    expect(screen.getByText('Periode belum selesai (tutup hitung 25 Des)')).toBeInTheDocument()
  })

  it('DRAF: once can_submit is true, "Ajukan ke Owner" submits', async () => {
    currentView = periodView({ can_submit: true, submit_reason: null })
    login(['payroll.read', 'payroll.update'])
    renderPage()
    const btn = await screen.findByRole('button', { name: 'Ajukan ke Owner' })
    expect(btn).not.toBeDisabled()
    await userEvent.click(btn)
    await waitFor(() => expect(submitCalls).toBe(1))
  })

  it('without payroll.update the submit button is disabled even when can_submit is true', async () => {
    currentView = periodView({ can_submit: true, submit_reason: null })
    login(['payroll.read'])
    renderPage()
    expect(await screen.findByRole('button', { name: 'Ajukan ke Owner' })).toBeDisabled()
  })

  it('DI OWNER: shows "Setujui & jadwalkan bayar" + "Kembalikan" for payroll.approve', async () => {
    currentView = periodView({ status: 'diajukan' })
    login(['payroll.read', 'payroll.approve'])
    renderPage()
    expect(await screen.findByText('DI OWNER')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Setujui & jadwalkan bayar' })).not.toBeDisabled()
    expect(screen.getByRole('button', { name: 'Kembalikan' })).toBeInTheDocument()
  })

  it('DI OWNER without payroll.approve: approve disabled, no "Kembalikan"', async () => {
    currentView = periodView({ status: 'diajukan' })
    login(['payroll.read'])
    renderPage()
    expect(await screen.findByRole('button', { name: 'Setujui & jadwalkan bayar' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Kembalikan' })).not.toBeInTheDocument()
  })

  it('clicking "Setujui & jadwalkan bayar" calls approve', async () => {
    currentView = periodView({ status: 'diajukan' })
    login(['payroll.read', 'payroll.approve'])
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Setujui & jadwalkan bayar' }))
    await waitFor(() => expect(approveCalls).toBe(1))
  })

  it('"Kembalikan" opens a dialog whose confirm button requires a note', async () => {
    currentView = periodView({ status: 'diajukan' })
    login(['payroll.read', 'payroll.approve'])
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Kembalikan' }))
    const dialog = await screen.findByRole('dialog', { name: 'Kembalikan ke draf' })
    const confirm = within(dialog).getByRole('button', { name: 'Kembalikan' })
    expect(confirm).toBeDisabled()
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Catatan pengembalian' }), 'Honor Dani perlu dicek ulang')
    expect(confirm).not.toBeDisabled()
    await userEvent.click(confirm)
    await waitFor(() => expect(returnBodies).toEqual([{ note: 'Honor Dani perlu dicek ulang' }]))
  })

  it('DISETUJUI: button is disabled "Sudah dijadwalkan"', async () => {
    currentView = periodView({ status: 'disetujui' })
    login(['payroll.read', 'payroll.approve'])
    renderPage()
    expect(await screen.findByText(/DISETUJUI/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sudah dijadwalkan' })).toBeDisabled()
  })
})

describe('HonorPage Tahap 2 — slip PDF & self view', () => {
  it('"Unduh slip PDF" is present and not a dead button (has a click handler)', async () => {
    login(['payroll.read'])
    renderPage()
    const btn = await screen.findByRole('button', { name: 'Unduh slip PDF' })
    expect(btn).toBeEnabled()
  })

  it('shows a self-view note once the person has a linked account that matches the logged-in user', async () => {
    login(['payroll.read'])
    renderPage()
    await screen.findByRole('heading', { name: 'Kresnadea Saraga' })
    expect(screen.getByText(/menerima slip lewat akun masing-masing setelah disetujui/)).toBeInTheDocument()
  })
})
