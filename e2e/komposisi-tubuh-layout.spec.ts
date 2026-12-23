import { test, expect, type Page } from '@playwright/test'

/**
 * Tata letak /komposisi-tubuh (kontrak papan 3.5, desain v6) — API
 * dipalsukan lewat page.route (CI tidak punya backend berjalan). Diuji di
 * 1440, 820 (hasTouch) dan 390 (isMobile): tidak ada scroll horizontal,
 * target sentuh utama >=44px di pointer:coarse.
 */

const WIDTHS: Array<{ name: string; width: number; height: number; hasTouch: boolean; isMobile: boolean }> = [
  { name: '1440', width: 1440, height: 900, hasTouch: false, isMobile: false },
  { name: '820', width: 820, height: 1180, hasTouch: true, isMobile: false },
  { name: '390', width: 390, height: 844, hasTouch: true, isMobile: true },
]

function athleteDetail(overrides: Record<string, unknown> = {}) {
  return {
    id: 'medina', name: 'Medina Qurani', first_name: 'Medina', initials: 'MQ', reg_no: 'AS-2503-0117',
    status: 'active', is_self: false, program: { id: 'p1', name: 'Reguler Weekday' }, level: 'Canopus 1', coach: 'Sandri',
    submitted_at: '2026-03-04T03:00:00Z', age: 9, sex: 'P', birth_date: '2017-03-14',
    general: { nickname: 'Medina', birth_place: 'Bandung', address: null, dominant_hand: 'right', updated_at: null, updated_by_role: null },
    school: null,
    health: { blood_type: 'O', allergy: null, health_condition: null, medication_carried: null, routine_medication: null, doctor: null, insurance: null, coach_message: null, height_cm: null, weight_kg: null, updated_at: null, updated_by_role: null },
    gear: { shoe: null, helmet: null, protector: null, jersey: null, registration_gear: 'advice', updated_at: null, updated_by_role: null },
    account_holder: { name: 'Hendra Qurani', relation: 'Ayah', phone: '081211114471', email: 'hendra@contoh.id', is_emergency_contact: true },
    contacts: [], injuries: [],
    consents: { media: { granted: false, updated_at: null }, internal: { granted: true, updated_at: null }, external_race: { granted: true, updated_at: null }, ai: { granted: false, updated_at: null } },
    documents: [],
    cover: null,
    photo_count: 0,
    ...overrides,
  }
}

const ATHLETES = { medina: athleteDetail() }

function point(overrides: Record<string, unknown>) {
  return {
    height_cm: null, height_used_cm: null, height_carried: false, weight_kg: 26, bmi: null,
    fat_pct: null, fat_kg: null, muscle_kg: null, skeletal_kg: null, measured_by: null,
    ...overrides,
  }
}

function measurementsWithData() {
  const series = [
    point({ id: 'm1', date: '2026-07-12', height_cm: 131.0, height_used_cm: 131.0, weight_kg: 26.1, bmi: 15.2, fat_pct: 19.4, fat_kg: 5.1, muscle_kg: 19.6, skeletal_kg: 1.2, measured_by: 'Coach Sandri' }),
    point({ id: 'm2', date: '2026-08-09', height_cm: 131.2, height_used_cm: 131.2, weight_kg: 26.4, bmi: 15.3, fat_pct: 19.1, fat_kg: 5.0, muscle_kg: 20.1, skeletal_kg: 1.2, measured_by: 'Coach Sandri' }),
    point({ id: 'm3', date: '2026-09-13', height_cm: 131.5, height_used_cm: 131.5, weight_kg: 26.6, bmi: 15.4, fat_pct: 18.9, fat_kg: 5.0, muscle_kg: 20.3, skeletal_kg: 1.2, measured_by: 'Coach Dani' }),
    point({ id: 'm4', date: '2026-10-11', height_cm: 131.7, height_used_cm: 131.7, weight_kg: 26.9, bmi: 15.5, fat_pct: 18.8, fat_kg: 5.1, muscle_kg: 20.5, skeletal_kg: 1.3, measured_by: 'Coach Sandri' }),
    point({ id: 'm5', date: '2026-11-15', height_cm: 131.9, height_used_cm: 131.9, weight_kg: 27.1, bmi: 15.6, fat_pct: 18.6, fat_kg: 5.0, muscle_kg: 20.8, skeletal_kg: 1.3, measured_by: 'Coach Sandri' }),
    point({ id: 'm6', date: '2026-12-13', height_cm: null, height_used_cm: 131.9, height_carried: true, weight_kg: 27.4, bmi: 15.7, fat_pct: 18.5, fat_kg: 5.1, muscle_kg: 21.0, skeletal_kg: 1.3, measured_by: 'Coach Sandri' }),
  ]
  return {
    latest: {
      date: '2026-12-13',
      measured_by: 'Coach Sandri',
      height_cm: null,
      height_last_cm: 131.9,
      height_last_date: '2026-11-15',
      deltas: { weight: '↑ 0,3', bmi: '↑ 0,1', fat_pct: '↓ 0,1', fat_kg: 'TETAP', muscle: '↑ 0,2', skeletal: 'TETAP' },
      coach_note: null,
    },
    series,
    history: [...series].reverse(),
  }
}

