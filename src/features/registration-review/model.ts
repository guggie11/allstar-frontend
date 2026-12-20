// Logika murni halaman Proses pendaftaran (Tahap A) — dipisah dari UI supaya
// mudah diuji tanpa render. Nama hari/bulan & format tanggal mengikuti pola
// src/pages/studio/model.ts.

import type { RegistrationDetail, RegistrationListItem, Stage, StageFilter } from './types'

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

export const STAGE_PILL: Record<Stage, [string, string, string]> = {
  baru: ['Perlu dijadwalkan', '#fdf3e2', '#7a5a12'],
  jadwal: ['Sesi coba terjadwal', '#eaf1f7', '#2f5370'],
  asesmen: ['Menunggu asesmen', '#f3eefc', '#5b3f8c'],
  selesai: ['Ditolak', '#efefef', '#4a4c4e'],
}

export function pillOf(item: Pick<RegistrationListItem, 'stage'>): [string, string, string] {
  return STAGE_PILL[item.stage]
}

export const STAGE_ORDER: Stage[] = ['baru', 'jadwal', 'asesmen', 'selesai']

export type StepState = 'done' | 'now' | 'pending'

/**
 * Status tiap langkah stepper 5-tahap (Cek data…Laporan) untuk satu
 * pendaftar. Untuk tahap 'selesai' (Tahap A hanya menghasilkan penolakan)
 * langkah 1 dianggap selesai dicek (admin melihat data sebelum menolak),
 * tapi 02 Sesi coba/03 Asesmen hanya ditandai selesai bila benar-benar
 * terjadi — tolak dari 'baru' melewati keduanya, jadi tampil abu-abu, bukan
 * hijau. 04 Keputusan dan 05 Laporan selalu selesai karena laporannya tampil.
 */
export function stepState(
  detail: Pick<RegistrationDetail, 'stage' | 'trial'>,
  i: number,
): StepState {
  if (detail.stage === 'selesai') {
    const trialHappened = detail.trial !== null
    const assessed = detail.trial?.attended === true
    const doneMap = [true, trialHappened, assessed, true, true]
    return doneMap[i] ? 'done' : 'pending'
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

/** Teks & warna "Menunggu N hari" (merah bila ≥7); selesai → status laporan. */
export function waitLabel(item: Pick<RegistrationListItem, 'stage' | 'waiting_days'>): { text: string; color: string } {
  if (item.stage === 'selesai') return { text: 'Laporan terkirim', color: '#6c6e70' }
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
  if (!errors.date && !errors.start && values.date === today && values.start <= nowHMWIB(now)) {
    errors.start = 'Untuk hari ini, jam mulai harus setelah jam sekarang.'
  }

  if (!values.venueId) errors.venueId = 'Pilih tempat.'

  if (!Number.isFinite(values.capacity) || values.capacity < 1 || values.capacity > 30) {
    errors.capacity = 'Kapasitas harus 1–30.'
  }

  return errors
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
