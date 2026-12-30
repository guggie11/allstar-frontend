import { test, expect, type Page } from '@playwright/test'

/**
 * Tata letak /sesi-latihan (4.4) + /coach (4.1) — API dipalsukan lewat
 * page.route sesuai bentuk nyata backend (sl-backend: schemas/session.py +
 * api/v1/sessions/{router,service}.py), bukan tebakan kontrak. Diuji di 1440
 * (desktop), 820 (tablet, hasTouch) dan 390 (mobile, isMobile): tidak ada
 * scroll horizontal dan target sentuh utama >=44px di pointer:coarse.
 */

const WIDTHS: Array<{ name: string; width: number; height: number; hasTouch: boolean; isMobile: boolean }> = [
  { name: '1440', width: 1440, height: 900, hasTouch: false, isMobile: false },
  { name: '820', width: 820, height: 1180, hasTouch: true, isMobile: false },
  { name: '390', width: 390, height: 844, hasTouch: true, isMobile: true },
]

const STRIP = [
  { id: 'sen14', date: '2026-12-14', start_time: '16:00:00', end_time: '18:00:00', venue_name: 'Lucky Square Lt. 5', program_name: 'Reguler Weekday', class_level_name: 'Swift', status: 'terkirim', is_mine: true, has_materials: true, opens_at: '2026-12-14T08:00:00Z' },
  { id: 'sab19', date: '2026-12-19', start_time: '10:00:00', end_time: '12:00:00', venue_name: 'Lucky Square Lt. 5', program_name: 'Reguler Weekend', class_level_name: 'Swift', status: 'berlangsung', is_mine: true, has_materials: true, opens_at: '2026-12-19T02:00:00Z' },
  { id: 'min20', date: '2026-12-20', start_time: '10:00:00', end_time: '12:00:00', venue_name: 'Lucky Square Lt. 5', program_name: 'Reguler Weekend', class_level_name: 'Swift', status: 'terjadwal', is_mine: true, has_materials: true, opens_at: '2026-12-20T02:00:00Z' },
]

function detail(overrides: Record<string, unknown> = {}) {
  return {
    id: 'sab19',
    date: '2026-12-19',
    start_time: '10:00:00',
    end_time: '12:00:00',
    venue_name: 'Lucky Square Lt. 5',
    program_name: 'Reguler Weekend',
    class_level_name: 'Swift',
    class_level_id: 'swift',
    program_id: 'p1',
    status: 'berlangsung',
    has_materials: true,
    note: '',
    incident: false,
    incident_note: '',
    sent_at: null,
    sent_by_name: null,
    editable_until: null,
    is_locked: false,
    can_send: false,
    missing: ['Penilaian belum lengkap untuk: Raka Pratama.'],
    cancel_reason: null,
    is_assigned: true,
    can_manage: true,
    summary: { belum: 1, hadir: 1, telat: 0, izin: 1, alpa: 0 },
    my_coach_checked_in: false,
    opens_at: '2026-12-19T02:00:00Z', // 60 min before the 10:00 WIB start — already in the past for any real "now" these fixtures run under
    materials: [
      { material_id: 'warmup', name: 'Pemanasan dinamis', minutes: 10, position: 0 },
      { material_id: 'tstop', name: 'T-stop', minutes: 10, position: 1 },
    ],
    coaches: [{ coach_profile_id: 'cp1', name: 'Dani', masuk_at: null, pulang_at: null, is_me: true }],
    athletes: [
      { athlete_id: 'at1', name: 'Kirana Dewi', status: 'hadir', checked_in_at: '2026-12-19T09:48:00', checked_in_by_name: 'Coach Dani', izin_reason: null, scores: [{ material_id: 'tstop', score: 4, prev_score: 3 }, { material_id: 'warmup', score: null, prev_score: null }], scores_complete: false },
      { athlete_id: 'at2', name: 'Raka Pratama', status: 'belum', checked_in_at: null, checked_in_by_name: null, izin_reason: null, scores: [], scores_complete: false },
      { athlete_id: 'at3', name: 'Rayyan Hakim', status: 'izin', checked_in_at: null, checked_in_by_name: null, izin_reason: 'izin demam', scores: [], scores_complete: false },
    ],
    ...overrides,
  }
}

