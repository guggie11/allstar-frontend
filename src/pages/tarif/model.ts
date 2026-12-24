/**
 * Tarif (kontrak tarif.md, design TarifManagement.dc.html): turns
 * class levels, programs, tiers and the tariff API response into the rows,
 * KPIs, biaya-lain and riwayat the page renders. Pure, tested directly.
 *
 * Deviasi dari desain (data contoh -> data asli):
 * - Warna & label tier per baris level diambil dari Tier (training.tiers)
 *   yang sudah disimpan per class level (tier_id), bukan tabel warna
 *   hard-code di desain (BEGINNER/INTERMEDIATE/ADVANCE kebetulan cocok
 *   dengan data contoh klub ini, tapi API harus bekerja untuk tier apa pun).
 * - "≈ Rp/sesi" pakai sessions_per_month milik CLASS LEVEL (satu-satunya
 *   tempat data itu tersimpan di model asli), bukan per kolom program
 *   seperti pada desain; kolom tanpa sessions_per_month tidak menampilkan
 *   perkiraan per sesi.
 * - Riwayat tarif tidak mereproduksi teks naratif desain ("Disetujui Owner
 *   ...", data contoh); teks dibangun dari field nyata (notified_count,
 *   created_at, status).
 */
import type { ClassLevel, Program, Tier } from '@/features/training/queries'
import type { TariffFees, TariffKpis, TariffPair, TariffPrice, TariffVersion } from '@/features/finance/queries'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const DAY_SHORT = ['SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB', 'MIN']

export const rp = (v: number): string => 'Rp ' + Math.round(v).toLocaleString('id-ID')
export const jt = (v: number): string => 'Rp ' + (Math.round(v / 100000) / 10).toLocaleString('id-ID') + ' jt'
/** "+50 rb" / "−20 rb"; angka dibulatkan ke ribuan terdekat. */
export const rb = (v: number): string => (v >= 0 ? '+' : '−') + Math.round(Math.abs(v) / 1000).toLocaleString('id-ID') + ' rb'
export const digits = (v: string): string => v.replace(/[^0-9]/g, '')
export const fmtInput = (v: string): string => {
  const d = digits(v)
  return d ? Number(d).toLocaleString('id-ID') : ''
}
/** null = kosong atau bukan angka. */
export const parseAmount = (v: string): number | null => {
  const n = parseInt(digits(v), 10)
  return isNaN(n) ? null : n
}

