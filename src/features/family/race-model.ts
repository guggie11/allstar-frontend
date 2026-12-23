// Util murni untuk Riwayat lomba (kontrak papan 3.6, desain v6
// RiwayatLomba.dc.html) — dipisah dari komponen supaya bisa diuji tanpa
// render (parsing detik, label nomor lomba, warna medali, dsb).
import type { Medal, PbChartPoint, RaceEventKey } from './types'

/** Enam nomor lomba tetap (kontrak §Owner decisions 7) — urutan sama dengan select di form desain. */
export const EVENT_OPTIONS: Array<{ key: RaceEventKey; label: string; timed: boolean }> = [
  { key: 'sprint_200', label: 'Sprint 200 m', timed: true },
  { key: 'm500', label: '500 m', timed: true },
  { key: 'm1000', label: '1.000 m', timed: true },
  { key: 'classic_slalom', label: 'Classic slalom', timed: false },
  { key: 'speed_slalom', label: 'Speed slalom', timed: false },
  { key: 'battle_slide', label: 'Battle slide', timed: false },
]

export const EVENT_LABEL: Record<RaceEventKey, string> = Object.fromEntries(
  EVENT_OPTIONS.map((e) => [e.key, e.label]),
) as Record<RaceEventKey, string>

export function isTimedEvent(event: RaceEventKey): boolean {
  return EVENT_OPTIONS.find((e) => e.key === event)?.timed ?? false
}

/** Disiplin dari nomor lomba (kontrak: Sprint/500/1000 = Speed, slalom/slide = Slalom). */
export function disciplineOfEvent(event: RaceEventKey): 'Speed' | 'Slalom' {
  return event === 'sprint_200' || event === 'm500' || event === 'm1000' ? 'Speed' : 'Slalom'
}

/**
 * "24,6" (detik, koma desimal) ATAU "1:04,2" (menit:detik,desimal — owner
 * decision: tampil m:ss,d begitu waktu >= 60 detik, mis. 500 m/1.000 m)
 * → detik sebagai number (mis. 64.2). Terima juga titik biasa untuk kedua
 * bentuk. null bila tidak bisa diparse, <=0, atau >=10 menit (600 detik) —
 * sama persis batas server (time_ms < 10 menit, pesan RACE_TIME_REQUIRED
 * "Isi waktu dalam detik, mis. 24,6.").
 */
export function parseSecondsInput(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  // Bentuk m:ss,d — detik WAJIB 2 digit (00-59), desimal 1 digit, sesuai
  // tampilan desain "1:04,2": "1:4,2" (detik 1 digit) sengaja ditolak.
  const mmss = /^(\d{1,2}):([0-5]\d)[,.](\d)$/.exec(trimmed)
  if (mmss) {
    const minutes = Number(mmss[1])
    const seconds = Number(mmss[2])
    const decisecond = Number(mmss[3])
    const total = minutes * 60 + seconds + decisecond / 10
    return total > 0 && total < 600 ? total : null
  }
  const plain = trimmed.replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(plain)) return null
  const n = Number(plain)
  if (!Number.isFinite(n) || n <= 0 || n >= 600) return null
  return n
}

/** "24,6" dari detik (1-2 desimal sesuai input, tampil dgn koma). */
export function formatSecondsComma(seconds: number, decimals = 1): string {
  return seconds.toFixed(decimals).replace('.', ',')
}

/**
 * Formatter waktu tunggal untuk prefill form Ubah (owner decision): < 60
 * detik → "24,6" (sama seperti formatSecondsComma 1 desimal); >= 60 detik
 * → "1:04,2" (m:ss,d), dihitung dari time_ms bulat supaya tidak melenceng
 * akibat pembulatan floating-point.
 */
export function formatTimeFromMs(timeMs: number): string {
  const totalDeciseconds = Math.round(timeMs / 100)
  if (totalDeciseconds < 600) {
    return formatSecondsComma(totalDeciseconds / 10, 1)
  }
  const minutes = Math.floor(totalDeciseconds / 600)
  const remainder = totalDeciseconds - minutes * 600
  const wholeSeconds = Math.floor(remainder / 10)
  const decisecond = remainder % 10
  return `${minutes}:${String(wholeSeconds).padStart(2, '0')},${decisecond}`
}

/** Medali diprefill dari peringkat (kontrak §Owner decisions 3): rank 1/2/3 → emas/perak/perunggu, editable sesudahnya. */
export function medalFromRank(rank: number | null): Exclude<Medal, null> | '' {
  if (rank === 1) return 'emas'
  if (rank === 2) return 'perak'
  if (rank === 3) return 'perunggu'
  return ''
}

export const MEDAL_LABEL: Record<Exclude<Medal, null> | '', string> = {
  emas: 'EMAS',
  perak: 'PERAK',
  perunggu: 'PERUNGGU',
  '': '—',
}

// Warna medali (M di desain) — sama persis RiwayatLomba.dc.html.
export const MEDAL_COLORS: Record<Exclude<Medal, null> | '', { bg: string; fg: string }> = {
  emas: { bg: '#fff3cc', fg: '#7a5600' },
  perak: { bg: '#eceeef', fg: '#4a4c4e' },
  perunggu: { bg: '#f6e3d6', fg: '#8a4a1f' },
  '': { bg: 'transparent', fg: '#6c6e70' },
}