// Dashboard schedule dates must stay inside the Mon..Sun week containing the
// real "now" (the backend scopes `schedule` to that week server-side) —
// otherwise the week-grid silently renders 7 empty columns while the hero
// card still shows a stale "today" session found by id alone. Build dates
// relative to actual today so the mock can't drift from that invariant.
// B3: "today" means Asia/Jakarta (WIB), matching mondayOf/weekGrid in the
// app itself — not whatever timezone happens to run this test.
function isoDate(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}
function mondayOf(d: Date): string {
  const [y, m, day] = isoDate(d).split('-').map(Number)
  const noon = new Date(Date.UTC(y, m - 1, day, 12))
  const dow = noon.getUTCDay()
  const diff = dow === 0 ? -6 : 1 - dow
  const mon = new Date(Date.UTC(y, m - 1, day + diff, 12))
  return `${mon.getUTCFullYear()}-${String(mon.getUTCMonth() + 1).padStart(2, '0')}-${String(mon.getUTCDate()).padStart(2, '0')}`
}
function addDays(mondayIso: string, days: number): string {
  const [y, m, d] = mondayIso.split('-').map(Number)
  const shifted = new Date(Date.UTC(y, m - 1, d + days, 12))
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(shifted.getUTCDate()).padStart(2, '0')}`
}
const TODAY = new Date()
const MONDAY = mondayOf(TODAY)
const TODAY_ISO = isoDate(TODAY)

const DASHBOARD = {
  kpi: { active_athletes: 48, attendance_pct_week: 87, sessions_sent: 2, sessions_total: 5, active_athletes_delta: 3, attendance_pct_week_delta: -2 },
  classes: [
    { class_level_id: 'swift', name: 'Swift', member_count: 18, attendance_pct_week: 91 },
    { class_level_id: 'canopus', name: 'Canopus', member_count: 14, attendance_pct_week: 86 },
  ],
  schedule: [
    { session_id: 's-mon', date: addDays(MONDAY, 0), start_time: '16:00:00', end_time: '18:00:00', class_level_name: 'Swift', program_name: 'Reguler Weekday', venue_name: 'Lucky Square Lt. 5', status: 'terkirim', is_today: TODAY_ISO === addDays(MONDAY, 0) },
    { session_id: 'sab19', date: TODAY_ISO, start_time: '18:30:00', end_time: '20:30:00', class_level_name: 'Semua level', program_name: 'Latihan bersama', venue_name: 'Parkir P2 Trans Studio Mall', status: 'terjadwal', is_today: true },
    { session_id: 's-sun', date: addDays(MONDAY, 6), start_time: '10:00:00', end_time: '12:00:00', class_level_name: 'Swift', program_name: 'Reguler Weekend', venue_name: 'Lucky Square Lt. 5', status: 'terjadwal', is_today: TODAY_ISO === addDays(MONDAY, 6) },
  ],
  attention: [{ athlete_id: 'fh', name: 'Fajar Hidayat · Sirius', reason: 'alpa_3x', detail: 'Tidak hadir 3 sesi terakhir.' }],
  today_session_id: 'sab19',
  uji_level: { available: false, message: 'Belum tersedia — perlu asesmen ulang.' },
  venues: [
    { name: 'Lucky Square Lt. 5', note: 'Weekday & weekend' },
    { name: 'Parkir P2 Trans Studio Mall', note: 'Rabu, semua kelas' },
  ],
  roster: [
    { athlete_id: 'at1', name: 'Kirana Dewi', class_level_name: 'Swift', monthly_pct: 88, status: 'belum', rsvp: true, izin_by_family: false },
    { athlete_id: 'at2', name: 'Raka Pratama', class_level_name: 'Swift', monthly_pct: 70, status: 'belum', rsvp: false, izin_by_family: false },
    { athlete_id: 'at3', name: 'Rayyan Hakim', class_level_name: 'Canopus', monthly_pct: null, status: 'izin', rsvp: false, izin_by_family: true },
  ],
  today: {
    session_id: 'sab19',
    status: 'terjadwal',
    date: TODAY_ISO,
    start_time: '18:30:00',
    end_time: '20:30:00',
    day_name: 'Rabu',
    program_name: 'Latihan bersama',
    class_label: 'Semua kelas · Swift, Canopus, Sirius',
    venue_name: 'Parkir P2 Trans Studio Mall',
    roster_count: 3,
    confirmed_count: 1,
    izin_count: 1,
    remind_eligible_count: 1,
    started: false,
    checkin_open: true,
    lock_reason: null,
  },
}

async function mockBackend(page: Page, detailOverrides: Record<string, unknown> = {}, todayOverrides: Record<string, unknown> | null = null) {
  const dashboardData = structuredClone(DASHBOARD)
  if (todayOverrides) Object.assign(dashboardData.today, todayOverrides)

  await page.route('**/api/v1/auth/refresh', (route) => route.fulfill({ json: { data: { access_token: 'test-token' }, message: 'OK' } }))
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({ json: { data: { id: 'u1', name: 'Dani', email: 'dani@test.com', status: 'active', roles: [{ slug: 'coach', name: 'Coach' }], permissions: ['sessions.read', 'sessions.update', 'sessions.manage'] }, message: 'OK' } }),
  )
  await page.route('**/api/v1/settings/public', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/menus/my-menu**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/notifications/unread-count', (route) => route.fulfill({ json: { data: { count: 0 }, message: 'OK' } }))
  await page.route('**/api/v1/notifications/**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))

  await page.route('**/api/v1/sessions?*', (route) => route.fulfill({ json: { data: { week_start: '2026-12-14', items: STRIP }, message: 'OK' } }))
  await page.route('**/api/v1/sessions/dashboard', (route) => route.fulfill({ json: { data: dashboardData, message: 'OK' } }))
  await page.route('**/api/v1/sessions/sab19', (route) => route.fulfill({ json: { data: detail(detailOverrides), message: 'OK' } }))
  await page.route('**/api/v1/sessions/sab19/athletes/*/checkin', (route) => {
    const athleteId = route.request().url().match(/athletes\/([^/]+)\/checkin/)?.[1]
    const row = dashboardData.roster.find((a) => a.athlete_id === athleteId)
    if (row) row.status = 'hadir'
    return route.fulfill({ json: { data: detail(detailOverrides), message: 'OK' } })
  })
  await page.route('**/api/v1/sessions/sab19/athletes/*/izin', (route) => route.fulfill({ json: { data: detail(detailOverrides), message: 'OK' } }))
  await page.route('**/api/v1/sessions/sab19/athletes/*/checkin/undo', (route) => route.fulfill({ json: { data: detail(detailOverrides), message: 'OK' } }))
  await page.route('**/api/v1/sessions/sab19/remind', (route) => route.fulfill({ json: { data: { sent: 2 }, message: 'OK' } }))
}

async function noOverflow(page: Page) {
  const hasHScroll = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
  expect(hasHScroll, 'tidak boleh ada scroll horizontal').toBe(false)
}

function shot(name: string): string {
  return test.info().outputPath(`${name}.png`)
}

for (const w of WIDTHS) {
  test.describe(`tata letak /sesi-latihan @ ${w.name}`, () => {
    test.use({ viewport: { width: w.width, height: w.height }, hasTouch: w.hasTouch, isMobile: w.isMobile })

    test(`header, strip, roster tampil (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/sesi-latihan?sesi=sab19')
      await expect(page.getByRole('heading', { name: 'Sesi latihan' })).toBeVisible()
      await expect(page.getByRole('article').getByText('BERLANGSUNG')).toBeVisible()
      await expect(page.getByText('Kirana Dewi')).toBeVisible()
      await noOverflow(page)
      await page.screenshot({ path: shot(`sl-page-${w.name}`), fullPage: true })
    })

    test(`sabotage: penilaian terkunci sebelum check-in (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/sesi-latihan?sesi=sab19')
      await page.getByRole('tab', { name: /Penilaian/ }).click()
      // Raka Pratama belum check-in: tidak boleh ada radiogroup nilai untuknya.
      const row = page.locator('.sl-row', { hasText: 'Raka Pratama' })
      await expect(row.getByText('Belum check-in · penilaian terkunci')).toBeVisible()
      await expect(row.getByRole('radiogroup')).toHaveCount(0)
      await noOverflow(page)
    })

    test(`sabotage: kirim laporan nonaktif sampai siap (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/sesi-latihan?sesi=sab19')
      const sendBtn = page.getByRole('button', { name: 'Kirim laporan sesi' })
      await expect(sendBtn).toBeVisible()
      await expect(sendBtn).toHaveAttribute('aria-disabled', 'true')
      await expect(sendBtn).toBeDisabled()
    })

    test(`sabotage: sesi terkirim >24 jam tampil terkunci (${w.name})`, async ({ page }) => {
      await mockBackend(page, { status: 'terkirim', is_locked: true, sent_at: '2026-12-17T12:00:00Z', editable_until: '2026-12-18T12:00:00Z', can_send: true, missing: [] })
      await page.goto('/sesi-latihan?sesi=sab19')
      await expect(page.getByText(/Sesi sudah dikunci/)).toBeVisible()
      await expect(page.getByRole('button', { name: 'Kirim laporan sesi' })).toHaveCount(0)
      await noOverflow(page)
    })

    test(`sabotage (B3/4): check-in belum dibuka tampil beda dari terkunci >24 jam, bukan pesan yang sama (${w.name})`, async ({ page }) => {
      // Backend: before opens_at, status stays 'terjadwal' and is_locked is
      // ALSO true (same flag the >24h lock uses) — the FE must not collapse
      // these into the same "Sesi sudah dikunci" banner.
      await mockBackend(page, {
        status: 'terjadwal',
        is_locked: true,
        can_send: false,
        editable_until: null,
        sent_at: null,
        opens_at: '2099-01-01T02:00:00Z', // far future: guaranteed still pre-window whenever this runs
        missing: ['Check-in dibuka pukul 09:00 WIB.'],
      })
      await page.goto('/sesi-latihan?sesi=sab19')
      await expect(page.getByText('Check-in dibuka pukul 09:00 WIB.')).toBeVisible()
      await expect(page.getByText(/Sesi sudah dikunci/)).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Check-in manual' })).toHaveCount(0)
      await noOverflow(page)
    })

    test(`sabotage: coach tidak bertugas tidak bisa mengubah (${w.name})`, async ({ page }) => {
      await mockBackend(page, { is_assigned: false, can_manage: false, coaches: [{ coach_profile_id: 'cp1', name: 'Dani', masuk_at: '2026-12-19T09:50:00', pulang_at: null, is_me: false }] })
      await page.goto('/sesi-latihan?sesi=sab19')
      await expect(page.locator('.sl-banner', { hasText: 'Anda tidak bertugas di sesi ini' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Check-in manual' })).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Kirim laporan sesi' })).toHaveCount(0)
      // Head Coach melihat lewat sessions.manage tanpa is_me: absen coach jadi daftar hanya-baca.
      await expect(page.getByText('Absen dibuka di lokasi', { exact: false })).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Absen masuk' })).toHaveCount(0)
      await expect(page.getByText('tampilan absen coach hanya baca')).toBeVisible()
      await noOverflow(page)
    })

    test(`target sentuh >=44px (${w.name})`, async ({ page }) => {
      test.skip(!w.hasTouch, 'hanya relevan di pointer:coarse')
      await mockBackend(page)
      await page.goto('/sesi-latihan?sesi=sab19')
      await expect(page.getByText('Kirana Dewi')).toBeVisible()
      const boxes = await page.locator('.sl-strip__item, .sl-step, .sl-mat__btn, .sl-actbtn').all()
      for (const b of boxes) {
        const box = await b.boundingBox()
        if (box) expect(box.height).toBeGreaterThanOrEqual(44)
      }
      // Grid nilai 1-5: harus sama-sama >=44px, bukan cuma tombol navigasi.
      await page.getByRole('tab', { name: /Penilaian/ }).click()
      const scoreBoxes = await page.locator('.sl-score').all()
      expect(scoreBoxes.length).toBeGreaterThan(0)
      for (const b of scoreBoxes) {
        const box = await b.boundingBox()
        if (box) {
          expect(box.width).toBeGreaterThanOrEqual(44)
          expect(box.height).toBeGreaterThanOrEqual(44)
        }
      }
      await noOverflow(page)
    })
  })

  test.describe(`tata letak /coach @ ${w.name}`, () => {
    test.use({ viewport: { width: w.width, height: w.height }, hasTouch: w.hasTouch, isMobile: w.isMobile })

    test(`dashboard coach tampil dengan absensi malam ini & lokasi latihan (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/coach')
      await expect(page.getByRole('heading', { name: 'Halo, Coach' })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Latihan bersama' })).toBeVisible()
      await expect(page.getByRole('link', { name: 'Mulai absensi ↗' })).toBeVisible()
      await expect(page.getByRole('link', { name: 'Rencana latihan' })).toBeVisible()
      // Tahap 2: "Kirim pengingat" and "Buat Sesi Latihan" are now built.
      await expect(page.getByRole('button', { name: 'Kirim pengingat' })).toBeVisible()
      await expect(page.getByRole('link', { name: /Buat Sesi Latihan/ })).toBeVisible()
      await expect(page.getByText(/tagihan|pembayaran|iuran/i)).toHaveCount(0)
      await expect(page.getByText('Belum tersedia — perlu asesmen ulang.')).toBeVisible()
      // "Atur penilaian" would be misleading next to "Belum tersedia": must not render.
      await expect(page.getByRole('link', { name: 'Atur penilaian' })).toHaveCount(0)
      // Item 5: health_letter ("surat sehat") no longer exists in design v8.
      await expect(page.getByText('SURAT SEHAT')).toHaveCount(0)
      // Item 2: roster table, at most 8 rows, status chips, family chips.
      await expect(page.getByRole('heading', { name: 'Absensi malam ini' })).toBeVisible()
      await expect(page.getByText('Kirana Dewi')).toBeVisible()
      await expect(page.getByText('Rayyan Hakim')).toBeVisible()
      await expect(page.getByText(/Lihat 3 atlet/)).toBeVisible()
      // Item 6: "Lokasi latihan" moved into the dashboard body (sidebar is shared across roles).
      await expect(page.getByRole('heading', { name: 'Lokasi latihan' })).toBeVisible()
      await expect(page.getByText('Lucky Square Lt. 5')).toBeVisible()
      // Sabotage (regresi): sesi hari ini juga harus muncul di kolom hari yang benar
      // di "Jadwal minggu ini", bukan cuma di kartu hero lewat today_session_id.
      // WIB, like the mock (TODAY_ISO): new Date().getDate() is the runner's day,
      // which differs from WIB between 00:00 and 07:00 WIB on a UTC runner.
      const todayNum = Number(TODAY_ISO.slice(8, 10))
      const todayCol = page.locator('.cd-day', { has: page.locator('.cd-mono.cd-day__num', { hasText: new RegExp(`^${todayNum}$`) }) })
      await expect(todayCol.getByText('Latihan bersama')).toBeVisible()
      // Sabotage (regresi): judul chip harus bisa wrap, bukan terpotong di
      // tepi kolom ("Latihan bersama" -> "bersama" kepotong di 1440).
      const chipOverflow = await page.locator('.cd-day__sess-title').evaluateAll((els) =>
        els.map((el) => ({ scrollWidth: el.scrollWidth, clientWidth: el.clientWidth })),
      )
      expect(chipOverflow.length).toBeGreaterThan(0)
      for (const { scrollWidth, clientWidth } of chipOverflow) {
        expect(scrollWidth).toBeLessThanOrEqual(clientWidth)
      }
      // Sabotage (regresi): kartu Kelas tidak ikut setinggi kartu Sesi hari ini
      // (ruang kosong di bawah tile). Tinggi kartu <= isi + padding.
      const classes = await page.locator('.cd-classes').evaluate((el) => {
        const list = el.querySelector('.cd-classes__list') as HTMLElement
        return { card: el.getBoundingClientRect().bottom, list: list.getBoundingClientRect().bottom }
      })
      expect(classes.card - classes.list).toBeLessThanOrEqual(60)
      await noOverflow(page)
      await page.screenshot({ path: shot(`cd-page-${w.name}`), fullPage: true })
    })

    test(`klik status atlet mengganti kehadiran lewat endpoint check-in nyata (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/coach')
      await expect(page.getByRole('heading', { name: 'Absensi malam ini' })).toBeVisible()
      const row = page.locator('.cd-roster__row', { hasText: 'Raka Pratama' })
      const chip = row.getByRole('button', { name: /Status Raka Pratama: belum/ })
      await chip.click()
      await expect(row.getByRole('button', { name: /Status Raka Pratama: hadir/ })).toBeVisible()
    })

    test(`sabotage: pengingat nonaktif ketika sesi sudah berlangsung (${w.name})`, async ({ page }) => {
      await mockBackend(page, {}, { started: true })
      await page.goto('/coach')
      await expect(page.getByRole('button', { name: 'Kirim pengingat' })).toBeDisabled()
    })
  })
}

