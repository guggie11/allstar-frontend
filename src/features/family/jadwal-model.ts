/**
 * Jadwal latihan (3.2): pure helpers, tested directly (no API / React).
 * Mirrors the pattern of pages/sesi-latihan/model.ts (same week-grid math)
 * but for the family's multi-child weekly calendar + izin + kehadiran.
 */
import { dateISOInTimeZone } from '@/shared/lib/timezone'
import type { IzinReason, MyStatus, ScheduleSession } from './jadwal-types'

const DOW = ['MIN', 'SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB']
const DAYN = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

function parseISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d, 12))
}

/** "YYYY-MM-DD" hari ini di WIB. */
export function todayISOWIB(d: Date = new Date()): string {
  return dateISOInTimeZone(d)
}

/** Senin dari minggu berisi `iso` ("YYYY-MM-DD"), sebagai "YYYY-MM-DD". */
export function mondayOfISO(iso: string): string {
  const noon = parseISO(iso)
  const dow = noon.getUTCDay()
  const diff = dow === 0 ? -6 : 1 - dow
  const mon = new Date(noon.getTime() + diff * 86_400_000)
  return mon.toISOString().slice(0, 10)
}

export function shiftDaysISO(iso: string, days: number): string {
  return new Date(parseISO(iso).getTime() + days * 86_400_000).toISOString().slice(0, 10)
}

/** 7 tanggal ("YYYY-MM-DD") mulai Senin `mondayIso`. */
export function weekDates(mondayIso: string): string[] {
  return Array.from({ length: 7 }, (_, i) => shiftDaysISO(mondayIso, i))
}

/** "MIN" / "SEN" / ... */
export function dowShort(iso: string): string {
  return DOW[parseISO(iso).getUTCDay()]
}

/** "21" (tanggal, tanpa bulan) */
export function dayNum(iso: string): string {
  return String(parseISO(iso).getUTCDate())
}

/** "21 Des – 27 Des 2026" untuk label minggu. */
export function weekRangeLabel(mondayIso: string): string {
  const start = parseISO(mondayIso)
  const end = parseISO(shiftDaysISO(mondayIso, 6))
  return `${start.getUTCDate()} ${MON[start.getUTCMonth()]} – ${end.getUTCDate()} ${MON[end.getUTCMonth()]} ${end.getUTCFullYear()}`
}

