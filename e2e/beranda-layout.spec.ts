import { test, expect, type Page } from '@playwright/test'

/**
 * Tata letak /beranda (kontrak beranda-atlet.md, Tahap A, desain v8
 * AtletHome.dc.html / BerandaHP.dc.html) — API dipalsukan lewat page.route
 * (CI tidak punya backend berjalan). Shapes mengikuti bh-backend commit
 * 10da6c9 (schemas/family_home.py). Diuji di 1440, 820 (hasTouch) dan 390
 * (isMobile): tidak ada scroll horizontal, target sentuh >=44px pada
 * pointer:coarse, gerbang status pending/trial, komposisi + empty state.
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

function homeFull() {
  return {
    today: '2026-12-30',
    gated: false,
    athlete: {
      id: 'medina', name: 'Medina Qurani', first_name: 'Medina', initials: 'MQ', status: 'active',
      level: { id: 'lv1', name: 'Canopus 1', alias: null }, program: { id: 'p1', name: 'Reguler Weekday' },
      coach: { id: 'c1', name: 'Sandri' }, member_since: '2026-03-04T03:00:00Z', cover_photo_id: null,
    },
    subtitle_days: ['Sen', 'Kam'],
    kpis: { sessions_month_attended: 5, sessions_month_total: 7, races_this_year: 4, attendance_3mo_pct: 92 },
    hours_week: {
      bars: [
        { weekday: 0, date: '2026-12-14', hours: 2 }, { weekday: 1, date: '2026-12-15', hours: 0 }, { weekday: 2, date: '2026-12-16', hours: 2 },
        { weekday: 3, date: '2026-12-17', hours: 2 }, { weekday: 4, date: '2026-12-18', hours: 0 }, { weekday: 5, date: '2026-12-19', hours: 0 },
        { weekday: 6, date: '2026-12-20', hours: 0 },
      ],
      total_hours: 6, week_start: '2026-12-14', week_end: '2026-12-20',
    },
    payment: { has_invoice: true, status: 'lunas', amount: 350000, due_date: '2026-12-10', reject_reason: null, next_due: '2027-01-10' },
    measurement: {
      has_data: true,
      latest: {
        date: '2026-12-13', measured_by: 'Coach Sandri', height_cm: null, height_last_cm: 131.9, height_last_date: '2026-11-15',
        deltas: { weight: '↑ 0,3', bmi: '↑ 0,1', fat_pct: '↓ 0,1', fat_kg: 'TETAP', muscle: '↑ 0,2', skeletal: 'TETAP' },
        coach_note: null,
      },
      trend: [
        { date: '2026-07-12', weight_kg: 26.1 }, { date: '2026-08-09', weight_kg: 26.4 }, { date: '2026-09-13', weight_kg: 26.6 },
        { date: '2026-10-11', weight_kg: 26.9 }, { date: '2026-11-15', weight_kg: 27.1 }, { date: '2026-12-13', weight_kg: 27.4 },
      ],
    },
    health: { allergy: 'Alergi udang', health_condition: 'Bawa inhaler saat latihan', blood_type: 'O', doctor: 'dr. Sinta', complete: true },
    report_sessions: [
      {
        session_id: 's1', date: '2026-12-10', coach_name: 'Sandri', note: null,
        items: [{ material_id: 'm1', name: 'Meluncur satu kaki', score: 3, trend: 'new', delta: null }],
      },
      {
        session_id: 's2', date: '2026-12-14', coach_name: 'Sandri', note: null,
        items: [{ material_id: 'm1', name: 'Meluncur satu kaki', score: 3, trend: 'same', delta: 0 }],
      },
      {
        session_id: 's3', date: '2026-12-17', coach_name: 'Sandri', note: 'Crossover kiri sudah mulai lancar di kecepatan pelan.',
        items: [
          { material_id: 'm1', name: 'Crossover kiri', score: 4, trend: 'up', delta: 1 },
          { material_id: 'm2', name: 'Transisi depan-belakang', score: 3, trend: 'up', delta: 1 },
          { material_id: 'm3', name: 'Meluncur satu kaki', score: 5, trend: 'new', delta: null },
        ],
      },
    ],
    materials_scored: 20,
    materials_total: 29,
    next_week: {
      start: '2026-12-21',
      end: '2026-12-27',
      sessions: [
        { date: '2026-12-21', start: '16:00:00', end: '18:00:00', kind: 'regular', label: 'Reguler', cancel_reason: null },
        { date: '2026-12-23', start: '18:30:00', end: '20:00:00', kind: 'bersama', label: 'Bersama', cancel_reason: null },
        { date: '2026-12-24', start: '16:00:00', end: '18:00:00', kind: 'libur', label: 'Libur', cancel_reason: 'Natal' },
      ],
    },
  }
}

function homeEmpty() {
  return {
    today: '2026-12-30',
    gated: false,
    athlete: {
      id: 'medina', name: 'Medina Qurani', first_name: 'Medina', initials: 'MQ', status: 'active',
      level: { id: 'lv2', name: 'Swift', alias: null }, program: { id: 'p1', name: 'Reguler Weekday' },
      coach: { id: 'c2', name: 'Dani' }, member_since: '2026-09-01T03:00:00Z', cover_photo_id: null,
    },
    subtitle_days: [],
    kpis: { sessions_month_attended: 0, sessions_month_total: 0, races_this_year: 0, attendance_3mo_pct: null },
    hours_week: {
      bars: Array.from({ length: 7 }, (_, i) => ({ weekday: i, date: `2026-12-${14 + i}`, hours: 0 })),
      total_hours: 0, week_start: '2026-12-14', week_end: '2026-12-20',
    },
    payment: { has_invoice: false, status: 'none', amount: null, due_date: null, reject_reason: null, next_due: null },
    measurement: { has_data: false, latest: null, trend: [] },
    health: { allergy: null, health_condition: null, blood_type: null, doctor: null, complete: false },
    report_sessions: [],
    materials_scored: 0,
    materials_total: null,
    next_week: { start: '2026-12-21', end: '2026-12-27', sessions: [] },
  }
}

function homeGated(status: 'pending' | 'trial') {
  return {
    today: '2026-12-30',
    gated: true,
    athlete: { id: 'medina', name: 'Medina Qurani', first_name: 'Medina', initials: 'MQ', status, level: null, program: { id: 'p1', name: 'Reguler Weekday' }, coach: null, member_since: '2026-12-01T03:00:00Z', cover_photo_id: null },
    subtitle_days: [],
    kpis: null,
    hours_week: null,
    measurement: { has_data: false, latest: null, trend: [] },
    payment: { has_invoice: false, status: 'none', amount: null, due_date: null, reject_reason: null, next_due: null },
    health: { allergy: null, health_condition: null, blood_type: null, doctor: null, complete: false },
    report_sessions: null,
    materials_scored: 0,
    materials_total: null,
    next_week: null,
  }
}

async function mockBackend(page: Page, home: ReturnType<typeof homeFull>, detail = athleteDetail()) {
  await page.route('**/api/v1/auth/refresh', (route) => route.fulfill({ json: { data: { access_token: 'test-token' }, message: 'OK' } }))
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({ json: { data: { id: 'u1', name: 'Hendra Qurani', email: 'hendra@contoh.id', status: 'active', roles: [], permissions: [] }, message: 'OK' } }),
  )
  await page.route('**/api/v1/settings/public', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/menus/my-menu**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/notifications/**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/family/athletes', (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    const items = [{
      id: detail.id, name: detail.name, first_name: detail.first_name, initials: detail.initials, reg_no: detail.reg_no,
      status: detail.status, is_self: detail.is_self, program: detail.program, level: detail.level, coach: detail.coach,
      submitted_at: detail.submitted_at, age: detail.age,
    }]
    return route.fulfill({ json: { data: items, message: 'OK' } })
  })
  await page.route(`**/api/v1/family/athletes/${detail.id}`, (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    return route.fulfill({ json: { data: detail, message: 'OK' } })
  })
  await page.route(`**/api/v1/family/athletes/${detail.id}/home`, (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    return route.fulfill({ json: { data: home, message: 'OK' } })
  })
}

async function noOverflow(page: Page) {
  const hasHScroll = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
  expect(hasHScroll, 'tidak boleh ada scroll horizontal').toBe(false)
}

for (const w of WIDTHS) {
  test.describe(`tata letak /beranda @ ${w.name}`, () => {
    test.use({ viewport: { width: w.width, height: w.height }, hasTouch: w.hasTouch, isMobile: w.isMobile })

    test(`penuh: header, KPI, jam latihan, komposisi, accordion (${w.name})`, async ({ page }) => {
      await mockBackend(page, homeFull())
      await page.goto('/beranda')
      await expect(page.getByRole('heading', { name: 'Medina Qurani' })).toBeVisible()
      await expect(page.getByText('Sesi bulan ini')).toBeVisible()
      await expect(page.getByText('≥80% ✓')).toBeVisible()
      await expect(page.getByRole('img', { name: /Jam latihan minggu ini/ })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Komposisi tubuh' })).toBeVisible()
      await expect(page.getByText('LUNAS', { exact: true })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Report sesi' })).toBeVisible()
      await expect(page.getByText('SESI 3/3')).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Jadwal minggu depan' })).toBeVisible()
      await expect(page.getByText('21–27 Des 2026 · 2 SESI')).toBeVisible()
      await noOverflow(page)
      if (w.name === '1440') {
        // Setiap baris (row1: foto|Report sesi, row2: accordion|Jadwal minggu
        // depan) harus mengisi penuh lebar konten — tanpa kolom kosong
        // seperti kolom ke-4 desain yang sengaja tidak dirender (lihat
        // bh-row1/bh-row2, beranda.css). Pakai .bh-kpis (baris KPI, flex
        // biasa, margin-left:auto) sebagai acuan tepi kanan area konten.
        const kpisBox = await page.locator('.bh-kpis').boundingBox()
        const reportBox = await page.locator('.bh-report-card').boundingBox()
        const nextWeekBox = await page.locator('.bh-nextweek-card').boundingBox()
        expect(kpisBox).not.toBeNull()
        expect(reportBox).not.toBeNull()
        expect(nextWeekBox).not.toBeNull()
        const contentRightEdge = kpisBox!.x + kpisBox!.width
        for (const box of [reportBox, nextWeekBox]) {
          const rightEdge = box!.x + box!.width
          expect(Math.abs(contentRightEdge - rightEdge)).toBeLessThanOrEqual(24)
        }

        // B3: label + waktu blok kalender ("Reguler 16–18", "Bersama 18.30")
        // tidak boleh terpotong (ellipsis) — scrollWidth harus pas dalam
        // clientWidth untuk tiap blok yang terlihat di grid 1440.
        const blockCount = await page.locator('.bh-nw-block').count()
        expect(blockCount).toBeGreaterThan(0)
        for (let i = 0; i < blockCount; i++) {
          const block = page.locator('.bh-nw-block').nth(i)
          if (!(await block.isVisible())) continue
          const { scrollWidth, clientWidth } = await block.evaluate((el) => ({
            scrollWidth: el.scrollWidth,
            clientWidth: el.clientWidth,
          }))
          expect(scrollWidth, `blok #${i} tidak boleh overflow (scrollWidth<=clientWidth)`).toBeLessThanOrEqual(clientWidth)
        }

        // B2: accordion harus terkolaps (hanya Pembayaran terbuka), jadi
        // kartu accordion & kartu kalender harus setinggi baris (align-items
        // stretch, bukan start) — tanpa area abu-abu kosong di bawah salah
        // satu kartu.
        const accordionBox = await page.locator('.bh-accordion-card').boundingBox()
        expect(accordionBox).not.toBeNull()
        const bottomGap = Math.abs((accordionBox!.y + accordionBox!.height) - (nextWeekBox!.y + nextWeekBox!.height))
        expect(bottomGap, 'tepi bawah kartu accordion vs kartu kalender di row 2').toBeLessThanOrEqual(24)
      }
      await page.screenshot({ path: test.info().outputPath(`bh-penuh-${w.name}.png`), fullPage: true })
    })

    test(`kosong: tanpa pengukuran/tagihan, tanpa kartu kosong/tautan mati (${w.name})`, async ({ page }) => {
      await mockBackend(page, homeEmpty())
      await page.goto('/beranda')
      await expect(page.getByRole('heading', { name: 'Medina Qurani' })).toBeVisible()
      // B2: Pembayaran terbuka secara default; Komposisi tubuh tertutup
      // (hanya 1 panel terbuka sekaligus) — periksa isi Pembayaran dulu,
      // lalu buka Komposisi tubuh sebelum memeriksa isinya.
      await expect(page.getByText('Tagihan pertama terbit setelah latihan pertama dimulai.')).toBeVisible()
      await page.getByRole('button', { name: /Komposisi tubuh/ }).click()
      await expect(page.getByText('Belum ada pengukuran')).toBeVisible()
      await expect(page.getByText('Belum ada laporan sesi. Laporan muncul setelah coach mengirim sesi.')).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Komposisi tubuh' })).toHaveCount(0)
      await noOverflow(page)
      await page.screenshot({ path: test.info().outputPath(`bh-kosong-${w.name}.png`), fullPage: true })
    })

    test(`status trial: kartu pendaftaran, tanpa KPI/jam latihan (${w.name})`, async ({ page }) => {
      await mockBackend(page, homeGated('trial'), athleteDetail({ status: 'trial', level: null, coach: null }))
      await page.goto('/beranda')
      await expect(page.getByRole('heading', { name: 'Medina Qurani' })).toBeVisible()
      await expect(page.getByText('Sesi coba dijadwalkan')).toBeVisible()
      await expect(page.getByText('Sesi bulan ini')).toHaveCount(0)
      await noOverflow(page)
      await page.screenshot({ path: test.info().outputPath(`bh-gated-${w.name}.png`), fullPage: true })
    })

    test(`target sentuh >=44px pada kontrol utama (${w.name})`, async ({ page }) => {
      test.skip(!w.hasTouch, 'hanya relevan di pointer:coarse')
      await mockBackend(page, homeFull())
      await page.goto('/beranda')
      await expect(page.getByRole('heading', { name: 'Medina Qurani' })).toBeVisible()
      const selectors = ['.bh-accordion-btn', '.bh-report-navbtn', '.bh-nw-semua']
      for (const sel of selectors) {
        const links = page.locator(sel)
        const count = await links.count()
        expect(count, `${sel} harus ada`).toBeGreaterThan(0)
        for (let i = 0; i < count; i++) {
          const box = await links.nth(i).boundingBox()
          expect(box).not.toBeNull()
          if (box) expect(box.height, sel).toBeGreaterThanOrEqual(44)
        }
      }
    })
  })
}
