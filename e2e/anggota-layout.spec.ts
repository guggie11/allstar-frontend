import { test, expect, type Page } from '@playwright/test'

/**
 * Tata letak /anggota (design v6 AnggotaManagement.dc.html) dan kartu level
 * Kelola pelatihan dengan alias/sesi-bulan/multi-coach/isi-kelas (kontrak
 * Kelas+Anggota §Kelas). API dipalsukan lewat page.route (CI-safe, tanpa
 * backend berjalan). Diuji di 1440 (desktop), 820 (tablet, hasTouch) dan 390
 * (mobile, isMobile): tidak ada scroll horizontal dan target sentuh utama
 * >=44px di pointer:coarse.
 */

const WIDTHS: Array<{ name: string; width: number; height: number; hasTouch: boolean; isMobile: boolean }> = [
  { name: '1440', width: 1440, height: 900, hasTouch: false, isMobile: false },
  { name: '820', width: 820, height: 1180, hasTouch: true, isMobile: false },
  { name: '390', width: 390, height: 844, hasTouch: true, isMobile: true },
]

const LEVELS = [
  {
    id: 'swift', name: 'Swift', description: null, order_index: 0, is_active: true, used: 0,
    tier_id: 't', capacity: 20, alias: null, sessions_per_month: 8,
    coaches: [{ id: 'cd', name: 'Coach Dani' }], discipline_ids: [], member_count: 18,
    promo_attendance_pct: 80, promo_material_pct: 100, promo_min_months: 4, promo_exam: true,
  },
  {
    id: 'c1', name: 'Canopus 1', description: null, order_index: 1, is_active: true, used: 0,
    tier_id: 't', capacity: 8, alias: 'Elite 1', sessions_per_month: 12,
    coaches: [{ id: 'cs', name: 'Coach Sandri' }, { id: 'ch', name: 'Coach Helmi' }],
    discipline_ids: [], member_count: 5,
    promo_attendance_pct: 80, promo_material_pct: 100, promo_min_months: 4, promo_exam: true,
  },
]
const PROGRAMS = [
  { id: 'weekday', name: 'Reguler Weekday', kind: 'regular', description: null, order_index: 0, is_active: true, used: 0, level_ids: ['swift', 'c1'], slots: [] },
]
const VENUES = [{ id: 'ls', name: 'Lucky Square Lt. 5', description: null, order_index: 0, is_active: true, used: 0, address: null }]
const TIERS = [{ id: 't', name: 'Pemula', description: null, order_index: 0, is_active: true, used: 0, color: '#2e9e6b' }]
const DISCS = [{ id: 'ss', name: 'Speed Slalom', description: null, order_index: 0, is_active: true, used: 0, color: null }]

const MEMBERS = [
  { id: 'm1', member_no: 'AS-26001', name: 'Kirana Dewi', age: 9, parent_name: 'Budi Dewi', level: { id: 'swift', name: 'Swift' }, program: { id: 'weekday', name: 'Reguler Weekday' }, coach: { id: 'cd', name: 'Coach Dani' }, status: 'active', since: 'Jul 2026' },
  { id: 'm2', member_no: 'AS-26002', name: 'Laras Wening', age: 12, parent_name: 'Rina Wening', level: { id: 'c1', name: 'Canopus 1' }, program: null, coach: null, status: 'cuti', since: 'Mar 2026' },
]

const SUMMARY = {
  total: 2, active: 1, cuti: 1, nonaktif: 0, new_this_month: 0, assessment_done: 1, assessment_total: 2,
  by_level: [
    { level_id: 'swift', level_name: 'Swift', capacity: 20, active: 1, cuti: 0 },
    { level_id: 'c1', level_name: 'Canopus 1', capacity: 8, active: 0, cuti: 1 },
  ],
  by_program: [{ program_id: 'weekday', program_name: 'Reguler Weekday', active: 1 }],
  issues: { no_level: 0, no_program: 1, over_capacity: 0, cuti: 1 },
}

