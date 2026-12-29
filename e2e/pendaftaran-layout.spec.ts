import { test, expect, type Page } from '@playwright/test'

/**
 * Tata letak halaman admin /pendaftaran (Tahap A, desain papan 5.2) —
 * API dipalsukan lewat page.route (CI tidak punya backend berjalan).
 * Diuji di 1440 (desktop), 820 (tablet, hasTouch) dan 390 (mobile,
 * isMobile): tidak ada teks terpotong/bertumpuk, tidak ada scroll
 * horizontal, dan target sentuh utama >=44px di pointer:coarse.
 */

const WIDTHS: Array<{ name: string; width: number; height: number; hasTouch: boolean; isMobile: boolean }> = [
  { name: '1440', width: 1440, height: 900, hasTouch: false, isMobile: false },
  { name: '820', width: 820, height: 1180, hasTouch: true, isMobile: false },
  { name: '390', width: 390, height: 844, hasTouch: true, isMobile: true },
]

const SLOTS = [
  { key: 'ps1:2026-12-26', program_slot_id: 'ps1', date: '2026-12-26', weekday: 5, start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5', level_name: null, capacity: 6, booked: 5, full: false, custom: false, trial_session_id: null },
  { key: 'ps1:2027-01-02', program_slot_id: 'ps1', date: '2027-01-02', weekday: 5, start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5', level_name: null, capacity: 6, booked: 6, full: true, custom: false, trial_session_id: null },
  { key: 'custom:ts9', program_slot_id: null, date: '2026-12-28', weekday: 1, start: '09:00:00', end: '10:30:00', venue: 'GOR Senayan', level_name: null, capacity: 4, booked: 0, full: false, custom: true, trial_session_id: 'ts9' },
]
const COACHES = [{ id: 'c1', name: 'Dani', specialization: 'Kelas Pemula', position: 'Coach' }]
const VENUES = [{ id: 'v1', name: 'Lucky Square Lt. 5' }, { id: 'v2', name: 'GOR Senayan' }]

const ATHLETES: Record<string, Record<string, unknown>> = {
  a1: {
    id: 'a1', reg_no: 'REG-2612-0051', name: 'Kirana Dewi', age: 7, age_category: 'Anak (7–9)',
    program: { id: 'p1', name: 'Reguler Weekend' }, parent_name: 'Rina Dewi', stage: 'baru', status: 'pending',
    submitted_at: '2026-12-17T03:00:00Z', waiting_days: 2, trial: null, decision_reason: null, former_member: false, report_published_at: null,
  },
  a2: {
    id: 'a2', reg_no: 'REG-2612-0052', name: 'Bima Santoso', age: 9, age_category: 'Anak (7–9)',
    program: { id: 'p1', name: 'Reguler Weekday' }, parent_name: 'Agus Santoso', stage: 'baru', status: 'pending',
    submitted_at: '2026-12-18T03:00:00Z', waiting_days: 8, trial: null, decision_reason: null, former_member: false, report_published_at: null,
  },
  a3: {
    id: 'a3', reg_no: 'REG-2612-0042', name: 'Nadia Putri', age: 13, age_category: 'Pra-remaja (10–12)',
    program: { id: 'p1', name: 'Reguler Weekend' }, parent_name: 'Sari Wulandari', stage: 'jadwal', status: 'trial',
    submitted_at: '2026-12-12T03:00:00Z', waiting_days: 7,
    trial: { date: '2026-12-12', start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5', contacted: false }, decision_reason: null, former_member: false, report_published_at: null,
  },
  a5: {
    id: 'a5', reg_no: 'REG-2612-0039', name: 'Dimas Arya', age: 11, age_category: 'Pra-remaja (10–12)',
    program: { id: 'p1', name: 'Reguler Weekend' }, parent_name: 'Hendra Arya', stage: 'asesmen', status: 'trial',
    submitted_at: '2026-12-08T03:00:00Z', waiting_days: 0,
    trial: { date: '2026-12-13', start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5' }, decision_reason: null, former_member: false, report_published_at: null,
  },
  a6: {
    id: 'a6', reg_no: 'REG-2612-0036', name: 'Salsa Nabila', age: 8, age_category: 'Anak (7–9)',
    program: { id: 'p1', name: 'Reguler Weekend' }, parent_name: 'Nabila Putri', stage: 'keputusan', status: 'trial',
    submitted_at: '2026-12-05T03:00:00Z', waiting_days: 14,
    trial: { date: '2026-12-13', start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5' }, decision_reason: null, former_member: true, report_published_at: null,
  },
  a9: {
    id: 'a9', reg_no: 'REG-2612-0041', name: 'Raka Pratama', age: 10, age_category: 'Anak (7–9)',
    program: { id: 'p1', name: 'Reguler Weekend' }, parent_name: 'Sari Wulandari', stage: 'selesai', status: 'accepted',
    submitted_at: '2026-12-01T03:00:00Z', waiting_days: 0, trial: null, decision_reason: null, former_member: false,
    // Tahap B terima: status cuma jadi 'accepted' lewat publish_report, jadi
    // kalau statusnya sudah accepted, report_published_at pasti sudah terisi.
    report_published_at: '2026-12-02T05:00:00Z',
  },
  a8: {
    id: 'a8', reg_no: 'REG-2611-0028', name: 'Fajar Hidayat', age: 12, age_category: 'Pra-remaja (10–12)',
    program: { id: 'p1', name: 'Fun Holiday' }, parent_name: 'Yuni Hidayat', stage: 'selesai', status: 'declined',
    submitted_at: '2026-11-20T03:00:00Z', waiting_days: 0, trial: null, decision_reason: 'Tidak hadir sesi coba 2 kali', former_member: false,
    // Tolak Tahap A (reject_registration): status langsung 'declined' tanpa
    // alur publish — report_published_at backend SELALU null di sini.
    report_published_at: null,
  },
  a11: {
    id: 'a11', reg_no: 'REG-2612-0044', name: 'Devi Lestari', age: 9, age_category: 'Anak (7–9)',
    program: { id: 'p1', name: 'Reguler Weekend' }, parent_name: 'Lestari Wati', stage: 'selesai', status: 'trial',
    submitted_at: '2026-12-10T03:00:00Z', waiting_days: 0, trial: null,
    // Keputusan terima SUDAH disimpan tapi laporan BELUM dipublikasikan:
    // decision_reason null (hanya tolak yang mengisi), status masih 'trial'.
    decision_reason: null, former_member: false, report_published_at: null,
  },
}

const MATERIALS = [
  { id: 'm1', name: 'Meluncur maju', hint: 'Posisi siap, dorongan kaki bergantian', tier: { id: 't0', name: 'Pemula', order: 0 }, subcategory: 'Teknik · Dorongan & meluncur', top: 'teknik', disciplines: [{ id: 'd1', name: 'Beginner' }] },
  { id: 'm2', name: 'T-stop', hint: 'Berhenti dengan satu kaki di belakang', tier: { id: 't0', name: 'Pemula', order: 0 }, subcategory: 'Teknik · Pengereman', top: 'teknik', disciplines: [{ id: 'd1', name: 'Beginner' }] },
  { id: 'm3', name: 'Crossover', hint: 'Crossover maju di tikungan', tier: { id: 't1', name: 'Menengah', order: 1 }, subcategory: 'Teknik · Belok & crossover', top: 'teknik', disciplines: [{ id: 'd2', name: 'Speed slalom' }] },
  { id: 'm4', name: 'Eagle', hint: 'Kaki terbuka, gerak menyamping', tier: { id: 't2', name: 'Mahir', order: 2 }, subcategory: 'Trik · Slalom cone', top: 'trik', disciplines: [{ id: 'd3', name: 'Classic slalom' }] },
]
const CLASS_LEVELS = [
  { id: 'l0', name: 'Swift', order: 0 },
  { id: 'l1', name: 'Canopus 1', order: 1 },
  { id: 'l2', name: 'Canopus 2', order: 2 },
  { id: 'l3', name: 'Canopus 3', order: 3 },
  { id: 'l4', name: 'Sirius', order: 4 },
]

const DETAIL: Record<string, Record<string, unknown>> = {
  a1: {
    id: 'a1', reg_no: 'REG-2612-0051', name: 'Kirana Dewi', birth_date: '2019-03-03', age: 7, age_category: 'Anak (7–9)', sex: 'P',
    program: { id: 'p1', name: 'Reguler Weekend', kind: 'weekend' }, experience: 'none', previous_club: null, gear: 'advice',
    health_condition: null, allergy: null, injury: null, emergency_same_as_account: true, emergency_name: null, emergency_phone: null,
    media_consent: false, submitted_at: '2026-12-17T03:00:00Z', waiting_days: 2, stage: 'baru', status: 'pending',
    parent: { name: 'Rina Dewi', relation: 'Ibu', phone: '0812 1111 2201', email: 'rina@test.com', kind: 'parent' },
    checks: { data: false, setuju: false, kontak: false, sehat: false }, trial: null, decision: null,
    family: { members: [{ user_id: 'owner-a1', name: 'Rina Dewi', relation: 'Ibu', email: 'rina@test.com', is_owner: true }], invitation: null },
    former_member: false, former_level: null, assessment: null, placement: null,
  },
  a3: {
    id: 'a3', reg_no: 'REG-2612-0042', name: 'Nadia Putri', birth_date: '2013-08-14', age: 13, age_category: 'Pra-remaja (10–12)', sex: 'P',
    program: { id: 'p1', name: 'Reguler Weekend', kind: 'weekend' }, experience: 'club', previous_club: 'Klub Roda Jaya', gear: 'complete',
    health_condition: null, allergy: null, injury: 'Keseleo pergelangan kaki, 2025', emergency_same_as_account: true, emergency_name: null, emergency_phone: null,
    media_consent: false, submitted_at: '2026-12-12T03:00:00Z', waiting_days: 7, stage: 'jadwal', status: 'trial',
    parent: { name: 'Sari Wulandari', relation: 'Ibu', phone: '0812 3456 7890', email: 'sari@test.com', kind: 'parent' },
    checks: { data: true, setuju: true, kontak: true, sehat: true },
    trial: { session_id: 'ts1', date: '2026-12-12', start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5', coach: { id: 'c1', name: 'Dani', specialization: 'Kelas Pemula' }, contacted: true, attended: null, absences: 0, scheduled_at: '2026-12-10T03:00:00Z' },
    decision: null,
    family: { members: [{ user_id: 'owner-a3', name: 'Sari Wulandari', relation: 'Ibu', email: 'sari@test.com', is_owner: true }], invitation: null },
    former_member: false, former_level: null, assessment: null, placement: null,
  },
  a5: {
    id: 'a5', reg_no: 'REG-2612-0039', name: 'Dimas Arya', birth_date: '2015-05-02', age: 11, age_category: 'Pra-remaja (10–12)', sex: 'L',
    program: { id: 'p1', name: 'Reguler Weekend', kind: 'weekend' }, experience: 'self_taught', previous_club: null, gear: 'complete',
    health_condition: null, allergy: null, injury: null, emergency_same_as_account: true, emergency_name: null, emergency_phone: null,
    media_consent: false, submitted_at: '2026-12-08T03:00:00Z', waiting_days: 0, stage: 'asesmen', status: 'trial',
    parent: { name: 'Hendra Arya', relation: 'Ayah', phone: '0821 4444 8821', email: 'hendra@test.com', kind: 'parent' },
    checks: { data: true, setuju: true, kontak: true, sehat: true },
    trial: { session_id: 'ts0', date: '2026-12-13', start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5', coach: { id: 'c1', name: 'Dani', specialization: 'Kelas Pemula' }, contacted: true, attended: true, absences: 0, scheduled_at: '2026-12-01T03:00:00Z' },
    decision: null,
    family: { members: [{ user_id: 'owner-a5', name: 'Hendra Arya', relation: 'Ayah', email: 'hendra@test.com', is_owner: true }], invitation: null },
    former_member: false, former_level: null, assessment: null, placement: null,
  },
  a6: {
    id: 'a6', reg_no: 'REG-2612-0036', name: 'Salsa Nabila', birth_date: '2018-10-11', age: 8, age_category: 'Anak (7–9)', sex: 'P',
    program: { id: 'p1', name: 'Reguler Weekend', kind: 'weekend' }, experience: 'none', previous_club: null, gear: 'skates_only',
    health_condition: null, allergy: null, injury: null, emergency_same_as_account: true, emergency_name: null, emergency_phone: null,
    media_consent: false, submitted_at: '2026-12-05T03:00:00Z', waiting_days: 14, stage: 'keputusan', status: 'trial',
    parent: { name: 'Nabila Putri', relation: 'Ibu', phone: '0838 5555 0911', email: 'nabila@test.com', kind: 'parent' },
    checks: { data: true, setuju: true, kontak: true, sehat: true },
    trial: { session_id: 'ts6', date: '2026-12-13', start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5', coach: { id: 'c1', name: 'Dani', specialization: 'Kelas Pemula' }, contacted: true, attended: true, absences: 0, scheduled_at: '2026-12-01T03:00:00Z' },
    decision: null,
    family: { members: [{ user_id: 'owner-a6', name: 'Nabila Putri', relation: 'Ibu', email: 'nabila@test.com', is_owner: true }], invitation: null },
    former_member: true, former_level: { id: 'l2', name: 'Canopus 2' },
    assessment: {
      coach_name: 'Dani', gear_safe: true, note: 'Berani dan fokus. Meluncur lurus sudah stabil, perlu latihan berbelok dan berhenti T-stop.',
      assessed_at: '2026-12-13T03:00:00Z', avg: 3.3, suggested_level: { id: 'l1', name: 'Canopus 1' },
      scores: [
        { material_id: 'm1', name: 'Meluncur maju', tier_name: 'Pemula', score: 4 },
        { material_id: 'm2', name: 'T-stop', tier_name: 'Pemula', score: 3 },
        { material_id: 'm3', name: 'Crossover', tier_name: 'Menengah', score: 3 },
      ],
    },
    placement: {
      decision: null, level: null, reason: null, note: null, first_session: null, class_schedule: null,
      report_published_at: null, report_called: false, level_change: null,
      options: [
        { level_id: 'l0', class_schedule: 'Sabtu & Minggu · 10.00–12.00', first_session: { date: '2027-01-09', start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5' } },
        { level_id: 'l1', class_schedule: 'Sabtu & Minggu · 10.00–14.00', first_session: { date: '2027-01-09', start: '10:00:00', end: '14:00:00', venue: 'Lucky Square Lt. 5' } },
        { level_id: 'l2', class_schedule: 'Sabtu & Minggu · 10.00–14.00', first_session: { date: '2027-01-09', start: '10:00:00', end: '14:00:00', venue: 'Lucky Square Lt. 5' } },
      ],
    },
  },
  a9: {
    id: 'a9', reg_no: 'REG-2612-0041', name: 'Raka Pratama', birth_date: '2016-05-02', age: 10, age_category: 'Anak (7–9)', sex: 'L',
    program: { id: 'p1', name: 'Reguler Weekend', kind: 'weekend' }, experience: 'none', previous_club: null, gear: 'advice',
    health_condition: 'Alergi kacang', allergy: 'Kacang', injury: null, emergency_same_as_account: true, emergency_name: null, emergency_phone: null,
    media_consent: false, submitted_at: '2026-12-01T03:00:00Z', waiting_days: 0, stage: 'selesai', status: 'accepted',
    parent: { name: 'Sari Wulandari', relation: 'Ibu', phone: '0812 3456 7890', email: 'sari@test.com', kind: 'parent' },
    checks: { data: true, setuju: true, kontak: true, sehat: true },
    trial: { session_id: 'ts9', date: '2026-12-02', start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5', coach: { id: 'c1', name: 'Dani', specialization: 'Kelas Pemula' }, contacted: true, attended: true, absences: 0, scheduled_at: '2026-11-28T03:00:00Z' },
    decision: null, former_member: false, former_level: null,
    assessment: {
      coach_name: 'Dani', gear_safe: true, note: 'Semangat tinggi. Mulai dari dasar: posisi badan, meluncur, dan cara jatuh yang aman.',
      assessed_at: '2026-12-02T03:00:00Z', avg: 1.8, suggested_level: { id: 'l0', name: 'Swift' },
      scores: [
        { material_id: 'm1', name: 'Meluncur maju', tier_name: 'Pemula', score: 2 },
        { material_id: 'm2', name: 'T-stop', tier_name: 'Pemula', score: 1 },
      ],
    },
    placement: {
      decision: 'terima', level: { id: 'l0', name: 'Swift' }, reason: null, note: null,
      first_session: { date: '2027-01-09', start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5' },
      class_schedule: 'Sabtu & Minggu · 10.00–12.00', report_published_at: null, report_called: false, level_change: null,
    },
    family: { members: [{ user_id: 'owner-a9', name: 'Sari Wulandari', relation: 'Ibu', email: 'sari@test.com', is_owner: true }], invitation: null },
  },
  a8: {
    id: 'a8', reg_no: 'REG-2611-0028', name: 'Fajar Hidayat', birth_date: '2014-02-15', age: 12, age_category: 'Pra-remaja (10–12)', sex: 'L',
    program: { id: 'p1', name: 'Fun Holiday', kind: 'holiday' }, experience: 'self_taught', previous_club: null, gear: 'complete',
    health_condition: null, allergy: null, injury: null, emergency_same_as_account: true, emergency_name: null, emergency_phone: null,
    media_consent: false, submitted_at: '2026-11-20T03:00:00Z', waiting_days: 0, stage: 'selesai', status: 'declined',
    parent: { name: 'Yuni Hidayat', relation: 'Ibu', phone: '0815 6666 3307', email: 'yuni@test.com', kind: 'parent' },
    checks: { data: true, setuju: true, kontak: true, sehat: true }, trial: null,
    decision: { reason: 'Tidak hadir sesi coba 2 kali', note: 'Silakan daftar lagi untuk periode berikutnya.', decided_at: '2026-11-25T03:00:00Z', decided_by_name: 'Admin' },
    family: { members: [{ user_id: 'owner-a8', name: 'Yuni Hidayat', relation: 'Ibu', email: 'yuni@test.com', is_owner: true }], invitation: null },
    former_member: false, former_level: null, assessment: null, placement: null,
  },
  a11: {
    // Owner review item 1: keputusan "terima" sudah disimpan (stage sudah
    // 'selesai'), tapi admin BELUM klik "Tampilkan di akun orang tua" —
    // status masih 'trial'. Pil header & list harus tetap "Diterima".
    id: 'a11', reg_no: 'REG-2612-0044', name: 'Devi Lestari', birth_date: '2017-02-02', age: 9, age_category: 'Anak (7–9)', sex: 'P',
    program: { id: 'p1', name: 'Reguler Weekend', kind: 'weekend' }, experience: 'none', previous_club: null, gear: 'advice',
    health_condition: null, allergy: null, injury: null, emergency_same_as_account: true, emergency_name: null, emergency_phone: null,
    media_consent: false, submitted_at: '2026-12-10T03:00:00Z', waiting_days: 0, stage: 'selesai', status: 'trial',
    parent: { name: 'Lestari Wati', relation: 'Ibu', phone: '0813 7777 1122', email: 'lestari@test.com', kind: 'parent' },
    checks: { data: true, setuju: true, kontak: true, sehat: true },
    trial: { session_id: 'ts11', date: '2026-12-11', start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5', coach: { id: 'c1', name: 'Dani', specialization: 'Kelas Pemula' }, contacted: true, attended: true, absences: 0, scheduled_at: '2026-12-05T03:00:00Z' },
    decision: null, former_member: false, former_level: null,
    assessment: {
      coach_name: 'Dani', gear_safe: true, note: 'Rapi dan percaya diri.', assessed_at: '2026-12-11T03:00:00Z', avg: 4, suggested_level: { id: 'l3', name: 'Canopus 3' },
      scores: [{ material_id: 'm1', name: 'Meluncur maju', tier_name: 'Pemula', score: 4 }],
    },
    placement: {
      decision: 'terima', level: { id: 'l3', name: 'Canopus 3' }, reason: null, note: null,
      first_session: { date: '2027-01-09', start: '10:00:00', end: '14:00:00', venue: 'Lucky Square Lt. 5' },
      class_schedule: 'Sabtu & Minggu · 10.00–14.00', report_published_at: null, report_called: false, level_change: null,
    },
    family: { members: [{ user_id: 'owner-a11', name: 'Lestari Wati', relation: 'Ibu', email: 'lestari@test.com', is_owner: true }], invitation: null },
  },
}

async function mockBackend(page: Page) {
  await page.route('**/api/v1/auth/refresh', (route) =>
    route.fulfill({ json: { data: { access_token: 'test-token' }, message: 'OK' } }),
  )
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({ json: { data: { id: 'u1', name: 'Admin', email: 'admin@test.com', status: 'active', roles: [{ slug: 'super-admin', name: 'Super Admin' }], permissions: ['registration.review'] }, message: 'OK' } }),
  )
  await page.route('**/api/v1/settings/public', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/menus/my-menu**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))
  await page.route('**/api/v1/notifications/unread-count', (route) => route.fulfill({ json: { data: { count: 0 }, message: 'OK' } }))
  await page.route('**/api/v1/notifications/**', (route) => route.fulfill({ json: { data: [], message: 'OK' } }))

  // Satu handler untuk GET list (path persis ".../registrations" atau
  // ".../registrations/") dan GET detail (".../registrations/<id>"), supaya
  // tidak ada ambiguitas glob antara keduanya. Didaftarkan LEBIH DULU supaya
  // trial-slots & coaches (lebih spesifik, didaftarkan sesudahnya) menang —
  // Playwright menjalankan handler yang didaftarkan TERAKHIR lebih dulu.
  await page.route('**/api/v1/admin/registrations/**', (route) => {
    const url = new URL(route.request().url())
    const rest = url.pathname.split('/admin/registrations')[1] ?? ''
    const id = rest.replace(/^\//, '').replace(/\/$/, '')
    if (!id) {
      const items = Object.values(ATHLETES)
      const counts = {
        semua: items.length,
        baru: items.filter((a) => a.stage === 'baru').length,
        jadwal: items.filter((a) => a.stage === 'jadwal').length,
        asesmen: items.filter((a) => a.stage === 'asesmen').length,
        keputusan: items.filter((a) => a.stage === 'keputusan').length,
        selesai: items.filter((a) => a.stage === 'selesai').length,
        baru_menunggu_2_hari: items.filter((a) => a.stage === 'baru' && (a.waiting_days as number) >= 2).length,
      }
      return route.fulfill({ json: { data: { items, counts, total: items.length, page: 1, per_page: 50 }, message: 'OK' } })
    }
    const detail = DETAIL[id]
    if (!detail) return route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND', message: 'Tidak ditemukan', details: [], request_id: 'x' } } })
    return route.fulfill({ json: { data: detail, message: 'OK' } })
  })
  await page.route('**/api/v1/admin/registrations/trial-slots**', (route) => route.fulfill({ json: { data: SLOTS, message: 'OK' } }))
  await page.route('**/api/v1/admin/registrations/coaches', (route) => route.fulfill({ json: { data: COACHES, message: 'OK' } }))
  await page.route('**/api/v1/admin/registrations/venues', (route) => route.fulfill({ json: { data: VENUES, message: 'OK' } }))
  await page.route('**/api/v1/admin/registrations/assessment-materials', (route) => route.fulfill({ json: { data: MATERIALS, message: 'OK' } }))
  await page.route('**/api/v1/admin/registrations/levels', (route) => route.fulfill({ json: { data: CLASS_LEVELS, message: 'OK' } }))
  await page.route('**/api/v1/admin/registrations/*/assessment', (route) => {
    if (route.request().method() !== 'PUT') return route.fallback()
    return route.fulfill({ json: { data: {}, message: 'Asesmen tersimpan' } })
  })
  await page.route('**/api/v1/admin/registrations/*/decision', (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    return route.fulfill({ json: { data: {}, message: 'Keputusan tersimpan' } })
  })
  await page.route('**/api/v1/admin/registrations/*/report', (route) => {
    const method = route.request().method()
    if (method !== 'POST' && method !== 'PATCH') return route.fallback()
    return route.fulfill({ json: { data: {}, message: 'OK' } })
  })
  await page.route('**/api/v1/admin/registrations/trial-sessions', (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    return route.fulfill({
      status: 201,
      json: {
        data: { key: 'custom:ts-new', program_slot_id: null, date: '2026-12-29', weekday: 2, start: '09:00:00', end: '10:00:00', venue: 'Lucky Square Lt. 5', level_name: null, capacity: 6, booked: 0, full: false, custom: true, trial_session_id: 'ts-new' },
        message: 'Slot khusus dibuat',
      },
    })
  })
  await page.route('**/api/v1/admin/registrations/trial-sessions/**', (route) => {
    if (route.request().method() !== 'DELETE') return route.fallback()
    return route.fulfill({ status: 204, body: '' })
  })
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

/**
 * Regresi integrasi (kolom detail sempit ~350px di backend sungguhan):
 * kelompok kontrol (.pa-slot-controls = stepper kapasitas + hapus)
 * HARUS selalu tinggal di DALAM kartu slotnya (.pa-slot-row) yang sama —
 * baik sebaris dengan teks (kartu lebar) maupun di bawah teks, rata
 * kanan (kartu sempit, lihat @container di pendaftaran.css) — tidak
 * pernah lepas ke luar kartu atau ke posisi acak di halaman.
 */
async function assertSlotControlsShareRow(page: Page) {
  const rows = page.locator('.pa-slot-row')
  const count = await rows.count()
  expect(count, 'tidak ada baris slot ditemukan').toBeGreaterThan(0)
  for (let i = 0; i < count; i++) {
    const row = rows.nth(i)
    const rowBox = await row.boundingBox()
    const labelBox = await row.locator('.pa-slot-label').boundingBox()
    const controlsBox = await row.locator('.pa-slot-controls').boundingBox()
    expect(rowBox, `slot[${i}]: kartu tidak punya bounding box`).not.toBeNull()
    expect(labelBox, `slot[${i}]: kartu tidak punya bounding box`).not.toBeNull()
    expect(controlsBox, `slot[${i}]: kelompok kontrol tidak punya bounding box`).not.toBeNull()
    if (!rowBox || !labelBox || !controlsBox) continue
    const tol = 2
    expect(controlsBox.x, `slot[${i}]: kontrol lepas ke kiri dari kartu`).toBeGreaterThanOrEqual(rowBox.x - tol)
    expect(controlsBox.x + controlsBox.width, `slot[${i}]: kontrol lepas ke kanan dari kartu`).toBeLessThanOrEqual(rowBox.x + rowBox.width + tol)
    expect(controlsBox.y, `slot[${i}]: kontrol lepas ke atas dari kartu`).toBeGreaterThanOrEqual(rowBox.y - tol)
    expect(controlsBox.y + controlsBox.height, `slot[${i}]: kontrol lepas ke bawah dari kartu`).toBeLessThanOrEqual(rowBox.y + rowBox.height + tol)

    const sameRow = controlsBox.y < labelBox.y + labelBox.height && controlsBox.y + controlsBox.height > labelBox.y
    if (!sameRow) {
      // Kartu sempit → kartu jadi kolom: kontrol harus di BAWAH teks,
      // rata KANAN dengan kartu (bukan rata kiri/di tengah).
      expect(controlsBox.y, `slot[${i}]: kontrol harus di BAWAH teks (kartu jadi kolom)`).toBeGreaterThanOrEqual(labelBox.y + labelBox.height - tol)
      expect(controlsBox.x + controlsBox.width, `slot[${i}]: kontrol harus rata kanan dengan kartu`).toBeGreaterThanOrEqual(rowBox.x + rowBox.width - 14)
    }
  }
}

/** (b) judul slot (tanggal · jam) harus satu baris, tidak pecah jadi 2. */
async function assertSlotTitlesOneLine(page: Page) {
  const titles = page.locator('.pa-slot-title')
  const count = await titles.count()
  expect(count, 'tidak ada judul slot ditemukan').toBeGreaterThan(0)
  for (let i = 0; i < count; i++) {
    const title = titles.nth(i)
    const box = await title.boundingBox()
    expect(box, `judul slot[${i}] tidak punya bounding box`).not.toBeNull()
    if (!box) continue
    const lineHeight = await title.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight))
    expect(box.height, `judul slot[${i}] tinggi ${box.height}px (line-height ${lineHeight}px) — berarti pecah ke 2 baris`).toBeLessThanOrEqual(lineHeight + 2)
  }
}

/**
 * Admin HARUS selalu bisa membaca tanggal & jam penuh — tidak boleh ada
 * ellipsis/pemotongan pada judul slot, di lebar manapun. Dicek dua arah:
 * (1) `scrollWidth <= clientWidth` (kontennya sendiri tidak terpotong
 * secara visual oleh overflow:hidden/ellipsis), dan (2) teksnya memang
 * memuat tanggal LENGKAP ("202" dari tahun 4 digit) dan rentang jam
 * dengan "·" sebagai pemisah — bukan cuma 1-2 huruf pertama yang tersisa.
 */
async function assertNoSlotTitleTruncation(page: Page) {
  const titles = page.locator('.pa-slot-title')
  const count = await titles.count()
  expect(count, 'tidak ada judul slot ditemukan').toBeGreaterThan(0)
  for (let i = 0; i < count; i++) {
    const title = titles.nth(i)
    const { scrollW, clientW, text } = await title.evaluate((el) => ({
      scrollW: el.scrollWidth,
      clientW: el.clientWidth,
      text: el.textContent ?? '',
    }))
    expect(scrollW, `judul slot[${i}] "${text}" terpotong (scrollWidth ${scrollW} > clientWidth ${clientW})`).toBeLessThanOrEqual(clientW + 1)
    expect(text, `judul slot[${i}] "${text}" harus memuat "·" sebagai pemisah tanggal/jam`).toContain('·')
    expect(text, `judul slot[${i}] "${text}" harus memuat tahun 4 digit penuh (tidak terpotong)`).toMatch(/20\d{2}/)
    expect(text, `judul slot[${i}] "${text}" harus memuat rentang jam dengan "–"`).toMatch(/\d{2}\.\d{2}\u2060?–\u2060?\d{2}\.\d{2}/)
    // A wrap may only fall after "·": the date and the time range each stay on one line.
    const tops = await title.evaluate((el) => {
      const node = el.firstChild
      const txt = node?.textContent ?? ''
      const top = (i: number) => {
        const r = document.createRange()
        r.setStart(node as Node, i)
        r.setEnd(node as Node, i + 1)
        return Math.round(r.getBoundingClientRect().top)
      }
      const dot = txt.indexOf('·')
      return { date: [top(0), top(dot - 2)], time: [top(dot + 2), top(txt.length - 1)] }
    })
    expect(tops.date[0], `judul slot[${i}] "${text}": tanggal terpecah baris`).toBe(tops.date[1])
    expect(tops.time[0], `judul slot[${i}] "${text}": jam terpecah baris`).toBe(tops.time[1])
  }
}

/** (c) ikon "+" dan teks "Tambah slot" harus sebaris (bukan ikon di atas teks). */
async function assertAddSlotButtonOneLine(page: Page) {
  const btn = page.getByRole('button', { name: /Tambah slot/ })
  const btnBox = await btn.boundingBox()
  const iconBox = await btn.locator('svg').boundingBox()
  expect(btnBox, 'tombol "+ Tambah slot" tidak punya bounding box').not.toBeNull()
  expect(iconBox, 'ikon "+" di tombol "+ Tambah slot" tidak punya bounding box').not.toBeNull()
  if (!btnBox || !iconBox) return
  const btnCenterY = btnBox.y + btnBox.height / 2
  const iconCenterY = iconBox.y + iconBox.height / 2
  expect(Math.abs(iconCenterY - btnCenterY), 'ikon "+" harus sebaris dengan teks tombol, bukan bertumpuk di atasnya').toBeLessThanOrEqual(6)
}

/**
 * Elemen (terutama kontrol interaktif) tidak boleh melewati tepi kanan
 * viewport — bukan cuma cek `document.scrollWidth` (itu bisa tetap sama
 * dengan clientWidth walau sebuah elemen sungguhan lewat tepi, SELAMA ada
 * nenek moyang dengan overflow-x:hidden yang diam-diam memotongnya, seperti
 * `.al-content` di AppLayout — elemen itu tetap ada di DOM dengan bounding
 * box di luar layar, jadi tidak bisa disentuh pengguna nyata).
 */
async function assertWithinViewport(page: Page, selectors: string[]) {
  const clientWidth = await page.evaluate(() => document.documentElement.clientWidth)
  for (const sel of selectors) {
    const locator = page.locator(sel)
    const count = await locator.count()
    expect(count, `${sel}: tidak ditemukan satupun`).toBeGreaterThan(0)
    for (let i = 0; i < count; i++) {
      const box = await locator.nth(i).boundingBox()
      expect(box, `${sel}[${i}] harus punya bounding box`).not.toBeNull()
      if (box) expect(box.x + box.width, `${sel}[${i}] melewati tepi kanan layar (kemungkinan terpotong diam-diam oleh overflow-x:hidden)`).toBeLessThanOrEqual(clientWidth + 1)
    }
  }
}

for (const w of WIDTHS) {
  test.describe(`tata letak /pendaftaran @ ${w.name}`, () => {
    test.use({ viewport: { width: w.width, height: w.height }, hasTouch: w.hasTouch, isMobile: w.isMobile })

    test(`tahap baru (${w.name}): tidak ada scroll horizontal, kartu rapi`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/pendaftaran?id=a1')
      await expect(page.getByRole('heading', { name: 'Kirana Dewi' })).toBeVisible()
      await expect(page.getByText('1 · Cek data pendaftaran')).toBeVisible()
      await noOverflow(page)
    })

    test(`slot khusus & form "+ Tambah slot" (${w.name}): tampil rapi, tidak ada scroll horizontal`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/pendaftaran?id=a1')
      await expect(page.getByRole('heading', { name: 'Kirana Dewi' })).toBeVisible()
      // Slot khusus pre-existing (dari mock) tampil dengan pill & tombol hapus (booked = 0).
      await expect(page.getByText('SLOT KHUSUS')).toBeVisible()
      await expect(page.getByRole('button', { name: /Hapus slot khusus/ })).toBeVisible()
      await noOverflow(page)

      // Buka form "+ Tambah slot".
      await page.getByRole('button', { name: /Tambah slot/ }).click()
      await expect(page.getByLabel('Tanggal')).toBeVisible()
      await expect(page.getByLabel('Jam mulai')).toBeVisible()
      await expect(page.getByLabel('Jam selesai')).toBeVisible()
      await expect(page.getByLabel('Tempat')).toBeVisible()
      await expect(page.getByLabel('Kapasitas', { exact: true })).toBeVisible()
      await noOverflow(page)

      // Simpan slot baru end-to-end (mock POST /trial-sessions) — flash & pill baru tampil.
      // Tanggal besok (WIB) — tanggal tetap seperti '2026-12-29' kedaluwarsa
      // begitu hari itu tiba/lewat (validasi: hari ini..+90 hari, jam > sekarang).
      const tomorrowWIB = new Date(Date.now() + 7 * 3600_000 + 24 * 3600_000).toISOString().slice(0, 10)
      await page.getByLabel('Tanggal').fill(tomorrowWIB)
      await page.getByLabel('Jam mulai').fill('09:00')
      await page.getByLabel('Jam selesai').fill('10:00')
      await page.getByLabel('Tempat').selectOption('v1')
      await page.getByRole('button', { name: 'Simpan slot' }).click()
      await expect(page.getByRole('status')).toHaveText('Slot khusus dibuat.')
      await expect(page.getByLabel('Tempat')).not.toBeVisible()
      await noOverflow(page)
    })

    test(`slot: kelompok kontrol tidak lepas dari kartu, judul lengkap & sebaris, "+ Tambah slot" sebaris (${w.name})`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/pendaftaran?id=a1')
      await expect(page.getByRole('heading', { name: 'Kirana Dewi' })).toBeVisible()
      await expect(page.getByText('SLOT KHUSUS')).toBeVisible()
      // Tata letak NYATA (tanpa lebar paksaan) — kartu "2 · Jadwalkan sesi
      // coba" bisa jadi sempit secara alami di 1440/820 (berbagi baris
      // dengan kartu "1 · Cek data" dan kolom daftar di kiri), dan di 390
      // selalu satu kolom. Container query pada .pa-slot-item harus
      // menyesuaikan diri ke lebar KARTU itu sendiri, bukan viewport.
      await noOverflow(page)
      await assertWithinViewport(page, ['.pa-slot-label', '.pa-slot-controls', '.pa-slot-delete', '.pa-pill-custom'])
      await assertSlotControlsShareRow(page)
      await assertNoSlotTitleTruncation(page)
      if (w.width >= 820) await assertSlotTitlesOneLine(page)
      await assertAddSlotButtonOneLine(page)
    })

    test(`tahap jadwal (${w.name}): kartu jadwal & kehadiran tanpa tumpang tindih`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/pendaftaran?id=a3')
      await expect(page.getByRole('heading', { name: 'Nadia Putri' })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Sesi coba terjadwal' })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Kehadiran sesi coba' })).toBeVisible()
      await noOverflow(page)
    })

    test(`tahap asesmen (${w.name}): form penilaian trik tampil`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/pendaftaran?id=a5')
      await expect(page.getByRole('heading', { name: 'Dimas Arya' })).toBeVisible()
      await expect(page.getByText('3 · Asesmen murid')).toBeVisible()
      await noOverflow(page)
    })

    test(`tahap selesai/ditolak (${w.name}): laporan penolakan tampil`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/pendaftaran?id=a8')
      await expect(page.getByText('Laporan hasil sesi coba')).toBeVisible()
      await expect(page.getByText('Tidak hadir sesi coba 2 kali')).toBeVisible()
      await noOverflow(page)
    })

    test(`target sentuh >=44px pada SEMUA kontrol interaktif (${w.name})`, async ({ page }) => {
      test.skip(!w.hasTouch, 'hanya relevan di pointer:coarse')
      await mockBackend(page)

      // Tahap baru: tab daftar, baris centang (checkbox), kartu slot (radio),
      // tombol kapasitas -/+, select coach, dan tombol aksi utama.
      await page.goto('/pendaftaran?id=a1')
      await expect(page.getByRole('heading', { name: 'Kirana Dewi' })).toBeVisible()
      await assertTouchTargets(page, [
        '.pa-tab',
        '.pa-search',
        '.pa-check-row',
        '.pa-capacity-btn',
        '.pa-slot-label',
        '.pa-slot-delete',
        'select.pa-fld',
        'button.pa-btn',
        'button.pa-btn2',
      ])

      // Form "+ Tambah slot" terbuka: field & tombolnya juga harus >=44px.
      await page.getByRole('button', { name: /Tambah slot/ }).click()
      await expect(page.getByLabel('Tempat')).toBeVisible()
      await assertTouchTargets(page, ['input.pa-fld', 'select.pa-fld', 'button.pa-btn', 'button.pa-btn2'])

      // Tahap jadwal: baris centang "sudah dihubungi" + tombol kehadiran/tolak.
      await page.goto('/pendaftaran?id=a3')
      await expect(page.getByRole('heading', { name: 'Nadia Putri' })).toBeVisible()
      await assertTouchTargets(page, ['.pa-check-row', 'button.pa-btn', 'button.pa-btn2'])

      // Tahap asesmen: radio skor 1-5 di rubrik (dirender begitu trik dipilih).
      await page.goto('/pendaftaran?id=a5')
      await expect(page.getByText('3 · Asesmen murid')).toBeVisible()
      await page.getByRole('checkbox', { name: /Meluncur maju/ }).click()
      await assertTouchTargets(page, ['.pa-score-btn'])
    })

    test(`Tahap B step 3 (${w.name}): rubrik 1 baris di dalam kartu, skor sebaris`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/pendaftaran?id=a5')
      await expect(page.getByText('3 · Asesmen murid')).toBeVisible()
      await page.getByRole('checkbox', { name: /Meluncur maju/ }).click()
      const row = page.locator('.pa-card').getByText('Meluncur maju').locator('xpath=ancestor::div[contains(@style,"border-bottom")][1]')
      await expect(row).toBeVisible()
      const radiogroup = row.getByRole('radiogroup')
      await expect(radiogroup).toBeVisible()
      const rowBox = await row.boundingBox()
      const radioBox = await radiogroup.boundingBox()
      expect(rowBox).not.toBeNull()
      expect(radioBox).not.toBeNull()
      if (rowBox && radioBox) {
        // Radiogroup harus tetap di dalam baris kartunya (tidak lepas ke luar).
        expect(radioBox.y).toBeGreaterThanOrEqual(rowBox.y - 2)
        expect(radioBox.y + radioBox.height).toBeLessThanOrEqual(rowBox.y + rowBox.height + 2)
      }
      await noOverflow(page)
    })

    test(`Tahap B step 4 (${w.name}): hasil asesmen (score bars) + penempatan & keputusan tampil`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/pendaftaran?id=a6')
      await expect(page.getByText('Hasil asesmen')).toBeVisible()
      await expect(page.getByText('4 · Penempatan & keputusan')).toBeVisible()
      await expect(page.getByText('Level terakhir:')).toBeVisible()
      // Owner review: Counts.keputusan sekarang dikirim backend — KPI & tab
      // "Keputusan" harus menampilkan 1 (hanya a6 berstage 'keputusan').
      await expect(page.getByRole('button', { name: /Keputusan/ }).first().getByText('1', { exact: true })).toBeVisible()
      await noOverflow(page)
    })

    test(`Review BLOCKING (${w.name}): "Ubah asesmen" buka ulang form step 3, "Batal" kembali tanpa kirim`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/pendaftaran?id=a6')
      await expect(page.getByText('Hasil asesmen')).toBeVisible()
      await page.getByRole('button', { name: 'Ubah asesmen' }).click()
      await expect(page.getByText('3 · Ubah asesmen')).toBeVisible()
      await expect(page.getByRole('checkbox', { name: /Meluncur maju/ })).toBeChecked()
      await noOverflow(page)
      await page.getByRole('button', { name: 'Batal' }).click()
      await expect(page.getByText('Hasil asesmen')).toBeVisible()
      await expect(page.getByText('4 · Penempatan & keputusan')).toBeVisible()
    })

    test(`Tahap B step 4 terima (${w.name}): pilih level, Terima, tombol & helper text`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/pendaftaran?id=a6')
      await expect(page.getByText('Hasil asesmen')).toBeVisible()
      await page.getByRole('radio', { name: /Canopus 2/ }).click()
      await page.getByRole('radio', { name: 'Terima' }).click()
      await expect(page.getByRole('button', { name: 'Simpan keputusan · terima di Canopus 2' })).toBeVisible()
      await noOverflow(page)
    })

    test(`Tahap B step 4 tolak (${w.name}): pilih Tolak, alasan wajib, saran untuk orang tua`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/pendaftaran?id=a6')
      await expect(page.getByText('Hasil asesmen')).toBeVisible()
      await page.getByRole('radio', { name: 'Tolak' }).click()
      await expect(page.getByLabel('Alasan')).toBeVisible()
      await expect(page.getByLabel('Saran untuk orang tua')).toBeVisible()
      await page.getByRole('button', { name: 'Simpan keputusan · tolak' }).click()
      await expect(page.getByText('Pilih alasan penolakan.')).toBeVisible()
      await noOverflow(page)
    })

    test(`Tahap B step 5 (${w.name}): laporan diterima menampilkan level & tombol kirim laporan`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/pendaftaran?id=a9')
      await expect(page.getByText('DITERIMA', { exact: true })).toBeVisible()
      await expect(page.getByText('Swift').first()).toBeVisible()
      await expect(page.getByRole('button', { name: 'Tampilkan di akun orang tua' })).toBeVisible()
      await noOverflow(page)
    })

    test(`Owner review item 1 (${w.name}): pil header & list "Diterima" setelah keputusan terima, SEBELUM publish`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/pendaftaran?id=a11')
      // Pil header (kanan atas kartu detail) — ini yang dilaporkan salah jadi "Ditolak".
      await expect(page.getByText('Diterima · Canopus 3')).toBeVisible()
      // Pil yang sama di kartu daftar/list (tanpa level, lihat model.ts pillOf).
      await expect(page.getByText('Diterima', { exact: true }).first()).toBeVisible()
      await noOverflow(page)
    })

    test(`Owner review item 2 (${w.name}): label kartu tahap & "N laporan belum dikirim" sesuai desain`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/pendaftaran')
      // Label yang sama juga muncul sebagai pil di daftar; cek di kartu tahap saja.
      const kartu = page.getByRole('region', { name: 'Ringkasan' })
      await expect(kartu.getByText('Menunggu asesmen')).toBeVisible()
      await expect(kartu.getByText('Siap diputuskan')).toBeVisible()
      // a11 (Diterima, keputusan tersimpan tapi laporan belum dipublikasikan)
      // satu-satunya yang BELUM terkirim — a9 sudah publish, a8 tolak Tahap A
      // (reject_registration) dianggap langsung terkirim (lihat reportSent()).
      await expect(page.getByText('1 laporan belum dikirim')).toBeVisible()
      await noOverflow(page)
    })

    test(`Owner review item 5 (${w.name}): kartu '02' pakai "{n} belum dihubungi" dari trial.contacted`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/pendaftaran')
      // Hanya a3 berstage 'jadwal', trial.contacted: false → "1 belum dihubungi".
      await expect(page.getByText('1 belum dihubungi')).toBeVisible()
      await noOverflow(page)
    })

    test(`Owner review item 3 (${w.name}): status orang tua Tahap B pakai teks desain 2.2`, async ({ page }) => {
      await mockBackend(page)
      await page.route('**/api/v1/registration/me', (route) =>
        route.fulfill({
          json: {
            data: {
              kind: 'parent', name: 'Sari Wulandari', email: 'sari@test.com', phone: '0812', relation: 'Ibu', email_verified: true,
              athletes: [{
                id: 'a9', name: 'Raka Pratama', birth_date: '2016-05-02', sex: 'L', experience: 'none', previous_club: null, gear: 'advice',
                health_condition: null, allergy: 'Kacang', injury: null, emergency_same_as_account: true, emergency_name: null, emergency_phone: null,
                program_id: 'p1', is_self: false, age: 10, age_category: 'Anak', program_name: 'Reguler Weekend', status: 'accepted',
                reg_no: 'REG-2612-0041', submitted_at: '2026-12-01T03:00:00Z', media_consent: false, trial: null, decision: null,
                former_member: false, former_level_id: null,
                report: {
                  result: 'diterima', level: 'Swift', program: 'Reguler Weekend',
                  first_session: { date: '2027-01-09', start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5' },
                  coach_name: 'Dani', scores: [], note: null, reason: null, advice: null,
                },
              }],
            },
            message: 'OK',
          },
        }),
      )
      await page.goto('/daftar')
      await expect(page.getByText('Diterima · level awal Swift')).toBeVisible()
      await expect(page.getByText(/Selamat, Raka diterima di Allstar/)).toBeVisible()
      await expect(page.getByText(/Admin akan mengabari lewat email/)).not.toBeVisible()
      await noOverflow(page)
    })

    test(`Owner review item 4 (${w.name}): jadwal kelas & latihan pertama ikut level yang dipilih`, async ({ page }) => {
      await mockBackend(page)
      await page.goto('/pendaftaran?id=a6')
      await expect(page.getByText('Hasil asesmen')).toBeVisible()
      // Default (SARAN = Canopus 1, l1).
      await expect(page.getByText('Sabtu & Minggu · 10.00–14.00')).toBeVisible()
      await page.getByRole('radio', { name: /^Swift/ }).click()
      await expect(page.getByText('Sabtu & Minggu · 10.00–12.00')).toBeVisible()
      await expect(page.getByText('Sabtu, 9 Januari 2027 · 10.00–12.00 · Lucky Square Lt. 5')).toBeVisible()
      await noOverflow(page)
    })
  })
}
