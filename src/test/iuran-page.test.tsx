import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { useAuthStore } from '@/features/auth/store'
import { IuranPage } from '@/pages/iuran'
import type { ClassLevel } from '@/features/training/queries'
import type { InvoiceRow, InvoicesResponse } from '@/features/finance/queries'

const ROOTS = ['http://localhost:8000/api/v1', 'http://localhost/api/v1', 'http://localhost:3000/api/v1']

const LEVELS: ClassLevel[] = [
  {
    id: 'swift', name: 'Swift', description: null, order_index: 0, is_active: true, used: 0,
    tier_id: 'beginner', capacity: null, alias: null, sessions_per_month: 8, coaches: [], discipline_ids: [],
    member_count: 20, program_schedules: [], program_ids: [],
    promo_attendance_pct: 80, promo_material_pct: 100, promo_min_months: 4, promo_exam: true,
  },
]

function invoiceRow(overrides: Partial<InvoiceRow> = {}): InvoiceRow {
  return {
    id: 'inv1',
    athlete_id: 'a1',
    reg_no: 'AS-26001',
    name: 'Kirana Dewi',
    initials: 'KD',
    level: { id: 'swift', name: 'Swift' },
    program: { id: 'we', name: 'Weekend' },
    amount: 450000,
    status: 'belum',
    overdue: false,
    note: 'Jatuh tempo 10 Feb',
    last_reminded_at: null,
    ...overrides,
  }
}

function invoicesResponse(overrides: Partial<InvoicesResponse> = {}): InvoicesResponse {
  return {
    month: '2027-02-01',
    rows: [invoiceRow()],
    summary: {
      target: 450000, collected: 0, pct: 0, paid_count: 0, unpaid_count: 1, unpaid_amount: 450000,
      dispensasi_count: 0, total_count: 1, overdue: false, due_date: '2027-02-10',
      arrears: [], monthly_rates: [{ month: '2027-02-01', label: 'Februari 2027', lunas_pct: 0, belum_pct: 100 }],
    },
    months_available: ['2027-02-01'],
    issuable_months: ['2027-02-01', '2027-03-01'],
    status_counts: { all: 1, belum: 1, lunas: 0, dispensasi: 0 },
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
        <IuranPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

let patchBodies: Record<string, unknown>[] = []
let bulkBodies: Record<string, unknown>[] = []
let remindBodies: Record<string, unknown>[] = []

beforeEach(() => {
  patchBodies = []
  bulkBodies = []
  remindBodies = []
  server.use(
    ...ROOTS.flatMap((root) => [
      http.get(`${root}/training/class-levels`, () => HttpResponse.json({ data: LEVELS, message: 'ok' })),
      http.get(`${root}/finance/invoices`, () => HttpResponse.json({ data: invoicesResponse(), message: 'ok' })),
      http.get(`${root}/finance/invoices/athletes/:id`, () =>
        HttpResponse.json({
          data: {
            athlete_id: 'a1',
            name: 'Kirana Dewi',
            parent_name: 'Budi Dewi',
            phone: '0812-xxxx-1200',
            other_parents: [{ name: 'Rina Dewi', phone: '0813-xxxx-1300' }],
            amount: 450000,
            period_month: '2027-02-01',
            history: [{ id: 'h1', period_month: '2027-02-01', label: 'Februari 2027', status: 'belum', amount: 450000, paid_at: null, paid_note: null, waived_reason: null }],
          },
          message: 'ok',
        }),
      ),
      http.patch(`${root}/finance/invoices/:id`, async ({ request }) => {
        patchBodies.push((await request.json()) as Record<string, unknown>)
        return HttpResponse.json({ data: invoiceRow({ status: 'lunas' }), message: 'ok' })
      }),
      http.post(`${root}/finance/invoices/bulk`, async ({ request }) => {
        bulkBodies.push((await request.json()) as Record<string, unknown>)
        return HttpResponse.json({ data: { updated: 1, skipped: [] }, message: 'ok' })
      }),
      http.post(`${root}/finance/invoices/remind`, async ({ request }) => {
        remindBodies.push((await request.json()) as Record<string, unknown>)
        return HttpResponse.json({ data: { sent: 1, skipped: 0 }, message: 'ok' })
      }),
      http.post(`${root}/finance/invoices/issue`, () =>
        HttpResponse.json({ data: { created: 5, existing: 0, skipped_no_price: 0, skipped_inactive: 0 }, message: 'ok' }),
      ),
    ]),
  )
})

describe('IuranPage — dasar', () => {
  it('shows the dashboard, status table and detail panel', async () => {
    login(['finance.read', 'finance.update'])
    renderPage()
    expect((await screen.findAllByText('Kirana Dewi')).length).toBeGreaterThan(0)
    expect(screen.getByText('Kelola iuran')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Tunggakan' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Tingkat pelunasan per bulan' })).toBeInTheDocument()
  })

  it('shows the second linked parent under "Orang tua/wali" in the detail panel', async () => {
    login(['finance.read', 'finance.update'])
    renderPage()
    await screen.findAllByText('Kirana Dewi')
    expect(await screen.findByText('Budi Dewi')).toBeInTheDocument()
    expect(screen.getByText('Rina Dewi · 0813-xxxx-1300')).toBeInTheDocument()
  })
})