async function mockBackend(page: Page) {
  await page.route('**/api/v1/auth/refresh', (route) => route.fulfill({ json: { data: { access_token: 'test-token' }, message: 'OK' } }))
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({ json: { data: { id: 'u1', name: 'Admin', email: 'admin@test.com', status: 'active', roles: [{ slug: 'super-admin', name: 'Super Admin' }], permissions: ['members.read', 'members.update', 'training.read', 'training.update'] }, message: 'OK' } }),
  )
  await page.route('**/api/v1/settings/public', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/menus/my-menu**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/notifications/unread-count', (route) => route.fulfill({ json: { data: { count: 0 }, message: 'OK' } }))
  await page.route('**/api/v1/notifications/**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))

  await page.route('**/api/v1/training/class-levels', (route) => route.fulfill({ json: { data: LEVELS, message: 'OK' } }))
  await page.route('**/api/v1/training/programs', (route) => route.fulfill({ json: { data: PROGRAMS, message: 'OK' } }))
  await page.route('**/api/v1/training/venues', (route) => route.fulfill({ json: { data: VENUES, message: 'OK' } }))
  await page.route('**/api/v1/training/tiers', (route) => route.fulfill({ json: { data: TIERS, message: 'OK' } }))
  await page.route('**/api/v1/training/disciplines', (route) => route.fulfill({ json: { data: DISCS, message: 'OK' } }))
  await page.route('**/api/v1/training/coaches', (route) => route.fulfill({ json: { data: [{ id: 'cd', name: 'Coach Dani' }, { id: 'cs', name: 'Coach Sandri' }, { id: 'ch', name: 'Coach Helmi' }], message: 'OK' } }))
  await page.route('**/api/v1/curriculum/categories', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))

  await page.route('**/api/v1/members/summary', (route) => route.fulfill({ json: { data: SUMMARY, message: 'OK' } }))
  await page.route(/\/api\/v1\/members\?/, (route) => route.fulfill({ json: { data: { items: MEMBERS, total: MEMBERS.length, page: 1, page_size: 12 }, message: 'OK' } }))
  await page.route(/\/api\/v1\/members\/(m1|m2)$/, (route) => {
    const id = route.request().url().split('/').pop()
    const m = MEMBERS.find((x) => x.id === id)!
    route.fulfill({
      json: {
        data: {
          ...m,
          phone: '0812-xxxx-1200',
          family: { parent_name: m.parent_name, phone: '0812-xxxx-1200', siblings: [], accounts_note: 'Ayah & ibu, 2 akun aktif' },
          events: [{ id: 'e1', kind: 'status', from_value: null, to_value: 'active', reason: null, by_user_name: 'Admin · Rina', at: '3 Des' }],
        },
        message: 'OK',
      },
    })
  })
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
      if (box) expect(box.height, `${sel}[${i}] tinggi ${box.height}px < 44px`).toBeGreaterThanOrEqual(44)
    }
  }
}

function shot(name: string): string {
  return test.info().outputPath(`${name}.png`)
}

for (const w of WIDTHS) {
  test.describe(`tata letak /anggota @ ${w.name}`, () => {
    test.use({ viewport: { width: w.width, height: w.height }, hasTouch: w.hasTouch, isMobile: w.isMobile })

    test(`daftar + KPI + detail panel (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/anggota')
      await expect(page.getByRole('heading', { name: 'Anggota' })).toBeVisible()
      await expect(page.getByRole('region', { name: 'Daftar anggota' }).getByText('Kirana Dewi')).toBeVisible()
      await expect(page.getByText('Anggota aktif')).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: shot(`am-list-${w.name}`), fullPage: true })

      await page.getByRole('region', { name: 'Daftar anggota' }).getByText('Laras Wening').click()
      await expect(page.getByRole('heading', { name: 'Laras Wening' })).toBeVisible()
      await noOverflow(page)
      await page.locator('.am-detail').screenshot({ path: shot(`am-detail-${w.name}`) })

      if (w.hasTouch) {
        await assertTouchTargets(page, ['.am-tab', '.am-mode'])
      }
    })

    test(`dialog status cuti wajib alasan (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/anggota')
      await page.getByRole('region', { name: 'Daftar anggota' }).getByText('Kirana Dewi').click()
      await page.getByRole('tab', { name: 'Status' }).click()
      await page.getByRole('button', { name: 'Ajukan cuti' }).click()
      await expect(page.getByRole('alert')).toContainText(/alasan cuti wajib/i)
      await noOverflow(page)
      await page.locator('.am-detail').screenshot({ path: shot(`am-status-dialog-${w.name}`) })
    })

    test(`kartu level Kelola pelatihan: alias, sesi/bulan, multi-coach, isi kelas (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/training')
      await expect(page.getByRole('heading', { name: 'Kelola pelatihan' })).toBeVisible()
      await page.getByRole('button', { name: /^L2/ }).click()
      const card = page.locator('.tp-level')
      await expect(card.getByText('(Elite 1)')).toBeVisible()
      await expect(card.getByText('12 SESI/BULAN')).toBeVisible()
      await expect(card.getByText('Coach: Coach Sandri, Coach Helmi')).toBeVisible()
      await expect(card.getByText('5/8')).toBeVisible()
      await noOverflow(page)
      await card.screenshot({ path: shot(`ka-level-card-${w.name}`) })
    })
  })
}
