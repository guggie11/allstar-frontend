/**
 * Keuangan · Honor & gaji — Tahap 1 (kontrak honor-tahap1.md, design
 * HonorManagement.dc.html: sidebar "Aturan honor", cycle card, "Komponen
 * honor" table). Pure view-model helpers, tested directly.
 *
 * Deviasi dari desain (data contoh -> Tahap 1 nyata):
 * - Desain penuh (HonorManagement.dc.html) juga menampilkan "Penerima"
 *   (daftar + slip per orang), KPI honor/bulan, tombol "Unduh rekap" dan
 *   alur persetujuan Owner. Itu semua perhitungan periode (Tahap 2) dan
 *   sengaja TIDAK dibangun di sini — honor-tahap1.md membatasi scope ke
 *   kontrak + komponen + siklus saja.
 */
import type {
  Cutoff,
  ManualLineInput,
  ManualLineKind,
  PayCycle,
  Payday,
  PayrollComponent,
  PayrollCorrection,
  PayrollKPIs,
  PayrollManualLine,
  PayrollPersonDetail,
  PayrollPersonRow,
  PayrollPersonStatus,
  PayrollRunStatus,
  PayrollSessionRow,
  PayrollSlipLine,
} from '@/features/payroll/queries'
import { digits, fmtInput, monthLabel, parseAmount, rp } from '../coaches/payroll-model'

export const CYCLE_OPTIONS: { value: PayCycle; label: string }[] = [
  { value: 'mingguan', label: 'Mingguan' },
  { value: 'duamingguan', label: 'Dua mingguan' },
  { value: 'bulanan', label: 'Bulanan' },
]

const CUTOFF_LABEL: Record<Cutoff, string> = {
  tgl25: 'Tanggal 25', tgl20: 'Tanggal 20', akhir: 'Akhir bulan',
  jumat: 'Jumat', sabtu: 'Sabtu', minggu: 'Minggu',
}
const PAYDAY_LABEL: Record<Payday, string> = {
  tgl31: 'Tanggal 31', tgl28: 'Tanggal 28', tgl1: 'Tanggal 1',
  senin: 'Senin', selasa: 'Selasa', rabu: 'Rabu',
}

export function cutoffOptions(cycle: PayCycle): { value: Cutoff; label: string }[] {
  const codes: Cutoff[] = cycle === 'bulanan' ? ['tgl25', 'tgl20', 'akhir'] : ['jumat', 'sabtu', 'minggu']
  return codes.map((value) => ({ value, label: CUTOFF_LABEL[value] }))
}
export function paydayOptions(cycle: PayCycle): { value: Payday; label: string }[] {
  const codes: Payday[] = cycle === 'bulanan' ? ['tgl31', 'tgl28', 'tgl1'] : ['senin', 'selasa', 'rabu']
  return codes.map((value) => ({ value, label: PAYDAY_LABEL[value] }))
}
/** Default cutoff/payday when a cycle is first selected (honor-tahap1.md default bulanan/tgl25/tgl31). */
export function defaultsForCycle(cycle: PayCycle): { cutoff: Cutoff; payday: Payday } {
  return cycle === 'bulanan' ? { cutoff: 'tgl25', payday: 'tgl31' } : { cutoff: 'jumat', payday: 'senin' }
}
export function cutoffLabel(v: string): string {
  return CUTOFF_LABEL[v as Cutoff] ?? v
}
export function paydayLabel(v: string): string {
  return PAYDAY_LABEL[v as Payday] ?? v
}
export function cycleLabel(v: PayCycle): string {
  return CYCLE_OPTIONS.find((o) => o.value === v)?.label ?? v
}

export { digits, fmtInput, monthLabel, parseAmount, rp }

