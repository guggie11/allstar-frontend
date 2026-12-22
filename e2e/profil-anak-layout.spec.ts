import { test, expect, type Page } from '@playwright/test'

/**
 * Tata letak halaman orang tua /profil-anak (desain v6 papan 3.8/3.8b) —
 * API dipalsukan lewat page.route (CI tidak punya backend berjalan).
 * Diuji di 1440 (desktop), 820 (tablet, hasTouch — sidebar jadi laci) dan
 * 390 (mobile, isMobile — tab bisa digulir horizontal): tidak ada scroll
 * horizontal dan target sentuh utama >=44px di pointer:coarse.
 */

const WIDTHS: Array<{ name: string; width: number; height: number; hasTouch: boolean; isMobile: boolean }> = [
  { name: '1440', width: 1440, height: 900, hasTouch: false, isMobile: false },
  { name: '820', width: 820, height: 1180, hasTouch: true, isMobile: false },
  { name: '390', width: 390, height: 844, hasTouch: true, isMobile: true },
]

function athleteDetail(overrides: Record<string, unknown> = {}) {
  return {
    id: 'medina', name: 'Medina Qurani', first_name: 'Medina', initials: 'MQ', reg_no: 'AS-2503-0117',
    status: 'active', is_self: false, program: { id: 'p1', name: 'Reguler Weekday' }, level: null, coach: null,
    submitted_at: '2026-03-04T03:00:00Z', age: 9, sex: 'P', birth_date: '2017-03-14',
    general: { nickname: 'Medina', birth_place: 'Bandung', address: null, dominant_hand: 'right', updated_at: '2026-12-02T05:00:00Z', updated_by_role: 'parent' },
    school: { school_name: 'SD Bandung Timur', school_grade: 'Kelas 4', school_pickup: 'Senin–Jumat 13.30', school_note: null, updated_at: null, updated_by_role: null },
    health: {
      blood_type: 'O', allergy: 'Udang (gatal ringan)', health_condition: 'Asma ringan saat sangat lelah', medication_carried: 'Inhaler',
      routine_medication: null, doctor: null, insurance: 'BPJS Kesehatan aktif', coach_message: 'Beri istirahat bila napas berat.',
      height_cm: null, weight_kg: null, updated_at: '2026-12-02T05:00:00Z', updated_by_role: 'parent',
    },
    gear: { shoe: 'Allstar 3x110 · ukuran 34', helmet: 'S', protector: 'Lutut, siku, tangan · S', jersey: 'Anak M', registration_gear: 'advice', updated_at: null, updated_by_role: null },
    account_holder: { name: 'Hendra Qurani', relation: 'Ayah', phone: '081211114471', email: 'hendra@contoh.id', is_emergency_contact: true },
    contacts: [
      { id: 'c1', name: 'Sari Qurani', relation: 'Ibu', phone: '081322222290', can_pickup: true, emergency_order: 2, note: null },
    ],
    injuries: [
      { id: 'i1', occurred_on: '2026-09-17', what: 'Pergelangan tangan kiri terkilir ringan', care: 'Kompres es, istirahat 2 minggu.', source: 'coach', status: 'recovered', created_at: '2026-09-17T03:00:00Z' },
    ],
    consents: {
      media: { granted: false, updated_at: null },
      internal: { granted: true, updated_at: null },
      external_race: { granted: true, updated_at: null },
      ai: { granted: false, updated_at: null },
    },
    documents: [
      { key: 'birth_cert', label: 'Akta kelahiran', required: true, status: 'uploaded', file: { id: 'f1', content_type: 'application/pdf', uploaded_at: '2025-03-10T03:00:00Z', valid_until: null, is_pdf: true } },
      { key: 'school_card', label: 'Kartu pelajar / rapor', required: false, status: 'missing', file: null },
      { key: 'health_letter', label: 'Surat keterangan sehat', required: true, status: 'expiring', file: { id: 'f3', content_type: 'image/jpeg', uploaded_at: '2026-07-05T03:00:00Z', valid_until: '2027-01-10', is_pdf: false } },
      { key: 'pas_photo', label: 'Pas foto', required: false, status: 'missing', file: null },
    ],
    cover: null,
    photo_count: 0,
    ...overrides,
  }
}

