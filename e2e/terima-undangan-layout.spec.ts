import { test, expect, type Page } from '@playwright/test'

/**
 * Tata letak halaman publik /terima-undangan (desain v6 papan 2.3) — API
 * dipalsukan lewat page.route. Diuji di 1440/820/390.
 */

const WIDTHS: Array<{ name: string; width: number; height: number; hasTouch: boolean; isMobile: boolean }> = [
  { name: '1440', width: 1440, height: 900, hasTouch: false, isMobile: false },
  { name: '820', width: 820, height: 1180, hasTouch: true, isMobile: false },
  { name: '390', width: 390, height: 844, hasTouch: true, isMobile: true },
]

const LOOKUP_VALID = {
  status: 'valid' as const,
  inviter_name: 'Hendra Qurani',
  inviter_relation: 'Ayah',
  relation: 'Ibu',
  email: 'sari@contoh.id',
  children: [
    { first_name: 'Medina', initials: 'MQ', meta: '9 tahun · Canopus 1' },
    { first_name: 'Rafa', initials: 'RQ', meta: '6 tahun · Swift' },
  ],
}

async function mockLookup(page: Page, data: unknown) {
  await page.route('**/api/v1/family/invitations/lookup**', (route) => route.fulfill({ json: { data, message: 'OK' } }))
}

async function noOverflow(page: Page) {
  const hasHScroll = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
  expect(hasHScroll, 'tidak boleh ada scroll horizontal').toBe(false)
}

/**
 * Owner finding: kartu .ti-card menyisakan ruang kosong besar di bawah
 * elemen terakhir (bug: .ti tak punya align-items, jadi .ti-card stretch
 * ke tinggi penuh viewport). Pastikan jarak dari bawah kartu ke elemen
 * terakhirnya tidak lebih dari padding-bottom desain (+2px toleransi).
 */
async function assertCardBottomTight(page: Page) {
  const result = await page.evaluate(() => {
    const card = document.querySelector('.ti-card')
    if (!card) return null
    const paddingBottom = parseFloat(getComputedStyle(card).paddingBottom)
    const cardBottom = card.getBoundingClientRect().bottom
    const last = card.lastElementChild
    if (!last) return null
    const lastBottom = last.getBoundingClientRect().bottom
    return { paddingBottom, gap: cardBottom - lastBottom }
  })
  expect(result, '.ti-card dan elemen terakhirnya harus ada').not.toBeNull()
  expect(result!.gap, 'jarak bawah kartu ke elemen terakhir melebihi padding desain').toBeLessThanOrEqual(result!.paddingBottom + 2)
}

