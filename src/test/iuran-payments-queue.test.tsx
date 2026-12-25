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
import type { InvoicesResponse } from '@/features/finance/queries'

const ROOTS = ['http://localhost:8000/api/v1', 'http://localhost/api/v1', 'http://localhost:3000/api/v1']

const LEVELS: ClassLevel[] = [
  {
    id: 'swift', name: 'Swift', description: null, order_index: 0, is_active: true, used: 0,
    tier_id: 'beginner', capacity: null, alias: null, sessions_per_month: 8, coaches: [], discipline_ids: [],
    member_count: 20, program_schedules: [], program_ids: [],
    promo_attendance_pct: 80, promo_material_pct: 100, promo_min_months: 4, promo_exam: true,
  },
]

function invoicesResponse(overrides: Partial<InvoicesResponse> = {}): InvoicesResponse {
  return {
    month: '2027-02-01',
    rows: [{
      id: 'inv1', athlete_id: 'a1', reg_no: 'AS-26001', name: 'Kirana Dewi', initials: 'KD',
      level: { id: 'swift', name: 'Swift' }, program: { id: 'we', name: 'Weekend' }, amount: 450000,
      status: 'belum', overdue: false, note: 'Jatuh tempo 10 Feb', last_reminded_at: null, pending_submission_id: null,
    }],
    summary: {
      target: 450000, collected: 0, pct: 0, paid_count: 0, unpaid_count: 1, unpaid_amount: 450000,
      dispensasi_count: 0, total_count: 1, overdue: false, due_date: '2027-02-10',
      arrears: [], monthly_rates: [{ month: '2027-02-01', label: 'Februari 2027', lunas_pct: 0, belum_pct: 100 }],
      pending_count: 0,
    },
    months_available: ['2027-02-01'],
    issuable_months: ['2027-02-01', '2027-03-01'],
    status_counts: { all: 1, belum: 1, lunas: 0, dispensasi: 0 },
    ...overrides,
  }
}

function queueItem() {
  return {
    id: 'sub1', family_root_user_id: 'u1', sender_name: 'Hendra Qurani', transfer_date: '2026-12-20',
    total_amount: 450000, reference: 'IURAN-KD-DES', status: 'menunggu', created_at: '2026-12-20T03:00:00Z',
    lines: [{ invoice_id: 'inv1', athlete_name: 'Kirana Dewi', period_month: '2027-02-01', amount: 450000 }],
  }
}

function login(permissions: string[]) {
  useAuthStore.setState({
    user: { id: 'me', name: 'Admin', email: 'admin@x', status: 'active', roles: [], permissions } as never,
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

let acceptedIds: string[] = []
let rejectBodies: { id: string; reason: string }[] = []

beforeEach(() => {
  acceptedIds = []
  rejectBodies = []
  server.use(
    ...ROOTS.flatMap((root) => [
      http.get(`${root}/training/class-levels`, () => HttpResponse.json({ data: LEVELS, message: 'ok' })),
      http.get(`${root}/finance/invoices`, () => HttpResponse.json({ data: invoicesResponse(), message: 'ok' })),
      http.get(`${root}/finance/invoices/athletes/:id`, () =>
        HttpResponse.json({
          data: { athlete_id: 'a1', name: 'Kirana Dewi', parent_name: 'Budi Dewi', phone: '0812-xxxx-1200', other_parents: [], amount: 450000, period_month: '2027-02-01', history: [] },
          message: 'ok',
        }),
      ),
      http.get(`${root}/finance/payments`, () => HttpResponse.json({ data: { rows: [queueItem()], pending_count: 1 }, message: 'ok' })),
      http.get(`${root}/finance/payments/:id`, () =>
        HttpResponse.json({ data: { ...queueItem(), reject_reason: null, reviewed_at: null, receipt_no: null, proof_content_type: 'image/png' }, message: 'ok' }),
      ),
      http.get(`${root}/finance/payments/:id/proof`, () => new HttpResponse(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/png' } })),
      http.post(`${root}/finance/payments/:id/accept`, ({ params }) => {
        acceptedIds.push(params.id as string)
        return HttpResponse.json({ data: { ...queueItem(), status: 'diterima', reject_reason: null, reviewed_at: '2026-12-20T04:00:00Z', receipt_no: 'KW-202612-0001', proof_content_type: 'image/png' }, message: 'ok' })
      }),
      http.post(`${root}/finance/payments/:id/reject`, async ({ params, request }) => {
        const body = (await request.json()) as { reason: string }
        rejectBodies.push({ id: params.id as string, reason: body.reason })
        return HttpResponse.json({ data: { ...queueItem(), status: 'ditolak', reject_reason: body.reason, reviewed_at: '2026-12-20T04:00:00Z', receipt_no: null, proof_content_type: 'image/png' }, message: 'ok' })
      }),
    ]),
  )
})

describe('IuranPage — bukti menunggu verifikasi (finance.update)', () => {
  it('lists the pending queue and opens the verification dialog with a proof preview', async () => {
    login(['finance.read', 'finance.update'])
    renderPage()
    expect(await screen.findByText('Bukti menunggu verifikasi')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Hendra Qurani/ }))
    expect(await screen.findByRole('dialog', { name: 'Verifikasi bukti transfer' })).toBeInTheDocument()
    await waitFor(() => expect(document.querySelector('img[alt="Bukti transfer"]')).not.toBeNull())
  })

  it('Terima calls the accept endpoint', async () => {
    login(['finance.read', 'finance.update'])
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /Hendra Qurani/ }))
    await screen.findByRole('dialog', { name: 'Verifikasi bukti transfer' })
    await userEvent.click(screen.getByRole('button', { name: 'Terima' }))
    await waitFor(() => expect(acceptedIds).toEqual(['sub1']))
  })

  it('Tolak requires a reason before it can be submitted', async () => {
    login(['finance.read', 'finance.update'])
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /Hendra Qurani/ }))
    await screen.findByRole('dialog', { name: 'Verifikasi bukti transfer' })
    const tolak = screen.getByRole('button', { name: 'Tolak' })
    expect(tolak).toBeDisabled()
    await userEvent.type(screen.getByPlaceholderText('mis. nominal kurang'), 'Nominal kurang Rp 50.000')
    expect(tolak).toBeEnabled()
    await userEvent.click(tolak)
    await waitFor(() => expect(rejectBodies).toEqual([{ id: 'sub1', reason: 'Nominal kurang Rp 50.000' }]))
  })
})

describe('IuranPage — hanya baca (tanpa finance.update)', () => {
  it('no verification queue, no Terima/Tolak, no attach dropzone', async () => {
    login(['finance.read'])
    renderPage()
    await screen.findAllByText('Kirana Dewi')
    expect(screen.queryByText('Bukti menunggu verifikasi')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Terima' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Tolak' })).not.toBeInTheDocument()
    expect(screen.queryByText('Seret foto struk transfer ke sini')).not.toBeInTheDocument()
  })
})
