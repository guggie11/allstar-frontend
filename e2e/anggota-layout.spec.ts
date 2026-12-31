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
  { id: 'm1', reg_no: 'REG-2026-00001', name: 'Kirana Dewi', age: 9, sex: 'P', is_self: false, parent_name: 'Budi Dewi', phone: '0812-xxxx-1200', level: { id: 'swift', name: 'Swift', alias: null }, program: { id: 'weekday', name: 'Reguler Weekday' }, coach: { id: 'cd', name: 'Coach Dani' }, status: 'active', since: '2026-07-01T00:00:00Z', invoice_status: 'lunas' },
  { id: 'm2', reg_no: 'REG-2026-00002', name: 'Laras Wening', age: 12, sex: 'P', is_self: false, parent_name: 'Rina Wening', phone: '0813-xxxx-1300', level: { id: 'c1', name: 'Canopus 1', alias: 'Elite 1' }, program: null, coach: null, status: 'cuti', since: '2026-03-01T00:00:00Z', invoice_status: 'dibekukan' },
]

const SUMMARY = {
  active: 1, cuti: 1, nonaktif: 0, total: 2, new_this_month: 0,
  per_level: [
    { id: 'swift', name: 'Swift', alias: null, capacity: 20, member_count: 1 },
    { id: 'c1', name: 'Canopus 1', alias: 'Elite 1', capacity: 8, member_count: 8 },
  ],
  per_program: [{ id: 'weekday', name: 'Reguler Weekday', member_count: 1 }],
  issues: [
    { kind: 'no_level', label: 'Anggota tanpa level', count: 0 },
    { kind: 'no_program', label: 'Anggota tanpa program', count: 1 },
    { kind: 'over_capacity', label: '0 level melebihi kapasitas', count: 0 },
    { kind: 'cuti', label: 'Sedang cuti', count: 1 },
  ],
  needs_action_members: 1,
}

