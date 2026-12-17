import { useEffect, useMemo, useState } from 'react'
import { usePermission } from '@/features/auth/usePermission'
import { useCoachProfiles } from '@/features/coaches/queries'
import { type Material, useCurriculumCategories, useMaterials } from '@/features/curriculum/queries'
import {
  type Plan,
  type PlanSession,
  useCreatePlan,
  usePlan,
  usePlanPreview,
  usePlans,
  usePublishPlan,
  useSavePlan,
} from '@/features/plans/queries'
import { classLevels, disciplines as disciplineApi, programs as programApi, tiers as tierApi, venues as venueApi } from '@/features/training/queries'
import { apiMessage } from '@/pages/curriculum/model'
import {
  BLOCKING,
  ISSUE_LOOK,
  type Issue,
  categoryIndex,
  dateLong,
  dateShort,
  defaultMinutes,
  hm,
  levelsFor,
  missingPrerequisites,
  monthKey,
  monthName,
  programsFor,
  reviewIssues,
  libraryFor,
  scheduleText,
  sessionMinutes,
  shiftMonth,
  tierRanks,
  usedMinutes,
} from './model'
import './studio.css'

type Step = 1 | 2 | 3

const nowHm = () => {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
const toBody = (p: Plan): PlanSession[] =>
  p.sessions.map((s) => ({
    date: s.date, start_time: s.start_time, end_time: s.end_time, venue_id: s.venue_id,
    coach_ids: [...s.coach_ids], items: s.items.map((i) => ({ material_id: i.material_id, minutes: i.minutes })),
  }))

export function StudioPage() {
  const canPlan = usePermission('training.update')
  const canCreate = usePermission('training.create')

  const [step, setStep] = useState<Step>(1)
  const [month, setMonth] = useState(() => monthKey(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1)))
  const [discId, setDiscId] = useState<string | null>(null)
  const [levelId, setLevelId] = useState<string | null>(null)
  const [programId, setProgramId] = useState<string | null>(null)
  const [sel, setSel] = useState(0)
  const [libCat, setLibCat] = useState<string | null>(null)
  const [sessions, setSessions] = useState<PlanSession[] | null>(null)
  const [dirty, setDirty] = useState(false)
  const [savedAt, setSavedAt] = useState('')
  const [error, setError] = useState('')

  const discs = disciplineApi.useList()
  const levels = classLevels.useList()
  const programs = programApi.useList()
  const tiers = tierApi.useList()
  const venues = venueApi.useList()
  const tree = useCurriculumCategories()
  const materials = useMaterials()
  const coaches = useCoachProfiles()
  const plans = usePlans(month)

  const activeDiscs = useMemo(
    () => (discs.data ?? []).filter((d) => d.is_active).sort((a, b) => a.order_index - b.order_index),
    [discs.data],
  )
  const disc = activeDiscs.find((d) => d.id === discId) ?? activeDiscs[0] ?? null
  const levelOpts = levelsFor(levels.data ?? [], disc?.id ?? null)
  const level = levelOpts.find((l) => l.id === levelId) ?? levelOpts[0] ?? null
  const programOpts = programsFor(programs.data ?? [], level?.id ?? null)
  const program = programOpts.find((p) => p.id === programId) ?? programOpts[0] ?? null
  const summary = (plans.data ?? []).find((p) => p.class_level_id === level?.id && p.program_id === program?.id) ?? null

  const preview = usePlanPreview(level?.id ?? null, program?.id ?? null, month)
  const planQuery = usePlan(summary?.id ?? null)
  const plan = planQuery.data ?? null
  const create = useCreatePlan()
  const save = useSavePlan()
  const publish = usePublishPlan()

  // Load the server's plan into the editor when another plan is opened.
  useEffect(() => {
    setSessions(plan ? toBody(plan) : null)
    setDirty(false)
    setSavedAt('')
    setSel(0)
  }, [plan?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Unsaved edits: ask before the tab closes.
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = '' // older browsers show the prompt only with this
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const venueName = (id: string | null) => (venues.data ?? []).find((v) => v.id === id)?.name ?? ''
  const tierName = (id: string) => (tiers.data ?? []).find((t) => t.id === id)?.name ?? ''
  const tierColor = (id: string) => (tiers.data ?? []).find((t) => t.id === id)?.color ?? '#6c6e70'
  const coachList = (coaches.data ?? []).filter((c) => c.status !== 'inactive')
  const coachName = (uid: string) => coachList.find((c) => c.user_id === uid)?.name ?? (coaches.data ?? []).find((c) => c.user_id === uid)?.name ?? '—'

  const { top: cats, bySub } = useMemo(() => categoryIndex(tree.data ?? []), [tree.data])
  const byId = useMemo(() => new Map((materials.data ?? []).map((m) => [m.id, m])), [materials.data])
  const ranks = useMemo(() => tierRanks(tiers.data ?? []), [tiers.data])
  const library = useMemo(
    () => (level ? libraryFor(materials.data ?? [], bySub, level, disc?.id ?? null) : []),
    [materials.data, bySub, level, disc?.id],
  )

  const status = !summary
    ? { label: 'BELUM ADA RENCANA', bg: '#e9eaea', fg: '#4a4c4e' }
    : dirty
      ? { label: 'DRAFT · BELUM DISIMPAN', bg: '#fbf3dd', fg: '#96731a' }
      : plan?.status === 'published'
        ? { label: 'TERBIT', bg: '#e8f4ed', fg: '#1f7d52' }
        : { label: savedAt ? `DRAFT · DISIMPAN PUKUL ${savedAt}` : 'DRAFT', bg: '#fbf3dd', fg: '#96731a' }

  const ss = sessions ?? []
  const filled = ss.filter((s) => s.items.length).length
  const review = level ? reviewIssues({ sessions: ss, byId, bySub, tierRank: ranks, level, library }) : null
  const blocking = review?.issues.filter((i) => BLOCKING.includes(i.tag)).length ?? 0

  function edit(next: PlanSession[]) {
    setSessions(next)
    setDirty(true)
    setError('')
  }
  function editSession(i: number, patch: Partial<PlanSession>) {
    edit(ss.map((s, j) => (j === i ? { ...s, ...patch } : s)))
  }

  async function saveDraft(): Promise<boolean> {
    if (!plan || !sessions) return true
    try {
      await save.mutateAsync({ id: plan.id, discipline_id: disc?.id ?? null, sessions })
      setDirty(false)
      setSavedAt(nowHm())
      return true
    } catch (e) {
      setError(apiMessage(e, 'Rencana gagal disimpan.'))
      return false
    }
  }

  async function toSessions() {
    if (!level || !program) return
    setError('')
    if (!summary) {
      try {
        await create.mutateAsync({ class_level_id: level.id, program_id: program.id, month, discipline_id: disc?.id ?? null })
      } catch (e) {
        setError(apiMessage(e, 'Rencana gagal dibuat.'))
        return
      }
    }
    setStep(2)
  }

  async function goStep(n: Step) {
    if (n === step) return
    if (n === 1) {
      if (dirty && !(await saveDraft())) return
      setStep(1)
      return
    }
    if (!summary && n > 1) return toSessions()
    setStep(n)
  }

  async function doPublish() {
    if (!plan || blocking) return
    if (!(await saveDraft())) return
    try {
      await publish.mutateAsync(plan.id)
      setSavedAt(nowHm())
    } catch (e) {
      setError(apiMessage(e, 'Rencana gagal diterbitkan.'))
    }
  }

  const loading = discs.isLoading || levels.isLoading || programs.isLoading || tree.isLoading || materials.isLoading
  if (loading) return <div className="ps-page"><p className="ps-muted">Memuat…</p></div>
  if (!activeDiscs.length || !(levels.data ?? []).some((l) => l.is_active)) {
    return (
      <div className="ps-page">
        <p className="ps-muted">Belum ada disiplin dan level aktif. Isi dulu di Master data dan Kelola pelatihan.</p>
      </div>
    )
  }

  const stepCards: [string, string][] = [
    ['Kategori, level & program', [disc?.name, level?.name, program?.name].filter(Boolean).join(' · ')],
    ['Sesi & kurikulum', summary ? `${filled || summary.sessions_filled} dari ${sessions?.length ?? summary.sessions_total} sesi terisi` : 'Belum ada rencana'],
    ['Review & simpan', plan?.status === 'published' && !dirty ? 'Sudah diterbitkan' : 'Periksa lalu terbitkan'],
  ]
  const cur = ss[sel] ?? null

  return (
    <div className="ps-page">
      <header className="ps-head">
        <div className="ps-head__text">
          <span className="ps-mono ps-eyebrow">RENCANA LATIHAN · {monthName(month).toUpperCase()}</span>
          <h1>Pelatihan studio</h1>
        </div>
        <div className="ps-head__actions">
          <span className="ps-mono ps-status" style={{ background: status.bg, color: status.fg }}>{status.label}</span>
          {canPlan && summary && (
            <button type="button" className="ps-btn" disabled={!dirty || save.isPending} onClick={() => void saveDraft()}>
              {save.isPending ? 'Menyimpan…' : 'Simpan draft'}
            </button>
          )}
        </div>
      </header>

      <ol className="ps-steps" aria-label="Langkah">
        {stepCards.map(([title, sub], i) => {
          const n = (i + 1) as Step
          const on = step === n
          const done = step > n
          return (
            <li key={title}>
              <button
                type="button"
                className={`ps-step${on ? ' is-on' : ''}${done ? ' is-done' : ''}`}
                aria-current={on ? 'step' : undefined}
                onClick={() => void goStep(n)}
              >
                <span className="ps-step__dot">{done ? '✓' : n}</span>
                <span className="ps-step__text">
                  <span className="ps-step__title">{title}</span>
                  <span className="ps-step__sub">{sub}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ol>

      {error && <div role="alert" className="ps-error">{error}</div>}

      {step === 1 && (
        <section className="ps-card ps-pick">
          <div>
            <h2 className="ps-h2">Pilih kategori, level, dan program</h2>
            <p className="ps-muted ps-lead">
              Level dan program yang tampil hanya yang sesuai kategori. Sesi bulan ini dibuat otomatis dari jadwal program, dan
              materi disesuaikan dengan kategori serta tingkat level.
            </p>
          </div>

          <div className="ps-field">
            <span className="ps-label">Kategori</span>
            <div role="radiogroup" aria-label="Kategori" className="ps-seg ps-seg--wrap">
              {activeDiscs.map((d) => {
                const on = d.id === disc?.id
                return (
                  <button key={d.id} type="button" role="radio" aria-checked={on} className={`ps-seg__item${on ? ' is-on' : ''}`}
                    onClick={() => { setDiscId(d.id); setLevelId(null); setSel(0) }}>
                    {d.name} <span className="ps-mono ps-seg__count">{levelsFor(levels.data ?? [], d.id).length} LV</span>
                  </button>
                )
              })}
            </div>
          </div>

          <span className="ps-label ps-label--grid">Level untuk {disc?.name}</span>
          {!levelOpts.length && <p className="ps-muted">Belum ada level untuk {disc?.name}. Atur disiplin level di Kelola pelatihan.</p>}
          <div role="radiogroup" aria-label={`Level untuk ${disc?.name}`} className="ps-levels">
            {levelOpts.map((l) => {
              const on = l.id === level?.id
              const p = (plans.data ?? []).find((x) => x.class_level_id === l.id && x.program_id === program?.id)
              const c = tierColor(l.tier_id)
              return (
                <button key={l.id} type="button" role="radio" aria-checked={on} className={`ps-level${on ? ' is-on' : ''}`}
                  onClick={() => { setLevelId(l.id); setSel(0) }}>
                  <span className="ps-mono ps-tier" style={{ background: `color-mix(in srgb, ${c} 12%, #ffffff)`, color: c }}>
                    {tierName(l.tier_id).toUpperCase()}
                  </span>
                  <span className="ps-level__name">{l.name}</span>
                  <span className="ps-level__info">
                    {[l.head_coach?.name ?? 'Belum ada coach utama', l.capacity ? `kapasitas ${l.capacity}` : null].filter(Boolean).join(' · ')}
                  </span>
                  <span className="ps-mono ps-level__plan" style={{ color: p?.status === 'published' ? '#1f7d52' : '#6c6e70' }}>
                    {!p ? 'BELUM ADA RENCANA' : p.status === 'published' ? `TERBIT · ${p.sessions_filled} SESI` : `DRAFT · ${p.sessions_filled} SESI TERISI`}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="ps-pick__row">
            <div className="ps-field">
              <span className="ps-label">Program</span>
              {programOpts.length ? (
                <div role="radiogroup" aria-label="Program" className="ps-seg ps-seg--wrap">
                  {programOpts.map((p) => {
                    const on = p.id === program?.id
                    return (
                      <button key={p.id} type="button" role="radio" aria-checked={on} className={`ps-seg__item${on ? ' is-on' : ''}`}
                        onClick={() => { setProgramId(p.id); setSel(0) }}>
                        {p.name}
                      </button>
                    )
                  })}
                </div>
              ) : (
                <span className="ps-muted">Belum ada program berjadwal untuk level ini.</span>
              )}
            </div>
            <div className="ps-field">
              <span className="ps-label">Bulan</span>
              <div className="ps-month">
                <button type="button" className="ps-ib" aria-label="Bulan sebelumnya" onClick={() => setMonth(shiftMonth(month, -1))}>←</button>
                <span className="ps-month__name">{monthName(month)}</span>
                <button type="button" className="ps-ib" aria-label="Bulan berikutnya" onClick={() => setMonth(shiftMonth(month, 1))}>→</button>
              </div>
            </div>
            <div className="ps-field">
              <span className="ps-label">Jadwal yang dibuat</span>
              <span className="ps-sched">
                {summary
                  ? `Rencana sudah ada · ${summary.sessions_total} sesi`
                  : scheduleText(preview.data ?? [], venueName)}
              </span>
            </div>
            <button
              type="button"
              className="ps-btn ps-btn--accent ps-btn--go"
              disabled={!level || !program || (!summary && (!canCreate || !(preview.data ?? []).length)) || create.isPending}
              onClick={() => void toSessions()}
            >
              {create.isPending ? 'Membuat…' : 'Lanjut ke sesi →'}
            </button>
          </div>
        </section>
      )}

      {step === 2 && level && program && (
        !plan || !sessions ? <p className="ps-muted">Memuat rencana…</p> : (
          <div className="ps-work">
            <section className="ps-panel ps-sessions" aria-label="Daftar sesi">
              <div className="ps-sessions__head">
                <div className="ps-h3">{level.name} · {program.name}</div>
                <div className="ps-mono ps-tiny ps-accent">{(disc?.name ?? '').toUpperCase()}</div>
                <div className="ps-mono ps-tiny">{filled} DARI {ss.length} SESI TERISI</div>
              </div>
              {ss.map((s, i) => {
                const u = usedMinutes(s)
                const over = u > sessionMinutes(s)
                const warn = s.items.some((_, b) => missingPrerequisites(ss, i, b, byId, ranks, level.tier_id).length)
                const attention = over || warn || !s.coach_ids.length
                const dot = !s.items.length ? 'transparent' : attention ? '#c99a1f' : '#2e9e6b'
                // The dot is colour only: say it in words too.
                const state = !s.items.length ? 'kosong' : attention ? 'perlu perhatian' : 'lengkap'
                return (
                  <button key={`${s.date}-${s.start_time}-${i}`} type="button" aria-pressed={i === sel}
                    className={`ps-sess${i === sel ? ' is-on' : ''}`} onClick={() => setSel(i)}>
                    <span className="ps-sess__dot" aria-hidden="true" style={{ background: dot, boxShadow: s.items.length ? 'none' : 'inset 0 0 0 1.5px #a3a5a7' }} />
                    <span className="ps-sess__text">
                      <span className="ps-sess__no">Sesi {i + 1}</span>
                      <span className="ps-mono ps-tiny">{dateShort(s.date)}</span>
                    </span>
                    <span className="ps-mono ps-tiny" style={{ color: over ? '#c0402a' : '#6c6e70' }}>{s.items.length ? `${u}′` : '—'}</span>
                    <span className="ps-sr">, {state}{over ? ', melebihi durasi' : ''}</span>
                  </button>
                )
              })}
            </section>

            {cur && (
              <SessionEditor
                session={cur}
                index={sel}
                count={ss.length}
                levelName={level.name}
                venue={venueName(cur.venue_id)}
                coaches={coachList.map((c) => ({ id: c.user_id, name: c.name }))}
                coachName={coachName}
                byId={byId}
                cats={bySub}
                tierName={tierName}
                missing={(b) => missingPrerequisites(ss, sel, b, byId, ranks, level.tier_id)}
                canEdit={canPlan}
                onChange={(patch) => editSession(sel, patch)}
                onMove={(d) => setSel(Math.min(ss.length - 1, Math.max(0, sel + d)))}
                onCopyPrevious={sel > 0 && ss[sel - 1].items.length ? () => editSession(sel, { items: ss[sel - 1].items.map((x) => ({ ...x })), coach_ids: [...ss[sel - 1].coach_ids] }) : null}
                onBack={() => void goStep(1)}
                onReview={() => setStep(3)}
              />
            )}

            <section className="ps-panel ps-lib" aria-label="Pustaka kurikulum">
              <div className="ps-lib__head">
                <div className="ps-h3">Pustaka kurikulum</div>
                <div className="ps-muted">
                  Materi aktif untuk {disc?.name} · {level.name} ({tierName(level.tier_id)}), ditambah pemanasan dan pengayaan semua tingkat. Materi draft tidak ditampilkan.
                </div>
              </div>
              <div role="group" aria-label="Filter kategori" className="ps-chips">
                {[{ id: null as string | null, short: 'Semua' }, ...cats].map((c) => {
                  const on = libCat === c.id
                  return (
                    <button key={c.short} type="button" aria-pressed={on} className={`ps-chip${on ? ' is-on' : ''}`} onClick={() => setLibCat(c.id)}>
                      {c.short}
                    </button>
                  )
                })}
              </div>
              <div className="ps-lib__list">
                {library
                  .filter((m) => !libCat || bySub.get(m.subcategory_id)?.id === libCat)
                  .sort((a, b) => (cats.findIndex((c) => c.id === bySub.get(a.subcategory_id)?.id) - cats.findIndex((c) => c.id === bySub.get(b.subcategory_id)?.id)) || a.order_index - b.order_index)
                  .map((m) => {
                    const added = !!cur?.items.some((x) => x.material_id === m.id)
                    return (
                      <div key={m.id} className="ps-libm" style={{ opacity: added ? 0.6 : 1 }}>
                        <span className="ps-libm__bar" style={{ background: bySub.get(m.subcategory_id)?.color }} />
                        <div className="ps-libm__text">
                          <div className="ps-libm__name" title={m.name}>{m.name}</div>
                          <div className="ps-mono ps-libm__meta">
                            {[m.code, tierName(m.tier_id), `${defaultMinutes(m.dose)} MNT`, m.required ? '★' : null].filter(Boolean).join(' · ').toUpperCase()}
                          </div>
                        </div>
                        {canPlan && cur && (
                          <button type="button" className={`ps-add${added ? ' is-added' : ''}`} disabled={added}
                            aria-label={`Tambah ${m.name} ke sesi ${sel + 1}`}
                            onClick={() => editSession(sel, { items: [...cur.items, { material_id: m.id, minutes: defaultMinutes(m.dose) }] })}>
                            {added ? '✓' : '+'}
                          </button>
                        )}
                      </div>
                    )
                  })}
                {!library.length && <p className="ps-muted">Belum ada materi aktif untuk level ini.</p>}
              </div>
            </section>
          </div>
        )
      )}

      {step === 3 && level && program && review && (
        !plan || !sessions ? <p className="ps-muted">Memuat rencana…</p> : (
          <div className="ps-review">
            <section className="ps-kpis">
              {[
                ['Sesi terisi', `${filled} / ${ss.length}`, undefined],
                ['Total menit latihan', String(ss.reduce((a, s) => a + usedMinutes(s), 0)), undefined],
                ['Materi wajib terjadwal', `${review.requiredPlanned} / ${review.requiredTotal}`, undefined],
                ['Perlu perhatian', String(review.issues.length), blocking ? '#c0402a' : review.issues.length ? '#96731a' : '#1f7d52'],
              ].map(([label, value, color]) => (
                <div key={label} className="ps-kpi">
                  <div className="ps-kpi__label">{label}</div>
                  <div className="ps-kpi__value" style={color ? { color } : undefined}>{value}</div>
                </div>
              ))}
            </section>

            <div className="ps-review__body">
              <section className="ps-panel ps-checks">
                <h2 className="ps-h2">Pemeriksaan</h2>
                {review.issues.map((is: Issue, k) => (
                  <button key={k} type="button" className="ps-issue" onClick={() => { if (is.session !== null) setSel(is.session); setStep(2) }}>
                    <span className="ps-mono ps-tag" style={{ background: ISSUE_LOOK[is.tag][0], color: ISSUE_LOOK[is.tag][1] }}>{is.tag}</span>
                    <span className="ps-issue__text">{is.text}</span>
                  </button>
                ))}
                {!review.issues.length && <div className="ps-clean">Semua pemeriksaan lolos. Rencana siap diterbitkan.</div>}
              </section>

              <section className="ps-panel ps-summary">
                <h2 className="ps-h2">{[disc?.name, level.name, program.name, monthName(month)].filter(Boolean).join(' · ')}</h2>
                <div className="ps-table-wrap">
                  <table className="ps-table">
                    <thead>
                      <tr>
                        <th scope="col" style={{ width: '16%' }}>SESI</th>
                        <th scope="col" style={{ width: '52%' }}>KURIKULUM</th>
                        <th scope="col" style={{ width: '20%' }}>COACH</th>
                        <th scope="col" style={{ width: '12%', textAlign: 'right' }}>MENIT</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ss.map((s, i) => {
                        const u = usedMinutes(s)
                        const cap = sessionMinutes(s)
                        return (
                          <tr key={i}>
                            <th scope="row">
                              <button type="button" className="ps-rowlink" onClick={() => { setSel(i); setStep(2) }}>
                                <span className="ps-rowlink__no">Sesi {i + 1}</span>
                                <span className="ps-mono ps-tiny">{dateShort(s.date)}</span>
                              </button>
                            </th>
                            <td style={{ color: s.items.length ? '#1b1c1e' : '#a3a5a7' }}>
                              {s.items.length ? s.items.map((x) => byId.get(x.material_id)?.name ?? '—').join(' → ') : 'Belum diisi'}
                            </td>
                            <td className="ps-td-muted">{s.coach_ids.map(coachName).join(', ') || '—'}</td>
                            <td className="ps-mono ps-td-min" style={{ color: u > cap ? '#c0402a' : '#4a4c4e' }}>{s.items.length ? `${u}/${cap}` : '—'}
                              {u > cap && <span className="ps-sr"> menit, melebihi durasi</span>}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>

            <div className="ps-bar">
              <button type="button" className="ps-btn ps-btn--42" onClick={() => setStep(2)}>← Kembali ke sesi</button>
              {plan.status === 'published' && !dirty ? (
                <span className="ps-bar__note ps-ok">
                  Rencana {[disc?.name, level.name, program.name].filter(Boolean).join(' · ')} {monthName(month)} sudah diterbitkan
                  {plan.published_at ? ` ${new Date(plan.published_at + 'Z').toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}` : ''}.
                  Mengubahnya menjadikannya draft lagi.
                </span>
              ) : (
                <span className="ps-bar__note">
                  {blocking
                    ? `Perbaiki ${blocking} masalah merah (coach / durasi) sebelum diterbitkan. Peringatan kuning boleh diterbitkan.`
                    : `Setelah diterbitkan, rencana ${level.name} bulan ini menjadi acuan latihan coach bertugas.`}
                </span>
              )}
              {canPlan && !(plan.status === 'published' && !dirty) && (
                <button type="button" className="ps-btn ps-btn--accent ps-btn--go" disabled={!!blocking || publish.isPending || save.isPending}
                  onClick={() => void doPublish()}>
                  {publish.isPending ? 'Menerbitkan…' : 'Simpan & terbitkan'}
                </button>
              )}
            </div>
          </div>
        )
      )}
    </div>
  )
}

function SessionEditor(props: {
  session: PlanSession
  index: number
  count: number
  levelName: string
  venue: string
  coaches: { id: string; name: string }[]
  coachName: (id: string) => string
  byId: Map<string, Material>
  cats: Map<string, { name: string; short: string; color: string }>
  tierName: (id: string) => string
  missing: (item: number) => Material[]
  canEdit: boolean
  onChange: (patch: Partial<PlanSession>) => void
  onMove: (d: number) => void
  onCopyPrevious: (() => void) | null
  onBack: () => void
  onReview: () => void
}) {
  const { session: s, index, byId, cats, canEdit, onChange } = props
  const used = usedMinutes(s)
  const cap = sessionMinutes(s)
  const bar = used > cap ? '#c0402a' : used >= cap * 0.8 ? '#2e9e6b' : '#7ba7c7'
  // Coaches on duty who are no longer listed stay visible so they can be removed.
  const extra = s.coach_ids.filter((id) => !props.coaches.some((c) => c.id === id)).map((id) => ({ id, name: props.coachName(id) }))
  const items = s.items
  const setItems = (next: PlanSession['items']) => onChange({ items: next })
  const move = (b: number, d: number) => {
    const t = b + d
    if (t < 0 || t >= items.length) return
    const a = items.slice()
    ;[a[b], a[t]] = [a[t], a[b]]
    setItems(a)
  }

  return (
    <section className="ps-editor" aria-label={`Sesi ${index + 1}`}>
      <div className="ps-editor__head">
        <div>
          <span className="ps-mono ps-tiny11">{dateLong(s.date)} · {hm(s.start_time)}–{hm(s.end_time)}{props.venue ? ` · ${props.venue.toUpperCase()}` : ''}</span>
          <h2 className="ps-h2">Sesi {index + 1} · {props.levelName}</h2>
        </div>
        <div className="ps-editor__nav">
          <button type="button" className="ps-ib" aria-label="Sesi sebelumnya" disabled={index === 0} onClick={() => props.onMove(-1)}>←</button>
          <button type="button" className="ps-ib" aria-label="Sesi berikutnya" disabled={index === props.count - 1} onClick={() => props.onMove(1)}>→</button>
        </div>
      </div>

      <div className="ps-duty">
        <span className="ps-duty__label">Coach bertugas</span>
        {[...props.coaches, ...extra].map((c) => {
          const on = s.coach_ids.includes(c.id)
          return (
            <button key={c.id} type="button" aria-pressed={on} className={`ps-duty__chip${on ? ' is-on' : ''}`} disabled={!canEdit}
              onClick={() => onChange({ coach_ids: on ? s.coach_ids.filter((x) => x !== c.id) : [...s.coach_ids, c.id] })}>
              {on ? '✓' : '+'} {c.name}
            </button>
          )
        })}
        {!props.coaches.length && !extra.length && <span className="ps-muted">Belum ada coach terdaftar.</span>}
      </div>

      <div className="ps-usage">
        <div className="ps-usage__row">
          <span>Durasi terpakai</span>
          <span className="ps-mono" style={{ color: used > cap ? '#c0402a' : '#4a4c4e' }}>{used} / {cap} MNT</span>
        </div>
        <div className="ps-usage__track"><div className="ps-usage__fill" style={{ width: `${Math.min(100, Math.round((used / Math.max(cap, 1)) * 100))}%`, background: bar }} /></div>
      </div>

      {items.length ? (
        <ol className="ps-items">
          {items.map((x, b) => {
            const m = byId.get(x.material_id)
            const cat = m ? cats.get(m.subcategory_id) : undefined
            const miss = props.missing(b)
            const name = m?.name ?? 'Materi tidak ditemukan'
            return (
              <li key={`${x.material_id}-${b}`} className="ps-item">
                <span className="ps-mono ps-item__no">{b + 1}</span>
                <span className="ps-item__bar" style={{ background: cat?.color ?? '#a3a5a7' }} />
                <div className="ps-item__text">
                  <div className="ps-item__name" title={name}>{name}</div>
                  <div className="ps-mono ps-tiny">
                    {[cat?.short, m ? props.tierName(m.tier_id) : null, m?.required ? '★ WAJIB' : null, m?.risk === 'high' ? 'RISIKO TINGGI' : null].filter(Boolean).join(' · ').toUpperCase()}
                  </div>
                </div>
                {miss.length > 0 && (
                  <span className="ps-mono ps-warn" title={`Butuh ${miss.map((p) => p.name).join(', ')} di sesi sebelumnya`}>PRASYARAT</span>
                )}
                <label className="ps-min">
                  <span className="ps-sr">Durasi {name} (menit)</span>
                  <input className="ps-fi" type="number" min={1} max={600} value={x.minutes} disabled={!canEdit}
                    onChange={(e) => setItems(items.map((y, j) => (j === b ? { ...y, minutes: Math.max(0, Math.min(600, Number(e.target.value) || 0)) } : y)))} />
                  mnt
                </label>
                {canEdit && (
                  <>
                    <button type="button" className="ps-ib" aria-label={`Naikkan ${name}`} disabled={b === 0} onClick={() => move(b, -1)}>↑</button>
                    <button type="button" className="ps-ib" aria-label={`Turunkan ${name}`} disabled={b === items.length - 1} onClick={() => move(b, 1)}>↓</button>
                    <button type="button" className="ps-ib" aria-label={`Hapus ${name} dari sesi`} onClick={() => setItems(items.filter((_, j) => j !== b))}>✕</button>
                  </>
                )}
              </li>
            )
          })}
        </ol>
      ) : (
        <div className="ps-empty">
          Belum ada materi. Pilih dari pustaka kurikulum di kanan
          {props.onCopyPrevious && canEdit ? (
            <>, atau <button type="button" className="ps-link" onClick={props.onCopyPrevious}>salin dari sesi sebelumnya</button></>
          ) : null}
          .
        </div>
      )}

      <div className="ps-editor__foot">
        <button type="button" className="ps-btn" onClick={props.onBack}>← Ganti level</button>
        <button type="button" className="ps-btn ps-btn--accent" onClick={props.onReview}>Review rencana →</button>
      </div>
    </section>
  )
}
