import { test, expect, type Page } from '@playwright/test'

/**
 * Tata letak /keuangan/tarif "Tarif" (kontrak tarif.md, design v4 papan
 * 5-manajemen) — API dipalsukan lewat page.route (CI tidak punya backend
 * berjalan). Diuji di 1440 (desktop), 820 (tablet, hasTouch) dan 390
 * (mobile, isMobile): tanpa scroll horizontal dan target sentuh >=44px di
 * pointer:coarse.
 */

const WIDTHS: Array<{ name: string; width: number; height: number; hasTouch: boolean; isMobile: boolean }> = [
  { name: '1440', width: 1440, height: 900, hasTouch: false, isMobile: false },
  { name: '820', width: 820, height: 1180, hasTouch: true, isMobile: false },
  { name: '390', width: 390, height: 844, hasTouch: true, isMobile: true },
]

const LEVELS = [
  { id: 'swift', name: 'Swift', description: null, order_index: 0, is_active: true, used: 0, tier_id: 'beginner', capacity: null, alias: null, sessions_per_month: 8, coaches: [], discipline_ids: [], member_count: 20, program_schedules: [], program_ids: [], promo_attendance_pct: 80, promo_material_pct: 100, promo_min_months: 4, promo_exam: true },
  { id: 'c1', name: 'Canopus 1', description: null, order_index: 1, is_active: true, used: 0, tier_id: 'intermediate', capacity: null, alias: null, sessions_per_month: 8, coaches: [], discipline_ids: [], member_count: 10, program_schedules: [], program_ids: [], promo_attendance_pct: 80, promo_material_pct: 100, promo_min_months: 4, promo_exam: true },
  { id: 'sirius', name: 'Sirius', description: null, order_index: 2, is_active: true, used: 0, tier_id: 'advance', capacity: null, alias: null, sessions_per_month: 4, coaches: [], discipline_ids: [], member_count: 13, program_schedules: [], program_ids: [], promo_attendance_pct: 80, promo_material_pct: 100, promo_min_months: 4, promo_exam: true },
]
const TIERS = [
  { id: 'beginner', name: 'Beginner', description: null, order_index: 0, is_active: true, used: 0, color: '#7ba7c7' },
  { id: 'intermediate', name: 'Intermediate', description: null, order_index: 1, is_active: true, used: 0, color: '#2f5f85' },
  { id: 'advance', name: 'Advance', description: null, order_index: 2, is_active: true, used: 0, color: '#1b1c1e' },
]
const PROGRAMS = [
  { id: 'weekday', name: 'Reguler Weekday', description: null, order_index: 0, is_active: true, used: 0, kind: 'regular', level_ids: [], slots: [],
    schedule: { days: [0, 3], start_time: '16:00', end_time: '18:00', venue_id: null, together: true, by_appointment: false, overrides: [], text: 'Sen & Kam 16:00-18:00' }, schedule_text: 'Sen & Kam 16:00-18:00' },
  { id: 'weekend', name: 'Reguler Weekend', description: null, order_index: 1, is_active: true, used: 0, kind: 'regular', level_ids: [], slots: [],
    schedule: { days: [5, 6], start_time: '10:00', end_time: '14:00', venue_id: null, together: true, by_appointment: false, overrides: [], text: 'Sab & Min 10:00-14:00' }, schedule_text: 'Sab & Min 10:00-14:00' },
  { id: 'privat', name: 'Privat', description: null, order_index: 2, is_active: true, used: 0, kind: 'private', level_ids: [], slots: [],
    schedule: { days: [], start_time: null, end_time: null, venue_id: null, together: false, by_appointment: true, overrides: [], text: 'Sesuai janji' }, schedule_text: 'Sesuai janji' },
]

function pair(class_level_id: string, class_level_name: string, program_id: string, program_name: string, current_price: number, active_count = 3, open = true) {
  return { class_level_id, class_level_name, program_id, program_name, open, active_count, current_price, scheduled_price: null }
}
const PAIRS = [
  pair('swift', 'Swift', 'weekday', 'Reguler Weekday', 300000, 3), pair('swift', 'Swift', 'weekend', 'Reguler Weekend', 450000, 15), pair('swift', 'Swift', 'privat', 'Privat', 850000, 0),
  pair('c1', 'Canopus 1', 'weekday', 'Reguler Weekday', 350000, 1), pair('c1', 'Canopus 1', 'weekend', 'Reguler Weekend', 450000, 4), pair('c1', 'Canopus 1', 'privat', 'Privat', 900000, 0),
  pair('sirius', 'Sirius', 'weekday', 'Reguler Weekday', 450000, 3), pair('sirius', 'Sirius', 'weekend', 'Reguler Weekend', 550000, 9), pair('sirius', 'Sirius', 'privat', 'Privat', 1000000, 1),
]

const FEES = { privat_sesi: 450000, fun_holiday: 450000, street_rolling: 100000, denda: null as number | null }

const CURRENT_VERSION = {
  id: 'v-current', effective_month: '2026-07-01', status: 'BERLAKU',
  fees: FEES, notify_parents: true, notified_count: 40, created_at: '2026-06-01T00:00:00Z', cancelled_at: null, can_cancel: false,
}

