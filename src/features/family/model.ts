// Util murni (format WIB, label, validasi) untuk halaman Profil anak —
// dipisah dari index.tsx supaya bisa diuji tanpa render komponen.
import type { DocumentItem } from './types'

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const MONTHS_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES']

function jakartaParts(iso: string): { y: number; m: number; day: number } {
  const d = new Date(iso)
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d)
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value)
  return { y: get('year'), m: get('month'), day: get('day') }
}

/** "2 Des 2026" dari sebuah timestamp UTC ("...Z"), dikonversi ke WIB. */
export function dateShortWIB(iso: string | null): string {
  if (!iso) return ''
  const { y, m, day } = jakartaParts(iso)
  return `${day} ${MONTHS_SHORT[m - 1]} ${y}`
}

/** "Mar 2025" — dipakai untuk "Bergabung" (bulan submitted_at, WIB). */
export function monthYearWIB(iso: string | null): string {
  if (!iso) return ''
  const { y, m } = jakartaParts(iso)
  return `${MONTHS_SHORT[m - 1].charAt(0) + MONTHS_SHORT[m - 1].slice(1).toLowerCase()} ${y}`
}

/** "Maret 2025" — bentuk lengkap bulan+tahun, dipakai di title/aria-label kartu anak (teks tampilan dipendekkan di 390). */
export function monthYearLongWIB(iso: string | null): string {
  if (!iso) return ''
  const { y, m } = jakartaParts(iso)
  return `${MONTHS[m - 1]} ${y}`
}

/** "14 Maret 2017" — tanggal lahir, dari YYYY-MM-DD (tidak perlu konversi zona). */
export function birthDateLong(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]} ${y}`
}

export function initialsOf(name: string): string {
  return (name || '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('')
}

export const DOMINANT_HAND_LABEL: Record<string, string> = {
  right: 'Kanan',
  left: 'Kiri',
  both: 'Kedua tangan',
}

export const BLOOD_TYPE_LABEL: Record<string, string> = {
  A: 'A',
  B: 'B',
  AB: 'AB',
  O: 'O',
}

export const REGISTRATION_GEAR_LABEL: Record<string, string> = {
  complete: 'Lengkap (sepatu, helm, pelindung sendiri)',
  skates_only: 'Hanya sepatu sendiri',
  advice: 'Minta saran perlengkapan',
}

export const SEX_LABEL: Record<string, string> = { L: 'Laki-laki', P: 'Perempuan' }

export const CONSENT_META: Array<{ kind: 'media' | 'internal' | 'external_race' | 'ai'; label: string; hint: string }> = [
  { kind: 'media', label: 'Foto & video untuk publikasi', hint: 'Media sosial dan situs Allstar. Bisa dicabut kapan saja.' },
  { kind: 'internal', label: 'Dokumentasi internal latihan', hint: 'Video teknik untuk dianalisis coach, tidak dipublikasikan.' },
  { kind: 'external_race', label: 'Ikut lomba di luar klub', hint: 'Tetap dikonfirmasi per lomba.' },
  { kind: 'ai', label: 'Ringkasan progres dibantu AI', hint: 'Coach tetap memeriksa sebelum dikirim.' },
]

export const INJURY_STATUS_LABEL: Record<string, string> = {
  waiting: 'MENUNGGU COACH',
  recovering: 'DALAM PEMULIHAN',
  recovered: 'PULIH',
}

/** "2026-12-21" hari ini di WIB — batas atas tanggal cedera. */
export function todayISOWIB(): string {
  const { y, m, day } = jakartaParts(new Date().toISOString())
  return `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function trimOrNull(v: string): string | null {
  const t = v.trim()
  return t === '' ? null : t
}

/** Validasi client sama dengan kontrak server (panjang field). */
export function maxLenError(label: string, value: string, max: number): string | null {
  if (value.length > max) return `${label} maksimal ${max} karakter.`
  return null
}

/**
 * "081211114444" / "+6281211114444" / "6281211114444" → "0812 1111 4444"
 * (4-4-sisanya). Satu bentuk tampilan untuk semua nomor HP di halaman ini
 * (akun utama & kontak darurat memakai format yang sama persis).
 */
export function formatPhoneDisplay(raw: string | null | undefined): string {
  if (!raw) return ''
  let digits = raw.replace(/[^\d+]/g, '')
  if (digits.startsWith('+62')) digits = '0' + digits.slice(3)
  else if (digits.startsWith('62') && digits.length > 8) digits = '0' + digits.slice(2)
  digits = digits.replace(/\D/g, '')
  if (!digits) return raw
  const groups = [digits.slice(0, 4), digits.slice(4, 8), digits.slice(8)].filter(Boolean)
  return groups.join(' ')
}

