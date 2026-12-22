import { test, expect, type Page, type Route } from '@playwright/test'

/**
 * Tab "Dokumen & izin" dan "Galeri" + viewer foto di "Informasi umum"
 * (kontrak Profil anak Tahap 3, desain v6 ProfilAnak.dc.html) — API
 * dipalsukan lewat page.route (CI tidak punya backend berjalan). Berkas
 * privat (dokumen/foto) dipalsukan sebagai blob kecil lewat route.fulfill.
 */

const WIDTHS: Array<{ name: string; width: number; height: number }> = [
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
]

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
)

function baseAthlete(overrides: Record<string, unknown> = {}) {
  return {
    id: 'medina', name: 'Medina Qurani', first_name: 'Medina', initials: 'MQ', reg_no: 'AS-2503-0117',
    status: 'active', is_self: false, program: { id: 'p1', name: 'Reguler Weekday' }, level: null, coach: null,
    submitted_at: '2026-03-04T03:00:00Z', age: 9, sex: 'P', birth_date: '2017-03-14',
    general: { nickname: 'Medina', birth_place: 'Bandung', address: null, dominant_hand: 'right', updated_at: null, updated_by_role: null },
    school: { school_name: 'SD Bandung Timur', school_grade: 'Kelas 4', school_pickup: 'Senin–Jumat 13.30', school_note: null, updated_at: null, updated_by_role: null },
    health: {
      blood_type: 'O', allergy: null, health_condition: null, medication_carried: null, routine_medication: null,
      doctor: null, insurance: null, coach_message: null, height_cm: null, weight_kg: null, updated_at: null, updated_by_role: null,
    },
    gear: { shoe: null, helmet: null, protector: null, jersey: null, registration_gear: 'advice', updated_at: null, updated_by_role: null },
    account_holder: { name: 'Hendra Qurani', relation: 'Ayah', phone: '081211114471', email: 'hendra@contoh.id', is_emergency_contact: true },
    contacts: [],
    injuries: [],
    consents: {
      media: { granted: false, updated_at: null },
      internal: { granted: true, updated_at: null },
      external_race: { granted: true, updated_at: null },
      ai: { granted: false, updated_at: null },
    },
    documents: [
      { key: 'birth_cert', label: 'Akta kelahiran', required: true, status: 'missing', file: null },
      { key: 'school_card', label: 'Kartu pelajar / rapor', required: false, status: 'uploaded', file: { id: 'f2', content_type: 'image/jpeg', uploaded_at: '2026-07-20T03:00:00Z', valid_until: null, is_pdf: false } },
      { key: 'health_letter', label: 'Surat keterangan sehat', required: true, status: 'expiring', file: { id: 'f3', content_type: 'image/jpeg', uploaded_at: '2026-07-05T03:00:00Z', valid_until: '2027-01-10', is_pdf: false } },
      { key: 'pas_photo', label: 'Pas foto', required: false, status: 'missing', file: null },
    ],
    cover: null,
    photo_count: 0,
    ...overrides,
  }
}

