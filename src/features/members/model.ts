import type { MemberEvent, MemberIssueKind, MemberStatus } from './queries'
import type { MemberInvoiceStatus } from '@/features/finance/queries'
import { dateISOInTimeZone } from '@/shared/lib/timezone'

/** Inisial 1-2 huruf, mis. "Kirana Dewi" → "KD". */
export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

export const STATUS_LABEL: Record<MemberStatus, string> = {
  active: 'AKTIF',
  cuti: 'CUTI',
  nonaktif: 'NONAKTIF',
}

export const STATUS_LOOK: Record<MemberStatus, [string, string]> = {
  active: ['#e8f4ed', '#1f7d52'],
  cuti: ['#fbf3dd', '#96731a'],
  nonaktif: ['#e9eaea', '#4a4c4e'],
}

/** "8 / 12" (desain), atau "8" bila kapasitas null (kontrak §Kelas). */
export function fillLabel(count: number, capacity: number | null): string {
  return capacity ? `${count} / ${capacity}` : String(count)
}

export function isOverCapacity(count: number, capacity: number | null): boolean {
  // Strictly over capacity (owner decision + backend over_capacity filter):
  // exactly full (count === capacity) is NOT an issue anymore.
  return capacity !== null && count > capacity
}

/**
 * Status baru harus beda dari status sekarang (kontrak §3: cuti tanpa batas
 * waktu, admin reaktivasi; nonaktif perlu alasan). cuti/nonaktif WAJIB
 * reason (sabotage check: jangan lupa ini).
 */
export function validateStatusChange(
  current: MemberStatus,
  next: MemberStatus,
  reason: string,
): string | null {
  if (current === next) return 'Status baru harus berbeda dari status sekarang.'
  if ((next === 'cuti' || next === 'nonaktif') && !reason.trim()) {
    return next === 'cuti' ? 'Alasan cuti wajib diisi.' : 'Alasan nonaktif wajib diisi.'
  }
  return null
}

/** Pindah level tanpa uji level butuh alasan (desain §Kelas & level). */
export function validateLevelMove(levelChanged: boolean, reason: string): string | null {
  if (levelChanged && !reason.trim()) {
    return 'Tulis alasan perubahan level. Perubahan level tanpa uji level dicatat di riwayat.'
  }
  return null
}

/**
 * Coach pilihan harus salah satu coach level atlet (sabotage check: jangan
 * sampai coach dari level lain bisa dipilih). `null`/'' artinya "belum
 * ditentukan", selalu diperbolehkan.
 */
export function validateCoachInLevel(coachId: string | null | undefined, levelCoachIds: string[]): boolean {
  if (!coachId) return true
  return levelCoachIds.includes(coachId)
}

/**
 * Table-perspective text for each issue kind (c13e588): the summary's
 * `over_capacity` label/count is LEVELS ("3 level melebihi kapasitas"), but
 * `GET /members?issue=over_capacity` lists MEMBERS of those levels — a
 * bigger, different number. Using the summary label verbatim as a table
 * heading would read as a contradiction (heading says "3", table shows more
 * rows), so the table gets its own member-perspective phrasing instead.
 */
export const ISSUE_TABLE_LABEL: Record<MemberIssueKind, string> = {
  no_level: 'Anggota tanpa level',
  no_program: 'Anggota tanpa program',
  over_capacity: 'Anggota di level yang melebihi kapasitas',
  cuti: 'Anggota sedang cuti',
}

/** Indonesian noun shown before a history line, e.g. "Level: Canopus 1 →
 * Sirius" (kontrak §3 history list). */
export const EVENT_KIND_LABEL: Record<MemberEvent['kind'], string> = {
  status: 'Status',
  level: 'Level',
  program: 'Program',
  coach: 'Coach',
}

/**
 * One history line, e.g. "Level: Canopus 1 → Sirius (hasil asesmen ulang)".
 * Uses the backend-resolved `from_label`/`to_label` (bdceeac) — never the
 * raw `from_value`/`to_value` ids/status, which would show a UUID instead
 * of a name.
 */
export function eventLabel(ev: MemberEvent): string {
  const base = `${EVENT_KIND_LABEL[ev.kind]}: ${ev.from_label ?? '—'} → ${ev.to_label ?? '—'}`
  return ev.reason ? `${base} (${ev.reason})` : base
}

/** Format an ISO datetime (backend UTCDateTime) as "3 Des 2026" for display. */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
export function formatDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

/** "Menampilkan 1–12 dari 45 anggota" (desain §Anggota pagination). */
export function rangeText(page: number, pageSize: number, shown: number, total: number): string {
  if (total === 0) return '0 anggota'
  const start = (page - 1) * pageSize + 1
  const end = start + shown - 1
  return `Menampilkan ${start}–${end} dari ${total} anggota`
}

/** Header "IURAN {BLN}" (kontrak kelola-iuran.md §Frontend): bulan berjalan
 *  singkat, huruf besar, dihitung dari "hari ini" WIB (bukan jam lokal
 *  peramban) — mis. "DES". */
const MONTH_SHORT_UP = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES']
export function currentMonthShort(now: Date = new Date()): string {
  const iso = dateISOInTimeZone(now)
  const monthIdx = Number(iso.slice(5, 7)) - 1
  return MONTH_SHORT_UP[monthIdx]
}

/** IURAN chip di tabel Anggota + Anggota column kontrak (AnggotaManagement.dc.html
 *  chip: LUNAS hijau, BELUM/TERLAMBAT merah, DIBEKUKAN abu-abu, none → "—").
 *  `dibekukan` = cuti/nonaktif (backend members/service.py invoice_status_map:
 *  selalu dibekukan terlepas dari tagihan yang mungkin ada). */
export const INVOICE_CHIP: Record<MemberInvoiceStatus, { label: string; bg: string; fg: string } | null> = {
  lunas: { label: 'LUNAS', bg: '#e8f4ed', fg: '#1f7d52' },
  belum: { label: 'BELUM', bg: '#fdece8', fg: '#c0402a' },
  terlambat: { label: 'TERLAMBAT', bg: '#fdece8', fg: '#c0402a' },
  // Dispensasi aktif (bukan cuti/nonaktif) tidak ada di desain Anggota
  // (kontrak hanya menyebut LUNAS/BELUM/TERLAMBAT/DIBEKUKAN/—); dipakai
  // warna "dispensasi" dari tabel Kelola iuran supaya tetap konsisten.
  dispensasi: { label: 'DISPENSASI', bg: '#eaf1f7', fg: '#4a6f8c' },
  dibekukan: { label: 'DIBEKUKAN', bg: '#e9eaea', fg: '#4a4c4e' },
  none: null,
}
