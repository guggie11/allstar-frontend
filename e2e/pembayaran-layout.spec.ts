import { test, expect, type Page } from '@playwright/test'

/**
 * Tata letak /pembayaran (kontrak pembayaran.md, desain Pembayaran.dc.html)
 * — API dipalsukan lewat page.route (CI tidak punya backend berjalan).
 * Diuji di 1440, 820 (hasTouch) dan 390 (isMobile): tanpa scroll horizontal,
 * target sentuh utama >=44px di pointer:coarse.
 */

const WIDTHS: Array<{ name: string; width: number; height: number; hasTouch: boolean; isMobile: boolean }> = [
  { name: '1440', width: 1440, height: 1000, hasTouch: false, isMobile: false },
  { name: '820', width: 820, height: 1300, hasTouch: true, isMobile: false },
  { name: '390', width: 390, height: 1400, hasTouch: true, isMobile: true },
]

function paymentsResponse(overrides: Record<string, unknown> = {}) {
  return {
    kids: [
      { athlete_id: 'medina', name: 'Medina Qurani', initials: 'MQ', color: '#d8452a', class_text: 'Reguler Weekday · Canopus 1', fee_month: 350000, status: 'belum' },
      { athlete_id: 'rafa', name: 'Rafa Qurani', initials: 'RQ', color: '#2f5f85', class_text: 'Reguler Weekend · Swift', fee_month: 450000, status: 'terlambat' },
    ],
    summary: { total_unpaid: 900000, late_text: '1 tagihan terlambat · Rafa Desember', pending_count: 0, pending_amount: 0, next_due: '10 JAN 2027' },
    active_bills: [
      { invoice_id: 'rafa-des', athlete_id: 'rafa', athlete_name: 'Rafa Qurani', athlete_initials: 'RQ', color: '#2f5f85', title: 'Iuran Desember 2026', program_level_text: 'Reguler Weekend · Swift · jatuh tempo 10 Des 2026', due_date: '2026-12-10', amount: 450000, status: 'terlambat', reject_reason: 'Nominal kurang Rp 50.000' },
      { invoice_id: 'medina-jan', athlete_id: 'medina', athlete_name: 'Medina Qurani', athlete_initials: 'MQ', color: '#d8452a', title: 'Iuran Januari 2027', program_level_text: 'Reguler Weekday · Canopus 1 · jatuh tempo 10 Jan 2027', due_date: '2027-01-10', amount: 350000, status: 'belum', reject_reason: null },
    ],
    history: [
      { submission_id: 'h1', date: '4 Des 2026', title: 'Iuran Desember 2026', kids_text: 'Medina', amount: 350000, status: 'diterima', reject_reason: null, receipt_available: true },
    ],
    rules: {
      due_day: 10,
      prices: [
        { program_name: 'Reguler', class_level_name: 'Weekday', amount: 350000 },
        { program_name: 'Reguler', class_level_name: 'Weekend', amount: 450000 },
        { program_name: 'Privat', class_level_name: '', amount: 900000 },
      ],
      no_late_fee: true,
      no_sibling_discount: true,
    },
    bank_account: { bank_name: 'BCA', account_number: '1234567890', account_holder: 'Allstar Inline Skate' },
    ...overrides,
  }
}

async function mockBackend(page: Page, overrides: Record<string, unknown> = {}) {
  await page.route('**/api/v1/auth/refresh', (route) => route.fulfill({ json: { data: { access_token: 'test-token' }, message: 'OK' } }))
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({ json: { data: { id: 'u1', name: 'Hendra Qurani', email: 'hendra@contoh.id', status: 'active', roles: [], permissions: [] }, message: 'OK' } }),
  )
  await page.route('**/api/v1/settings/public', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/menus/my-menu**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/notifications/**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/family/payments', (route) => {
    if (route.request().method() === 'POST') {
      return route.fulfill({ json: { data: paymentsResponse(overrides), message: 'OK' } })
    }
    return route.fulfill({ json: { data: paymentsResponse(overrides), message: 'OK' } })
  })
  await page.route('**/api/v1/family/payments/dispensation-request', (route) => route.fulfill({ json: { data: null, message: 'OK' } }))
}