test.describe('B1 — optimistic UI (deferred mock, rollback on error)', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('check-in shows HADIR before the server responds, then settles', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/sesi-latihan?sesi=sab19')
    let releaseResponse: (() => void) | null = null
    await page.route('**/api/v1/sessions/sab19/athletes/at2/checkin', async (route) => {
      await new Promise<void>((resolve) => { releaseResponse = resolve })
      await route.fulfill({ json: { data: detail({ athletes: detail().athletes.map((a) => (a.athlete_id === 'at2' ? { ...a, status: 'hadir', checked_in_at: '2026-12-19T10:05:00', checked_in_by_name: 'Coach Dani' } : a)) }), message: 'OK' } })
    })

    const row = page.locator('.sl-row', { hasText: 'Raka Pratama' })
    await row.getByRole('button', { name: 'Check-in manual' }).click()
    await page.getByRole('button', { name: 'Hadir' }).click()

    // Optimistic: the row already shows HADIR while the mocked request is
    // still deliberately held open (releaseResponse not called yet).
    await expect(row.getByText(/^HADIR/)).toBeVisible()

    releaseResponse!()
    await expect(row.getByText('CHECK-IN COACH DANI')).toBeVisible()
  })

  test('sabotage: rolls back to BELUM CHECK-IN on a 409 from the server', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/sesi-latihan?sesi=sab19')
    await page.route('**/api/v1/sessions/sab19/athletes/at2/checkin', async (route) => {
      await new Promise((r) => setTimeout(r, 150)) // small delay so the optimistic paint is observable before rollback
      await route.fulfill({ status: 409, json: { error: { code: 'SESSION_LOCKED', message: 'Sesi sudah dikunci.', details: [], request_id: 'r1' } } })
    })

    const row = page.locator('.sl-row', { hasText: 'Raka Pratama' })
    await row.getByRole('button', { name: 'Check-in manual' }).click()
    await page.getByRole('button', { name: 'Hadir' }).click()
    await expect(row.getByText(/^HADIR/)).toBeVisible() // optimistic, briefly
    await expect(row.getByText('BELUM CHECK-IN')).toBeVisible() // rolled back
    await expect(page.getByRole('alert')).toContainText('Sesi sudah dikunci')
  })
})

