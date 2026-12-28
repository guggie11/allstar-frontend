import { useEffect, useState } from 'react'
import { usePermission } from '@/features/auth/usePermission'
import {
  type Cutoff,
  type PayCycle,
  type Payday,
  usePayrollComponents,
  usePayrollSettings,
  useUpdateComponentRate,
  useUpdatePayrollSettings,
} from '@/features/payroll/queries'
import { apiMessage } from '@/pages/curriculum/model'
import {
  buildComponentRows,
  buildCycleCard,
  cutoffOptions,
  cycleLabel,
  defaultsForCycle,
  digits,
  parseAmount,
  paydayOptions,
} from './model'
import '../tarif/tarif.css'
import './honor.css'

export function HonorPage() {
  const canUpdate = usePermission('payroll.update')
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

  useEffect(() => {
    if (!settings) return
    setCycle(settings.current.cycle)
    setCutoff(settings.current.cutoff)
    setPayday(settings.current.payday)
  }, [settings])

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

  return (
    <div className="hn-page">
      <header className="tf-head">
        <div className="tf-head__text">
          <span className="tf-mono tf-eyebrow">KEUANGAN · HONOR COACH &amp; GAJI PEGAWAI</span>
          <h1 className="tf-h1">Honor &amp; gaji</h1>
        </div>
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

      <section aria-label="Periode" className="hn-period">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          <span className="hn-mono" style={{ fontSize: 10, letterSpacing: '0.08em', color: '#6c6e70' }}>PERIODE BERJALAN</span>
          <span style={{ fontSize: 16, fontWeight: 600 }}>{cycleCard.periodLabel}</span>
          <span style={{ fontSize: 12, color: '#6c6e70' }}>{cycleCard.periodSub}</span>
        </div>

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