async function mockShell(page: Page) {
  await page.route('**/api/v1/auth/refresh', (route) => route.fulfill({ json: { data: { access_token: 'test-token' }, message: 'OK' } }))
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({ json: { data: { id: 'u1', name: 'Hendra Qurani', email: 'hendra@contoh.id', status: 'active', roles: [], permissions: [] }, message: 'OK' } }),
  )
  await page.route('**/api/v1/settings/public', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/menus/my-menu**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/notifications/**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/family/members', (route) =>
    route.fulfill({
      json: {
        data: { members: [{ user_id: 'u1', name: 'Hendra Qurani', relation: 'Ayah', email: 'hendra@contoh.id', phone: '081211114471', is_owner: true, is_me: true }], invitation: null, can_invite: true, invite_relation: 'Ibu', needs_relation: false },
        message: 'OK',
      },
    }),
  )
}

function fulfillImage(route: Route) {
  return route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG })
}

/** Dunia dengan satu anak (Medina), daftar foto mutable di memori untuk skenario galeri. */
async function setupAthleteAndPhotos(
  page: Page,
  detailOverrides: Record<string, unknown>,
  initialPhotos: Array<{ id: string; uploaded_at: string; is_cover: boolean; width: number; height: number }>,
) {
  const athlete = baseAthlete(detailOverrides)
  let photos = initialPhotos
  let nextId = photos.length + 1
  let postCount = 0

  await page.route('**/api/v1/family/athletes', (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    return route.fulfill({ json: { data: [{ id: athlete.id, name: athlete.name, first_name: athlete.first_name, initials: athlete.initials, reg_no: athlete.reg_no, status: athlete.status, is_self: athlete.is_self, program: athlete.program, level: athlete.level, coach: athlete.coach, submitted_at: athlete.submitted_at, age: athlete.age, cover_photo_id: photos.find((p) => p.is_cover)?.id ?? null }], message: 'OK' } })
  })
  await page.route('**/api/v1/family/athletes/medina', (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    const cover = photos.find((p) => p.is_cover)
    return route.fulfill({ json: { data: { ...athlete, cover: cover ? { id: cover.id } : null, photo_count: photos.length }, message: 'OK' } })
  })
  await page.route('**/api/v1/family/athletes/medina/photos', (route) => {
    const req = route.request()
    if (req.method() === 'GET') {
      return route.fulfill({ json: { data: [...photos].reverse(), message: 'OK' } })
    }
    if (req.method() === 'POST') {
      postCount += 1
      if (photos.length >= 20) {
        return route.fulfill({ status: 409, json: { error: { code: 'PHOTO_LIMIT', message: 'Maksimal 20 foto per anak. Hapus foto lama dulu.', details: [], request_id: 'x' } } })
      }
      const id = `p${nextId++}`
      const item = { id, uploaded_at: new Date().toISOString(), is_cover: photos.length === 0, width: 800, height: 800 }
      photos = [...photos, item]
      return route.fulfill({ status: 201, json: { data: item, message: 'OK' } })
    }
    return route.fallback()
  })
  await page.route('**/api/v1/family/athletes/medina/photos/*/cover', (route) => {
    const id = new URL(route.request().url()).pathname.split('/').at(-2)!
    photos = photos.map((p) => ({ ...p, is_cover: p.id === id }))
    return route.fulfill({ json: { data: null, message: 'OK' } })
  })
  await page.route('**/api/v1/family/athletes/medina/photos/*/file**', (route) => fulfillImage(route))
  await page.route('**/api/v1/family/athletes/medina/photos/*', (route) => {
    const req = route.request()
    if (req.method() !== 'DELETE') return route.fallback()
    const id = new URL(req.url()).pathname.split('/').pop()!
    const wasCover = photos.find((p) => p.id === id)?.is_cover
    photos = photos.filter((p) => p.id !== id)
    if (wasCover && photos.length > 0) photos = photos.map((p, i) => ({ ...p, is_cover: i === photos.length - 1 }))
    return route.fulfill({ status: 200, json: { data: null, message: 'OK' } })
  })
  await page.route('**/api/v1/family/athletes/medina/documents/*/file**', (route) => fulfillImage(route))
  await page.route('**/api/v1/family/athletes/medina/documents/*', (route) => {
    const req = route.request()
    if (req.method() === 'PUT') {
      return route.fulfill({ status: 201, json: { data: { key: 'school_card', label: 'Kartu pelajar / rapor', required: false, status: 'uploaded', file: { id: 'newfile', content_type: 'image/jpeg', uploaded_at: new Date().toISOString(), valid_until: null, is_pdf: false } }, message: 'OK' } })
    }
    if (req.method() === 'DELETE') return route.fulfill({ json: { data: null, message: 'OK' } })
    return route.fallback()
  })
  return { getPostCount: () => postCount, getPhotoCount: () => photos.length }
}

async function noOverflow(page: Page) {
  const hasHScroll = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
  expect(hasHScroll, 'tidak boleh ada scroll horizontal').toBe(false)
}

for (const w of WIDTHS) {
  test.describe(`Dokumen & izin @ ${w.name}`, () => {
    test.use({ viewport: { width: w.width, height: w.height } })

    test(`status campuran + aksi Lihat/Ganti/Hapus tampil (${w.name})`, async ({ page }) => {
      await mockShell(page)
      await setupAthleteAndPhotos(page, {}, [])
      await page.goto('/profil-anak')
      await page.getByRole('tab', { name: 'Dokumen & izin' }).click()
      await expect(page.getByText('ADA', { exact: true })).toBeVisible()
      await expect(page.getByText('SEGERA HABIS')).toBeVisible()
      await expect(page.getByText('PERLU')).toBeVisible()
      await expect(page.getByText('OPSIONAL')).toBeVisible()
      await expect(page.getByText('BERLAKU S/D 10 JAN 2027')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Lihat' }).first()).toBeVisible()
      await expect(page.getByRole('button', { name: 'Hapus' }).first()).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: test.info().outputPath(`dokumen-${w.name}.png`), fullPage: true })
    })

    test(`surat sehat: form "Berlaku sampai" muncul sebelum unggah, file terkunci tanpa tanggal (${w.name})`, async ({ page }) => {
      await mockShell(page)
      await setupAthleteAndPhotos(
        page,
        { documents: baseAthlete().documents.map((d: Record<string, unknown>) => (d.key === 'health_letter' ? { ...d, status: 'missing', file: null } : d)) },
        [],
      )
      await page.goto('/profil-anak')
      await page.getByRole('tab', { name: 'Dokumen & izin' }).click()
      const row = page.locator('li', { hasText: 'Surat keterangan sehat' })
      await row.getByRole('button', { name: 'Unggah' }).click()
      await expect(page.getByLabel('Berlaku sampai')).toBeVisible()
      const fileInput = row.locator('input[type="file"]')
      await expect(fileInput).toBeDisabled()
      await page.getByLabel('Berlaku sampai').fill('2027-06-01')
      await expect(fileInput).toBeEnabled()
      await noOverflow(page)
    })
  })

  test.describe(`Galeri @ ${w.name}`, () => {
    test.use({ viewport: { width: w.width, height: w.height } })

    test(`kosong: teks ajakan tampil, tanpa overflow (${w.name})`, async ({ page }) => {
      await mockShell(page)
      await setupAthleteAndPhotos(page, {}, [])
      await page.goto('/profil-anak')
      await page.getByRole('tab', { name: /Galeri/ }).click()
      await expect(page.getByText('Belum ada foto. Tambahkan foto agar coach mudah mengenali Medina.')).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: test.info().outputPath(`galeri-kosong-${w.name}.png`), fullPage: true })
    })

    test(`3 foto: lencana FOTO UTAMA pada sampul, hapus dengan konfirmasi inline (${w.name})`, async ({ page }) => {
      await mockShell(page)
      await setupAthleteAndPhotos(page, {}, [
        { id: 'p1', uploaded_at: '2026-10-01T03:00:00Z', is_cover: false, width: 800, height: 800 },
        { id: 'p2', uploaded_at: '2026-11-01T03:00:00Z', is_cover: true, width: 800, height: 800 },
        { id: 'p3', uploaded_at: '2026-12-01T03:00:00Z', is_cover: false, width: 800, height: 800 },
      ])
      await page.goto('/profil-anak')
      await page.getByRole('tab', { name: /Galeri/ }).click()
      await expect(page.locator('.pf-badge-cover')).toHaveCount(1)
      await expect(page.locator('.pf-badge-cover')).toHaveText('FOTO UTAMA')
      await expect(page.getByRole('button', { name: 'Jadikan foto utama' })).toHaveCount(2)
      await expect(page.getByRole('button', { name: 'Foto utama', exact: true })).toHaveCount(1)
      await page.getByRole('button', { name: 'Hapus foto 1' }).click()
      await expect(page.getByText('Yakin?')).toBeVisible()
      await page.getByRole('button', { name: 'Ya, hapus' }).click()
      await expect(page.getByText('Yakin?')).toHaveCount(0)
      await noOverflow(page)
      await page.screenshot({ path: test.info().outputPath(`galeri-3foto-${w.name}.png`), fullPage: true })
    })

    test(`unggah berurutan berhenti pada PHOTO_LIMIT, pesan server ditampilkan (${w.name})`, async ({ page }) => {
      await mockShell(page)
      // Skenario realistis: 19 foto (satu slot sisa), unggah 3 berkas.
      // Berkas #1 → server 201 (jadi 20). Berkas #2 → server 409 PHOTO_LIMIT.
      // Berkas #3 TIDAK PERNAH dikirim (loop berhenti).
      const nineteen = Array.from({ length: 19 }, (_, i) => ({ id: `p${i + 1}`, uploaded_at: '2026-10-01T03:00:00Z', is_cover: i === 18, width: 800, height: 800 }))
      const world = await setupAthleteAndPhotos(page, {}, nineteen)
      await page.goto('/profil-anak')
      await page.getByRole('tab', { name: /Galeri/ }).click()
      await expect(page.locator('.pf-gallery-grid figure')).toHaveCount(19)
      const input = page.locator('input[type="file"][multiple]')
      await input.setInputFiles([
        { name: 'a.png', mimeType: 'image/png', buffer: TINY_PNG },
        { name: 'b.png', mimeType: 'image/png', buffer: TINY_PNG },
        { name: 'c.png', mimeType: 'image/png', buffer: TINY_PNG },
      ])
      await expect(page.getByRole('alert')).toHaveText('Maksimal 20 foto per anak. Hapus foto lama dulu.')
      // Progress text berhenti (tidak macet di "Mengunggah...").
      await expect(page.getByRole('status')).toHaveCount(0)
      expect(world.getPostCount()).toBe(2)
      expect(world.getPhotoCount()).toBe(20)
      await noOverflow(page)
    })

    test(`20 foto (batas tercapai): kontrol tambah foto nonaktif, tidak ada request terkirim (${w.name})`, async ({ page }) => {
      await mockShell(page)
      const twenty = Array.from({ length: 20 }, (_, i) => ({ id: `p${i + 1}`, uploaded_at: '2026-10-01T03:00:00Z', is_cover: i === 19, width: 800, height: 800 }))
      const world = await setupAthleteAndPhotos(page, {}, twenty)
      await page.goto('/profil-anak')
      await page.getByRole('tab', { name: /Galeri/ }).click()
      await expect(page.locator('.pf-gallery-grid figure')).toHaveCount(20)
      const input = page.locator('input[type="file"][multiple]')
      await expect(input).toBeDisabled()
      expect(world.getPostCount()).toBe(0)
      await noOverflow(page)
    })
  })

  test.describe(`Viewer foto — Informasi umum @ ${w.name}`, () => {
    test.use({ viewport: { width: w.width, height: w.height } })

    test(`tanpa foto: "BELUM ADA FOTO", panah nonaktif (${w.name})`, async ({ page }) => {
      await mockShell(page)
      await setupAthleteAndPhotos(page, {}, [])
      await page.goto('/profil-anak')
      await expect(page.getByText('BELUM ADA FOTO')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Foto sebelumnya' })).toHaveCount(0)
      await noOverflow(page)
    })

    test(`2 foto: FOTO DEFAULT pada sampul, panah aktif, checkbox set-default (${w.name})`, async ({ page }) => {
      await mockShell(page)
      await setupAthleteAndPhotos(page, {}, [
        { id: 'p1', uploaded_at: '2026-10-01T03:00:00Z', is_cover: false, width: 800, height: 800 },
        { id: 'p2', uploaded_at: '2026-11-01T03:00:00Z', is_cover: true, width: 800, height: 800 },
      ])
      await page.goto('/profil-anak')
      await expect(page.getByText('FOTO 1 / 2')).toBeVisible()
      await expect(page.locator('.pf-badge-cover')).toHaveText('FOTO DEFAULT')
      await expect(page.getByRole('button', { name: 'Foto sebelumnya' })).toBeEnabled()
      await page.getByRole('button', { name: 'Foto sebelumnya' }).click()
      await expect(page.getByText('FOTO 2 / 2')).toBeVisible()
      const checkbox = page.getByLabel('Jadikan foto default')
      await expect(checkbox).not.toBeChecked()
      await checkbox.click()
      await expect(checkbox).toBeChecked()
      await expect(page.locator('.pf-badge-cover')).toHaveText('FOTO DEFAULT')
      await noOverflow(page)
      await page.screenshot({ path: test.info().outputPath(`viewer-${w.name}.png`), fullPage: true })
    })
  })
}
