import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { useAuthStore } from '@/features/auth/store'
import { HonorPage } from '@/pages/honor'
import type { PayrollComponent, PayrollSettingsResponse } from '@/features/payroll/queries'

const ROOTS = ['http://localhost:8000/api/v1', 'http://localhost/api/v1', 'http://localhost:3000/api/v1']

const SETTINGS: PayrollSettingsResponse = {
  current: { id: 'v1', cycle: 'bulanan', cutoff: 'tgl25', payday: 'tgl31', effective_from: '2026-11-26' },
  scheduled: null,
  current_period: { start: '2026-11-26', end: '2026-12-25', payday: '2026-12-31' },
  next_period_start: '2026-12-26',
}
const COMPONENTS: PayrollComponent[] = [
  { code: 'gp', name: 'Gaji pokok', type: 'TETAP', unit: null, source: 'Per orang', audience: 'both', default_rate: null, order_index: 0, used_count: 8 },
  { code: 's3', name: 'Sesi reguler 3 jam', type: 'SATUAN', unit: '/sesi', source: 'Tarif bawaan', audience: 'coach', default_rate: 125000, order_index: 3, used_count: 4 },
]

const PERIOD_START = '2026-11-26'
const PERIOD_VIEW = {
  period: { start: PERIOD_START, end: '2026-12-25', payday: '2026-12-31' },
  status: 'draf',
  kpis: { total: 6700000, honor_coach: 2200000, gaji_pegawai: 4500000, bonus: 0, potongan: 0 },
  people: [
    { person_type: 'coach', id: 'dani', name: 'Dani', role: 'Coach · Swift', scheme: 'PER SESI', component_summary: '3 komponen', total: 2200000, status: 'draf', no_checkin_count: 0, pending_corrections: 1 },
    { person_type: 'staff', id: 'rina', name: 'Rina', role: 'Admin operasional', scheme: 'GAJI TETAP', component_summary: '2 komponen', total: 4500000, status: 'draf', no_checkin_count: 0, pending_corrections: 0 },
  ],
  can_submit: false,
  submit_reason: 'Selesaikan dulu 1 koreksi dari coach sebelum mengajukan ke Owner.',
  returned_note: null,
}
const DANI_DETAIL = {
  person_type: 'coach', id: 'dani', name: 'Dani', role: 'Coach · Swift', scheme: 'PER SESI', status: 'draf',
  lines: [{ type: 's3', code: 's3', name: 'Sesi reguler 3 jam', qty: 16, rate: 125000, amount: 2000000, calc: '16 × Rp 125.000', no_checkin: false }],
  manual_lines: [],
  total: 2200000,
  no_checkin_count: 0,
  sessions: [{ date: '2026-12-01', program: 'Reguler', duration_minutes: 180, no_checkin: false }],
  bank_name: 'BCA', bank_account_number: '····1234', bank_account_holder: 'Dani',
  locked: false,
  corrections: [
    {
      id: 'kor1', session_id: 's1', session_label: 'Sab 12 Des · Canopus 3', kind: 'menggantikan',
      text: 'Sesi Sab 12 Des (Canopus 3, 3 jam) saya yang pegang, menggantikan Coach Helmi yang sakit.',
      status: 'menunggu', admin_note: null, manual_line_id: null, created_at: '2026-12-15T00:00:00Z', resolved_at: null, person_name: 'Dani',
    },
  ],
}

