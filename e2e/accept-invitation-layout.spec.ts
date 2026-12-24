import { test, expect, type Page } from '@playwright/test'

/**
 * Tata letak /accept-invitation (coach/pegawai) direstyle desain v6 papan
 * 2.3 — API dipalsukan lewat page.route. Diuji di 1440/820/390.
 *
 * polesan-undangan §3: GET /api/v1/auth/invitations/lookup?token= dipanggil
 * begitu ada token di URL — dipalsukan di sini juga, selain
 * /auth/accept-invitation.
 */

const WIDTHS: Array<{ name: string; width: number; height: number; hasTouch: boolean; isMobile: boolean }> = [
  { name: '1440', width: 1440, height: 900, hasTouch: false, isMobile: false },
  { name: '820', width: 820, height: 1180, hasTouch: true, isMobile: false },
  { name: '390', width: 390, height: 844, hasTouch: true, isMobile: true },
]

const LOOKUP_VALID = { email: 'coach.budi@contoh.id', name: 'Budi Santoso', expires_at: '2030-01-01T00:00:00Z' }

async function mockLookup(page: Page, data: unknown, status = 200) {
  await page.route('**/api/v1/auth/invitations/lookup**', (route) => {
    if (status !== 200) {
      return route.fulfill({ status, json: { error: { code: 'AUTH_INVALID_INVITATION_TOKEN', message: 'Token undangan tidak valid atau telah digunakan', details: [], request_id: 'x' } } })
    }
    return route.fulfill({ json: { data, message: 'OK' } })
  })
}

async function noOverflow(page: Page) {
  const hasHScroll = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
  expect(hasHScroll, 'tidak boleh ada scroll horizontal').toBe(false)
}

for (const w of WIDTHS) {
  test.describe(`tata letak /accept-invitation @ ${w.name}`, () => {
    test.use({ viewport: { width: w.width, height: w.height }, hasTouch: w.hasTouch, isMobile: w.isMobile })

    test(`kartu undangan + tombol Google + form kata sandi, tanpa overflow (${w.name})`, async ({ page }) => {
      await mockLookup(page, LOOKUP_VALID)
      await page.goto('/accept-invitation?token=abc')
      await expect(page.getByRole('heading', { name: 'Anda diundang ke Klub ALLSTAR Inline Skate' })).toBeVisible()
      await expect(page.getByRole('button', { name: /Lanjut dengan Google/ })).toBeVisible()
      await expect(page.getByText('atau buat kata sandi', { exact: true })).toBeVisible()
      await expect(page.getByLabel(/^Kata sandi/)).toBeVisible()
      await noOverflow(page)
    })

    test(`polesan-undangan §3: menampilkan "Undangan untuk {email}" (${w.name})`, async ({ page }) => {
      await mockLookup(page, LOOKUP_VALID)
      await page.goto('/accept-invitation?token=abc')
      await expect(page.getByLabel('Undangan untuk')).toHaveValue(LOOKUP_VALID.email)
      await noOverflow(page)
    })

    test(`polesan-undangan §3: lookup gagal (token tidak berlaku) tampil langsung, tanpa submit (${w.name})`, async ({ page }) => {
      await mockLookup(page, null, 400)
      await page.goto('/accept-invitation?token=sudah-dipakai')
      await expect(page.getByText('UNDANGAN TIDAK BERLAKU')).toBeVisible()
      await expect(page.getByLabel(/^Kata sandi/)).toHaveCount(0)
      await noOverflow(page)
    })

    test(`owner fix: badge netral "UNDANGAN AKUN" (halaman dipakai coach maupun pegawai) (${w.name})`, async ({ page }) => {
      await mockLookup(page, LOOKUP_VALID)
      await page.goto('/accept-invitation?token=abc')
      await expect(page.getByText('UNDANGAN AKUN')).toBeVisible()
      await expect(page.getByText('UNDANGAN PEGAWAI')).toHaveCount(0)
    })

    test(`target sentuh ≥44px untuk tombol Google (${w.name})`, async ({ page }) => {
      test.skip(!w.hasTouch, 'hanya relevan di pointer:coarse')
      await mockLookup(page, LOOKUP_VALID)
      await page.goto('/accept-invitation?token=abc')
      const box = await page.getByRole('button', { name: /Lanjut dengan Google/ }).boundingBox()
      expect(box, 'tombol Google harus ada').not.toBeNull()
      expect(box!.height, `tombol Google < 44px: ${box!.height}`).toBeGreaterThanOrEqual(44)
    })

    test(`submit sukses menampilkan layar berhasil, tanpa overflow (${w.name})`, async ({ page }) => {
      await mockLookup(page, LOOKUP_VALID)
      await page.route('**/api/v1/auth/accept-invitation', (route) =>
        route.fulfill({ json: { data: null, message: 'OK' } }),
      )
      await page.goto('/accept-invitation?token=abc')
      await page.getByLabel(/^Kata sandi/).fill('Rahasia123!')
      await page.getByLabel(/^Ulangi kata sandi/).fill('Rahasia123!')
      await page.getByRole('button', { name: /Buat kata sandi/ }).click()
      await expect(page.getByRole('heading', { name: 'Akun berhasil diaktifkan' })).toBeVisible()
      await noOverflow(page)
    })

    test(`tanpa token: layar tidak berlaku, tanpa overflow (${w.name})`, async ({ page }) => {
      await page.goto('/accept-invitation')
      await expect(page.getByText('UNDANGAN TIDAK BERLAKU')).toBeVisible()
      await noOverflow(page)
    })
  })
}
