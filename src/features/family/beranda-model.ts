// Util murni (format WIB, label, geometri grafik) untuk Beranda atlet/orang
// tua — Tahap A, kontrak beranda-atlet.md, desain v8 AtletHome.dc.html /
// BerandaHP.dc.html. Dipisah dari komponen supaya bisa diuji tanpa render.
// Shapes mengikuti bh-backend commit 10da6c9 (schemas/family_home.py).
import type { BerandaHealth, BerandaHomeOut, BerandaMeasurement, BerandaPayment } from './types'
import { fmtComma } from './komposisi-model'
import { MONTHS_SHORT_ID, raceDateLong } from './race-model'

const MONTHS_LONG = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

function jakartaParts(iso: string): { y: number; m: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(iso))
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value)
  return { y: get('year'), m: get('month'), day: get('day') }
}

/** "MIN, 20 DES 2026" — tanggal hari ini WIB untuk header (mono, kapital, desain). */
export function todayLabelWIB(): string {
  const parts = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).formatToParts(
    new Date(),
  )
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  const weekday = get('weekday').replace('.', '').toUpperCase()
  const day = get('day')
  const month = get('month').replace('.', '').toUpperCase()
  const year = get('year')
  return `${weekday}, ${day} ${month} ${year}`
}

/** "Maret 2026" dari "YYYY-MM-DDTHH:MM:SSZ" (member_since) → "sejak Maret 2026" di header (kontrak §IN 1). */
export function sinceLabel(memberSinceISO: string): string {
  const { y, m } = jakartaParts(memberSinceISO)
  return `sejak ${MONTHS_LONG[m - 1]} ${y}`
}

// --- KPI row (kontrak §IN 2) ------------------------------------------------

export interface KpiVM {
  key: string
  label: string
  value: string
  sub: string
  subColor: string
  href: string | null
}

export function buildKpis(data: BerandaHomeOut): KpiVM[] {
  const k = data.kpis
  const out: KpiVM[] = []
  out.push({
    key: 'sessions',
    label: 'Sesi bulan ini',
    value: k ? String(k.sessions_month_attended) : '—',
    sub: k ? `dari ${k.sessions_month_total} tercatat` : '',
    subColor: '#6c6e70',
    href: '/jadwal-latihan',
  })
  out.push({
    key: 'races',
    label: 'Lomba diikuti',
    value: k ? String(k.races_this_year) : '—',
    // Club year (WIB) from the server, not the browser clock (UTC midnight edge).
    sub: k ? data.today.slice(0, 4) : '',
    subColor: '#6c6e70',
    href: '/riwayat-lomba',
  })
  const pct = k?.attendance_3mo_pct ?? null
  out.push({
    key: 'attendance',
    label: 'Kehadiran',
    value: pct != null ? `${Math.round(pct)}%` : '—',
    sub: pct != null ? (pct >= 80 ? '≥80% ✓' : 'di bawah 80%') : '',
    subColor: pct != null && pct >= 80 ? '#1f7d52' : '#c0402a',
    href: '/jadwal-latihan',
  })
  return out
}

// --- Jam latihan minggu ini (kontrak §IN 3) ---------------------------------

export interface HourBarVM {
  day: string
  heightPx: number
  color: string
  tip: string
  tipVisible: boolean
}

export interface HoursVM {
  totalLabel: string
  rangeLabel: string
  bars: HourBarVM[]
  aria: string
}

const WEEKDAY_LABEL = ['SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB', 'MIN']

function hourLabel(h: number): string {
  const whole = Math.floor(h)
  const minutes = Math.round((h - whole) * 60)
  return `${whole}J ${String(minutes).padStart(2, '0')}M`
}

/** "14–20 Des" dari week_start/week_end "YYYY-MM-DD" (WIB), kontrak §IN 3. */
export function weekRangeLabel(weekStartISO: string, weekEndISO: string): string {
  const [, sm, sd] = weekStartISO.split('-').map(Number)
  const [, em, ed] = weekEndISO.split('-').map(Number)
  const endMon = MONTHS_SHORT_ID[em - 1]
  const endMonLabel = endMon.charAt(0) + endMon.slice(1).toLowerCase()
  if (em === sm) return `${sd}–${ed} ${endMonLabel}`
  const startMon = MONTHS_SHORT_ID[sm - 1]
  return `${sd} ${startMon.charAt(0)}${startMon.slice(1).toLowerCase()}–${ed} ${endMonLabel}`
}