for (const w of WIDTHS) {
  test.describe(`tata letak /terima-undangan @ ${w.name}`, () => {
    test.use({ viewport: { width: w.width, height: w.height }, hasTouch: w.hasTouch, isMobile: w.isMobile })

    test(`valid: kartu undangan + form buat akun tampil, tanpa overflow (${w.name})`, async ({ page }) => {
      await mockLookup(page, LOOKUP_VALID)
      await page.goto('/terima-undangan?token=abc')
      await expect(page.getByText(/Hendra Qurani \(Ayah\)/)).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Buat akun untuk menerima' })).toBeVisible()
      await expect(page.getByRole('button', { name: /Lanjut dengan Google/ })).toBeVisible()
      await expect(page.getByText('atau isi data')).toBeVisible()
      await noOverflow(page)
      await assertCardBottomTight(page)
    })

    test(`"Masuk untuk menerima" JUGA punya tombol Google (owner fix), tanpa overflow (${w.name})`, async ({ page }) => {
      await mockLookup(page, LOOKUP_VALID)
      await page.goto('/terima-undangan?token=abc')
      await expect(page.getByRole('heading', { name: 'Buat akun untuk menerima' })).toBeVisible()
      await page.getByRole('button', { name: /Sudah punya akun Allstar/ }).click()
      await expect(page.getByRole('heading', { name: 'Masuk untuk menerima' })).toBeVisible()
      await expect(page.getByRole('button', { name: /Lanjut dengan Google/ })).toBeVisible()
      await expect(page.getByText('atau masuk dengan kata sandi')).toBeVisible()
      await noOverflow(page)
      await assertCardBottomTight(page)
    })

    test(`toggle ke "Masuk" menampilkan form login, tanpa overflow (${w.name})`, async ({ page }) => {
      await mockLookup(page, LOOKUP_VALID)
      await page.goto('/terima-undangan?token=abc')
      await expect(page.getByRole('heading', { name: 'Buat akun untuk menerima' })).toBeVisible()
      await page.getByRole('button', { name: /Sudah punya akun Allstar/ }).click()
      await expect(page.getByRole('heading', { name: 'Masuk untuk menerima' })).toBeVisible()
      await noOverflow(page)
      await assertCardBottomTight(page)
    })

    test(`buat akun sukses menampilkan layar berhasil, tanpa overflow (${w.name})`, async ({ page }) => {
      await mockLookup(page, LOOKUP_VALID)
      await page.route('**/api/v1/family/invitations/accept/new', (route) =>
        route.fulfill({
          status: 201,
          json: { data: { access_token: 'tok', token_type: 'bearer', user: { id: 'u2', name: 'Sari Qurani', email: 'sari@contoh.id', status: 'active' } }, message: 'OK' },
        }),
      )
      await page.route('**/api/v1/auth/me', (route) =>
        route.fulfill({ json: { data: { id: 'u2', name: 'Sari Qurani', email: 'sari@contoh.id', status: 'active', roles: [], permissions: [] }, message: 'OK' } }),
      )
      await page.goto('/terima-undangan?token=abc')
      await expect(page.getByRole('heading', { name: 'Buat akun untuk menerima' })).toBeVisible()
      await page.getByLabel('Nama lengkap').fill('Sari Qurani')
      await page.getByLabel('Nomor handphone').fill('081322904471')
      await page.getByLabel('Kata sandi').fill('Rahasia123!')
      await page.getByRole('checkbox').click()
      await page.getByRole('button', { name: 'Buat akun & terima undangan' }).click()
      await expect(page.getByRole('heading', { name: 'Selamat datang, Sari' })).toBeVisible()
      await noOverflow(page)
      await assertCardBottomTight(page)
    })

    test(`target sentuh ≥44px untuk tombol Google (${w.name})`, async ({ page }) => {
      test.skip(!w.hasTouch, 'hanya relevan di pointer:coarse')
      await mockLookup(page, LOOKUP_VALID)
      await page.goto('/terima-undangan?token=abc')
      const box = await page.getByRole('button', { name: /Lanjut dengan Google/ }).boundingBox()
      expect(box, 'tombol Google harus ada').not.toBeNull()
      expect(box!.height, `tombol Google < 44px: ${box!.height}`).toBeGreaterThanOrEqual(44)
    })

    test(`tidak berlaku (used/invalid): satu layar sama, tanpa overflow (${w.name})`, async ({ page }) => {
      await mockLookup(page, { status: 'invalid' })
      await page.goto('/terima-undangan?token=xyz')
      await expect(page.getByText('UNDANGAN TIDAK BERLAKU')).toBeVisible()
      await noOverflow(page)
      await assertCardBottomTight(page)
    })

    test(`polesan-undangan §2: badge "AKSES PENUH" tidak menghimpit kalimat pengundang (${w.name})`, async ({ page }) => {
      await mockLookup(page, LOOKUP_VALID)
      await page.goto('/terima-undangan?token=abc')
      await expect(page.getByText(/Hendra Qurani \(Ayah\)/)).toBeVisible()
      const textBox = await page.locator('.ti-invite-text').boundingBox()
      const badgeBox = await page.locator('.ti-invite-badge').boundingBox()
      expect(textBox, 'teks kalimat harus ada').not.toBeNull()
      expect(badgeBox, 'badge AKSES PENUH harus ada').not.toBeNull()
      if (w.name === '390') {
        // Narrow: badge wraps to its own row below the sentence.
        expect(badgeBox!.y, 'di 390px badge harus turun ke baris sendiri').toBeGreaterThanOrEqual(textBox!.y + textBox!.height - 2)
      } else {
        // 1440/820 (identik desain): tetap satu baris — tidak ada overlap vertikal besar.
        expect(badgeBox!.y, `di ${w.name}px badge harus tetap satu baris dengan teks`).toBeLessThan(textBox!.y + textBox!.height)
      }
      await noOverflow(page)
    })
  })
}