export interface ComponentRowVM {
  code: string
  name: string
  type: PayrollComponent['type']
  typeBg: string
  typeFg: string
  editable: boolean
  fixedText: string
  prefix: string
  unit: string
  val: string
  border: string
  bg: string
  changed: boolean
  used: number
  /** SUMBER ANGKA column (design HonorManagement.dc.html): where the
   *  amount comes from, e.g. "Absensi coach", "Input manual". */
  source: string
  /** No default rate set at all (ignoring any in-progress draft) — render
   *  the amber "Belum diatur" state, in both read-only AND edit mode
   *  (review fix: the edit-mode input used to show no hint at all). */
  unset: boolean
}

const TYPE_LOOK: Record<PayrollComponent['type'], [string, string]> = {
  TETAP: ['#e9eaea', '#4a4c4e'],
  SATUAN: ['#e6eff6', '#2f5f85'],
  PERSEN: ['#e6eff6', '#2f5f85'],
  BONUS: ['#e8f4ed', '#1f7d52'],
  POTONGAN: ['#fdece8', '#c0402a'],
}

/** gp is per-contract (edited in Kontrak & honor), ks is manual with no rate: both read-only here. */
const NOT_RATE_EDITABLE = new Set(['gp', 'ks'])

export function buildComponentRows(components: PayrollComponent[], draft: Record<string, string>): ComponentRowVM[] {
  return [...components]
    .sort((a, b) => a.order_index - b.order_index)
    .map((c) => {
      const editable = !NOT_RATE_EDITABLE.has(c.code)
      const draftVal = draft[c.code]
      const hasDraft = draftVal !== undefined
      const shown = hasDraft ? draftVal : c.default_rate != null ? String(c.default_rate) : ''
      const changed = editable && hasDraft && parseAmount(draftVal) !== c.default_rate
      const unset = editable && c.default_rate == null
      return {
        code: c.code,
        name: c.name,
        type: c.type,
        typeBg: TYPE_LOOK[c.type][0],
        typeFg: TYPE_LOOK[c.type][1],
        editable,
        fixedText: editable ? '' : c.code === 'gp' ? 'Per orang, sesuai kontrak' : 'Nominal per kejadian, diisi manual di slip',
        prefix: c.type === 'PERSEN' ? '' : 'Rp',
        unit: c.type === 'PERSEN' ? '%' : c.unit ?? '',
        val: shown === '' ? '' : fmtInput(shown),
        border: changed ? '#c99a2e' : unset ? '#c99a2e' : '#e2e3e3',
        bg: changed ? '#fbf3dd' : unset ? '#fbf3dd' : '#ffffff',
        changed,
        used: c.used_count,
        source: c.source,
        unset,
      }
    })
}

export interface CycleCardVM {
  periodLabel: string
  periodSub: string
  scheduledNotice: string | null
}

export function buildCycleCard(
  period: { start: string; end: string; payday: string },
  cutoff: string,
  payday: string,
  scheduled: { cycle: PayCycle; cutoff: string; payday: string; effective_from: string } | null,
): CycleCardVM {
  const periodLabel = `${monthLabel(period.start)} – ${monthLabel(period.end)}`
  const periodSub = `Tutup hitung ${cutoffLabel(cutoff).toLowerCase()} · dibayar ${paydayLabel(payday).toLowerCase()}`
  const scheduledNotice = scheduled
    ? `Perubahan siklus terjadwal: ${cycleLabel(scheduled.cycle)} · tutup hitung ${cutoffLabel(scheduled.cutoff).toLowerCase()} · dibayar ${paydayLabel(scheduled.payday).toLowerCase()}, berlaku mulai ${monthLabel(scheduled.effective_from)}.`
    : null
  return { periodLabel, periodSub, scheduledNotice }
}

// ── Tahap 2: KPI, Penerima, slip, baris manual, tahap persetujuan ─────────

/** "Rp 14,5 jt" — same compact form as the design's `jt()` helper. */
export function rpJt(v: number): string {
  return 'Rp ' + (Math.round(v / 100000) / 10).toLocaleString('id-ID') + ' jt'
}

export interface KpiCardVM {
  label: string
  value: string
  sub: string
  bg: string
  fg: string
  border: string
  labelFg: string
  subFg: string
}