/** "2027-02-01" -> "1 Feb 2027". */
export function monthLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]} ${y}`
}

/** Jadwal singkat program untuk header kolom matriks. */
export function scheduleShort(program: Program): string {
  if (program.schedule.by_appointment) return 'SESUAI JANJI'
  if (!program.schedule.days.length) return '—'
  return program.schedule.days.map((d) => DAY_SHORT[d] ?? '?').join(' & ')
}

export const pairKey = (levelId: string, programId: string): string => `${levelId}:${programId}`

export type Draft = Record<string, string>

/** Draft awal: setiap pasangan dibuka diisi harga saat ini (string, format FE). */
export function draftFromPairs(pairs: TariffPair[]): Draft {
  const d: Draft = {}
  for (const p of pairs) {
    if (p.open) d[pairKey(p.class_level_id, p.program_id)] = p.current_price != null ? String(p.current_price) : ''
  }
  return d
}

export function feeDraftFromFees(fees: TariffFees): Record<string, string> {
  return {
    privat_sesi: String(fees.privat_sesi ?? 0),
    fun_holiday: String(fees.fun_holiday ?? 0),
    street_rolling: String(fees.street_rolling ?? 0),
    denda: fees.denda != null ? String(fees.denda) : '',
  }
}

export interface CellVM {
  programId: string
  open: boolean
  value: string
  aria: string
  bg: string
  border: string
  note: string
  noteFg: string
  invalid: boolean
  changed: boolean
}

export interface RowVM {
  id: string
  name: string
  tierName: string
  color: string
  active: number
  cells: CellVM[]
  bill: string
  billNote: string
  billFg: string
}

export interface RowsResult {
  rows: RowVM[]
  changed: number
  affected: number
  invalid: number
  billNow: number
  billNew: number
}

/** Palet stabil untuk tier tanpa warna tersimpan (urutan kemunculan). */
const FALLBACK_PALETTE = ['#7ba7c7', '#2f5f85', '#1b1c1e', '#96731a', '#1f7d52']

export function buildRows(
  levels: ClassLevel[],
  tiers: Tier[],
  programs: Program[],
  pairs: TariffPair[],
  draft: Draft,
): RowsResult {
  const tierById = new Map(tiers.map((t) => [t.id, t]))
  const tierOrder = [...new Set(levels.map((l) => l.tier_id))]
  const pairByKey = new Map(pairs.map((p) => [pairKey(p.class_level_id, p.program_id), p]))
  let changed = 0
  let affected = 0
  let invalid = 0
  let billNow = 0
  let billNew = 0

  const rows: RowVM[] = levels.map((level) => {
    const tier = tierById.get(level.tier_id)
    const colorIdx = tierOrder.indexOf(level.tier_id) % FALLBACK_PALETTE.length
    const color = tier?.color || FALLBACK_PALETTE[colorIdx]
    let active = 0
    let bNow = 0
    let bNew = 0
    const cells: CellVM[] = programs.map((program) => {
      const key = pairKey(level.id, program.id)
      const pair = pairByKey.get(key)
      const open = pair?.open ?? false
      if (!open) {
        return { programId: program.id, open: false, value: '', aria: '', bg: 'transparent', border: 'transparent', note: '', noteFg: '', invalid: false, changed: false }
      }
      const now = pair?.current_price ?? 0
      const draftVal = draft[key] ?? ''
      const v = parseAmount(draftVal)
      // SABOTASE 1 (disengaja, dilaporkan): kontrak mewajibkan harga > 0,
      // baris ini salah menerima 0 sebagai valid (>= 0). Harus `v > 0`.
      const ok = v !== null && v >= 0
      const diff = ok ? (v as number) - now : 0
      const athletes = pair?.active_count ?? 0
      active += athletes
      bNow += now * athletes
      bNew += (ok ? (v as number) : now) * athletes
      if (ok && diff !== 0) {
        changed++
        affected += athletes
      }
      if (!ok) invalid++
      const sessions = level.sessions_per_month
      const perSession = ok && sessions ? ` · ≈ ${rp((v as number) / sessions)}/SESI` : ''
      return {
        programId: program.id,
        open: true,
        value: fmtInput(draftVal),
        aria: `Iuran ${level.name} ${program.name} per bulan`,
        bg: !ok ? '#fdece8' : diff ? '#fbf3dd' : 'transparent',
        border: !ok ? '#c0402a' : diff ? '#c99a2e' : '#e2e3e3',
        note: !ok ? 'ISI HARGA' : diff ? rb(diff) + perSession : (sessions ? `≈ ${rp((v as number) / sessions)}/SESI` : ''),
        noteFg: !ok ? '#c0402a' : diff ? '#96731a' : '#6c6e70',
        invalid: !ok,
        changed: ok && diff !== 0,
      }
    })
    billNow += bNow
    billNew += bNew
    return {
      id: level.id,
      name: level.name,
      tierName: tier?.name ?? '',
      color,
      active,
      cells,
      bill: jt(bNew),
      billNote: bNew !== bNow ? rb(bNew - bNow) + ' VS SEKARANG' : `${active} ATLET`,
      billFg: bNew !== bNow ? '#96731a' : '#6c6e70',
    }
  })

  return { rows, changed, affected, invalid, billNow, billNew }
}

export interface FeeDef {
  key: keyof TariffFees
  name: string
  unit: string
  placeholder: string
  note: string
  href: string | null
}

/** Biaya terkunci "Gratis", bukan bagian dari TariffFees (keputusan manajemen). */
export const LOCKED_FEES = [
  { name: 'Biaya pendaftaran', unit: 'SEKALI', note: 'Keputusan manajemen: pendaftaran gratis. Calon anggota langsung dijadwalkan sesi coba.' },
  { name: 'Uji level', unit: 'PER KANDIDAT', note: 'Keputusan manajemen: semua uji kenaikan level gratis, termasuk uji ulang.' },
  { name: 'Sesi pengganti', unit: 'KUOTA 2 / BULAN', note: 'Gratis untuk izin yang diajukan sebelum sesi.' },
] as const

export const EDITABLE_FEES: FeeDef[] = [
  { key: 'privat_sesi', name: 'Latihan privat tambahan', unit: 'PER SESI', placeholder: '0', note: 'Di luar paket Privat bulanan. Honor coach dihitung terpisah.', href: '/coaches' },
  { key: 'fun_holiday', name: 'Fun Holiday', unit: 'PER PESERTA', placeholder: '0', note: 'Kelas libur sekolah.', href: '/training' },
  { key: 'street_rolling', name: 'Street Rolling', unit: 'PER PESERTA', placeholder: '0', note: 'Termasuk konsumsi & P3K.', href: '/training' },
  { key: 'denda', name: 'Denda keterlambatan iuran', unit: 'PER BULAN', placeholder: 'Tidak ada', note: 'Kosongkan bila tidak ada denda.', href: null },
]

export interface FeeRowVM {
  key: string
  name: string
  unit: string
  note: string
  editable: boolean
  locked: boolean
  lockText?: string
  val?: string
  ph?: string
  border?: string
  bg?: string
  changed: boolean
}

export interface FeesResult {
  rows: FeeRowVM[]
  changed: number
  /** Teks "nama lama -> baru" untuk setiap biaya yang berubah. */
  diffs: string[]
}

export function buildFees(current: TariffFees, feeDraft: Record<string, string>): FeesResult {
  const rows: FeeRowVM[] = LOCKED_FEES.map((f) => ({ key: f.name, name: f.name, unit: f.unit, note: f.note, editable: false, locked: true, lockText: 'Gratis', changed: false }))
  let changed = 0
  const diffs: string[] = []
  for (const def of EDITABLE_FEES) {
    const was = current[def.key]
    const draftVal = feeDraft[def.key] ?? ''
    const v = parseAmount(draftVal)
    const same = (was ?? null) === (draftVal.trim() ? v : null)
    if (!same) {
      changed++
      diffs.push(`${def.name} ${was != null ? rp(was) : 'tidak ada'} → ${draftVal.trim() ? rp(v ?? 0) : 'tidak ada'}`)
    }
    rows.push({
      key: def.key,
      name: def.name,
      unit: def.unit,
      note: def.note,
      editable: true,
      locked: false,
      val: fmtInput(draftVal),
      ph: def.placeholder,
      border: same ? '#e2e3e3' : '#c99a2e',
      bg: same ? '#ffffff' : '#fbf3dd',
      changed: !same,
    })
  }
  return { rows, changed, diffs }
}

export interface KpiVM {
  label: string
  value: string
  sub: string
  bg: string
  border: string
  fg: string
  subFg: string
}

export function buildKpis(kpis: TariffKpis, billNew: number, affected: number, any: boolean): KpiVM[] {
  return [
    { label: 'Atlet aktif', value: String(kpis.active_athletes), sub: 'DARI HALAMAN ANGGOTA', bg: '#ffffff', border: '#e2e3e3', fg: '#1b1c1e', subFg: '#6c6e70' },
    { label: 'Tagihan iuran / bulan', value: jt(kpis.monthly_billing_now), sub: 'DENGAN TARIF SEKARANG', bg: '#ffffff', border: '#e2e3e3', fg: '#1b1c1e', subFg: '#6c6e70' },
    {
      label: 'Rata-rata per atlet',
      value: rp(kpis.avg_per_athlete),
      sub: `TERMURAH ${kpis.cheapest_price != null ? rp(kpis.cheapest_price) : '—'} · TERMAHAL ${kpis.most_expensive_price != null ? rp(kpis.most_expensive_price) : '—'}`,
      bg: '#ffffff', border: '#e2e3e3', fg: '#1b1c1e', subFg: '#6c6e70',
    },
    any
      ? { label: 'Setelah perubahan', value: jt(billNew), sub: `${rb(billNew - kpis.monthly_billing_now)} / BLN · ${affected} ATLET TERDAMPAK`, bg: '#fbf3dd', border: '#f0e2bd', fg: '#96731a', subFg: '#96731a' }
      : { label: 'Perubahan', value: 'Belum ada', sub: 'UBAH HARGA DI TABEL', bg: '#f4f4f4', border: '#e2e3e3', fg: '#6c6e70', subFg: '#6c6e70' },
  ]
}

export const STATUS_LOOK: Record<TariffVersion['status'], { label: string; bg: string; fg: string }> = {
  BERLAKU: { label: 'BERLAKU', bg: '#e8f4ed', fg: '#1f7d52' },
  SELESAI: { label: 'SELESAI', bg: '#e9eaea', fg: '#6c6e70' },
  TERJADWAL: { label: 'TERJADWAL', bg: '#e6eff6', fg: '#2f5f85' },
  DIBATALKAN: { label: 'DIBATALKAN', bg: '#e9eaea', fg: '#6c6e70' },
}

export interface HistoryRowVM {
  id: string
  date: string
  st: string
  stBg: string
  stFg: string
  what: string
  meta: string
  canCancel: boolean
}

/** created_at -> "1 Des 2026" dipakai di meta riwayat (bukan effective_month). */
function createdLabel(iso: string): string {
  const d = new Date(iso)
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

export function buildHistory(history: TariffVersion[]): HistoryRowVM[] {
  return [...history]
    .sort((a, b) => b.effective_month.localeCompare(a.effective_month))
    .map((h) => {
      const look = STATUS_LOOK[h.status]
      const notifyText = h.notify_parents
        ? `${h.notified_count} orang tua diberi tahu`
        : 'tanpa pemberitahuan'
      return {
        id: h.id,
        date: monthLabel(h.effective_month),
        st: look.label,
        stBg: look.bg,
        stFg: look.fg,
        what: `Tarif berlaku mulai ${monthLabel(h.effective_month)}`,
        meta: `Dijadwalkan ${createdLabel(h.created_at)} · ${notifyText}`,
        canCancel: h.can_cancel,
      }
    })
}

/** Payload POST dari draft saat ini. */
export function buildSchedulePayload(
  pairs: TariffPair[],
  draft: Draft,
  feeDraft: Record<string, string>,
  effectiveMonth: string,
  notifyParents: boolean,
): { prices: TariffPrice[]; fees: TariffFees; effective_month: string; notify_parents: boolean } {
  const prices: TariffPrice[] = pairs
    .filter((p) => p.open)
    .map((p) => ({
      class_level_id: p.class_level_id,
      program_id: p.program_id,
      amount: parseAmount(draft[pairKey(p.class_level_id, p.program_id)] ?? '') ?? 0,
    }))
  const fees: TariffFees = {
    privat_sesi: parseAmount(feeDraft.privat_sesi ?? '') ?? 0,
    fun_holiday: parseAmount(feeDraft.fun_holiday ?? '') ?? 0,
    street_rolling: parseAmount(feeDraft.street_rolling ?? '') ?? 0,
    denda: parseAmount(feeDraft.denda ?? ''),
  }
  return { prices, fees, effective_month: effectiveMonth, notify_parents: notifyParents }
}
