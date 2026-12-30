import { test, expect, type Page } from '@playwright/test'

/**
 * Tata letak /jadwal-latihan (kontrak jadwal-latihan.md, desain v6) — API
 * dipalsukan lewat page.route (CI/local tidak punya backend jadwal-latihan
 * berjalan). Diuji di 1440, 820 (hasTouch) dan 390 (isMobile): tidak ada
 * scroll horizontal, target sentuh utama >=44px di pointer:coarse.
 *
 * Semua tanggal dihitung relatif terhadap "hari ini" (lewat page.evaluate /
 * kode di bawah tidak hardcode tanggal kalender) supaya suite ini tidak
 * kedaluwarsa.
 */

const WIDTHS: Array<{ name: string; width: number; height: number; hasTouch: boolean; isMobile: boolean }> = [
  { name: '1440', width: 1440, height: 900, hasTouch: false, isMobile: false },
  { name: '820', width: 820, height: 1180, hasTouch: true, isMobile: false },
  { name: '390', width: 390, height: 844, hasTouch: true, isMobile: true },
]

function todayISOWIB(): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
  const get = (t: string) => parts.find((p) => p.type === t)?.value
  return `${get('year')}-${get('month')}-${get('day')}`
}
function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12))
  return dt.toISOString().slice(0, 10)
}
/** Minggu ini (Senin-Minggu) seperti FE — dipakai supaya "izin" tanggal selalu tampil di minggu yang sedang ditampilkan saat test berjalan. */
function sundayOfThisWeek(todayIso: string): string {
  const [y, m, d] = todayIso.split('-').map(Number)
  const noon = new Date(Date.UTC(y, m - 1, d, 12))
  const dow = noon.getUTCDay() // 0=Minggu..6=Sabtu
  const toSunday = dow === 0 ? 0 : 7 - dow
  return addDays(todayIso, toSunday)
}

const TODAY = todayISOWIB()
const IZIN_DATE = sundayOfThisWeek(TODAY) // selalu di dalam minggu yang ditampilkan ("Minggu ini")

function athleteListItem(p: Record<string, unknown>) {
  return {
    reg_no: 'AS-2503-0117', status: 'active', is_self: false,
    program: { id: 'p1', name: 'Reguler Weekday' }, level: 'Canopus 1', coach: 'Sandri',
    submitted_at: '2026-03-04T03:00:00Z', age: 9,
    ...p,
  }
}

const MEDINA = athleteListItem({ id: 'medina', name: 'Medina Qurani', first_name: 'Medina', initials: 'MQ' })
const RAFA = athleteListItem({ id: 'rafa', name: 'Rafa Qurani', first_name: 'Rafa', initials: 'RQ', age: 6, level: 'Swift', coach: 'Dani' })

function schedule() {
  return {
    athletes: [
      { athlete_id: 'medina', name: 'Medina Qurani', initials: 'MQ', program: 'Reguler Weekday', level: 'Canopus 1' },
      { athlete_id: 'rafa', name: 'Rafa Qurani', initials: 'RQ', program: 'Reguler Weekend', level: 'Swift' },
    ],
    sessions: [
      {
        session_id: 's-medina-next', athlete_id: 'medina', date: addDays(TODAY, 2), start: '16:00:00', end: '18:00:00',
        program: 'Reguler Weekday', level: 'Canopus 1', venue: 'Lucky Square Lt. 5', coaches: ['Coach Sandri'],
        status: 'terjadwal', materials_title: 'Crossover kiri di tikungan', my_status: 'none', izin_reason: null, can_act: true,
      },
      {
        session_id: 's-rafa-next', athlete_id: 'rafa', date: addDays(TODAY, 3), start: '10:00:00', end: '12:00:00',
        program: 'Reguler Weekend', level: 'Swift', venue: 'Lucky Square Lt. 5', coaches: ['Coach Dani'],
        status: 'terjadwal', materials_title: 'Meluncur dua kaki', my_status: 'konfirmasi', izin_reason: null, can_act: true,
      },
      {
        session_id: 's-medina-today', athlete_id: 'medina', date: TODAY, start: '09:00:00', end: '11:00:00',
        program: 'Reguler Weekday', level: 'Canopus 1', venue: 'Lucky Square Lt. 5', coaches: ['Coach Sandri'],
        status: 'berlangsung', materials_title: 'Sprint & start', my_status: 'hadir', izin_reason: null, can_act: false,
      },
      {
        session_id: 's-medina-izin', athlete_id: 'medina', date: IZIN_DATE, start: '16:00:00', end: '18:00:00',
        program: 'Reguler Weekday', level: 'Canopus 1', venue: 'Lucky Square Lt. 5', coaches: ['Coach Sandri'],
        status: 'terjadwal', materials_title: null, my_status: 'izin', izin_reason: 'Sakit', can_act: true,
      },
    ],
  }
}

