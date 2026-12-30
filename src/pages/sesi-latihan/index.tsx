import { useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  useCheckIn,
  useCoachMasuk,
  useCoachPulang,
  useDiliburkan,
  useIzin,
  useScoreUpsert,
  useSendReport,
  useSaveNote,
  useSessionDetail,
  useUndoCheckIn,
  useWeekSessions,
  type SessionAthlete,
} from '@/features/sessions/queries'
import { apiMessage } from '@/pages/curriculum/model'
import { usePermission } from '@/features/auth/usePermission'
import { dateTimeInTimeZone, hmInTimeZone } from '@/shared/lib/timezone'
import {
  ATTENDANCE_PILL,
  STATUS_PILL,
  dateDes,
  errorDetails,
  gradingProgress,
  hm,
  initials,
  isEditable,
  isLockedAfterSend,
  isPreWindow,
  isPresent,
  mondayOf,
  sendReadinessText,
  sessionTitle,
  shiftWeek,
  showRsvpChip,
  tallyFromAthletes,
  toStrip,
} from './model'
import './sesi-latihan.css'

type Step = 'absen' | 'nilai'
type Panel = { mode: 'manual' | 'cancel' | 'izin'; athleteId: string; name: string } | null

/** Key for the per-athlete(+material) rapid-tap guard (B2). */
const scoreKey = (athleteId: string, materialId: string) => `${athleteId}:${materialId}`

