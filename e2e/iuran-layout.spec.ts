import { test, expect, type Page } from '@playwright/test'

/**
 * Tata letak /keuangan/iuran "Kelola iuran" (kontrak kelola-iuran.md, design
 * IuranManagement.dc.html) — API dipalsukan lewat page.route (CI tidak
 * punya backend berjalan). Shapes verified against iu-backend commit
 * 0ad6637 (schemas/finance.py, api/v1/finance/router.py). Diuji di 1440
 * (desktop), 820 (tablet, hasTouch) dan 390 (mobile, isMobile): tanpa
 * scroll horizontal dan target sentuh >=44px di pointer:coarse.
 */

const WIDTHS: Array<{ name: string; width: number; height: number; hasTouch: boolean; isMobile: boolean }> = [
  { name: '1440', width: 1440, height: 900, hasTouch: false, isMobile: false },
  { name: '820', width: 820, height: 1180, hasTouch: true, isMobile: false },
  { name: '390', width: 390, height: 844, hasTouch: true, isMobile: true },
]

const LEVELS = [
  { id: 'swift', name: 'Swift', description: null, order_index: 0, is_active: true, used: 0, tier_id: 'beginner', capacity: null, alias: null, sessions_per_month: 8, coaches: [], discipline_ids: [], member_count: 20, program_schedules: [], program_ids: [], promo_attendance_pct: 80, promo_material_pct: 100, promo_min_months: 4, promo_exam: true },
  { id: 'sirius', name: 'Sirius', description: null, order_index: 1, is_active: true, used: 0, tier_id: 'advance', capacity: null, alias: null, sessions_per_month: 4, coaches: [], discipline_ids: [], member_count: 13, program_schedules: [], program_ids: [], promo_attendance_pct: 80, promo_material_pct: 100, promo_min_months: 4, promo_exam: true },
]

function invoiceRow(athleteId: string, name: string, level: string, program: string, amount: number, status: 'belum' | 'lunas' | 'dispensasi', overdue = false, note = '') {
  return {
    id: `inv-${athleteId}`,
    athlete_id: athleteId,
    reg_no: `AS-2600${athleteId}`,
    name,
    initials: name.split(' ').map((w) => w[0]).join(''),
    level: { id: level.toLowerCase(), name: level },
    program: { id: program.toLowerCase(), name: program },
    amount,
    status,
    overdue,
    note: note || (status === 'lunas' ? 'Lunas 3 Feb · transfer' : status === 'dispensasi' ? 'Dibebaskan · disetujui admin' : 'Jatuh tempo 10 Feb'),
    last_reminded_at: null,
  }
}

const ROWS = [
  invoiceRow('1', 'Raka Pratama', 'Swift', 'Weekend', 450000, 'lunas'),
  invoiceRow('2', 'Salsa Nabila', 'Swift', 'Weekend', 450000, 'belum', true, 'Lewat jatuh tempo'),
  invoiceRow('3', 'Fajar Hidayat', 'Sirius', 'Weekend', 450000, 'belum', true, 'Lewat jatuh tempo'),
  invoiceRow('4', 'Laras Wening', 'Sirius', 'Weekend', 450000, 'dispensasi'),
]

function invoicesResponse(overrides: Record<string, unknown> = {}) {
  return {
    month: '2027-02-01',
    rows: ROWS,
    summary: {
      target: 1_800_000, collected: 450_000, pct: 25, paid_count: 1, unpaid_count: 2, unpaid_amount: 900_000,
      dispensasi_count: 1, total_count: 4, overdue: true, due_date: '2027-02-10',
      arrears: [
        { athlete_id: '2', name: 'Salsa Nabila', level: 'Swift', months: ['Jan 2027'], amount: 450000 },
        { athlete_id: '3', name: 'Fajar Hidayat', level: 'Sirius', months: ['Jan 2027', 'Des 2026'], amount: 900000 },
      ],
      monthly_rates: [
        { month: '2026-12-01', label: 'Desember 2026', lunas_pct: 90, belum_pct: 10 },
        { month: '2027-01-01', label: 'Januari 2027', lunas_pct: 80, belum_pct: 20 },
        { month: '2027-02-01', label: 'Februari 2027', lunas_pct: 25, belum_pct: 50 },
      ],
    },
    months_available: ['2026-12-01', '2027-01-01', '2027-02-01'],
    issuable_months: ['2027-02-01', '2027-03-01'],
    status_counts: { all: 4, belum: 2, lunas: 1, dispensasi: 1 },
    ...overrides,
  }
}

