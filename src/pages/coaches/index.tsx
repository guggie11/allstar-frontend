import { useState, type FormEvent } from 'react'
import { usePermission } from '@/features/auth/usePermission'
import {
  type CoachPosition,
  type CoachProfile,
  type CoachStatus,
  useAddCertification,
  useCoachProfiles,
  useCreateCoach,
  useDeleteCoach,
  useRemoveCertification,
  useSetPublicOrder,
  useUpdateCoach,
} from '@/features/coaches/queries'
import { classLevels, disciplines as disciplineApi, programs as programApi, venues as venueApi } from '@/features/training/queries'
import { apiMessage } from '@/pages/curriculum/model'
import {
  CERT_LOOK,
  DAYS,
  POSITION_LABEL,
  POSITION_LOOK,
  STATUS_LABEL,
  STATUS_LOOK,
  certState,
  initials,
  kpis,
  monthYear,
  moved,
  publicOrder,
  weekLoad,
} from './model'
import './coaches.css'

const ACCENT = '#d8452a'
type Filter = 'all' | 'head' | 'active' | 'leave'
const FILTERS: [Filter, string][] = [
  ['all', 'Semua'],
  ['head', 'Head Coach'],
  ['active', 'Aktif'],
  ['leave', 'Cuti'],
]

interface FormState {
  id: string | null
  name: string
  email: string
  position: CoachPosition
  specialization: string
  phone: string
  experience: string
  status: CoachStatus
  bio: string
}
const EMPTY: FormState = {
  id: null, name: '', email: '', position: 'coach', specialization: '', phone: '', experience: '', status: 'active', bio: '',
}
const orNull = (s: string) => (s.trim() ? s.trim() : null)