export function medalColors(medal: Medal): { bg: string; fg: string } {
  return MEDAL_COLORS[medal ?? '']
}

// Diekspor (dipakai juga oleh komposisi-model.ts untuk label bulan grafik).
export const MONTHS_SHORT_ID = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES']

/** Tanggal lomba dari "YYYY-MM-DD" (date-only, tidak perlu konversi zona). */
export function raceDateParts(dateISO: string): { day: string; mon: string; year: string } {
  const [y, m, d] = dateISO.split('-').map(Number)
  return { day: String(d).padStart(2, '0'), mon: MONTHS_SHORT_ID[m - 1], year: String(y) }
}

/** "12 Des 2026" dari "YYYY-MM-DD". */
export function raceDateLong(dateISO: string): string {
  const { day, mon, year } = raceDateParts(dateISO)
  return `${Number(day)} ${mon.charAt(0)}${mon.slice(1).toLowerCase()} ${year}`
}

/** "2026-12-23" hari ini WIB — batas atas tanggal lomba (kontrak: tidak boleh di masa depan WIB). */
export function todayISOWIB(): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(
    new Date(),
  )
  const get = (t: string) => parts.find((p) => p.type === t)?.value
  return `${get('year')}-${get('month')}-${get('day')}`
}

export const MIN_RACE_DATE = '2000-01-01'

/** Validasi tanggal lomba (kontrak §Owner decisions 6): tidak di masa depan WIB, tidak sebelum 2000-01-01. */
export function raceDateError(dateISO: string): string | null {
  if (!dateISO) return 'Isi tanggal lomba.'
  if (dateISO < MIN_RACE_DATE) return 'Tanggal lomba tidak valid.'
  if (dateISO > todayISOWIB()) return 'Tanggal lomba tidak boleh di masa depan.'
  return null
}

/** Peringkat/field_size — field_size (bila diisi) harus >= rank (kontrak schema). */
export function rankFieldSizeError(rank: string, fieldSize: string): string | null {
  if (!rank) return fieldSize ? 'Isi peringkat dulu.' : null
  const r = Number(rank)
  if (!Number.isInteger(r) || r < 1) return 'Peringkat tidak valid.'
  if (fieldSize) {
    const f = Number(fieldSize)
    if (!Number.isInteger(f) || f < r) return 'Jumlah peserta harus >= peringkat.'
  }
  return null
}

// --- Grafik PB Sprint 200 m (kontrak §PB rule: "BE computes; FE displays"
// — nilai/urutan dari server, FE menghitung geometri SVG & ringkasan teks) ---

export interface PbDot {
  leftPct: number
  topPx: number
  label: string
  month: string
  current: boolean
}

export interface PbChartGeometry {
  points: string
  dots: PbDot[]
  summary: string | null
  aria: string
}

/** Geometri grafik PB (viewBox 600x140, tinggi kontainer 170px) — sama persis matematika RiwayatLomba.dc.html. */
export function pbChartGeometry(chart: PbChartPoint[]): PbChartGeometry {
  if (chart.length === 0) {
    return { points: '', dots: [], summary: null, aria: 'Belum ada data Sprint 200 m.' }
  }
  const secs = chart.map((p) => p.ms / 1000)
  if (chart.length === 1) {
    const label = formatSecondsComma(secs[0], 1)
    return {
      points: '',
      dots: [{ leftPct: 50, topPx: 70, label, month: monthShortOf(chart[0].date), current: true }],
      summary: null,
      aria: `Grafik waktu Sprint 200 m: ${raceDateLong(chart[0].date)} ${label} detik`,
    }
  }
  const plo = Math.min(...secs) - 0.6
  const phi = Math.max(...secs) + 0.6
  const px = (i: number) => 30 + i * (540 / (secs.length - 1))
  const py = (v: number) => 10 + ((v - plo) / (phi - plo)) * 120
  const topOf = (v: number) => 150 - py(v)
  const points = secs.map((v, i) => `${px(i).toFixed(1)},${topOf(v).toFixed(1)}`).join(' ')
  const dots: PbDot[] = secs.map((v, i) => ({
    leftPct: Number(((px(i) / 600) * 100).toFixed(2)),
    topPx: Number(topOf(v).toFixed(1)),
    label: formatSecondsComma(v, 1),
    month: monthShortOf(chart[i].date),
    current: i === secs.length - 1,
  }))
  const diff = secs[0] - secs[secs.length - 1]
  const summary = diff >= 0
    ? `↓ ${formatSecondsComma(diff, 1)} DTK SEJAK LOMBA PERTAMA`
    : `↑ ${formatSecondsComma(Math.abs(diff), 1)} DTK SEJAK LOMBA PERTAMA`
  const aria = `Grafik waktu Sprint 200 m: ${chart
    .map((p, i) => `${raceDateLong(p.date)} ${formatSecondsComma(secs[i], 1)} detik`)
    .join(', ')}`
  return { points, dots, summary, aria }
}

function monthShortOf(dateISO: string): string {
  const { mon, year } = raceDateParts(dateISO)
  return `${mon} ${year.slice(2)}`
}