async function mockBackend(
  page: Page,
  permissions = ['members.read', 'members.update', 'training.read', 'training.update'],
  roles: Array<{ slug: string; name: string }> = [{ slug: 'super-admin', name: 'Super Admin' }],
) {
  await page.route('**/api/v1/auth/refresh', (route) => route.fulfill({ json: { data: { access_token: 'test-token' }, message: 'OK' } }))
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({ json: { data: { id: 'u1', name: 'Admin', email: 'admin@test.com', status: 'active', roles, permissions }, message: 'OK' } }),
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
  await page.route(/\/api\/v1\/members\?/, (route) => {
    const url = new URL(route.request().url())
    const issue = url.searchParams.get('issue')
    const status = url.searchParams.get('status')
    let items = MEMBERS
    if (issue === 'any') items = MEMBERS.filter((m) => !m.level || !m.program || m.status === 'cuti')
    else if (issue === 'no_level') items = MEMBERS.filter((m) => !m.level)
    else if (issue === 'no_program') items = MEMBERS.filter((m) => !m.program)
    else if (issue === 'over_capacity') items = []
    else if (issue === 'cuti') items = MEMBERS.filter((m) => m.status === 'cuti')
    else if (status) items = MEMBERS.filter((m) => m.status === status)
    route.fulfill({ json: { data: { items, total: items.length, page: 1, page_size: 20 }, message: 'OK' } })
  })
  await page.route(/\/api\/v1\/members\/(m1|m2)$/, (route) => {
    const id = route.request().url().split('/').pop()
    const m = MEMBERS.find((x) => x.id === id)!
    route.fulfill({
      json: {
        data: {
          ...m,
          birth_date: '2017-05-01',
          coach_options: m.level ? [{ id: 'cd', name: 'Coach Dani' }] : [],
          family_accounts: [{ user_id: 'u-parent', name: m.parent_name, relation: 'Ayah', phone: m.phone, is_owner: true }],
          cuti_note: m.status === 'cuti' ? 'Cedera lutut' : null,
          nonaktif_reason: null,
          history: m.id === 'm1'
            ? [
                {
                  id: 'e1', kind: 'status', from_value: null, to_value: 'active', from_label: null, to_label: 'Aktif',
                  reason: null, by_user_name: 'Admin · Rina', at: '2026-12-03T06:42:42Z',
                },
                {
                  id: 'e2', kind: 'level', from_value: 'c1', to_value: 'swift', from_label: 'Canopus 1', to_label: 'Swift',
                  reason: 'hasil asesmen ulang', by_user_name: 'Admin · Rina', at: '2026-11-01T00:00:00Z',
                },
              ]
            : [{ id: 'e1', kind: 'status', from_value: null, to_value: 'cuti', from_label: null, to_label: 'Cuti', reason: 'Cedera lutut', by_user_name: 'Admin · Rina', at: '2026-12-03T06:42:42Z' }],
        },
        message: 'OK',
      },
    })
  })
  await page.route(/\/api\/v1\/members\/(m1|m2)\/status$/, async (route) => {
    const id = route.request().url().split('/').slice(-2, -1)[0]
    const body = route.request().postDataJSON() as { status: string }
    const m = MEMBERS.find((x) => x.id === id)
    if (m) m.status = body.status as typeof m.status
    route.fulfill({ json: { data: m, message: 'OK' } })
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

    test.beforeEach(() => {
      MEMBERS[0].status = 'active'
      MEMBERS[1].status = 'cuti'
    })

    test(`daftar + KPI + detail panel (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/anggota')
      await expect(page.getByRole('heading', { name: 'Anggota' })).toBeVisible()
      await expect(page.getByRole('region', { name: 'Daftar anggota' }).getByText('Kirana Dewi')).toBeVisible()
      await expect(page.getByText('Anggota aktif', { exact: true })).toBeVisible()
      // Ekspor Excel removed for Tahap 1 (owner round 2: dead button).
      await expect(page.getByRole('button', { name: /Ekspor Excel/i })).toHaveCount(0)
      // Canopus 1 is exactly full (8/8) — must NOT be painted red like
      // over-capacity (owner round 2 + backend over_capacity now strict >).
      await expect(page.getByText('8 / 8')).toHaveCSS('color', 'rgb(74, 76, 78)')
      // Table columns match the design exactly (AnggotaManagement.dc.html
      // L160-161): no separate Coach column, HADIR/IURAN/ASESMEN added.
      const headers = await page.getByRole('columnheader').allTextContents()
      expect(headers).toEqual(['ANGGOTA · ORANG TUA', 'LEVEL · PROGRAM', 'HADIR', headers[3], 'ASESMEN', 'STATUS'])
      expect(headers[3]).toMatch(/^IURAN [A-Z]{3}$/)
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
      await page.locator('.tp-step__card', { hasText: 'Canopus 1' }).click()
      const card = page.locator('.tp-level')
      await expect(card.getByText('(Elite 1)')).toBeVisible()
      await expect(card.getByText('12 SESI/BULAN')).toBeVisible()
      await expect(card.getByText('Coach: Coach Sandri, Coach Helmi')).toBeVisible()
      await expect(card.getByText('5/8')).toBeVisible()
      await noOverflow(page)
      await card.screenshot({ path: shot(`ka-level-card-${w.name}`) })
    })

    test(`'Perlu tindakan' pakai GET /members?issue=any|<kind> (ee9847b, c13e588) (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/anggota')
      const list = page.getByRole('region', { name: 'Daftar anggota' })
      await expect(list.getByText('Kirana Dewi')).toBeVisible()

      // Tab "Perlu tindakan" tanpa jenis dipilih: satu request ?issue=any.
      const [anyReq] = await Promise.all([
        page.waitForRequest((r) => r.url().includes('/members?') && r.url().includes('issue=any')),
        page.getByRole('tab', { name: 'Perlu tindakan' }).click(),
      ])
      expect(anyReq.url()).toContain('issue=any')
      await expect(list.getByText('Laras Wening')).toBeVisible()
      await expect(list.getByText('Kirana Dewi')).toHaveCount(0)
      await expect(page.getByText(/Semua jenis perlu tindakan \(gabungan\)/i)).toBeVisible()
      await noOverflow(page)

      // Pilih satu jenis spesifik lewat picker — request tunggal ?issue=cuti.
      const picker = page.getByRole('group', { name: 'Jenis perlu tindakan' })
      const [cutiReq] = await Promise.all([
        page.waitForRequest((r) => r.url().includes('/members?') && r.url().includes('issue=cuti')),
        picker.getByRole('button', { name: /Sedang cuti/ }).click(),
      ])
      expect(cutiReq.url()).toContain('issue=cuti')
      await expect(list.getByText('Laras Wening')).toBeVisible()
      await expect(page.getByText(/Semua jenis perlu tindakan/i)).toHaveCount(0)
      await noOverflow(page)
      await page.screenshot({ path: shot(`am-issue-filter-${w.name}`), fullPage: true })

      // over_capacity: table heading is member-perspective, unlike the
      // summary's level-count label (c13e588).
      const [overReq] = await Promise.all([
        page.waitForRequest((r) => r.url().includes('/members?') && r.url().includes('issue=over_capacity')),
        picker.getByRole('button', { name: /level melebihi kapasitas/i }).click(),
      ])
      expect(overReq.url()).toContain('issue=over_capacity')
      await expect(page.getByText(/Anggota di level yang melebihi kapasitas/i)).toBeVisible()
    })

    test(`riwayat menampilkan from_label/to_label, bukan uuid mentah (bdceeac) (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/anggota')
      await page.getByRole('region', { name: 'Daftar anggota' }).getByText('Kirana Dewi').click()
      await page.getByRole('tab', { name: 'Riwayat' }).click()
      await expect(page.getByText(/Level: Canopus 1 → Swift \(hasil asesmen ulang\)/)).toBeVisible()
      await expect(page.getByText(/Status: — → Aktif/)).toBeVisible()
      await noOverflow(page)
    })

    test(`panel status reset ke status baru setelah simpan sukses (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/anggota')
      await page.getByRole('region', { name: 'Daftar anggota' }).getByText('Kirana Dewi').click()
      await page.getByRole('tab', { name: 'Status' }).click()
      await page.getByPlaceholder('mis. cedera lutut').fill('Cedera lutut')
      await page.getByRole('button', { name: 'Ajukan cuti' }).click()

      await expect(page.getByRole('status')).toContainText(/cuti\. iuran tidak ditagih/i)
      // Must reflect the new current status, not keep the just-applied one.
      await expect(page.getByRole('button', { name: 'Ajukan cuti' })).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Aktifkan kembali' })).toBeVisible()
      await expect(page.getByRole('radio', { name: 'Aktif', exact: true })).toHaveAttribute('aria-checked', 'true')
      await noOverflow(page)
    })

    test(`read-only (members.read only) sees no checkboxes/bulk bar, layout stays correct (FE review B1) (${w.name})`, async ({ page }) => {
      await mockBackend(page, ['members.read', 'training.read'], [{ slug: 'staff', name: 'Staff' }])
      await page.goto('/anggota')
      await expect(page.getByRole('region', { name: 'Daftar anggota' }).getByText('Kirana Dewi')).toBeVisible()
      await expect(page.getByRole('checkbox', { name: /Pilih/i })).toHaveCount(0)
      await expect(page.getByText('Pindahkan program')).toHaveCount(0)
      // Column headers still line up without an empty checkbox gutter.
      await expect(page.getByRole('columnheader', { name: 'ANGGOTA · ORANG TUA' })).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: shot(`am-readonly-${w.name}`), fullPage: true })
      await page.locator('.am-table-wrap').screenshot({ path: shot(`am-readonly-table-${w.name}`) })
    })

    test(`reason error sets aria-invalid/describedby and focus (FE review M2) (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/anggota')
      await page.getByRole('region', { name: 'Daftar anggota' }).getByText('Kirana Dewi').click()
      await page.getByRole('tab', { name: 'Status' }).click()
      const input = page.getByPlaceholder('mis. cedera lutut')
      await page.getByRole('button', { name: 'Ajukan cuti' }).click()
      const err = page.getByRole('alert')
      await expect(err).toBeVisible()
      const errId = await err.getAttribute('id')
      await expect(input).toHaveAttribute('aria-invalid', 'true')
      await expect(input).toHaveAttribute('aria-describedby', errId ?? '')
      await expect(input).toBeFocused()
      await noOverflow(page)
    })

    test(`ladder bar fill wired to member_count/capacity (FE review L1) (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/training')
      await expect(page.getByRole('heading', { name: 'Kelola pelatihan' })).toBeVisible()
      // Swift: 18/20 = 90%, not over capacity.
      const swiftFill = page.locator('.tp-step').nth(0).locator('.tp-bar > span')
      const swiftWidth = await swiftFill.evaluate((el) => el.style.width)
      expect(swiftWidth).toBe('90%')
      // Canopus 1: 5/8 = 62.5% rounded to 63%, not over.
      const c1Fill = page.locator('.tp-step').nth(1).locator('.tp-bar > span')
      const c1Width = await c1Fill.evaluate((el) => el.style.width)
      expect(c1Width).toBe('63%')
      const c1Bg = await c1Fill.evaluate((el) => getComputedStyle(el).backgroundColor)
      expect(c1Bg).not.toBe('rgb(192, 64, 42)')
      await noOverflow(page)
    })
  })
}