const ATHLETES = {
  medina: athleteDetail(),
  rafa: athleteDetail({ id: 'rafa', name: 'Rafa Qurani', first_name: 'Rafa', initials: 'RQ', reg_no: 'AS-2609-0342', age: 6, school: null, contacts: [], injuries: [] }),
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
    const items = Object.values(ATHLETES).map((a) => ({
      id: a.id, name: a.name, first_name: a.first_name, initials: a.initials, reg_no: a.reg_no, status: a.status,
      is_self: a.is_self, program: a.program, level: a.level, coach: a.coach, submitted_at: a.submitted_at, age: a.age,
    }))
    return route.fulfill({ json: { data: items, message: 'OK' } })
  })
  await page.route('**/api/v1/family/athletes/*', (route) => {
    const url = new URL(route.request().url())
    const id = url.pathname.split('/').pop()!
    const a = (ATHLETES as Record<string, ReturnType<typeof athleteDetail>>)[id]
    if (!a) return route.fulfill({ status: 404, json: { error: { code: 'ATHLETE_NOT_FOUND', message: 'Tidak ditemukan', details: [], request_id: 'x' } } })
    return route.fulfill({ json: { data: a, message: 'OK' } })
  })
  await page.route('**/api/v1/family/athletes/*/consents', (route) => {
    if (route.request().method() === 'PUT') {
      return route.fulfill({ status: 500, json: { error: { code: 'SERVER_ERROR', message: 'Gagal menyimpan izin.', details: [], request_id: 'x' } } })
    }
    return route.fallback()
  })

  // Kontrak Keluarga & akses — default: satu orang tua, bisa mengundang.
  await page.route('**/api/v1/family/members', (route) =>
    route.fulfill({
      json: {
        data: {
          members: [{ user_id: 'u1', name: 'Hendra Qurani', relation: 'Ayah', email: 'hendra@contoh.id', phone: '081211114471', is_owner: true, is_me: true }],
          invitation: null, can_invite: true, invite_relation: 'Ibu', needs_relation: false,
        },
        message: 'OK',
      },
    }),
  )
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

const TAB_LABELS = ['Informasi umum', 'Sekolah', 'Kesehatan', 'Perlengkapan', 'Keluarga & akses', 'Riwayat cedera', 'Dokumen & izin', 'Galeri']

/** Setiap nilai (dd) di kartu anak (HeaderCard) harus satu baris, tidak pecah ke 2 baris — terutama di 390. */
async function assertHeaderCardValuesOneLine(page: Page) {
  const values = page.locator('.pf-card').first().locator('dl > div > dd')
  const count = await values.count()
  expect(count, 'tidak ada nilai kartu anak ditemukan').toBeGreaterThan(0)
  for (let i = 0; i < count; i++) {
    const dd = values.nth(i)
    const box = await dd.boundingBox()
    expect(box, `nilai kartu anak[${i}] harus punya bounding box`).not.toBeNull()
    if (!box) continue
    const lineHeight = await dd.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight))
    const text = await dd.textContent()
    expect(box.height, `nilai kartu anak[${i}] "${text}" tinggi ${box.height}px (line-height ${lineHeight}px) — berarti pecah ke 2 baris`).toBeLessThanOrEqual(lineHeight + 2)
  }
}

/** Tab aktif (role=tab[aria-selected=true]) harus sepenuhnya terlihat di DALAM kotak gulir strip tab (.pf-tablist), bukan tergulir keluar. */
async function assertActiveTabVisibleInStrip(page: Page) {
  const strip = page.getByRole('tablist', { name: 'Bagian profil' })
  const activeTab = page.getByRole('tab', { selected: true })
  const stripBox = await strip.boundingBox()
  const tabBox = await activeTab.boundingBox()
  expect(stripBox, 'strip tab harus punya bounding box').not.toBeNull()
  expect(tabBox, 'tab aktif harus punya bounding box').not.toBeNull()
  if (!stripBox || !tabBox) return
  const tol = 1
  expect(tabBox.x, 'tab aktif tergulir keluar di kiri strip').toBeGreaterThanOrEqual(stripBox.x - tol)
  expect(tabBox.x + tabBox.width, 'tab aktif tergulir keluar di kanan strip').toBeLessThanOrEqual(stripBox.x + stripBox.width + tol)
}

