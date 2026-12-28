/**
 * Kontrak & honor card (Coach & pegawai detail, honor-tahap1.md "Frontend").
 * Shared by CoachDetail and StaffDetail (pages/coaches/index.tsx).
 *
 * Deviasi dari desain (CoachManagement.dc.html):
 * - Desain hanya mengedit gp (gaji pokok). Kontrak honor-tahap1.md
 *   mengizinkan "tarif khusus" opsional per komponen satuan/persen —
 *   input tambahan itu ditampilkan di sini, bukan di desain.
 */
import { useState } from 'react'
import { useAuthStore } from '@/features/auth/store'
import { usePermission } from '@/features/auth/usePermission'
import {
  type ContractKind,
  type PayrollComponent,
  type PayrollContractComponentInput,
  type PayrollContractInput,
  type PayrollScheme,
  type PersonType,
  usePayrollComponents,
  usePayrollContract,
  usePayrollSettings,
  useUpdatePayrollContract,
} from '@/features/payroll/queries'
import { apiMessage } from '@/pages/curriculum/model'
import { digits, fmtInput, monthLabel, parseAmount, rp } from './payroll-model'

const KIND_LABEL: Record<ContractKind, string> = { tetap: 'Tetap', paruh_waktu: 'Paruh waktu', lepas: 'Lepas' }
const TYPE_LOOK: Record<string, [string, string]> = {
  TETAP: ['#e9eaea', '#4a4c4e'],
  SATUAN: ['#e6eff6', '#2f5f85'],
  PERSEN: ['#e6eff6', '#2f5f85'],
  BONUS: ['#e8f4ed', '#1f7d52'],
  POTONGAN: ['#fdece8', '#c0402a'],
}
const SCHEME_LOOK: Record<PayrollScheme, [string, string]> = {
  'CAMPURAN': ['#fdece8', '#c0402a'],
  'GAJI TETAP': ['#e9eaea', '#4a4c4e'],
  'PER SESI': ['#e6eff6', '#2f5f85'],
  'PER EVENT': ['#e6eff6', '#2f5f85'],
  'BELUM DIATUR': ['#fbf3dd', '#96731a'],
}

interface DraftComponent {
  code: string
  amount: string
}

interface Draft {
  kind: ContractKind
  until: string
  bankName: string
  bankHolder: string
  bankNumber: string
  note: string
  components: DraftComponent[]
}

function allowedComponent(c: PayrollComponent, isHeadCoach: boolean): boolean {
  if (c.audience === 'both') return true
  // coach-only; "tj" (tunjangan Head Coach) further restricted to head coaches.
  if (c.code === 'tj') return isHeadCoach
  return true
}

function amountText(c: { type: string; amount: number | null }): string {
  if (c.amount == null) return c.type === 'BONUS' ? 'Sesuai medali' : '—'
  if (c.type === 'PERSEN') return `${c.amount}%`
  return rp(c.amount)
}

