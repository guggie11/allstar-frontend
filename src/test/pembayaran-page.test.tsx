import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { apiClient } from '@/shared/api/client'
import { useAuthStore } from '@/features/auth/store'
import { PembayaranPage } from '@/pages/pembayaran'
import type { ParentPaymentsPage } from '@/features/finance/queries'

const ROOTS = ['http://localhost:8000/api/v1', 'http://localhost/api/v1', 'http://localhost:3000/api/v1']

function paymentsPage(overrides: Partial<ParentPaymentsPage> = {}): ParentPaymentsPage {
  return {
    kids: [
      { athlete_id: 'medina', name: 'Medina Qurani', initials: 'MQ', color: '#d8452a', class_text: 'Reguler Weekday · Canopus 1', fee_month: 350000, status: 'belum' },
      { athlete_id: 'rafa', name: 'Rafa Qurani', initials: 'RQ', color: '#2f5f85', class_text: 'Reguler Weekend · Swift', fee_month: 450000, status: 'terlambat' },
    ],
    summary: { total_unpaid: 900000, late_text: '1 tagihan terlambat · Rafa Desember', pending_count: 0, pending_amount: 0, next_due: '10 Jan 2027' },
    active_bills: [
      { invoice_id: 'rafa-des', athlete_id: 'rafa', athlete_name: 'Rafa Qurani', athlete_initials: 'RQ', color: '#2f5f85', title: 'Iuran Desember 2026', program_level_text: 'Reguler Weekend · Swift · jatuh tempo 10 Des 2026', due_date: '2026-12-10', amount: 450000, status: 'terlambat', reject_reason: 'Nominal kurang Rp 50.000' },
      { invoice_id: 'medina-jan', athlete_id: 'medina', athlete_name: 'Medina Qurani', athlete_initials: 'MQ', color: '#d8452a', title: 'Iuran Januari 2027', program_level_text: 'Reguler Weekday · Canopus 1 · jatuh tempo 10 Jan 2027', due_date: '2027-01-10', amount: 350000, status: 'belum', reject_reason: null },
    ],
    history: [],
    rules: { due_day: 10, prices: [{ program_name: 'Reguler', class_level_name: 'Weekday', amount: 350000 }], no_late_fee: true, no_sibling_discount: true },
    bank_account: { bank_name: 'BCA', account_number: '1234567890', account_holder: 'Allstar Inline Skate' },
    sender_name_default: 'Hendra Qurani',
    ...overrides,
  }
}

