import { useEffect, useState } from 'react'
import { useAuthStore } from '@/features/auth/store'
import { usePermission } from '@/features/auth/usePermission'
import { openAuthedFileInNewTab } from '@/features/family/blob'
import {
  payrollSlipPdfUrl,
  type Cutoff,
  type ManualLineKind,
  type PayCycle,
  type Payday,
  type PersonType,
  useAcceptCorrection,
  useAddManualLine,
  useApprovePeriod,
  useDeleteManualLine,
  usePayrollComponents,
  usePayrollPeriod,
  usePayrollPeriodsList,
  usePayrollPersonDetail,
  usePayrollSettings,
  useRejectCorrection,
  useReturnPeriod,
  useSubmitPeriod,
  useUpdateComponentRate,
  useUpdatePayrollSettings,
} from '@/features/payroll/queries'
import { apiMessage } from '@/pages/curriculum/model'
import {
  acceptFormToInput,
  buildAdminCorrections,
  buildComponentRows,
  buildCycleCard,
  buildGroupTabs,
  buildKpis,
  buildManualLines,
  buildPeopleRows,
  buildSessionNote,
  buildSlipLines,
  buildStage,
  cutoffOptions,
  cycleLabel,
  defaultsForCycle,
  digits,
  EMPTY_ACCEPT_FORM,
  EMPTY_MANUAL_FORM,
  filterPeople,
  komponenQtyUnitLabel,
  manualFormToInput,
  MANUAL_KIND_OPTIONS,
  monthLabel,
  parseAmount,
  paydayLabel,
  paydayOptions,
  rp,
  validateAcceptForm,
  validateManualForm,
  type AcceptLineFormState,
  type ManualFormState,
} from './model'
import '../tarif/tarif.css'
import './honor.css'

type Group = 'semua' | 'coach' | 'staff'