export function buildHours(data: BerandaHomeOut, accent: string): HoursVM | null {
  const hw = data.hours_week
  if (!hw) return null
  const maxH = Math.max(...hw.bars.map((b) => b.hours)) || 1
  const lastDayWithHours = (() => {
    for (let i = hw.bars.length - 1; i >= 0; i--) {
      if (hw.bars[i].hours > 0) return i
    }
    return -1
  })()
  const bars: HourBarVM[] = hw.bars.map((b, i) => ({
    day: WEEKDAY_LABEL[b.weekday] ?? WEEKDAY_LABEL[i],
    heightPx: Math.max(6, (b.hours / maxH) * 110),
    color: i === lastDayWithHours ? accent : b.hours > 0 ? '#7ba7c7' : '#e2e3e3',
    tip: hourLabel(b.hours),
    tipVisible: i === lastDayWithHours,
  }))
  const totalStr = hw.total_hours.toString().replace('.', ',')
  return {
    totalLabel: `${totalStr} j`,
    rangeLabel: weekRangeLabel(hw.week_start, hw.week_end),
    bars,
    aria: `Jam latihan minggu ini: ${hw.bars.map((b, i) => `${WEEKDAY_LABEL[b.weekday] ?? WEEKDAY_LABEL[i]} ${b.hours} jam`).join(', ')}`,
  }
}

// --- Komposisi tubuh card (kontrak §IN 4) -----------------------------------
//
// Penyimpangan dari desain (dicatat juga di laporan): backend Tahap A
// me-reuse CardsOut apa adanya (kontrak §Backend: "reuse existing service
// functions") — kartu itu hanya berisi tinggi + delta (string), BUKAN nilai
// mutlak lemak/otot/tulang. Beranda karenanya TIDAK menampilkan pembagian
// Otot/Lemak/Tulang & lainnya (desain v8 "K.comp.split") — hanya berat total
// (dari titik tren terakhir), tinggi, dan tren berat 6 bulan, sesuai data
// yang benar-benar ada (kontrak §Owner decision 30 Des 2026).

export interface WeightBarVM {
  month: string
  value: string
  heightPx: number
  color: string
}

export interface KomposisiVM {
  dateLabel: string
  byLabel: string
  totalKg: string
  weightDelta: string
  heightCm: number | null
  heightMissingNote: string
  hasTrend: boolean
  trend: WeightBarVM[]
  trendAria: string
}

export function buildKomposisi(m: BerandaMeasurement, accent: string): KomposisiVM | null {
  if (!m.has_data || !m.latest) return null
  const latest = m.latest
  const lastWeight = m.trend.length ? m.trend[m.trend.length - 1].weight_kg : null

  const trendVals = m.trend.map((t) => t.weight_kg)
  const lo = trendVals.length ? Math.min(...trendVals) : 0
  const hi = trendVals.length ? Math.max(...trendVals) : 0
  const lastIdx = m.trend.length - 1
  const trend: WeightBarVM[] = m.trend.map((t, i) => {
    const [, mon] = t.date.split('-')
    const label = MONTHS_SHORT_ID[Number(mon) - 1]
    return {
      month: label,
      value: fmtComma(t.weight_kg, 1),
      heightPx: Math.round(18 + (hi > lo ? (t.weight_kg - lo) / (hi - lo) : 1) * 46),
      color: i === lastIdx ? accent : '#c9cacb',
    }
  })

  return {
    dateLabel: raceDateLong(latest.date).toUpperCase(),
    byLabel: latest.measured_by ? latest.measured_by.toUpperCase() : '',
    totalKg: lastWeight != null ? fmtComma(lastWeight, 1) : '—',
    weightDelta: latest.deltas.weight ?? '',
    heightCm: latest.height_cm,
    heightMissingNote: latest.height_cm == null && latest.height_last_cm != null
      ? `Terakhir ${fmtComma(latest.height_last_cm, 1)} cm${latest.height_last_date ? ` · ${raceDateLong(latest.height_last_date)}` : ''}`
      : '',
    hasTrend: trend.length > 0,
    trend,
    trendAria: `Berat badan 6 bulan: ${m.trend.map((t) => `${MONTHS_SHORT_ID[Number(t.date.split('-')[1]) - 1]} ${fmtComma(t.weight_kg, 1)} kg`).join(', ')}`,
  }
}

// --- Accordion (kontrak §IN 5) ----------------------------------------------

