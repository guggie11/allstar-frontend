import { test, expect, type Page } from '@playwright/test'

/**
 * Tata letak halaman admin /coaches "Coach & pegawai" (desain v6 papan 5.4)
 * — API dipalsukan lewat page.route (CI tidak punya backend berjalan).
 * Diuji di 1440 (desktop), 820 (tablet, hasTouch) dan 390 (mobile,
 * isMobile): tidak ada scroll horizontal dan target sentuh utama >=44px
 * di pointer:coarse.
 */

const WIDTHS: Array<{ name: string; width: number; height: number; hasTouch: boolean; isMobile: boolean }> = [
  { name: '1440', width: 1440, height: 900, hasTouch: false, isMobile: false },
  { name: '820', width: 820, height: 1180, hasTouch: true, isMobile: false },
  { name: '390', width: 390, height: 844, hasTouch: true, isMobile: true },
]

const LEVELS = [
  { id: 'swift', name: 'Swift', description: null, order_index: 0, is_active: true, used: 0, tier_id: 't', capacity: null, head_coach: null, discipline_ids: [], promo_attendance_pct: 80, promo_material_pct: 100, promo_min_months: 4, promo_exam: true },
  { id: 'c1', name: 'Canopus 1', description: null, order_index: 1, is_active: true, used: 0, tier_id: 't', capacity: null, head_coach: null, discipline_ids: [], promo_attendance_pct: 80, promo_material_pct: 100, promo_min_months: 4, promo_exam: true },
  { id: 'sirius', name: 'Sirius', description: null, order_index: 2, is_active: true, used: 0, tier_id: 't', capacity: null, head_coach: null, discipline_ids: [], promo_attendance_pct: 80, promo_material_pct: 100, promo_min_months: 4, promo_exam: true },
]
const PROGRAMS = [
  { id: 'weekday', name: 'Reguler Weekday', kind: 'regular', description: null, order_index: 0, is_active: true, used: 0, level_ids: ['swift', 'c1', 'sirius'],
    slots: [{ id: 's1', weekday: 0, start_time: '16:00:00', end_time: '18:00:00', venue_id: 'ls', class_level_id: null }] },
]
const VENUES = [{ id: 'ls', name: 'Lucky Square Lt. 5', description: null, order_index: 0, is_active: true, used: 0, address: null }]
const DISCS = [{ id: 'ss', name: 'Speed Slalom', description: null, order_index: 0, is_active: true, used: 0, color: null }]

const COACHES = [
  { id: 'hc', user_id: 'u-hc', name: 'Rina Head', email: 'hc@x.com', avatar: null, account_status: 'active', account_deleted: false, position: 'head_coach',
    status: 'active', specialization: 'Speed Slalom', phone: '0812-0000-0001', experience: '8 tahun melatih', bio: 'Pembina atlet Sirius.',
    joined_year: 2018, is_public: true, public_order: 1, discipline_ids: ['ss'], program_ids: ['weekday'], level_ids: ['sirius'],
    assisted_level_ids: [], certifications: [{ id: 'c1', name: 'Lisensi pelatih inline skate', valid_until: '2027-02-01' }], note: null },
  { id: 'vk', user_id: 'u-vk', name: 'Vicky Asisten', email: 'vk@x.com', avatar: null, account_status: 'active', account_deleted: true, position: 'assistant',
    status: 'active', specialization: 'Asisten Sirius', phone: '0812-0000-0002', experience: null, bio: null,
    joined_year: 2025, is_public: false, public_order: 0, discipline_ids: [], program_ids: ['weekday'], level_ids: [],
    assisted_level_ids: ['sirius'], certifications: [], note: 'Baru bergabung, masih dalam pembinaan.' },
]
const STAFF = [
  { id: 'rina-adm', name: 'Rina Admin', job: 'admin_ops', duties: 'Pendaftaran, verifikasi bukti transfer, buku kas', phone: '0813-0000-0001',
    work_hours: 'Sen–Sab · 09.00–17.00', status: 'active', joined_year: 2022, note: 'Memegang akun Admin operasional untuk mengelola sistem.',
    documents: [{ id: 'd1', name: 'Kontrak kerja', valid_until: '2027-02-01' }],
    account: { user_id: 'u-rina', email: 'rina@x.com', account_status: 'active', role_names: ['Admin operasional'], deleted: false } },
  { id: 'bersih', name: 'Petugas Kebersihan', job: 'cleaning', duties: 'Kebersihan area latihan dan ruang ganti', phone: '0813-0000-0002',
    work_hours: 'Sen–Sab · 07.00–12.00', status: 'active', joined_year: 2024, note: null, documents: [], account: null },
]

