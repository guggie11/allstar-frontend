import { useEffect, useMemo, useState } from 'react'
import { usePermission } from '@/features/auth/usePermission'
import { classLevels, programs as programApi, tiers as tierApi } from '@/features/training/queries'
import { EMPTY_FEES, useBankAccount, useCancelTariff, useScheduleTariff, useTariffs, useUpdateBankAccount } from '@/features/finance/queries'
import { apiMessage } from '@/pages/curriculum/model'
import {
  type Draft,
  buildFees,
  buildHistory,
  buildKpis,
  buildRows,
  buildSchedulePayload,
  digits,
  draftFromPairs,
  feeDraftFromFees,
  monthLabel,
  scheduleShort,
} from './model'
import './tarif.css'

export function TarifPage() {
  const canUpdate = usePermission('finance.update')
  const { data, isLoading } = useTariffs()
  const { data: levels = [] } = classLevels.useList()
  const { data: tiersData = [] } = tierApi.useList()
  const { data: progs = [] } = programApi.useList()
  const schedule = useScheduleTariff()
  const cancel = useCancelTariff()
  const { data: bankAccount } = useBankAccount()
  const updateBank = useUpdateBankAccount()
  const [bankDraft, setBankDraft] = useState({ bank_name: '', account_number: '', account_holder: '' })
  const [bankEditing, setBankEditing] = useState(false)
  const [bankError, setBankError] = useState<string | null>(null)

  useEffect(() => {
    if (bankAccount && !bankEditing) setBankDraft(bankAccount)
  }, [bankAccount, bankEditing])

  const ladder = useMemo(() => [...levels].sort((a, b) => a.order_index - b.order_index), [levels])
  const activeLevels = ladder.filter((l) => l.is_active)
  // Hanya program yang ditagih iuran bulanan (backend: billed_monthly), seperti desain:
  // Weekday, Weekend, Privat. Fun Holiday/Street Rolling ada di "Biaya lain".
  const activePrograms = progs.filter((p) => p.is_active && p.billed_monthly !== false)

  const [draft, setDraft] = useState<Draft>({})
  const [feeDraft, setFeeDraft] = useState<Record<string, string>>({})
  const [effective, setEffective] = useState('')
  // "Beri tahu orang tua" default ON (desain + kontrak).
  const [notify, setNotify] = useState(true)
  const [flash, setFlash] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!data) return
    setDraft(draftFromPairs(data.pairs))
    setFeeDraft(feeDraftFromFees(data.current?.fees ?? EMPTY_FEES))
    setEffective((prev) => (prev && data.effective_options.includes(prev) ? prev : data.effective_options[0] ?? ''))
  }, [data])

  if (isLoading || !data) {
    return (
      <div className="tf-page">
        <p className="tf-muted">Memuat tarif…</p>
      </div>
    )
  }

  const rowsResult = buildRows(activeLevels, tiersData, activePrograms, data.pairs, draft)
  const feesResult = buildFees(data.current?.fees ?? EMPTY_FEES, feeDraft)
  const any = rowsResult.changed + feesResult.changed > 0
  const noChange = !any || rowsResult.invalid > 0

  const kpis = buildKpis(data.kpis, rowsResult.billNew, rowsResult.affected, any)
  const history = buildHistory(data.history)

  const setCell = (levelId: string, programId: string, value: string) => {
    setDraft((d) => ({ ...d, [`${levelId}:${programId}`]: digits(value) }))
  }
  const setFee = (key: string, value: string) => {
    setFeeDraft((d) => ({ ...d, [key]: digits(value) }))
  }
  const resetAll = () => {
    setDraft(draftFromPairs(data.pairs))
    setFeeDraft(feeDraftFromFees(data.current?.fees ?? EMPTY_FEES))
  }

  const run = async (fn: () => Promise<unknown>) => {
    setError(null)
    try {
      await fn()
    } catch (err) {
      setError(apiMessage(err, 'Gagal menyimpan.'))
    }
  }

  const doSchedule = () => {
    if (rowsResult.invalid > 0 || !any) return
    const payload = buildSchedulePayload(data.pairs, draft, feeDraft, effective, notify)
    void run(async () => {
      await schedule.mutateAsync(payload)
      setFlash(`Tarif baru dijadwalkan mulai ${monthLabel(effective)} (lihat Riwayat tarif). Sampai tanggal itu, tabel di atas tetap menampilkan tarif yang berlaku sekarang.`)
    })
  }

  const doCancel = (id: string, date: string) => {
    void run(async () => {
      await cancel.mutateAsync(id)
      setFlash(`Jadwal tarif ${date} dibatalkan. Tarif sekarang tetap berlaku.`)
    })
  }

  const doSaveBank = () => {
    setBankError(null)
    if (!bankDraft.bank_name.trim() || !bankDraft.account_number.trim() || !bankDraft.account_holder.trim()) {
      setBankError('Semua kolom rekening wajib diisi.')
      return
    }
    void run(async () => {
      await updateBank.mutateAsync(bankDraft)
      setBankEditing(false)
      setFlash('Rekening pembayaran disimpan.')
    })
  }

  const saveBg = rowsResult.invalid ? '#fdece8' : any ? '#fbf3dd' : '#f4f4f4'
  const saveBorder = rowsResult.invalid ? '#f3d3ca' : any ? '#f0e2bd' : '#e2e3e3'
  const saveTitle = rowsResult.invalid
    ? `${rowsResult.invalid} harga masih kosong`
    : any
      ? `${rowsResult.changed + feesResult.changed} harga diubah · belum disimpan`
      : 'Belum ada perubahan'
  const saveSub = rowsResult.invalid
    ? 'Isi semua harga untuk program yang dibuka sebelum menjadwalkan.'
    : any
      ? `Berlaku mulai ${effective ? monthLabel(effective) : '—'}. ${notify ? `${rowsResult.affected} orang tua mendapat notifikasi di aplikasi hari ini.` : 'Orang tua tidak diberi tahu.'} Tagihan sebelum tanggal itu tetap memakai tarif lama.`
      : 'Ubah angka di tabel atau di Biaya lain, lalu jadwalkan.'

  const usedBy: { name: string; what: string; href: string | null }[] = [
    { name: 'Kelola iuran', what: 'Tagihan bulanan tiap atlet dihitung dari level & program', href: '/keuangan/iuran' },
    { name: 'Anggota', what: 'Perkiraan iuran saat pindah level atau program', href: '/anggota' },
    { name: 'Kelola pelatihan', what: 'Kartu level menampilkan rentang harga (hanya baca)', href: '/training' },
    { name: 'Proses pendaftaran', what: 'Harga yang ditawarkan setelah placement', href: '/pendaftaran' },
    { name: 'Keuangan', what: 'Pemasukan iuran & piutang di buku kas', href: null },
  ]

  return (
    <div className="tf-page">
      <header className="tf-head">
        <div className="tf-head__text">
          <span className="tf-mono tf-eyebrow">KEUANGAN · TARIF PER LEVEL</span>
          <h1 className="tf-h1">Tarif</h1>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          {data.current && (
            <span className="tf-mono tf-pill">BERLAKU SEJAK {monthLabel(data.current.effective_month).toUpperCase()}</span>
          )}
          {data.scheduled && (
            <span className="tf-mono tf-pill tf-pill--scheduled">
              TARIF BARU {monthLabel(data.scheduled.effective_month).toUpperCase()}
            </span>
          )}
        </div>
      </header>

      <nav aria-label="Bagian keuangan" className="tf-tabs">
        <a href="/keuangan/iuran">Iuran anggota</a>
        <span aria-current="page">Tarif</span>
      </nav>

      {flash && (
        <div role="status" className="tf-flash">
          <span style={{ flex: 1 }}>{flash}</span>
          <button type="button" onClick={() => setFlash('')} aria-label="Tutup pesan">
            ×
          </button>
        </div>
      )}
      {error && (
        <div role="alert" className="tf-flash" style={{ background: '#fdece8', borderColor: '#f3d3ca', color: '#8a2c1a' }}>
          <span style={{ flex: 1 }}>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Tutup pesan">
            ×
          </button>
        </div>
      )}

      <section aria-label="Ringkasan tarif" className="tf-kpi">
        {kpis.map((k) => (
          <div key={k.label} className="tf-kpi__card" style={{ borderColor: k.border, background: k.bg }}>
            <span className="tf-kpi__label">{k.label}</span>
            <span className="tf-kpi__value" style={{ color: k.fg }}>{k.value}</span>
            <span className="tf-mono tf-kpi__sub" style={{ color: k.subFg }}>{k.sub}</span>
          </div>
        ))}
      </section>

      <div className="tf-split">
        <section aria-label="Iuran bulanan per level" className="tf-matrix-card">
          <div className="tf-matrix-card__head">
            <div>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Iuran bulanan per level</h2>
              <p className="tf-muted" style={{ marginTop: 4 }}>
                Harga berbeda per level dan program. Kolom yang abu-abu tidak dibuka untuk level itu (diatur di Kelola pelatihan).
              </p>
            </div>
            <a href="/training" className="tf-mono tf-link">LEVEL &amp; PROGRAM DI KELOLA PELATIHAN ↗</a>
          </div>

          <div className="tf-mx-scroll">
            <div className="tf-mx" role="table" aria-label="Tarif iuran per level dan program" style={{ ['--tf-cols' as string]: activePrograms.length }}>
              <div role="row" className="tf-mx__row tf-mx__row--head">
                <span role="columnheader" className="tf-mono" style={{ fontSize: 10, letterSpacing: '0.06em', color: '#6c6e70' }}>LEVEL</span>
                {activePrograms.map((p) => (
                  <span role="columnheader" key={p.id} className="tf-mx__colhead">
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{p.name}</span>
                    <span className="tf-mono" style={{ fontSize: 10, color: '#6c6e70' }}>{scheduleShort(p)}</span>
                  </span>
                ))}
                <span role="columnheader" className="tf-mono" style={{ fontSize: 10, letterSpacing: '0.06em', color: '#6c6e70', textAlign: 'right' }}>TAGIHAN / BLN</span>
              </div>

              {rowsResult.rows.map((r) => (
                <div role="row" key={r.id} className="tf-mx__row">
                  <span role="rowheader" className="tf-mx__level">
                    <span className="tf-mx__level-top">
                      <span className="tf-mx__dot" style={{ background: r.color }} />
                      <span style={{ fontSize: 14, fontWeight: 600 }}>{r.name}</span>
                    </span>
                    <span className="tf-mono" style={{ fontSize: 10, color: '#6c6e70' }}>
                      {r.tierName ? `${r.tierName.toUpperCase()} · ` : ''}{r.active} ATLET AKTIF
                    </span>
                  </span>
                  {r.cells.map((c) => (
                    <span role="cell" key={c.programId} className="tf-cell" style={{ background: c.bg }}>
                      {c.open ? (
                        <>
                          <label className="tf-money" style={{ borderColor: c.border }}>
                            <span className="tf-mono" style={{ fontSize: 11, color: '#6c6e70' }}>Rp</span>
                            <input
                              type="text"
                              inputMode="numeric"
                              aria-label={c.aria}
                              value={c.value}
                              disabled={!canUpdate}
                              onChange={(e) => setCell(r.id, c.programId, e.target.value)}
                            />
                          </label>
                          <span className="tf-mono" style={{ fontSize: 10, color: c.noteFg }}>{c.note}</span>
                        </>
                      ) : (
                        <span className="tf-cell-closed">Tidak dibuka</span>
                      )}
                    </span>
                  ))}
                  <span className="tf-bill">
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{r.bill}</span>
                    <span className="tf-mono" style={{ fontSize: 10, color: r.billFg }}>{r.billNote}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          {canUpdate && (
            <div className="tf-savebar" style={{ background: saveBg, borderColor: saveBorder }}>
              <div className="tf-savebar__text">
                <span className="tf-savebar__title">{saveTitle}</span>
                <span className="tf-savebar__sub">{saveSub}</span>
              </div>
              <div className="tf-savebar__actions">
                <label>
                  Berlaku mulai
                  <select className="tf-select" value={effective} onChange={(e) => setEffective(e.target.value)}>
                    {data.effective_options.map((o) => (
                      <option key={o} value={o}>{monthLabel(o)}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <input type="checkbox" className="tf-check" checked={notify} onChange={() => setNotify((n) => !n)} />
                  Beri tahu orang tua
                </label>
                <button type="button" className="tf-btn" aria-disabled={noChange} onClick={() => any && resetAll()}>
                  Batalkan
                </button>
                <button type="button" className="tf-btn tf-btn--red" aria-disabled={noChange} onClick={doSchedule} disabled={schedule.isPending}>
                  Jadwalkan tarif baru
                </button>
              </div>
            </div>
          )}
        </section>

        <div className="tf-side">
          <section className="tf-card">
            <h2>Biaya lain</h2>
            {feesResult.rows.map((f) => (
              <div className="tf-fee" key={f.key}>
                <div className="tf-fee__head">
                  <span className="tf-fee__name">{f.name}</span>
                  <span className="tf-mono tf-fee__unit">{f.unit}</span>
                </div>
                {f.editable ? (
                  <label className="tf-money" style={{ borderColor: f.border, background: f.bg }}>
                    <span className="tf-mono" style={{ fontSize: 11, color: '#6c6e70' }}>Rp</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label={f.name}
                      value={f.val}
                      placeholder={f.ph}
                      disabled={!canUpdate}
                      onChange={(e) => setFee(f.key, e.target.value)}
                    />
                  </label>
                ) : (
                  <span className="tf-fee__locked">
                    {f.lockText}
                    <span className="tf-mono tf-fee__locked-tag">TETAP</span>
                  </span>
                )}
                <span className="tf-fee__note">{f.note}</span>
              </div>
            ))}
          </section>

          <section className="tf-card">
            <h2>Rekening pembayaran</h2>
            <p className="tf-muted">Ditampilkan ke orang tua di halaman Pembayaran sebagai tujuan transfer iuran.</p>
            {bankError && <p role="alert" style={{ margin: 0, fontSize: 12, color: '#c0402a' }}>{bankError}</p>}
            {bankEditing ? (
              <>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  Nama bank
                  <input className="tf-bank-fld" value={bankDraft.bank_name} onChange={(e) => setBankDraft((d) => ({ ...d, bank_name: e.target.value }))} />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  Nomor rekening
                  <input className="tf-bank-fld" value={bankDraft.account_number} onChange={(e) => setBankDraft((d) => ({ ...d, account_number: e.target.value }))} />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  Nama pemilik rekening
                  <input className="tf-bank-fld" value={bankDraft.account_holder} onChange={(e) => setBankDraft((d) => ({ ...d, account_holder: e.target.value }))} />
                </label>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button type="button" className="tf-btn" onClick={() => { setBankEditing(false); setBankError(null); if (bankAccount) setBankDraft(bankAccount) }}>Batal</button>
                  <button type="button" className="tf-btn tf-btn--red" disabled={updateBank.isPending} onClick={doSaveBank}>Simpan</button>
                </div>
              </>
            ) : bankAccount ? (
              <>
                <div className="tf-bank-box">
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{bankAccount.bank_name} · {bankAccount.account_number}</span>
                  <span className="tf-muted">a.n. {bankAccount.account_holder}</span>
                </div>
                {canUpdate && (
                  <button type="button" className="tf-btn tf-btn--sm" style={{ alignSelf: 'flex-start' }} onClick={() => setBankEditing(true)}>
                    Ubah rekening
                  </button>
                )}
              </>
            ) : (
              <>
                <p className="tf-muted">Belum diatur. Orang tua belum bisa mengirim bukti transfer sampai rekening ini diisi.</p>
                {canUpdate && (
                  <button type="button" className="tf-btn tf-btn--red" style={{ alignSelf: 'flex-start' }} onClick={() => setBankEditing(true)}>
                    Atur rekening
                  </button>
                )}
              </>
            )}
          </section>

          <section className="tf-card">
            <h2>Dipakai di fitur</h2>
            {usedBy.map((u) =>
              u.href ? (
                <a key={u.name} href={u.href} className="tf-usedby">
                  <span className="tf-usedby__text">
                    <span className="tf-usedby__name">{u.name}</span>
                    <span className="tf-usedby__what">{u.what}</span>
                  </span>
                  <span aria-hidden="true" className="tf-usedby__arrow">↗</span>
                </a>
              ) : (
                <span key={u.name} className="tf-usedby tf-usedby--soon">
                  <span className="tf-usedby__text">
                    <span className="tf-usedby__name">{u.name}</span>
                    <span className="tf-usedby__what">{u.what}</span>
                  </span>
                  <span className="tf-mono" style={{ fontSize: 10, color: '#7d7f81' }}>SEGERA</span>
                </span>
              ),
            )}
          </section>
        </div>
      </div>

      <section aria-label="Riwayat tarif" className="tf-card" style={{ background: '#ffffff' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <h2>Riwayat tarif</h2>
          <span className="tf-mono" style={{ fontSize: 10, color: '#6c6e70' }}>TERBARU DI ATAS</span>
        </div>
        {history.length === 0 && <p className="tf-muted">Belum ada riwayat tarif.</p>}
        {history.map((h) => (
          <div className="tf-history-row" key={h.id}>
            <span className="tf-mono tf-history-date">{h.date}</span>
            <span>
              <span className="tf-mono tf-history-status" style={{ background: h.stBg, color: h.stFg }}>{h.st}</span>
            </span>
            <span style={{ minWidth: 0 }}>
              <span className="tf-history-what">{h.what}</span>
              <span className="tf-history-meta">{h.meta}</span>
            </span>
            {h.canCancel && canUpdate && (
              <button type="button" className="tf-btn tf-btn--sm" onClick={() => doCancel(h.id, h.date)}>
                Batalkan jadwal
              </button>
            )}
          </div>
        ))}
      </section>
    </div>
  )
}