export function HonorPage() {
  const canUpdate = usePermission('payroll.update')
  const canApprove = usePermission('payroll.approve')
  const canReadBank = usePermission('payroll.bank.read')
  const authUser = useAuthStore((s) => s.user) as { id?: string } | null
  const { data: settings, isLoading: loadingSettings } = usePayrollSettings()
  const { data: components = [], isLoading: loadingComponents } = usePayrollComponents()
  const updateSettings = useUpdatePayrollSettings()
  const updateRate = useUpdateComponentRate()

  const [cycle, setCycle] = useState<PayCycle>('bulanan')
  const [cutoff, setCutoff] = useState<Cutoff>('tgl25')
  const [payday, setPayday] = useState<Payday>('tgl31')
  const [rateDraft, setRateDraft] = useState<Record<string, string>>({})
  const [flash, setFlash] = useState('')
  const [error, setError] = useState<string | null>(null)

  // Tahap 2: periode berjalan (default) atau periode lama dipilih lewat selector read-only.
  const [periodStart, setPeriodStart] = useState<string | null>(null)
  const [group, setGroup] = useState<Group>('semua')
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [manualForm, setManualForm] = useState<ManualFormState>(EMPTY_MANUAL_FORM)
  const [manualError, setManualError] = useState<string | null>(null)
  const [returnOpen, setReturnOpen] = useState(false)
  const [returnNote, setReturnNote] = useState('')
  const [acceptForId, setAcceptForId] = useState<string | null>(null)
  const [acceptForm, setAcceptForm] = useState<AcceptLineFormState>(EMPTY_ACCEPT_FORM)
  const [acceptError, setAcceptError] = useState<string | null>(null)
  const [rejectForId, setRejectForId] = useState<string | null>(null)
  const [rejectNote, setRejectNote] = useState('')

  useEffect(() => {
    if (!settings) return
    setCycle(settings.current.cycle)
    setCutoff(settings.current.cutoff)
    setPayday(settings.current.payday)
    setPeriodStart((p) => p ?? settings.current_period.start)
  }, [settings])

  const effectivePeriod = periodStart ?? settings?.current_period.start ?? ''
  const { data: periodView, isLoading: loadingPeriod } = usePayrollPeriod(effectivePeriod)
  const { data: periodsList = [] } = usePayrollPeriodsList(12)

  const peopleRows = periodView ? buildPeopleRows(periodView.people, selectedKey) : []
  const filteredRows = filterPeople(peopleRows, group)
  const selectedRow = peopleRows.find((r) => r.key === selectedKey) ?? filteredRows[0] ?? peopleRows[0] ?? null
  const selectedType: PersonType | null = selectedRow?.personType ?? null
  const selectedId: string | null = selectedRow?.id ?? null

  const { data: detail } = usePayrollPersonDetail(effectivePeriod, selectedType ?? 'coach', selectedType ? selectedId : null)
  const isSelf = !!(selectedId && authUser?.id && detail && detail.id === selectedId)
  const locked = detail ? detail.locked : (periodView?.status ?? 'draf') !== 'draf'

  const addManual = useAddManualLine(effectivePeriod, selectedType ?? 'coach', selectedId ?? '')
  const deleteManual = useDeleteManualLine(effectivePeriod, selectedType ?? 'coach', selectedId ?? '')
  const acceptCorrection = useAcceptCorrection(effectivePeriod, selectedType ?? 'coach', selectedId ?? '')
  const rejectCorrection = useRejectCorrection(effectivePeriod, selectedType ?? 'coach', selectedId ?? '')
  const submitPeriod = useSubmitPeriod(effectivePeriod)
  const approvePeriod = useApprovePeriod(effectivePeriod)
  const returnPeriod = useReturnPeriod(effectivePeriod)

  const run = async (fn: () => Promise<unknown>) => {
    setError(null)
    try {
      await fn()
    } catch (err) {
      setError(apiMessage(err, 'Gagal menyimpan.'))
    }
  }

  if (loadingSettings || loadingComponents || !settings) {
    return (
      <div className="hn-page">
        <p className="tf-muted">Memuat honor &amp; gaji…</p>
      </div>
    )
  }

  const cycleChanged = cycle !== settings.current.cycle || cutoff !== settings.current.cutoff || payday !== settings.current.payday
  const cycleCard = buildCycleCard(settings.current_period, settings.current.cutoff, settings.current.payday, settings.scheduled)
  const rows = buildComponentRows(components, rateDraft)

  const onCycleChange = (next: PayCycle) => {
    const d = defaultsForCycle(next)
    setCycle(next)
    setCutoff(d.cutoff)
    setPayday(d.payday)
  }

  const saveCycle = () => {
    void run(async () => {
      await updateSettings.mutateAsync({ cycle, cutoff, payday })
      setFlash(`Siklus bayar diubah: ${cycleLabel(cycle)}. Berlaku mulai periode berikutnya.`)
    })
  }

  const setRate = (code: string, value: string) => setRateDraft((d) => ({ ...d, [code]: digits(value) }))
  const saveRate = (code: string) => {
    const v = rateDraft[code]
    if (v === undefined) return
    void run(async () => {
      await updateRate.mutateAsync({ code, default_rate: v.trim() ? parseAmount(v) : null })
      setRateDraft((d) => {
        const rest = { ...d }
        delete rest[code]
        return rest
      })
      setFlash('Tarif bawaan disimpan.')
    })
  }

  const pickPerson = (key: string) => {
    setSelectedKey(key)
    setManualForm(EMPTY_MANUAL_FORM)
    setManualError(null)
    setAcceptForId(null)
    setAcceptForm(EMPTY_ACCEPT_FORM)
    setAcceptError(null)
    setRejectForId(null)
    setRejectNote('')
  }

  const stage = periodView
    ? buildStage(periodView.status, periodView.can_submit, periodView.submit_reason, canUpdate, canApprove, paydayLabel(settings.current.payday))
    : null

  const doSubmitPeriod = () => {
    void run(async () => {
      await submitPeriod.mutateAsync()
      setFlash(`Rekap honor ${cycleCard.periodLabel} diajukan ke Owner.`)
    })
  }
  const doApprovePeriod = () => {
    void run(async () => {
      await approvePeriod.mutateAsync()
      setFlash('Disetujui. Slip terkirim ke akun masing-masing penerima.')
    })
  }
  const doReturnPeriod = () => {
    if (!returnNote.trim()) return
    void run(async () => {
      await returnPeriod.mutateAsync(returnNote.trim())
      setReturnOpen(false)
      setReturnNote('')
      setFlash('Periode dikembalikan ke draf.')
    })
  }

  const stagePrimaryAction = () => {
    if (!stage) return
    if (periodView?.status === 'diajukan') doApprovePeriod()
    else if (periodView?.status === 'draf') doSubmitPeriod()
  }

  const submitManual = () => {
    const err = validateManualForm(manualForm)
    setManualError(err)
    if (err || !selectedId || !selectedType) return
    void run(async () => {
      await addManual.mutateAsync(manualFormToInput(manualForm))
      setManualForm(EMPTY_MANUAL_FORM)
      setFlash(`Baris ditambahkan ke slip ${selectedRow?.name ?? ''}.`)
    })
  }

  const doAcceptCorrection = (correctionId: string) => {
    const err = validateAcceptForm(acceptForm)
    setAcceptError(err)
    if (err) return
    void run(async () => {
      await acceptCorrection.mutateAsync({ correctionId, line: acceptFormToInput(acceptForm) })
      setAcceptForId(null)
      setAcceptForm(EMPTY_ACCEPT_FORM)
      setAcceptError(null)
      setFlash('Koreksi diterima.')
    })
  }
  const doRejectCorrection = (correctionId: string) => {
    if (!rejectNote.trim()) return
    void run(async () => {
      await rejectCorrection.mutateAsync({ correctionId, note: rejectNote.trim() })
      setRejectForId(null)
      setRejectNote('')
      setFlash('Koreksi ditolak.')
    })
  }

  const kpis = periodView ? buildKpis(periodView.kpis, periodView.people.length, peopleRows.filter((p) => p.personType === 'coach').length, peopleRows.filter((p) => p.personType === 'staff').length) : []
  const groupTabs = periodView ? buildGroupTabs(periodView.people, group) : []
  const catalogByCode = Object.fromEntries(components.map((c) => [c.code, c.type]))
  const catalogNameByCode = Object.fromEntries(components.map((c) => [c.code, c.name]))
  const slipLines = detail ? buildSlipLines(detail.lines, catalogByCode) : []
  const manualLines = detail ? buildManualLines(detail.manual_lines, catalogNameByCode) : []
  const sessionNote = detail ? buildSessionNote(detail.sessions) : null
  const adminCorrections = detail ? buildAdminCorrections(detail.corrections ?? []) : []
  const manualPlaceholder = MANUAL_KIND_OPTIONS.find((o) => o.value === manualForm.kind)?.placeholder ?? 'Rp'
  // Owner decision 3 + period_service.KOMPONEN_CODES: selectable "Komponen lain" codes.
  const componentCodes = ['pv', 'as', 'emas', 'perak', 'perunggu', 'pa', 'tr', 'ev']
  const isPvManual = manualForm.kind === 'komponen' && manualForm.code === 'pv'
  const selectedComponentUnit = components.find((c) => c.code === manualForm.code)?.unit ?? null
  const komponenQtyPlaceholder = manualForm.kind === 'komponen' ? komponenQtyUnitLabel(selectedComponentUnit) : manualPlaceholder

  return (
    <div className="hn-page">
      <header className="tf-head">
        <div className="tf-head__text">
          <span className="tf-mono tf-eyebrow">KEUANGAN · HONOR COACH &amp; GAJI PEGAWAI</span>
          <h1 className="tf-h1">Honor &amp; gaji</h1>
        </div>
        {stage && (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            <span className="hn-mono" style={{ fontSize: 11, padding: '8px 12px', borderRadius: 999, background: stage.badgeBg, color: stage.badgeFg }}>
              {stage.badgeText}
            </span>
            {stage.showReturn && (
              <button type="button" className="tf-btn" onClick={() => setReturnOpen(true)} disabled={returnPeriod.isPending}>
                Kembalikan
              </button>
            )}
            <button
              type="button"
              className={`tf-btn${stage.primaryVariant === 'red' ? ' tf-btn--red' : stage.primaryVariant === 'green' ? ' tf-btn--green' : ''}`}
              onClick={stagePrimaryAction}
              disabled={stage.primaryDisabled || submitPeriod.isPending || approvePeriod.isPending}
              aria-disabled={stage.primaryDisabled}
            >
              {stage.primaryLabel}
            </button>
          </div>
        )}
      </header>

      <nav aria-label="Bagian keuangan" className="tf-tabs">
        <a href="/keuangan/iuran">Iuran anggota</a>
        <a href="/keuangan/tarif">Tarif</a>
        <span aria-current="page">Honor &amp; gaji</span>
      </nav>

      <div className="hn-rule" role="note">
        <span className="hn-mono" style={{ fontSize: 10, letterSpacing: '0.08em', color: '#6c6e70' }}>ATURAN HONOR</span>
        <p style={{ margin: '4px 0 0', fontSize: 13, lineHeight: 1.5, color: '#4a4c4e' }}>
          Honor dihitung dari absensi dan data yang sudah diverifikasi. Rincian gaji hanya terlihat oleh pengguna
          dengan izin Honor &amp; gaji (atur di Roles &amp; Permissions) dan orang yang bersangkutan.
        </p>
      </div>

      {flash && (
        <div role="status" className="tf-flash">
          <span style={{ flex: 1 }}>{flash}</span>
          <button type="button" onClick={() => setFlash('')} aria-label="Tutup pesan">×</button>
        </div>
      )}
      {error && (
        <div role="alert" className="tf-flash" style={{ background: '#fdece8', borderColor: '#f3d3ca', color: '#8a2c1a' }}>
          <span style={{ flex: 1 }}>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Tutup pesan">×</button>
        </div>
      )}
      {stage?.reasonText && (
        <div role="note" className="hn-mono" style={{ fontSize: 11, color: '#96731a', background: '#fbf3dd', borderRadius: 10, padding: '8px 10px' }}>
          {stage.reasonText}
        </div>
      )}

      {returnOpen && (
        <div role="dialog" aria-label="Kembalikan ke draf" className="hn-dialog">
          <h3 style={{ margin: 0, fontSize: 15 }}>Kembalikan ke draf</h3>
          <label className="hn-field-label" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
            Catatan (wajib)
            <textarea className="tf-fld" rows={3} value={returnNote} onChange={(e) => setReturnNote(e.target.value)} aria-label="Catatan pengembalian" />
          </label>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" className="tf-btn" onClick={() => setReturnOpen(false)}>Batal</button>
            <button type="button" className="tf-btn tf-btn--red" onClick={doReturnPeriod} disabled={!returnNote.trim() || returnPeriod.isPending}>
              Kembalikan
            </button>
          </div>
        </div>
      )}

      <section aria-label="Periode" className="hn-period">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          <span className="hn-mono" style={{ fontSize: 10, letterSpacing: '0.08em', color: '#6c6e70' }}>PERIODE BERJALAN</span>
          <span style={{ fontSize: 16, fontWeight: 600 }}>{cycleCard.periodLabel}</span>
          <span style={{ fontSize: 12, color: '#6c6e70' }}>{cycleCard.periodSub}</span>
        </div>

        {periodsList.length > 0 && (
          <label className="hn-field-label">
            Lihat periode
            <select
              className="hn-select"
              aria-label="Pilih periode"
              value={effectivePeriod}
              onChange={(e) => {
                setPeriodStart(e.target.value)
                setSelectedKey(null)
              }}
            >
              {periodsList.map((p) => (
                <option key={p.start} value={p.start}>
                  {monthLabel(p.start)} – {monthLabel(p.end)} · {p.status.toUpperCase()}
                </option>
              ))}
            </select>
          </label>
        )}

        {canUpdate ? (
          <>
            <div role="radiogroup" aria-label="Siklus bayar" className="hn-seg" style={{ marginLeft: 'auto' }}>
              {(['mingguan', 'duamingguan', 'bulanan'] as PayCycle[]).map((c) => (
                <button key={c} type="button" role="radio" aria-checked={cycle === c} onClick={() => onCycleChange(c)} style={{ background: cycle === c ? '#1b1c1e' : 'transparent', color: cycle === c ? '#fff' : '#4a4c4e' }}>
                  {cycleLabel(c)}
                </button>
              ))}
            </div>
            <label className="hn-field-label">
              Tutup hitung
              <select className="hn-select" value={cutoff} onChange={(e) => setCutoff(e.target.value as Cutoff)}>
                {cutoffOptions(cycle).map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </label>
            <label className="hn-field-label">
              Dibayar
              <select className="hn-select" value={payday} onChange={(e) => setPayday(e.target.value as Payday)}>
                {paydayOptions(cycle).map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </label>
            <span style={{ flexBasis: '100%', fontSize: 11, color: '#96731a' }}>
              Perubahan siklus bisa diatur kapan saja dan berlaku mulai periode berikutnya.
            </span>
            {cycleChanged && (
              <button type="button" className="tf-btn tf-btn--red" onClick={saveCycle} disabled={updateSettings.isPending}>
                Simpan siklus
              </button>
            )}
          </>
        ) : (
          <span style={{ marginLeft: 'auto', fontSize: 13, color: '#4a4c4e' }}>
            {cycleLabel(settings.current.cycle)} · tutup hitung {cutoffOptions(settings.current.cycle).find((o) => o.value === settings.current.cutoff)?.label}
          </span>
        )}

        {cycleCard.scheduledNotice && (
          <div className="hn-mono" style={{ flexBasis: '100%', fontSize: 11, color: '#2f5f85', background: '#e6eff6', borderRadius: 10, padding: '8px 10px' }}>
            {cycleCard.scheduledNotice}
          </div>
        )}
      </section>

      {loadingPeriod || !periodView ? (
        <p className="tf-muted">Memuat periode…</p>
      ) : (
        <>
          <section aria-label="Ringkasan honor" className="hn-kpi">
            {kpis.map((k) => (
              <div key={k.label} style={{ border: `1px solid ${k.border}`, background: k.bg, borderRadius: 18, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
                <span style={{ fontSize: 13, color: k.labelFg }}>{k.label}</span>
                <span style={{ fontSize: 26, fontWeight: 600, letterSpacing: '-0.02em', whiteSpace: 'nowrap', color: k.fg }}>{k.value}</span>
                <span className="hn-mono" style={{ fontSize: 10, letterSpacing: '0.04em', color: k.subFg }}>{k.sub}</span>
              </div>
            ))}
          </section>

          <div className="hn-split">
            <section aria-label="Penerima honor" className="hn-penerima">
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <h2 style={{ margin: '0 6px 0 4px', fontSize: 16, fontWeight: 600 }}>Penerima</h2>
                <div role="tablist" aria-label="Kelompok" className="hn-seg">
                  {groupTabs.map((g) => (
                    <button key={g.key} type="button" role="tab" aria-selected={g.selected} onClick={() => setGroup(g.key)} style={{ background: g.selected ? '#ffffff' : 'transparent', color: g.selected ? '#1b1c1e' : '#4a4c4e', boxShadow: g.selected ? '0 1px 2px rgba(27,28,30,0.08)' : 'none' }}>
                      {g.label} <span className="hn-mono" style={{ fontSize: 10, color: '#6c6e70' }}>{g.count}</span>
                    </button>
                  ))}
                </div>
                <a href="/coaches" className="hn-mono" style={{ marginLeft: 'auto', fontSize: 10, color: '#2f5f85', textDecoration: 'underline' }}>
                  DATA COACH &amp; PEGAWAI ↗
                </a>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <div role="table" aria-label="Penerima honor" className="hn-people-tbl">
                  <div role="row" className="hn-mono hn-people-tbl__head">
                    <span role="columnheader">NAMA · PERAN</span>
                    <span role="columnheader" className="hn-col-scheme">SKEMA</span>
                    <span role="columnheader" className="hn-col-komponen">KOMPONEN</span>
                    <span role="columnheader" style={{ textAlign: 'right' }}>TOTAL</span>
                    <span role="columnheader">STATUS</span>
                  </div>
                  {filteredRows.map((p) => (
                    <div
                      role="row"
                      key={p.key}
                      className="hn-people-tbl__row"
                      aria-selected={p.selected}
                      onClick={() => pickPerson(p.key)}
                      style={{ background: p.selected ? '#fdf6f4' : 'transparent', boxShadow: p.selected ? 'inset 3px 0 0 #d8452a' : 'none', cursor: 'pointer' }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <span aria-hidden="true" className="hn-avatar" style={{ background: p.av }}>{p.init}</span>
                        <span style={{ minWidth: 0 }}>
                          <span style={{ display: 'block', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</span>
                          <span style={{ display: 'block', fontSize: 11, color: '#6c6e70', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.role}</span>
                        </span>
                      </span>
                      <span className="hn-col-scheme"><span className="hn-mono" style={{ fontSize: 10, padding: '3px 7px', borderRadius: 6, background: p.schemeBg, color: p.schemeFg }}>{p.scheme}</span></span>
                      <span className="hn-col-komponen" style={{ fontSize: 11, color: '#4a4c4e', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.compText}</span>
                      <span style={{ textAlign: 'right' }}>
                        <span style={{ display: 'block', fontSize: 14, fontWeight: 600 }}>{p.total}</span>
                        {p.noCheckinText && <span className="hn-mono" style={{ display: 'block', fontSize: 10, color: '#96731a' }}>{p.noCheckinText}</span>}
                      </span>
                      <span><span className="hn-mono" style={{ fontSize: 10, padding: '3px 7px', borderRadius: 6, background: p.stBg, color: p.stFg, whiteSpace: 'nowrap' }}>{p.st}</span></span>
                    </div>
                  ))}
                  {filteredRows.length === 0 && <p className="tf-muted" style={{ padding: 10 }}>Tidak ada penerima pada kelompok ini.</p>}
                </div>
              </div>
            </section>

            <aside aria-label="Slip honor" className="hn-slip">
              {!selectedRow ? (
                <p className="tf-muted">Pilih penerima untuk melihat slip.</p>
              ) : (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span aria-hidden="true" className="hn-avatar" style={{ width: 48, height: 48, fontSize: 15, background: selectedRow.av }}>{selectedRow.init}</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <h2 style={{ margin: 0, fontSize: 19, fontWeight: 600 }}>{selectedRow.name}</h2>
                      <div style={{ fontSize: 12, color: '#6c6e70' }}>{selectedRow.role}</div>
                    </div>
                    <span className="hn-mono" style={{ fontSize: 10, padding: '4px 8px', borderRadius: 6, background: selectedRow.stBg, color: selectedRow.stFg }}>{selectedRow.st}</span>
                  </div>

                  {sessionNote && (
                    <div role="status" className="hn-amber-note">{sessionNote}</div>
                  )}

                  {adminCorrections.length > 0 && (
                    <section aria-label="Koreksi" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {adminCorrections.map((c) => (
                        <div key={c.id} style={{ background: '#fbf3dd', borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                          <span className="hn-mono" style={{ fontSize: 10, letterSpacing: '0.06em', color: '#96731a' }}>
                            KOREKSI DARI {c.requesterUp}
                          </span>
                          <div style={{ fontSize: 13, lineHeight: 1.45 }}>
                            {c.sessionLabel && <strong>{c.sessionLabel} · </strong>}
                            {c.kindLabel}: “{c.text}”
                          </div>
                          {!c.pending && (
                            <span className="hn-mono" style={{ fontSize: 10, padding: '3px 7px', borderRadius: 6, background: c.stBg, color: c.stFg, alignSelf: 'flex-start' }}>
                              {c.st}
                            </span>
                          )}
                          {!c.pending && c.adminNote && <div style={{ fontSize: 12, color: '#6c6e70' }}>{c.adminNote}</div>}

                          {c.pending && canUpdate && !locked && (
                            <>
                              <div style={{ display: 'flex', gap: 6 }}>
                                <button
                                  type="button"
                                  className="tf-btn tf-btn--green"
                                  style={{ minHeight: 32, fontSize: 12, flex: 1 }}
                                  onClick={() => {
                                    if (acceptForId === c.id) { setAcceptForId(null); return }
                                    setAcceptForId(c.id)
                                    setRejectForId(null)
                                    setAcceptForm(EMPTY_ACCEPT_FORM)
                                    setAcceptError(null)
                                  }}
                                >
                                  Terima koreksi
                                </button>
                                <button
                                  type="button"
                                  className="tf-btn"
                                  style={{ minHeight: 32, fontSize: 12, flex: 1 }}
                                  onClick={() => {
                                    if (rejectForId === c.id) { setRejectForId(null); return }
                                    setRejectForId(c.id)
                                    setAcceptForId(null)
                                    setRejectNote('')
                                  }}
                                >
                                  Tolak
                                </button>
                              </div>

                              {acceptForId === c.id && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, background: '#ffffff', borderRadius: 10, padding: 10 }}>
                                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#4a4c4e' }}>
                                    <input
                                      type="checkbox"
                                      checked={acceptForm.add}
                                      onChange={(e) => setAcceptForm((f) => ({ ...f, add: e.target.checked }))}
                                    />
                                    Tambahkan baris manual ke slip
                                  </label>
                                  {acceptForm.add && (
                                    <>
                                      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 100px', gap: 6 }}>
                                        <select
                                          className="tf-fld"
                                          aria-label="Jenis baris koreksi"
                                          value={acceptForm.kind}
                                          onChange={(e) => setAcceptForm((f) => ({ ...f, kind: e.target.value as ManualLineKind }))}
                                        >
                                          {MANUAL_KIND_OPTIONS.filter((o) => o.value !== 'komponen').map((o) => (
                                            <option key={o.value} value={o.value}>{o.label}</option>
                                          ))}
                                        </select>
                                        <input
                                          className="tf-fld"
                                          inputMode="numeric"
                                          aria-label="Jumlah baris koreksi"
                                          value={acceptForm.val}
                                          onChange={(e) => setAcceptForm((f) => ({ ...f, val: digits(e.target.value) }))}
                                          placeholder={MANUAL_KIND_OPTIONS.find((o) => o.value === acceptForm.kind)?.placeholder ?? 'Rp'}
                                        />
                                      </div>
                                      <input
                                        className="tf-fld"
                                        aria-label="Keterangan baris koreksi"
                                        value={acceptForm.note}
                                        onChange={(e) => setAcceptForm((f) => ({ ...f, note: e.target.value }))}
                                        placeholder="Keterangan (wajib)"
                                      />
                                    </>
                                  )}
                                  {acceptError && <span role="alert" style={{ fontSize: 12, color: '#c0402a' }}>{acceptError}</span>}
                                  <button
                                    type="button"
                                    className="tf-btn tf-btn--green"
                                    style={{ minHeight: 34, fontSize: 12 }}
                                    onClick={() => doAcceptCorrection(c.id)}
                                    disabled={acceptCorrection.isPending}
                                  >
                                    Konfirmasi terima
                                  </button>
                                </div>
                              )}

                              {rejectForId === c.id && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, background: '#ffffff', borderRadius: 10, padding: 10 }}>
                                  <input
                                    className="tf-fld"
                                    aria-label="Catatan penolakan"
                                    value={rejectNote}
                                    onChange={(e) => setRejectNote(e.target.value)}
                                    placeholder="Alasan ditolak (wajib)"
                                  />
                                  <button
                                    type="button"
                                    className="tf-btn tf-btn--red"
                                    style={{ minHeight: 34, fontSize: 12 }}
                                    onClick={() => doRejectCorrection(c.id)}
                                    disabled={!rejectNote.trim() || rejectCorrection.isPending}
                                  >
                                    Konfirmasi tolak
                                  </button>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      ))}
                    </section>
                  )}

                  {detail && (canReadBank || isSelf) && (
                    <div className="hn-mono" style={{ fontSize: 11, color: '#6c6e70', background: '#f4f4f4', borderRadius: 10, padding: '8px 10px' }}>
                      REKENING: {detail.bank_name ?? '—'} {detail.bank_account_number ?? '—'}
                    </div>
                  )}

                  <div role="table" aria-label="Rincian slip" style={{ display: 'flex', flexDirection: 'column' }}>
                    {slipLines.map((l) => (
                      <div role="row" key={l.key} className="hn-slip-line">
                        <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                          <span className="hn-mono" style={{ fontSize: 9, padding: '2px 5px', borderRadius: 4, background: l.typeBg, color: l.typeFg, flex: 'none' }}>{l.type}</span>
                          <span style={{ fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.name}</span>
                        </span>
                        <span style={{ fontSize: 13, fontWeight: 600, textAlign: 'right', color: l.fg }}>{l.amount}</span>
                        <span style={{ gridColumn: '1 / -1', fontSize: 11, color: '#6c6e70' }}>{l.calc}</span>
                      </div>
                    ))}
                    {manualLines.map((l) => (
                      <div role="row" key={l.id} className="hn-slip-line">
                        <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                          <span className="hn-mono" style={{ fontSize: 9, padding: '2px 5px', borderRadius: 4, background: '#fbf3dd', color: '#96731a', flex: 'none' }}>MANUAL</span>
                          <span style={{ fontSize: 13, fontWeight: 500 }}>{l.name}</span>
                        </span>
                        <span style={{ fontSize: 13, fontWeight: 600, textAlign: 'right', color: l.fg }}>{l.amount}</span>
                        <span style={{ gridColumn: '1 / -1', fontSize: 11, color: '#6c6e70', display: 'flex', alignItems: 'center', gap: 6 }}>
                          {l.note}
                          {!locked && (
                            <button type="button" className="hn-x" aria-label={`Hapus baris ${l.name}`} onClick={() => void run(() => deleteManual.mutateAsync(l.id))}>
                              ✕
                            </button>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                    <span style={{ fontSize: 13, color: '#4a4c4e' }}>Diterima bersih</span>
                    <span style={{ fontSize: 24, fontWeight: 600, letterSpacing: '-0.02em' }}>{detail ? rp(detail.total) : '—'}</span>
                  </div>

                  {!locked && canUpdate && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12, background: '#f4f4f4', borderRadius: 12 }}>
                      <span className="hn-mono" style={{ fontSize: 10, letterSpacing: '0.06em', color: '#6c6e70' }}>TAMBAH BARIS MANUAL</span>
                      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 110px', gap: 6 }}>
                        <select
                          className="tf-fld"
                          aria-label="Jenis baris"
                          value={manualForm.kind}
                          onChange={(e) => setManualForm((f) => ({ ...f, kind: e.target.value as ManualLineKind, code: '' }))}
                        >
                          {MANUAL_KIND_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                          ))}
                        </select>
                        {!isPvManual && (
                          <input
                            className="tf-fld"
                            inputMode="numeric"
                            aria-label="Jumlah"
                            value={manualForm.val}
                            onChange={(e) => setManualForm((f) => ({ ...f, val: digits(e.target.value) }))}
                            placeholder={komponenQtyPlaceholder}
                          />
                        )}
                      </div>
                      {manualForm.kind === 'komponen' && (
                        <select
                          className="tf-fld"
                          aria-label="Pilih komponen"
                          value={manualForm.code}
                          onChange={(e) => setManualForm((f) => ({ ...f, code: e.target.value }))}
                        >
                          <option value="">Pilih komponen…</option>
                          {componentCodes.map((code) => {
                            const c = components.find((x) => x.code === code)
                            return (
                              <option key={code} value={code}>{c?.name ?? code}</option>
                            )
                          })}
                        </select>
                      )}
                      {isPvManual && (
                        <input
                          className="tf-fld"
                          inputMode="numeric"
                          aria-label="Dasar perhitungan (Rp)"
                          value={manualForm.base}
                          onChange={(e) => setManualForm((f) => ({ ...f, base: digits(e.target.value) }))}
                          placeholder="Dasar (Rp)"
                        />
                      )}
                      <input
                        className="tf-fld"
                        aria-label="Keterangan"
                        value={manualForm.note}
                        onChange={(e) => setManualForm((f) => ({ ...f, note: e.target.value }))}
                        placeholder="Keterangan (wajib)"
                      />
                      {manualError && <span role="alert" style={{ fontSize: 12, color: '#c0402a' }}>{manualError}</span>}
                      <button type="button" className="tf-btn" style={{ minHeight: 34, fontSize: 12 }} onClick={submitManual} disabled={addManual.isPending}>
                        Tambah ke slip
                      </button>
                    </div>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#4a4c4e' }}>
                    <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', background: '#1f7d52' }} />
                    {isSelf
                      ? `${selectedRow.name} bisa melihat slip ini setelah disetujui Owner.`
                      : `${selectedRow.name} menerima slip lewat akun masing-masing setelah disetujui.`}
                  </div>

                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="tf-btn"
                      style={{ flex: 1, minHeight: 36, fontSize: 12 }}
                      onClick={() =>
                        selectedType && selectedId
                          ? openAuthedFileInNewTab(payrollSlipPdfUrl(effectivePeriod, selectedType, selectedId)).catch(() => setError('Gagal membuka slip PDF.'))
                          : undefined
                      }
                    >
                      Unduh slip PDF
                    </button>
                  </div>
                </>
              )}
            </aside>
          </div>
        </>
      )}

      <section aria-label="Komponen honor" className="tf-card" style={{ background: '#ffffff' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Komponen honor</h2>
            <p style={{ margin: '4px 0 0', fontSize: 12, color: '#6c6e70' }}>
              Tarif bawaan untuk semua orang. Tarif khusus per orang (diatur di Kontrak &amp; honor) tetap dipakai.
            </p>
          </div>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <div role="table" aria-label="Komponen" className="hn-tbl">
            <div role="row" className="hn-mono hn-tbl__head">
              <span role="columnheader">KOMPONEN</span>
              <span role="columnheader">JENIS</span>
              <span role="columnheader">TARIF BAWAAN</span>
              <span role="columnheader">SUMBER ANGKA</span>
              <span role="columnheader" style={{ textAlign: 'right' }}>DIPAKAI</span>
            </div>
            {rows.map((r) => (
              <div role="row" key={r.code} className="hn-tbl__row">
                <span style={{ fontSize: 13, fontWeight: 500 }}>{r.name}</span>
                <span>
                  <span className="hn-mono" style={{ fontSize: 10, padding: '3px 7px', borderRadius: 6, background: r.typeBg, color: r.typeFg }}>{r.type}</span>
                </span>
                <span>
                  {r.editable && canUpdate ? (
                    <label className={`hn-money${r.unset ? ' hn-money--empty' : ''}`} style={{ borderColor: r.border, background: r.bg }}>
                      <span className="hn-mono" style={{ fontSize: 10, color: '#6c6e70' }}>{r.prefix}</span>
                      <input
                        inputMode="numeric"
                        aria-label={`Tarif ${r.name}`}
                        value={r.val}
                        placeholder={r.unset ? 'Belum diatur' : undefined}
                        onChange={(e) => setRate(r.code, e.target.value)}
                        onBlur={() => saveRate(r.code)}
                      />
                      <span className="hn-mono" style={{ fontSize: 10, color: '#6c6e70' }}>{r.unit}</span>
                    </label>
                  ) : r.editable ? (
                    <span style={{ fontSize: 13, color: r.val ? '#1b1c1e' : '#96731a', fontWeight: r.val ? 400 : 600 }}>
                      {r.val ? `${r.prefix} ${r.val}`.trim() : 'Belum diatur'}
                    </span>
                  ) : (
                    <span style={{ fontSize: 12, color: '#4a4c4e' }}>{r.fixedText}</span>
                  )}
                </span>
                <span style={{ fontSize: 12, color: '#6c6e70' }}>{r.source}</span>
                <span className="hn-mono" style={{ fontSize: 11, textAlign: 'right', color: '#4a4c4e' }}>{r.used} ORANG</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