const PAYROLL_COMPONENTS = [
  { code: 'gp', name: 'Gaji pokok', type: 'TETAP', unit: null, source: 'Per orang', audience: 'both', default_rate: null, order_index: 0, used_count: 2 },
  { code: 's3', name: 'Sesi reguler 3 jam', type: 'SATUAN', unit: '/sesi', source: 'Tarif bawaan', audience: 'coach', default_rate: 125000, order_index: 3, used_count: 1 },
  { code: 'tr', name: 'Uang transport', type: 'SATUAN', unit: '/hadir', source: 'Tarif bawaan', audience: 'both', default_rate: 20000, order_index: 7, used_count: 1 },
]
const CONTRACT_HC = {
  person_type: 'coach', person_id: 'hc', name: 'Rina Head',
  current: {
    id: 'c-hc', kind: 'tetap', contract_until: '2027-12-31', bank_name: 'BCA', bank_account_holder: 'Rina Head',
    bank_account_number: '····4321', note: null, effective_from: '2026-01-01', scheme: 'CAMPURAN',
    components: [
      { code: 'gp', name: 'Gaji pokok', type: 'TETAP', unit: null, audience: 'both', amount: 2500000, source: 'khusus' },
      { code: 's3', name: 'Sesi reguler 3 jam', type: 'SATUAN', unit: '/sesi', audience: 'coach', amount: 125000, source: 'tarif bawaan' },
    ],
  },
  scheduled: null, next_period_start: '2027-01-26', is_first: false,
}
const CONTRACT_STAFF = {
  person_type: 'staff', person_id: 'rina-adm', name: 'Rina Admin',
  current: {
    id: 'c-rina', kind: 'tetap', contract_until: '2027-12-31', bank_name: 'BRI', bank_account_holder: 'Rina Admin',
    bank_account_number: '····7777', note: null, effective_from: '2026-01-01', scheme: 'GAJI TETAP',
    components: [{ code: 'gp', name: 'Gaji pokok', type: 'TETAP', unit: null, audience: 'both', amount: 3500000, source: 'khusus' }],
  },
  scheduled: null, next_period_start: '2027-01-26', is_first: false,
}
const CONTRACT_EMPTY = { person_type: 'coach', person_id: 'x', name: 'X', current: null, scheduled: null, next_period_start: '2027-01-26', is_first: true }
const PAYROLL_SETTINGS = {
  current: { id: 'v1', cycle: 'bulanan', cutoff: 'tgl25', payday: 'tgl31', effective_from: '2026-11-26', created_at: '2020-01-01T00:00:00Z' },
  scheduled: null,
  current_period: { start: '2026-11-26', end: '2026-12-25', payday: '2026-12-31' },
  next_period_start: '2026-12-26',
}


