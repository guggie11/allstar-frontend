// Util murni (format WIB, label, validasi) untuk halaman Profil anak —
// dipisah dari index.tsx supaya bisa diuji tanpa render komponen.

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