const PAYMENT_PILL: Record<string, { label: string; bg: string; fg: string }> = {
  lunas: { label: 'LUNAS', bg: '#e8f5ee', fg: '#1f7d52' },
  belum: { label: 'BELUM JATUH TEMPO', bg: '#f4f4f4', fg: '#4a4c4e' },
  terlambat: { label: 'TERLAMBAT', bg: '#fdece8', fg: '#b53a22' },
  menunggu: { label: 'MENUNGGU VERIFIKASI', bg: '#fff3df', fg: '#8a5a00' },
  dispensasi: { label: 'DISPENSASI', bg: '#eaf1f7', fg: '#4a6f8c' },
  none: { label: '—', bg: '#f4f4f4', fg: '#6c6e70' },
}

export interface AccordionRowVM {
  key: string
  title: string
  line1: string
  line2: string
  pill: string
  pillBg: string
  pillFg: string
  href: string
  /** Nama ikon shell (features/family/shell.tsx ICONS) — per baris, desain v8:
   *  Pembayaran=card, Komposisi tubuh=scale, Data kesehatan=shield. */
  icon: string
}

export function rp(v: number): string {
  return 'Rp ' + Math.round(v).toLocaleString('id-ID')
}

export function buildPaymentRow(payment: BerandaPayment): AccordionRowVM {
  if (!payment.has_invoice) {
    return {
      key: 'bayar',
      title: 'Pembayaran',
      line1: 'Belum ada tagihan',
      line2: 'Tagihan pertama terbit setelah latihan pertama dimulai.',
      pill: '—',
      pillBg: '#f4f4f4',
      pillFg: '#6c6e70',
      href: '/pembayaran',
      icon: 'card',
    }
  }
  const pill = PAYMENT_PILL[payment.status] ?? PAYMENT_PILL.belum
  const amount = payment.amount != null ? ` · ${rp(payment.amount)}` : ''
  const line1 = `${pill.label.charAt(0)}${pill.label.slice(1).toLowerCase()}${amount}`
  const line2 = payment.reject_reason
    ? payment.reject_reason
    : payment.next_due
      ? `Iuran berikutnya jatuh tempo ${raceDateLong(payment.next_due)}`
      : ''
  return { key: 'bayar', title: 'Pembayaran', line1, line2, pill: pill.label, pillBg: pill.bg, pillFg: pill.fg, href: '/pembayaran', icon: 'card' }
}

export function buildKomposisiRow(m: BerandaMeasurement, first: string): AccordionRowVM {
  if (!m.has_data || !m.latest) {
    return {
      key: 'tubuh',
      title: 'Komposisi tubuh',
      line1: 'Belum ada pengukuran',
      line2: `Catat berat badan ${first} untuk mulai melihat tren.`,
      pill: 'BELUM ADA',
      pillBg: '#f4f4f4',
      pillFg: '#6c6e70',
      href: '/komposisi-tubuh',
      icon: 'scale',
    }
  }
  const latest = m.latest
  const lastWeight = m.trend.length ? m.trend[m.trend.length - 1].weight_kg : null
  const heightMissing = latest.height_cm == null
  return {
    key: 'tubuh',
    title: 'Komposisi tubuh',
    line1: lastWeight != null ? `Berat ${fmtComma(lastWeight, 1)} kg` : 'Berat belum tercatat',
    line2: heightMissing ? 'Tinggi badan belum dicatat' : `Diukur ${latest.measured_by ?? '—'}, ${raceDateLong(latest.date)}`,
    pill: heightMissing ? 'CEK TINGGI' : 'TERBARU',
    pillBg: heightMissing ? '#fbf3dd' : '#e8f5ee',
    pillFg: heightMissing ? '#96731a' : '#1f7d52',
    href: '/komposisi-tubuh',
    icon: 'scale',
  }
}

export function buildHealthRow(health: BerandaHealth): AccordionRowVM {
  const parts: string[] = []
  if (health.allergy) parts.push(health.allergy)
  if (health.health_condition) parts.push(health.health_condition)
  return {
    key: 'sehat',
    title: 'Data kesehatan',
    line1: parts.length ? parts.join(' · ') : 'Belum ada catatan kesehatan',
    line2: health.complete ? 'Terlihat oleh coach kelas & Head Coach' : 'Lengkapi di Profil › Kesehatan',
    pill: health.complete ? 'LENGKAP' : 'PERLU DILENGKAPI',
    pillBg: health.complete ? '#e8f5ee' : '#fff3df',
    pillFg: health.complete ? '#1f7d52' : '#8a5a00',
    href: '/profil-anak',
    icon: 'shield',
  }
}