export function buildKpis(kpis: PayrollKPIs, peopleCount: number, coachCount: number, staffCount: number): KpiCardVM[] {
  return [
    { label: 'Total periode ini', value: rpJt(kpis.total), sub: `${peopleCount} PENERIMA`, bg: '#1b1c1e', fg: '#ffffff', border: '#1b1c1e', labelFg: '#c9cacb', subFg: '#c9cacb' },
    { label: 'Honor coach', value: rpJt(kpis.honor_coach), sub: `${coachCount} COACH`, bg: '#ffffff', fg: '#1b1c1e', border: '#e2e3e3', labelFg: '#6c6e70', subFg: '#6c6e70' },
    { label: 'Gaji pegawai lain', value: rpJt(kpis.gaji_pegawai), sub: `${staffCount} ORANG`, bg: '#ffffff', fg: '#1b1c1e', border: '#e2e3e3', labelFg: '#6c6e70', subFg: '#6c6e70' },
    {
      label: 'Bonus juara lomba', value: rp(kpis.bonus), sub: kpis.bonus ? 'BARIS MANUAL' : 'TIDAK ADA BULAN INI',
      bg: '#e8f4ed', fg: '#1f7d52', border: '#c6e5d3', labelFg: '#4a4c4e', subFg: '#1f7d52',
    },
    { label: 'Potongan', value: rp(kpis.potongan), sub: 'ABSEN & KASBON', bg: '#fdece8', fg: '#c0402a', border: '#f3d3ca', labelFg: '#4a4c4e', subFg: '#c0402a' },
  ]
}

const SCHEME_LOOK: Record<string, [string, string]> = {
  'CAMPURAN': ['#fdece8', '#c0402a'],
  'GAJI TETAP': ['#e9eaea', '#4a4c4e'],
  'PER SESI': ['#e6eff6', '#2f5f85'],
  'PER EVENT': ['#e6eff6', '#2f5f85'],
  'BELUM DIATUR': ['#fbf3dd', '#96731a'],
}
const PERSON_STATUS_LOOK: Record<PayrollPersonStatus, [string, string, string]> = {
  draf: ['DRAF', '#f4f4f4', '#4a4c4e'],
  diajukan: ['DI OWNER', '#e6eff6', '#2f5f85'],
  disetujui: ['DISETUJUI', '#e8f4ed', '#1f7d52'],
  'BELUM DIATUR': ['BELUM DIATUR', '#fbf3dd', '#96731a'],
}
/** Amber "KOREKSI" chip overrides the draf status while a correction is
 *  pending for that person (design HonorManagement.dc.html STP: koreksi). */
const KOREKSI_STATUS_LOOK: [string, string, string] = ['KOREKSI', '#fbf3dd', '#96731a']

