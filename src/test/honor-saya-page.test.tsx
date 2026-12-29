import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { useAuthStore } from '@/features/auth/store'
import { HonorSayaPage } from '@/pages/honor-saya'
import type { PayrollComponent } from '@/features/payroll/queries'

const ROOTS = ['http://localhost:8000/api/v1', 'http://localhost/api/v1', 'http://localhost:3000/api/v1']

const COMPONENTS: PayrollComponent[] = [
  { code: 's3', name: 'Sesi reguler 3 jam', type: 'SATUAN', unit: '/sesi', source: 'Tarif bawaan', audience: 'coach', default_rate: 125000, order_index: 3, used_count: 4 },
]

const ME = {
  person_type: 'coach',
  id: 'dani',
  name: 'Dani',
  role: 'Coach · Swift',
  periods: [
    { start: '2026-11-26', end: '2026-12-25', payday: '2026-12-31', status: 'draf', total: 2120000 },
    { start: '2026-10-26', end: '2026-11-25', payday: '2026-11-30', status: 'disetujui', total: 1970000 },
  ],
  kpis: { total: 2120000, sessions: 16, pending_corrections: 1 },
}

// Shapes match hs-backend commit 8398b7e (schemas/payroll.py MePeriodDetailOut,
// CorrectionOut) — no `period` wrapper (boundaries come from `me.periods`),
// `scheme` decides the "belum diatur" state, `person_name` not `requester_name`.
const DRAFT_DETAIL = {
  person_type: 'coach', id: 'dani', name: 'Dani', role: 'Coach · Swift', scheme: 'PER SESI', status: 'draf',
  lines: [
    { type: 's3', code: 's3', name: 'Sesi reguler 3 jam', qty: 8, rate: 125000, amount: 1000000, calc: '8 × Rp 125.000', no_checkin: false },
  ],
  manual_lines: [],
  total: 2120000,
  no_checkin_count: 0,
  sessions: [
    { session_id: 's1', date: '2026-12-12', program: 'Canopus 3', duration_minutes: 180, no_checkin: false },
  ],
  corrections: [
    {
      id: 'kor1', session_id: 's1', session_label: 'Sab 12 Des · Canopus 3',
      session_date: '2026-12-12', session_program: 'Canopus 3', kind: 'menggantikan',
      text: 'Menggantikan Coach Helmi yang sakit.', status: 'menunggu', admin_note: null,
      manual_line_id: null, created_at: '2026-12-15T02:00:00Z', resolved_at: null, person_name: 'Dani',
    },
  ],
  bank_name: 'BCA',
  bank_account_number: '····1234',
  bank_account_holder: 'Dani',
  locked: false,
}

const APPROVED_DETAIL = {
  ...DRAFT_DETAIL,
  status: 'disetujui',
  corrections: [],
  locked: true,
}

function login() {
  useAuthStore.setState({
    user: { id: 'u-dani', name: 'Dani', email: 'dani@x', status: 'active', roles: [], permissions: ['dashboard.read'] } as never,
    isAuthenticated: true,
  })
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <HonorSayaPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

let createdCorrections: Record<string, unknown>[]

beforeEach(() => {
  createdCorrections = []
  server.use(
    ...ROOTS.flatMap((root) => [
      http.get(`${root}/payroll/components`, () => HttpResponse.json({ data: COMPONENTS, message: 'ok' })),
      http.get(`${root}/payroll/me`, () => HttpResponse.json({ data: ME, message: 'ok' })),
      http.get(`${root}/payroll/me/periods/2026-11-26`, () => HttpResponse.json({ data: DRAFT_DETAIL, message: 'ok' })),
      http.get(`${root}/payroll/me/periods/2026-10-26`, () => HttpResponse.json({ data: APPROVED_DETAIL, message: 'ok' })),
      http.post(`${root}/payroll/me/periods/2026-11-26/corrections`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>
        createdCorrections.push(body)
        return HttpResponse.json({
          data: {
            id: 'kor2', session_id: null, session_label: null, kind: body.kind, text: body.text, status: 'menunggu',
            admin_note: null, manual_line_id: null, created_at: '2026-12-19T00:00:00Z', resolved_at: null, person_name: 'Dani',
          },
          message: 'ok',
        })
      }),
    ]),
  )
})

