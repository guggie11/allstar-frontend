import { test, expect, type Page } from '@playwright/test'

/**
 * Tata letak /riwayat-lomba (kontrak papan 3.6, desain v6) — API dipalsukan
 * lewat page.route (CI tidak punya backend berjalan). Diuji di 1440, 820
 * (hasTouch) dan 390 (isMobile): tidak ada scroll horizontal, target sentuh
 * utama >=44px di pointer:coarse.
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

function raceHistoryWithData() {
  return {
    stats: { races: 2, medals: { emas: 1, perak: 0, perunggu: 1 }, pb_200: { ms: 24800, sub_text: 'dtk · −3,3 sejak 2025' } },
    pb_chart: [
      { race_id: 'r1', date: '2025-03-16', ms: 28100 },
      { race_id: 'r2', date: '2026-11-29', ms: 24800 },
    ],
    years: [2026, 2025],
    races: [
      {
        id: 'r2', name: 'Kejuaraan Antarklub Seri 3', date: '2026-11-29', location: 'Bandung', discipline: 'Speed',
        coach_note: 'Start jauh lebih cepat dari Juli.', best_label: 'EMAS',
        results: [
          { id: 'res1', event: 'sprint_200', event_label: 'Sprint 200 m', time_ms: 24800, result_label: '24,8 dtk', rank: 1, field_size: 14, rank_label: '1 dari 14', medal: 'emas', is_pb_new: true },
          { id: 'res1b', event: 'm500', event_label: '500 m', time_ms: 64200, result_label: '1:04,2', rank: 2, field_size: 12, rank_label: '2 dari 12', medal: 'perak', is_pb_new: false },
        ],
        files: [{ id: 'f1', content_type: 'application/pdf', is_pdf: true, label: 'Sertifikat' }],
      },
      {
        id: 'r1', name: 'Fun Race Allstar', date: '2025-03-16', location: 'Lucky Square', discipline: 'Speed',
        coach_note: null, best_label: 'PERUNGGU',
        results: [
          { id: 'res2', event: 'sprint_200', event_label: 'Sprint 200 m', time_ms: 28100, result_label: '28,1 dtk', rank: 3, field_size: 10, rank_label: '3 dari 10', medal: 'perunggu', is_pb_new: false },
        ],
        files: [],
      },
    ],
  }
}

function emptyRaceHistory() {
  return { stats: { races: 0, medals: { emas: 0, perak: 0, perunggu: 0 }, pb_200: null }, pb_chart: [], years: [], races: [] }
}

async function mockBackend(page: Page, history: ReturnType<typeof raceHistoryWithData> | ReturnType<typeof emptyRaceHistory>) {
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
  await page.route('**/api/v1/family/athletes/medina/races', (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    return route.fulfill({ json: { data: history, message: 'OK' } })
  })
  await page.route('**/api/v1/family/athletes/medina/races/results', (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    return route.fulfill({
      status: 422,
      json: { error: { code: 'RACE_TIME_REQUIRED', message: 'Isi waktu dalam detik, mis. 24,6.', details: [], request_id: 'x' } },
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
      expect(box, `${sel}[${i}] harus punya bounding box`).not.toBeNull()
      if (box) expect(box.height, `${sel}[${i}] tinggi ${box.height}px < 44px`).toBeGreaterThanOrEqual(44)
    }
  }
}

for (const w of WIDTHS) {
  test.describe(`tata letak /riwayat-lomba @ ${w.name}`, () => {
    test.use({ viewport: { width: w.width, height: w.height }, hasTouch: w.hasTouch, isMobile: w.isMobile })

    test(`kosong: empty state tampil, tanpa overflow (${w.name})`, async ({ page }) => {
      await mockBackend(page, emptyRaceHistory())
      await page.goto('/riwayat-lomba')
      await expect(page.getByRole('heading', { name: 'Riwayat lomba' })).toBeVisible()
      await expect(page.getByText('Belum ada lomba untuk filter ini.')).toBeVisible()
      await expect(page.getByText('Belum ada data Sprint 200 m.')).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: test.info().outputPath(`rl-kosong-${w.name}.png`), fullPage: true })
    })

    test(`daftar + detail dengan beberapa lomba: medali, PB BARU, grafik (${w.name})`, async ({ page }) => {
      await mockBackend(page, raceHistoryWithData())
      await page.goto('/riwayat-lomba')
      await expect(page.getByRole('heading', { name: 'Riwayat lomba' })).toBeVisible()
      // Tabel (>=560px kontainer) atau kartu (<560px) — keduanya ada di DOM,
      // CSS container query menyembunyikan salah satunya; cek yang tampil saja.
      const visibleResults = page.locator('.rl-results-table-view:visible, .rl-results-cards:visible')
      await expect(visibleResults.getByText('PB BARU').first()).toBeVisible()
      await expect(visibleResults.getByText('24,8 dtk').first()).toBeVisible()
      await expect(page.getByText('↓ 3,3 DTK SEJAK LOMBA PERTAMA')).toBeVisible()
      await expect(page.getByRole('img', { name: /Grafik waktu Sprint 200 m/ })).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: test.info().outputPath(`rl-daftar-detail-${w.name}.png`), fullPage: true })
    })

    test(`form laporan: variasi timed (Sprint) & slalom, dengan error server (${w.name})`, async ({ page }) => {
      await mockBackend(page, raceHistoryWithData())
      await page.goto('/riwayat-lomba')
      await expect(page.getByRole('heading', { name: 'Riwayat lomba' })).toBeVisible()
      await page.getByRole('button', { name: '+ Laporkan hasil lomba' }).click()
      await expect(page.getByPlaceholder('mis. 24,6')).toBeVisible()
      await page.screenshot({ path: test.info().outputPath(`rl-form-timed-${w.name}.png`), fullPage: true })

      const eventSelect = page.locator('select').filter({ hasText: 'Sprint 200 m' })
      await eventSelect.selectOption('classic_slalom')
      await expect(page.getByPlaceholder('mis. Skor 7,2')).toBeVisible()
      await page.screenshot({ path: test.info().outputPath(`rl-form-slalom-${w.name}.png`), fullPage: true })
      await eventSelect.selectOption('sprint_200')

      await page.getByPlaceholder('mis. Kejuaraan antarklub').fill('Lomba Error')
      await page.getByLabel('Tanggal').fill('2026-06-01')
      await page.getByRole('button', { name: 'Simpan hasil lomba' }).click()
      await expect(page.getByText('Isi waktu dalam detik, mis. 24,6.')).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: test.info().outputPath(`rl-form-error-${w.name}.png`), fullPage: true })
    })

    test(`edit lomba & hapus (konfirmasi inline) (${w.name})`, async ({ page }) => {
      await mockBackend(page, raceHistoryWithData())
      await page.route('**/api/v1/family/athletes/medina/races/r2', (route) => {
        if (route.request().method() === 'PATCH') {
          return route.fulfill({ json: { data: { ...raceHistoryWithData().races[0], name: 'Nama Diubah' }, message: 'OK' } })
        }
        if (route.request().method() === 'DELETE') {
          return route.fulfill({ json: { data: null, message: 'OK' } })
        }
        return route.fallback()
      })
      await page.goto('/riwayat-lomba')
      await expect(page.getByRole('heading', { name: 'Riwayat lomba' })).toBeVisible()
      await page.getByRole('button', { name: 'Ubah' }).first().click()
      const nameInput = page.locator('form input.pf-fld').first()
      await expect(nameInput).toHaveValue('Kejuaraan Antarklub Seri 3')
      await page.screenshot({ path: test.info().outputPath(`rl-edit-${w.name}.png`), fullPage: true })
      await page.getByRole('button', { name: 'Batal' }).first().click()

      await page.getByRole('button', { name: 'Hapus' }).first().click()
      await expect(page.getByText(/Yakin hapus lomba ini/)).toBeVisible()
      await page.screenshot({ path: test.info().outputPath(`rl-hapus-confirm-${w.name}.png`), fullPage: true })
      await noOverflow(page)
    })

    test(`target sentuh >=44px pada kontrol utama (${w.name})`, async ({ page }) => {
      test.skip(!w.hasTouch, 'hanya relevan di pointer:coarse')
      await mockBackend(page, raceHistoryWithData())
      await page.goto('/riwayat-lomba')
      await expect(page.getByRole('heading', { name: 'Riwayat lomba' })).toBeVisible()
      await assertTouchTargets(page, ['.rl-chip', '.rl-race-card'])
    })

    test(`390: tabel hasil jadi kartu, tanpa scroll horizontal, tombol Ubah terlihat (${w.name})`, async ({ page }) => {
      test.skip(w.width >= 560, 'hanya relevan di bawah breakpoint kartu (~560px)')
      await mockBackend(page, raceHistoryWithData())
      await page.goto('/riwayat-lomba')
      await expect(page.getByRole('heading', { name: 'Riwayat lomba' })).toBeVisible()
      await expect(page.locator('.rl-results-cards')).toBeVisible()
      await expect(page.locator('.rl-results-table-view')).toBeHidden()
      await noOverflow(page)
      // Tombol Ubah (per hasil, di kartu) harus utuh di dalam viewport —
      // bukan nyangkut di belakang scroll horizontal (bug ditemukan di tes integrasi).
      const ubahButtons = page.locator('.rl-result-card-actions').getByRole('button', { name: 'Ubah' })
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
      // KPI: tidak ada garis pembatas nyasar di sisi kanan tiap baris saat
      // menumpuk (bug ditemukan di tes integrasi) — grid 2 kolom, kolom
      // kanan tidak boleh berborder-right.
      const rightColBorder = await page.locator('.rl-stat:nth-child(2n)').first().evaluate((el) => getComputedStyle(el).borderRightWidth)
      expect(rightColBorder).toBe('0px')
    })
  })
}