/** "Minggu, 21 Des 2026" — untuk subjudul header ("Hari ini ..."). */
export function fullDateShortID(iso: string): string {
  const d = parseISO(iso)
  return `${DAYN[d.getUTCDay()]}, ${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}

/** "Senin, 21 Desember 2026 · 16.00–18.00" — baris "Waktu" di detail. */
export function fullDateTimeID(iso: string, start: string, end: string): string {
  const d = parseISO(iso)
  const MONTH_LONG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
  return `${DAYN[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTH_LONG[d.getUTCMonth()]} ${d.getUTCFullYear()} · ${start.slice(0, 5)}–${end.slice(0, 5)}`
}

// --- Status tampilan (statuses desain: HADIR ✓, IZIN, LIBUR, BELUM
// DIKONFIRMASI, KONFIRMASI, TELAT, TIDAK HADIR) --------------------------

export type DisplayStatus = 'hadir' | 'telat' | 'izin' | 'alpa' | 'konfirmasi' | 'libur' | 'none'

export const STATUS_STYLE: Record<DisplayStatus, { label: string; bg: string; fg: string }> = {
  hadir: { label: 'HADIR ✓', bg: '#e8f5ee', fg: '#1f7d52' },
  telat: { label: 'TELAT', bg: '#fbf3dd', fg: '#7a5c12' },
  izin: { label: 'IZIN', bg: '#fff3df', fg: '#8a5a00' },
  alpa: { label: 'TIDAK HADIR', bg: '#fdece8', fg: '#b53a22' },
  konfirmasi: { label: 'KONFIRMASI', bg: '#e6eff6', fg: '#2f5f85' },
  libur: { label: 'LIBUR', bg: '#eef0f1', fg: '#6c6e70' },
  none: { label: 'BELUM DIKONFIRMASI', bg: '#f4f4f4', fg: '#6c6e70' },
}

/** Status tampilan untuk satu sesi, dari sudut pandang keluarga (coach menang atas RSVP — kontrak owner decision #4). */
export function displayStatusOf(s: Pick<ScheduleSession, 'status' | 'my_status'>): DisplayStatus {
  if (s.status === 'diliburkan') return 'libur'
  const m: MyStatus = s.my_status
  if (m === 'hadir' || m === 'telat' || m === 'izin' || m === 'alpa') return m
  if (m === 'konfirmasi') return 'konfirmasi'
  return 'none'
}

/** Pesan notice di panel detail, sesuai status (kontrak owner decision #4, desain `sel.notice`). */
export function noticeFor(s: Pick<ScheduleSession, 'status' | 'my_status' | 'izin_reason'>): string | null {
  const st = displayStatusOf(s)
  if (st === 'libur') return 'Klub libur. Tidak ada latihan dan tidak dihitung dalam kehadiran.'
  if (st === 'izin') return `Izin terkirim ke coach${s.izin_reason ? ` (${s.izin_reason})` : ''}. Sesi ini tidak mengurangi persentase kehadiran.`
  if (st === 'alpa') return 'Tercatat tidak hadir oleh coach. Hubungi coach bila ini keliru.'
  if (st === 'hadir' || st === 'telat') return 'Kehadiran sudah dicatat oleh coach untuk sesi ini.'
  return null
}

// --- Sesi berikutnya per anak ---------------------------------------------

/** Sesi berikutnya (tanggal > hari ini, bukan libur, bukan izin), terurut tanggal+jam. Kontrak: backend juga mengirim `next_session`; ini cadangan murni untuk dites & untuk merender kartu dari daftar sesi yang sudah ada di memori. */
export function nextSessionFor(athleteId: string, sessions: ScheduleSession[], todayIso: string): ScheduleSession | null {
  const upcoming = sessions
    .filter((s) => s.athlete_id === athleteId && s.date > todayIso && s.status !== 'diliburkan' && s.my_status !== 'izin')
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))
  return upcoming[0] ?? null
}

// --- Izin form --------------------------------------------------------------

export const IZIN_REASONS: Array<{ key: IzinReason; label: string }> = [
  { key: 'sakit', label: 'Sakit' },
  { key: 'sekolah', label: 'Sekolah / ujian' },
  { key: 'keluarga', label: 'Acara keluarga' },
  { key: 'lainnya', label: 'Lainnya' },
]

export const IZIN_NOTE_MAX = 300

/** "Pilih alasan dulu." bila reason kosong, atau batas panjang catatan — sama pesan yang dipakai di seluruh FE keluarga. */
export function izinFormError(reason: IzinReason | '', note: string): string | null {
  if (!reason) return 'Pilih alasan dulu.'
  if (note.length > IZIN_NOTE_MAX) return `Catatan maksimal ${IZIN_NOTE_MAX} karakter.`
  return null
}

// --- Riwayat kehadiran -------------------------------------------------------

export const ATTENDANCE_REQ_PCT = 80

export function meetsLevelReqLabel(pct: number): { label: string; color: string } {
  return pct >= ATTENDANCE_REQ_PCT
    ? { label: `MEMENUHI SYARAT NAIK LEVEL (≥${ATTENDANCE_REQ_PCT}%)`, color: '#1f7d52' }
    : { label: `DI BAWAH SYARAT NAIK LEVEL (≥${ATTENDANCE_REQ_PCT}%)`, color: '#b53a22' }
}

/** "x dari y sesi" — detail di bawah kartu kehadiran (3 bulan kalender). */
export function attendanceDetailText(hadir: number, izin: number, alpa: number, total: number): string {
  return `3 bulan terakhir: ${hadir} hadir · ${izin} izin · ${alpa} tidak hadir. ${hadir} dari ${total} sesi dihitung.`
}
