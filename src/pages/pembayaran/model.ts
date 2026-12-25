/**
 * Pembayaran (orang tua), kontrak pembayaran.md, desain Pembayaran.dc.html.
 * Fungsi murni: ubah respons `/family/payments` (shapes verified against
 * pb-backend commit a3d43b5) + draft lokal (anak ditampilkan, tagihan
 * dipilih, form bayar) jadi bentuk-tampil, diuji langsung tanpa render.
 */
import type { ActiveBill, PaymentHistoryItem, PaymentKid, PaymentSummary, RulePrice } from '@/features/finance/queries'

export const rp = (v: number): string => 'Rp ' + Math.round(v).toLocaleString('id-ID')

const MONTHS_LONG = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

/** "2026-12-25" (WIB "today" ISO) -> "Desember 2026", untuk label kartu anak
 *  (desain: "Desember 2026" di tempat "Bulan ini"). */
export function currentMonthLabel(todayISO: string): string {
  const [y, m] = todayISO.split('-').map(Number)
  return `${MONTHS_LONG[m - 1]} ${y}`
}

const STATUS_LOOK: Record<PaymentKid['status'], [string, string, string] | null> = {
  lunas: ['LUNAS', '#e8f5ee', '#1f7d52'],
  menunggu: ['MENUNGGU VERIFIKASI', '#fff3df', '#8a5a00'],
  terlambat: ['TERLAMBAT', '#fdece8', '#b53a22'],
  belum: ['BELUM JATUH TEMPO', '#f4f4f4', '#4a4c4e'],
  dispensasi: ['DISPENSASI', '#eaf1f7', '#4a6f8c'],
  none: ['—', '#f4f4f4', '#6c6e70'],
}

export interface KidChipVM {
  id: string
  name: string
  initials: string
  color: string
  pressed: boolean
}

export function buildKidChips(kids: PaymentKid[], shown: Set<string>): KidChipVM[] {
  const all = shown.size === 0 || kids.every((k) => shown.has(k.athlete_id))
  return [{ id: '', name: 'Semua anak', initials: '', color: '', pressed: all }].concat(
    kids.map((k) => ({
      id: k.athlete_id,
      name: k.name.split(' ')[0],
      initials: k.initials,
      color: k.color,
      pressed: !all && shown.has(k.athlete_id),
    })),
  )
}

export interface KidCardVM {
  id: string
  name: string
  initials: string
  color: string
  klass: string
  fee: string
  status: string
  stBg: string
  stFg: string
}

export function buildKidCards(kids: PaymentKid[]): KidCardVM[] {
  return kids.map((k) => {
    const [label, bg, fg] = STATUS_LOOK[k.status] ?? STATUS_LOOK.none!
    return {
      id: k.athlete_id,
      name: k.name,
      initials: k.initials,
      color: k.color,
      klass: k.class_text ?? '—',
      fee: k.fee_month != null ? rp(k.fee_month) : '—',
      status: label,
      stBg: bg,
      stFg: fg,
    }
  })
}

export interface SummaryVM {
  total: string
  late: string
  lateColor: string
  pending: string
}

export function buildSummary(summary: PaymentSummary): SummaryVM {
  return {
    total: rp(summary.total_unpaid),
    late: summary.late_text,
    lateColor: summary.late_text === 'Tidak ada tagihan terlambat' ? '#7fd1a6' : '#ff8a73',
    pending: summary.pending_amount
      ? `${rp(summary.pending_amount)} MENUNGGU VERIFIKASI ADMIN`
      : summary.next_due
        ? `JATUH TEMPO BERIKUTNYA · ${summary.next_due}`
        : '',
  }
}

export interface BillVM {
  id: string
  athleteId: string
  init: string
  color: string
  title: string
  sub: string
  amount: string
  note: string
  noteDisplay: boolean
  status: string
  stBg: string
  stFg: string
  checked: boolean
  locked: boolean
  border: string
  bg: string
  aria: string
}

/** Filter oleh anak yang sedang ditampilkan (chip), lalu bangun baris tampil. */
export function buildBills(bills: ActiveBill[], shownKids: Set<string>, kidsAll: PaymentKid[], picked: Record<string, boolean>): BillVM[] {
  const all = shownKids.size === 0 || kidsAll.every((k) => shownKids.has(k.athlete_id))
  return bills
    .filter((b) => all || shownKids.has(b.athlete_id))
    .map((b) => {
      const locked = b.status === 'menunggu'
      const late = b.status === 'terlambat'
      const on = !!picked[b.invoice_id] && !locked
      return {
        id: b.invoice_id,
        athleteId: b.athlete_id,
        init: b.athlete_initials,
        color: b.color,
        title: `${b.athlete_name.split(' ')[0]} · ${b.title}`,
        sub: b.program_level_text,
        amount: rp(b.amount),
        note: locked ? '' : (b.reject_reason ?? ''),
        noteDisplay: !locked && Boolean(b.reject_reason),
        status: locked ? 'MENUNGGU VERIFIKASI' : late ? 'TERLAMBAT' : 'BELUM JATUH TEMPO',
        stBg: locked ? '#fff3df' : late ? '#fdece8' : '#f4f4f4',
        stFg: locked ? '#8a5a00' : late ? '#b53a22' : '#4a4c4e',
        checked: on,
        locked,
        border: on ? '#1b1c1e' : late && !locked ? '#f0c4b8' : '#e2e3e3',
        bg: late && !locked ? '#fffaf8' : '#ffffff',
        aria: `Pilih ${b.athlete_name.split(' ')[0]} ${b.title}`,
      }
    })
}

