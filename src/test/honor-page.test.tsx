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
  { code: 'tj', name: 'Tunjangan Head Coach', type: 'TETAP', unit: null, source: 'Tarif bawaan', audience: 'coach', default_rate: null, order_index: 1, used_count: 0 },
]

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

let patchedRates: Record<string, unknown>[]
let putSettingsBodies: Record<string, unknown>[]

beforeEach(() => {
  patchedRates = []
  putSettingsBodies = []
  server.use(
    ...ROOTS.flatMap((root) => [
      http.get(`${root}/payroll/settings`, () => HttpResponse.json({ data: SETTINGS, message: 'ok' })),
      http.get(`${root}/payroll/components`, () => HttpResponse.json({ data: COMPONENTS, message: 'ok' })),
      http.put(`${root}/payroll/settings`, async ({ request }) => {
        putSettingsBodies.push((await request.json()) as Record<string, unknown>)
        return HttpResponse.json({ data: SETTINGS, message: 'ok' })
      }),
      http.patch(`${root}/payroll/components/:code`, async ({ request, params }) => {
        const body = (await request.json()) as Record<string, unknown>
        patchedRates.push({ code: params.code, ...body })
        return HttpResponse.json({ data: { ...COMPONENTS[1], default_rate: body.default_rate }, message: 'ok' })
      }),
    ]),
  )
})

describe('HonorPage — komponen honor', () => {
  it('shows "Belum diatur" for a component with no default rate (amber)', async () => {
    login(['payroll.read'])
    renderPage()
    expect(await screen.findByText('Belum diatur')).toBeInTheDocument()
  })

  it('with payroll.update, an unset rate still shows the amber "Belum diatur" hint in the edit input', async () => {
    login(['payroll.read', 'payroll.update'])
    renderPage()
    const input = await screen.findByRole('textbox', { name: 'Tarif Tunjangan Head Coach' })
    expect(input).toHaveAttribute('placeholder', 'Belum diatur')
  })

  it('shows the SUMBER ANGKA column instead of SATUAN, with the catalog source text', async () => {
    login(['payroll.read'])
    renderPage()
    expect(await screen.findByText('SUMBER ANGKA')).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'SATUAN' })).not.toBeInTheDocument()
    expect(screen.getAllByText('Tarif bawaan').length).toBeGreaterThan(0)
  })

  it('shows DIPAKAI n ORANG per component', async () => {
    login(['payroll.read'])
    renderPage()
    expect(await screen.findByText('4 ORANG')).toBeInTheDocument()
  })

  it('without payroll.update, tarif bawaan is read-only text (no input)', async () => {
    login(['payroll.read'])
    renderPage()
    await screen.findByText('Sesi reguler 3 jam')
    expect(screen.queryByRole('textbox', { name: 'Tarif Sesi reguler 3 jam' })).not.toBeInTheDocument()
  })

  it('with payroll.update, editing a rate PATCHes /payroll/components/{code} on blur', async () => {
    login(['payroll.read', 'payroll.update'])
    renderPage()
    const input = await screen.findByRole('textbox', { name: 'Tarif Sesi reguler 3 jam' })
    await userEvent.clear(input)
    await userEvent.type(input, '150000')
    await userEvent.tab()
    await waitFor(() => expect(patchedRates).toHaveLength(1))
    expect(patchedRates[0]).toEqual({ code: 's3', default_rate: 150000 })
  })

  it('gp has no rate input — it is edited per-contract, not here', async () => {
    login(['payroll.read', 'payroll.update'])
    renderPage()
    await screen.findByText('Gaji pokok')
    expect(screen.queryByRole('textbox', { name: 'Tarif Gaji pokok' })).not.toBeInTheDocument()
    expect(screen.getByText('Per orang, sesuai kontrak')).toBeInTheDocument()
  })
})

describe('HonorPage — siklus bayar', () => {
  it('changing the cycle resets cutoff/payday to that cycle\'s defaults, then PUT on save', async () => {
    login(['payroll.read', 'payroll.update'])
    renderPage()
    await screen.findByText('Gaji pokok')
    await userEvent.click(screen.getByRole('radio', { name: 'Mingguan' }))
    await userEvent.click(screen.getByRole('button', { name: 'Simpan siklus' }))
    await waitFor(() => expect(putSettingsBodies).toHaveLength(1))
    expect(putSettingsBodies[0]).toEqual({ cycle: 'mingguan', cutoff: 'jumat', payday: 'senin' })
  })

  it('without payroll.update the cycle is read-only text, no segmented control', async () => {
    login(['payroll.read'])
    renderPage()
    await screen.findByText('Gaji pokok')
    expect(screen.queryByRole('radio', { name: 'Mingguan' })).not.toBeInTheDocument()
    expect(screen.getByText(/Bulanan/)).toBeInTheDocument()
  })

  it('a scheduled cycle change shows a "berlaku mulai" notice', async () => {
    server.use(
      ...ROOTS.map((root) =>
        http.get(`${root}/payroll/settings`, () =>
          HttpResponse.json({
            data: { ...SETTINGS, scheduled: { id: 'v2', cycle: 'mingguan', cutoff: 'jumat', payday: 'senin', effective_from: '2026-12-26' } },
            message: 'ok',
          }),
        ),
      ),
    )
    login(['payroll.read'])
    renderPage()
    expect(await screen.findByText(/berlaku mulai 26 Des 2026/)).toBeInTheDocument()
  })
})