async function mockBackend(page: Page, permissions: string[] = ['finance.read', 'finance.update'], overrides: Record<string, unknown> = {}) {
  await page.route('**/api/v1/auth/refresh', (route) => route.fulfill({ json: { data: { access_token: 'test-token' }, message: 'OK' } }))
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({ json: { data: { id: 'u1', name: 'Admin', email: 'admin@test.com', status: 'active', roles: [], permissions }, message: 'OK' } }),
  )
  await page.route('**/api/v1/settings/public', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/menus/my-menu**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/notifications/unread-count', (route) => route.fulfill({ json: { data: { count: 0 }, message: 'OK' } }))
  await page.route('**/api/v1/notifications/**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))

  await page.route('**/api/v1/training/class-levels', (route) => route.fulfill({ json: { data: LEVELS, message: 'OK' } }))
  await page.route('**/api/v1/finance/invoices?**', (route) => route.fulfill({ json: { data: invoicesResponse(overrides), message: 'OK' } }))
  await page.route(/\/api\/v1\/finance\/invoices\/athletes\/.+$/, (route) =>
    route.fulfill({
      json: {
        data: {
          athlete_id: 'a1', name: 'Raka Pratama', parent_name: 'Budi Dewi', phone: '0812-xxxx-1200',
          other_parents: [{ name: 'Rina Dewi', phone: '0813-xxxx-1300' }],
          amount: 450000,
          period_month: '2027-02-01',
          history: [{ id: 'h1', period_month: '2027-02-01', label: 'Februari 2027', status: 'belum', amount: 450000, paid_at: null, paid_note: null, waived_reason: null }],
        },
        message: 'OK',
      },
    }),
  )
  await page.route(/\/api\/v1\/finance\/invoices\/[^/]+$/, (route) => route.fulfill({ json: { data: ROWS[0], message: 'OK' } }))
  await page.route('**/api/v1/finance/invoices/bulk', (route) => route.fulfill({ json: { data: { updated: 1, skipped: [] }, message: 'OK' } }))
  await page.route('**/api/v1/finance/invoices/remind', (route) => route.fulfill({ json: { data: { sent: 1, skipped: 0 }, message: 'OK' } }))
  await page.route('**/api/v1/finance/invoices/issue', (route) => route.fulfill({ json: { data: { created: 4, existing: 0, skipped_no_price: 0, skipped_inactive: 0 }, message: 'OK' } }))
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
  test.describe(`tata letak /keuangan/iuran @ ${w.name}`, () => {
    test.use({ viewport: { width: w.width, height: w.height }, hasTouch: w.hasTouch, isMobile: w.isMobile })

    test(`header, dashboard, tabel status, detail panel (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/keuangan/iuran')
      await expect(page.getByRole('heading', { name: 'Kelola iuran' })).toBeVisible()
      await expect(page.getByRole('link', { name: 'Tarif' })).toBeVisible()
      await expect(page.getByRole('region', { name: 'Dashboard iuran' })).toBeVisible()
      await expect(page.getByRole('region', { name: 'Tunggakan' })).toBeVisible()
      await expect(page.getByRole('region', { name: 'Status pembayaran' })).toBeVisible()
      await expect(page.getByRole('complementary', { name: 'Detail atlet' })).toBeVisible()
      await expect(page.getByText('Rina Dewi · 0813-xxxx-1300')).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: shot(`iu-page-${w.name}`), fullPage: true })
    })

    test(`filter status + pencarian (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/keuangan/iuran')
      await expect(page.getByText('Raka Pratama').first()).toBeVisible()
      await page.getByRole('button', { name: /Belum bayar/ }).click()
      await noOverflow(page)
      await page.screenshot({ path: shot(`iu-filter-${w.name}`), fullPage: true })
    })

    test(`aksi massal: pilih baris lalu Tandai lunas (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/keuangan/iuran')
      await expect(page.getByText('Raka Pratama').first()).toBeVisible()
      await page.getByRole('checkbox', { name: 'Pilih Salsa Nabila' }).check()
      await expect(page.getByText('1 atlet dipilih')).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: shot(`iu-bulkbar-${w.name}`), fullPage: true })
      await page.getByRole('button', { name: 'Tandai lunas' }).click()
      await expect(page.getByText(/ditandai lunas/)).toBeVisible()
    })

    test(`dispensasi meminta alasan (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/keuangan/iuran')
      await expect(page.getByText('Raka Pratama').first()).toBeVisible()
      const row = page.locator('.iu-row', { hasText: 'Salsa Nabila' })
      await row.getByRole('radio', { name: 'Dispensasi' }).click()
      await expect(page.getByRole('dialog', { name: 'Alasan dispensasi' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Simpan' })).toBeDisabled()
      await noOverflow(page)
    })

    test(`tanpa finance.update: baca saja (${w.name})`, async ({ page }) => {
      await mockBackend(page, ['finance.read'])
      await page.goto('/keuangan/iuran')
      await expect(page.getByRole('heading', { name: 'Kelola iuran' })).toBeVisible()
      await expect(page.getByRole('checkbox', { name: /Pilih/ })).toHaveCount(0)
      await noOverflow(page)
    })

    test(`target sentuh >=44px (${w.name})`, async ({ page }) => {
      test.skip(!w.hasTouch, 'hanya relevan di pointer:coarse')
      await mockBackend(page)
      await page.goto('/keuangan/iuran')
      await expect(page.getByRole('heading', { name: 'Kelola iuran' })).toBeVisible()
      await assertTouchTargets(page, ['.iu-bell', '.iu-month-btn'])
    })
  })
}

test.describe('keadaan kosong sebelum Februari 2027', () => {
  test('salinan kontrak + tombol Terbitkan tagihan', async ({ page }) => {
    await mockBackend(page, ['finance.read', 'finance.update'], {
      rows: [],
      summary: {
        target: 0, collected: 0, pct: 0, paid_count: 0, unpaid_count: 0, unpaid_amount: 0,
        dispensasi_count: 0, total_count: 0, overdue: false, due_date: '2027-02-10',
        arrears: [], monthly_rates: [],
      },
      months_available: [],
      issuable_months: ['2027-02-01'],
      status_counts: { all: 0, belum: 0, lunas: 0, dispensasi: 0 },
    })
    await page.goto('/keuangan/iuran')
    await expect(page.getByText(/Tagihan pertama terbit 25 Januari 2027 untuk Februari 2027/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Terbitkan tagihan' })).toBeVisible()
    await page.screenshot({ path: shot('iu-empty-1440.png') })
  })
})