async function mockBackend(page: Page, overrides: { coaches?: typeof COACHES; permissions?: string[]; roles?: Array<{ slug: string; name: string }> } = {}) {
  await page.route('**/api/v1/auth/refresh', (route) => route.fulfill({ json: { data: { access_token: 'test-token' }, message: 'OK' } }))
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({ json: { data: { id: 'u1', name: 'Admin', email: 'admin@test.com', status: 'active', roles: overrides.roles ?? [{ slug: 'super-admin', name: 'Super Admin' }], permissions: overrides.permissions ?? ['training.read', 'training.create', 'training.update', 'training.delete', 'payroll.read', 'payroll.update'] }, message: 'OK' } }),
  )
  await page.route('**/api/v1/settings/public', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/menus/my-menu**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/notifications/unread-count', (route) => route.fulfill({ json: { data: { count: 0 }, message: 'OK' } }))
  await page.route('**/api/v1/notifications/**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))

  await page.route('**/api/v1/training/coach-profiles', (route) => route.fulfill({ json: { data: overrides.coaches ?? COACHES, message: 'OK' } }))
  await page.route('**/api/v1/training/staff', (route) => route.fulfill({ json: { data: STAFF, message: 'OK' } }))
  await page.route('**/api/v1/training/class-levels', (route) => route.fulfill({ json: { data: LEVELS, message: 'OK' } }))
  await page.route('**/api/v1/training/programs', (route) => route.fulfill({ json: { data: PROGRAMS, message: 'OK' } }))
  await page.route('**/api/v1/training/venues', (route) => route.fulfill({ json: { data: VENUES, message: 'OK' } }))
  await page.route('**/api/v1/training/disciplines', (route) => route.fulfill({ json: { data: DISCS, message: 'OK' } }))

  await page.route('**/api/v1/payroll/components', (route) => route.fulfill({ json: { data: PAYROLL_COMPONENTS, message: 'OK' } }))
  await page.route('**/api/v1/payroll/settings', (route) => route.fulfill({ json: { data: PAYROLL_SETTINGS, message: 'OK' } }))
  await page.route('**/api/v1/payroll/contracts/coach/hc', (route) => route.fulfill({ json: { data: CONTRACT_HC, message: 'OK' } }))
  await page.route('**/api/v1/payroll/contracts/coach/vk', (route) => route.fulfill({ json: { data: CONTRACT_EMPTY, message: 'OK' } }))
  await page.route('**/api/v1/payroll/contracts/staff/rina-adm', (route) => route.fulfill({ json: { data: CONTRACT_STAFF, message: 'OK' } }))
  await page.route('**/api/v1/payroll/contracts/staff/bersih', (route) => route.fulfill({ json: { data: CONTRACT_EMPTY, message: 'OK' } }))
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

/** Review screenshots go to Playwright's per-test output dir (local and CI alike). */
function shot(name: string): string {
  return test.info().outputPath(`${name}.png`)
}

async function cardScreenshot(page: Page, name: string) {
  await page.locator('.cm-card').screenshot({ path: shot(name) })
}

for (const w of WIDTHS) {
  test.describe(`tata letak /coaches @ ${w.name}`, () => {
    test.use({ viewport: { width: w.width, height: w.height }, hasTouch: w.hasTouch, isMobile: w.isMobile })

    test(`daftar + filter Semua/Coach/Pegawai (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/coaches')
      await expect(page.getByRole('heading', { name: 'Coach & pegawai' })).toBeVisible()
      await expect(page.getByRole('region', { name: 'Daftar coach dan pegawai' })).toBeVisible()
      const group = page.getByRole('group', { name: 'Saring daftar' })
      await expect(group.getByRole('button', { name: /Semua/ })).toBeVisible()
      await expect(group.getByRole('button', { name: /^Coach/ })).toBeVisible()
      await expect(group.getByRole('button', { name: /Pegawai/ })).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: shot(`cp-list-${w.name}`), fullPage: true })

      await group.getByRole('button', { name: /Pegawai/ }).click()
      await expect(page.getByRole('button', { name: /Rina Admin/ })).toBeVisible()
      await expect(page.getByRole('button', { name: /Budi/ })).toHaveCount(0)
      await noOverflow(page)
    })

    test(`detail coach kepala (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/coaches')
      await expect(page.getByRole('article', { name: 'Rina Head' })).toBeVisible()
      await expect(page.getByText('LEVEL YANG DIPEGANG')).toBeVisible()
      await expect(page.getByText('Akun aplikasi: Head coach')).toBeVisible()
      await expect(page.getByText('Kontrak & honor')).toBeVisible()
      await expect(page.getByText('CAMPURAN')).toBeVisible()
      await expect(page.getByText('Muncul setelah absensi & penilaian berjalan.')).toBeVisible()
      await noOverflow(page)
      await cardScreenshot(page, `cp-coach-detail-${w.name}`)
    })

    test(`detail asisten: LEVEL YANG DIDAMPINGI (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/coaches')
      await page.getByRole('button', { name: /Vicky Asisten/ }).click()
      await expect(page.getByRole('article', { name: 'Vicky Asisten' })).toBeVisible()
      await expect(page.getByText('LEVEL YANG DIDAMPINGI')).toBeVisible()
      await expect(page.getByText('Asisten mendampingi coach utama; tidak menggeser pemegang level.')).toBeVisible()
      await noOverflow(page)
      await cardScreenshot(page, `cp-assistant-detail-${w.name}`)
    })

    test(`detail pegawai dengan akun (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/coaches')
      await page.getByRole('button', { name: /Rina Admin/ }).click()
      await expect(page.getByRole('article', { name: 'Rina Admin' })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'TUGAS' })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'JAM KERJA' })).toBeVisible()
      await expect(page.getByText('Tanpa absen masuk/pulang.')).toBeVisible()
      await expect(page.getByRole('heading', { name: 'DOKUMEN' })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'CATATAN' })).toBeVisible()
      await expect(page.getByText('Akun manajemen: Admin operasional')).toBeVisible()
      await expect(page.getByText('0813 0000 0001')).toBeVisible()
      await expect(page.getByRole('link', { name: /Atur di Pengguna & akses/ })).toBeVisible()
      await noOverflow(page)
      await cardScreenshot(page, `cp-staff-with-account-${w.name}`)
    })

    test(`detail pegawai tanpa akun (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/coaches')
      await page.getByRole('button', { name: /Petugas Kebersihan/ }).click()
      await expect(page.getByRole('article', { name: 'Petugas Kebersihan' })).toBeVisible()
      await expect(page.getByText('Tanpa akun aplikasi', { exact: true })).toBeVisible()
      await expect(page.getByRole('link', { name: /Atur di Pengguna & akses/ })).toHaveCount(0)
      await noOverflow(page)
      await cardScreenshot(page, `cp-staff-no-account-${w.name}`)
    })

    test(`form tambah orang — coach & pegawai (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/coaches')
      await expect(page.getByRole('article', { name: 'Rina Head' })).toBeVisible()
      await page.getByRole('button', { name: /Tambah orang/ }).click()
      await expect(page.getByRole('article', { name: 'Orang baru' })).toBeVisible()
      await expect(page.getByLabel('Peran')).toBeVisible()
      await expect(page.getByLabel('Spesialisasi')).toBeVisible()
      await expect(page.getByLabel('Bio singkat (tampil di landing page)')).toBeVisible()
      await noOverflow(page)
      await cardScreenshot(page, `cp-form-coach-${w.name}`)

      await page.locator('select.cm-fi').first().selectOption('staff')
      await expect(page.getByLabel('Jabatan')).toBeVisible()
      await expect(page.getByLabel('Tugas')).toBeVisible()
      await expect(page.getByLabel('Jam kerja')).toBeVisible()
      await expect(
        page.getByText(
          'Isi email bila pegawai perlu masuk aplikasi. Jika belum punya akun, akun dibuat dan undangan dikirim ke email ini. Kontrak dan gaji diatur nanti di Honor & gaji.',
        ),
      ).toBeVisible()
      await expect(page.getByLabel('Email akun (opsional)')).toBeVisible()
      await noOverflow(page)
      await cardScreenshot(page, `cp-form-staff-${w.name}`)
    })

    test(`kotak hapus/nonaktifkan (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/coaches')
      await expect(page.getByRole('article', { name: 'Rina Head' })).toBeVisible()
      await page.getByRole('button', { name: 'Hapus atau nonaktifkan' }).click()
      await expect(page.getByRole('alert')).toContainText('masih memegang')
      await expect(page.getByRole('alert')).not.toContainText('slip honor')
      await expect(page.getByRole('button', { name: 'Ya, hapus' })).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Nonaktifkan', exact: true })).toBeVisible()
      await noOverflow(page)
      await cardScreenshot(page, `cp-delete-box-${w.name}`)
    })

    test(`eyebrow halaman tidak menampilkan penanda desain (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/coaches')
      await expect(page.getByText('PROFIL · PENUGASAN · DOKUMEN')).toBeVisible()
      await expect(page.getByText(/DATA CONTOH/)).toHaveCount(0)
      await expect(page.getByText(/PROFIL · KONTRAK/)).toHaveCount(0)
      await noOverflow(page)
    })

    test(`kotak hapus pegawai: teks data terhapus, tanpa janji honor (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/coaches')
      await page.getByRole('button', { name: /Petugas Kebersihan/ }).click()
      await page.getByRole('button', { name: 'Hapus atau nonaktifkan' }).click()
      const alert = page.getByRole('alert')
      await expect(alert).toContainText('Hapus Petugas Kebersihan permanen? Data dan dokumennya ikut terhapus.')
      await expect(alert).not.toContainText('slip honor')
      await expect(page.getByRole('button', { name: 'Ya, hapus' })).toBeVisible()
      await noOverflow(page)
    })

    test('akun dihapus: lencana, kartu akun, dan tombol tampilkan nonaktif (1440)', async ({ page }) => {
      test.skip(w.name !== '1440', 'cukup satu lebar')
      await mockBackend(page)
      await page.goto('/coaches')
      const row = page.getByRole('button', { name: /Vicky Asisten/ })
      await expect(row.getByText('AKUN DIHAPUS')).toBeVisible()
      await row.click()
      const card = page.getByRole('article', { name: 'Vicky Asisten' })
      await expect(card.getByText('AKUN DIHAPUS')).toBeVisible()
      await expect(card.getByText('Akun sudah dihapus')).toBeVisible()
      await expect(card.getByText('Akun login orang ini sudah dihapus di Pengguna & akses. Data di halaman ini tetap tersimpan.')).toBeVisible()
      await expect(card.getByRole('link', { name: /Atur di Pengguna & akses/ })).toHaveCount(0)
      const toggle = card.getByRole('switch', { name: 'Tampilkan di landing page' })
      await expect(toggle).toBeDisabled()
      await expect(toggle).toHaveAttribute('title', 'Akun sudah dihapus')
      await noOverflow(page)
      await cardScreenshot(page, 'cp-account-deleted-1440')
    })

    test('ubah kontrak: nomor rekening tersembunyi dikosongkan, bukan diisi ulang (1440)', async ({ page }) => {
      test.skip(w.name !== '1440', 'cukup satu lebar, review fix bank_account_number')
      await mockBackend(page, { roles: [{ slug: 'payroll-editor', name: 'Payroll Editor' }], permissions: ['training.read', 'training.create', 'training.update', 'training.delete', 'payroll.read', 'payroll.update'] })
      await page.goto('/coaches')
      await expect(page.getByRole('article', { name: 'Rina Head' })).toBeVisible()
      await page.getByRole('button', { name: 'Ubah kontrak' }).click()
      await expect(page.getByText('Kosongkan untuk tetap memakai nomor ····1234')).toBeVisible()
      await expect(page.getByLabel('Nomor rekening gaji')).toHaveValue('')
      await expect(page.getByText(/berlaku mulai periode honor berikutnya/)).toBeVisible()
      await noOverflow(page)
      await page.getByText(/berlaku mulai periode honor berikutnya/).scrollIntoViewIfNeeded()
      await page.screenshot({ path: shot('cp-contract-edit-1440'), fullPage: true })

      let putBody: Record<string, unknown> | null = null
      await page.route('**/api/v1/payroll/contracts/coach/hc', async (route) => {
        if (route.request().method() === 'PUT') {
          putBody = JSON.parse(route.request().postData() ?? '{}')
          return route.fulfill({ json: { data: CONTRACT_HC, message: 'OK' } })
        }
        return route.fulfill({ json: { data: CONTRACT_HC, message: 'OK' } })
      })
      await page.getByRole('button', { name: 'Selesai' }).click()
      await expect.poll(() => putBody !== null).toBe(true)
      expect(putBody && 'bank_account_number' in putBody).toBe(false)
    })

    test(`akun dihapus + undangan masih pending: hanya AKUN DIHAPUS yang tampil (${w.name})`, async ({ page }) => {
      // Rina Head sendiri: dibuat 'account_deleted=true' sambil 'account_status'
      // masih 'pending' (akun dihapus sebelum undangan sempat diterima).
      await mockBackend(page, {
        coaches: COACHES.map((c) => (c.id === 'hc' ? { ...c, account_deleted: true, account_status: 'pending' } : c)),
      })
      await page.goto('/coaches')
      const card = page.getByRole('article', { name: 'Rina Head' })
      await expect(card).toBeVisible()
      await expect(card.getByText('AKUN DIHAPUS')).toBeVisible()
      await expect(card.getByText(/undangan belum diterima/)).toHaveCount(0)
      const toggle = card.getByRole('switch', { name: 'Tampilkan di landing page' })
      await expect(toggle).toBeDisabled()
      await noOverflow(page)
      await cardScreenshot(page, `cp-account-deleted-pending-${w.name}`)
    })

    test(`target sentuh >=44px (${w.name})`, async ({ page }) => {
      test.skip(!w.hasTouch, 'hanya relevan di pointer:coarse')
      await mockBackend(page)
      await page.goto('/coaches')
      await expect(page.getByRole('article', { name: 'Rina Head' })).toBeVisible()
      await assertTouchTargets(page, ['.cm-seg__item', '.cm-item', '.cm-chip', '.cm-btn', '.cm-cta'])
    })
  })
}