export interface PickSummaryVM {
  label: string
  btn: string
  disabled: boolean
  btnBg: string
}

export function buildPickSummary(chosen: ActiveBill[], accent: string): PickSummaryVM {
  if (!chosen.length) return { label: 'Belum ada tagihan dipilih', btn: 'Bayar', disabled: true, btnBg: '#a3a5a7' }
  const names = [...new Set(chosen.map((b) => b.athlete_name.split(' ')[0]))].join(' & ')
  const total = chosen.reduce((n, b) => n + b.amount, 0)
  return { label: `${chosen.length} tagihan dipilih (${names})`, btn: `Bayar ${rp(total)}`, disabled: false, btnBg: accent }
}

/** Referensi transfer: IURAN-{inisial anak...}-{bulan singkat...} (desain). */
export function buildReference(chosen: ActiveBill[], monthShortOf: (title: string) => string): string {
  if (!chosen.length) return ''
  const inits = [...new Set(chosen.map((b) => b.athlete_initials))]
  const months = [...new Set(chosen.map((b) => monthShortOf(b.title)))]
  return `IURAN-${inits.join('-')}-${months.join('')}`
}

export interface HistoryRowVM {
  id: string
  date: string
  title: string
  kids: string
  amount: string
  status: string
  stBg: string
  stFg: string
  reason: string
  reasonDisplay: boolean
  receiptDisplay: boolean
}

const HIST_LOOK: Record<string, [string, string, string]> = {
  diterima: ['TERVERIFIKASI', '#e8f5ee', '#1f7d52'],
  ditolak: ['DITOLAK', '#fdece8', '#b53a22'],
  menunggu: ['MENUNGGU VERIFIKASI', '#fff3df', '#8a5a00'],
}

/**
 * Per-kid filter uses the backend's real `kid_ids` (owner follow-up: this
 * replaces an earlier best-effort substring match on `kids_text`, which had
 * no stable id to filter on before the backend added one).
 */
export function buildHistory(history: PaymentHistoryItem[], shownKids: Set<string>, kidsAll: PaymentKid[]): HistoryRowVM[] {
  const all = shownKids.size === 0 || kidsAll.every((k) => shownKids.has(k.athlete_id))
  return history
    .filter((h) => all || h.kid_ids.some((id) => shownKids.has(id)))
    .map((h) => {
      const [label, bg, fg] = HIST_LOOK[h.status] ?? HIST_LOOK.menunggu!
      return {
        id: h.submission_id,
        date: h.date,
        title: h.title,
        kids: h.kids_text,
        amount: rp(h.amount),
        status: label,
        stBg: bg,
        stFg: fg,
        reason: h.status === 'ditolak' ? (h.reject_reason ?? '') : '',
        reasonDisplay: h.status === 'ditolak',
        receiptDisplay: h.status === 'diterima' && h.receipt_available,
      }
    })
}

export interface RateRowVM {
  label: string
  amount: string
}

export function buildRates(prices: RulePrice[]): RateRowVM[] {
  return prices.map((r) => ({ label: r.class_level_name ? `${r.program_name} ${r.class_level_name}` : r.program_name, amount: rp(r.amount) }))
}

/** Validasi form bayar — pesan Indonesia, mis. kontrak §Domain "Rules". */
export function validatePaymentForm(opts: {
  chosenCount: number
  file: File | null
  senderName: string
  transferDate: string
  todayISO: string
}): string {
  if (opts.chosenCount === 0) return 'Pilih tagihan dulu.'
  if (!opts.senderName.trim()) return 'Isi nama pengirim.'
  if (!opts.transferDate) return 'Isi tanggal transfer.'
  if (opts.transferDate > opts.todayISO) return 'Tanggal transfer tidak boleh di masa depan.'
  if (!opts.file) return 'Unggah bukti transfer dulu.'
  return ''
}

const ALLOWED_PROOF_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
const MAX_PROOF_BYTES = 10 * 1024 * 1024

/** Validasi file sebelum dipasang ke draft (kontrak: jpg/png/webp/pdf, <=10 MB). */
export function validateProofFile(file: File): string {
  if (!ALLOWED_PROOF_TYPES.includes(file.type)) return 'Format harus JPG, PNG, WEBP, atau PDF.'
  if (file.size > MAX_PROOF_BYTES) return 'Ukuran file maksimal 10 MB.'
  return ''
}