for (const w of WIDTHS) {
  test.describe(`tata letak /profil-anak @ ${w.name}`, () => {
    test.use({ viewport: { width: w.width, height: w.height }, hasTouch: w.hasTouch, isMobile: w.isMobile })

    test(`header & kartu anak tampil, tidak ada scroll horizontal (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/profil-anak')
      await expect(page.getByRole('heading', { name: 'Profil Medina' })).toBeVisible()
      await expect(page.getByText('AS-2503-0117')).toBeVisible()
      await expect(page.getByText('Setelah sesi coba')).toBeVisible()
      await noOverflow(page)
    })

    test(`semua 8 tab bisa dibuka tanpa overflow (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/profil-anak')
      await expect(page.getByRole('heading', { name: 'Profil Medina' })).toBeVisible()
      for (const label of TAB_LABELS) {
        await page.getByRole('tab', { name: label }).click()
        await expect(page.getByRole('tab', { name: label })).toHaveAttribute('aria-selected', 'true')
        await noOverflow(page)
      }
    })

    test(`?anak=rafa & ?tab=keluarga membuka anak & tab yang diminta (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/profil-anak?anak=rafa&tab=keluarga')
      await expect(page.getByRole('heading', { name: 'Profil Rafa' })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Yang bisa memantau Rafa' })).toBeVisible()
      await noOverflow(page)
    })

    test(`Perlengkapan: Ubah menampilkan field, Batal mengembalikan nilai (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/profil-anak')
      await expect(page.getByRole('heading', { name: 'Profil Medina' })).toBeVisible()
      await page.getByRole('tab', { name: 'Perlengkapan' }).click()
      await expect(page.getByText('Allstar 3x110 · ukuran 34')).toBeVisible()
      await page.getByRole('button', { name: 'Ubah' }).click()
      await page.getByLabel('Sepatu').fill('Sepatu baru - jangan simpan')
      await page.getByRole('button', { name: 'Batal' }).click()
      await expect(page.getByText('Sepatu baru - jangan simpan')).not.toBeVisible()
      await expect(page.getByText('Allstar 3x110 · ukuran 34')).toBeVisible()
      await noOverflow(page)
    })

    test(`sakelar izin: gagal di server mengembalikan posisi semula (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/profil-anak')
      await expect(page.getByRole('heading', { name: 'Profil Medina' })).toBeVisible()
      await page.getByRole('tab', { name: 'Dokumen & izin' }).click()
      const sw = page.getByRole('switch', { name: 'Foto & video untuk publikasi' })
      await expect(sw).toHaveAttribute('aria-checked', 'false')
      await sw.click()
      await expect(sw).toHaveAttribute('aria-checked', 'false') // PUT consents dipalsukan gagal (500)
      await noOverflow(page)
    })

    test(`target sentuh >=44px pada kontrol utama (${w.name})`, async ({ page }) => {
      test.skip(!w.hasTouch, 'hanya relevan di pointer:coarse')
      await mockBackend(page)
      await page.goto('/profil-anak')
      await expect(page.getByRole('heading', { name: 'Profil Medina' })).toBeVisible()
      await assertTouchTargets(page, ['[role="tab"]', 'button.pf-btn-ghost'])
    })

    test(`nomor HP pemilik & kontak tampil dikelompokkan 4-4-sisanya (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/profil-anak?tab=keluarga')
      await expect(page.getByRole('heading', { name: 'Yang bisa memantau Medina' })).toBeVisible()
      const section = page.locator('section', { has: page.getByRole('heading', { name: 'Yang bisa memantau Medina' }) })
      await expect(section.getByText('0812 1111 4471', { exact: true })).toBeVisible()
      await expect(page.getByText('0813 2222 2290')).toBeVisible()
      await noOverflow(page)
    })

    test(`pemilik kontak darurat 1: badge tampil & urutan "1" tidak ditawarkan di form (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/profil-anak?tab=keluarga')
      await expect(page.getByRole('heading', { name: 'Yang bisa memantau Medina' })).toBeVisible()
      await expect(page.getByText('KONTAK DARURAT 1')).toBeVisible()
      await page.getByRole('button', { name: '＋ Tambah kontak' }).click()
      const options = await page.getByLabel('Kontak darurat ke').locator('option').allInnerTexts()
      expect(options).not.toContain('1')
      await noOverflow(page)
    })

    test(`avatar Medina & Rafa memakai warna berbeda (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/profil-anak')
      await expect(page.getByRole('heading', { name: 'Profil Medina' })).toBeVisible()
      const medinaBg = await page.locator('[data-testid="kid-avatar-header"]').evaluate((el) => getComputedStyle(el).backgroundColor)
      await page.goto('/profil-anak?anak=rafa')
      await expect(page.getByRole('heading', { name: 'Profil Rafa' })).toBeVisible()
      const rafaBg = await page.locator('[data-testid="kid-avatar-header"]').evaluate((el) => getComputedStyle(el).backgroundColor)
      expect(rafaBg).not.toBe(medinaBg)
      await noOverflow(page)
    })

    test(`setiap nilai kartu anak satu baris, tidak pecah ke 2 baris (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/profil-anak')
      await expect(page.getByRole('heading', { name: 'Profil Medina' })).toBeVisible()
      await assertHeaderCardValuesOneLine(page)
      await noOverflow(page)
    })

    test(`?tab=keluarga saat mount: tab aktif terlihat di dalam strip, bukan tergulir keluar (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      const scrollYBefore = await page.evaluate(() => window.scrollY)
      await page.goto('/profil-anak?tab=keluarga')
      await expect(page.getByRole('heading', { name: 'Yang bisa memantau Medina' })).toBeVisible()
      await expect(page.getByRole('tab', { name: 'Keluarga & akses' })).toHaveAttribute('aria-selected', 'true')
      await assertActiveTabVisibleInStrip(page)
      // Menggulir strip tab (horizontal) tidak boleh ikut menggulir halaman (vertikal).
      expect(await page.evaluate(() => window.scrollY)).toBe(scrollYBefore)
      await noOverflow(page)
    })

    test(`klik tab lain: tab aktif baru tetap terlihat di dalam strip (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/profil-anak')
      await expect(page.getByRole('heading', { name: 'Profil Medina' })).toBeVisible()
      await page.getByRole('tab', { name: 'Galeri' }).click()
      await expect(page.getByRole('tab', { name: 'Galeri' })).toHaveAttribute('aria-selected', 'true')
      await assertActiveTabVisibleInStrip(page)
      await noOverflow(page)
    })

    test(`Keluarga & akses — satu orang tua: kartu + tombol undang, tanpa overflow (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/profil-anak?tab=keluarga')
      await expect(page.getByRole('heading', { name: 'Yang bisa memantau Medina' })).toBeVisible()
      await expect(page.getByText('Hendra Qurani (Anda)')).toBeVisible()
      await expect(page.getByRole('button', { name: '＋ Undang orang tua' })).toBeVisible()
      await noOverflow(page)
    })

    test(`Keluarga & akses — undangan menunggu: badge & aksi, tanpa overflow (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.route('**/api/v1/family/members', (route) =>
        route.fulfill({
          json: {
            data: {
              members: [{ user_id: 'u1', name: 'Hendra Qurani', relation: 'Ayah', email: 'hendra@contoh.id', phone: '081211114471', is_owner: true, is_me: true }],
              invitation: { id: 'inv1', email: 'sari@contoh.id', relation: 'Ibu', status: 'pending', expires_at: '2026-12-28T03:00:00Z', invited_by_name: 'Hendra' },
              can_invite: false, invite_relation: 'Ibu', needs_relation: false,
            },
            message: 'OK',
          },
        }),
      )
      await page.goto('/profil-anak?tab=keluarga')
      await expect(page.getByText('UNDANGAN MENUNGGU')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Kirim ulang' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Batalkan' })).toBeVisible()
      await noOverflow(page)
    })

    test(`Keluarga & akses — dua orang tua: tanpa tombol undang, tanpa overflow (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.route('**/api/v1/family/members', (route) =>
        route.fulfill({
          json: {
            data: {
              members: [
                { user_id: 'u1', name: 'Hendra Qurani', relation: 'Ayah', email: 'hendra@contoh.id', phone: '081211114471', is_owner: true, is_me: true },
                { user_id: 'u2', name: 'Sari Qurani', relation: 'Ibu', email: 'sari@contoh.id', phone: '081322222290', is_owner: false, is_me: false },
              ],
              invitation: null, can_invite: false, invite_relation: null, needs_relation: false,
            },
            message: 'OK',
          },
        }),
      )
      await page.goto('/profil-anak?tab=keluarga')
      await expect(page.getByText('Sari Qurani', { exact: true })).toBeVisible()
      await expect(page.getByRole('button', { name: '＋ Undang orang tua' })).toHaveCount(0)
      await noOverflow(page)
    })

    test(`Keluarga & akses — needs_relation: form minta pilih Ayah/Ibu dulu (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.route('**/api/v1/family/members', (route) =>
        route.fulfill({
          json: {
            data: {
              members: [{ user_id: 'u1', name: 'Hendra Qurani', relation: 'Ayah', email: 'hendra@contoh.id', phone: '081211114471', is_owner: true, is_me: true }],
              invitation: null, can_invite: true, invite_relation: null, needs_relation: true,
            },
            message: 'OK',
          },
        }),
      )
      await page.goto('/profil-anak?tab=keluarga')
      await expect(page.getByRole('heading', { name: 'Yang bisa memantau Medina' })).toBeVisible()
      await page.getByRole('button', { name: '＋ Undang orang tua' }).click()
      await expect(page.getByText('Sebelum mengundang, pilih hubungan Anda dengan anak:')).toBeVisible()
      await expect(page.getByLabel('Email')).toHaveCount(0)
      await noOverflow(page)
    })
  })
}

test.describe('Sekolah tersembunyi untuk is_self', () => {
  test('tab Sekolah tidak tampil dan judul jadi "Profil saya"', async ({ page }) => {
    await mockBackend(page)
    await page.route('**/api/v1/family/athletes', (route) => {
      if (route.request().method() !== 'GET') return route.fallback()
      return route.fulfill({ json: { data: [{ id: 'medina', name: 'Medina Qurani', first_name: 'Medina', initials: 'MQ', reg_no: 'AS-2503-0117', status: 'active', is_self: true, program: { id: 'p1', name: 'Reguler Weekday' }, level: null, coach: null, submitted_at: '2026-03-04T03:00:00Z', age: 19 }], message: 'OK' } })
    })
    await page.route('**/api/v1/family/athletes/medina', (route) =>
      route.fulfill({ json: { data: athleteDetail({ is_self: true, age: 19 }), message: 'OK' } }),
    )
    await page.goto('/profil-anak')
    await expect(page.getByRole('heading', { name: 'Profil saya' })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Sekolah' })).toHaveCount(0)
  })
})

test.describe('Status memuat — kerangka (skeleton)', () => {
  test('kartu/tab kerangka tampil (bukan teks polos) sebelum data anak datang', async ({ page }) => {
    await mockBackend(page)
    // Tunda respons detail anak supaya status memuat sempat diamati.
    await page.route('**/api/v1/family/athletes/medina', async (route) => {
      await new Promise((r) => setTimeout(r, 400))
      return route.fulfill({ json: { data: athleteDetail(), message: 'OK' } })
    })
    await page.goto('/profil-anak')
    await expect(page.locator('.pf-skel').first()).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Profil Medina' })).toBeVisible()
    await expect(page.locator('.pf-skel')).toHaveCount(0)
  })
})

test.describe('Laci (820) — fokus modal APG: trap, Escape, kunci gulir', () => {
  test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: false })

  test('membuka laci: fokus masuk ke panel, Escape menutup & fokus kembali ke "Menu", gulir terkunci', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/profil-anak')
    await expect(page.getByRole('heading', { name: 'Profil Medina' })).toBeVisible()
    const toggle = page.getByRole('button', { name: 'Buka menu' })
    await toggle.click()
    const dialog = page.getByRole('dialog', { name: 'Menu navigasi' })
    await expect(dialog).toBeVisible()
    // Fokus harus di DALAM panel (elemen pertama fokus adalah tautan ALLSTAR).
    await expect(dialog.getByRole('link', { name: /ALLSTAR/i })).toBeFocused()
    // Gulir latar belakang terkunci selama laci terbuka.
    expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toBe('hidden')
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(toggle).toBeFocused()
    expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).not.toBe('hidden')
  })

  test('Tab dari elemen terakhir di panel melingkar ke elemen pertama (jebakan fokus)', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/profil-anak')
    await expect(page.getByRole('heading', { name: 'Profil Medina' })).toBeVisible()
    await page.getByRole('button', { name: 'Buka menu' }).click()
    const dialog = page.getByRole('dialog', { name: 'Menu navigasi' })
    const links = dialog.getByRole('link')
    const first = links.first()
    const last = links.last()
    await last.focus()
    await page.keyboard.press('Tab')
    await expect(first).toBeFocused()
  })
})

test.describe('Tab bagian profil (1440) — roving tabindex & navigasi panah', () => {
  test('ArrowRight pindah & aktifkan tab berikutnya; End ke tab terakhir', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/profil-anak')
    await expect(page.getByRole('heading', { name: 'Profil Medina' })).toBeVisible()
    const umum = page.getByRole('tab', { name: 'Informasi umum' })
    await umum.focus()
    await expect(umum).toHaveAttribute('tabindex', '0')
    await expect(page.getByRole('tab', { name: 'Sekolah' })).toHaveAttribute('tabindex', '-1')
    await page.keyboard.press('ArrowRight')
    const sekolah = page.getByRole('tab', { name: 'Sekolah' })
    await expect(sekolah).toBeFocused()
    await expect(sekolah).toHaveAttribute('aria-selected', 'true')
    await expect(sekolah).toHaveAttribute('tabindex', '0')
    await expect(umum).toHaveAttribute('tabindex', '-1')
    await page.keyboard.press('End')
    const galeri = page.getByRole('tab', { name: 'Galeri' })
    await expect(galeri).toBeFocused()
    await expect(galeri).toHaveAttribute('aria-selected', 'true')
  })
})

test.describe('Kontak darurat ke — urutan dipakai KONTAK LAIN (bukan akun utama)', () => {
  test('urutan "1" tidak ditawarkan bila kontak lain (bukan akun utama) sudah memegangnya', async ({ page }) => {
    await mockBackend(page)
    await page.route('**/api/v1/family/athletes/medina', (route) =>
      route.fulfill({
        json: {
          data: athleteDetail({
            account_holder: { name: 'Hendra Qurani', relation: 'Ayah', phone: '081211114471', email: 'hendra@contoh.id', is_emergency_contact: false },
            contacts: [{ id: 'c9', name: 'Nenek Ani', relation: 'Nenek', phone: '081700001111', can_pickup: true, emergency_order: 1, note: null }],
          }),
          message: 'OK',
        },
      }),
    )
    await page.goto('/profil-anak?tab=keluarga')
    await expect(page.getByRole('heading', { name: 'Yang bisa memantau Medina' })).toBeVisible()
    await page.getByRole('button', { name: '＋ Tambah kontak' }).click()
    const options = await page.getByLabel('Kontak darurat ke').locator('option').allInnerTexts()
    expect(options).toEqual(['Bukan kontak darurat', '2'])
  })
})