function login() {
  useAuthStore.setState({
    user: { id: 'me', name: 'Hendra Qurani', email: 'hendra@x', status: 'active', roles: [], permissions: [] } as never,
    isAuthenticated: true,
  })
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <PembayaranPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function pngFile(name = 'bukti.png'): File {
  return new File([new Uint8Array([137, 80, 78, 71])], name, { type: 'image/png' })
}

let submitBody: { invoice_ids: string[]; sender_name: string; transfer_date: string; fileName: string } | null
let dispBodies: Record<string, unknown>[] = []

beforeEach(() => {
  submitBody = null
  dispBodies = []
  server.use(
    ...ROOTS.flatMap((root) => [
      http.get(`${root}/family/payments`, () => HttpResponse.json({ data: paymentsPage(), message: 'ok' })),
      http.post(`${root}/family/payments/dispensation-request`, async ({ request }) => {
        dispBodies.push((await request.json()) as Record<string, unknown>)
        return HttpResponse.json({ data: null, message: 'Admin akan menghubungi Anda.' }, { status: 201 })
      }),
    ]),
  )
  // apiClient.post untuk unggah bukti (body FormData) di-intercept di LEVEL
  // INI (bukan lewat MSW/jsdom XHR) — bug kompatibilitas MSW + jsdom +
  // FormData multipart yang berbeda perilaku antar versi Node (lihat catatan
  // sama di profil-anak.test.tsx); payload FormData asli (invoice_ids
  // berulang, sender_name, transfer_date, file) sudah diuji lewat Playwright
  // di e2e/pembayaran-layout.spec.ts + smoke FE<->BE nyata.
  const originalPost = apiClient.post.bind(apiClient)
  vi.spyOn(apiClient, 'post').mockImplementation(((url: string, data?: unknown, config?: unknown) => {
    if (url === '/family/payments' && data instanceof FormData) {
      submitBody = {
        invoice_ids: data.getAll('invoice_ids') as string[],
        sender_name: data.get('sender_name') as string,
        transfer_date: data.get('transfer_date') as string,
        fileName: (data.get('file') as File).name,
      }
      return Promise.resolve({
        data: { data: { id: 'sub1', status: 'menunggu', reference: 'IURAN-RQ-DES', total_amount: 450000 }, message: 'Bukti transfer terkirim' },
        status: 201,
      } as never)
    }
    return originalPost(url, data as never, config as never)
  }) as typeof apiClient.post)
})

describe('PembayaranPage — dasar', () => {
  it('shows kid chips, summary, active bills', async () => {
    login()
    renderPage()
    expect(await screen.findByText('Rp 900.000')).toBeInTheDocument()
    expect(screen.getByText('Rafa · Iuran Desember 2026')).toBeInTheDocument()
    expect(screen.getByText('Medina · Iuran Januari 2027')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Tampilkan anak' }).textContent).toContain('Medina')
  })

  it('shows the reject reason on the overdue bill', async () => {
    login()
    renderPage()
    await screen.findByText('Rafa · Iuran Desember 2026')
    expect(screen.getByText('Nominal kurang Rp 50.000')).toBeInTheDocument()
  })
})

describe('PembayaranPage — alur bayar', () => {
  it('pick a bill then Bayar opens the transfer form with bank + reference', async () => {
    login()
    renderPage()
    await screen.findByText('Rafa · Iuran Desember 2026')
    await userEvent.click(screen.getByRole('checkbox', { name: /Pilih Rafa Iuran Desember/ }))
    await userEvent.click(screen.getByRole('button', { name: /^Bayar Rp/ }))
    expect(await screen.findByRole('heading', { name: 'Bayar dengan transfer bank' })).toBeInTheDocument()
    expect(screen.getByText('BCA · 1234567890')).toBeInTheDocument()
    expect(screen.getByText(/IURAN-RQ-DES/)).toBeInTheDocument()
  })

  it('prefills "Nama pengirim" with sender_name_default (still editable)', async () => {
    login()
    renderPage()
    await screen.findByText('Rafa · Iuran Desember 2026')
    await userEvent.click(screen.getByRole('checkbox', { name: /Pilih Rafa Iuran Desember/ }))
    await userEvent.click(screen.getByRole('button', { name: /^Bayar Rp/ }))
    expect(await screen.findByLabelText('Nama pengirim di rekening')).toHaveValue('Hendra Qurani')
  })

  it('requires sender name before the file error shows', async () => {
    login()
    renderPage()
    await screen.findByText('Rafa · Iuran Desember 2026')
    await userEvent.click(screen.getByRole('checkbox', { name: /Pilih Rafa Iuran Desember/ }))
    await userEvent.click(screen.getByRole('button', { name: /^Bayar Rp/ }))
    await userEvent.clear(await screen.findByLabelText('Nama pengirim di rekening'))
    await userEvent.click(screen.getByRole('button', { name: 'Kirim bukti transfer' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Isi nama pengirim.')
  })

  it('requires a proof file once sender is filled', async () => {
    login()
    renderPage()
    await screen.findByText('Rafa · Iuran Desember 2026')
    await userEvent.click(screen.getByRole('checkbox', { name: /Pilih Rafa Iuran Desember/ }))
    await userEvent.click(screen.getByRole('button', { name: /^Bayar Rp/ }))
    await screen.findByLabelText('Nama pengirim di rekening') // already prefilled with sender_name_default
    await userEvent.click(screen.getByRole('button', { name: 'Kirim bukti transfer' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Unggah bukti transfer dulu.')
  })

  it('submits multipart with invoice_ids + sender_name + transfer_date + file, then shows the sent state', async () => {
    login()
    renderPage()
    await screen.findByText('Rafa · Iuran Desember 2026')
    await userEvent.click(screen.getByRole('checkbox', { name: /Pilih Rafa Iuran Desember/ }))
    await userEvent.click(screen.getByRole('button', { name: /^Bayar Rp/ }))
    await screen.findByLabelText('Nama pengirim di rekening') // already prefilled with sender_name_default
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement
    await userEvent.upload(fileInput, pngFile())
    await userEvent.click(screen.getByRole('button', { name: 'Kirim bukti transfer' }))
    await waitFor(() => expect(submitBody).not.toBeNull())
    expect(submitBody).toEqual({ invoice_ids: ['rafa-des'], sender_name: 'Hendra Qurani', transfer_date: expect.any(String), fileName: 'bukti.png' })
    expect(await screen.findByText('Bukti terkirim, menunggu verifikasi admin')).toBeInTheDocument()
  })

  it('bank account not set -> cannot submit, shows the contract message', async () => {
    server.use(
      ...ROOTS.flatMap((root) => [
        http.get(`${root}/family/payments`, () => HttpResponse.json({ data: paymentsPage({ bank_account: null }), message: 'ok' })),
      ]),
    )
    login()
    renderPage()
    await screen.findByText('Rafa · Iuran Desember 2026')
    await userEvent.click(screen.getByRole('checkbox', { name: /Pilih Rafa Iuran Desember/ }))
    await userEvent.click(screen.getByRole('button', { name: /^Bayar Rp/ }))
    expect(await screen.findByText('Rekening klub belum diatur. Hubungi admin.')).toBeInTheDocument()
    expect(screen.queryByText('TRANSFER KE')).not.toBeInTheDocument()
  })
})

describe('PembayaranPage — dispensasi', () => {
  it('sends a dispensation request and flips the button label', async () => {
    login()
    renderPage()
    await screen.findByText('Rafa · Iuran Desember 2026')
    await userEvent.click(screen.getByRole('button', { name: 'Ajukan dispensasi' }))
    await waitFor(() => expect(dispBodies).toHaveLength(1))
    expect(await screen.findByText('Permintaan terkirim ke admin ✓')).toBeInTheDocument()
  })
})