/**
 * Warna avatar per anak — stabil berdasarkan URUTAN dari GET /family/athletes
 * (bukan dari nama/id), supaya tiap anak tetap satu warna sepanjang sesi.
 * Palet disalin dari warna "av" desain v6 (ProfilAnak.dc.html: Medina
 * #d8452a, Rafa #2f5f85) + dua warna senada untuk keluarga >2 anak.
 */
export const KID_COLOR_PALETTE = ['#d8452a', '#2f5f85', '#96731a', '#3d6f96']

export function kidColorAt(index: number): string {
  return KID_COLOR_PALETTE[index % KID_COLOR_PALETTE.length]
}

// --- Dokumen & galeri (Tahap 3) ---------------------------------------

/** Batas kontrak D4: maksimal 20 foto per anak, tiap unggahan ≤10 MB. */
export const GALLERY_PHOTO_LIMIT = 20
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const DOCUMENT_TYPES = [...IMAGE_TYPES, 'application/pdf']

/** "DES 2026" dari sebuah timestamp UTC, WIB — dipakai di meta mono dokumen/galeri. */
export function monthYearShortUpperWIB(iso: string | null): string {
  if (!iso) return ''
  const { y, m } = jakartaParts(iso)
  return `${MONTHS_SHORT[m - 1]} ${y}`
}

// Sama persis dengan backend (family/service.py): VALID_UNTIL_MAX_FUTURE =
// timedelta(days=365*3) — bukan "3 tahun kalender", 1095 hari genap.
const VALID_UNTIL_MAX_FUTURE_DAYS = 365 * 3
export const VALID_UNTIL_TOO_FAR_MSG = 'Tanggal berlaku maksimal 3 tahun dari sekarang.'

/** Batas atas tanggal "Berlaku sampai" surat sehat: hari ini WIB + 1095 hari. */
export function maxValidUntilISOWIB(): string {
  const { y, m, day } = jakartaParts(new Date().toISOString())
  const future = new Date(Date.UTC(y, m - 1, day) + VALID_UNTIL_MAX_FUTURE_DAYS * 86_400_000)
  return `${future.getUTCFullYear()}-${String(future.getUTCMonth() + 1).padStart(2, '0')}-${String(future.getUTCDate()).padStart(2, '0')}`
}

/** Validasi klien untuk "Berlaku sampai" — pesan identik kontrak server (VALID_UNTIL_TOO_FAR). */
export function validUntilError(value: string): string | null {
  if (!value) return null
  return value > maxValidUntilISOWIB() ? VALID_UNTIL_TOO_FAR_MSG : null
}

/** Pesan sama persis dengan validasi server (kontrak), dicek di klien sebelum kirim. */
export function validateUploadFile(file: File, kind: 'image' | 'document'): string | null {
  const allowed = kind === 'image' ? IMAGE_TYPES : DOCUMENT_TYPES
  if (!allowed.includes(file.type)) {
    return 'Format tidak didukung. Gunakan JPG, PNG, WebP (atau PDF untuk dokumen).'
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return 'Ukuran file maksimal 10 MB.'
  }
  return null
}

export const DOCUMENT_STATUS_META: Record<
  'missing_required' | 'missing_optional' | 'ok' | 'warn',
  { bg: string; fg: string }
> = {
  missing_required: { bg: '#fff3df', fg: '#8a5a00' },
  missing_optional: { bg: '#f4f4f4', fg: '#6c6e70' },
  ok: { bg: '#e8f5ee', fg: '#1f7d52' },
  warn: { bg: '#fff3df', fg: '#8a5a00' },
}

/** Label + warna pil status dokumen (kontrak §FE/Document row). */
export function documentStatusPill(d: DocumentItem): { label: string; bg: string; fg: string } {
  if (d.status === 'missing') {
    return d.required
      ? { label: 'PERLU', ...DOCUMENT_STATUS_META.missing_required }
      : { label: 'OPSIONAL', ...DOCUMENT_STATUS_META.missing_optional }
  }
  if (d.key === 'health_letter') {
    if (d.status === 'expiring') return { label: 'SEGERA HABIS', ...DOCUMENT_STATUS_META.warn }
    if (d.status === 'expired') return { label: 'HABIS', ...DOCUMENT_STATUS_META.warn }
    return { label: 'BERLAKU', ...DOCUMENT_STATUS_META.ok }
  }
  return { label: 'ADA', ...DOCUMENT_STATUS_META.ok }
}

/** Baris meta mono di bawah nama dokumen ("DIUNGGAH DES 2026" / "BERLAKU S/D 10 JAN 2027" / "BELUM DIUNGGAH"). */
export function documentMeta(d: DocumentItem): string {
  if (!d.file) return 'BELUM DIUNGGAH'
  if (d.key === 'health_letter' && d.file.valid_until) {
    return `BERLAKU S/D ${dateShortWIB(d.file.valid_until).toUpperCase()}`
  }
  return `DIUNGGAH ${monthYearShortUpperWIB(d.file.uploaded_at)}`
}
