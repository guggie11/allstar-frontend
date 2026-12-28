import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { useAuthStore } from '@/features/auth/store'
import { ContractCard } from '@/pages/coaches/ContractCard'
import type { ComponentProps } from 'react'
import type { PayrollComponent, PayrollContractResponse } from '@/features/payroll/queries'

const ROOTS = ['http://localhost:8000/api/v1', 'http://localhost/api/v1', 'http://localhost:3000/api/v1']

const COMPONENTS: PayrollComponent[] = [
  { code: 'gp', name: 'Gaji pokok', type: 'TETAP', unit: null, source: 'Per orang', audience: 'both', default_rate: null, order_index: 0, used_count: 8 },
  { code: 'tj', name: 'Tunjangan Head Coach', type: 'TETAP', unit: null, source: 'Tarif bawaan', audience: 'coach', default_rate: 750000, order_index: 1, used_count: 1 },
  { code: 's3', name: 'Sesi reguler 3 jam', type: 'SATUAN', unit: '/sesi', source: 'Tarif bawaan', audience: 'coach', default_rate: 125000, order_index: 3, used_count: 4 },
  { code: 'tr', name: 'Uang transport', type: 'SATUAN', unit: '/hadir', source: 'Tarif bawaan', audience: 'both', default_rate: 20000, order_index: 7, used_count: 6 },
]

const CONTRACT: PayrollContractResponse = {
  person_type: 'coach',
  person_id: 'sandri',
  name: 'Sandri',
  current: {
    id: 'c1', kind: 'tetap', contract_until: '2027-12-31',
    bank_name: 'BCA', bank_account_holder: 'Sandri', bank_account_number: '····4321',
    note: null, effective_from: '2026-01-01', scheme: 'CAMPURAN',
    components: [
      { code: 'gp', name: 'Gaji pokok', type: 'TETAP', unit: null, audience: 'both', amount: 750000, source: 'khusus' },
      { code: 's3', name: 'Sesi reguler 3 jam', type: 'SATUAN', unit: '/sesi', audience: 'coach', amount: 125000, source: 'tarif bawaan' },
    ],
  },
  scheduled: null,
  next_period_start: '2027-01-26',
  is_first: false,
}

const SETTINGS = {
  current: { id: 'v1', cycle: 'bulanan', cutoff: 'tgl25', payday: 'tgl31', effective_from: '2026-11-26', created_at: '2020-01-01T00:00:00Z' },
  scheduled: null,
  current_period: { start: '2026-12-26', end: '2027-01-25', payday: '2027-01-31' },
  next_period_start: '2027-01-26',
}

function login(permissions: string[], userId = 'me') {
  useAuthStore.setState({
    user: { id: userId, name: 'Me', email: 'me@x', status: 'active', roles: [], permissions } as never,
    isAuthenticated: true,
  })
}

function renderCard(over: Partial<ComponentProps<typeof ContractCard>> = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ContractCard personType="coach" personId="sandri" isCoach isHeadCoach={false} selfUserId="u-sandri" {...over} />
    </QueryClientProvider>,
  )
}

let putBodies: Record<string, unknown>[]

beforeEach(() => {
  putBodies = []
  server.use(
    ...ROOTS.flatMap((root) => [
      http.get(`${root}/payroll/components`, () => HttpResponse.json({ data: COMPONENTS, message: 'ok' })),
      http.get(`${root}/payroll/settings`, () => HttpResponse.json({ data: SETTINGS, message: 'ok' })),
      http.get(`${root}/payroll/contracts/coach/sandri`, () => HttpResponse.json({ data: CONTRACT, message: 'ok' })),
      http.put(`${root}/payroll/contracts/coach/sandri`, async ({ request }) => {
        putBodies.push((await request.json()) as Record<string, unknown>)
        return HttpResponse.json({ data: CONTRACT, message: 'ok' })
      }),
    ]),
  )
})

describe('ContractCard — visibility by permission', () => {
  it('is hidden without payroll.read and not self', () => {
    login(['training.read'], 'someone-else')
    const { container } = renderCard()
    expect(container).toBeEmptyDOMElement()
  })

  it('is visible with payroll.read even for another person', async () => {
    login(['payroll.read'], 'someone-else')
    renderCard()
    expect(await screen.findByText('Kontrak & honor')).toBeInTheDocument()
  })

  it('is visible for self even without payroll.read', async () => {
    login([], 'u-sandri')
    renderCard()
    expect(await screen.findByText('Kontrak & honor')).toBeInTheDocument()
  })
})

describe('ContractCard — masked bank number', () => {
  it('shows whatever the server already masked, without payroll.bank.read', async () => {
    login(['payroll.read'], 'someone-else')
    renderCard()
    expect(await screen.findByText('BCA ····4321')).toBeInTheDocument()
  })
})

