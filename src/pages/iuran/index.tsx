import { Fragment, useEffect, useRef, useState } from 'react'
import { usePermission } from '@/features/auth/usePermission'
import { classLevels } from '@/features/training/queries'
import { dateISOInTimeZone } from '@/shared/lib/timezone'
import {
  useAcceptPayment,
  useAttachInvoiceProof,
  useBulkMarkPaid,
  useInvoiceAthleteDetail,
  useInvoices,
  useIssueInvoices,
  usePatchInvoice,
  usePaymentDetail,
  usePaymentsQueue,
  useRejectPayment,
  useRemindInvoices,
  paymentProofUrl,
  paymentReceiptUrl,
  type InvoiceStatus,
} from '@/features/finance/queries'
import { openAuthedFileInNewTab, useAuthedBlobUrl } from '@/features/family/blob'
import { apiMessage } from '@/pages/curriculum/model'
import {
  buildArrears,
  buildAvgStats,
  buildDashboard,
  buildDetail,
  buildLevelOptions,
  buildMonthOptions,
  buildRows,
  buildStatusFilters,
  buildTrend,
  monthLong,
  rp,
} from './model'
import '../tarif/tarif.css'
import './iuran.css'

type StatusKey = 'semua' | InvoiceStatus

/** WIB "today" truncated to the 1st of the month — a request needs a
 *  `month` before the first /finance/invoices response (which carries the
 *  real months_available/issuable) arrives; corrected below once it does. */
function currentMonthIso(): string {
  return `${dateISOInTimeZone(new Date()).slice(0, 7)}-01`
}