async function noOverflow(page: Page) {
  const hasHScroll = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
  expect(hasHScroll, 'tidak boleh ada scroll horizontal').toBe(false)
}

async function assertTouchTargets(page: Page, selectors: string[]) {
  for (const sel of selectors) {
    const locator = page.locator(sel)
    const count = await locator.count()
    expect(count, `${sel}: tidak ditemukan satupun`).toBeGreaterThan(0)
    for (let i = 0; i < count; i++) {
      const box = await locator.nth(i).boundingBox()
      expect(box, `${sel}[${i}] harus punya bounding box`).not.toBeNull()
      if (box) expect(box.height, `${sel}[${i}] tinggi ${box.height}px < 44px`).toBeGreaterThanOrEqual(44)
    }
  }
}

function shot(name: string): string {
  return test.info().outputPath(`${name}.png`)
}

for (const w of WIDTHS) {
  test.describe(`tata letak /pembayaran @ ${w.name}`, () => {
    test.use({ viewport: { width: w.width, height: w.height }, hasTouch: w.hasTouch, isMobile: w.isMobile })

    test(`header, ringkasan, tagihan aktif, riwayat (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/pembayaran')
      await expect(page.getByRole('heading', { name: 'Pembayaran', exact: true })).toBeVisible()
      await expect(page.getByRole('region', { name: 'Ringkasan tagihan' })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Tagihan aktif' })).toBeVisible()
      await expect(page.getByText('Rafa · Iuran Desember 2026')).toBeVisible()
      await expect(page.getByText(/Nominal kurang Rp 50.000/)).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Riwayat pembayaran' })).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: shot(`pb-page-${w.name}`), fullPage: true })
    })

    test(`pilih tagihan lalu bayar: form transfer muncul (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/pembayaran')
      await expect(page.getByText('Rafa · Iuran Desember 2026')).toBeVisible()
      await page.getByRole('checkbox', { name: /Pilih Rafa Iuran Desember/ }).click()
      await page.getByRole('button', { name: /^Bayar Rp/ }).click()
      await expect(page.getByRole('heading', { name: 'Bayar dengan transfer bank' })).toBeVisible()
      await expect(page.getByText('BCA · 1234567890')).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: shot(`pb-form-${w.name}`), fullPage: true })
    })

    test(`kirim bukti tanpa file menampilkan error (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/pembayaran')
      await page.getByRole('checkbox', { name: /Pilih Rafa Iuran Desember/ }).click()
      await page.getByRole('button', { name: /^Bayar Rp/ }).click()
      await page.getByLabel('Nama pengirim di rekening').fill('Hendra Qurani')
      await page.getByRole('button', { name: 'Kirim bukti transfer' }).click()
      await expect(page.getByRole('alert')).toContainText('Unggah bukti transfer dulu.')
    })

    test(`rekening belum diatur menolak pembayaran (${w.name})`, async ({ page }) => {
      await mockBackend(page, { bank_account: null })
      await page.goto('/pembayaran')
      await page.getByRole('checkbox', { name: /Pilih Rafa Iuran Desember/ }).click()
      await page.getByRole('button', { name: /^Bayar Rp/ }).click()
      await expect(page.getByText('Rekening klub belum diatur. Hubungi admin.')).toBeVisible()
    })

    test(`target sentuh >=44px (${w.name})`, async ({ page }) => {
      test.skip(!w.hasTouch, 'hanya relevan di pointer:coarse')
      await mockBackend(page)
      await page.goto('/pembayaran')
      await expect(page.getByRole('heading', { name: 'Pembayaran', exact: true })).toBeVisible()
      await assertTouchTargets(page, ['.pb-check', '.pb-btn-outline'])
    })
  })
}

test.describe('dispensasi', () => {
  test('tombol ajukan dispensasi menampilkan konfirmasi', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/pembayaran')
    await page.getByRole('button', { name: 'Ajukan dispensasi' }).click()
    await expect(page.getByText('Permintaan terkirim ke admin ✓')).toBeVisible()
  })
})
