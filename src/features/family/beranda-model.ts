// Util murni (format WIB, label, geometri grafik) untuk Beranda atlet/orang
// tua — Tahap A, kontrak beranda-atlet.md, desain v8 AtletHome.dc.html /
// BerandaHP.dc.html. Dipisah dari komponen supaya bisa diuji tanpa render.
// Shapes mengikuti bh-backend commit 10da6c9 (schemas/family_home.py).
import type {
  BerandaHealth,
  BerandaHomeOut,
  BerandaMeasurement,
  BerandaNextWeek,
  BerandaPayment,
  BerandaReportSession,
  NextWeekKind,
} from './types'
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

/** "Sen & Kam" dari ["Sen","Kam"] (subtitle_days, Tahap B) — 1 hari: "Sen"; 3+: "Sen, Rab & Jum". */
export function subtitleDaysLabel(days: string[]): string {
  if (days.length === 0) return ''
  if (days.length === 1) return days[0]
  return `${days.slice(0, -1).join(', ')} & ${days[days.length - 1]}`
}

// --- KPI row (kontrak §IN 2) ------------------------------------------------

export interface KpiVM {
  key: string
  label: string
  value: string
  sub: string
  subColor: string
  href: string | null
  /** Pembayaran (Tahap B): cell berlatar isi warna status, bukan transparan seperti 3 KPI lain. */
  filledBg?: string
  filledFg?: string
}