export function ContractCard({
  personType,
  personId,
  isCoach,
  isHeadCoach,
  selfUserId,
}: {
  personType: PersonType
  personId: string
  isCoach: boolean
  isHeadCoach: boolean
  /** user_id of the linked account, if any — used for the "self" visibility rule. */
  selfUserId: string | null
}) {
  const canRead = usePermission('payroll.read')
  const canUpdate = usePermission('payroll.update')
  const canSeeBank = usePermission('payroll.bank.read')
  const authUser = useAuthStore((s) => s.user) as { id?: string } | null
  const isSelf = !!(selfUserId && authUser?.id && authUser.id === selfUserId)

  const { data, isLoading } = usePayrollContract(personType, canRead || isSelf ? personId : null)
  const { data: catalog = [] } = usePayrollComponents(canRead || isSelf)
  const { data: settings } = usePayrollSettings(canUpdate)
  const update = useUpdatePayrollContract(personType, personId)

  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Not entitled at all: the card is omitted entirely (not even a placeholder).
  if (!canRead && !isSelf) return null
  if (isLoading || !data) return null

  const v = editing ? null : data.current
  const seeBank = canSeeBank || isSelf
  // The server already masks bank_account_number for us when we may not see
  // it in full (router._contract_access) — a single field, no separate
  // "masked" variant to pick between.

  const startEdit = () => {
    const cur = data.current
    setDraft({
      kind: cur?.kind ?? 'lepas',
      until: cur?.contract_until ?? '',
      bankName: cur?.bank_name ?? '',
      bankHolder: cur?.bank_account_holder ?? '',
      bankNumber: seeBank ? cur?.bank_account_number ?? '' : '',
      note: cur?.note ?? '',
      components: (cur?.components ?? []).map((c) => ({
        code: c.code,
        amount: c.source === 'khusus' && c.amount != null ? String(c.amount) : '',
      })),
    })
    setError(null)
    setEditing(true)
  }
  const haveCodes = new Set(draft?.components.map((c) => c.code) ?? [])
  const addable = catalog.filter((c) => !haveCodes.has(c.code) && allowedComponent(c, isHeadCoach) && (isCoach || c.audience === 'both'))

  const setComp = (code: string, amount: string) =>
    setDraft((d) => (d ? { ...d, components: d.components.map((c) => (c.code === code ? { ...c, amount } : c)) } : d))
  const removeComp = (code: string) =>
    setDraft((d) => (d ? { ...d, components: d.components.filter((c) => c.code !== code) } : d))
  const addComp = (code: string) => setDraft((d) => (d ? { ...d, components: [...d.components, { code, amount: '' }] } : d))

  const save = () => {
    if (!draft) return
    setError(null)
    const gp = draft.components.find((c) => c.code === 'gp')
    const gpAmount = gp ? parseAmount(gp.amount) : null
    if (gp && (!gpAmount || gpAmount <= 0)) {
      setError('Gaji pokok wajib diisi lebih dari 0.')
      return
    }
    const components: PayrollContractComponentInput[] = draft.components.map((c) => {
      if (c.code === 'gp') return { code: c.code, amount: gpAmount }
      const v = parseAmount(c.amount)
      return { code: c.code, amount: c.amount.trim() ? v : null }
    })
    // PUT always creates a brand-new version row (no partial update): every
    // field is resent, including bank_account_number — EXCEPT when the
    // viewer cannot see the full number: then an empty field means "leave
    // it as-is", so the key is omitted entirely rather than sent as null
    // (which would clear it) — the server fills it back in from the
    // existing version (contract §Frontend review fix).
    const body: PayrollContractInput = {
      kind: draft.kind,
      contract_until: draft.until || null,
      bank_name: draft.bankName.trim() || null,
      bank_account_holder: draft.bankHolder.trim() || null,
      note: draft.note.trim() || null,
      components,
    }
    if (seeBank || draft.bankNumber.trim()) {
      body.bank_account_number = draft.bankNumber.trim() || null
    }
    update.mutate(body, {
      onSuccess: () => {
        setEditing(false)
        setDraft(null)
      },
      onError: (err) => setError(apiMessage(err, 'Gagal menyimpan kontrak.')),
    })
  }

  const scheme = data.current?.scheme ?? data.scheduled?.scheme ?? 'BELUM DIATUR'
  const sch = SCHEME_LOOK[scheme]
  const nextLabel = monthLabel(data.next_period_start)
  const noteText = editing
    ? data.is_first
      ? `Kontrak baru berlaku mulai periode ini${settings ? ` (${monthLabel(settings.current_period.start)})` : ''}.`
      : `Perubahan kontrak berlaku mulai periode honor berikutnya (${nextLabel}). Tarif satuan mengikuti tarif bawaan di Honor & gaji.`
    : isCoach
      ? 'Jumlah sesi, privat, dan asesmen diambil dari absensi coach dan Kelas & jadwal. Bonus juara dari riwayat lomba terverifikasi.'
      : 'Pegawai tidak absen. Gaji tetap dibayar penuh; lembur dan honor event ditambahkan manual di Honor & gaji.'

  const untilDays = v?.contract_until ? daysUntil(v.contract_until) : null
  const untilSoon = untilDays != null && untilDays <= 90

  return (
    <section aria-label="Kontrak dan skema honor" className="cm-sec" style={{ border: '1px solid #e2e3e3', borderRadius: 16, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Kontrak &amp; honor</h3>
        <span className="cm-mono cm-tag" style={{ background: sch[0], color: sch[1] }}>{scheme}</span>
        <a href="/keuangan/honor" className="cm-mono" style={{ marginLeft: 'auto', fontSize: 10, color: '#2f5f85', textDecoration: 'underline' }}>
          HONOR &amp; GAJI ↗
        </a>
        {canUpdate && (
          <button type="button" className="cm-btn cm-btn--sm" onClick={() => (editing ? (save(), undefined) : startEdit())} disabled={update.isPending}>
            {editing ? 'Selesai' : 'Ubah kontrak'}
          </button>
        )}
      </div>

      {error && <div role="alert" className="cm-alert cm-alert--error">{error}</div>}

      {!editing && v && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
            <Field label="JENIS KERJA" value={KIND_LABEL[v.kind]} />
            <Field label="KONTRAK S/D" value={v.contract_until ? monthLabel(v.contract_until) + (untilSoon ? ' · segera habis' : '') : '—'} fg={untilSoon ? '#96731a' : undefined} />
            <Field label="REKENING GAJI" value={v.bank_name ? `${v.bank_name} ${v.bank_account_number ?? '—'}` : '—'} mono />
          </div>
          <ComponentRows
            rows={v.components.map((c) => ({
              code: c.code,
              type: c.type,
              label: c.name,
              amount: c.amount,
              amountText: amountText(c),
              note: c.code === 'gp' ? '/bulan · per orang' : `${c.unit}${c.source === 'khusus' ? ' · tarif khusus' : c.amount != null ? ' · tarif bawaan' : ''}`,
            }))}
            editing={false}
            onRemove={() => {}}
            onAmount={() => {}}
          />
        </>
      )}

      {!editing && !v && <p className="cm-muted">Kontrak dan gaji belum diatur.</p>}

      {editing && draft && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
            <label className="cm-lb">
              Jenis kerja
              <select className="cm-fi" aria-label="Jenis kerja" value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as ContractKind })}>
                <option value="tetap">Tetap</option>
                <option value="paruh_waktu">Paruh waktu</option>
                <option value="lepas">Lepas</option>
              </select>
            </label>
            <label className="cm-lb">
              Kontrak s/d
              <input className="cm-fi" type="date" aria-label="Kontrak sampai dengan" value={draft.until} onChange={(e) => setDraft({ ...draft, until: e.target.value })} />
            </label>
            <label className="cm-lb">
              Bank
              <input className="cm-fi" aria-label="Nama bank" value={draft.bankName} onChange={(e) => setDraft({ ...draft, bankName: e.target.value })} />
            </label>
            <label className="cm-lb">
              Nama pemilik rekening
              <input className="cm-fi" aria-label="Nama pemilik rekening" value={draft.bankHolder} onChange={(e) => setDraft({ ...draft, bankHolder: e.target.value })} />
            </label>
            <label className="cm-lb">
              Nomor rekening
              <input
                className="cm-fi"
                aria-label="Nomor rekening gaji"
                value={draft.bankNumber}
                placeholder={seeBank ? '' : 'Kosongkan untuk tetap memakai nomor ····1234'}
                onChange={(e) => setDraft({ ...draft, bankNumber: e.target.value.replace(/[^0-9]/g, '') })}
              />
              {!seeBank && (
                <span className="cm-muted" style={{ fontSize: 11 }}>
                  Kosongkan untuk tetap memakai nomor ····1234
                </span>
              )}
            </label>
          </div>
          <ComponentRows rows={rowsFromDraft(draft, catalog)} editing onRemove={removeComp} onAmount={setComp} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span className="cm-mono" style={{ fontSize: 10, color: '#6c6e70' }}>TAMBAH KOMPONEN</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {addable.map((c) => (
                <button key={c.code} type="button" className="cm-chip" style={{ borderStyle: 'dashed', background: '#ffffff', color: '#4a4c4e' }} onClick={() => addComp(c.code)}>
                  ＋ {c.name}
                </button>
              ))}
              {addable.length === 0 && <span className="cm-muted">Semua komponen yang berlaku sudah ditambahkan.</span>}
            </div>
          </div>
          <label className="cm-lb">
            Catatan
            <textarea className="cm-fi cm-fi--area" rows={2} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
          </label>
        </>
      )}

      <div style={{ fontSize: 12, lineHeight: 1.5, color: '#6c6e70' }}>{noteText}</div>
    </section>
  )
}