export function CoachesPage() {
  const canCreate = usePermission('training.create')
  const canUpdate = usePermission('training.update')
  const canDelete = usePermission('training.delete')
  const { data: coaches = [], isLoading } = useCoachProfiles()
  const { data: levels = [] } = classLevels.useList()
  const { data: programs = [] } = programApi.useList()
  const { data: discs = [] } = disciplineApi.useList()
  const { data: venues = [] } = venueApi.useList()
  const create = useCreateCoach()
  const update = useUpdateCoach()
  const remove = useDeleteCoach()
  const addCert = useAddCertification()
  const removeCert = useRemoveCertification()
  const setOrder = useSetPublicOrder()

  const [filter, setFilter] = useState<Filter>('all')
  const [picked, setPicked] = useState<string | null>(null)
  // Hidden at once after a delete, before the list refetches.
  const [gone, setGone] = useState<string[]>([])
  const [form, setForm] = useState<FormState | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [certForm, setCertForm] = useState<{ name: string; until: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [invite, setInvite] = useState<{ name: string; sent: boolean; link: string | null } | null>(null)

  const ladder = [...levels].sort((a, b) => a.order_index - b.order_index)
  const load = (c: CoachProfile) => weekLoad(c, programs, ladder, venues)
  const kpi = kpis(coaches, ladder, load)
  const levelName = new Map(ladder.map((l) => [l.id, l.name]))
  const present = coaches.filter((c) => !gone.includes(c.id))
  const shown = present.filter((c) =>
    filter === 'all' ? true : filter === 'head' ? c.position === 'head_coach' : c.status === filter,
  )
  const sel = present.find((c) => c.id === picked) ?? shown[0] ?? present[0]

  const run = async (fn: () => Promise<unknown>) => {
    setError(null)
    try {
      await fn()
    } catch (err) {
      setError(apiMessage(err, 'Gagal menyimpan.'))
    }
  }
  const patch = (body: Parameters<typeof update.mutateAsync>[0]) => run(() => update.mutateAsync(body))
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!form) return
    if (!form.name.trim()) return setError('Nama wajib diisi')
    if (!form.id && !form.email.trim()) return setError('Email wajib diisi: undangan login dikirim ke sana')
    const body = {
      name: form.name.trim(),
      position: form.position,
      status: form.status,
      specialization: orNull(form.specialization),
      phone: orNull(form.phone),
      experience: orNull(form.experience),
      bio: orNull(form.bio),
    }
    await run(async () => {
      if (form.id) {
        await update.mutateAsync({ id: form.id, ...body })
      } else {
        const made = await create.mutateAsync({ ...body, email: form.email.trim() })
        setPicked(made.coach.id)
        setFilter('all')
        setInvite({ name: made.coach.name, sent: made.invite_sent, link: made.invite_link })
      }
      setForm(null)
    })
  }

  const startEdit = (c: CoachProfile) => {
    setConfirming(false)
    setInvite(null)
    setForm({
      id: c.id, name: c.name, email: c.email, position: c.position, specialization: c.specialization ?? '',
      phone: c.phone ?? '', experience: c.experience ?? '', status: c.status, bio: c.bio ?? '',
    })
  }

  const busy = update.isPending || create.isPending || remove.isPending || setOrder.isPending

  return (
    <div className="cm-page">
      <header className="cm-head">
        <div className="cm-head__text">
          <span className="cm-mono cm-eyebrow">PROFIL · PENUGASAN · SERTIFIKASI</span>
          <h1 className="cm-h1">Manajemen coach</h1>
        </div>
        <div className="cm-head__side">
          <span className="cm-head__note">
            <b>{kpi.publicCount} coach</b> tampil di bagian Pelatih situs publik.
          </span>
          {canCreate && (
            <button
              type="button"
              className="cm-cta"
              onClick={() => {
                setConfirming(false)
                setInvite(null)
                setForm({ ...EMPTY })
              }}
            >
              + Tambah coach
            </button>
          )}
        </div>
      </header>

      <section aria-label="Ringkasan" className="cm-kpis">
        <div className="cm-kpi">
          <span className="cm-kpi__label">Coach aktif</span>
          <span className="cm-kpi__value">{kpi.active}</span>
          <span className="cm-mono cm-kpi__note">
            {kpi.heads} HEAD COACH · {kpi.onLeave} CUTI
          </span>
        </div>
        <div className="cm-kpi">
          <span className="cm-kpi__label">Jam melatih / minggu</span>
          <span className="cm-kpi__value">{kpi.hours} j</span>
          <span className="cm-mono cm-kpi__note">DARI JADWAL LEVEL</span>
        </div>
        <div className="cm-kpi">
          <span className="cm-kpi__label">Rasio atlet : coach</span>
          <span className="cm-kpi__value">—</span>
          <span className="cm-mono cm-kpi__note">BELUM ADA DATA ATLET</span>
        </div>
        <div className="cm-kpi">
          <span className="cm-kpi__label">Level tanpa coach</span>
          <div className="cm-kpi__row">
            <span className="cm-kpi__value">{kpi.uncovered.length}</span>
            <span className="cm-kpi__flag" style={{ color: kpi.uncovered.length ? '#c0402a' : '#1f7d52' }}>
              {kpi.uncovered.length ? 'perlu coach' : 'aman'}
            </span>
          </div>
          <span className="cm-mono cm-kpi__note">
            {kpi.uncovered.length ? kpi.uncovered.map((l) => l.name.toUpperCase()).join(', ') : 'SEMUA LEVEL TERTANGANI'}
          </span>
        </div>
        <div className="cm-kpi">
          <span className="cm-kpi__label">Sertifikat segera habis</span>
          <div className="cm-kpi__row">
            <span className="cm-kpi__value">{kpi.expiring.length}</span>
            <span className="cm-kpi__flag" style={{ color: '#96731a' }}>
              ≤ 90 hari
            </span>
          </div>
          <span className="cm-mono cm-kpi__note">
            {kpi.expiring.length ? kpi.expiring.join(', ').toUpperCase() : 'TIDAK ADA'}
          </span>
        </div>
      </section>

      <div className="cm-body">
        <section aria-label="Daftar coach" className="cm-list">
          <div role="group" aria-label="Filter status" className="cm-seg">
            {FILTERS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={filter === key}
                className="cm-seg__item"
                style={{ background: filter === key ? '#1b1c1e' : 'transparent', color: filter === key ? '#fff' : '#4a4c4e' }}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
          {isLoading && <p className="cm-muted">Memuat…</p>}
          {!isLoading && shown.length === 0 && <p className="cm-muted">Belum ada coach di sini.</p>}
          {shown.map((c) => {
            const on = c.id === sel?.id
            const [rBg, rFg] = POSITION_LOOK[c.position]
            const [sBg, sFg] = STATUS_LOOK[c.status]
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={on}
                className="cm-item"
                style={{ borderColor: on ? ACCENT : 'transparent', opacity: c.status === 'inactive' ? 0.6 : 1 }}
                onClick={() => {
                  setPicked(c.id)
                  setForm(null)
                  setConfirming(false)
                  setCertForm(null)
                  setInvite(null)
                }}
              >
                <span className="cm-av" style={{ background: on ? '#1b1c1e' : '#f4f4f4', color: on ? '#fff' : '#4a4c4e' }}>
                  {initials(c.name)}
                </span>
                <span className="cm-item__text">
                  <span className="cm-item__line">
                    <span className="cm-item__name">{c.name}</span>
                    <span className="cm-mono cm-tag" style={{ background: rBg, color: rFg }}>
                      {POSITION_LABEL[c.position].toUpperCase()}
                    </span>
                  </span>
                  <span className="cm-item__sub">
                    {c.level_ids.length ? c.level_ids.map((id) => levelName.get(id)).join(', ') : 'Belum pegang level'}
                  </span>
                </span>
                <span className="cm-item__side">
                  <span className="cm-mono cm-tag" style={{ background: sBg, color: sFg }}>
                    {STATUS_LABEL[c.status].toUpperCase()}
                  </span>
                  <span className="cm-mono cm-item__hours">{load(c).total} J/MGG</span>
                </span>
              </button>
            )
          })}
        </section>

        <article className="cm-card" aria-label={form ? (form.id ? 'Ubah profil coach' : 'Coach baru') : sel?.name}>
          {error && (
            <div role="alert" className="cm-alert cm-alert--error">
              {error}
            </div>
          )}
          {invite && (
            <div role="status" className={`cm-alert ${invite.sent ? 'cm-alert--ok' : 'cm-alert--warn'}`}>
              {invite.sent ? (
                <>Undangan login sudah dikirim ke email {invite.name}.</>
              ) : (
                <>
                  Email undangan belum bisa dikirim (server email belum diatur). Kirim tautan ini ke {invite.name}{' '}
                  lewat WhatsApp; berlaku 7 hari dan hanya ditampilkan sekali.
                  {invite.link && (
                    <span className="cm-invite">
                      <input readOnly aria-label="Tautan undangan" className="cm-fi cm-mono" value={invite.link} />
                      <button type="button" className="cm-btn" onClick={() => void navigator.clipboard?.writeText(invite.link ?? '')}>
                        Salin
                      </button>
                    </span>
                  )}
                </>
              )}
              <button type="button" className="cm-btn cm-btn--plain" onClick={() => setInvite(null)}>
                Tutup
              </button>
            </div>
          )}

          {form ? (
            <form className="cm-form" onSubmit={save}>
              <h2 className="cm-form__title">{form.id ? 'Ubah profil coach' : 'Coach baru'}</h2>
              <div className="cm-form__grid">
                <label className="cm-lb">
                  Nama lengkap
                  <input className="cm-fi" value={form.name} placeholder="Nama coach" onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </label>
                {!form.id && (
                  <label className="cm-lb">
                    Email (untuk login)
                    <input className="cm-fi" type="email" value={form.email} placeholder="nama@email.com" onChange={(e) => setForm({ ...form, email: e.target.value })} />
                  </label>
                )}
                <label className="cm-lb">
                  Peran
                  <select className="cm-fi" value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value as CoachPosition })}>
                    {(Object.keys(POSITION_LABEL) as CoachPosition[]).map((p) => (
                      <option key={p} value={p}>
                        {POSITION_LABEL[p]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="cm-lb">
                  Spesialisasi
                  <input className="cm-fi" value={form.specialization} placeholder="mis. Speed Slalom & teknik dasar" onChange={(e) => setForm({ ...form, specialization: e.target.value })} />
                </label>
                <label className="cm-lb">
                  No. WhatsApp
                  <input className="cm-fi" value={form.phone} placeholder="08xx-xxxx-xxxx" onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </label>
                <label className="cm-lb">
                  Pengalaman
                  <input className="cm-fi" value={form.experience} placeholder="mis. 6 tahun melatih" onChange={(e) => setForm({ ...form, experience: e.target.value })} />
                </label>
                <label className="cm-lb">
                  Status
                  <select className="cm-fi" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as CoachStatus })}>
                    {(Object.keys(STATUS_LABEL) as CoachStatus[]).map((s) => (
                      <option key={s} value={s}>
                        {STATUS_LABEL[s]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="cm-lb">
                Bio singkat (tampil di landing page)
                <textarea className="cm-fi cm-fi--area" rows={3} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
              </label>
              {!form.id && (
                <span className="cm-muted">Coach baru menerima undangan login lewat email. Peran Head Coach bisa mengelola pelatihan dan coach.</span>
              )}
              <div className="cm-row">
                <button type="submit" className="cm-btn cm-btn--primary" disabled={busy}>
                  Simpan
                </button>
                <button type="button" className="cm-btn cm-btn--plain" onClick={() => setForm(null)}>
                  Batal
                </button>
              </div>
            </form>
          ) : !sel ? (
            <div className="cm-empty">
              <h2>Belum ada coach</h2>
              <p className="cm-muted">Tambah coach pertama, lalu tentukan level yang dipegangnya.</p>
            </div>
          ) : (
            <CoachDetail
              key={sel.id}
              sel={sel}
              coaches={coaches}
              levels={ladder}
              disciplines={discs.filter((d) => d.is_active || sel.discipline_ids.includes(d.id))}
              programs={programs.filter((p) => p.is_active || sel.program_ids.includes(p.id))}
              load={load(sel)}
              canUpdate={canUpdate}
              canDelete={canDelete}
              busy={busy}
              confirming={confirming}
              setConfirming={setConfirming}
              onEdit={() => startEdit(sel)}
              onToggleLevel={(id) => patch({ id: sel.id, level_ids: toggle(sel.level_ids, id) })}
              onToggleDiscipline={(id) => patch({ id: sel.id, discipline_ids: toggle(sel.discipline_ids, id) })}
              onToggleProgram={(id) => patch({ id: sel.id, program_ids: toggle(sel.program_ids, id) })}
              onToggleStatus={() => {
                setConfirming(false)
                void patch({ id: sel.id, status: sel.status === 'inactive' ? 'active' : 'inactive' })
              }}
              onDelete={() =>
                run(async () => {
                  await remove.mutateAsync(sel.id)
                  setGone((g) => [...g, sel.id])
                  setConfirming(false)
                  setPicked(null)
                })
              }
              onTogglePublic={() => patch({ id: sel.id, is_public: !sel.is_public })}
              onMove={(dir) => {
                const ids = moved(coaches, sel.id, dir)
                if (ids) void run(() => setOrder.mutateAsync(ids))
              }}
              certForm={certForm}
              setCertForm={setCertForm}
              onAddCert={(name, until) =>
                run(async () => {
                  await addCert.mutateAsync({ id: sel.id, name, valid_until: until || null })
                  setCertForm(null)
                })
              }
              onRemoveCert={(certId) => run(() => removeCert.mutateAsync({ id: sel.id, certId }))}
            />
          )}
        </article>
      </div>
    </div>
  )
}

interface DetailProps {
  sel: CoachProfile
  coaches: CoachProfile[]
  levels: { id: string; name: string; is_active: boolean }[]
  disciplines: { id: string; name: string }[]
  programs: { id: string; name: string }[]
  load: ReturnType<typeof weekLoad>
  canUpdate: boolean
  canDelete: boolean
  busy: boolean
  confirming: boolean
  setConfirming: (v: boolean) => void
  onEdit: () => void
  onToggleLevel: (id: string) => void
  onToggleDiscipline: (id: string) => void
  onToggleProgram: (id: string) => void
  onToggleStatus: () => void
  onDelete: () => void
  onTogglePublic: () => void
  onMove: (dir: -1 | 1) => void
  certForm: { name: string; until: string } | null
  setCertForm: (v: { name: string; until: string } | null) => void
  onAddCert: (name: string, until: string) => void
  onRemoveCert: (id: string) => void
}

function Chip({ on, label, title, disabled, onClick }: { on: boolean; label: string; title?: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      title={title}
      disabled={disabled}
      className="cm-chip"
      style={{ background: on ? '#1b1c1e' : '#fff', color: on ? '#fff' : '#4a4c4e', borderColor: on ? '#1b1c1e' : '#dcdddd' }}
      onClick={onClick}
    >
      {on ? '✓' : '+'} {label}
    </button>
  )
}

function CoachDetail(p: DetailProps) {
  const { sel } = p
  const [rBg, rFg] = POSITION_LOOK[sel.position]
  const [sBg, sFg] = STATUS_LOOK[sel.status]
  const levelName = new Map(p.levels.map((l) => [l.id, l.name]))
  const ownerOf = (levelId: string) => p.coaches.find((c) => c.id !== sel.id && c.level_ids.includes(levelId))
  const led = sel.level_ids.map((id) => levelName.get(id)).join(', ')
  const blocked = sel.level_ids.length > 0
  const order = publicOrder(p.coaches)
  const rank = sel.is_public ? order.findIndex((c) => c.id === sel.id) + 1 : null
  const meta = [sel.phone, sel.joined_year ? `BERGABUNG ${sel.joined_year}` : null, sel.experience?.toUpperCase()]
    .filter(Boolean)
    .join(' · ')
  const max = Math.max(4, ...p.load.hours)

  return (
    <>
      <div className="cm-profile">
        <div className="cm-photo">
          {sel.avatar ? <img src={sel.avatar} alt="" /> : initials(sel.name)}
        </div>
        <div className="cm-profile__text">
          <div className="cm-profile__line">
            <h2 className="cm-profile__name">{sel.name}</h2>
            <span className="cm-mono cm-tag cm-tag--lg" style={{ background: rBg, color: rFg }}>
              {POSITION_LABEL[sel.position].toUpperCase()}
            </span>
            <span className="cm-mono cm-tag cm-tag--lg" style={{ background: sBg, color: sFg }}>
              {STATUS_LABEL[sel.status].toUpperCase()}
            </span>
            {sel.account_status === 'pending' && (
              <span className="cm-mono cm-tag cm-tag--lg" style={{ background: '#eaf1f7', color: '#4a6f8c' }}>
                UNDANGAN BELUM DITERIMA
              </span>
            )}
          </div>
          <div className="cm-profile__spec">{sel.specialization || '—'}</div>
          <div className="cm-mono cm-profile__meta">{meta || sel.email}</div>
        </div>
        {(p.canUpdate || p.canDelete) && (
          <div className="cm-row">
            {p.canUpdate && (
              <button type="button" className="cm-btn" onClick={p.onEdit}>
                Ubah profil
              </button>
            )}
            {p.canDelete && (
              <button type="button" className="cm-icon-btn" aria-label="Hapus atau nonaktifkan coach" onClick={() => p.setConfirming(true)}>
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#4a4c4e" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                </svg>
              </button>
            )}
          </div>
        )}
      </div>
      {sel.bio && <p className="cm-bio">{sel.bio}</p>}

      {p.confirming && (
        <div role="alert" className="cm-confirm" style={{ background: blocked ? '#fbf3dd' : '#fdece8', color: blocked ? '#96731a' : '#c0402a' }}>
          {blocked
            ? `${sel.name} masih memegang ${led}. Pindahkan level ke coach lain dulu, atau nonaktifkan saja supaya riwayatnya tetap tersimpan.`
            : `Hapus ${sel.name} dari daftar coach? Akun loginnya tetap ada, tetapi tidak lagi berperan coach.`}
          <div className="cm-row">
            {!blocked && (
              <button type="button" className="cm-btn cm-btn--danger" onClick={p.onDelete} disabled={p.busy}>
                Ya, hapus
              </button>
            )}
            {p.canUpdate && (
              <button type="button" className="cm-btn" onClick={p.onToggleStatus} disabled={p.busy}>
                {sel.status === 'inactive' ? 'Aktifkan lagi' : 'Nonaktifkan'}
              </button>
            )}
            <button type="button" className="cm-btn cm-btn--plain" onClick={() => p.setConfirming(false)}>
              Tutup
            </button>
          </div>
        </div>
      )}

      <div className="cm-two">
        <section className="cm-sec">
          <h3 className="cm-mono cm-h">LEVEL YANG DIPEGANG</h3>
          <div className="cm-chips">
            {p.levels
              .filter((l) => l.is_active || sel.level_ids.includes(l.id))
              .map((l) => {
                const owner = ownerOf(l.id)
                const on = sel.level_ids.includes(l.id)
                return (
                  <Chip
                    key={l.id}
                    on={on}
                    label={l.name}
                    title={owner && !on ? `Saat ini dipegang ${owner.name}` : undefined}
                    disabled={!p.canUpdate || p.busy}
                    onClick={() => p.onToggleLevel(l.id)}
                  />
                )
              })}
          </div>
          <span className="cm-muted">Satu level satu coach utama. Memilih level yang sudah dipegang coach lain akan memindahkannya.</span>
        </section>
        <section className="cm-sec">
          <h3 className="cm-mono cm-h">KEAHLIAN DISIPLIN</h3>
          <div className="cm-chips">
            {p.disciplines.map((d) => (
              <Chip key={d.id} on={sel.discipline_ids.includes(d.id)} label={d.name} disabled={!p.canUpdate || p.busy} onClick={() => p.onToggleDiscipline(d.id)} />
            ))}
          </div>
          <h3 className="cm-mono cm-h cm-h--gap">PROGRAM</h3>
          <div className="cm-chips">
            {p.programs.map((g) => (
              <Chip key={g.id} on={sel.program_ids.includes(g.id)} label={g.name} disabled={!p.canUpdate || p.busy} onClick={() => p.onToggleProgram(g.id)} />
            ))}
          </div>
        </section>
      </div>

      <section className="cm-week">
        <div className="cm-week__head">
          <h3 className="cm-week__title">Beban jadwal mingguan</h3>
          <span className="cm-mono cm-week__total">{p.load.total} JAM</span>
        </div>
        <div role="img" aria-label={`Jam melatih per hari: ${DAYS.map((d, i) => `${d} ${p.load.hours[i]} jam`).join(', ')}`} className="cm-bars">
          {DAYS.map((d, i) => {
            const h = p.load.hours[i]
            return (
              <div key={d} className="cm-bar">
                <span className="cm-mono cm-bar__label">{h ? `${h}j` : ''}</span>
                <div className="cm-bar__fill" style={{ height: `${Math.max(4, (h / max) * 80)}px`, background: h ? (d === 'Rab' ? ACCENT : '#1b1c1e') : '#e2e3e3' }} />
                <span className="cm-mono cm-bar__day">{d.toUpperCase()}</span>
              </div>
            )
          })}
        </div>
        <div className="cm-sessions">
          {p.load.sessions.length ? (
            p.load.sessions.map((s) => (
              <div key={`${s.when}${s.what}`} className="cm-session">
                <span className="cm-mono cm-session__when">{s.when}</span>
                <span className="cm-session__what">{s.what}</span>
                <span className="cm-session__where">{s.where}</span>
              </div>
            ))
          ) : (
            <div className="cm-session">
              <span className="cm-mono cm-session__when">—</span>
              <span className="cm-session__what">
                {sel.status !== 'active'
                  ? `Sedang ${STATUS_LABEL[sel.status].toLowerCase()}, tidak ada jadwal`
                  : sel.level_ids.length
                    ? 'Belum ada program yang bertemu dengan levelnya'
                    : 'Belum pegang level'}
              </span>
            </div>
          )}
        </div>
      </section>

      <div className="cm-two">
        <section className="cm-sec">
          <div className="cm-sec__head">
            <h3 className="cm-mono cm-h">SERTIFIKASI</h3>
            {p.canUpdate && !p.certForm && (
              <button type="button" className="cm-btn cm-btn--sm" onClick={() => p.setCertForm({ name: '', until: '' })}>
                + Tambah
              </button>
            )}
          </div>
          {p.certForm && (
            <form
              className="cm-cert cm-cert--form"
              onSubmit={(e) => {
                e.preventDefault()
                if (p.certForm?.name.trim()) p.onAddCert(p.certForm.name.trim(), p.certForm.until)
              }}
            >
              <input aria-label="Nama sertifikat" className="cm-fi" placeholder="Nama sertifikat" value={p.certForm.name} onChange={(e) => p.setCertForm({ ...p.certForm!, name: e.target.value })} />
              <input aria-label="Berlaku sampai" className="cm-fi" type="date" value={p.certForm.until} onChange={(e) => p.setCertForm({ ...p.certForm!, until: e.target.value })} />
              <div className="cm-row">
                <button type="submit" className="cm-btn cm-btn--primary cm-btn--sm" disabled={!p.certForm.name.trim()}>
                  Simpan
                </button>
                <button type="button" className="cm-btn cm-btn--plain cm-btn--sm" onClick={() => p.setCertForm(null)}>
                  Batal
                </button>
              </div>
            </form>
          )}
          {sel.certifications.length === 0 && !p.certForm && <span className="cm-muted">Belum ada sertifikat.</span>}
          {sel.certifications.map((ct) => {
            const [label, bg, fg] = CERT_LOOK[certState(ct.valid_until)]
            return (
              <div key={ct.id} className="cm-cert">
                <div className="cm-cert__text">
                  <div className="cm-cert__name">{ct.name}</div>
                  <div className="cm-mono cm-cert__until">BERLAKU S/D {monthYear(ct.valid_until)}</div>
                </div>
                <span className="cm-mono cm-tag" style={{ background: bg, color: fg }}>
                  {label}
                </span>
                {p.canUpdate && (
                  <button type="button" className="cm-x" aria-label={`Hapus sertifikat ${ct.name}`} onClick={() => p.onRemoveCert(ct.id)}>
                    ✕
                  </button>
                )}
              </div>
            )
          })}
        </section>
        <section className="cm-sec">
          <h3 className="cm-mono cm-h">KINERJA 3 BULAN TERAKHIR</h3>
          {['Kehadiran atlet di kelasnya', 'Atlet naik level', 'Kelengkapan penilaian materi'].map((label) => (
            <div key={label} className="cm-perf">
              <div className="cm-perf__line">
                <span>{label}</span>
                <span className="cm-mono">—</span>
              </div>
              <div className="cm-perf__track" />
            </div>
          ))}
          <span className="cm-muted">Belum ada data. Terisi setelah modul Anggota dan Sesi latihan berjalan.</span>
        </section>
      </div>

      <section className="cm-public">
        <div className="cm-public__text">
          <div className="cm-public__title">Tampilkan di landing page</div>
          <div className="cm-muted">Foto, nama, peran, spesialisasi, dan bio muncul di bagian Pelatih.</div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={sel.is_public}
          aria-label="Tampilkan di landing page"
          className="cm-switch"
          disabled={!p.canUpdate || p.busy}
          style={{ background: sel.is_public ? ACCENT : '#dcdddd', justifyContent: sel.is_public ? 'flex-end' : 'flex-start' }}
          onClick={p.onTogglePublic}
        >
          <span />
        </button>
        <div className="cm-order">
          <span className="cm-muted">Urutan tampil</span>
          <button type="button" className="cm-step" aria-label="Naikkan urutan tampil" disabled={!p.canUpdate || !rank || rank <= 1 || p.busy} onClick={() => p.onMove(-1)}>
            ↑
          </button>
          <span className="cm-mono cm-order__n">{rank ?? '—'}</span>
          <button type="button" className="cm-step" aria-label="Turunkan urutan tampil" disabled={!p.canUpdate || !rank || rank >= order.length || p.busy} onClick={() => p.onMove(1)}>
            ↓
          </button>
        </div>
      </section>
    </>
  )
}