function emptyMeasurements() {
  return { latest: null, series: [], history: [] }
}

async function mockBackend(page: Page, measurements: ReturnType<typeof measurementsWithData> | ReturnType<typeof emptyMeasurements>) {
  await page.route('**/api/v1/auth/refresh', (route) => route.fulfill({ json: { data: { access_token: 'test-token' }, message: 'OK' } }))
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({ json: { data: { id: 'u1', name: 'Hendra Qurani', email: 'hendra@contoh.id', status: 'active', roles: [], permissions: [] }, message: 'OK' } }),
  )
  await page.route('**/api/v1/settings/public', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/menus/my-menu**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/notifications/**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/family/members', (route) =>
    route.fulfill({
      json: {
        data: { members: [{ user_id: 'u1', name: 'Hendra Qurani', relation: 'Ayah', email: 'hendra@contoh.id', phone: '081211114471', is_owner: true, is_me: true }], invitation: null, can_invite: true, invite_relation: 'Ibu', needs_relation: false },
        message: 'OK',
      },
    }),
  )
  await page.route('**/api/v1/family/athletes', (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    const items = Object.values(ATHLETES).map((a) => ({
      id: a.id, name: a.name, first_name: a.first_name, initials: a.initials, reg_no: a.reg_no, status: a.status,
      is_self: a.is_self, program: a.program, level: a.level, coach: a.coach, submitted_at: a.submitted_at, age: a.age,
    }))
    return route.fulfill({ json: { data: items, message: 'OK' } })
  })
  await page.route('**/api/v1/family/athletes/medina', (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    return route.fulfill({ json: { data: ATHLETES.medina, message: 'OK' } })
  })
  await page.route('**/api/v1/family/athletes/medina/measurements', (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { data: measurements, message: 'OK' } })
    if (route.request().method() === 'POST') {
      return route.fulfill({
        status: 422,
        json: { error: { code: 'WEIGHT_REQUIRED', message: 'Isi berat badan.', details: [], request_id: 'x' } },
      })
    }
    return route.fallback()
  })
  await page.route('**/api/v1/family/athletes/medina/measurements/m6', (route) => {
    if (route.request().method() === 'PATCH') {
      return route.fulfill({ json: { data: { ...measurementsWithData().series[5], weight_kg: 27.8 }, message: 'OK' } })
    }
    if (route.request().method() === 'DELETE') {
      return route.fulfill({ json: { data: null, message: 'OK' } })
    }
    return route.fallback()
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
      expect(box, `${sel}[${i}] harus punya bounding box`).not.toBeNull()
      if (box) expect(box.height, `${sel}[${i}] tinggi ${box.height}px < 44px`).toBeGreaterThanOrEqual(44)
    }
  }
}

