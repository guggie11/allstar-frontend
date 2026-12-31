import { test, expect, type Page } from '@playwright/test'

/**
 * /master-data — contract §2: segmented tab group + card lists with inline
 * edit (Level/Program/Kategori/Tempat), matching KelasManagement.dc.html
 * board 5.3. API mocked per real FE shapes (src/features/training/queries.ts,
 * aligned to wt/kp-backend 017f13d). 1440/820/390.
 */

const WIDTHS: Array<{ name: string; width: number; height: number; hasTouch: boolean; isMobile: boolean }> = [
  { name: '1440', width: 1440, height: 900, hasTouch: false, isMobile: false },
  { name: '820', width: 820, height: 1180, hasTouch: true, isMobile: false },
  { name: '390', width: 390, height: 844, hasTouch: true, isMobile: true },
]

const TIERS = [
  { id: 't1', name: 'Pemula', description: null, order_index: 0, is_active: true, used: 1, color: '#2e9e6b' },
  { id: 't2', name: 'Menengah', description: null, order_index: 1, is_active: true, used: 2, color: '#5b87a8' },
]
const DISCS = [
  { id: 'd1', name: 'Beginner', description: null, order_index: 0, is_active: true, used: 1, color: '#2e9e6b' },
  { id: 'd2', name: 'Classic Slalom', description: null, order_index: 1, is_active: true, used: 0, color: '#5b87a8' },
]
const VENUES = [
  { id: 'lucky', name: 'Lucky Square Lt. 5', description: 'Bandung', order_index: 0, is_active: true, used: 2, address: 'Bandung' },
]
const LEVELS = [
  {
    id: 'swift', name: 'Swift', description: 'Kelas dasar untuk pemula.', order_index: 0, is_active: true, used: 0,
    tier_id: 't1', capacity: 20, alias: null, sessions_per_month: null, coaches: [], discipline_ids: ['d1'],
    member_count: 18, promo_attendance_pct: 75, promo_material_pct: 100, promo_min_months: 3, promo_exam: true,
    program_ids: ['weekday'], program_schedules: [{ program_id: 'weekday', program_name: 'Reguler Weekday', text: 'Sen & Kam · 16:00–18:00 · Lucky Square Lt. 5' }],
  },
  {
    id: 'c1', name: 'Canopus 1', description: 'Tahap awal Intermediate.', order_index: 1, is_active: true, used: 0,
    tier_id: 't2', capacity: 8, alias: null, sessions_per_month: null, coaches: [{ id: 'u1', name: 'Coach Dina' }], discipline_ids: ['d1'],
    member_count: 5, promo_attendance_pct: 80, promo_material_pct: 100, promo_min_months: 4, promo_exam: true,
    program_ids: ['weekday'], program_schedules: [{ program_id: 'weekday', program_name: 'Reguler Weekday', text: 'Sen & Kam · 10:00–12:00 · Lucky Square Lt. 5' }],
  },
]
const PROGRAMS = [
  {
    id: 'weekday', name: 'Reguler Weekday', description: 'Latihan rutin hari kerja', order_index: 0, is_active: true, used: 0,
    kind: 'regular', level_ids: ['swift', 'c1'],
    slots: [
      { id: 's1', weekday: 0, start_time: '16:00:00', end_time: '18:00:00', venue_id: 'lucky', class_level_id: null, is_active: true },
      { id: 's2', weekday: 3, start_time: '16:00:00', end_time: '18:00:00', venue_id: 'lucky', class_level_id: null, is_active: true },
    ],
    schedule: { days: [0, 3], start_time: '16:00:00', end_time: '18:00:00', venue_id: 'lucky', together: true, by_appointment: false, overrides: [], text: 'Sen & Kam · 16:00–18:00 · Lucky Square Lt. 5' },
    schedule_text: 'Sen & Kam · 16:00–18:00 · Lucky Square Lt. 5',
  },
  {
    id: 'privat', name: 'Privat', description: 'Satu atlet, satu coach', order_index: 1, is_active: true, used: 0,
    kind: 'private', level_ids: [], slots: [],
    schedule: { days: [], start_time: null, end_time: null, venue_id: null, together: false, by_appointment: true, overrides: [], text: 'Sesuai janji' },
    schedule_text: 'Sesuai janji',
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
  // Item-level PATCH/DELETE (switch toggle, inline edit save, delete) — the
  // list above is a static fixture, so just echo success; UI state after a
  // round-trip isn't asserted, only that the request fires.
  await page.route('**/api/v1/training/venues/**', (route) => route.fulfill({ json: { data: VENUES[0], message: 'OK' } }))
  await page.route('**/api/v1/training/class-levels', (route) => route.fulfill({ json: { data: LEVELS, message: 'OK' } }))
  await page.route('**/api/v1/training/class-levels/**', (route) => route.fulfill({ json: { data: LEVELS[0], message: 'OK' } }))
  await page.route('**/api/v1/training/programs', (route) => route.fulfill({ json: { data: PROGRAMS, message: 'OK' } }))
  await page.route('**/api/v1/training/programs/**', (route) => route.fulfill({ json: { data: PROGRAMS[0], message: 'OK' } }))
  await page.route('**/api/v1/training/disciplines/**', (route) => route.fulfill({ json: { data: DISCS[0], message: 'OK' } }))
  await page.route('**/api/v1/training/tiers/**', (route) => route.fulfill({ json: { data: TIERS[0], message: 'OK' } }))
  await page.route('**/api/v1/training/coaches', (route) => route.fulfill({ json: { data: [{ id: 'u1', name: 'Coach Dina' }], message: 'OK' } }))
  await page.route('**/api/v1/curriculum/categories', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
}

async function noOverflow(page: Page) {
  const hasHScroll = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
  expect(hasHScroll, 'tidak boleh ada scroll horizontal').toBe(false)
}

function shot(name: string): string {
  return test.info().outputPath(`${name}.png`)
}

for (const w of WIDTHS) {
  test.describe(`/master-data — kartu inline-edit @ ${w.name}`, () => {
    test.use({ viewport: { width: w.width, height: w.height }, hasTouch: w.hasTouch, isMobile: w.isMobile })

    test(`segmented tab group (design), lima tab, card list per tab (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/master-data')
      const tabs = page.getByRole('group', { name: 'Data master' })
      await expect(tabs).toBeVisible()
      await expect(tabs.getByRole('button', { name: /^Level/ })).toHaveAttribute('aria-pressed', 'true')
      await expect(page.getByText('Swift')).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: shot(`md-level-${w.name}`) })

      await tabs.getByRole('button', { name: /^Program/ }).click()
      await expect(page.getByText('Reguler Weekday')).toBeVisible()
      await page.screenshot({ path: shot(`md-program-${w.name}`) })

      await tabs.getByRole('button', { name: /^Kategori/ }).click()
      await expect(page.locator('.mdc-row__name--sm', { hasText: 'Beginner' })).toBeVisible()
      await page.screenshot({ path: shot(`md-kategori-${w.name}`) })

      await tabs.getByRole('button', { name: /^Tempat/ }).click()
      await expect(page.getByText('Lucky Square Lt. 5')).toBeVisible()
      await page.screenshot({ path: shot(`md-tempat-${w.name}`) })
    })

    test(`form Program inline: Hari/Jam/Tempat + jadwal berbeda per level (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/master-data?tab=program')
      await expect(page.getByText('Reguler Weekday')).toBeVisible()
      await page.getByRole('button', { name: 'Ubah Reguler Weekday' }).click()
      const form = (await page.getByLabel('Nama program')).locator('xpath=ancestor::form')
      const together = form.getByRole('switch', { name: 'Satu sesi bersama semua level' })
      await together.scrollIntoViewIfNeeded()
      await expect(together).toBeVisible()
      // Turn off "satu sesi bersama" so the per-level override section appears.
      await together.click()
      const toggle = form.getByRole('button', { name: /Jam berbeda untuk level tertentu/ })
      await toggle.scrollIntoViewIfNeeded()
      await toggle.click()
      const override = form.getByRole('group', { name: /Jam khusus/ }).first()
      await expect(override).toBeVisible()
      await override.getByLabel(/Jam mulai khusus/).selectOption('10:00')
      await override.getByLabel(/Jam berakhir khusus/).selectOption('12:00')
      await page.screenshot({ path: shot(`md-program-form-${w.name}`) })
    })

    test(`form edit tampil INLINE di kartu, bukan modal (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/master-data?tab=tempat')
      await expect(page.getByText('Lucky Square Lt. 5')).toBeVisible()
      await page.getByRole('button', { name: 'Ubah Lucky Square Lt. 5' }).click()
      // The hamburger nav drawer always renders with role=dialog (hidden,
      // off-canvas) at touch widths; only assert no OTHER dialog (a modal)
      // opened for the edit form itself.
      await expect(page.locator('[role="dialog"]:not([aria-label="Menu navigasi"])')).toHaveCount(0)
      await expect(page.getByLabel('Nama tempat')).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: shot(`md-inline-form-${w.name}`) })
    })

    test(`konfirmasi hapus inline, teks desain (masih dipakai -> Nonaktifkan) (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/master-data?tab=tempat')
      await expect(page.getByText('Lucky Square Lt. 5')).toBeVisible()
      await page.getByRole('button', { name: 'Hapus Lucky Square Lt. 5' }).click()
      const alert = page.getByRole('alert')
      await expect(alert).toContainText('masih dipakai 2 slot jadwal')
      await expect(page.getByRole('button', { name: 'Ya, hapus' })).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Nonaktifkan' })).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: shot(`md-delete-confirm-${w.name}`) })
    })

    test(`Level: toggle Program & Kategori tampil di form inline (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/master-data?tab=level')
      await expect(page.getByText('Swift')).toBeVisible()
      await page.getByRole('button', { name: 'Ubah Swift' }).click()
      const form = (await page.getByLabel('Nama level')).locator('xpath=ancestor::form')
      await expect(form.getByRole('group', { name: 'Program' }).getByRole('button', { name: '✓ Reguler Weekday' })).toBeVisible()
      await expect(form.getByRole('group', { name: 'Kategori' }).getByRole('button', { name: '✓ Beginner' })).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: shot(`md-level-form-${w.name}`) })
    })

    test(`/training: kartu level pakai jadwal program levelnya sendiri (program_schedules) (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/training')
      await expect(page.locator('.tp-step__card', { hasText: 'Swift' })).toBeVisible()
      // Swift's own time per program_schedules (16:00–18:00), not Canopus 1's override (10:00–12:00).
      await expect(page.locator('.tp-sched__when', { hasText: 'Sen & Kam · 16:00–18:00 · Lucky Square Lt. 5' })).toBeVisible()
      await noOverflow(page)
    })

    test(`target sentuh >=44px pada tombol utama kartu (${w.name})`, async ({ page }) => {
      test.skip(!w.hasTouch, 'hanya relevan di pointer:coarse')
      await mockBackend(page)
      await page.goto('/master-data?tab=tempat')
      await expect(page.getByText('Lucky Square Lt. 5')).toBeVisible()
      // Primary touch targets per the mdc-* coarse-pointer rule: chips, the
      // segmented filter, buttons, add button, AND this redesign's own icon
      // buttons (.mdc-row__actions .md-icon) — all must hit >=44px visually.
      const boxes = await page.locator('.mdc-add, .mdc-btn--primary, .mdc-btn--ghost, .mdc-chip, .mdc-seg__item, .mdc-row__actions .md-icon').all()
      expect(boxes.length).toBeGreaterThan(0)
      for (const b of boxes) {
        const box = await b.boundingBox()
        if (box) expect(box.height).toBeGreaterThanOrEqual(44)
      }
    })

    test(`switch: 40x24 visual, tapi hit area >=44px lewat ::before (${w.name})`, async ({ page }) => {
      test.skip(!w.hasTouch, 'hanya relevan di pointer:coarse')
      await mockBackend(page)
      await page.goto('/master-data?tab=tempat')
      const sw = page.getByRole('switch', { name: /Tempat Lucky Square Lt\. 5/ })
      await expect(sw).toBeVisible()
      const box = await sw.boundingBox()
      expect(box).toBeTruthy()
      // Design (board 5.3): visible pill stays exactly 40x24, never deforms
      // into a 44x44 (near-)circle to satisfy the touch target.
      expect(Math.round(box!.width)).toBe(40)
      expect(Math.round(box!.height)).toBe(24)
      // The hit area is grown invisibly via ::before: tapping a point well
      // outside the 40x24 box but inside the 44x44 virtual target still
      // reaches the switch (asserted via the update request it fires —
      // the mock's static venue list doesn't persist state, so checking
      // aria-checked after a round-trip would be flaky).
      let hit = false
      await page.route('**/api/v1/training/venues/**', (route) => {
        hit = true
        route.fulfill({ json: { data: { ...VENUES[0], is_active: false }, message: 'OK' } })
      })
      await page.mouse.click(box!.x + box!.width / 2, box!.y - 8) // ~8px above the pill
      await expect.poll(() => hit).toBe(true)
    })
  })
}
