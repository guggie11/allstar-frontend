/**
 * Halaman Pembayaran (orang tua), kontrak pembayaran.md, desain
 * Pembayaran.dc.html — satu halaman untuk semua anak dalam satu akun
 * keluarga (tidak seperti Profil anak/Riwayat lomba yang menampilkan satu
 * anak pada satu waktu): chip "anak" di sini memfilter tampilan, bukan
 * berpindah halaman.
 *
 * Shapes diverifikasi field-demi-field terhadap pb-backend commit 46e55d9
 * (schemas/finance.py ParentPaymentsPageOut dkk, api/v1/family/router.py);
 * `kid_ids` dan `sender_name_default` ditambahkan backend menyusul follow-up
 * owner (commit a3d43b5 -> 46e55d9) dan sudah dipakai di sini.
 *
 * Penyimpangan dari desain (dicatat di laporan tugas):
 * 1. Kalimat "Iuran yang lewat tanggal 10 ... menutup check-in latihan"
 *    DIHAPUS dari "Aturan iuran" — keputusan owner: overdue tidak memblokir
 *    check-in.
 * 2. "Ajukan dispensasi" tidak membuka form "menu Pesan" (tidak ada) —
 *    tombol langsung mengirim notifikasi in-app ke finance.update dan
 *    menampilkan "Admin akan menghubungi Anda."
 */
import { useState } from 'react'
import { Sidebar, apiMessage } from '@/features/family/shell'
import {
  useFamilyPayments,
  useRequestDispensation,
  useSubmitPayment,
  familyReceiptUrl,
  type ActiveBill,
} from '@/features/finance/queries'
import { openAuthedFileInNewTab } from '@/features/family/blob'
import { dateISOInTimeZone } from '@/shared/lib/timezone'
import {
  buildBills,
  buildHistory,
  buildKidCards,
  buildKidChips,
  buildPickSummary,
  buildRates,
  buildReference,
  buildSummary,
  currentMonthLabel,
  validatePaymentForm,
  validateProofFile,
} from './model'
import '../profil-anak/profil-anak.css'
import './pembayaran.css'

const ACCENT = '#d8452a'

type Step = 'idle' | 'form' | 'sent'

function monthShortOfTitle(title: string): string {
  // "Iuran Februari 2027" -> "FEB"
  const word = title.split(' ')[1] ?? ''
  return word.slice(0, 3).toUpperCase()
}