for (const w of WIDTHS) {
  test.describe(`tata letak /komposisi-tubuh @ ${w.name}`, () => {
    test.use({ viewport: { width: w.width, height: w.height }, hasTouch: w.hasTouch, isMobile: w.isMobile })

    test(`kosong: empty state tampil, tanpa overflow (${w.name})`, async ({ page }) => {
      await mockBackend(page, emptyMeasurements())
      await page.goto('/komposisi-tubuh')
      await expect(page.getByRole('heading', { name: 'Komposisi tubuh' })).toBeVisible()
      await expect(page.getByText(/Catat pengukuran berat, tinggi/)).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: test.info().outputPath(`kt-kosong-${w.name}.png`), fullPage: true })
    })

    test(`6 pengukuran, satu tanpa tinggi: kartu, BELUM DIISI, grafik (${w.name})`, async ({ page }) => {
      await mockBackend(page, measurementsWithData())
      await page.goto('/komposisi-tubuh')
      await expect(page.getByRole('heading', { name: 'Komposisi tubuh' })).toBeVisible()
      await expect(page.getByRole('listitem').getByText('Belum tercatat', { exact: true })).toBeVisible()
      await expect(page.getByText('BELUM DIISI')).toBeVisible()
      await expect(page.getByRole('img', { name: /Grafik Berat Badan/ })).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: test.info().outputPath(`kt-penuh-${w.name}.png`), fullPage: true })
    })

    test(`form tambah: error validasi server (${w.name})`, async ({ page }) => {
      await mockBackend(page, measurementsWithData())
      await page.goto('/komposisi-tubuh')
      await expect(page.getByRole('heading', { name: 'Komposisi tubuh' })).toBeVisible()
      await page.getByRole('button', { name: '+ Catat pengukuran' }).click()
      await expect(page.getByLabel('Tanggal')).toBeVisible()
      await page.getByLabel('Tanggal').fill('2026-06-01')
      await page.screenshot({ path: test.info().outputPath(`kt-form-${w.name}.png`), fullPage: true })
      await page.getByRole('button', { name: 'Simpan pengukuran' }).click()
      await expect(page.getByText('Isi berat badan.')).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: test.info().outputPath(`kt-form-error-${w.name}.png`), fullPage: true })
    })

    test(`edit & hapus (konfirmasi inline) (${w.name})`, async ({ page }) => {
      await mockBackend(page, measurementsWithData())
      await page.goto('/komposisi-tubuh')
      await expect(page.getByRole('heading', { name: 'Komposisi tubuh' })).toBeVisible()
      const tableView = page.locator('.kt-history-table-view:visible, .kt-history-cards:visible')
      await tableView.getByRole('button', { name: 'Ubah' }).first().click()
      await expect(tableView.locator('input[value="27,4"]')).toBeVisible()
      await page.screenshot({ path: test.info().outputPath(`kt-edit-${w.name}.png`), fullPage: true })
      await tableView.getByRole('button', { name: 'Batal' }).first().click()

      await tableView.getByRole('button', { name: 'Hapus' }).first().click()
      await expect(tableView.getByRole('button', { name: 'Ya, hapus' })).toBeVisible()
      await page.screenshot({ path: test.info().outputPath(`kt-hapus-confirm-${w.name}.png`), fullPage: true })
      await noOverflow(page)
    })

    test(`target sentuh >=44px pada kontrol utama (${w.name})`, async ({ page }) => {
      test.skip(!w.hasTouch, 'hanya relevan di pointer:coarse')
      await mockBackend(page, measurementsWithData())
      await page.goto('/komposisi-tubuh')
      await expect(page.getByRole('heading', { name: 'Komposisi tubuh' })).toBeVisible()
      await assertTouchTargets(page, ['.kt-tab'])
    })

    test(`390: tabel riwayat jadi kartu, tanpa scroll horizontal (${w.name})`, async ({ page }) => {
      test.skip(w.width >= 560, 'hanya relevan di bawah breakpoint kartu (~560px)')
      await mockBackend(page, measurementsWithData())
      await page.goto('/komposisi-tubuh')
      await expect(page.getByRole('heading', { name: 'Komposisi tubuh' })).toBeVisible()
      await expect(page.locator('.kt-history-cards')).toBeVisible()
      await expect(page.locator('.kt-history-table-view')).toBeHidden()
      await noOverflow(page)
      const ubahButtons = page.locator('.kt-history-card-actions').getByRole('button', { name: 'Ubah' })
      const count = await ubahButtons.count()
      expect(count).toBeGreaterThan(0)
      const viewportWidth = page.viewportSize()?.width ?? 390
      for (let i = 0; i < count; i++) {
        const box = await ubahButtons.nth(i).boundingBox()
        expect(box).not.toBeNull()
        if (box) {
          expect(box.x).toBeGreaterThanOrEqual(0)
          expect(box.x + box.width).toBeLessThanOrEqual(viewportWidth + 1)
        }
      }
    })
  })
}
