import { test, expect, type Page } from '@playwright/test'

/**
 * /training — "Jadwal mingguan" card (contract section 3, owner-approved
 * addition, not on design board 5.3). API mocked per the real FE shapes in
 * src/features/training/queries.ts (ClassLevel/Program/Tier/Venue), CI-safe.
 * 1440 (desktop), 820 (tablet, hasTouch) and 390 (mobile, isMobile).
 */

const WIDTHS: Array<{ name: string; width: number; height: number; hasTouch: boolean; isMobile: boolean }> = [
  { name: '1440', width: 1440, height: 900, hasTouch: false, isMobile: false },
  { name: '820', width: 820, height: 1180, hasTouch: true, isMobile: false },
  { name: '390', width: 390, height: 844, hasTouch: true, isMobile: true },
]

const TIERS = [{ id: 't1', name: 'Beginner', description: null, order_index: 0, is_active: true, used: 1, color: '#2e9e6b' }]
const DISCS = [{ id: 'd1', name: 'Classic Slalom', description: null, order_index: 0, is_active: true, used: 1, color: '#5b87a8' }]
const VENUES = [
  { id: 'lucky', name: 'Lucky Square Lt. 5', description: null, order_index: 0, is_active: true, used: 2, address: null },
  { id: 'tsm', name: 'Parkir P2 Trans Studio Mall', description: null, order_index: 1, is_active: true, used: 1, address: null },
]
const LEVELS = [
  {
    id: 'swift', name: 'Swift', description: null, order_index: 0, is_active: true, used: 0, tier_id: 't1', capacity: 20,
    alias: null, sessions_per_month: null, coaches: [], discipline_ids: ['d1'], member_count: 18,
    promo_attendance_pct: 75, promo_material_pct: 100, promo_min_months: 3, promo_exam: true,
  },
  {
    id: 'c1', name: 'Canopus 1', description: null, order_index: 1, is_active: true, used: 0, tier_id: 't1', capacity: 8,
    alias: null, sessions_per_month: null, coaches: [], discipline_ids: ['d1'], member_count: 5,
    promo_attendance_pct: 80, promo_material_pct: 100, promo_min_months: 4, promo_exam: true,
  },
]
const PROGRAMS = [
  {
    id: 'weekday', name: 'Reguler Weekday', description: 'Latihan rutin hari kerja', order_index: 0, is_active: true, used: 0,
    kind: 'regular', level_ids: ['swift', 'c1'],
    slots: [
      { id: 's1', weekday: 0, start_time: '16:00:00', end_time: '18:00:00', venue_id: 'lucky', class_level_id: null, is_active: true },
      { id: 's2', weekday: 3, start_time: '16:00:00', end_time: '18:00:00', venue_id: 'lucky', class_level_id: null, is_active: true },
      // Sabotage fixture: an inactive slot (program schedule changed after
      // sessions existed, kontrak §0) must not show up on the calendar.
      { id: 's1b', weekday: 0, start_time: '09:00:00', end_time: '10:00:00', venue_id: 'lucky', class_level_id: null, is_active: false },
    ],
  },
  {
    id: 'weekend', name: 'Reguler Weekend', description: 'Swift sampai 12:00', order_index: 1, is_active: true, used: 0,
    kind: 'regular', level_ids: ['swift', 'c1'],
    slots: [
      { id: 's3', weekday: 5, start_time: '10:00:00', end_time: '12:00:00', venue_id: 'lucky', class_level_id: 'swift', is_active: true },
      { id: 's4', weekday: 5, start_time: '10:00:00', end_time: '14:00:00', venue_id: 'lucky', class_level_id: 'c1', is_active: true },
      { id: 's5', weekday: 6, start_time: '10:00:00', end_time: '14:00:00', venue_id: 'lucky', class_level_id: null, is_active: true },
    ],
  },
  {
    id: 'together', name: 'Latihan bersama semua level', description: 'Setiap Rabu', order_index: 2, is_active: true, used: 0,
    kind: 'regular', level_ids: ['swift', 'c1'],
    slots: [{ id: 's6', weekday: 2, start_time: '18:30:00', end_time: '20:30:00', venue_id: 'tsm', class_level_id: null, is_active: true }],
  },
]