describe('ContractCard — bank number omit/clear/replace (review fix: no data loss)', () => {
  it('without payroll.bank.read: leaving the field blank omits it from the payload', async () => {
    login(['payroll.read', 'payroll.update'], 'someone-else')
    renderCard()
    await userEvent.click(await screen.findByRole('button', { name: 'Ubah kontrak' }))
    expect(screen.getByPlaceholderText('Kosongkan untuk tetap memakai nomor ····1234')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Selesai' }))
    await waitFor(() => expect(putBodies).toHaveLength(1))
    expect('bank_account_number' in putBodies[0]).toBe(false)
  })

  it('without payroll.bank.read: typing a new number sends it explicitly', async () => {
    login(['payroll.read', 'payroll.update'], 'someone-else')
    renderCard()
    await userEvent.click(await screen.findByRole('button', { name: 'Ubah kontrak' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Nomor rekening gaji' }), '9999988888')
    await userEvent.click(screen.getByRole('button', { name: 'Selesai' }))
    await waitFor(() => expect(putBodies).toHaveLength(1))
    expect(putBodies[0].bank_account_number).toBe('9999988888')
  })

  it('with payroll.bank.read: clearing the visible full number explicitly clears it (sends null)', async () => {
    login(['payroll.read', 'payroll.update', 'payroll.bank.read'], 'someone-else')
    renderCard()
    await userEvent.click(await screen.findByRole('button', { name: 'Ubah kontrak' }))
    const input = screen.getByRole('textbox', { name: 'Nomor rekening gaji' })
    await userEvent.clear(input)
    await userEvent.click(screen.getByRole('button', { name: 'Selesai' }))
    await waitFor(() => expect(putBodies).toHaveLength(1))
    expect(putBodies[0].bank_account_number).toBeNull()
  })
})

describe('ContractCard — "Ubah kontrak" gated by payroll.update', () => {
  it('read-only viewer never sees the edit button', async () => {
    login(['payroll.read'], 'someone-else')
    renderCard()
    await screen.findByText('Kontrak & honor')
    expect(screen.queryByRole('button', { name: 'Ubah kontrak' })).not.toBeInTheDocument()
  })

  it('with payroll.update: add a component filtered by audience, gp is required, saves payload', async () => {
    login(['payroll.read', 'payroll.update'], 'someone-else')
    renderCard()
    await userEvent.click(await screen.findByRole('button', { name: 'Ubah kontrak' }))

    // tj is coach-only AND head-coach-only; isHeadCoach=false here, so it must not be addable.
    expect(screen.queryByRole('button', { name: /Tunjangan Head Coach/ })).not.toBeInTheDocument()
    // tr is audience "both" and not yet on the contract -> addable.
    await userEvent.click(screen.getByRole('button', { name: /Uang transport/ }))

    await userEvent.click(screen.getByRole('button', { name: 'Selesai' }))
    await waitFor(() => expect(putBodies).toHaveLength(1))
    const codes = (putBodies[0].components as Array<{ code: string }>).map((c) => c.code)
    expect(codes).toEqual(['gp', 's3', 'tr'])
    // The viewer cannot see the bank number and left it blank -> the key is
    // omitted entirely (not sent as null, which would clear it); the server
    // fills it back in from the existing version (contract §Frontend review fix).
    expect(putBodies[0].bank_account_number).toBeUndefined()
  })

  it('gp amount is required (> 0) before saving', async () => {
    login(['payroll.read', 'payroll.update'], 'someone-else')
    renderCard()
    await userEvent.click(await screen.findByRole('button', { name: 'Ubah kontrak' }))
    const gpInput = screen.getByRole('textbox', { name: 'Tarif khusus Gaji pokok' })
    await userEvent.clear(gpInput)
    await userEvent.click(screen.getByRole('button', { name: 'Selesai' }))
    expect(await screen.findByText('Gaji pokok wajib diisi lebih dari 0.')).toBeInTheDocument()
    expect(putBodies).toHaveLength(0)
  })

  it('removing a component drops it from the save payload', async () => {
    login(['payroll.read', 'payroll.update'], 'someone-else')
    renderCard()
    await userEvent.click(await screen.findByRole('button', { name: 'Ubah kontrak' }))
    await userEvent.click(screen.getByRole('button', { name: 'Hapus komponen Sesi reguler 3 jam' }))
    await userEvent.click(screen.getByRole('button', { name: 'Selesai' }))
    await waitFor(() => expect(putBodies).toHaveLength(1))
    const codes = (putBodies[0].components as Array<{ code: string }>).map((c) => c.code)
    expect(codes).toEqual(['gp'])
  })
})

describe('ContractCard — "berlaku mulai" note', () => {
  it('a cycle change note mentions the next period start while editing', async () => {
    login(['payroll.read', 'payroll.update'], 'someone-else')
    renderCard()
    await userEvent.click(await screen.findByRole('button', { name: 'Ubah kontrak' }))
    expect(screen.getByText(/berlaku mulai periode honor berikutnya \(26 Jan 2027\)/)).toBeInTheDocument()
  })

  it('a first contract (no current version) notes "berlaku mulai periode ini" with the date', async () => {
    server.use(
      ...ROOTS.map((root) =>
        http.get(`${root}/payroll/contracts/coach/dani`, () =>
          HttpResponse.json({ data: { ...CONTRACT, current: null, is_first: true }, message: 'ok' }),
        ),
      ),
    )
    login(['payroll.read', 'payroll.update'], 'someone-else')
    renderCard({ personId: 'dani', selfUserId: 'u-dani' })
    await userEvent.click(await screen.findByRole('button', { name: 'Ubah kontrak' }))
    expect(await screen.findByText(/berlaku mulai periode ini \(26 Des 2026\)\./)).toBeInTheDocument()
  })
})
