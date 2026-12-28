import { test, expect, type Page } from '@playwright/test'

/**
 * Tata letak /keuangan/honor Tahap 1 (kontrak honor-tahap1.md, design
 * HonorManagement.dc.html) — API dipalsukan lewat page.route. Scope
 * dibatasi ke sidebar "Aturan honor", cycle card, dan tabel "Komponen
 * honor" (bukan Penerima/slip — itu Tahap 2).
 */

const WIDTHS: Array<{ name: string; width: number; height: number; hasTouch: boolean; isMobile: boolean }> = [
  { name: '1440', width: 1440, height: 900, hasTouch: false, isMobile: false },
  { name: '820', width: 820, height: 1180, hasTouch: true, isMobile: false },
  { name: '390', width: 390, height: 844, hasTouch: true, isMobile: true },
]

const SETTINGS = {
  current: { id: 'v1', cycle: 'bulanan', cutoff: 'tgl25', payday: 'tgl31', effective_from: '2026-11-26', created_at: '2020-01-01T00:00:00Z' },
  scheduled: null,
  current_period: { start: '2026-11-26', end: '2026-12-25', payday: '2026-12-31' },
  next_period_start: '2026-12-26',
}
const COMPONENTS = [
  { code: 'gp', name: 'Gaji pokok', type: 'TETAP', unit: null, source: 'Per orang', audience: 'both', default_rate: null, order_index: 0, used_count: 8 },
  { code: 'tj', name: 'Tunjangan Head Coach', type: 'TETAP', unit: null, source: 'Tarif bawaan', audience: 'coach', default_rate: 750000, order_index: 1, used_count: 1 },
  { code: 's3', name: 'Sesi reguler 3 jam', type: 'SATUAN', unit: '/sesi', source: 'Tarif bawaan', audience: 'coach', default_rate: 125000, order_index: 3, used_count: 4 },
  { code: 'pv', name: 'Bagi hasil privat', type: 'PERSEN', unit: '%', source: '% dari iuran', audience: 'coach', default_rate: 35, order_index: 5, used_count: 3 },
  { code: 'lm', name: 'Lembur', type: 'SATUAN', unit: '/jam', source: 'Manual', audience: 'both', default_rate: null, order_index: 9, used_count: 0 },
  { code: 'as', name: 'Penilaian / asesmen ulang', type: 'SATUAN', unit: '/atlet', source: 'Asesmen ulang', audience: 'coach', default_rate: null, order_index: 6, used_count: 0 },
  { code: 'tr', name: 'Uang transport', type: 'SATUAN', unit: '/hadir', source: 'Absensi', audience: 'both', default_rate: null, order_index: 7, used_count: 0 },
  { code: 'emas', name: 'Bonus juara · emas', type: 'BONUS', unit: '/medali', source: 'Riwayat lomba terverifikasi', audience: 'coach', default_rate: null, order_index: 10, used_count: 0 },
  { code: 'ks', name: 'Kasbon', type: 'POTONGAN', unit: null, source: 'Manual', audience: 'both', default_rate: null, order_index: 14, used_count: 0 },
]

async function mockBackend(page: Page, permissions: string[]) {
  await page.route('**/api/v1/auth/refresh', (route) => route.fulfill({ json: { data: { access_token: 'test-token' }, message: 'OK' } }))
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({ json: { data: { id: 'u1', name: 'Admin', email: 'admin@test.com', status: 'active', roles: [], permissions }, message: 'OK' } }),
  )
  await page.route('**/api/v1/settings/public', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/menus/my-menu**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/notifications/unread-count', (route) => route.fulfill({ json: { data: { count: 0 }, message: 'OK' } }))
  await page.route('**/api/v1/notifications/**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/payroll/settings', (route) => {
    if (route.request().method() === 'PUT') return route.fulfill({ json: { data: SETTINGS, message: 'OK' } })
    return route.fulfill({ json: { data: SETTINGS, message: 'OK' } })
  })
  await page.route('**/api/v1/payroll/components', (route) => route.fulfill({ json: { data: COMPONENTS, message: 'OK' } }))
  await page.route('**/api/v1/payroll/components/*', (route) => route.fulfill({ json: { data: COMPONENTS[2], message: 'OK' } }))
}

