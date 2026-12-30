import { test, expect, type Page } from '@playwright/test'

/**
 * Tata letak /honor-saya (kontrak honor-tahap3.md, design HonorSaya.dc.html)
 * — API dipalsukan lewat page.route. Scope: slip (draf/disetujui), KPI,
 * koreksi slip, dan state kosong (belum ditautkan / belum ada kontrak).
 * "Pengajuan" sengaja TIDAK ada di sini (out of scope, lihat model.ts).
 */

const WIDTHS: Array<{ name: string; width: number; height: number; hasTouch: boolean; isMobile: boolean }> = [
  { name: '1440', width: 1440, height: 900, hasTouch: false, isMobile: false },
  { name: '820', width: 820, height: 1180, hasTouch: true, isMobile: false },
  { name: '390', width: 390, height: 844, hasTouch: true, isMobile: true },
]

const COMPONENTS = [
  { code: 's3', name: 'Sesi reguler 3 jam', type: 'SATUAN', unit: '/sesi', source: 'Tarif bawaan', audience: 'coach', default_rate: 125000, order_index: 3, used_count: 4 },
]

const ME = {
  person_type: 'coach',
  id: 'dani',
  name: 'Dani',
  role: 'Coach · Swift',
  periods: [
    { start: '2026-11-26', end: '2026-12-25', payday: '2026-12-31', status: 'draf', total: 2120000 },
    { start: '2026-10-26', end: '2026-11-25', payday: '2026-11-30', status: 'disetujui', total: 1970000 },
  ],
  kpis: { total: 2120000, sessions: 16, pending_corrections: 1 },
}

// Shapes match hs-backend commit 8398b7e (schemas/payroll.py
// MePeriodDetailOut, CorrectionOut) — no `period` wrapper (boundaries
// come from `me.periods`), `scheme` decides "belum diatur". Sessions/
// corrections carry a real session_id (SessionRowOut.session_id, see
// honor-saya/model.ts) — null only when no session was picked (kind=lainnya
// without one, or a resolved correction with no session link).
const DRAFT_DETAIL = {
  person_type: 'coach', id: 'dani', name: 'Dani', role: 'Coach · Swift', scheme: 'PER SESI', status: 'draf',
  lines: [
    { type: 's3', code: 's3', name: 'Sesi reguler 3 jam', qty: 16, rate: 90000, amount: 1440000, calc: '16 × Rp 90.000 · absensi coach', no_checkin: false },
  ],
  manual_lines: [],
  total: 2120000,
  no_checkin_count: 0,
  sessions: [{ session_id: 's1', date: '2026-12-12', program: 'Canopus 3', duration_minutes: 180, no_checkin: false }],
  corrections: [
    {
      id: 'kor1', session_id: 's1', session_label: 'Sab 12 Des · Canopus 3',
      session_date: '2026-12-12', session_program: 'Canopus 3', kind: 'menggantikan',
      text: 'Menggantikan Coach Helmi yang sakit.', status: 'menunggu', admin_note: null,
      manual_line_id: null, created_at: '2026-12-15T02:00:00Z', resolved_at: null, person_name: 'Dani',
    },
  ],
  bank_name: 'BCA',
  bank_account_number: '····1234',
  bank_account_holder: 'Dani',
  locked: false,
}

const APPROVED_DETAIL = {
  ...DRAFT_DETAIL,
  status: 'disetujui',
  corrections: [],
  locked: true,
}

async function mockBackend(page: Page, permissions: string[]) {
  await page.route('**/api/v1/auth/refresh', (route) => route.fulfill({ json: { data: { access_token: 'test-token' }, message: 'OK' } }))
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({ json: { data: { id: 'u-dani', name: 'Dani', email: 'dani@test.com', status: 'active', roles: [], permissions }, message: 'OK' } }),
  )
  await page.route('**/api/v1/settings/public', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/menus/my-menu**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/notifications/unread-count', (route) => route.fulfill({ json: { data: { count: 0 }, message: 'OK' } }))
  await page.route('**/api/v1/notifications/**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/payroll/components', (route) => route.fulfill({ json: { data: COMPONENTS, message: 'OK' } }))
  await page.route('**/api/v1/payroll/me', (route) => route.fulfill({ json: { data: ME, message: 'OK' } }))
  await page.route('**/api/v1/payroll/me/periods/2026-11-26', (route) => route.fulfill({ json: { data: DRAFT_DETAIL, message: 'OK' } }))
  await page.route('**/api/v1/payroll/me/periods/2026-10-26', (route) => route.fulfill({ json: { data: APPROVED_DETAIL, message: 'OK' } }))
}

async function noOverflow(page: Page) {
  const hasHScroll = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
  expect(hasHScroll, 'tidak boleh ada scroll horizontal').toBe(false)
}

function shot(name: string): string {
  return test.info().outputPath(`${name}.png`)
}