export function initials(name: string): string {
  return name
    .replace(/[[\]]/g, '')
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

const AVATAR_PALETTE = ['#1b1c1e', '#d8452a', '#2f5f85', '#3d6f96', '#4a4c4e', '#96731a', '#6c6e70', '#55575a']
/** Stable color per id, so the same person always gets the same avatar color across renders. */
export function avatarColor(id: string): string {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return AVATAR_PALETTE[h % AVATAR_PALETTE.length]
}

export interface PersonRowVM {
  key: string
  personType: 'coach' | 'staff'
  id: string
  name: string
  role: string
  init: string
  av: string
  scheme: string
  schemeBg: string
  schemeFg: string
  compText: string
  total: string
  noCheckinText: string
  st: string
  stBg: string
  stFg: string
  selected: boolean
  pendingCorrections: number
}

export function buildPeopleRows(people: PayrollPersonRow[], selectedKey: string | null): PersonRowVM[] {
  return people.map((p) => {
    const key = `${p.person_type}:${p.id}`
    const sch = SCHEME_LOOK[p.scheme] ?? SCHEME_LOOK['BELUM DIATUR']
    const hasKoreksi = p.status === 'draf' && (p.pending_corrections ?? 0) > 0
    const st = hasKoreksi ? KOREKSI_STATUS_LOOK : PERSON_STATUS_LOOK[p.status]
    return {
      key,
      personType: p.person_type,
      id: p.id,
      name: p.name,
      role: p.role,
      init: initials(p.name),
      av: avatarColor(p.id),
      scheme: p.scheme,
      schemeBg: sch[0],
      schemeFg: sch[1],
      compText: p.component_summary,
      total: rp(p.total),
      noCheckinText: p.no_checkin_count > 0 ? `${p.no_checkin_count} TANPA ABSEN MASUK` : '',
      st: st[0],
      stBg: st[1],
      stFg: st[2],
      selected: key === selectedKey,
      pendingCorrections: p.pending_corrections ?? 0,
    }
  })
}

export function filterPeople(rows: PersonRowVM[], group: 'semua' | 'coach' | 'staff'): PersonRowVM[] {
  return group === 'semua' ? rows : rows.filter((r) => r.personType === group)
}

export function buildGroupTabs(
  people: PayrollPersonRow[],
  group: 'semua' | 'coach' | 'staff',
): Array<{ key: 'semua' | 'coach' | 'staff'; label: string; count: number; selected: boolean }> {
  return [
    { key: 'semua' as const, label: 'Semua' },
    { key: 'coach' as const, label: 'Coach' },
    { key: 'staff' as const, label: 'Pegawai lain' },
  ].map((g) => ({
    ...g,
    count: g.key === 'semua' ? people.length : people.filter((p) => p.person_type === g.key).length,
    selected: g.key === group,
  }))
}

/** Chip category per component code, derived from the catalog (payroll.components);
 *  manual lines (code === null) always show MANUAL. */
const LINE_CATEGORY_LOOK: Record<string, [string, string]> = {
  TETAP: ['#e9eaea', '#4a4c4e'],
  SATUAN: ['#e6eff6', '#2f5f85'],
  PERSEN: ['#e6eff6', '#2f5f85'],
  BONUS: ['#e8f4ed', '#1f7d52'],
  POTONGAN: ['#fdece8', '#c0402a'],
  MANUAL: ['#fbf3dd', '#96731a'],
}

export interface SlipLineVM {
  key: string
  name: string
  type: string
  typeBg: string
  typeFg: string
  amount: string
  fg: string
  calc: string
}

/** `catalogByCode` maps a component code to its category (TETAP/SATUAN/…) from payroll.components. */
export function buildSlipLines(lines: PayrollSlipLine[], catalogByCode: Record<string, string>): SlipLineVM[] {
  return lines.map((l, i) => {
    const category = (l.code && catalogByCode[l.code]) || 'SATUAN'
    const t = LINE_CATEGORY_LOOK[category] ?? LINE_CATEGORY_LOOK.SATUAN
    return {
      key: `${l.code ?? l.type}-${i}`,
      name: l.name,
      type: category,
      typeBg: t[0],
      typeFg: t[1],
      amount: l.amount === 0 ? '—' : rp(l.amount),
      fg: l.amount < 0 ? '#c0402a' : category === 'BONUS' ? '#1f7d52' : '#1b1c1e',
      calc: l.calc,
    }
  })
}

export interface ManualLineVM {
  id: string
  name: string
  amount: string
  fg: string
  note: string
  calc: string
}

const MANUAL_KIND_LABEL: Record<ManualLineKind, string> = {
  lembur: 'Lembur',
  bonus: 'Bonus lain',
  kasbon: 'Kasbon',
  potongan: 'Potongan lain',
  komponen: 'Komponen lain',
}

/** `catalogNameByCode` maps a component code to its display name, for kind === 'komponen'. */
export function buildManualLines(lines: PayrollManualLine[], catalogNameByCode: Record<string, string>): ManualLineVM[] {
  return lines.map((l) => ({
    id: l.id,
    name: l.kind === 'komponen' && l.code ? (catalogNameByCode[l.code] ?? l.code) : MANUAL_KIND_LABEL[l.kind],
    amount: rp(l.amount),
    fg: l.amount < 0 ? '#c0402a' : '#1b1c1e',
    note: l.note,
    calc: l.calc,
  }))
}

export function buildSessionNote(sessions: PayrollSessionRow[]): string | null {
  const flagged = sessions.filter((s) => s.no_checkin)
  if (flagged.length === 0) return null
  const dates = flagged.slice(0, 3).map((s) => monthLabel(s.date))
  return `${flagged.length} sesi tanpa absen masuk: ${dates.join(', ')}${flagged.length > 3 ? ', …' : ''}. Mohon dicek sebelum diajukan.`
}

export const MANUAL_KIND_OPTIONS: { value: ManualLineKind; label: string; placeholder: string }[] = [
  { value: 'lembur', label: 'Lembur (jam)', placeholder: 'Jam' },
  { value: 'bonus', label: 'Bonus lain', placeholder: 'Rp' },
  { value: 'kasbon', label: 'Kasbon', placeholder: 'Rp' },
  { value: 'potongan', label: 'Potongan lain', placeholder: 'Rp' },
  { value: 'komponen', label: 'Komponen lain', placeholder: 'Rp' },
]

/** Quantity-field unit label for a selected 'komponen' code, e.g. "kali"
 *  for `pa` or "medali" for `emas` — derived from the catalog's `unit`
 *  (e.g. "/kali") by stripping the leading slash. pv has no quantity field
 *  at all (see index.tsx) so it never reaches here in practice; the 'Rp'
 *  fallback only covers an unexpected missing/unset catalog unit. */
export function komponenQtyUnitLabel(unit: string | null | undefined): string {
  if (!unit) return 'Rp'
  return unit.replace(/^\//, '')
}

export interface ManualFormState {
  kind: ManualLineKind
  val: string
  code: string
  /** komponen 'pv' only: rupiah base the percent is applied to. */
  base: string
  note: string
}

export const EMPTY_MANUAL_FORM: ManualFormState = { kind: 'lembur', val: '', code: '', base: '', note: '' }

/** Validates the manual-line form; returns an Indonesian error, or null if it's ready to submit. */
export function validateManualForm(form: ManualFormState): string | null {
  if (!form.note.trim()) return 'Isi keterangan.'
  if (form.kind === 'komponen' && !form.code) return 'Pilih komponen.'
  const isPv = form.kind === 'komponen' && form.code === 'pv'
  // pv is a percent of an entered rupiah base — it has no quantity to fill.
  if (!isPv && !parseAmount(form.val)) return 'Isi jumlah.'
  if (isPv && !parseAmount(form.base)) return 'Isi dasar perhitungan (Rp).'
  return null
}

export function manualFormToInput(form: ManualFormState): ManualLineInput {
  const note = form.note.trim()
  if (form.kind === 'komponen') {
    if (form.code === 'pv') {
      // pv: percent of base_amount — qty is irrelevant and must not be sent.
      return { kind: 'komponen', code: 'pv', base_amount: parseAmount(form.base) ?? undefined, note }
    }
    const v = parseAmount(form.val) ?? 0
    return { kind: 'komponen', code: form.code, qty: v, note }
  }
  const v = parseAmount(form.val) ?? 0
  return { kind: form.kind, qty: v, note }
}

export interface StageVM {
  badgeText: string
  badgeBg: string
  badgeFg: string
  primaryLabel: string
  primaryDisabled: boolean
  primaryVariant: 'red' | 'green' | 'plain'
  showReturn: boolean
  /** Shown under the submit button when disabled because the period isn't over yet. */
  reasonText: string | null
}

export function buildStage(
  status: PayrollRunStatus,
  canSubmit: boolean,
  canSubmitReason: string | null,
  canUpdate: boolean,
  canApprove: boolean,
  paydayLabelText: string,
): StageVM {
  if (status === 'diajukan') {
    return {
      badgeText: 'DI OWNER', badgeBg: '#e6eff6', badgeFg: '#2f5f85',
      primaryLabel: 'Setujui & jadwalkan bayar', primaryDisabled: !canApprove, primaryVariant: 'green',
      showReturn: canApprove, reasonText: null,
    }
  }
  if (status === 'disetujui') {
    return {
      badgeText: `DISETUJUI · DIBAYAR ${paydayLabelText.toUpperCase()}`, badgeBg: '#e8f4ed', badgeFg: '#1f7d52',
      primaryLabel: 'Sudah dijadwalkan', primaryDisabled: true, primaryVariant: 'plain',
      showReturn: false, reasonText: null,
    }
  }
  return {
    badgeText: canSubmit ? 'DRAF · SIAP DIAJUKAN' : 'DRAF', badgeBg: canSubmit ? '#f4f4f4' : '#fbf3dd', badgeFg: canSubmit ? '#4a4c4e' : '#96731a',
    primaryLabel: 'Ajukan ke Owner', primaryDisabled: !canUpdate || !canSubmit, primaryVariant: 'red',
    showReturn: false, reasonText: !canSubmit ? canSubmitReason : null,
  }
}

export type { PayrollPersonDetail }

// ── Tahap 3: koreksi (admin "Terima koreksi" / "Tolak") ───────────────────

const CORRECTION_KIND_LABEL_ADMIN: Record<string, string> = {
  tidak_tercatat: 'Sesi tidak tercatat',
  durasi_salah: 'Durasi salah',
  menggantikan: 'Menggantikan coach lain',
  lainnya: 'Lainnya',
}

export interface AdminCorrectionVM {
  id: string
  requesterUp: string
  sessionLabel: string | null
  kindLabel: string
  text: string
  pending: boolean
  st: string
  stBg: string
  stFg: string
  adminNote: string | null
}

/** Only `menunggu` (pending) corrections show the Terima/Tolak actions —
 *  resolved ones still render (requester history) but read-only. */
export function buildAdminCorrections(corrections: PayrollCorrection[]): AdminCorrectionVM[] {
  return corrections.map((c) => {
    const pending = c.status === 'menunggu'
    const [st, stBg, stFg] = pending
      ? ['MENUNGGU', '#fbf3dd', '#96731a']
      : c.status === 'diterima'
        ? ['DITERIMA', '#e8f4ed', '#1f7d52']
        : ['DITOLAK', '#fdece8', '#c0402a']
    return {
      id: c.id,
      requesterUp: (c.person_name ?? '').toUpperCase(),
      sessionLabel: c.session_label,
      kindLabel: CORRECTION_KIND_LABEL_ADMIN[c.kind] ?? c.kind,
      text: c.text,
      pending,
      st, stBg, stFg,
      adminNote: c.admin_note,
    }
  })
}

export interface AcceptLineFormState {
  add: boolean
  kind: ManualLineKind
  val: string
  note: string
}

export const EMPTY_ACCEPT_FORM: AcceptLineFormState = { add: false, kind: 'lembur', val: '', note: '' }

/** Terima koreksi never requires a note itself — the optional manual line
 *  (when added) needs its own qty/amount + note, reusing the manual-line
 *  validation shape (honor-tahap3.md §Corrections "optionally creates a
 *  manual line"). Returns an Indonesian error, or null if ready to submit. */
export function validateAcceptForm(form: AcceptLineFormState): string | null {
  if (!form.add) return null
  if (!form.note.trim()) return 'Isi keterangan baris manual.'
  if (!parseAmount(form.val)) return 'Isi jumlah.'
  return null
}

export function acceptFormToInput(form: AcceptLineFormState): ManualLineInput | undefined {
  if (!form.add) return undefined
  return { kind: form.kind, qty: parseAmount(form.val) ?? 0, note: form.note.trim() }
}