async function mockBackend(page: Page) {
  await page.route('**/api/v1/auth/refresh', (route) => route.fulfill({ json: { data: { access_token: 'test-token' }, message: 'OK' } }))
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({ json: { data: { id: 'u1', name: 'Hendra Qurani', email: 'hendra@contoh.id', status: 'active', roles: [], permissions: [] }, message: 'OK' } }),
  )
  await page.route('**/api/v1/settings/public', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/menus/my-menu**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/notifications/**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/family/athletes', (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    return route.fulfill({ json: { data: [MEDINA, RAFA], message: 'OK' } })
  })
  await page.route('**/api/v1/family/schedule**', (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    return route.fulfill({ json: { data: schedule(), message: 'OK' } })
  })
  await page.route('**/api/v1/family/athletes/medina/attendance', (route) =>
    route.fulfill({ json: { data: { hadir: 11, izin: 1, alpa: 0, total: 12, pct: 92, meets_level_req: true, per_month: [], recent: [] }, message: 'OK' } }),
  )
  await page.route('**/api/v1/family/athletes/rafa/attendance', (route) =>
    route.fulfill({ json: { data: { hadir: 6, izin: 1, alpa: 3, total: 10, pct: 60, meets_level_req: false, per_month: [], recent: [] }, message: 'OK' } }),
  )
  await page.route('**/api/v1/family/athletes/*/sessions/*/confirm', (route) => route.fulfill({ json: { data: null, message: 'OK' } }))
  await page.route('**/api/v1/family/athletes/*/sessions/*/izin', (route) => route.fulfill({ json: { data: null, message: 'OK' } }))
}

function shot(name: string): string {
  return test.info().outputPath(`${name}.png`)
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

/** Mobile (≤640px): judul sesi di kalender minggu tidak boleh terpotong
 * (scrollWidth <= clientWidth, elemen tidak melebar ke luar kotaknya), dan
 * label hari + tanggal (daftar vertikal per hari) tidak boleh bertabrakan. */
async function assertMobileCalendarReadable(page: Page) {
  const titleOverflow = await page.evaluate(() => {
    const items = Array.from(document.querySelectorAll<HTMLElement>('.jl-item'))
    const offenders: string[] = []
    for (const item of items) {
      for (const span of Array.from(item.querySelectorAll<HTMLElement>('span'))) {
        if (span.scrollWidth > span.clientWidth + 1) {
          offenders.push(span.textContent ?? '')
        }
      }
    }
    return offenders
  })
  expect(titleOverflow, `judul sesi terpotong: ${JSON.stringify(titleOverflow)}`).toEqual([])

  const overlaps = await page.evaluate(() => {
    const days = Array.from(document.querySelectorAll<HTMLElement>('.jl-day-head'))
    const offenders: string[] = []
    for (const head of days) {
      const dow = head.querySelector<HTMLElement>('.jl-day-dow')
      const num = head.querySelector<HTMLElement>('.jl-day-num')
      if (!dow || !num) continue
      const a = dow.getBoundingClientRect()
      const b = num.getBoundingClientRect()
      const overlapsRect = a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
      if (overlapsRect) offenders.push(`${dow.textContent}/${num.textContent}`)
    }
    return offenders
  })
  expect(overlaps, `label hari & tanggal bertabrakan: ${JSON.stringify(overlaps)}`).toEqual([])
}


for (const w of WIDTHS) {
  test.describe(`tata letak /jadwal-latihan @ ${w.name}`, () => {
    test.use({ viewport: { width: w.width, height: w.height }, hasTouch: w.hasTouch, isMobile: w.isMobile })

    test(`kartu sesi berikutnya + kalender minggu (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/jadwal-latihan')
      await expect(page.getByRole('heading', { name: 'Jadwal latihan' })).toBeVisible()
      await expect(page.getByText(/SESI BERIKUTNYA · MEDINA/)).toBeVisible()
      await expect(page.getByText(/SESI BERIKUTNYA · RAFA/)).toBeVisible()
      await noOverflow(page)
      if (w.width <= 640) await assertMobileCalendarReadable(page)
      await page.screenshot({ path: shot(`jl-next-week-${w.name}`), fullPage: true })
    })

    test(`detail sesi + izin tercatat + libur (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/jadwal-latihan')
      await expect(page.getByRole('heading', { name: 'Jadwal latihan' })).toBeVisible()
      await page.getByTestId('item-s-medina-izin').click()
      await expect(page.getByText(/Izin terkirim ke coach \(Sakit\)/)).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: shot(`jl-detail-izin-${w.name}`), fullPage: true })
    })

    test(`form izin tidak hadir (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/jadwal-latihan')
      await page.getByTestId('next-s-medina-next').click()
      await page.getByRole('button', { name: 'Izin tidak hadir' }).click()
      await expect(page.getByRole('radiogroup', { name: 'Alasan' })).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: shot(`jl-form-izin-${w.name}`), fullPage: true })
    })

    test(`riwayat kehadiran: pct & syarat ≥80% (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/jadwal-latihan')
      await expect(page.getByText('92%')).toBeVisible()
      await expect(page.getByText('60%')).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: shot(`jl-kehadiran-${w.name}`), fullPage: true })
    })

    test(`target sentuh >=44px pada kontrol utama (${w.name})`, async ({ page }) => {
      test.skip(!w.hasTouch, 'hanya relevan di pointer:coarse')
      await mockBackend(page)
      await page.goto('/jadwal-latihan')
      await expect(page.getByRole('heading', { name: 'Jadwal latihan' })).toBeVisible()
      await assertTouchTargets(page, ['.jl-kidchip', '.jl-weekbtn'])
    })
  })
}