function daysUntil(iso: string): number {
  const ms = new Date(iso + 'T00:00:00Z').getTime() - Date.now()
  return Math.round(ms / 86400000)
}

function Field({ label, value, fg, mono }: { label: string; value: string; fg?: string; mono?: boolean }) {
  return (
    <div style={{ background: '#f4f4f4', borderRadius: 12, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 3 }}>
      <span className="cm-mono" style={{ fontSize: 10, color: '#6c6e70' }}>{label}</span>
      <span className={mono ? 'cm-mono' : undefined} style={{ fontSize: mono ? 13 : 14, fontWeight: 600, color: fg }}>{value}</span>
    </div>
  )
}

interface RowVM {
  code: string
  type: string
  label: string
  amountText: string
  amountInput: string
  note: string
}

function rowsFromDraft(draft: Draft, catalog: PayrollComponent[]): RowVM[] {
  const byCode = new Map(catalog.map((c) => [c.code, c]))
  return draft.components.map((dc) => {
    const def = byCode.get(dc.code)
    const defaultText = def?.default_rate != null ? (def.type === 'PERSEN' ? `${def.default_rate}%` : rp(def.default_rate)) : 'belum diatur'
    return {
      code: dc.code,
      type: def?.type ?? 'SATUAN',
      label: def?.name ?? dc.code,
      amountText: '',
      amountInput: fmtInput(dc.amount),
      note: dc.code === 'gp' ? '/bulan · per orang' : `${def?.unit ?? ''} · tarif bawaan ${defaultText}`,
    }
  })
}