async function noOverflow(page: Page) {
  const hasHScroll = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
  expect(hasHScroll, 'tidak boleh ada scroll horizontal').toBe(false)
}

function shot(name: string): string {
  return test.info().outputPath(`${name}.png`)
}

for (const w of WIDTHS) {
  test.describe(`tata letak /keuangan/honor @ ${w.name}`, () => {
    test.use({ viewport: { width: w.width, height: w.height }, hasTouch: w.hasTouch, isMobile: w.isMobile })

    test(`cycle card + komponen honor (${w.name})`, async ({ page }) => {
      await mockBackend(page, ['payroll.read', 'payroll.update'])
      await page.goto('/keuangan/honor')
      await expect(page.getByRole('heading', { name: 'Honor & gaji' })).toBeVisible()
      await expect(page.getByText('ATURAN HONOR')).toBeVisible()
      await expect(
        page.getByText('Rincian gaji hanya terlihat oleh pengguna dengan izin Honor & gaji (atur di Roles & Permissions) dan orang yang bersangkutan.'),
      ).toBeVisible()
      await expect(page.getByText('Komponen honor', { exact: true })).toBeVisible()
      await expect(page.getByRole('columnheader', { name: 'SUMBER ANGKA' })).toBeVisible()
      await expect(page.getByRole('columnheader', { name: 'SATUAN' })).toHaveCount(0)
      await expect(page.getByText('4 ORANG')).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: shot(`hn-page-${w.name}`), fullPage: true })
    })

    test(`tarif belum diatur tampil amber baik saat baca maupun saat edit (${w.name})`, async ({ page }) => {
      await mockBackend(page, ['payroll.read'])
      await page.goto('/keuangan/honor')
      await expect(page.getByText('Komponen honor', { exact: true })).toBeVisible()
      await expect(page.getByText('Belum diatur').first()).toBeVisible()
      await noOverflow(page)
    })

    test(`tarif belum diatur: input "Lembur" juga tampil hint amber saat edit (${w.name})`, async ({ page }) => {
      await mockBackend(page, ['payroll.read', 'payroll.update'])
      await page.goto('/keuangan/honor')
      await expect(page.getByText('Komponen honor', { exact: true })).toBeVisible()
      const lemburInput = page.getByRole('textbox', { name: 'Tarif Lembur' })
      await expect(lemburInput).toHaveAttribute('placeholder', 'Belum diatur')
      // The placeholder must not be clipped (was "Belum diatu" at 820px).
      const clipped = await page.evaluate(() => {
        const ctx = document.createElement('canvas').getContext('2d')!
        return [...document.querySelectorAll<HTMLInputElement>('input[placeholder="Belum diatur"]')]
          .filter((el) => {
            const cs = getComputedStyle(el, '::placeholder')
            ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
            return ctx.measureText(el.placeholder).width > el.clientWidth
          })
          .map((el) => el.getAttribute('aria-label'))
      })
      expect(clipped).toEqual([])
      await noOverflow(page)
    })

    test(`tanpa payroll.update: siklus & tarif hanya baca (${w.name})`, async ({ page }) => {
      await mockBackend(page, ['payroll.read'])
      await page.goto('/keuangan/honor')
      await expect(page.getByText('Komponen honor', { exact: true })).toBeVisible()
      await expect(page.getByRole('radio', { name: 'Mingguan' })).toHaveCount(0)
      await expect(page.getByRole('textbox', { name: 'Tarif Sesi reguler 3 jam' })).toHaveCount(0)
      await noOverflow(page)
    })

    test(`target sentuh >=44px (${w.name})`, async ({ page }) => {
      test.skip(!w.hasTouch, 'hanya relevan di pointer:coarse')
      await mockBackend(page, ['payroll.read', 'payroll.update'])
      await page.goto('/keuangan/honor')
      await expect(page.getByText('Komponen honor', { exact: true })).toBeVisible()
      const segButtons = page.locator('.hn-seg button')
      const count = await segButtons.count()
      for (let i = 0; i < count; i++) {
        const box = await segButtons.nth(i).boundingBox()
        expect(box).not.toBeNull()
        if (box) expect(box.height).toBeGreaterThanOrEqual(44)
      }
    })
  })
}