const KPIS = { active_athletes: 45, monthly_billing_now: 10_000_000, avg_per_athlete: 222222, cheapest_price: 300000, most_expensive_price: 1000000 }

function tariffsResponse(overrides: Record<string, unknown> = {}) {
  return {
    current: CURRENT_VERSION,
    scheduled: null,
    history: [CURRENT_VERSION],
    pairs: PAIRS,
    effective_options: ['2027-02-01', '2027-03-01', '2027-04-01'],
    kpis: KPIS,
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
  await page.route('**/api/v1/training/tiers', (route) => route.fulfill({ json: { data: TIERS, message: 'OK' } }))
  await page.route('**/api/v1/training/programs', (route) => route.fulfill({ json: { data: PROGRAMS, message: 'OK' } }))
  await page.route('**/api/v1/finance/tariffs', (route) => route.fulfill({ json: { data: tariffsResponse(overrides), message: 'OK' } }))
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
  test.describe(`tata letak /keuangan/tarif @ ${w.name}`, () => {
    test.use({ viewport: { width: w.width, height: w.height }, hasTouch: w.hasTouch, isMobile: w.isMobile })

    test(`header, pill berlaku, matriks harga (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/keuangan/tarif')
      await expect(page.getByRole('heading', { name: 'Tarif', exact: true })).toBeVisible()
      await expect(page.getByText('BERLAKU SEJAK 1 JUL 2026')).toBeVisible()
      await expect(page.getByRole('region', { name: 'Iuran bulanan per level' })).toBeVisible()
      await expect(page.getByRole('table', { name: 'Tarif iuran per level dan program' })).toBeVisible()
      await expect(page.getByText('Tidak dibuka').first()).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: shot(`tf-page-${w.name}`), fullPage: true })
    })

    test(`mengubah harga menandai kuning + kartu tagihan terdampak (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/keuangan/tarif')
      const input = page.getByLabel('Iuran Swift Reguler Weekday per bulan')
      await input.fill('350000')
      await expect(page.getByText('1 harga diubah · belum disimpan')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Jadwalkan tarif baru' })).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: shot(`tf-changed-${w.name}`), fullPage: true })
    })

    test(`harga kosong -> ISI HARGA, tombol jadwalkan nonaktif (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/keuangan/tarif')
      const input = page.getByLabel('Iuran Swift Reguler Weekday per bulan')
      await input.fill('')
      await expect(page.getByText('ISI HARGA').first()).toBeVisible()
      await expect(page.getByText('1 harga masih kosong')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Jadwalkan tarif baru' })).toHaveAttribute('aria-disabled', 'true')
      await noOverflow(page)
    })

    test(`biaya lain: terkunci Gratis + yang bisa diubah (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/keuangan/tarif')
      await expect(page.getByRole('heading', { name: 'Biaya lain' })).toBeVisible()
      await expect(page.getByText('Biaya pendaftaran')).toBeVisible()
      await expect(page.getByText('Gratis').first()).toBeVisible()
      await expect(page.getByLabel('Latihan privat tambahan')).toBeVisible()
      await expect(page.getByLabel('Denda keterlambatan iuran')).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: shot(`tf-fees-${w.name}`), fullPage: true })
    })

    test(`dipakai di fitur: tautan vs SEGERA (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/keuangan/tarif')
      await expect(page.getByRole('link', { name: /Anggota/ })).toBeVisible()
      await expect(page.getByText('Kelola iuran')).toBeVisible()
      await expect(page.getByText('SEGERA').first()).toBeVisible()
      await noOverflow(page)
    })

    test(`riwayat tarif: status + batalkan jadwal saat terjadwal (${w.name})`, async ({ page }) => {
      const scheduled = { ...CURRENT_VERSION, id: 'v-sched', effective_month: '2027-02-01', status: 'TERJADWAL', notified_count: 5, can_cancel: true }
      await mockBackend(page, ['finance.read', 'finance.update'], { scheduled, history: [scheduled, CURRENT_VERSION] })
      await page.goto('/keuangan/tarif')
      await expect(page.getByText('TARIF BARU 1 FEB 2027')).toBeVisible()
      await expect(page.getByRole('region', { name: 'Riwayat tarif' }).getByText('TERJADWAL')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Batalkan jadwal' })).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: shot(`tf-history-${w.name}`), fullPage: true })
    })

    test(`tanpa finance.update: baca saja, tanpa bilah simpan (${w.name})`, async ({ page }) => {
      await mockBackend(page, ['finance.read'])
      await page.goto('/keuangan/tarif')
      await expect(page.getByRole('heading', { name: 'Tarif', exact: true })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Jadwalkan tarif baru' })).toHaveCount(0)
      const input = page.getByLabel('Iuran Swift Reguler Weekday per bulan')
      await expect(input).toBeDisabled()
      await noOverflow(page)
    })

    test(`target sentuh >=44px (${w.name})`, async ({ page }) => {
      test.skip(!w.hasTouch, 'hanya relevan di pointer:coarse')
      await mockBackend(page)
      await page.goto('/keuangan/tarif')
      await expect(page.getByRole('heading', { name: 'Tarif', exact: true })).toBeVisible()
      await assertTouchTargets(page, ['.tf-btn', '.tf-money', '.tf-usedby', '.tf-select'])
    })
  })
}