describe('HonorSayaPage — slip', () => {
  it('renders the current DRAF slip with totals and the DRAF status chip', async () => {
    login()
    renderPage()
    expect(await screen.findByText('Sesi reguler 3 jam')).toBeInTheDocument()
    expect(screen.getByText('DRAF')).toBeInTheDocument()
    expect(screen.getAllByText('Rp 2.120.000').length).toBeGreaterThan(0)
    // Draft is never "awaiting Owner approval" — it's still editable numbers
    // (kontrak honor-tahap3.md: "angka sementara, masih bisa berubah").
    expect(screen.getByText(/angka sementara, masih bisa berubah/)).toBeInTheDocument()
    expect(screen.queryByText(/menunggu persetujuan Owner/)).not.toBeInTheDocument()
  })

  it('switching to a previous period shows the DISETUJUI slip', async () => {
    login()
    renderPage()
    await screen.findByText('Sesi reguler 3 jam')
    await userEvent.click(screen.getByRole('button', { name: 'Nov 2026' }))
    expect((await screen.findAllByText('DISETUJUI')).length).toBeGreaterThan(0)
  })

  it('kontrak belum diatur (scheme BELUM DIATUR) shows the empty state', async () => {
    server.use(
      ...ROOTS.map((root) =>
        http.get(`${root}/payroll/me/periods/2026-11-26`, () =>
          HttpResponse.json({ data: { ...DRAFT_DETAIL, scheme: 'BELUM DIATUR', total: 0, lines: [], corrections: [] }, message: 'ok' }),
        ),
      ),
    )
    login()
    renderPage()
    expect(await screen.findByText('Kontrak honor Anda belum diatur admin.')).toBeInTheDocument()
  })

  it('PAYROLL_NOT_LINKED 404 shows the "not linked" empty state', async () => {
    server.use(
      ...ROOTS.map((root) =>
        http.get(`${root}/payroll/me`, () =>
          HttpResponse.json({ error: { code: 'PAYROLL_NOT_LINKED', message: 'Tidak ditemukan.' } }, { status: 404 }),
        ),
      ),
    )
    login()
    renderPage()
    expect(await screen.findByText(/belum ditautkan/i)).toBeInTheDocument()
  })
})

describe('HonorSayaPage — koreksi', () => {
  it('lists an existing pending correction with its status chip', async () => {
    login()
    renderPage()
    expect(await screen.findByText(/Menggantikan Coach Helmi yang sakit\./)).toBeInTheDocument()
    expect(screen.getByText('MENUNGGU ADMIN')).toBeInTheDocument()
  })

  it('empty keterangan blocks submit with an Indonesian error', async () => {
    login()
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Ajukan koreksi' }))
    await userEvent.click(screen.getByRole('button', { name: 'Kirim ke admin' }))
    expect(await screen.findByText(/Tulis keterangan/)).toBeInTheDocument()
    expect(createdCorrections).toHaveLength(0)
  })

  it('submitting a correction POSTs the real session_id (no label folded into text)', async () => {
    login()
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Ajukan koreksi' }))
    await userEvent.selectOptions(screen.getByLabelText('Sesi'), '12 Des 2026 · Canopus 3')
    await userEvent.type(screen.getByLabelText('Keterangan'), 'saya absen masuk tapi aplikasi error')
    await userEvent.click(screen.getByRole('button', { name: 'Kirim ke admin' }))
    await waitFor(() => expect(createdCorrections).toHaveLength(1))
    expect(createdCorrections[0]).toEqual({
      session_id: 's1', kind: 'tidak_tercatat', text: 'saya absen masuk tapi aplikasi error',
    })
    expect(await screen.findByText('Koreksi terkirim ke admin.')).toBeInTheDocument()
  })

  it('"Lainnya / tanpa sesi" POSTs session_id null', async () => {
    login()
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Ajukan koreksi' }))
    await userEvent.type(screen.getByLabelText('Keterangan'), 'tidak terkait sesi tertentu')
    await userEvent.click(screen.getByRole('button', { name: 'Kirim ke admin' }))
    await waitFor(() => expect(createdCorrections).toHaveLength(1))
    expect(createdCorrections[0]).toEqual({
      session_id: null, kind: 'tidak_tercatat', text: 'tidak terkait sesi tertentu',
    })
  })

  it('the koreksi form is not offered once the slip is DISETUJUI (no longer draf)', async () => {
    login()
    renderPage()
    await screen.findByText('Sesi reguler 3 jam')
    await userEvent.click(screen.getByRole('button', { name: 'Nov 2026' }))
    await screen.findAllByText('DISETUJUI')
    expect(screen.queryByRole('button', { name: 'Ajukan koreksi' })).not.toBeInTheDocument()
  })
})
