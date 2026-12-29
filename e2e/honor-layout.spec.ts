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

const PERIOD_START = '2026-11-26'
const PERIOD_VIEW = {
  period: { start: PERIOD_START, end: '2026-12-25', payday: '2026-12-31' },
  status: 'draf',
  kpis: { total: 14500000, honor_coach: 10000000, gaji_pegawai: 4500000, bonus: 300000, potongan: 500000 },
  people: [
    { person_type: 'coach', id: 'kres', name: 'Kresnadea Saraga', role: 'Head Coach · Sirius', scheme: 'CAMPURAN', component_summary: '6 komponen · gaji pokok, sesi, lembur', total: 4500000, status: 'draf', no_checkin_count: 0, pending_corrections: 0 },
    { person_type: 'coach', id: 'dani', name: 'Dani', role: 'Coach · Swift', scheme: 'PER SESI', component_summary: '3 komponen · sesi, transport', total: 2200000, status: 'draf', no_checkin_count: 2, pending_corrections: 0 },
    { person_type: 'staff', id: 'rina', name: 'Rina', role: 'Admin operasional', scheme: 'GAJI TETAP', component_summary: '2 komponen · gaji pokok, lembur', total: 3850000, status: 'draf', no_checkin_count: 0, pending_corrections: 0 },
  ],
  can_submit: false,
  submit_reason: 'Periode belum selesai (tutup hitung 25 Des)',
  returned_note: null,
}
const PERSON_DETAIL = {
  person_type: 'coach', id: 'kres', name: 'Kresnadea Saraga', role: 'Head Coach · Sirius', scheme: 'CAMPURAN', status: 'draf',
  lines: [
    // Consistent fixture (review fix): lines must sum to the Penerima row's
    // total (Rp 4.500.000 below) — was 2.500.000 + 1.000.000 = 3.500.000,
    // mismatched against the row's 4.500.000.
    { type: 'gp', code: 'gp', name: 'Gaji pokok', qty: null, rate: 3500000, amount: 3500000, calc: 'Gaji bulanan sesuai kontrak', no_checkin: false },
    { type: 's3', code: 's3', name: 'Sesi reguler 3 jam', qty: 8, rate: 125000, amount: 1000000, calc: '8 sesi · 27 jam × Rp 45.000/jam', no_checkin: false },
  ],
  manual_lines: [],
  total: 4500000,
  no_checkin_count: 0,
  sessions: [{ date: '2026-12-01', program: 'Reguler', duration_minutes: 180, no_checkin: false }],
  bank_name: 'BCA', bank_account_number: '····1234', bank_account_holder: 'Kresnadea Saraga',
  locked: false,
  corrections: [],
}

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
  await page.route('**/api/v1/payroll/periods', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route(`**/api/v1/payroll/periods/${PERIOD_START}`, (route) => route.fulfill({ json: { data: PERIOD_VIEW, message: 'OK' } }))
  await page.route(`**/api/v1/payroll/periods/${PERIOD_START}/people/*/*`, (route) => route.fulfill({ json: { data: PERSON_DETAIL, message: 'OK' } }))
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

    // ── Tahap 2: KPI, Penerima, slip, baris manual, tahap persetujuan ──
    test(`KPI + Penerima + slip (${w.name})`, async ({ page }) => {
      await mockBackend(page, ['payroll.read', 'payroll.update'])
      await page.goto('/keuangan/honor')
      await expect(page.getByText('3 PENERIMA')).toBeVisible()
      await expect(page.getByText('Rp 14,5 jt')).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Kresnadea Saraga' })).toBeVisible()
      await expect(page.getByText('Diterima bersih')).toBeVisible()
      await expect(page.getByText('TAMBAH BARIS MANUAL')).toBeVisible()
      await expect(page.getByText('DRAF').first()).toBeVisible()
      await expect(page.getByRole('button', { name: 'Ajukan ke Owner' })).toBeVisible()
      await expect(page.getByText('BARIS MANUAL', { exact: true })).toBeVisible()
      await noOverflow(page)
      if (w.width === 390) {
        // Mobile: TOTAL dan STATUS baris pertama Penerima harus tetap di dalam viewport (tanpa scroll).
        const firstRow = page.locator('.hn-people-tbl__row').first()
        const totalBox = await firstRow.getByText('Rp 4.500.000').boundingBox()
        const statusBox = await firstRow.getByText('DRAF').boundingBox()
        expect(totalBox).not.toBeNull()
        expect(statusBox).not.toBeNull()
        if (totalBox) expect(totalBox.x + totalBox.width).toBeLessThanOrEqual(w.width)
        if (statusBox) expect(statusBox.x + statusBox.width).toBeLessThanOrEqual(w.width)
      }
      await page.screenshot({ path: shot(`hn-tahap2-draf-${w.name}`), fullPage: true })
    })

    test(`Penerima: label status utuh dan tabel tanpa scroll di dalam panel (${w.name})`, async ({ page }) => {
      await mockBackend(page, ['payroll.read', 'payroll.update'])
      const unset = { person_type: 'coach', id: 'helmi', name: 'Helmi Ramadhan', role: 'Coach · Canopus 1', scheme: 'BELUM DIATUR', component_summary: '', total: 0, status: 'BELUM DIATUR', no_checkin_count: 0 }
      await page.route(`**/api/v1/payroll/periods/${PERIOD_START}`, (route) =>
        route.fulfill({ json: { data: { ...PERIOD_VIEW, people: [...PERIOD_VIEW.people, unset] }, message: 'OK' } }))
      await page.goto('/keuangan/honor')
      await expect(page.getByText('Helmi Ramadhan')).toBeVisible()
      // 1280 too: the slip panel beside the list leaves it only ~530px wide.
      for (const width of w.width === 1440 ? [1440, 1280, 1024] : [w.width]) {
        await page.setViewportSize({ width, height: w.height })
        const r = await page.evaluate(() => {
          const tbl = document.querySelector('.hn-people-tbl') as HTMLElement
          const wrap = tbl.parentElement as HTMLElement
          const wrapRight = wrap.getBoundingClientRect().right
          const badges = [...document.querySelectorAll('.hn-people-tbl__row > :last-child > span')] as HTMLElement[]
          return {
            innerScroll: wrap.scrollWidth > wrap.clientWidth + 1,
            clipped: badges
              .filter((b) => b.getBoundingClientRect().right > wrapRight + 0.5 || b.scrollWidth > b.clientWidth + 1 || b.getClientRects().length > 1)
              .map((b) => b.textContent),
          }
        })
        expect(r.innerScroll, `tabel Penerima tidak boleh scroll di ${width}px`).toBe(false)
        expect(r.clipped, `label status terpotong di ${width}px`).toEqual([])
      }
      await noOverflow(page)
    })

    test(`amber tanpa absen masuk pada Penerima (${w.name})`, async ({ page }) => {
      await mockBackend(page, ['payroll.read'])
      await page.goto('/keuangan/honor')
      await expect(page.getByText('2 TANPA ABSEN MASUK')).toBeVisible()
      await noOverflow(page)
    })

    test(`DI OWNER: Setujui & jadwalkan bayar + Kembalikan (${w.name})`, async ({ page }) => {
      await mockBackend(page, ['payroll.read', 'payroll.approve'])
      await page.route(`**/api/v1/payroll/periods/${PERIOD_START}`, (route) =>
        route.fulfill({ json: { data: { ...PERIOD_VIEW, status: 'diajukan' }, message: 'OK' } }),
      )
      await page.goto('/keuangan/honor')
      await expect(page.getByText('DI OWNER')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Setujui & jadwalkan bayar' })).toBeVisible()
      await page.getByRole('button', { name: 'Kembalikan' }).click()
      await expect(page.getByRole('dialog', { name: 'Kembalikan ke draf' })).toBeVisible()
      await page.screenshot({ path: shot(`hn-tahap2-diowner-${w.name}`), fullPage: true })
      await noOverflow(page)
    })

    test(`baris manual: tambah Lembur ke slip (${w.name})`, async ({ page }) => {
      await mockBackend(page, ['payroll.read', 'payroll.update'])
      let posted: Record<string, unknown> | null = null
      await page.route(`**/api/v1/payroll/periods/${PERIOD_START}/people/*/*/manual-lines`, async (route) => {
        posted = route.request().postDataJSON()
        await route.fulfill({
          json: { data: { id: 'ml-new', kind: 'lembur', code: null, qty: 6, base_amount: null, amount: 180000, note: 'Rekap akhir tahun', calc: '6 jam × Rp 30.000/jam · Rekap akhir tahun', created_at: '2026-12-01T00:00:00Z' }, message: 'OK' },
          status: 201,
        })
      })
      await page.goto('/keuangan/honor')
      await page.getByRole('textbox', { name: 'Jumlah' }).fill('6')
      await page.getByRole('textbox', { name: 'Keterangan' }).fill('Rekap akhir tahun')
      await page.getByRole('button', { name: 'Tambah ke slip' }).click()
      await expect.poll(() => posted).toEqual({ kind: 'lembur', qty: 6, note: 'Rekap akhir tahun' })
      await noOverflow(page)
    })

    // ── Tahap 3: KOREKSI dari coach (admin) ──
    test(`KOREKSI: chip amber + Terima/Tolak (${w.name})`, async ({ page }) => {
      await mockBackend(page, ['payroll.read', 'payroll.update'])
      await page.route(`**/api/v1/payroll/periods/${PERIOD_START}`, (route) =>
        route.fulfill({
          json: {
            data: {
              ...PERIOD_VIEW,
              people: PERIOD_VIEW.people.map((p) => (p.id === 'dani' ? { ...p, pending_corrections: 1 } : p)),
              can_submit: false,
              submit_reason: 'Selesaikan dulu 1 koreksi dari coach sebelum mengajukan ke Owner.',
            },
            message: 'OK',
          },
        }),
      )
      await page.route(`**/api/v1/payroll/periods/${PERIOD_START}/people/coach/dani`, (route) =>
        route.fulfill({
          json: {
            data: {
              ...PERSON_DETAIL, person_type: 'coach', id: 'dani', name: 'Dani', role: 'Coach · Swift', scheme: 'PER SESI', total: 2200000,
              corrections: [
                {
                  id: 'kor1', session_id: 's1', session_label: 'Sab 12 Des · Canopus 3', kind: 'menggantikan',
                  text: 'Sesi Sab 12 Des (Canopus 3, 3 jam) saya yang pegang, menggantikan Coach Helmi yang sakit. Mohon dipindah ke honor saya.',
                  status: 'menunggu', admin_note: null, manual_line_id: null, created_at: '2026-12-15T00:00:00Z', resolved_at: null, person_name: 'Dani',
                },
              ],
            },
            message: 'OK',
          },
        }),
      )
      await page.goto('/keuangan/honor')
      await page.getByText('Dani', { exact: true }).click()
      await expect(page.getByText('KOREKSI DARI DANI')).toBeVisible()
      await expect(page.getByText(/menggantikan Coach Helmi yang sakit/)).toBeVisible()
      await expect(page.getByRole('button', { name: 'Ajukan ke Owner' })).toBeDisabled()
      await expect(page.getByText('Selesaikan dulu 1 koreksi dari coach sebelum mengajukan ke Owner.')).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: shot(`hn-koreksi-${w.name}`), fullPage: true })

      let acceptBody: Record<string, unknown> | null = null
      await page.route(`**/api/v1/payroll/periods/${PERIOD_START}/corrections/kor1/accept`, async (route) => {
        acceptBody = route.request().postDataJSON()
        await route.fulfill({ json: { data: { ...PERSON_DETAIL, id: 'dani', corrections: [] }, message: 'OK' } })
      })
      await page.getByRole('button', { name: 'Terima koreksi' }).click()
      await page.getByRole('button', { name: 'Konfirmasi terima' }).click()
      await expect.poll(() => acceptBody).toEqual({ line: undefined })
      await expect(page.getByText('Koreksi diterima.')).toBeVisible()
    })
  })
}