export function SesiLatihanPage() {
  const [params, setParams] = useSearchParams()
  const [week, setWeek] = useState(() => mondayOf(new Date()))
  const [step, setStep] = useState<Step>('absen')
  const [selMaterial, setSelMaterial] = useState<string | null>(null)
  const [panel, setPanel] = useState<Panel>(null)
  const [izinReason, setIzinReason] = useState('')
  const [flash, setFlash] = useState('')
  const [error, setError] = useState('')
  const [sendDetails, setSendDetails] = useState<string[]>([])
  const [cancelReason, setCancelReason] = useState('')
  const [showCancelDialog, setShowCancelDialog] = useState(false)
  // Rapid-tap safety (B2): an athlete_id (or athlete_id:material_id for
  // scores) stays in these sets for exactly as long as its own mutation is
  // in flight. Checked *and* set synchronously before the async call starts,
  // so a second tap in the same frame (before React re-renders the disabled
  // button) is still a no-op — not just visually, but functionally.
  //
  // review item 2: a plain `useState<Set>` read-then-write is NOT atomic
  // across two clicks that land inside the same render/commit cycle (two
  // fireEvent.click calls inside one act() both read the pre-update `state`
  // from the closure, so both pass the `.has()` check before either's
  // `setState` is applied — 2 requests, not 1). A ref is mutated in place
  // synchronously, so the second click's `.has()` check sees the first
  // click's `.add()` immediately; state is kept alongside purely to trigger
  // a re-render for the disabled/aria-busy UI.
  const pendingRowsRef = useRef<Set<string>>(new Set())
  const pendingScoresRef = useRef<Set<string>>(new Set())
  const [pendingRows, setPendingRows] = useState<Set<string>>(new Set())
  const [pendingScores, setPendingScores] = useState<Set<string>>(new Set())

  const selId = params.get('sesi')
  // Head Coach / admin (sessions.manage) see every session of the week (to follow up or mark one diliburkan);
  // a coach only sees the sessions they are assigned to.
  const canManage = usePermission('sessions.manage')
  const weekQuery = useWeekSessions(week, !canManage)
  const strip = useMemo(() => toStrip(weekQuery.data ?? []), [weekQuery.data])

  const curId = selId ?? strip.find((s) => s.status === 'berlangsung')?.id ?? strip[0]?.id ?? null
  const detailQuery = useSessionDetail(curId)
  const detail = detailQuery.data ?? null

  const checkIn = useCheckIn(curId ?? '')
  const undoCheckIn = useUndoCheckIn(curId ?? '')
  const izin = useIzin(curId ?? '')
  const scoreUpsert = useScoreUpsert(curId ?? '')
  const coachMasuk = useCoachMasuk(curId ?? '')
  const coachPulang = useCoachPulang(curId ?? '')
  const saveNote = useSaveNote(curId ?? '')
  const sendReport = useSendReport(curId ?? '')
  const diliburkan = useDiliburkan(curId ?? '')

  const editable = detail ? isEditable(detail) : false
  // review item 4: `future` means "before check-in opens", computed from
  // opens_at vs now — not from status alone (both this and the post-send
  // 24h lock set is_locked: true, so status is what actually tells them apart).
  const future = detail ? isPreWindow(detail) : false
  const locked = !!detail?.is_locked
  const lockedAfterSend = detail ? isLockedAfterSend(detail) : false

  const materials = (detail?.materials ?? []).slice().sort((a, b) => a.position - b.position)
  const matSel = materials.find((m) => m.material_id === selMaterial) ?? materials[0] ?? null
  const presentRows = (detail?.athletes ?? []).filter((a) => isPresent(a.status))
  const tally = detail ? tallyFromAthletes(detail.athletes, editable || !!future) : null
  const progress = detail ? gradingProgress(detail.materials, detail.athletes) : []
  const readiness = detail ? sendReadinessText(detail) : null

  function pick(id: string) {
    setParams((p) => { p.set('sesi', id); return p }, { replace: true })
    setFlash('')
    setError('')
    setSendDetails([])
    setPanel(null)
  }

  function withRowGuard(athleteId: string, run: () => Promise<void>) {
    if (pendingRowsRef.current.has(athleteId)) return // B2: a request for this athlete is already in flight — ignore the extra tap.
    pendingRowsRef.current.add(athleteId)
    setPendingRows(new Set(pendingRowsRef.current))
    void run().finally(() => {
      pendingRowsRef.current.delete(athleteId)
      setPendingRows(new Set(pendingRowsRef.current))
    })
  }
  function withScoreGuard(athleteId: string, materialId: string, run: () => Promise<void>) {
    const key = scoreKey(athleteId, materialId)
    if (pendingScoresRef.current.has(key)) return // B2: same athlete+material already saving — ignore.
    pendingScoresRef.current.add(key)
    setPendingScores(new Set(pendingScoresRef.current))
    void run().finally(() => {
      pendingScoresRef.current.delete(key)
      setPendingScores(new Set(pendingScoresRef.current))
    })
  }

  function doCheckIn(athleteId: string, status: 'hadir' | 'telat') {
    withRowGuard(athleteId, async () => {
      try {
        await checkIn.mutateAsync({ athlete_id: athleteId, status })
        setPanel(null)
        setFlash('Check-in dicatat.')
      } catch (e) {
        setError(apiMessage(e, 'Check-in gagal disimpan.'))
      }
    })
  }
  function doUndo(athleteId: string) {
    withRowGuard(athleteId, async () => {
      try {
        await undoCheckIn.mutateAsync(athleteId)
        setPanel(null)
        setFlash('Check-in dibatalkan.')
      } catch (e) {
        setError(apiMessage(e, 'Gagal membatalkan check-in.'))
      }
    })
  }
  function doIzin(athleteId: string) {
    withRowGuard(athleteId, async () => {
      try {
        await izin.mutateAsync({ athlete_id: athleteId, reason: izinReason })
        setPanel(null)
        setIzinReason('')
        setFlash('Izin dicatat.')
      } catch (e) {
        setError(apiMessage(e, 'Izin gagal disimpan.'))
      }
    })
  }
  function doScore(athleteId: string, materialId: string, score: number) {
    withScoreGuard(athleteId, materialId, async () => {
      try {
        await scoreUpsert.mutateAsync({ athlete_id: athleteId, material_id: materialId, score })
      } catch (e) {
        setError(apiMessage(e, 'Nilai gagal disimpan.'))
      }
    })
  }
  async function doSend() {
    if (!readiness?.ready || !editable) return
    try {
      await sendReport.mutateAsync()
      setFlash('Laporan sesi terkirim.')
      setSendDetails([])
    } catch (e) {
      // M4: SESSION_NOT_READY carries a fresh, specific reason list (e.g. a
      // concurrent edit changed what's missing since this page last loaded)
      // — show that instead of just the summary message, and refetch so the
      // can_send/missing state on screen matches the server's right now.
      setError(apiMessage(e, 'Laporan gagal dikirim.'))
      setSendDetails(errorDetails(e, 'SESSION_NOT_READY'))
      void detailQuery.refetch()
    }
  }
  async function doCancel() {
    if (!cancelReason.trim()) return
    try {
      await diliburkan.mutateAsync(cancelReason)
      setShowCancelDialog(false)
      setCancelReason('')
      setFlash('Sesi diliburkan.')
    } catch (e) {
      setError(apiMessage(e, 'Gagal meliburkan sesi.'))
    }
  }

  if (weekQuery.isLoading || (curId && detailQuery.isLoading)) {
    return (
      <div className="sl-page">
        <div className="sl-skel" />
        <div className="sl-skel" />
        <div className="sl-skel" style={{ height: 320 }} />
      </div>
    )
  }
  if (weekQuery.isError) {
    return (
      <div className="sl-page">
        <div role="alert" className="sl-error">
          Gagal memuat sesi minggu ini.{' '}
          <button type="button" className="sl-link" onClick={() => void weekQuery.refetch()}>Coba lagi</button>
        </div>
      </div>
    )
  }

  return (
    <div className="sl-page">
      <header className="sl-head">
        <div className="sl-head__text">
          <span className="sl-mono sl-eyebrow">SESI LATIHAN</span>
          <h1 className="sl-h1">Sesi latihan</h1>
        </div>
        <span className="sl-sub">Check-in atlet, penilaian per materi, lalu kirim laporan.</span>
      </header>

      <div className="sl-weeknav">
        <button type="button" className="sl-ib" aria-label="Minggu sebelumnya" onClick={() => setWeek(shiftWeek(week, -1))}>←</button>
        <span className="sl-mono sl-weeknav__label">MINGGU {dateDes(week)}</span>
        <button type="button" className="sl-ib" aria-label="Minggu berikutnya" onClick={() => setWeek(shiftWeek(week, 1))}>→</button>
      </div>

      <section aria-label="Sesi minggu ini" className="sl-strip">
        {strip.map((s) => {
          const on = s.id === curId
          const pl = STATUS_PILL[s.status]
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={on}
              className={`sl-strip__item${on ? ' is-on' : ''}`}
              onClick={() => pick(s.id)}
            >
              <span className="sl-strip__top">
                <span className="sl-mono">{dateDes(s.date)}</span>
                <span className="sl-mono sl-pill" style={{ background: pl.bg, color: pl.fg }}>{pl.label}</span>
              </span>
              <span className="sl-strip__title">{sessionTitle(s)}</span>
              <span className="sl-mono sl-strip__time">{hm(s.start_time)}–{hm(s.end_time)}</span>
            </button>
          )
        })}
        {!strip.length && <p className="sl-muted">Belum ada sesi minggu ini.</p>}
      </section>

      {error && <div role="alert" className="sl-error">{error}</div>}

      {!detail ? (
        <p className="sl-muted">Pilih sesi untuk melihat detail.</p>
      ) : (
        <div className="sl-body">
          <article className="sl-card sl-main">
            <div className="sl-main__head">
              <div>
                <div className="sl-main__title-row">
                  <h2 className="sl-h2">{detail.program_name} · {detail.class_level_name}</h2>
                  <span className="sl-mono sl-pill" style={{ background: STATUS_PILL[detail.status].bg, color: STATUS_PILL[detail.status].fg }}>
                    {STATUS_PILL[detail.status].label}
                  </span>
                </div>
                <span className="sl-main__sub">
                  {dateDes(detail.date)} · {hm(detail.start_time)}–{hm(detail.end_time)} · {detail.venue_name ?? '—'}
                </span>
              </div>
              <a href="/studio" className="sl-mono sl-link">RENCANA DARI PELATIHAN STUDIO ↗</a>
            </div>

            {detail.status === 'diliburkan' && (
              <div className="sl-banner sl-banner--muted">Sesi diliburkan{detail.cancel_reason ? `: ${detail.cancel_reason}` : '.'}</div>
            )}
            {detail.status === 'terkirim' && !locked && detail.editable_until && (
              <div className="sl-banner sl-banner--ok">
                Terkirim · bisa diubah sampai {dateTimeInTimeZone(detail.editable_until)} WIB
              </div>
            )}
            {lockedAfterSend && (
              <div className="sl-banner sl-banner--muted">Sesi sudah dikunci (lebih dari 24 jam setelah laporan dikirim). Tampilan hanya baca.</div>
            )}
            {future && !lockedAfterSend && (
              <div className="sl-banner sl-banner--muted">
                {detail.missing[0] ?? 'Check-in atlet dibuka 60 menit sebelum sesi dimulai.'} Rencana materi di bawah bisa dipelajari dulu.
              </div>
            )}
            {!detail.is_assigned && !future && (
              <div className="sl-banner sl-banner--muted">Anda tidak bertugas di sesi ini — tampilan hanya baca.</div>
            )}

            <section className="sl-materials">
              <div className="sl-materials__head">
                <h3 className="sl-cap">MATERI SESI INI · {materials.reduce((a, m) => a + m.minutes, 0)} MENIT</h3>
              </div>
              {!detail.has_materials || !materials.length ? (
                <p className="sl-muted">
                  Belum ada rencana materi untuk sesi ini.{' '}
                  <a href="/studio" className="sl-link">Buat di Pelatihan studio →</a>
                </p>
              ) : (
                <div className="sl-mats">
                  {materials.map((m) => {
                    const on = matSel?.material_id === m.material_id
                    return (
                      <div key={m.material_id} className={`sl-mat${on ? ' is-on' : ''}`}>
                        <button
                          type="button"
                          aria-pressed={on}
                          aria-disabled={!!future}
                          className="sl-mat__btn"
                          onClick={() => { if (!future) { setSelMaterial(m.material_id); setStep('nilai') } }}
                        >
                          <span className="sl-mat__name">{m.name}</span>
                          <span className="sl-mono sl-mat__meta">{m.minutes} MNT · DINILAI</span>
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>

            <div role="tablist" aria-label="Langkah sesi" className="sl-steps">
              {(['absen', 'nilai'] as Step[]).map((k, i) => {
                const on = step === k
                return (
                  <button key={k} type="button" role="tab" aria-selected={on} className={`sl-step${on ? ' is-on' : ''}`} onClick={() => setStep(k)}>
                    <span className="sl-step__num">{i + 1}</span>
                    <span className="sl-step__text">
                      <span className="sl-step__label">{k === 'absen' ? 'Check-in' : 'Penilaian'}</span>
                      <span className="sl-step__sub">
                        {k === 'absen'
                          ? future ? 'Dibuka 60 menit sebelum sesi' : `${presentRows.length}/${detail.athletes.length} check-in`
                          : future ? 'Setelah check-in' : `${presentRows.length} atlet hadir`}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>

            {step === 'nilai' && matSel && !future && (
              <div className="sl-selmat">
                <span className="sl-selmat__name">{matSel.name}</span>
              </div>
            )}

            {panel && (
              <div role="group" aria-label="Aksi check-in" className="sl-panel" aria-busy={pendingRows.has(panel.athleteId) || undefined}>
                <div className="sl-panel__head">
                  <span className="sl-panel__title">
                    {panel.mode === 'manual' ? `Check-in manual · ${panel.name}` : panel.mode === 'izin' ? `Izin · ${panel.name}` : `Batalkan check-in ${panel.name}?`}
                  </span>
                </div>
                {panel.mode === 'izin' && (
                  <label className="sl-field">
                    Alasan izin (opsional)
                    <input className="sl-fi" value={izinReason} onChange={(e) => setIzinReason(e.target.value)} />
                  </label>
                )}
                <div className="sl-panel__actions">
                  <button type="button" className="sl-btn" onClick={() => { setPanel(null); setIzinReason('') }}>Batal</button>
                  {panel.mode === 'manual' && (
                    <>
                      <button type="button" className="sl-btn" disabled={pendingRows.has(panel.athleteId)} onClick={() => doCheckIn(panel.athleteId, 'hadir')}>Hadir</button>
                      <button type="button" className="sl-btn sl-btn--dark" disabled={pendingRows.has(panel.athleteId)} onClick={() => doCheckIn(panel.athleteId, 'telat')}>Telat</button>
                    </>
                  )}
                  {panel.mode === 'izin' && (
                    <button type="button" className="sl-btn sl-btn--dark" disabled={pendingRows.has(panel.athleteId)} onClick={() => doIzin(panel.athleteId)}>Simpan izin</button>
                  )}
                  {panel.mode === 'cancel' && (
                    <button type="button" className="sl-btn sl-btn--danger" disabled={pendingRows.has(panel.athleteId)} onClick={() => doUndo(panel.athleteId)}>Batalkan check-in</button>
                  )}
                </div>
              </div>
            )}

            <div className="sl-roster">
              <div className="sl-mono sl-roster__head">
                {step === 'absen' ? <span>ATLET · {detail.athletes.length} TERDAFTAR</span> : <span>ATLET · {presentRows.length} BISA DINILAI</span>}
              </div>
              {(step === 'nilai' ? [...presentRows, ...detail.athletes.filter((a) => !isPresent(a.status))] : detail.athletes).map((a) => (
                <RosterRowView
                  key={a.athlete_id}
                  row={a}
                  step={step}
                  editable={editable}
                  future={!!future}
                  matSel={matSel}
                  rowPending={pendingRows.has(a.athlete_id)}
                  scorePending={!!matSel && pendingScores.has(scoreKey(a.athlete_id, matSel.material_id))}
                  onCheckIn={() => setPanel({ mode: 'manual', athleteId: a.athlete_id, name: a.name })}
                  onIzin={() => setPanel({ mode: 'izin', athleteId: a.athlete_id, name: a.name })}
                  onCancel={() => setPanel({ mode: 'cancel', athleteId: a.athlete_id, name: a.name })}
                  onScore={(score) => matSel && doScore(a.athlete_id, matSel.material_id, score)}
                />
              ))}
              {!detail.athletes.length && <div className="sl-roster__empty">Belum ada atlet terdaftar.</div>}
              <div className="sl-roster__foot">
                <span className="sl-muted">
                  {future
                    ? 'Daftar atlet sesuai jadwal kelas.'
                    : 'Coach mencatat check-in dan izin di sini. Penilaian hanya untuk yang sudah check-in.'}
                </span>
                <button type="button" className="sl-btn sl-btn--dark" onClick={() => setStep(step === 'absen' ? 'nilai' : 'absen')}>
                  {step === 'absen' ? 'Lanjut ke penilaian →' : '← Kembali ke check-in'}
                </button>
              </div>
            </div>
          </article>

          <aside className="sl-aside">
            <CoachMasukCard
              detail={detail}
              onMasuk={() => void coachMasuk.mutateAsync().catch((e) => setError(apiMessage(e, 'Absen masuk gagal.')))}
              onPulang={() => void coachPulang.mutateAsync().catch((e) => setError(apiMessage(e, 'Absen pulang gagal.')))}
            />

            <section className="sl-card sl-summary">
              <h3 className="sl-h3">Ringkasan</h3>
              {tally && (
                <div className="sl-tally">
                  {[
                    ['HADIR', tally.hadir, '#e8f4ed', '#1f7d52'],
                    ['TELAT', tally.telat, '#fbf3dd', '#7a5c12'],
                    ['IZIN', tally.izin, '#e6eff6', '#2f5f85'],
                    [tally.label, tally.belumOrAlpa, '#f4f4f4', '#4a4c4e'],
                  ].map(([label, n, bg, fg]) => (
                    <div key={label as string} className="sl-tally__cell" style={{ background: bg as string }}>
                      <div className="sl-tally__n" style={{ color: fg as string }}>{n}</div>
                      <div className="sl-mono sl-tally__label" style={{ color: fg as string }}>{label}</div>
                    </div>
                  ))}
                </div>
              )}
              <div className="sl-cap">PENILAIAN PER MATERI</div>
              {progress.map((p) => (
                <div key={p.name} className="sl-progress">
                  <div className="sl-progress__row"><span>{p.name}</span><span className="sl-mono">{p.rated}/{p.present}</span></div>
                  <div className="sl-progress__track"><div className="sl-progress__fill" style={{ width: `${p.pct}%`, background: p.pct === 100 ? '#2e9e6b' : '#7ba7c7' }} /></div>
                </div>
              ))}
            </section>

            <section className="sl-card sl-send">
              <h3 className="sl-h3">Catatan &amp; kirim laporan</h3>
              <label className="sl-field">
                Catatan sesi (dibaca orang tua &amp; Head Coach)
                <textarea
                  className="sl-fi"
                  rows={3}
                  defaultValue={detail.note ?? ''}
                  disabled={!editable}
                  placeholder="mis. T-stop membaik; minggu depan fokus dorongan satu kaki."
                  onBlur={(e) => { if (editable) void saveNote.mutateAsync({ note: e.target.value, incident: detail.incident, incident_note: detail.incident_note ?? '' }) }}
                />
              </label>
              <button
                type="button"
                role="switch"
                aria-checked={detail.incident}
                aria-disabled={!editable}
                className="sl-switch"
                onClick={() => { if (editable) void saveNote.mutateAsync({ note: detail.note ?? '', incident: !detail.incident, incident_note: detail.incident_note ?? '' }) }}
              >
                <span className="sl-switch__track" data-on={detail.incident || undefined}><span className="sl-switch__dot" /></span>
                Ada cedera atau insiden di sesi ini
              </button>
              {detail.incident && (
                <>
                  <label className="sl-field">
                    Ceritakan singkat (siapa, apa, penanganan)
                    <textarea
                      className="sl-fi sl-fi--warn"
                      rows={2}
                      disabled={!editable}
                      defaultValue={detail.incident_note ?? ''}
                      onBlur={(e) => { if (editable) void saveNote.mutateAsync({ note: detail.note ?? '', incident: true, incident_note: e.target.value }) }}
                    />
                  </label>
                  <span className="sl-incident-note">Laporan insiden langsung diteruskan ke Head Coach dan Admin.</span>
                </>
              )}
              {readiness && <div className="sl-send__text" style={{ color: readiness.ready || detail.status === 'terkirim' ? '#1f7d52' : '#6c6e70' }}>{readiness.text}</div>}
              {sendDetails.length > 0 && (
                <ul role="alert" className="sl-send__details">
                  {sendDetails.map((d, i) => <li key={i}>{d}</li>)}
                </ul>
              )}
              {editable && (
                <button
                  type="button"
                  className="sl-send__btn"
                  aria-disabled={!readiness?.ready}
                  disabled={!readiness?.ready || sendReport.isPending}
                  style={{ background: readiness?.ready ? '#d8452a' : '#e6b8ad' }}
                  onClick={() => void doSend()}
                >
                  {sendReport.isPending ? 'Mengirim…' : 'Kirim laporan sesi'}
                </button>
              )}
              {flash && <div role="status" className="sl-flash">{flash}</div>}
            </section>

            {detail.can_manage && detail.status !== 'terkirim' && detail.status !== 'diliburkan' && (
              <section className="sl-card">
                <h3 className="sl-h3">Head Coach</h3>
                {!showCancelDialog ? (
                  <button type="button" className="sl-btn sl-btn--danger-outline" onClick={() => setShowCancelDialog(true)}>Liburkan sesi</button>
                ) : (
                  <div className="sl-field">
                    <label>
                      Alasan (wajib)
                      <input className="sl-fi" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
                    </label>
                    <div className="sl-panel__actions">
                      <button type="button" className="sl-btn" onClick={() => setShowCancelDialog(false)}>Batal</button>
                      <button type="button" className="sl-btn sl-btn--danger" disabled={!cancelReason.trim()} onClick={() => void doCancel()}>Liburkan</button>
                    </div>
                  </div>
                )}
              </section>
            )}
          </aside>
        </div>
      )}
    </div>
  )
}

function CoachMasukCard({ detail, onMasuk, onPulang }: { detail: NonNullable<ReturnType<typeof useSessionDetail>['data']>; onMasuk: () => void; onPulang: () => void }) {
  const mine = detail.coaches.find((c) => c.is_me)
  const future = isPreWindow(detail)
  const canAct = !!mine && detail.is_assigned && !future && detail.status !== 'terkirim' && detail.status !== 'diliburkan'
  const pill = mine?.pulang_at ? { label: 'LENGKAP', bg: '#e8f4ed', fg: '#1f7d52' } : mine?.masuk_at ? { label: 'SUDAH MASUK', bg: '#e6eff6', fg: '#2f5f85' } : { label: 'BELUM', bg: '#e9eaea', fg: '#4a4c4e' }
  return (
    <section className="sl-card sl-coach">
      <div className="sl-coach__head">
        <h3 className="sl-h3">Absen coach</h3>
        {mine && <span className="sl-mono sl-pill" style={{ background: pill.bg, color: pill.fg }}>{pill.label}</span>}
      </div>
      {mine ? (
        <>
          <div className="sl-coach__times">
            <div className="sl-coach__time"><div className="sl-cap">MASUK</div><div className="sl-mono sl-coach__t">{hmInTimeZone(mine.masuk_at)}</div></div>
            <div className="sl-coach__time"><div className="sl-cap">PULANG</div><div className="sl-mono sl-coach__t">{hmInTimeZone(mine.pulang_at)}</div></div>
          </div>
          {canAct && !mine.pulang_at && (
            <button type="button" className="sl-coach__btn" onClick={() => (mine.masuk_at ? onPulang() : onMasuk())}>
              {mine.masuk_at ? 'Absen pulang' : 'Absen masuk'}
            </button>
          )}
          <div className="sl-coach__note">{future ? 'Absen dibuka di lokasi saat sesi dimulai.' : 'Masuk & pulang menjadi dasar honor sesi ini.'}</div>
        </>
      ) : (
        <>
          {/* Viewer (e.g. Head Coach with sessions.manage) is not an assigned coach here: read-only. */}
          <ul className="sl-coach__list">
            {detail.coaches.map((c) => (
              <li key={c.coach_profile_id} className="sl-coach__listrow">
                <span>{c.name}</span>
                <span className="sl-mono">
                  {c.masuk_at ? `masuk ${hmInTimeZone(c.masuk_at)}` : 'belum masuk'}
                  {c.pulang_at ? ` · pulang ${hmInTimeZone(c.pulang_at)}` : ''}
                </span>
              </li>
            ))}
            {!detail.coaches.length && <li className="sl-muted">Belum ada coach bertugas.</li>}
          </ul>
          <div className="sl-coach__note">Anda tidak bertugas di sesi ini — tampilan absen coach hanya baca.</div>
        </>
      )}
    </section>
  )
}

function RosterRowView({
  row, step, editable, future, matSel, rowPending, scorePending, onCheckIn, onIzin, onCancel, onScore,
}: {
  row: SessionAthlete
  step: Step
  editable: boolean
  future: boolean
  matSel: { material_id: string } | null
  rowPending: boolean
  scorePending: boolean
  onCheckIn: () => void
  onIzin: () => void
  onCancel: () => void
  onScore: (score: number) => void
}) {
  const present = isPresent(row.status)
  const pill = ATTENDANCE_PILL[future && row.status === 'belum' ? 'belum' : row.status]
  const scoreEntry = matSel ? row.scores.find((s) => s.material_id === matSel.material_id) : null

  return (
    <div className="sl-row">
      <div className="sl-row__id">
        <span className="sl-avatar">{initials(row.name)}</span>
        <div className="sl-row__nm">
          <div className="sl-row__name">{row.name}</div>
          <div className="sl-mono sl-row__meta">
            {row.izin_reason ? row.izin_reason.toUpperCase() : row.checked_in_by_name ? `CHECK-IN ${row.checked_in_by_name.toUpperCase()}` : ''}
            {row.izin_by_family && (
              <span className="sl-mono sl-chip-family" data-testid={`izin-family-${row.athlete_id}`} style={{ marginLeft: 6, padding: '2px 6px', borderRadius: 4, background: '#e6eff6', color: '#2f5f85' }}>
                IZIN DARI ORANG TUA
              </span>
            )}
            {showRsvpChip(row) && (
              <span className="sl-mono sl-chip-family" data-testid={`rsvp-${row.athlete_id}`} style={{ marginLeft: 6, padding: '2px 6px', borderRadius: 4, background: '#e8f5ee', color: '#1f7d52' }}>
                KONFIRMASI HADIR
              </span>
            )}
          </div>
        </div>
      </div>
      {step === 'absen' ? (
        <div className="sl-row__att" aria-busy={rowPending || undefined}>
          <span className="sl-mono sl-pill" style={{ background: pill.bg, color: pill.fg }}>
            {pill.label}{row.checked_in_at ? ` ${hmInTimeZone(row.checked_in_at)}` : ''}
          </span>
          {editable && !present && row.status === 'belum' && (
            <div className="sl-row__actions">
              <button type="button" className="sl-actbtn" disabled={rowPending} aria-busy={rowPending || undefined} onClick={onCheckIn}>Check-in manual</button>
              <button type="button" className="sl-actbtn" disabled={rowPending} aria-busy={rowPending || undefined} onClick={onIzin}>Izin</button>
            </div>
          )}
          {editable && present && (
            <button type="button" className="sl-actbtn sl-actbtn--danger" disabled={rowPending} aria-busy={rowPending || undefined} onClick={onCancel}>Batalkan</button>
          )}
        </div>
      ) : (
        <div className="sl-row__rate">
          {present && matSel ? (
            <>
              {/*
                M5: radiogroup + aria-checked (not aria-pressed toggle buttons)
                is the deliberate pattern here — exactly one score (1-5) can
                be selected per athlete+material, which is what a radio group
                models; screen readers announce it as "1 of 5" style choices.
              */}
              <div role="radiogroup" aria-label={`Nilai ${row.name}`} aria-busy={scorePending || undefined} className="sl-scores">
                {[1, 2, 3, 4, 5].map((n) => {
                  const on = scoreEntry?.score === n
                  const bg = !on ? '#ffffff' : n <= 2 ? '#c0402a' : n === 3 ? '#1b1c1e' : '#1f7d52'
                  return (
                    <button key={n} type="button" role="radio" aria-checked={on} aria-label={`Nilai ${n}`} disabled={!editable || scorePending}
                      className="sl-score" style={{ background: bg, color: on ? '#ffffff' : '#4a4c4e', borderColor: on ? 'transparent' : '#dcdddd' }}
                      onClick={() => onScore(n)}>
                      {n}
                    </button>
                  )
                })}
              </div>
              <span className="sl-mono sl-row__prev">
                {scoreEntry?.score ? `nilai ${scoreEntry.score}` : scoreEntry?.prev_score ? `lalu ${scoreEntry.prev_score}` : '—'}
              </span>
            </>
          ) : (
            <span className="sl-muted">{present ? 'Tidak ada materi dinilai' : 'Belum check-in · penilaian terkunci'}</span>
          )}
        </div>
      )}
    </div>
  )
}