export function IuranPage() {
  const canUpdate = usePermission('finance.update')
  const { data: levels = [] } = classLevels.useList()

  const [month, setMonth] = useState(currentMonthIso)
  const [statusFilter, setStatusFilter] = useState<StatusKey>('semua')
  const [levelF, setLevelF] = useState('')
  const [search, setSearch] = useState('')
  const [picked, setPicked] = useState<Record<string, boolean>>({})
  const [selectedAthlete, setSelectedAthlete] = useState<string | null>(null)
  const [dispensasi, setDispensasi] = useState<{ id: string; reason: string } | null>(null)
  const [flash, setFlash] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [queueOpenId, setQueueOpenId] = useState<string | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [attachOpen, setAttachOpen] = useState(false)
  const [attachSender, setAttachSender] = useState('')
  const [attachDate, setAttachDate] = useState(() => dateISOInTimeZone(new Date()))
  const [attachFile, setAttachFile] = useState<File | null>(null)

  const { data, isLoading } = useInvoices({
    month,
    status: statusFilter === 'semua' ? undefined : statusFilter,
    level_id: levelF || undefined,
    q: search || undefined,
  })

  // Correct the WIB-"today" guess once the real months_available/issuable
  // arrive: prefer the latest month that already has invoices, else the
  // earliest issuable month (so the empty state previews that month).
  const correctedRef = useRef(false)
  useEffect(() => {
    if (!data || correctedRef.current) return
    const available = [...data.months_available].sort()
    const issuable = [...data.issuable_months].sort()
    const best = available.length ? available[available.length - 1] : issuable[0]
    if (best && best !== month) setMonth(best)
    correctedRef.current = true
  }, [data, month])

  const patch = usePatchInvoice()
  const bulkPaid = useBulkMarkPaid()
  const remind = useRemindInvoices()
  const issue = useIssueInvoices()
  const paymentsQueue = usePaymentsQueue('menunggu')
  const { data: queueDetail } = usePaymentDetail(queueOpenId)
  const acceptPayment = useAcceptPayment()
  const rejectPayment = useRejectPayment()
  const attachProof = useAttachInvoiceProof()
  // Default to the first row (design: right panel is pre-populated, not
  // empty, until the admin picks a different athlete) once data has loaded.
  const detailAthleteId = selectedAthlete ?? data?.rows[0]?.athlete_id ?? null
  const { data: detailData } = useInvoiceAthleteDetail(detailAthleteId)

  const run = async (fn: () => Promise<unknown>) => {
    setError(null)
    try {
      await fn()
    } catch (err) {
      setError(apiMessage(err, 'Gagal menyimpan.'))
    }
  }

  if (isLoading || !data) {
    return (
      <div className="iu-page">
        <p className="iu-muted">Memuat iuran…</p>
      </div>
    )
  }

  const monthOptions = buildMonthOptions(data.months_available, data.issuable_months)
  const monthIssued = data.months_available.includes(month)
  const monthIssuable = data.issuable_months.includes(month)
  const showEmpty = !monthIssued && data.rows.length === 0 && data.summary.total_count === 0

  const dashboard = buildDashboard(data.summary)
  const trend = buildTrend(data.summary.monthly_rates, month)
  const avgStats = buildAvgStats(data.summary.monthly_rates)
  const arrears = buildArrears(data.summary.arrears)
  const statusFilters = buildStatusFilters(data.status_counts)
  const levelOptions = buildLevelOptions(levels)
  const rows = buildRows(data.rows)
  const detail = buildDetail(detailData)

  const pickedIds = Object.keys(picked).filter((k) => picked[k])
  const allChecked = rows.length > 0 && rows.every((r) => picked[r.id])
  const toggleAll = () => {
    const next: Record<string, boolean> = {}
    if (!allChecked) rows.forEach((r) => (next[r.id] = true))
    setPicked(next)
  }

  const doSetStatus = (id: string, status: InvoiceStatus) => {
    if (status === 'dispensasi') {
      setDispensasi({ id, reason: '' })
      return
    }
    void run(() => patch.mutateAsync({ id, status }))
  }
  const confirmDispensasi = () => {
    if (!dispensasi || !dispensasi.reason.trim()) return
    void run(async () => {
      await patch.mutateAsync({ id: dispensasi.id, status: 'dispensasi', waived_reason: dispensasi.reason.trim() })
      setDispensasi(null)
    })
  }

  const doBulkPaid = () => {
    void run(async () => {
      await bulkPaid.mutateAsync(pickedIds)
      setFlash(`${pickedIds.length} tagihan ditandai lunas.`)
      setPicked({})
    })
  }
  const doBulkRemind = () => {
    const belumIds = pickedIds.filter((id) => rows.find((r) => r.id === id)?.canRemind)
    void run(async () => {
      const res = await remind.mutateAsync(belumIds)
      setFlash(`Pengingat dikirim ke ${res.sent} orang tua${res.skipped ? ` (${res.skipped} dilewati, sudah diingatkan hari ini)` : ''}.`)
      setPicked({})
    })
  }
  const doRemindOne = (id: string) => {
    void run(async () => {
      const res = await remind.mutateAsync([id])
      if (res.sent) setFlash('Pengingat dikirim.')
    })
  }
  const doIssue = () => {
    void run(async () => {
      const res = await issue.mutateAsync(month)
      setFlash(`${res.created} tagihan diterbitkan untuk ${monthLong(month)}.`)
    })
  }
  const doAccept = (id: string) => {
    void run(async () => {
      await acceptPayment.mutateAsync(id)
      setFlash('Bukti transfer diterima, tagihan ditandai lunas.')
      setQueueOpenId(null)
    })
  }
  const doReject = (id: string) => {
    if (!rejectReason.trim()) return
    void run(async () => {
      await rejectPayment.mutateAsync({ id, reason: rejectReason.trim() })
      setFlash('Bukti transfer ditolak, orang tua diberi tahu.')
      setQueueOpenId(null)
      setRejectReason('')
    })
  }
  const doAttachProof = () => {
    if (!selectedRow || !attachFile || !attachSender.trim()) return
    void run(async () => {
      await attachProof.mutateAsync({ invoiceId: selectedRow.id, senderName: attachSender.trim(), transferDate: attachDate, file: attachFile })
      setFlash('Bukti transfer dipasang, tagihan ditandai lunas.')
      setAttachOpen(false)
      setAttachFile(null)
      setAttachSender('')
    })
  }

  const selectedForDetail = selectedAthlete ?? rows[0]?.athleteId ?? null
  const selectedRow = rows.find((r) => r.athleteId === selectedForDetail)

  return (
    <div className="iu-page">
      <header className="tf-head">
        <div className="tf-head__text">
          <span className="tf-mono tf-eyebrow">KEUANGAN · IURAN BULANAN</span>
          <h1 className="tf-h1">Kelola iuran</h1>
        </div>
        {monthOptions.length > 0 && (
          <div role="radiogroup" aria-label="Bulan" className="iu-months">
            {monthOptions.map((m) => (
              <button
                key={m.value}
                type="button"
                role="radio"
                aria-checked={m.value === month}
                className="iu-month-btn"
                onClick={() => {
                  setMonth(m.value)
                  setPicked({})
                }}
              >
                {m.label}
              </button>
            ))}
          </div>
        )}
      </header>

      <nav aria-label="Bagian keuangan" className="tf-tabs">
        <a href="/keuangan/iuran" aria-current="page">Iuran anggota</a>
        <a href="/keuangan/tarif">Tarif</a>
      </nav>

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

      {canUpdate && (paymentsQueue.data?.rows.length ?? 0) > 0 && (
        <section aria-label="Bukti menunggu verifikasi" className="iu-queue">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Bukti menunggu verifikasi</h2>
            <span className="iu-mono" style={{ fontSize: 10, color: '#8a5a00' }}>{paymentsQueue.data?.pending_count} MENUNGGU</span>
          </div>
          <div className="iu-queue-list">
            {paymentsQueue.data?.rows.map((q) => (
              <button key={q.id} type="button" className="iu-queue-row" onClick={() => setQueueOpenId(q.id)}>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 13, fontWeight: 600 }}>{q.sender_name}</span>
                  <span style={{ fontSize: 11, color: '#6c6e70' }}>{q.lines.map((l) => l.athlete_name).join(' & ')}</span>
                </span>
                <span className="iu-mono" style={{ fontSize: 12, fontWeight: 600 }}>{rp(q.total_amount)}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {showEmpty ? (
        <div className="iu-empty">
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Belum ada tagihan untuk {monthLong(month)}</h2>
          <p className="iu-muted">Tagihan pertama terbit 25 Januari 2027 untuk Februari 2027.</p>
          {canUpdate && monthIssuable && (
            <button type="button" className="tf-btn tf-btn--red" onClick={doIssue} disabled={issue.isPending}>
              Terbitkan tagihan
            </button>
          )}
        </div>
      ) : (
        <>
          <section aria-label="Dashboard iuran" className="iu-dash">
            <div className="iu-dark">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span style={{ fontSize: 14, color: '#dcdddd' }}>Terkumpul {monthLong(month)}</span>
                <span className="iu-mono" style={{ fontSize: 11, color: '#dcdddd' }}>{dashboard.dueText}</span>
              </div>
              <div style={{ fontSize: 34, fontWeight: 600, letterSpacing: '-0.02em' }}>{dashboard.collected}</div>
              <div className="iu-dark__bar">
                <div style={{ height: 10, borderRadius: 999, width: dashboard.pct, background: '#d8452a' }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#dcdddd' }}>
                <span>{dashboard.pct} dari target</span>
                <span className="iu-mono">TARGET {dashboard.target}</span>
              </div>
            </div>
            <div className="iu-kpis">
              <div className="iu-kpi">
                <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#6c6e70' }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#2e9e6b' }} />Sudah bayar
                </span>
                <span style={{ fontSize: 28, fontWeight: 600 }}>{dashboard.paid}</span>
                <span className="iu-mono" style={{ fontSize: 10, color: '#6c6e70' }}>DARI {dashboard.total} ATLET</span>
              </div>
              <div className="iu-kpi">
                <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#6c6e70' }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#d8452a' }} />Belum bayar
                </span>
                <span style={{ fontSize: 28, fontWeight: 600, color: dashboard.unpaidColor }}>{dashboard.unpaid}</span>
                <span className="iu-mono" style={{ fontSize: 10, color: dashboard.unpaidColor }}>{dashboard.unpaidNote}</span>
              </div>
              <div className="iu-kpi">
                <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#6c6e70' }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#7ba7c7' }} />Dispensasi
                </span>
                <span style={{ fontSize: 28, fontWeight: 600 }}>{dashboard.dispensasi}</span>
                <span className="iu-mono" style={{ fontSize: 10, color: '#6c6e70' }}>DIBEBASKAN BULAN INI</span>
              </div>
              <div className="iu-kpi">
                <span style={{ fontSize: 13, color: '#6c6e70' }}>Tunggakan bulan lalu</span>
                <span style={{ fontSize: 28, fontWeight: 600, color: dashboard.arrearsColor }}>{dashboard.arrearsCount}</span>
                <span className="iu-mono" style={{ fontSize: 10, color: '#6c6e70' }}>{dashboard.arrearsNote}</span>
              </div>
            </div>
          </section>

          <div className="iu-charts">
            <section aria-label="Tingkat pelunasan per bulan" className="iu-chart-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Tingkat pelunasan per bulan</h2>
                <span style={{ display: 'flex', gap: 12, fontSize: 11, color: '#4a4c4e' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 2, background: '#2e9e6b' }} />Lunas
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 2, background: '#d8452a' }} />Belum lunas
                  </span>
                </span>
              </div>
              {avgStats.length > 0 && (
                <div className="iu-avg-grid">
                  {avgStats.map((s) => (
                    <div className="iu-avg" key={s.label}>
                      <span style={{ fontSize: 12, color: '#6c6e70' }}>{s.label}</span>
                      <span style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em', color: s.color }}>{s.value}</span>
                      <span className="iu-mono" style={{ fontSize: 10, color: '#6c6e70' }}>{s.note}</span>
                    </div>
                  ))}
                </div>
              )}
              {trend.length > 0 ? (
                <div role="img" aria-label={trend.map((t) => t.aria).join(', ')} className="iu-trend">
                  {trend.map((t) => (
                    <button key={t.month} type="button" className="iu-trend-bar" style={{ background: t.bg }} onClick={() => setMonth(t.month)} aria-label={t.aria}>
                      <span style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 4, width: '100%' }}>
                        <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, flex: '0 1 26px' }}>
                          <span className="iu-mono" style={{ fontSize: 10, color: '#1f7d52' }}>{t.pct}</span>
                          <span style={{ width: '100%', height: t.h, borderRadius: '6px 6px 3px 3px', background: '#2e9e6b' }} />
                        </span>
                        <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, flex: '0 1 26px' }}>
                          <span className="iu-mono" style={{ fontSize: 10, color: '#c0402a' }}>{t.belumPct}</span>
                          <span style={{ width: '100%', height: t.belumH, borderRadius: '6px 6px 3px 3px', background: '#d8452a' }} />
                        </span>
                      </span>
                      <span className="iu-mono" style={{ fontSize: 10, color: t.monthColor }}>{t.label}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="iu-muted">Belum cukup bulan bertagihan untuk grafik.</p>
              )}
            </section>

            <section aria-label="Tunggakan" className="iu-arrears-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
                <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Tunggakan</h2>
                <span className="iu-mono" style={{ fontSize: 10, color: '#c0402a' }}>
                  {arrears.length ? `${new Set(data.summary.arrears.map((a) => a.athlete_id)).size} ATLET` : 'BERES'}
                </span>
              </div>
              <div className="iu-arrears-list">
                <div className="iu-mono iu-arrears-head"><span>ATLET</span><span>BULAN</span><span style={{ textAlign: 'right' }}>JUMLAH</span></div>
                {arrears.map((a) => (
                  <button
                    key={a.athleteId}
                    type="button"
                    className={`iu-arrears-row${a.athleteId === selectedForDetail ? ' iu-arrears-row--on' : ''}`}
                    onClick={() => setSelectedAthlete(a.athleteId)}
                  >
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: 'block', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.name}</span>
                      <span style={{ fontSize: 11, color: '#6c6e70' }}>{a.level}</span>
                    </span>
                    <span className="iu-mono" style={{ fontSize: 10, lineHeight: 1.4, color: a.color }}>{a.months}</span>
                    <span className="iu-mono" style={{ textAlign: 'right', fontSize: 12, color: a.color }}>{a.amount}</span>
                  </button>
                ))}
                {arrears.length === 0 && <div style={{ padding: '14px 12px', fontSize: 13, color: '#6c6e70' }}>Tidak ada tunggakan.</div>}
              </div>
            </section>
          </div>

          <div className="iu-split">
            <section aria-label="Status pembayaran" className="iu-table-section">
              <div className="iu-filters">
                <h2 style={{ margin: '0 8px 0 0', fontSize: 18, fontWeight: 600 }}>Status atlet · {monthLong(month)}</h2>
                <div role="group" aria-label="Filter status" className="iu-chips">
                  {statusFilters.map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      className="iu-chip"
                      aria-pressed={statusFilter === f.key}
                      onClick={() => {
                        setStatusFilter(f.key)
                        setPicked({})
                      }}
                    >
                      {f.label} <span className="iu-mono" style={{ fontSize: 10, opacity: 0.7 }}>{f.n}</span>
                    </button>
                  ))}
                </div>
                <select
                  aria-label="Filter level"
                  className="iu-fld"
                  value={levelF}
                  onChange={(e) => {
                    setLevelF(e.target.value)
                    setPicked({})
                  }}
                >
                  {levelOptions.map((o) => (
                    <option key={o.value || 'all'} value={o.value}>{o.label}</option>
                  ))}
                </select>
                <label className="iu-search">
                  <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Cari atlet</span>
                  <input
                    type="search"
                    aria-label="Cari atlet"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value)
                      setPicked({})
                    }}
                    placeholder="Cari atlet…"
                  />
                </label>
              </div>

              {canUpdate && pickedIds.length > 0 && (
                <div role="toolbar" aria-label="Aksi massal" className="iu-bulkbar">
                  <span style={{ fontSize: 13, fontWeight: 600, marginRight: 'auto' }}>{pickedIds.length} atlet dipilih</span>
                  <button type="button" style={{ background: '#2e9e6b', color: '#ffffff' }} onClick={doBulkPaid} disabled={bulkPaid.isPending}>
                    Tandai lunas
                  </button>
                  <button type="button" style={{ background: '#ffffff', color: '#1b1c1e' }} onClick={doBulkRemind} disabled={remind.isPending}>
                    Kirim pengingat
                  </button>
                  <button type="button" style={{ background: 'transparent', color: '#ffffff', border: '1px solid #4a4c4e' }} onClick={() => setPicked({})}>
                    Batal
                  </button>
                </div>
              )}

              <div className="iu-table-wrap">
                <div className="iu-table">
                  <div className="iu-row-head" role="row">
                    {canUpdate && <input type="checkbox" aria-label="Pilih semua yang tampil" checked={allChecked} onChange={toggleAll} />}
                    {!canUpdate && <span />}
                    <span>ATLET</span>
                    <span>LEVEL · PROGRAM</span>
                    <span style={{ textAlign: 'right' }}>IURAN</span>
                    <span>KETERANGAN</span>
                    <span>TANDAI STATUS</span>
                    <span />
                  </div>
                  {rows.map((r) => {
                    const on = r.athleteId === selectedForDetail
                    return (
                      <div key={r.id} role="row" className={`iu-row${on ? ' iu-row--on' : ''}`}>
                        {canUpdate ? (
                          <input
                            type="checkbox"
                            aria-label={`Pilih ${r.name}`}
                            checked={!!picked[r.id]}
                            onChange={() => setPicked((p) => ({ ...p, [r.id]: !p[r.id] }))}
                          />
                        ) : (
                          <span />
                        )}
                        <button type="button" className="iu-who-btn" onClick={() => setSelectedAthlete(r.athleteId)}>
                          <span aria-hidden="true" className="iu-avatar">{r.initials}</span>
                          <span style={{ minWidth: 0 }}>
                            <span style={{ display: 'block', fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.name}</span>
                            <span className="iu-mono" style={{ display: 'block', fontSize: 10, color: '#6c6e70' }}>{r.regNo}</span>
                          </span>
                        </button>
                        <span style={{ fontSize: 12, color: '#4a4c4e' }}>
                          {r.level}<br /><span style={{ color: '#6c6e70' }}>{r.program}</span>
                        </span>
                        <span className="iu-mono" style={{ textAlign: 'right', fontSize: 12 }}>{r.amount}</span>
                        <span style={{ fontSize: 11, lineHeight: 1.35, color: r.noteColor }}>{r.note}</span>
                        <div role="radiogroup" aria-label={`Status iuran ${r.name}`} className="iu-seg">
                          {(['belum', 'lunas', 'dispensasi'] as const).map((s) => (
                            <button
                              key={s}
                              type="button"
                              role="radio"
                              aria-checked={r.status === s}
                              disabled={!canUpdate || !!r.pendingSubmissionId}
                              title={r.pendingSubmissionId ? 'Tinjau bukti transfer dulu di "Bukti menunggu verifikasi"' : undefined}
                              style={
                                r.status === s
                                  ? { background: s === 'lunas' ? '#2e9e6b' : s === 'dispensasi' ? '#7ba7c7' : '#1b1c1e', color: '#ffffff' }
                                  : undefined
                              }
                              onClick={() => canUpdate && !r.pendingSubmissionId && doSetStatus(r.id, s)}
                            >
                              {s === 'belum' ? 'Belum' : s === 'lunas' ? 'Lunas' : 'Dispensasi'}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          className="iu-bell"
                          aria-label={`Kirim pengingat ke orang tua ${r.name}`}
                          title={`Kirim pengingat ke orang tua ${r.name}`}
                          disabled={!canUpdate || !r.canRemind}
                          onClick={() => doRemindOne(r.id)}
                        >
                          <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#4a4c4e" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
                            <path d="M6 10a6 6 0 0 1 12 0v5l2 3H4l2-3zM10 21h4" />
                          </svg>
                        </button>
                      </div>
                    )
                  })}
                  {rows.length === 0 && <p style={{ padding: '20px 14px', fontSize: 13, color: '#6c6e70' }}>Tidak ada atlet yang cocok dengan filter.</p>}
                </div>
              </div>
              <div className="iu-mono" style={{ fontSize: 11, color: '#6c6e70' }}>{rows.length} DARI {data.summary.total_count} ATLET DITAMPILKAN</div>
            </section>

            <aside aria-label="Detail atlet" className="iu-detail">
              {selectedRow && (
                <div className="iu-detail__head">
                  <span aria-hidden="true" className="iu-detail__avatar">{selectedRow.initials}</span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 18, fontWeight: 600 }}>{selectedRow.name}</div>
                    <div style={{ fontSize: 12, color: '#6c6e70' }}>{selectedRow.level} · {selectedRow.program}</div>
                  </div>
                </div>
              )}
              <dl className="iu-facts">
                <dt>No. anggota</dt><dd className="iu-mono">{selectedRow?.regNo ?? '—'}</dd>
                <dt>Orang tua/wali</dt><dd>{detail?.parentName ?? '—'}</dd>
                {detail?.otherParents.map((p, i) => (
                  <Fragment key={i}>
                    <dt></dt>
                    <dd>{p.name} · {p.phone}</dd>
                  </Fragment>
                ))}
                <dt>Handphone</dt><dd>{detail?.phone ?? '—'}</dd>
                <dt>Iuran</dt><dd className="iu-mono">{detail?.amount ?? (selectedRow ? `Rp ${selectedRow.amount}` : '—')} / BULAN</dd>
              </dl>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span className="iu-mono" style={{ fontSize: 10, letterSpacing: '0.08em', color: '#6c6e70' }}>RIWAYAT PEMBAYARAN</span>
                {(detail?.history ?? []).map((h) => (
                  <div className={`iu-history-row${h.monthIso === month ? ' iu-history-row--on' : ''}`} key={h.monthIso}>
                    <span style={{ width: 64, fontWeight: 600 }}>{h.month}</span>
                    <span style={{ flex: 1, fontSize: 12, color: '#4a4c4e' }}>{h.detail}</span>
                    <span className="iu-mono" style={{ fontSize: '9.5px', padding: '3px 6px', borderRadius: 5, background: h.bg, color: h.fg }}>{h.label}</span>
                  </div>
                ))}
                {detail && detail.history.length === 0 && <p className="iu-muted">Belum ada riwayat.</p>}
                {!detail && <p className="iu-muted">Pilih atlet untuk melihat riwayat.</p>}
              </div>
              {canUpdate && selectedRow && selectedRow.status === 'belum' && !selectedRow.pendingSubmissionId && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span className="iu-mono" style={{ fontSize: 10, letterSpacing: '0.08em', color: '#6c6e70' }}>
                    BUKTI TRANSFER {monthLong(month).split(' ')[0].toUpperCase()}
                  </span>
                  {!attachOpen ? (
                    <button type="button" className="iu-dropzone" onClick={() => setAttachOpen(true)}>
                      Seret foto struk transfer ke sini
                    </button>
                  ) : (
                    <div className="iu-dialog" style={{ maxWidth: 'none', padding: 12 }}>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                        Nama pengirim (wajib)
                        <input value={attachSender} onChange={(e) => setAttachSender(e.target.value)} placeholder="mis. dikirim lewat WhatsApp" />
                      </label>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                        Tanggal transfer
                        <input type="date" value={attachDate} max={dateISOInTimeZone(new Date())} onChange={(e) => setAttachDate(e.target.value)} />
                      </label>
                      <label style={{ fontSize: 12, display: 'flex', flexDirection: 'column', gap: 4 }}>
                        Berkas
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          onChange={(e) => setAttachFile(e.target.files?.[0] ?? null)}
                        />
                      </label>
                      <div className="iu-dialog__actions">
                        <button type="button" className="tf-btn" onClick={() => { setAttachOpen(false); setAttachFile(null) }}>Batal</button>
                        <button
                          type="button"
                          className="tf-btn tf-btn--red"
                          disabled={!attachFile || !attachSender.trim() || attachProof.isPending}
                          onClick={doAttachProof}
                        >
                          Pasang bukti &amp; tandai lunas
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </aside>
          </div>
        </>
      )}

      {dispensasi && (
        <div className="iu-dialog-backdrop" role="dialog" aria-modal="true" aria-label="Alasan dispensasi">
          <div className="iu-dialog">
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Alasan dispensasi</h2>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
              Alasan (wajib)
              <input
                value={dispensasi.reason}
                onChange={(e) => setDispensasi({ ...dispensasi, reason: e.target.value })}
                placeholder="mis. keringanan ekonomi"
                autoFocus
              />
            </label>
            <div className="iu-dialog__actions">
              <button type="button" className="tf-btn" onClick={() => setDispensasi(null)}>Batal</button>
              <button type="button" className="tf-btn tf-btn--red" disabled={!dispensasi.reason.trim()} onClick={confirmDispensasi}>
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}

      {queueOpenId && queueDetail && (
        <div className="iu-dialog-backdrop" role="dialog" aria-modal="true" aria-label="Verifikasi bukti transfer">
          <div className="iu-dialog" style={{ maxWidth: 460 }}>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{queueDetail.sender_name}</h2>
            <span className="iu-mono" style={{ fontSize: 11, color: '#6c6e70' }}>
              Transfer {queueDetail.transfer_date} · ref {queueDetail.reference}
            </span>
            <ProofPreview id={queueDetail.id} mime={queueDetail.proof_content_type} />
            {queueDetail.status === 'diterima' && queueDetail.receipt_no && (
              <button type="button" className="tf-btn" onClick={() => void openAuthedFileInNewTab(paymentReceiptUrl(queueDetail.id))}>
                Unduh kuitansi {queueDetail.receipt_no} ↓
              </button>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {queueDetail.lines.map((l) => (
                <div key={l.invoice_id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>{l.athlete_name} · {monthLong(l.period_month)}</span>
                  <span className="iu-mono">{rp(l.amount)}</span>
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 600, borderTop: '1px solid #e2e3e3', paddingTop: 6 }}>
                <span>Total</span>
                <span className="iu-mono">{rp(queueDetail.total_amount)}</span>
              </div>
            </div>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
              Alasan tolak (wajib bila menolak)
              <input value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="mis. nominal kurang" />
            </label>
            <div className="iu-dialog__actions">
              <button type="button" className="tf-btn" onClick={() => { setQueueOpenId(null); setRejectReason('') }}>Tutup</button>
              <button type="button" className="tf-btn" style={{ background: '#fdece8', color: '#8a2c1a' }} disabled={!rejectReason.trim() || rejectPayment.isPending} onClick={() => doReject(queueDetail.id)}>
                Tolak
              </button>
              <button type="button" className="tf-btn" style={{ background: '#2e9e6b', color: '#ffffff' }} disabled={acceptPayment.isPending} onClick={() => doAccept(queueDetail.id)}>
                Terima
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function ProofPreview({ id, mime }: { id: string; mime: string }) {
  const isImage = mime.startsWith('image/')
  const { url, loading, error } = useAuthedBlobUrl(isImage ? paymentProofUrl(id) : null)
  if (!isImage) {
    return (
      <button
        type="button"
        className="tf-btn"
        onClick={() => void openAuthedFileInNewTab(paymentProofUrl(id))}
      >
        Buka bukti (PDF) ↗
      </button>
    )
  }
  if (loading) return <div className="iu-dropzone" aria-hidden="true" />
  if (error || !url) return <p className="iu-muted">Gagal memuat bukti.</p>
  return <img src={url} alt="Bukti transfer" style={{ width: '100%', borderRadius: 12, maxHeight: 280, objectFit: 'contain', background: '#f4f4f4' }} />
}