async function mockBackend(page: Page) {
  await page.route('**/api/v1/auth/refresh', (route) => route.fulfill({ json: { data: { access_token: 'test-token' }, message: 'OK' } }))
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({
      json: {
        data: { id: 'u1', name: 'Admin', email: 'admin@test.com', status: 'active', roles: [{ slug: 'admin', name: 'Admin' }], permissions: ['training.read', 'training.update', 'training.create', 'training.delete', 'curriculum.read'] },
        message: 'OK',
      },
    }),
  )
  await page.route('**/api/v1/settings/public', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/menus/my-menu**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/notifications/unread-count', (route) => route.fulfill({ json: { data: { count: 0 }, message: 'OK' } }))
  await page.route('**/api/v1/notifications/**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))

  await page.route('**/api/v1/training/tiers', (route) => route.fulfill({ json: { data: TIERS, message: 'OK' } }))
  await page.route('**/api/v1/training/disciplines', (route) => route.fulfill({ json: { data: DISCS, message: 'OK' } }))
  await page.route('**/api/v1/training/venues', (route) => route.fulfill({ json: { data: VENUES, message: 'OK' } }))
  await page.route('**/api/v1/training/class-levels', (route) => route.fulfill({ json: { data: LEVELS, message: 'OK' } }))
  await page.route('**/api/v1/training/programs', (route) => route.fulfill({ json: { data: PROGRAMS, message: 'OK' } }))
  await page.route('**/api/v1/training/coaches', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/curriculum/categories', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
}

async function noOverflow(page: Page) {
  const hasHScroll = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
  expect(hasHScroll, 'tidak boleh ada scroll horizontal di halaman').toBe(false)
}

function shot(name: string): string {
  return test.info().outputPath(`${name}.png`)
}

for (const w of WIDTHS) {
  test.describe(`Jadwal mingguan /training @ ${w.name}`, () => {
    test.use({ viewport: { width: w.width, height: w.height }, hasTouch: w.hasTouch, isMobile: w.isMobile })

    test(`tampil 7 kolom Senin–Minggu dengan chip jadwal (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/training')
      await expect(page.getByRole('heading', { name: 'Jadwal mingguan' })).toBeVisible()
      const weekly = page.locator('.tp-week')
      await expect(weekly.getByText('Sen').first()).toBeVisible()
      await expect(weekly.getByText('Min').first()).toBeVisible()
      await expect(weekly.getByRole('button', { name: /Reguler Weekday · Semua level/ }).first()).toBeVisible()
      await expect(weekly.getByRole('button', { name: /Reguler Weekend · Swift/ })).toBeVisible()
      await expect(page.locator('.tp-week__legend-item', { hasText: 'Lucky Square Lt. 5' })).toBeVisible()
      // Sabotage: an inactive slot (program schedule changed after sessions
      // existed, kontrak §0 upsert-in-place) must stay hidden from the calendar.
      await expect(weekly.getByRole('button', { name: /09:00–10:00/ })).toHaveCount(0)
      await noOverflow(page)
      await page.locator('.tp-week').scrollIntoViewIfNeeded()
      await page.screenshot({ path: shot(`tp-weekly-${w.name}`) })
    })

    test(`klik chip berlevel memilih level itu di jenjang leveling (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/training')
      await page.locator('.tp-week').getByRole('button', { name: /Reguler Weekend · Swift/ }).click()
      await expect(page.locator('.tp-step__card', { hasText: 'Swift' })).toHaveAttribute('aria-pressed', 'true')
    })

    test(`sabotage: filter tempat menyembunyikan chip tempat lain (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/training')
      const weekly = page.locator('.tp-week')
      await weekly.getByLabel('Tempat').selectOption('tsm')
      await expect(weekly.getByRole('button', { name: /Latihan bersama semua level/ })).toBeVisible()
      await expect(weekly.getByRole('button', { name: /Reguler Weekday/ })).toHaveCount(0)
      await noOverflow(page)
    })

    test(`sabotage: chip "Semua level" tidak bisa diklik untuk memilih level (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/training')
      const allLevelChip = page.locator('.tp-week').getByRole('button', { name: /Reguler Weekday · Semua level/ }).first()
      await expect(allLevelChip).toBeDisabled()
    })

    test(`target sentuh chip >=44px tinggi (${w.name})`, async ({ page }) => {
      test.skip(!w.hasTouch, 'hanya relevan di pointer:coarse')
      await mockBackend(page)
      await page.goto('/training')
      await expect(page.getByRole('heading', { name: 'Jadwal mingguan' })).toBeVisible()
      await expect(page.locator('.tp-week__chip').first()).toBeVisible()
      const chips = await page.locator('.tp-week__chip').all()
      expect(chips.length).toBeGreaterThan(0)
      for (const c of chips) {
        const box = await c.boundingBox()
        if (box) expect(box.height).toBeGreaterThanOrEqual(44)
      }
      await noOverflow(page)
    })
  })
}
