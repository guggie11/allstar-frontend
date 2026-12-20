import { test, expect, type Page } from '@playwright/test'

/**
 * Pemeriksaan tata letak halaman Masuk / Lupa kata sandi (papan 08 "Masuk").
 *
 * Bukan perbandingan piksel-demi-piksel dengan desain: ini jaring pengaman
 * yang menangkap kelas bug yang pernah lolos dari audit kliping biasa
 * (audit kliping hanya memeriksa potongan oleh overflow:hidden/viewport,
 * bukan dua blok teks yang saling bersentuhan/tumpang tindih padahal
 * sama-sama "tidak terpotong").
 *
 * Tiga aturan, diuji di /login, /forgot-password, dan
 * /login?oauth_error=no_account (ketiganya berbagi panel foto yang sama),
 * pada 1440 (desktop), 820 (tablet, hasTouch) dan 390 (mobile, isMobile):
 *
 * 1. Blok logo panel foto dan blok judul/jadwal tidak boleh bersentuhan —
 *    harus ada jarak vertikal nyata di antara keduanya.
 * 2. Jarak label -> isian pada setiap pasangan label/input harus ≤10px
 *    (bug line-height global membuat baris judul/label melebar jauh lebih
 *    dari itu).
 * 3. Tombol "Lihat/Sembunyi" di dalam isian sandi harus center vertikal
 *    terhadap isian itu, toleransi ±2px.
 */

const WIDTHS: Array<{ name: string; width: number; height: number; hasTouch: boolean; isMobile: boolean }> = [
  { name: '1440', width: 1440, height: 900, hasTouch: false, isMobile: false },
  { name: '820', width: 820, height: 1180, hasTouch: true, isMobile: false },
  { name: '390', width: 390, height: 844, hasTouch: true, isMobile: true },
]

const ROUTES = ['/login', '/forgot-password', '/login?oauth_error=no_account']

async function rect(page: Page, selector: string) {
  const el = page.locator(selector).first()
  await expect(el).toBeVisible()
  const box = await el.boundingBox()
  if (!box) throw new Error(`no bounding box for ${selector}`)
  return box
}

async function maybeRect(page: Page, selector: string) {
  const el = page.locator(selector).first()
  if ((await el.count()) === 0) return null
  if (!(await el.isVisible())) return null
  return el.boundingBox()
}

for (const w of WIDTHS) {
  test.describe(`tata letak @ ${w.name}`, () => {
    test.use({ viewport: { width: w.width, height: w.height }, hasTouch: w.hasTouch, isMobile: w.isMobile })

    for (const route of ROUTES) {
      test(`panel foto: logo tidak bersentuhan dengan judul (${route})`, async ({ page }) => {
        await page.goto(route)
        const brand = await rect(page, '.au-brand')
        const hero = await rect(page, '.au-hero')
        const gap = hero.y - (brand.y + brand.height)
        expect(gap, `jarak logo->judul harus positif & nyata, dapat ${gap}px`).toBeGreaterThanOrEqual(8)
      })
    }

    test('judul kartu "Selamat datang kembali": baris rapat (line-height ≤1.3×font-size)', async ({ page }) => {
      await page.goto('/login')
      const h1 = page.locator('.au-h1').first()
      await expect(h1).toBeVisible()
      const { lh, fs } = await h1.evaluate((el) => {
        const s = getComputedStyle(el)
        return { lh: parseFloat(s.lineHeight), fs: parseFloat(s.fontSize) }
      })
      expect(lh / fs, `line-height ${lh}px untuk font ${fs}px terlalu renggang`).toBeLessThanOrEqual(1.3)
    })

    test('jarak label->isian Email ≤10px (/login)', async ({ page }) => {
      await page.goto('/login')
      const label = await rect(page, 'label[for="login-email"]')
      const input = await rect(page, '#login-email')
      const gap = input.y - (label.y + label.height)
      expect(gap).toBeGreaterThanOrEqual(0)
      expect(gap, `jarak label->isian terlalu besar: ${gap}px`).toBeLessThanOrEqual(10)
    })

    test('jarak baris "Kata sandi" -> isian sandi ≤10px (/login)', async ({ page }) => {
      await page.goto('/login')
      const row = await rect(page, '.au-pw-row')
      const wrap = await rect(page, '.au-pw-wrap')
      const gap = wrap.y - (row.y + row.height)
      expect(gap).toBeGreaterThanOrEqual(0)
      expect(gap, `jarak baris sandi->isian terlalu besar: ${gap}px`).toBeLessThanOrEqual(10)
    })

    test('jarak label->isian Email ≤10px (/forgot-password)', async ({ page }) => {
      await page.goto('/forgot-password')
      const label = await rect(page, 'label[for="forgot-email"]')
      const input = await rect(page, '#forgot-email')
      const gap = input.y - (label.y + label.height)
      expect(gap).toBeGreaterThanOrEqual(0)
      expect(gap, `jarak label->isian terlalu besar: ${gap}px`).toBeLessThanOrEqual(10)
    })

    test('tombol "Lihat" center vertikal terhadap isian sandi ±2px (/login)', async ({ page }) => {
      await page.goto('/login')
      const input = await rect(page, '#login-password')
      const toggle = await rect(page, '.au-pw-toggle')
      const inputCenter = input.y + input.height / 2
      const toggleCenter = toggle.y + toggle.height / 2
      expect(
        Math.abs(inputCenter - toggleCenter),
        `toggle tidak center: input=${inputCenter} toggle=${toggleCenter}`,
      ).toBeLessThanOrEqual(2)
    })

    test('target sentuh ≥44px untuk kontrol sentuh utama', async ({ page }) => {
      test.skip(!w.hasTouch, 'hanya relevan di pointer:coarse')
      await page.goto('/login')
      for (const sel of ['.au-tab', '.au-pw-toggle', '.au-back']) {
        const box = await maybeRect(page, sel)
        if (!box) continue
        expect(box.height, `${sel} < 44px: ${box.height}`).toBeGreaterThanOrEqual(44)
      }
    })
  })
}