for (const w of WIDTHS) {
  test.describe(`tata letak /honor-saya @ ${w.name}`, () => {
    test.use({ viewport: { width: w.width, height: w.height }, hasTouch: w.hasTouch, isMobile: w.isMobile })

    test(`slip DRAF + KPI + koreksi (${w.name})`, async ({ page }) => {
      await mockBackend(page, ['dashboard.read'])
      await page.goto('/honor-saya')
      await expect(page.getByRole('heading', { name: 'Honor & pengajuan' })).toBeVisible()
      await expect(page.getByText('Slip ini hanya terlihat oleh Anda dan pengguna dengan izin Honor & gaji.')).toBeVisible()
      await expect(page.getByText('Rp 2.120.000').first()).toBeVisible()
      await expect(page.getByText(/Menggantikan Coach Helmi yang sakit/)).toBeVisible()
      await expect(page.getByText('MENUNGGU ADMIN')).toBeVisible()
      await noOverflow(page)
      if (w.name === '1440' || w.name === '390') {
        // Never a raw ISO date anywhere on the page (was "CAIR 2026-12-31" —
        // kontrak honor-tahap3.md §Frontend: human labels via periodName/monthLabel).
        const bodyText = await page.locator('body').innerText()
        expect(bodyText).not.toMatch(/\d{4}-\d{2}-\d{2}/)
      }
      await page.screenshot({ path: shot(`hs-draf-${w.name}`), fullPage: true })
    })

    test(`ajukan koreksi: validasi lalu kirim (${w.name})`, async ({ page }) => {
      await mockBackend(page, ['dashboard.read'])
      let posted: Record<string, unknown> | null = null
      await page.route('**/api/v1/payroll/me/periods/2026-11-26/corrections', async (route) => {
        posted = route.request().postDataJSON()
        await route.fulfill({
          json: {
            data: {
              id: 'kor2', session_id: null, session_label: null, kind: posted?.kind, text: posted?.text, status: 'menunggu',
              admin_note: null, manual_line_id: null, created_at: '2026-12-19T00:00:00Z', resolved_at: null, person_name: 'Dani',
            },
            message: 'OK',
          },
          status: 201,
        })
      })
      await page.goto('/honor-saya')
      await page.getByRole('button', { name: 'Ajukan koreksi' }).click()
      await page.getByRole('button', { name: 'Kirim ke admin' }).click()
      await expect(page.getByText(/Tulis keterangan/)).toBeVisible()
      await page.getByLabel('Keterangan').fill('saya absen masuk tapi aplikasi error')
      await page.getByRole('button', { name: 'Kirim ke admin' }).click()
      await expect.poll(() => posted).toEqual({ session_id: null, kind: 'tidak_tercatat', text: 'saya absen masuk tapi aplikasi error' })
      await expect(page.getByText('Koreksi terkirim ke admin.')).toBeVisible()
      await noOverflow(page)
    })

    test(`slip periode lalu DISETUJUI, tanpa form koreksi (${w.name})`, async ({ page }) => {
      await mockBackend(page, ['dashboard.read'])
      await page.goto('/honor-saya')
      await expect(page.getByText('Sesi reguler 3 jam').first()).toBeVisible()
      await page.getByRole('button', { name: 'Nov 2026' }).click()
      await expect(page.getByText('Dibayar 30 Nov 2026 ke rekening BCA ····1234')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Ajukan koreksi' })).toHaveCount(0)
      await noOverflow(page)
      await page.screenshot({ path: shot(`hs-disetujui-${w.name}`), fullPage: true })
    })

    test(`belum ditautkan ke coach/pegawai (${w.name})`, async ({ page }) => {
      await mockBackend(page, ['dashboard.read'])
      await page.route('**/api/v1/payroll/me', (route) =>
        route.fulfill({ json: { error: { code: 'PAYROLL_NOT_LINKED', message: 'Tidak ditemukan.' } }, status: 404 }),
      )
      await page.goto('/honor-saya')
      await expect(page.getByText(/belum ditautkan/i)).toBeVisible()
      await noOverflow(page)
    })

    test(`kontrak belum diatur admin (${w.name})`, async ({ page }) => {
      await mockBackend(page, ['dashboard.read'])
      await page.route('**/api/v1/payroll/me/periods/2026-11-26', (route) =>
        route.fulfill({ json: { data: { ...DRAFT_DETAIL, scheme: 'BELUM DIATUR', total: 0, lines: [], corrections: [] }, message: 'OK' } }),
      )
      await page.goto('/honor-saya')
      await expect(page.getByText('Kontrak honor Anda belum diatur admin.')).toBeVisible()
      await noOverflow(page)
    })

    test(`target sentuh >=44px (${w.name})`, async ({ page }) => {
      test.skip(!w.hasTouch, 'hanya relevan di pointer:coarse')
      await mockBackend(page, ['dashboard.read'])
      await page.goto('/honor-saya')
      await page.getByRole('button', { name: 'Ajukan koreksi' }).click()
      const boxes = await Promise.all(
        (await page.locator('button.tf-btn, .hn-seg button, select.tf-fld').all()).map((l) => l.boundingBox()),
      )
      for (const box of boxes) {
        expect(box).not.toBeNull()
        if (box) expect(box.height).toBeGreaterThanOrEqual(44)
      }
    })
  })
}
