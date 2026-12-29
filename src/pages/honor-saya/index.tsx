/**
 * Honor & pengajuan (coach/pegawai) — Tahap 3 (kontrak honor-tahap3.md,
 * design HonorSaya.dc.html). "Pengajuan" (penggantian biaya, pembelian
 * perlengkapan, pinjam aset) is OUT of scope (owner decision, see model.ts
 * header) — not built here, no dead buttons for it.
 */
import { useEffect, useState } from 'react'
import axios from 'axios'
import { usePayrollComponents } from '@/features/payroll/queries'
import {
  payrollMeSlipPdfUrl,
  usePayrollMe,
  usePayrollMePeriod,
  useCreateCorrection,
} from '@/features/payroll/queries'
import { openAuthedFileInNewTab } from '@/features/family/blob'
import type { ApiErrorBody } from '@/shared/api/types'
import {
  buildCorrections,
  buildMeKpis,
  buildMeManualLines,
  buildMeSlipLines,
  buildPeriodPills,
  buildSlipHeader,
  CORRECTION_KIND_OPTIONS,
  correctionFormToInput,
  EMPTY_CORRECTION_FORM,
  monthLabel,
  NO_SESSION_OPTION,
  rp,
  sessionOptionLabel,
  validateCorrectionForm,
  type CorrectionFormState,
} from './model'
import '../tarif/tarif.css'
import '../honor/honor.css'
import './honor-saya.css'

function apiErrorCode(err: unknown): string | undefined {
  if (axios.isAxiosError(err)) {
    const body = err.response?.data as ApiErrorBody | undefined
    return body?.error?.code
  }
  return undefined
}

function apiErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const body = err.response?.data as ApiErrorBody | undefined
    return body?.error?.message || fallback
  }
  return fallback
}