function ComponentRows({
  rows,
  editing,
  onRemove,
  onAmount,
}: {
  rows: Array<{ code: string; type: string; label: string; amountText?: string; amountInput?: string; note: string; amount?: number | null }>
  editing: boolean
  onRemove: (code: string) => void
  onAmount: (code: string, v: string) => void
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {rows.map((r) => {
        const t = TYPE_LOOK[r.type] ?? TYPE_LOOK.SATUAN
        const isAmountEditable = editing && (r.code === 'gp' || r.code !== 'ks')
        return (
          <div key={r.code} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, padding: '9px 0', borderBottom: '1px solid #efefef', fontSize: 13 }}>
            <span className="cm-mono" style={{ width: 64, flex: 'none', fontSize: 9.5, padding: '3px 0', textAlign: 'center', borderRadius: 5, background: t[0], color: t[1] }}>
              {r.type}
            </span>
            <span style={{ flex: 1, minWidth: 140, fontWeight: 500 }}>{r.label}</span>
            {isAmountEditable ? (
              <input
                className="cm-fi"
                inputMode="numeric"
                aria-label={`Tarif khusus ${r.label}`}
                value={r.amountInput ?? ''}
                placeholder={r.code === 'gp' ? 'Gaji pokok' : 'Tarif bawaan'}
                style={{ width: 140, minHeight: 32, textAlign: 'right', fontSize: 13 }}
                onChange={(e) => onAmount(r.code, digits(e.target.value))}
              />
            ) : (
              <span className="cm-mono" style={{ fontSize: 12, textAlign: 'right' }}>{r.amountText ?? (r.amount != null ? amountText({ type: r.type, amount: r.amount }) : '—')}</span>
            )}
            <span style={{ width: 160, fontSize: 11, color: '#6c6e70' }}>{r.note}</span>
            {editing && (
              <button type="button" className="cm-x" aria-label={`Hapus komponen ${r.label}`} onClick={() => onRemove(r.code)}>
                ✕
              </button>
            )}
          </div>
        )
      })}
      {rows.length === 0 && <span className="cm-muted">Belum ada komponen.</span>}
    </div>
  )
}