function login(permissions: string[]) {
  useAuthStore.setState({
    user: { id: 'admin1', name: 'Admin', email: 'admin@x', status: 'active', roles: [], permissions } as never,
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

let acceptBodies: Record<string, unknown>[]
let rejectBodies: Record<string, unknown>[]

beforeEach(() => {
  acceptBodies = []
  rejectBodies = []
  server.use(
    ...ROOTS.flatMap((root) => [
      http.get(`${root}/payroll/settings`, () => HttpResponse.json({ data: SETTINGS, message: 'ok' })),
      http.get(`${root}/payroll/components`, () => HttpResponse.json({ data: COMPONENTS, message: 'ok' })),
      http.get(`${root}/payroll/periods`, () => HttpResponse.json({ data: [], message: 'ok' })),
      http.get(`${root}/payroll/periods/${PERIOD_START}`, () => HttpResponse.json({ data: PERIOD_VIEW, message: 'ok' })),
      http.get(`${root}/payroll/periods/${PERIOD_START}/people/coach/dani`, () => HttpResponse.json({ data: DANI_DETAIL, message: 'ok' })),
      http.get(`${root}/payroll/periods/${PERIOD_START}/people/staff/rina`, () =>
        HttpResponse.json({ data: { ...DANI_DETAIL, person_type: 'staff', id: 'rina', name: 'Rina', corrections: [] }, message: 'ok' }),
      ),
      http.post(`${root}/payroll/periods/${PERIOD_START}/corrections/kor1/accept`, async ({ request }) => {
        acceptBodies.push((await request.json()) as Record<string, unknown>)
        return HttpResponse.json({ data: { ...DANI_DETAIL, corrections: [{ ...DANI_DETAIL.corrections[0], status: 'diterima' }] }, message: 'ok' })
      }),
      http.post(`${root}/payroll/periods/${PERIOD_START}/corrections/kor1/reject`, async ({ request }) => {
        const body = (await request.json()) as { note: string }
        rejectBodies.push(body)
        return HttpResponse.json({ data: { ...DANI_DETAIL, corrections: [{ ...DANI_DETAIL.corrections[0], status: 'ditolak', admin_note: body.note }] }, message: 'ok' })
      }),
    ]),
  )
})

describe('HonorPage (admin) — koreksi', () => {
  it('shows the amber KOREKSI chip on the people row instead of DRAF while a correction is pending', async () => {
    login(['payroll.read', 'payroll.update'])
    renderPage()
    await screen.findAllByText('Dani')
    expect(screen.getAllByText('KOREKSI').length).toBeGreaterThan(0)
  })

  it('stage submit is disabled with the backend\'s pending-corrections reason', async () => {
    login(['payroll.read', 'payroll.update'])
    renderPage()
    await screen.findAllByText('Dani')
    expect(screen.getByRole('button', { name: 'Ajukan ke Owner' })).toBeDisabled()
    expect(screen.getByText('Selesaikan dulu 1 koreksi dari coach sebelum mengajukan ke Owner.')).toBeInTheDocument()
  })

  it('shows the requester text and lets an admin accept without a manual line', async () => {
    login(['payroll.read', 'payroll.update'])
    renderPage()
    await screen.findAllByText('Dani')
    expect(await screen.findByText(/menggantikan Coach Helmi yang sakit/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Terima koreksi' }))
    await userEvent.click(screen.getByRole('button', { name: 'Konfirmasi terima' }))
    await waitFor(() => expect(acceptBodies).toHaveLength(1))
    expect(acceptBodies[0]).toEqual({ line: undefined })
    expect(await screen.findByText('Koreksi diterima.')).toBeInTheDocument()
  })

  it('accepting with a manual line sends kind/qty/note', async () => {
    login(['payroll.read', 'payroll.update'])
    renderPage()
    await screen.findAllByText('Dani')
    await screen.findByText(/menggantikan Coach Helmi yang sakit/)
    await userEvent.click(screen.getByRole('button', { name: 'Terima koreksi' }))
    await userEvent.click(screen.getByLabelText('Tambahkan baris manual ke slip'))
    await userEvent.type(screen.getByLabelText('Jumlah baris koreksi'), '3')
    await userEvent.type(screen.getByLabelText('Keterangan baris koreksi'), 'Menggantikan Coach Helmi · Sab 12 Des')
    await userEvent.click(screen.getByRole('button', { name: 'Konfirmasi terima' }))
    await waitFor(() => expect(acceptBodies).toHaveLength(1))
    expect(acceptBodies[0]).toEqual({ line: { kind: 'lembur', qty: 3, note: 'Menggantikan Coach Helmi · Sab 12 Des' } })
  })

  it('rejecting without a note is blocked; with a note it POSTs /reject', async () => {
    login(['payroll.read', 'payroll.update'])
    renderPage()
    await screen.findAllByText('Dani')
    await screen.findByText(/menggantikan Coach Helmi yang sakit/)
    await userEvent.click(screen.getByRole('button', { name: 'Tolak' }))
    expect(screen.getByRole('button', { name: 'Konfirmasi tolak' })).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Catatan penolakan'), 'Tidak sesuai absensi.')
    await userEvent.click(screen.getByRole('button', { name: 'Konfirmasi tolak' }))
    await waitFor(() => expect(rejectBodies).toHaveLength(1))
    expect(rejectBodies[0]).toEqual({ note: 'Tidak sesuai absensi.' })
    expect(await screen.findByText('Koreksi ditolak.')).toBeInTheDocument()
  })
})