test.describe('B2 — rapid-tap safety (one in-flight request per athlete)', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('two fast clicks on Hadir send exactly one check-in request', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/sesi-latihan?sesi=sab19')
    let hits = 0
    await page.route('**/api/v1/sessions/sab19/athletes/at2/checkin', async (route) => {
      hits += 1
      await new Promise((r) => setTimeout(r, 200)) // hold it open long enough for a second tap to land first
      await route.fulfill({ json: { data: detail({ athletes: detail().athletes.map((a) => (a.athlete_id === 'at2' ? { ...a, status: 'hadir' } : a)) }), message: 'OK' } })
    })

    const row = page.locator('.sl-row', { hasText: 'Raka Pratama' })
    await row.getByRole('button', { name: 'Check-in manual' }).click()
    const hadirBtn = page.getByRole('button', { name: 'Hadir' })
    // A native double-click: Playwright checks actionability once, then
    // fires both down/up pairs back-to-back — the closest a real tap-tap
    // gets to landing before React applies the disabled attribute.
    await hadirBtn.dblclick()

    await expect(row.getByText(/^HADIR/)).toBeVisible()
    expect(hits).toBe(1)
  })

  test('the second tap is a no-op while the first is still in flight (button disabled)', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/sesi-latihan?sesi=sab19')
    await page.route('**/api/v1/sessions/sab19/athletes/at2/checkin', async (route) => {
      await new Promise((r) => setTimeout(r, 200))
      await route.fulfill({ json: { data: detail({ athletes: detail().athletes.map((a) => (a.athlete_id === 'at2' ? { ...a, status: 'hadir' } : a)) }), message: 'OK' } })
    })

    const row = page.locator('.sl-row', { hasText: 'Raka Pratama' })
    await row.getByRole('button', { name: 'Check-in manual' }).click()
    const hadirBtn = page.getByRole('button', { name: 'Hadir' })
    await hadirBtn.click()
    // The panel's own buttons disable immediately once pendingRows has the athlete.
    await expect(hadirBtn).toBeDisabled()
  })
})