/** Label singkat "Lunas Des" dkk untuk sel KPI Pembayaran (beda dari baris accordion yang lebih panjang). */
const PAYMENT_KPI: Record<string, { label: string; bg: string; fg: string }> = {
  lunas: { label: 'Lunas', bg: '#e8f5ee', fg: '#1f7d52' },
  belum: { label: 'Belum', bg: '#f4f4f4', fg: '#4a4c4e' },
  terlambat: { label: 'Terlambat', bg: '#fdece8', fg: '#b53a22' },
  menunggu: { label: 'Menunggu verifikasi', bg: '#fff3df', fg: '#8a5a00' },
  dispensasi: { label: 'Dispensasi', bg: '#eaf1f7', fg: '#4a6f8c' },
  none: { label: '—', bg: '#f4f4f4', fg: '#6c6e70' },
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
  const pay = PAYMENT_KPI[data.payment.status] ?? PAYMENT_KPI.none
  const monthShort = data.payment.has_invoice && data.payment.due_date
    ? MONTHS_SHORT_ID[jakartaParts(data.payment.due_date).m - 1].charAt(0) + MONTHS_SHORT_ID[jakartaParts(data.payment.due_date).m - 1].slice(1).toLowerCase()
    : ''
  out.push({
    key: 'payment',
    label: 'Pembayaran',
    value: data.payment.has_invoice ? pay.label : '—',
    sub: data.payment.has_invoice ? monthShort : '',
    subColor: pay.fg,
    href: '/pembayaran',
    filledBg: pay.bg,
    filledFg: pay.fg,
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

// --- Report sesi (kontrak §Report sesi, Tahap B) ----------------------------

/** "KAM 17 DES" dari "YYYY-MM-DD" — meta sesi (bukan ISO mentah, kontrak §Rules). */
function reportDateLabel(dateISO: string): string {
  const parts = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'short', day: 'numeric', month: 'short' }).formatToParts(new Date(`${dateISO}T00:00:00+07:00`))
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  return `${get('weekday').replace('.', '').toUpperCase()} ${get('day')} ${get('month').replace('.', '').toUpperCase()}`
}

export interface ReportItemVM {
  materialId: string
  name: string
  stars: string
  starsAria: string
  trendLabel: string
  trendColor: string
}

export interface ReportCardVM {
  posLabel: string
  meta: string
  items: ReportItemVM[]
  note: string | null
  noteLabel: string
}

/** Satu kartu Report sesi untuk sesi di index `idx` dari `sessions` (terlama dulu, kontrak). */
export function buildReportCard(sessions: BerandaReportSession[], idx: number): ReportCardVM | null {
  const s = sessions[idx]
  if (!s) return null
  const items: ReportItemVM[] = s.items.map((it) => ({
    materialId: it.material_id,
    name: it.name,
    stars: '★'.repeat(it.score) + '☆'.repeat(Math.max(0, 5 - it.score)),
    starsAria: `Nilai ${it.score} dari 5`,
    trendLabel: it.trend === 'new' ? 'BARU' : it.trend === 'up' ? `↑${it.delta ?? ''}` : it.trend === 'down' ? `↓${Math.abs(it.delta ?? 0)}` : '',
    trendColor: it.trend === 'up' ? '#1f7d52' : it.trend === 'down' ? '#c0402a' : '#6c6e70',
  }))
  return {
    posLabel: `SESI ${idx + 1}/${sessions.length}`,
    meta: `${reportDateLabel(s.date)} · COACH ${s.coach_name.toUpperCase()}`,
    items,
    note: s.note,
    noteLabel: `CATATAN COACH · COACH ${s.coach_name.toUpperCase()}`,
  }
}

/** "20/29 MATERI" atau, tanpa denominator andal, "20 MATERI DINILAI" (kontrak: deviasi dicatat di laporan). */
export function materialsFooterLabel(scored: number, total: number | null): string {
  return total != null ? `${scored}/${total} MATERI` : `${scored} MATERI DINILAI`
}

// --- Jadwal minggu depan (kontrak §Jadwal minggu depan, Tahap B) ------------

const DAY_LABEL_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']

export interface NextWeekDayVM {
  label: string
  dateNum: number
  dateISO: string
  hasSession: boolean
  isHoliday: boolean
}

export interface NextWeekBlockVM {
  dayIndex: number
  rowIndex: number
  kind: NextWeekKind
  title: string
  sub: string
}

export interface NextWeekDayListItemVM {
  label: string
  dateNum: number
  hasSession: boolean
  isHoliday: boolean
  sessions: Array<{ kind: NextWeekKind; title: string; sub: string }>
}

export interface NextWeekVM {
  rangeLabel: string
  sessionCountLabel: string
  days: NextWeekDayVM[]
  timeRows: string[]
  blocks: NextWeekBlockVM[]
  byDay: NextWeekDayListItemVM[]
}

/** "16-18" dari "16:00:00"/"18:00:00"; "18.30" bila ada menit (kontrak: "Bersama 18.30" vs "Reguler 16-18"). */
function clockLabel(t: string): string {
  const [hh, mm] = t.split(':')
  const h = String(Number(hh))
  return mm === '00' ? h : `${h}.${mm}`
}

function blockTitle(s: BerandaNextWeek['sessions'][number]): { title: string; sub: string } {
  if (s.kind === 'libur') return { title: s.label, sub: s.cancel_reason ?? '' }
  if (s.kind === 'bersama') return { title: `${s.label} ${clockLabel(s.start)}`, sub: '' }
  return { title: `${s.label} ${clockLabel(s.start)}–${clockLabel(s.end)}`, sub: '' }
}

export function buildNextWeek(nw: BerandaNextWeek | null): NextWeekVM | null {
  if (!nw) return null
  const [, sm, sd] = nw.start.split('-').map(Number)
  const [, em, ed] = nw.end.split('-').map(Number)
  const startMon = MONTHS_SHORT_ID[sm - 1].charAt(0) + MONTHS_SHORT_ID[sm - 1].slice(1).toLowerCase()
  const endMon = MONTHS_SHORT_ID[em - 1].charAt(0) + MONTHS_SHORT_ID[em - 1].slice(1).toLowerCase()
  const year = nw.start.slice(0, 4)
  const rangeLabel = sm === em ? `${sd}–${ed} ${endMon} ${year}` : `${sd} ${startMon}–${ed} ${endMon} ${year}`

  const dayDates: string[] = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(`${nw.start}T00:00:00+07:00`)
    d.setDate(d.getDate() + i)
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
  })

  const liburDates = new Set(nw.sessions.filter((s) => s.kind === 'libur').map((s) => s.date))
  const sessionDates = new Set(nw.sessions.map((s) => s.date))

  const days: NextWeekDayVM[] = dayDates.map((dISO, i) => ({
    label: DAY_LABEL_ID[i],
    dateNum: Number(dISO.slice(8, 10)),
    dateISO: dISO,
    hasSession: sessionDates.has(dISO),
    isHoliday: liburDates.has(dISO),
  }))

  const timeRows = Array.from(new Set(nw.sessions.map((s) => s.start.slice(0, 5)))).sort()
  const rowOf = (start: string) => timeRows.indexOf(start.slice(0, 5))

  const blocks: NextWeekBlockVM[] = nw.sessions.map((s) => {
    const { title, sub } = blockTitle(s)
    return { dayIndex: dayDates.indexOf(s.date), rowIndex: rowOf(s.start), kind: s.kind, title, sub }
  })

  const byDay: NextWeekDayListItemVM[] = days.map((d, i) => ({
    label: d.label,
    dateNum: d.dateNum,
    hasSession: d.hasSession,
    isHoliday: d.isHoliday,
    sessions: nw.sessions
      .filter((s) => s.date === dayDates[i])
      .sort((a, b) => a.start.localeCompare(b.start))
      .map((s) => ({ kind: s.kind, ...blockTitle(s) })),
  }))

  const sessionCount = nw.sessions.filter((s) => s.kind !== 'libur').length
  return { rangeLabel, sessionCountLabel: `${sessionCount} SESI`, days, timeRows, blocks, byDay }
}