describe('IuranPage — menandai status per baris', () => {
  it('Lunas sends status=lunas without asking anything', async () => {
    login(['finance.read', 'finance.update'])
    renderPage()
    await screen.findAllByText('Kirana Dewi')
    await userEvent.click(screen.getByRole('radio', { name: 'Lunas' }))
    await waitFor(() => expect(patchBodies).toHaveLength(1))
    expect(patchBodies[0]).toEqual({ status: 'lunas' })
  })

  it('Dispensasi opens a dialog and requires a reason', async () => {
    login(['finance.read', 'finance.update'])
    renderPage()
    await screen.findAllByText('Kirana Dewi')
    await userEvent.click(screen.getByRole('radio', { name: 'Dispensasi' }))
    const dialog = await screen.findByRole('dialog', { name: 'Alasan dispensasi' })
    const save = screen.getByRole('button', { name: 'Simpan' })
    expect(save).toBeDisabled()
    await userEvent.type(screen.getByPlaceholderText('mis. keringanan ekonomi'), 'keringanan ekonomi')
    await userEvent.click(save)
    await waitFor(() => expect(patchBodies).toHaveLength(1))
    expect(patchBodies[0]).toEqual({ status: 'dispensasi', waived_reason: 'keringanan ekonomi' })
    expect(dialog).not.toBeInTheDocument()
  })
})

describe('IuranPage — aksi massal', () => {
  it('select a row then bulk mark paid', async () => {
    login(['finance.read', 'finance.update'])
    renderPage()
    await screen.findAllByText('Kirana Dewi')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Pilih Kirana Dewi' }))
    expect(await screen.findByText('1 atlet dipilih')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Tandai lunas' }))
    await waitFor(() => expect(bulkBodies).toEqual([{ ids: ['inv1'], action: 'lunas' }]))
  })

  it('select a row then send a reminder', async () => {
    login(['finance.read', 'finance.update'])
    renderPage()
    await screen.findAllByText('Kirana Dewi')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Pilih Kirana Dewi' }))
    await userEvent.click(screen.getByRole('button', { name: 'Kirim pengingat' }))
    await waitFor(() => expect(remindBodies).toEqual([{ ids: ['inv1'] }]))
  })
})

describe('IuranPage — hanya baca (tanpa finance.update)', () => {
  it('no checkboxes, no bulk bar, status segments disabled', async () => {
    login(['finance.read'])
    renderPage()
    await screen.findAllByText('Kirana Dewi')
    expect(screen.queryByRole('checkbox', { name: /Pilih/ })).not.toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Lunas' })).toBeDisabled()
  })
})

describe('IuranPage — keadaan kosong sebelum Februari 2027', () => {
  it('shows the contract copy + Terbitkan tagihan for an issuable month', async () => {
    server.use(
      ...ROOTS.flatMap((root) => [
        http.get(`${root}/finance/invoices`, () =>
          HttpResponse.json({
            data: invoicesResponse({
              rows: [],
              summary: { ...invoicesResponse().summary, total_count: 0 },
              months_available: [],
              issuable_months: ['2027-02-01'],
              status_counts: { all: 0, belum: 0, lunas: 0, dispensasi: 0 },
            }),
            message: 'ok',
          }),
        ),
      ]),
    )
    login(['finance.read', 'finance.update'])
    renderPage()
    expect(await screen.findByText(/Tagihan pertama terbit 25 Januari 2027 untuk Februari 2027/)).toBeInTheDocument()
    const btn = screen.getByRole('button', { name: 'Terbitkan tagihan' })
    await userEvent.click(btn)
    expect(await screen.findByText(/5 tagihan diterbitkan/)).toBeInTheDocument()
  })
})