export function PembayaranPage() {
  const { data, isLoading, isError, refetch } = useFamilyPayments()
  const submit = useSubmitPayment()
  const dispensation = useRequestDispensation()

  const [shownKids, setShownKids] = useState<Set<string>>(new Set())
  const [picked, setPicked] = useState<Record<string, boolean>>({})
  const [step, setStep] = useState<Step>('idle')
  const [sender, setSender] = useState('')
  const [date, setDate] = useState(() => dateISOInTimeZone(new Date()))
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [sentNote, setSentNote] = useState('')
  const [dispAsked, setDispAsked] = useState(false)

  if (isLoading || !data) {
    return (
      <div className="pf">
        <div className="pf-shell">
          <aside className="pf-sb" aria-hidden="true" />
          <main className="pf-main">
            <p className="pf-muted">Memuat pembayaran…</p>
          </main>
        </div>
      </div>
    )
  }
  if (isError) {
    return (
      <div className="pf">
        <div className="pf-shell">
          <main className="pf-main">
            <p role="alert" className="pf-muted">Gagal memuat pembayaran.</p>
            <button type="button" className="pf-btn-dark" onClick={() => refetch()}>Coba lagi</button>
          </main>
        </div>
      </div>
    )
  }

  const kidChips = buildKidChips(data.kids, shownKids)
  const kidCards = buildKidCards(data.kids)
  const summary = buildSummary(data.summary)
  const billRows = buildBills(data.active_bills, shownKids, data.kids, picked)
  const rates = buildRates(data.rules.prices)
  const history = buildHistory(data.history, shownKids, data.kids)

  const chosen: ActiveBill[] = data.active_bills.filter((b) => picked[b.invoice_id] && b.status !== 'menunggu')
  const pick = buildPickSummary(chosen, ACCENT)
  const reference = buildReference(chosen, monthShortOfTitle)
  const chosenTotal = chosen.reduce((n, b) => n + b.amount, 0)
  const selectable = billRows.filter((b) => !b.locked)
  const allPicked = selectable.length > 0 && selectable.every((b) => picked[b.id])

  const toggleBill = (id: string) => {
    if (step === 'sent') return
    setPicked((p) => ({ ...p, [id]: !p[id] }))
  }
  const selectAll = () => {
    const next = { ...picked }
    selectable.forEach((b) => (next[b.id] = !allPicked))
    setPicked(next)
  }
  const pickKid = (id: string) => {
    setShownKids(id === '' ? new Set() : new Set([id]))
  }

  const startPay = () => {
    if (!chosen.length) return
    setStep('form')
    setError('')
    // Prefill with the logged-in user's own name (contract: still editable —
    // the sender may not be the account holder, e.g. a grandparent
    // transferring on the parent's behalf) — only if the field is untouched.
    setSender((s) => (s.trim() ? s : data.sender_name_default))
  }
  const cancelPay = () => {
    setStep('idle')
    setError('')
    setFile(null)
  }
  const onAttach = (f: File | null) => {
    if (!f) return
    const err = validateProofFile(f)
    if (err) {
      setError(err)
      return
    }
    setFile(f)
    setError('')
  }
  const doSubmit = () => {
    const todayISO = dateISOInTimeZone(new Date())
    const err = validatePaymentForm({ chosenCount: chosen.length, file, senderName: sender, transferDate: date, todayISO })
    if (err) {
      setError(err)
      return
    }
    const names = chosen.map((b) => `${b.athlete_name.split(' ')[0]} ${b.title.replace('Iuran ', '')}`).join(', ')
    submit.mutate(
      { invoiceIds: chosen.map((b) => b.invoice_id), senderName: sender.trim(), transferDate: date, file: file! },
      {
        onSuccess: () => {
          setSentNote(`${names}. Tagihan terkunci supaya tidak dibayar dua kali. Kuitansi dikirim setelah admin menandai lunas.`)
          setStep('sent')
          setFile(null)
          setPicked({})
        },
        onError: (e) => setError(apiMessage(e, 'Gagal mengirim bukti transfer.')),
      },
    )
  }
  const doAskDisp = () => {
    dispensation.mutate({}, { onSuccess: () => setDispAsked(true) })
  }

  const noBills = billRows.length === 0
  const payTitle = step === 'form' ? 'Bayar dengan transfer bank' : step === 'sent' ? 'Pembayaran dikirim' : 'Cara membayar'

  return (
    <div className="pf">
      <div className="pf-shell">
        <Sidebar athletes={data.kids.map(() => ({ is_self: false }))} active="Pembayaran" />
        <main className="pf-main">
          <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span className="pf-mono" style={{ fontSize: 11, letterSpacing: '0.1em', color: '#6c6e70' }}>TAGIHAN · BAYAR · RIWAYAT · KUITANSI</span>
              <h1 style={{ margin: 0, fontSize: 40, fontWeight: 600, letterSpacing: '-0.03em', lineHeight: 1.05 }}>Pembayaran</h1>
              <span style={{ fontSize: 14, color: '#4a4c4e' }}>Tagihan semua anak dalam satu akun. Bisa dibayar sekaligus dengan satu kali transfer.</span>
            </div>
            <div role="group" aria-label="Tampilkan anak" className="pb-chipgroup">
              {kidChips.map((c) => (
                <button key={c.id || 'all'} type="button" aria-pressed={c.pressed} className="pb-chip" onClick={() => pickKid(c.id)}>
                  {c.initials && (
                    <span aria-hidden="true" className="pb-chip-av" style={{ background: c.color }}>{c.initials}</span>
                  )}
                  {c.name}
                </button>
              ))}
            </div>
          </header>

          <section aria-label="Ringkasan tagihan" className="pb-summary">
            <div className="pb-summary-dark">
              <span style={{ fontSize: 13, color: '#b8babb' }}>Total belum dibayar</span>
              <span style={{ fontSize: 34, fontWeight: 600, letterSpacing: '-0.02em' }}>{summary.total}</span>
              <span style={{ fontSize: 13, color: summary.lateColor }}>{summary.late}</span>
              {summary.pending && <span className="pf-mono" style={{ fontSize: 10, letterSpacing: '0.04em', color: '#b8babb' }}>{summary.pending}</span>}
            </div>
            {kidCards.map((k) => (
              <div key={k.id} className="pb-kidcard" style={{ borderLeftColor: k.color }}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  <span aria-hidden="true" className="pb-kidcard-av" style={{ background: k.color }}>{k.initials}</span>
                  <span style={{ flex: 1 }}>
                    <span style={{ display: 'block', fontSize: 15, fontWeight: 600 }}>{k.name}</span>
                    <span style={{ fontSize: 12, color: '#6c6e70' }}>{k.klass}</span>
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontSize: 12, color: '#6c6e70' }}>Iuran per bulan</span>
                  <span className="pf-mono" style={{ fontSize: 13, fontWeight: 600 }}>{k.fee}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 12, color: '#6c6e70' }}>{currentMonthLabel(dateISOInTimeZone(new Date()))}</span>
                  <span className="pf-mono pb-pill" style={{ background: k.stBg, color: k.stFg }}>{k.status}</span>
                </div>
              </div>
            ))}
          </section>

          <div className="pb-row">
            <section aria-labelledby="pb-tg-h" className="pb-card pb-bills">
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10, alignItems: 'baseline' }}>
                <h2 id="pb-tg-h" style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>Tagihan aktif</h2>
                {selectable.length > 0 && (
                  <button type="button" className="pb-link" onClick={selectAll}>{allPicked ? 'Batal pilih semua' : 'Pilih semua'}</button>
                )}
              </div>
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {billRows.map((b) => (
                  <li key={b.id} className="pb-bill" style={{ borderColor: b.border, background: b.bg }}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={b.checked}
                      aria-label={b.aria}
                      disabled={b.locked}
                      className="pb-check"
                      style={{ borderColor: b.checked ? '#1b1c1e' : '#a3a5a7', background: b.checked ? '#1b1c1e' : '#ffffff', opacity: b.locked ? 0.3 : 1, cursor: b.locked ? 'default' : 'pointer' }}
                      onClick={() => toggleBill(b.id)}
                    >
                      {b.checked ? '✓' : ''}
                    </button>
                    <span aria-hidden="true" className="pb-bill-av" style={{ background: b.color }}>{b.init}</span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: 'block', fontSize: 14, fontWeight: 600 }}>{b.title}</span>
                      <span style={{ fontSize: 12, color: '#6c6e70' }}>{b.sub}</span>
                      {b.noteDisplay && <span style={{ display: 'block', marginTop: 4, fontSize: 12, color: '#b53a22' }}>{b.note}</span>}
                    </span>
                    <span style={{ flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                      <span className="pf-mono" style={{ fontSize: 14, fontWeight: 600 }}>{b.amount}</span>
                      <span className="pf-mono pb-pill" style={{ fontSize: 9.5, background: b.stBg, color: b.stFg }}>{b.status}</span>
                    </span>
                  </li>
                ))}
                {noBills && <li className="pb-empty">Tidak ada tagihan aktif.</li>}
              </ul>
              <div className="pb-bills-footer">
                <span style={{ fontSize: 13, color: '#4a4c4e' }}>{pick.label}</span>
                <button type="button" aria-disabled={pick.disabled} disabled={pick.disabled} className="pf-btn-dark" style={{ background: pick.btnBg }} onClick={startPay}>
                  {pick.btn}
                </button>
              </div>
            </section>

            <section aria-labelledby="pb-by-h" className="pb-card pb-pay" style={{ borderColor: step === 'form' ? ACCENT : '#e2e3e3' }}>
              <h2 id="pb-by-h" style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>{payTitle}</h2>
              {step === 'idle' && (
                <>
                  <span style={{ fontSize: 13, lineHeight: 1.55, color: '#4a4c4e' }}>
                    Pilih satu atau beberapa tagihan di kiri, lalu tekan <b style={{ fontWeight: 600 }}>Bayar</b>. Tagihan untuk beberapa anak boleh digabung dalam satu transfer.
                  </span>
                  <ol style={{ margin: 0, padding: '0 0 0 18px', display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: '#1b1c1e', listStyleType: 'decimal' }}>
                    <li>Transfer sesuai total ke rekening Allstar.</li>
                    <li>Unggah foto bukti transfer.</li>
                    <li>Admin mengecek dan menandai lunas, biasanya 1×24 jam hari kerja.</li>
                  </ol>
                </>
              )}
              {step === 'form' && (
                <>
                  <div className="pb-lines">
                    {chosen.map((b) => (
                      <div key={b.invoice_id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 13 }}>
                        <span>{b.athlete_name.split(' ')[0]} · {b.title}</span>
                        <span className="pf-mono">{b.amount.toLocaleString('id-ID')}</span>
                      </div>
                    ))}
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, borderTop: '1px solid #e2e3e3', paddingTop: 8, fontSize: 15, fontWeight: 600 }}>
                      <span>Total transfer</span>
                      <span className="pf-mono">Rp {chosenTotal.toLocaleString('id-ID')}</span>
                    </div>
                  </div>
                  {data.bank_account ? (
                    <div className="pb-bank">
                      <span className="pf-mono" style={{ fontSize: 10, letterSpacing: '0.06em', color: '#6c6e70' }}>TRANSFER KE</span>
                      <span style={{ fontSize: 14, fontWeight: 600 }}>{data.bank_account.bank_name} · {data.bank_account.account_number}</span>
                      <span style={{ fontSize: 12, color: '#4a4c4e' }}>a.n. {data.bank_account.account_holder}</span>
                      <span style={{ fontSize: 11, color: '#6c6e70' }}>Tulis berita transfer: <b className="pf-mono" style={{ fontWeight: 600, color: '#1b1c1e' }}>{reference}</b></span>
                    </div>
                  ) : (
                    <p role="alert" className="pb-bank-missing">Rekening klub belum diatur. Hubungi admin.</p>
                  )}
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12 }}>
                    Nama pengirim di rekening
                    <input className="pf-fld" value={sender} onChange={(e) => { setSender(e.target.value); setError('') }} />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12 }}>
                    Tanggal transfer
                    <input type="date" className="pf-fld" value={date} max={dateISOInTimeZone(new Date())} onChange={(e) => { setDate(e.target.value); setError('') }} />
                  </label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12 }}>
                    Bukti transfer
                    <label className="pb-filebtn" data-filled={file ? 'true' : undefined} style={{ borderColor: file ? '#1f7d52' : '#c9cacb', background: file ? '#f3faf6' : '#fafafa', color: file ? '#1f7d52' : '#6c6e70' }}>
                      {file ? `📎 ${file.name} · ganti` : 'Pilih foto / PDF bukti transfer'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        onChange={(e) => {
                          const f = e.target.files?.[0] ?? null
                          e.target.value = ''
                          onAttach(f)
                        }}
                      />
                    </label>
                  </div>
                  <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap' }}>
                    {error && <span role="alert" style={{ fontSize: 12, color: '#c0402a' }}>{error}</span>}
                    <button type="button" className="pb-btn-outline" onClick={cancelPay}>Batal</button>
                    <button type="button" className="pf-btn-dark" style={{ background: ACCENT }} disabled={submit.isPending} onClick={doSubmit}>
                      Kirim bukti transfer
                    </button>
                  </div>
                </>
              )}
              {step === 'sent' && (
                <>
                  <div className="pb-sent">
                    <span style={{ fontSize: 15, fontWeight: 600 }}>Bukti terkirim, menunggu verifikasi admin</span>
                    <span style={{ fontSize: 13, lineHeight: 1.5 }}>{sentNote}</span>
                  </div>
                  <button type="button" className="pb-btn-outline" style={{ alignSelf: 'flex-start' }} onClick={cancelPay}>Selesai</button>
                </>
              )}
            </section>
          </div>

          <div className="pb-row">
            <section aria-labelledby="pb-rw-h" className="pb-card pb-history" style={{ padding: 0 }}>
              <div style={{ padding: '16px 18px', display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'baseline', borderBottom: '1px solid #e2e3e3' }}>
                <h2 id="pb-rw-h" style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Riwayat pembayaran</h2>
                <span className="pf-mono" style={{ fontSize: 10, color: '#6c6e70' }}>{history.length} TRANSAKSI</span>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table className="pb-table">
                  <thead>
                    <tr className="pf-mono">
                      <th scope="col">TANGGAL</th>
                      <th scope="col">TAGIHAN</th>
                      <th scope="col" style={{ textAlign: 'right' }}>JUMLAH</th>
                      <th scope="col">STATUS</th>
                      <th scope="col" style={{ textAlign: 'right' }}>KUITANSI</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((h) => (
                      <tr key={h.id}>
                        <td className="pf-mono" style={{ whiteSpace: 'nowrap', fontSize: 12 }}>{h.date}</td>
                        <td>
                          <span style={{ display: 'block', fontWeight: 500 }}>{h.title}</span>
                          <span style={{ fontSize: 12, color: '#6c6e70' }}>{h.kids}</span>
                          {h.reasonDisplay && <span style={{ display: 'block', fontSize: 12, color: '#b53a22' }}>{h.reason}</span>}
                        </td>
                        <td className="pf-mono" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{h.amount}</td>
                        <td><span className="pf-mono pb-pill" style={{ fontSize: 9.5, background: h.stBg, color: h.stFg, whiteSpace: 'nowrap' }}>{h.status}</span></td>
                        <td style={{ textAlign: 'right' }}>
                          {h.receiptDisplay ? (
                            <button
                              type="button"
                              className="pb-link"
                              style={{ fontWeight: 600, color: '#c0402a' }}
                              onClick={() => openAuthedFileInNewTab(familyReceiptUrl(h.id)).catch(() => setError('Gagal membuka kuitansi.'))}
                            >
                              Unduh PDF ↓
                            </button>
                          ) : (
                            <span style={{ fontSize: 12, color: '#a3a5a7' }}>—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {history.length === 0 && <p className="pf-muted" style={{ padding: 16 }}>Belum ada riwayat pembayaran.</p>}
              </div>
            </section>

            <div style={{ flex: '2 1 360px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <section aria-labelledby="pb-at-h" className="pb-card">
                <h2 id="pb-at-h" style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Aturan iuran</h2>
                <ul style={{ margin: 0, padding: '0 0 0 18px', display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, lineHeight: 1.5, listStyleType: 'disc' }}>
                  <li>Iuran dibayar per bulan, jatuh tempo tanggal <b style={{ fontWeight: 600 }}>{data.rules.due_day}</b> setiap bulan.</li>
                  {rates.map((r) => (
                    <li key={r.label}>{r.label} {r.amount} per bulan.</li>
                  ))}
                  <li>Pendaftaran gratis, tidak ada biaya pendaftaran.</li>
                  <li>Izin dan libur klub tidak mengurangi iuran bulan berjalan.</li>
                  <li>Tagihan, pengingat, dan kuitansi dikirim ke ayah dan ibu. Bila salah satu sudah mengunggah bukti, tagihan terkunci untuk yang lain.</li>
                  <li>Sesi tambahan (privat, Street Rolling, Fun Holiday) ditagihkan setelah dikonfirmasi admin.</li>
                </ul>
              </section>
              <section aria-labelledby="pb-ds-h" className="pb-card" style={{ background: '#f4f4f4' }}>
                <h2 id="pb-ds-h" style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Butuh keringanan?</h2>
                <span style={{ fontSize: 13, lineHeight: 1.5, color: '#4a4c4e' }}>
                  Untuk kondisi khusus (sakit panjang, cedera, kendala keuangan), ajukan dispensasi atau penundaan. Admin akan menghubungi Anda.
                </span>
                <button type="button" className="pb-btn-outline" style={{ alignSelf: 'flex-start' }} disabled={dispAsked || dispensation.isPending} onClick={doAskDisp}>
                  {dispAsked ? 'Permintaan terkirim ke admin ✓' : 'Ajukan dispensasi'}
                </button>
              </section>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
