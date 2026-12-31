// Logika murni halaman Proses pendaftaran (Tahap A) — dipisah dari UI supaya
// mudah diuji tanpa render. Nama hari/bulan & format tanggal mengikuti pola
// src/pages/studio/model.ts.

import type { FirstSession, LevelRef, PlacementOption, RegistrationDetail, RegistrationListItem, Stage, StageFilter } from './types'

const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]
const DAY_LONG = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const DAY_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']

function parseDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** "Sabtu, 19 Desember 2026" */
export function dateLong(iso: string): string {
  const d = parseDate(iso)
  return `${DAY_LONG[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

/** "Sab, 19 Des 2026" — dipakai di kartu slot & ringkasan singkat. */
export function dateShort(iso: string): string {
  const d = parseDate(iso)
  return `${DAY_SHORT[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`
}

/** "10.00–12.00" dari "10:00:00"/"10:00". */
export function hm(t: string): string {
  return t.slice(0, 5).replace(':', '.')
}

export function timeRange(start: string, end: string): string {
  return `${hm(start)}–${hm(end)}`
}

/**
 * "Kam,\u00A024\u00A0Des\u00A02026 · 16.00–18.00" — judul kartu slot. Spasi
 * di dalam tanggal (dan di antara jam, kalaupun ada) diganti spasi
 * tak-putus (\u00A0) supaya satu-satunya titik potong baris yang
 * mungkin adalah spasi BIASA setelah "·" — tanggal & jam sendiri tidak
 * pernah pecah di tengah. Dipakai di kartu slot (lihat pa-slot-title):
 * admin harus selalu bisa membaca tanggal & jam penuh, tidak boleh ada
 * ellipsis sama sekali pada teks ini.
 */
export function slotTitle(date: string, start: string, end: string): string {
  const d = dateShort(date).replace(/ /g, '\u00A0')
  // Word joiners round the en dash: browsers may break after "–", splitting
  // "16.00–" from "18.00" on a phone. The only break left is after "·".
  const t = timeRange(start, end).replace(/ /g, '\u00A0').replace('–', '\u2060–\u2060')
  return `${d} · ${t}`
}

export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

/**
 * Formatter laporan "Latihan pertama" — SATU fungsi dipakai admin (kartu
 * Penempatan & keputusan, Laporan) dan akun orang tua (status anak), supaya
 * keduanya selalu identik. "Sabtu, 9 Januari 2027 · 10.00–12.00 · Lucky
 * Square Lt. 5"; tempat dihilangkan bila null; null → "Dijadwalkan admin".
 */
export function formatFirstSession(fs: FirstSession | null): string {
  if (!fs) return 'Dijadwalkan admin'
  const base = `${dateLong(fs.date)} · ${timeRange(fs.start, fs.end)}`
  return fs.venue ? `${base} · ${fs.venue}` : base
}

/** Preview jadwal kelas & latihan pertama untuk level TERTENTU, live
 * mengikuti radiogroup "Level awal" di step 4 (desain §schedOf/firstOf) —
 * sebelum keputusan disimpan. `null`/tidak ketemu → fallback di pemanggil. */
export function optionFor(options: PlacementOption[], levelId: string | null): PlacementOption | null {
  if (!levelId) return null
  return options.find((o) => o.level_id === levelId) ?? null
}

export const STAGE_PILL: Record<Stage, [string, string, string]> = {
  baru: ['Perlu dijadwalkan', '#fdf3e2', '#7a5a12'],
  jadwal: ['Sesi coba terjadwal', '#eaf1f7', '#2f5370'],
  asesmen: ['Menunggu asesmen', '#f3eefc', '#5b3f8c'],
  keputusan: ['Siap diputuskan', '#fbeae5', '#b53a22'],
  selesai: ['Ditolak', '#efefef', '#4a4c4e'],
}

/** Review item 4: `AdminRegistrationItem` (list, lihat registration.py
 * ~L263) TIDAK membawa `placement.decision` ATAU nama level — hanya
 * `status`+`decision_reason`. Tebak terima/tolak dari situ secara EKSPLISIT
 * di sini (bukan tersebar jadi logika tersirat di `pillOf`): tolak Tahap B
 * selalu mengisi `decision_reason`, terima selalu mengosongkannya; Tahap-A
 * reject langsung `status==='declined'` tanpa melalui keputusan Tahap B,
 * jadi tetap jatuh ke tolak. Rapuh bila ada status baru di masa depan —
 * tapi tidak ada field lain yang lebih andal tanpa backend menambah
 * `decision`/`level` ke item list (lihat laporan review LOW #4). */
export function guessDecidedTerimaFromListStatus(status: string, decisionReason: string | null | undefined): boolean {
  // Kontrak Kelas+Anggota §1: status `accepted` tidak dipakai lagi untuk
  // keputusan baru (langsung `active`); `accepted` tetap dikenali untuk
  // baris lama yang belum (atau tidak perlu) dimigrasikan.
  return status === 'accepted' || status === 'active' || (status === 'trial' && !decisionReason)
}

/** Pil daftar/detail untuk tahap 'selesai'. Ikuti `placement.decision` bila
 * tersedia (detail) — INI yang benar, bukan `status`, karena `status` baru
 * berubah ('accepted'/'declined') saat laporan DIPUBLIKASIKAN, sedangkan
 * keputusan sudah tersimpan lebih dulu (stage sudah 'selesai', status masih
 * 'trial'). Di daftar (list, tanpa `placement`) pakai
 * `guessDecidedTerimaFromListStatus()` — dan karena list TIDAK membawa nama
 * level, pil di list untuk "terima" selalu tampil "Diterima" polos (tanpa
 * `· {level}`), beda dari detail yang punya `placement.level`. */
export function pillOf(item: {
  stage: Stage
  status: string
  decision_reason?: string | null
  placement?: { decision: 'terima' | 'tolak' | null; level?: LevelRef | null } | null
}): [string, string, string] {
  if (item.stage !== 'selesai') return STAGE_PILL[item.stage]
  const decidedTerima = item.placement
    ? item.placement.decision === 'terima'
    : guessDecidedTerimaFromListStatus(item.status, item.decision_reason)
  if (!decidedTerima) return ['Ditolak', '#efefef', '#4a4c4e']
  const levelName = item.placement?.decision === 'terima' ? item.placement.level?.name : undefined
  return [`Diterima${levelName ? ` · ${levelName}` : ''}`, '#e8f4ed', '#1f6b47']
}

export const STAGE_ORDER: Stage[] = ['baru', 'jadwal', 'asesmen', 'keputusan', 'selesai']

export type StepState = 'done' | 'now' | 'pending'

/**
 * Status tiap langkah stepper 5-tahap (Cek data…Laporan) untuk satu
 * pendaftar. Untuk tahap 'selesai' langkah 1 dianggap selesai dicek (admin
 * melihat data sebelum menolak), tapi 02 Sesi coba/03 Asesmen hanya ditandai
 * selesai bila benar-benar terjadi — tolak dari 'baru' melewati keduanya,
 * jadi tampil abu-abu, bukan hijau. 04 Penempatan selalu selesai di
 * 'selesai' (keputusan sudah tersimpan untuk sampai ke tahap ini). 05
 * Laporan ditandai selesai hanya setelah dipublikasikan (`placement.
 * report_published_at`); sebelum itu dia tahap "now" supaya admin tahu
 * masih perlu mengirim laporan.
 */
export function stepState(
  detail: Pick<RegistrationDetail, 'stage' | 'trial' | 'decision'> & { placement?: RegistrationDetail['placement'] },
  i: number,
): StepState {
  if (detail.stage === 'selesai') {
    const trialHappened = detail.trial !== null
    const assessed = detail.trial?.attended === true
    // Tahap-A reject (kontrak `decision` lama, tanpa `placement`) dianggap
    // sudah terkirim (perilaku lama, tidak berubah). Tahap B: terkirim hanya
    // setelah `placement.report_published_at` terisi.
    const reported = Boolean(detail.placement?.report_published_at) || Boolean(detail.decision)
    const doneMap = [true, trialHappened, assessed, true, reported]
    if (doneMap[i]) return 'done'
    return i === 4 ? 'now' : 'pending'
  }
  const si = STAGE_ORDER.indexOf(detail.stage)
  if (i === si || (detail.stage === 'baru' && i === 1)) return 'now'
  if (i < si) return 'done'
  return 'pending'
}

export const TABS: Array<[StageFilter, string]> = [
  ['semua', 'Semua'],
  ['baru', 'Perlu dijadwalkan'],
  ['jadwal', 'Sesi coba'],
  ['asesmen', 'Asesmen'],
  ['keputusan', 'Keputusan'],
  ['selesai', 'Selesai'],
]

/** Sudah terkirim ke orang tua? DUA jalur: (1) `report_published_at` terisi
 * (alur Tahap B publish_report), atau (2) status sudah 'declined' tanpa itu
 * — itu tolak Tahap-A (`reject_registration`) yang TIDAK pernah melalui
 * publish, jadi `report_published_at` backend akan selalu null untuknya. */
export function reportSent(item: { status: string; report_published_at?: string | null }): boolean {
  return Boolean(item.report_published_at) || item.status === 'declined'
}

/** Teks & warna "Menunggu N hari" (merah bila ≥7); selesai → status laporan. */
export function waitLabel(
  item: Pick<RegistrationListItem, 'stage' | 'waiting_days' | 'status'> & { report_published_at?: string | null },
): { text: string; color: string } {
  if (item.stage === 'selesai') {
    const published = reportSent(item)
    return published ? { text: 'Laporan terkirim', color: '#6c6e70' } : { text: 'Laporan belum dikirim', color: '#96731a' }
  }
  const red = item.waiting_days >= 7
  return { text: `Menunggu ${item.waiting_days} hari`, color: red ? '#c0402a' : '#6c6e70' }
}

export function metaLine(item: Pick<RegistrationListItem, 'age' | 'program' | 'parent_name'>): string {
  return `${item.age} th · ${item.program.name} · ${item.parent_name}`
}

/** Apakah tanggal sesi (WIB, YYYY-MM-DD) sudah tiba atau lewat terhadap "hari ini". */
export function dateReached(dateIso: string, today = new Date()): boolean {
  const d = parseDate(dateIso)
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  return d.getTime() <= t.getTime()
}

export const REQUIRED_CHECKS: Array<[keyof import('./types').ReviewChecks, string]> = [
  ['data', 'Data anak dan orang tua lengkap'],
  ['setuju', 'Tiga persetujuan wajib sudah dicentang'],
  ['kontak', 'Nomor handphone orang tua bisa dihubungi'],
  ['sehat', 'Catatan kesehatan sudah dibaca'],
]

function jakartaYMD(d: Date): { y: number; m: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d)
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value)
  return { y: get('year'), m: get('month'), day: get('day') }
}

/** "SABTU, 19 DES 2026" — tanggal hari ini di zona klub (WIB), seperti desain. */
export function todayLabelWIB(d = new Date()): string {
  const { y, m, day } = jakartaYMD(d)
  const local = new Date(y, m - 1, day)
  return `${DAY_LONG[local.getDay()].toUpperCase()}, ${day} ${MONTHS[m - 1].slice(0, 3).toUpperCase()} ${y}`
}

/** "2026-12-19" — tanggal hari ini WIB sebagai ISO (untuk input type=date min/validasi). */
export function todayISOWIB(d = new Date()): string {
  const { y, m, day } = jakartaYMD(d)
  return `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** Tanggal maksimum (hari ini WIB + `days` hari) sebagai ISO. */
export function maxDateISOWIB(d = new Date(), days = 90): string {
  const { y, m, day } = jakartaYMD(d)
  const dt = new Date(Date.UTC(y, m - 1, day))
  dt.setUTCDate(dt.getUTCDate() + days)
  return dt.toISOString().slice(0, 10)
}

/** "14:05" — jam sekarang WIB (untuk validasi "hari ini, jam mulai > sekarang"). */
export function nowHMWIB(d = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00'
  return `${get('hour')}:${get('minute')}`
}

export interface SlotFormValues {
  date: string
  start: string
  end: string
  venueId: string
  capacity: number
}

export type SlotFormErrors = Partial<Record<'date' | 'start' | 'end' | 'venueId' | 'capacity', string>>

/**
 * Validasi klien untuk form "+ Tambah slot", mencerminkan aturan server
 * (lihat pendaftaran-slot-khusus.md): tanggal hari ini..+90 hari WIB, jam
 * selesai > jam mulai, dan bila tanggal = hari ini maka jam mulai harus
 * lebih besar dari jam sekarang WIB. Urutan kunci menentukan field mana
 * yang mendapat fokus duluan saat ada beberapa error (lihat `firstErrorKey`).
 */
export function validateSlotForm(values: SlotFormValues, now = new Date()): SlotFormErrors {
  const errors: SlotFormErrors = {}
  const today = todayISOWIB(now)
  const max = maxDateISOWIB(now)

  if (!values.date) {
    errors.date = 'Pilih tanggal sesi.'
  } else if (values.date < today || values.date > max) {
    errors.date = 'Tanggal harus hari ini sampai 90 hari ke depan.'
  }

  if (!values.start) errors.start = 'Isi jam mulai.'
  if (!values.end) errors.end = 'Isi jam selesai.'
  if (!errors.start && !errors.end && values.end <= values.start) {
    errors.end = 'Jam selesai harus setelah jam mulai.'
  }
  // Walk-in: hari ini boleh dimulai sekarang/barusan, asal jam selesai masih di depan.
  if (!errors.date && !errors.end && values.date === today && values.end <= nowHMWIB(now)) {
    errors.end = 'Untuk hari ini, jam selesai harus setelah jam sekarang.'
  }

  if (!values.venueId) errors.venueId = 'Pilih tempat.'

  if (!Number.isFinite(values.capacity) || values.capacity < 1 || values.capacity > 30) {
    errors.capacity = 'Kapasitas harus 1–30.'
  }

  return errors
}

/**
 * "Sekarang (walk-in)": hari ini, mulai = jam sekarang WIB dibulatkan ke
 * bawah per 15 menit (sesuai step input jam), selesai = 1 jam kemudian
 * (paling lambat 23:45).
 */
export function walkInSlotTimes(now = new Date()): { date: string; start: string; end: string } {
  const [h, m] = nowHMWIB(now).split(':').map(Number)
  const startMin = h * 60 + Math.floor(m / 15) * 15
  const endMin = Math.min(startMin + 60, 23 * 60 + 45)
  const hm = (t: number) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
  return { date: todayISOWIB(now), start: hm(startMin), end: hm(endMin) }
}

export const SLOT_FORM_FIELD_ORDER: Array<keyof SlotFormErrors> = ['date', 'start', 'end', 'venueId', 'capacity']

/** Field pertama (sesuai urutan form) yang punya error — untuk pindah fokus. */
export function firstErrorKey(errors: SlotFormErrors): keyof SlotFormErrors | null {
  return SLOT_FORM_FIELD_ORDER.find((k) => errors[k]) ?? null
}

export function healthSummary(h: { health_condition: string | null; allergy: string | null; injury: string | null }): string {
  const parts = [
    h.health_condition,
    h.allergy ? `Alergi: ${h.allergy}` : null,
    h.injury ? `Cedera: ${h.injury}` : null,
  ].filter((x): x is string => Boolean(x && x.trim()))
  return parts.length ? parts.join(' · ') : 'Tidak ada catatan'
}

const EXP_LABEL: Record<string, string> = { none: 'Belum pernah main', self_taught: 'Pernah main sendiri', club: 'Pernah ikut klub' }
const GEAR_LABEL: Record<string, string> = { complete: 'Sudah punya semua', skates_only: 'Baru punya sepatu', advice: 'Butuh saran' }
export function experienceLabel(e: string): string {
  return EXP_LABEL[e] ?? e
}
export function gearLabel(g: string): string {
  return GEAR_LABEL[g] ?? g
}

// ======================================================================
// Tahap B — asesmen, penempatan & keputusan (kontrak §Suggested level)
// ======================================================================

export interface ScoredTrick {
  tierOrder: number
  score: number
}

function mean(values: number[]): number {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0
}

/** avg(tier) = rata-rata skor trik yang dinilai di tier itu (0 bila tidak ada). */
export function tierAvg(scores: ScoredTrick[], tierOrder: number): number {
  return mean(scores.filter((s) => s.tierOrder === tierOrder).map((s) => s.score))
}

/** Rata-rata keseluruhan, dibulatkan 1 desimal (kontrak: tampil "3,4"). */
export function overallAvg(scores: ScoredTrick[]): number | null {
  if (!scores.length) return null
  return Math.round(mean(scores.map((s) => s.score)) * 10) / 10
}

/** "3,4" — format Indonesia (koma), "—" bila null. */
export function fmtAvg(avg: number | null): string {
  return avg === null ? '—' : avg.toFixed(1).replace('.', ',')
}

/**
 * Saran level (kontrak §Suggested level): HANYA berlaku bila ada persis 3
 * tier (training_tiers aktif, order_index) dan 5 level (class_levels aktif,
 * order_index) — kalau tidak, null (biarkan Head Coach memilih manual).
 * `tiers` & `levels` HARUS sudah terurut order_index naik oleh pemanggil
 * (lihat queries: materials/levels datang terurut dari server).
 *
 * Aturan (tierOrder relatif terhadap urutan tiers, t0 = tier termuda):
 * avg(t2) ≥ 3 → L4; avg(t1) ≥ 4 → L3; avg(t1) ≥ 3 → L2; avg(t0) ≥ 3.4 → L1;
 * else → L0. Tidak ada skor sama sekali → null.
 */
export function suggestOf(scores: ScoredTrick[], tiers: LevelRef[], levels: LevelRef[]): LevelRef | null {
  if (tiers.length !== 3 || levels.length !== 5) return null
  if (!scores.length) return null
  const [t0, t1, t2] = tiers.map((t) => t.order ?? 0)
  const a0 = tierAvg(scores, t0)
  const a1 = tierAvg(scores, t1)
  const a2 = tierAvg(scores, t2)
  const [L0, L1, L2, L3, L4] = levels
  if (a2 >= 3) return L4
  if (a1 >= 4) return L3
  if (a1 >= 3) return L2
  if (a0 >= 3.4) return L1
  return L0
}

export interface ScoreBar {
  label: string
  value: number
  widthPct: number
  color: string
}

/** Warna bar skor: hijau ≥4, biru ≥3, merah di bawah itu (sesuai desain). */
export function scoreBarColor(value: number): string {
  if (value >= 4) return '#2e9e6b'
  if (value >= 3) return '#7ba7c7'
  return '#d8452a'
}

export function scoreBarsOf(scores: Array<{ name: string; tier_name: string; score: number }>): ScoreBar[] {
  return scores.map((s) => ({
    label: `${s.name} · ${s.tier_name}`,
    value: s.score,
    widthPct: (s.score / 5) * 100,
    color: scoreBarColor(s.score),
  }))
}

/** tetap/naik/turun dibanding level member lama (berdasarkan order_index). */
export function levelChangeOf(chosen: LevelRef | null, former: LevelRef | null): 'tetap' | 'naik' | 'turun' | null {
  if (!chosen || !former || chosen.order === undefined || former.order === undefined) return null
  if (chosen.order === former.order) return 'tetap'
  return chosen.order > former.order ? 'naik' : 'turun'
}

export function levelChangeLabel(change: 'tetap' | 'naik' | 'turun' | null): string {
  return change === 'tetap' ? 'Tetap di level yang sama' : change === 'naik' ? 'Naik dari level sebelumnya' : change === 'turun' ? 'Turun dari level sebelumnya' : ''
}