export function HonorSayaPage() {
  const { data: me, isLoading: loadingMe, isError: meError, error: meErrorObj } = usePayrollMe()
  const { data: components = [] } = usePayrollComponents()

  const [periodStart, setPeriodStart] = useState<string | null>(null)
  const [korOpen, setKorOpen] = useState(false)
  const [korForm, setKorForm] = useState<CorrectionFormState>(EMPTY_CORRECTION_FORM)
  const [korErr, setKorErr] = useState<string | null>(null)
  const [flash, setFlash] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!me) return
    setPeriodStart((p) => p ?? me.periods[0]?.start ?? null)
  }, [me])

  const effectivePeriod = periodStart ?? me?.periods[0]?.start ?? null
  const { data: detail, isLoading: loadingDetail } = usePayrollMePeriod(effectivePeriod)
  const createCorrection = useCreateCorrection(effectivePeriod ?? '')

  if (loadingMe) {
    return (
      <div className="hn-page">
        <p className="tf-muted">Memuat honor &amp; pengajuan…</p>
      </div>
    )
  }

  if (meError) {
    const code = apiErrorCode(meErrorObj)
    if (code === 'PAYROLL_NOT_LINKED') {
      return (
        <div className="hn-page">
          <header className="tf-head">
            <div className="tf-head__text">
              <span className="tf-mono tf-eyebrow">HONOR &amp; GAJI</span>
              <h1 className="tf-h1">Honor &amp; pengajuan</h1>
            </div>
          </header>
          <div className="hn-rule" role="status">
            <p style={{ margin: 0, fontSize: 13, color: '#4a4c4e' }}>
              Akun Anda belum ditautkan ke data coach atau pegawai. Hubungi admin bila ini keliru.
            </p>
          </div>
        </div>
      )
    }
    return (
      <div className="hn-page">
        <div role="alert" className="tf-flash" style={{ background: '#fdece8', borderColor: '#f3d3ca', color: '#8a2c1a' }}>
          {apiErrorMessage(meErrorObj, 'Gagal memuat honor & pengajuan.')}
        </div>
      </div>
    )
  }

  if (!me) return null

  if (me.periods.length === 0) {
    return (
      <div className="hn-page">
        <header className="tf-head">
          <div className="tf-head__text">
            <span className="tf-mono tf-eyebrow">{me.name.toUpperCase()} · {me.role.toUpperCase()}</span>
            <h1 className="tf-h1">Honor &amp; pengajuan</h1>
          </div>
        </header>
        <div className="hn-rule" role="status">
          <p style={{ margin: 0, fontSize: 13, color: '#4a4c4e' }}>Kontrak honor Anda belum diatur admin.</p>
        </div>
      </div>
    )
  }

  const currentPeriod = me.periods[0]
  const isCurrent = effectivePeriod === currentPeriod.start
  const effectivePeriodRow = me.periods.find((p) => p.start === effectivePeriod) ?? currentPeriod
  const catalogByCode = Object.fromEntries(components.map((c) => [c.code, c.type]))
  const catalogNameByCode = Object.fromEntries(components.map((c) => [c.code, c.name]))

  // The backend never has a "no periods" case (it always returns 13 rows);
  // "no contract yet" instead shows up as `scheme === 'BELUM DIATUR'` on the
  // current period's detail (compute_person), once it loads.
  if (detail && detail.scheme === 'BELUM DIATUR') {
    return (
      <div className="hn-page">
        <header className="tf-head">
          <div className="tf-head__text">
            <span className="tf-mono tf-eyebrow">{me.name.toUpperCase()} · {me.role.toUpperCase()}</span>
            <h1 className="tf-h1">Honor &amp; pengajuan</h1>
          </div>
        </header>
        <div className="hn-rule" role="status">
          <p style={{ margin: 0, fontSize: 13, color: '#4a4c4e' }}>Kontrak honor Anda belum diatur admin.</p>
        </div>
      </div>
    )
  }

  const periodPills = buildPeriodPills(me.periods, effectivePeriod ?? currentPeriod.start)
  const kpis = buildMeKpis(me.kpis, monthLabel(currentPeriod.start), isCurrent ? currentPeriod.payday : null, currentPeriod.status)

  const slipHeader = detail
    ? buildSlipHeader(detail.status, effectivePeriodRow, effectivePeriodRow.payday, detail.bank_name, detail.bank_account_number)
    : null
  const slipLines = detail ? buildMeSlipLines(detail.lines, catalogByCode) : []
  const manualLines = detail ? buildMeManualLines(detail.manual_lines, catalogNameByCode) : []
  const corrections = detail ? buildCorrections(detail.corrections) : []
  const sessions = detail?.sessions ?? []

  const run = async (fn: () => Promise<unknown>) => {
    setError(null)
    try {
      await fn()
    } catch (err) {
      setError(apiErrorMessage(err, 'Gagal mengirim.'))
    }
  }

  const sendCorrection = () => {
    const err = validateCorrectionForm(korForm)
    setKorErr(err)
    if (err || !effectivePeriod) return
    void run(async () => {
      await createCorrection.mutateAsync(correctionFormToInput(korForm))
      setKorForm(EMPTY_CORRECTION_FORM)
      setKorOpen(false)
      setKorErr(null)
      setFlash('Koreksi terkirim ke admin.')
    })
  }

  return (
    <div className="hn-page">
      <header className="tf-head">
        <div className="tf-head__text">
          <span className="tf-mono tf-eyebrow">{me.name.toUpperCase()} · {me.role.toUpperCase()}</span>
          <h1 className="tf-h1">Honor &amp; pengajuan</h1>
        </div>
        <span style={{ fontSize: 13, color: '#6c6e70' }}>Slip honor dan koreksi.</span>
      </header>

      <div className="hn-rule" role="note">
        <span className="hn-mono" style={{ fontSize: 10, letterSpacing: '0.08em', color: '#6c6e70' }}>PRIVASI</span>
        <p style={{ margin: '4px 0 0', fontSize: 13, lineHeight: 1.5, color: '#4a4c4e' }}>
          Slip ini hanya terlihat oleh Anda dan pengguna dengan izin Honor &amp; gaji.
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

      <section aria-label="Ringkasan" className="hn-kpi hs-kpi">
        {kpis.map((k) => (
          <div key={k.label} style={{ border: `1px solid ${k.border}`, background: k.bg, borderRadius: 16, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
            <span style={{ fontSize: 13, color: k.sub }}>{k.label}</span>
            <span style={{ fontSize: 26, fontWeight: 600, letterSpacing: '-0.02em', color: k.fg }}>{k.value}</span>
            <span className="hn-mono" style={{ fontSize: 10, color: k.sub }}>{k.note}</span>
          </div>
        ))}
      </section>

      <article aria-label="Slip honor" className="hn-slip" style={{ position: 'static' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>Slip honor</h2>
          <div role="group" aria-label="Periode" className="hn-seg" style={{ marginLeft: 'auto' }}>
            {periodPills.map((p) => (
              <button
                key={p.start}
                type="button"
                aria-pressed={p.start === effectivePeriod}
                onClick={() => setPeriodStart(p.start)}
                style={{ background: p.bg, color: p.fg }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {loadingDetail || !detail || !slipHeader ? (
          <p className="tf-muted">Memuat slip…</p>
        ) : (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, background: '#f4f4f4', borderRadius: 12, padding: '10px 12px' }}>
              <span className="hn-mono" style={{ fontSize: 10, padding: '3px 7px', borderRadius: 5, background: slipHeader.stBg, color: slipHeader.stFg }}>{slipHeader.st}</span>
              <span style={{ fontSize: 13, color: '#4a4c4e' }}>{slipHeader.info}</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {slipLines.map((l) => (
                <div key={l.key} className="hs-slip-line">
                  <span className="hn-mono" style={{ fontSize: 9.5, padding: '3px 0', width: 66, flex: 'none', textAlign: 'center', borderRadius: 5, background: l.typeBg, color: l.typeFg }}>{l.type}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 500 }}>{l.label}</div>
                    <div className="hn-mono" style={{ fontSize: 10, color: '#6c6e70' }}>{l.calc}</div>
                  </div>
                  <span className="hn-mono" style={{ fontSize: 13, fontWeight: 500, color: l.fg }}>{l.amt}</span>
                </div>
              ))}
              {manualLines.map((l) => (
                <div key={l.key} className="hs-slip-line">
                  <span className="hn-mono" style={{ fontSize: 9.5, padding: '3px 0', width: 66, flex: 'none', textAlign: 'center', borderRadius: 5, background: l.typeBg, color: l.typeFg }}>{l.type}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 500 }}>{l.label}</div>
                    <div className="hn-mono" style={{ fontSize: 10, color: '#6c6e70' }}>{l.calc}</div>
                  </div>
                  <span className="hn-mono" style={{ fontSize: 13, fontWeight: 500, color: l.fg }}>{l.amt}</span>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ fontSize: 14, color: '#4a4c4e' }}>Diterima bersih</span>
              <span style={{ fontSize: 26, fontWeight: 600, letterSpacing: '-0.02em' }}>{rp(detail.total)}</span>
            </div>

            {isCurrent && detail.status === 'draf' && (
              <section style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid #efefef', paddingTop: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <h3 className="hn-mono" style={{ margin: 0, fontSize: 11, letterSpacing: '0.08em', color: '#6c6e70' }}>KOREKSI SLIP</h3>
                  <button
                    type="button"
                    className="tf-btn hs-btn-sm"
                    style={{ fontSize: 12 }}
                    onClick={() => {
                      setKorOpen((o) => !o)
                      setKorErr(null)
                    }}
                  >
                    {korOpen ? 'Batal' : 'Ajukan koreksi'}
                  </button>
                </div>

                {corrections.map((k) => (
                  <div key={k.id} style={{ background: k.bg, borderRadius: 12, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="hn-mono" style={{ fontSize: 9.5, padding: '2px 6px', borderRadius: 4, background: '#ffffff', color: k.fg }}>{k.st}</span>
                      <span className="hn-mono" style={{ fontSize: 10, color: '#6c6e70' }}>DIAJUKAN {k.at}</span>
                    </div>
                    <div style={{ fontSize: 13, lineHeight: 1.45 }}>{k.text}</div>
                    {k.adminNote && <div style={{ fontSize: 12, color: '#6c6e70' }}>{k.adminNote}</div>}
                  </div>
                ))}

                {korOpen && (
                  <div style={{ border: '1.5px solid #1b1c1e', borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(180px, 100%), 1fr))', gap: 8 }}>
                      <label className="lb" style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: '#4a4c4e' }}>
                        Sesi
                        <select
                          className="tf-fld"
                          aria-label="Sesi"
                          value={korForm.sessionLabel}
                          onChange={(e) => setKorForm((f) => ({ ...f, sessionLabel: e.target.value }))}
                        >
                          <option value="">{NO_SESSION_OPTION}</option>
                          {sessions.map((s, i) => {
                            const label = sessionOptionLabel(s)
                            return (
                              <option key={`${s.date}-${i}`} value={label}>{label}</option>
                            )
                          })}
                        </select>
                      </label>
                      <label className="lb" style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: '#4a4c4e' }}>
                        Masalah
                        <select
                          className="tf-fld"
                          aria-label="Masalah"
                          value={korForm.kind}
                          onChange={(e) => setKorForm((f) => ({ ...f, kind: e.target.value as CorrectionFormState['kind'] }))}
                        >
                          {CORRECTION_KIND_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label className="lb" style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: '#4a4c4e' }}>
                      Keterangan (wajib)
                      <input
                        className="tf-fld"
                        aria-label="Keterangan"
                        value={korForm.text}
                        onChange={(e) => setKorForm((f) => ({ ...f, text: e.target.value }))}
                        placeholder="mis. saya absen masuk tapi aplikasi error"
                      />
                    </label>
                    {korErr && <span role="alert" style={{ fontSize: 12, color: '#c0402a' }}>{korErr}</span>}
                    <button
                      type="button"
                      className="tf-btn tf-btn--dark hs-btn-md"
                      onClick={sendCorrection}
                      disabled={createCorrection.isPending}
                    >
                      Kirim ke admin
                    </button>
                  </div>
                )}
              </section>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button
                type="button"
                className="tf-btn hs-btn-lg"
                style={{ flex: 1 }}
                onClick={() =>
                  effectivePeriod
                    ? openAuthedFileInNewTab(payrollMeSlipPdfUrl(effectivePeriod)).catch(() => setError('Gagal membuka slip PDF.'))
                    : undefined
                }
              >
                Unduh slip PDF
              </button>
              <a href="/sesi-latihan" className="tf-btn hs-btn-lg" style={{ flex: 1, textAlign: 'center' }}>
                Riwayat sesi &amp; absen ↗
              </a>
            </div>
          </>
        )}
      </article>
    </div>
  )
}
