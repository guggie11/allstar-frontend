import { useRef, useState, type FormEvent } from 'react'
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
import {
  type Staff,
  type StaffJob,
  type StaffStatus,
  useAddStaffDocument,
  useCreateStaff,
  useDeleteStaff,
  useRemoveStaffDocument,
  useStaffList,
  useUpdateStaff,
} from '@/features/staff/queries'
import { classLevels, disciplines as disciplineApi, programs as programApi, venues as venueApi } from '@/features/training/queries'
import { formatPhoneDisplay } from '@/features/family/model'
import { apiMessage } from '@/pages/curriculum/model'
import { ContractCard } from './ContractCard'
import {
  CERT_LOOK,
  DAYS,
  JOB_LABEL,
  JOBS,
  POSITION_LABEL,
  POSITION_LOOK,
  STAFF_TAG,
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
type Filter = 'all' | 'coach' | 'staff'
const FILTERS: [Filter, string][] = [
  ['all', 'Semua'],
  ['coach', 'Coach'],
  ['staff', 'Pegawai'],
]

type Group = 'coach' | 'staff'

interface FormState {
  id: string | null
  group: Group
  name: string
  email: string
  role: string // position (coach) or job (staff)
  spec: string // specialization / duties
  phone: string
  extra: string // experience / work_hours
  status: string
  bio: string
  note: string
  accountEmail: string
  initialAccountEmail: string
}
const emptyForm = (group: Group): FormState => ({
  id: null,
  group,
  name: '',
  email: '',
  role: group === 'coach' ? 'coach' : 'admin_ops',
  spec: '',
  phone: '',
  extra: '',
  status: 'active',
  bio: '',
  note: '',
  accountEmail: '',
  initialAccountEmail: '',
})
const orNull = (s: string) => (s.trim() ? s.trim() : null)
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

interface FieldError {
  name?: string
  spec?: string
  phone?: string
  extra?: string
  note?: string
  accountEmail?: string
}

export function CoachesPage() {
  const canCreate = usePermission('training.create')
  const canUpdate = usePermission('training.update')
  const canDelete = usePermission('training.delete')
  const { data: coaches = [], isLoading: loadingCoaches } = useCoachProfiles()
  const { data: staff = [], isLoading: loadingStaff } = useStaffList()
  const { data: levels = [] } = classLevels.useList()
  const { data: programs = [] } = programApi.useList()
  const { data: discs = [] } = disciplineApi.useList()
  const { data: venues = [] } = venueApi.useList()
  const createCoach = useCreateCoach()
  const updateCoach = useUpdateCoach()
  const removeCoach = useDeleteCoach()
  const addCert = useAddCertification()
  const removeCert = useRemoveCertification()
  const setOrder = useSetPublicOrder()
  const createStaff = useCreateStaff()
  const updateStaff = useUpdateStaff()
  const removeStaff = useDeleteStaff()
  const addDoc = useAddStaffDocument()
  const removeDoc = useRemoveStaffDocument()

  const [filter, setFilter] = useState<Filter>('all')
  const [picked, setPicked] = useState<string | null>(null)
  // Hidden at once after a delete, before the list refetches.
  const [gone, setGone] = useState<string[]>([])
  const [form, setForm] = useState<FormState | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldError>({})
  const [confirming, setConfirming] = useState(false)
  const [docForm, setDocForm] = useState<{ name: string; until: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [invite, setInvite] = useState<{ name: string; sent: boolean; link: string | null } | null>(null)

  const nameRef = useRef<HTMLInputElement>(null)
  const specRef = useRef<HTMLInputElement>(null)
  const phoneRef = useRef<HTMLInputElement>(null)
  const extraRef = useRef<HTMLInputElement>(null)
  const noteRef = useRef<HTMLTextAreaElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)

  const ladder = [...levels].sort((a, b) => a.order_index - b.order_index)
  const load = (c: CoachProfile) => weekLoad(c, programs, ladder, venues)
  const kpi = kpis(coaches, staff, ladder, load)
  const levelName = new Map(ladder.map((l) => [l.id, l.name]))
  const presentCoaches = coaches.filter((c) => !gone.includes(c.id))
  const presentStaff = staff.filter((s) => !gone.includes(s.id))

  type Row = { id: string; group: Group; name: string; status: string }
  const rows: Row[] = [
    ...presentCoaches.map((c) => ({ id: c.id, group: 'coach' as const, name: c.name, status: c.status })),
    ...presentStaff.map((s) => ({ id: s.id, group: 'staff' as const, name: s.name, status: s.status })),
  ]
  const shownRows = rows.filter((r) => filter === 'all' || r.group === filter)
  const pickedRow = rows.find((r) => r.id === picked)
  const selRow = pickedRow ?? shownRows[0] ?? rows[0]
  const selCoach = selRow?.group === 'coach' ? presentCoaches.find((c) => c.id === selRow.id) : undefined
  const selStaff = selRow?.group === 'staff' ? presentStaff.find((s) => s.id === selRow.id) : undefined

  const run = async (fn: () => Promise<unknown>) => {
    setError(null)
    try {
      await fn()
    } catch (err) {
      setError(apiMessage(err, 'Gagal menyimpan.'))
    }
  }
  const patchCoach = (body: Parameters<typeof updateCoach.mutateAsync>[0]) => run(() => updateCoach.mutateAsync(body))
  const patchStaff = (body: Parameters<typeof updateStaff.mutateAsync>[0]) => run(() => updateStaff.mutateAsync(body))
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

  const selectPerson = (id: string) => {
    setPicked(id)
    setForm(null)
    setFieldErrors({})
    setConfirming(false)
    setDocForm(null)
    setInvite(null)
  }

  const startAdd = () => {
    setConfirming(false)
    setInvite(null)
    setFieldErrors({})
    setForm(emptyForm(filter === 'staff' ? 'staff' : 'coach'))
  }

  const startEdit = () => {
    setConfirming(false)
    setInvite(null)
    setFieldErrors({})
    if (selCoach) {
      setForm({
        id: selCoach.id, group: 'coach', name: selCoach.name, email: selCoach.email, role: selCoach.position,
        spec: selCoach.specialization ?? '', phone: selCoach.phone ?? '', extra: selCoach.experience ?? '',
        status: selCoach.status, bio: selCoach.bio ?? '', note: selCoach.note ?? '', accountEmail: '', initialAccountEmail: '',
      })
    } else if (selStaff) {
      const accountEmail = selStaff.account?.email ?? ''
      setForm({
        id: selStaff.id, group: 'staff', name: selStaff.name, email: '', role: selStaff.job,
        spec: selStaff.duties ?? '', phone: selStaff.phone ?? '', extra: selStaff.work_hours ?? '',
        status: selStaff.status, bio: '', note: selStaff.note ?? '', accountEmail, initialAccountEmail: accountEmail,
      })
    }
  }

  const validate = (f: FormState): FieldError => {
    const errs: FieldError = {}
    if (!f.name.trim()) errs.name = 'Nama wajib diisi'
    else if (f.name.trim().length > 100) errs.name = 'Nama maksimal 100 karakter'
    if (f.group === 'staff') {
      if (f.spec.length > 200) errs.spec = 'Tugas maksimal 200 karakter'
      if (f.extra.length > 100) errs.extra = 'Jam kerja maksimal 100 karakter'
    }
    if (f.phone.length > 30) errs.phone = 'No. handphone maksimal 30 karakter'
    if (f.note.length > 500) errs.note = 'Catatan maksimal 500 karakter'
    if (f.group === 'staff' && f.accountEmail.trim() && !EMAIL_RE.test(f.accountEmail.trim())) errs.accountEmail = 'Format email tidak valid'
    return errs
  }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!form) return
    if (!form.id && form.group === 'coach' && !form.email.trim()) {
      setError('Email wajib diisi: undangan login dikirim ke sana')
      emailRef.current?.focus()
      return
    }
    const errs = validate(form)
    setFieldErrors(errs)
    if (errs.name) return nameRef.current?.focus()
    if (errs.spec) return specRef.current?.focus()
    if (errs.phone) return phoneRef.current?.focus()
    if (errs.extra) return extraRef.current?.focus()
    if (errs.note) return noteRef.current?.focus()
    if (errs.accountEmail) return emailRef.current?.focus()

    if (form.group === 'coach') {
      const body = {
        name: form.name.trim(),
        position: form.role as CoachPosition,
        status: form.status as CoachStatus,
        specialization: orNull(form.spec),
        phone: orNull(form.phone),
        experience: orNull(form.extra),
        bio: orNull(form.bio),
        note: orNull(form.note),
      }
      await run(async () => {
        if (form.id) {
          await updateCoach.mutateAsync({ id: form.id, ...body })
        } else {
          const made = await createCoach.mutateAsync({ ...body, email: form.email.trim() })
          setPicked(made.coach.id)
          setFilter('all')
          setInvite({ name: made.coach.name, sent: made.invite_sent, link: made.invite_link })
        }
        setForm(null)
      })
    } else {
      const body = {
        name: form.name.trim(),
        job: form.role as StaffJob,
        status: form.status as StaffStatus,
        duties: orNull(form.spec),
        phone: orNull(form.phone),
        work_hours: orNull(form.extra),
        note: orNull(form.note),
        // Only send account_email when the user actually touched it: on
        // edit, unconditionally resending the current value re-validates a
        // link that may have gone stale (e.g. the account was soft-deleted
        // since), turning an unrelated field edit into a 422 ACCOUNT_NOT_FOUND.
        ...(form.id
          ? form.accountEmail.trim() !== form.initialAccountEmail.trim()
            ? { account_email: form.accountEmail.trim() }
            : {}
          : form.accountEmail.trim()
            ? { account_email: form.accountEmail.trim() }
            : {}),
      }
      await run(async () => {
        if (form.id) {
          const saved = await updateStaff.mutateAsync({ id: form.id, ...body })
          if (saved.invite_sent != null) {
            setInvite({ name: saved.name, sent: saved.invite_sent, link: saved.invite_link ?? null })
          }
        } else {
          const made = await createStaff.mutateAsync(body)
          setPicked(made.id)
          setFilter('all')
          if (made.invite_sent != null) {
            setInvite({ name: made.name, sent: made.invite_sent, link: made.invite_link ?? null })
          }
        }
        setForm(null)
      })
    }
  }

  const busy =
    updateCoach.isPending || createCoach.isPending || removeCoach.isPending || setOrder.isPending ||
    updateStaff.isPending || createStaff.isPending || removeStaff.isPending

  return (
    <div className="cm-page">
      <header className="cm-head">
        <div className="cm-head__text">
          <span className="cm-mono cm-eyebrow">PROFIL · PENUGASAN · DOKUMEN</span>
          <h1 className="cm-h1">Coach &amp; pegawai</h1>
        </div>
        {canCreate && (
          <button type="button" className="cm-cta" onClick={startAdd}>
            Tambah orang <span aria-hidden="true">＋</span>
          </button>
        )}
      </header>

      <section aria-label="Ringkasan" className="cm-kpis">
        <div className="cm-kpi">
          <span className="cm-kpi__label">Coach aktif</span>
          <span className="cm-kpi__value">{kpi.active}</span>
          <span className="cm-mono cm-kpi__note">
            {kpi.heads} HEAD COACH · {kpi.assistants} ASISTEN
          </span>
        </div>
        <div className="cm-kpi">
          <span className="cm-kpi__label">Pegawai</span>
          <span className="cm-kpi__value">{kpi.staffCount}</span>
          <span className="cm-mono cm-kpi__note">{kpi.staffNoAccount} TANPA AKUN APLIKASI</span>
        </div>
        <div className="cm-kpi">
          <span className="cm-kpi__label">Jam melatih / minggu</span>
          <span className="cm-kpi__value">{kpi.hours} j</span>
          <span className="cm-mono cm-kpi__note">{kpi.ratio}</span>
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
          <span className="cm-kpi__label">Perlu diperpanjang</span>
          <div className="cm-kpi__row">
            <span className="cm-kpi__value">{kpi.expiring.length}</span>
            <span className="cm-kpi__flag" style={{ color: '#96731a' }}>
              ≤ 90 hari
            </span>
          </div>
          <span className="cm-mono cm-kpi__note">{kpi.expiring.length ? kpi.expiring.join(', ').toUpperCase() : 'TIDAK ADA'}</span>
        </div>
      </section>

      <div className="cm-body">
        <section aria-label="Daftar coach dan pegawai" className="cm-list">
          <div role="group" aria-label="Saring daftar" className="cm-seg">
            {FILTERS.map(([key, label]) => {
              const count = key === 'all' ? rows.length : key === 'coach' ? presentCoaches.length : presentStaff.length
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={filter === key}
                  className="cm-seg__item"
                  style={{ background: filter === key ? '#1b1c1e' : 'transparent', color: filter === key ? '#fff' : '#4a4c4e' }}
                  onClick={() => setFilter(key)}
                >
                  {label} <span className="cm-mono" style={{ fontSize: 10, opacity: 0.7 }}>{count}</span>
                </button>
              )
            })}
          </div>
          {(loadingCoaches || loadingStaff) && <p className="cm-muted">Memuat…</p>}
          {!loadingCoaches && !loadingStaff && shownRows.length === 0 && <p className="cm-muted">Belum ada orang di sini.</p>}
          {shownRows.map((r) => {
            const on = r.id === selRow?.id
            const c = r.group === 'coach' ? presentCoaches.find((x) => x.id === r.id) : undefined
            const s = r.group === 'staff' ? presentStaff.find((x) => x.id === r.id) : undefined
            const [rBg, rFg] = c ? POSITION_LOOK[c.position] : STAFF_TAG
            const [sBg, sFg] = STATUS_LOOK[r.status as CoachStatus]
            const roleLabel = c ? POSITION_LABEL[c.position] : s ? JOB_LABEL[s.job] : ''
            const sub = c
              ? c.level_ids.length
                ? c.level_ids.map((id) => levelName.get(id)).join(', ')
                : c.position === 'assistant' && c.assisted_level_ids.length
                  ? `Mendampingi ${c.assisted_level_ids.map((id) => levelName.get(id)).join(', ')}`
                  : 'Belum pegang level'
              : s?.duties || '—'
            const deletedAccount = c ? c.account_deleted : (s?.account?.deleted ?? false)
            return (
              <button
                key={r.id}
                type="button"
                aria-pressed={on}
                className="cm-item"
                style={{ borderColor: on ? ACCENT : 'transparent', opacity: r.status === 'inactive' ? 0.6 : 1 }}
                onClick={() => selectPerson(r.id)}
              >
                <span className="cm-av" style={{ background: on ? '#1b1c1e' : '#f4f4f4', color: on ? '#fff' : '#4a4c4e' }}>
                  {initials(r.name)}
                </span>
                <span className="cm-item__text">
                  <span className="cm-item__line">
                    <span className="cm-item__name">{r.name}</span>
                    <span className="cm-mono cm-tag" style={{ background: rBg, color: rFg }}>
                      {roleLabel.toUpperCase()}
                    </span>
                  </span>
                  <span className="cm-item__sub">{sub}</span>
                </span>
                <span className="cm-item__side">
                  <span className="cm-mono cm-tag" style={{ background: sBg, color: sFg }}>
                    {STATUS_LABEL[r.status as CoachStatus].toUpperCase()}
                  </span>
                  {deletedAccount && (
                    <span className="cm-mono cm-tag" style={{ background: '#e9eaea', color: '#6c6e70' }}>
                      AKUN DIHAPUS
                    </span>
                  )}
                  {c && <span className="cm-mono cm-item__hours">{load(c).total} J/MGG</span>}
                </span>
              </button>
            )
          })}
        </section>

        <article className="cm-card" aria-label={form ? (form.id ? 'Ubah profil' : 'Orang baru') : selRow?.name}>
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
            <PersonForm
              form={form}
              setForm={setForm}
              fieldErrors={fieldErrors}
              busy={busy}
              refs={{ nameRef, specRef, phoneRef, extraRef, noteRef, emailRef }}
              onSubmit={save}
              onCancel={() => setForm(null)}
            />
          ) : !selRow ? (
            <div className="cm-empty">
              <h2>Belum ada orang</h2>
              <p className="cm-muted">Tambah coach atau pegawai pertama.</p>
            </div>
          ) : selCoach ? (
            <CoachDetail
              key={selCoach.id}
              sel={selCoach}
              coaches={presentCoaches}
              levels={ladder}
              disciplines={discs.filter((d) => d.is_active || selCoach.discipline_ids.includes(d.id))}
              programs={programs.filter((p) => p.is_active || selCoach.program_ids.includes(p.id))}
              load={load(selCoach)}
              canUpdate={canUpdate}
              canDelete={canDelete}
              busy={busy}
              confirming={confirming}
              setConfirming={setConfirming}
              onEdit={startEdit}
              onToggleLevel={(id) => patchCoach({ id: selCoach.id, level_ids: toggle(selCoach.level_ids, id) })}
              onToggleAssisted={(id) => patchCoach({ id: selCoach.id, assisted_level_ids: toggle(selCoach.assisted_level_ids, id) })}
              onToggleDiscipline={(id) => patchCoach({ id: selCoach.id, discipline_ids: toggle(selCoach.discipline_ids, id) })}
              onToggleProgram={(id) => patchCoach({ id: selCoach.id, program_ids: toggle(selCoach.program_ids, id) })}
              onToggleStatus={() => {
                setConfirming(false)
                void patchCoach({ id: selCoach.id, status: selCoach.status === 'inactive' ? 'active' : 'inactive' })
              }}
              onDelete={() =>
                run(async () => {
                  await removeCoach.mutateAsync(selCoach.id)
                  setGone((g) => [...g, selCoach.id])
                  setConfirming(false)
                  setPicked(null)
                })
              }
              onTogglePublic={() => patchCoach({ id: selCoach.id, is_public: !selCoach.is_public })}
              onMove={(dir) => {
                const ids = moved(presentCoaches, selCoach.id, dir)
                if (ids) void run(() => setOrder.mutateAsync(ids))
              }}
              docForm={docForm}
              setDocForm={setDocForm}
              onAddDoc={(name, until) =>
                run(async () => {
                  await addCert.mutateAsync({ id: selCoach.id, name, valid_until: until || null })
                  setDocForm(null)
                })
              }
              onRemoveDoc={(certId) => run(() => removeCert.mutateAsync({ id: selCoach.id, certId }))}
            />
          ) : selStaff ? (
            <StaffDetail
              key={selStaff.id}
              sel={selStaff}
              canUpdate={canUpdate}
              canDelete={canDelete}
              busy={busy}
              confirming={confirming}
              setConfirming={setConfirming}
              onEdit={startEdit}
              onToggleStatus={() => {
                setConfirming(false)
                void patchStaff({ id: selStaff.id, status: selStaff.status === 'inactive' ? 'active' : 'inactive' })
              }}
              onDelete={() =>
                run(async () => {
                  await removeStaff.mutateAsync(selStaff.id)
                  setGone((g) => [...g, selStaff.id])
                  setConfirming(false)
                  setPicked(null)
                })
              }
              docForm={docForm}
              setDocForm={setDocForm}
              onAddDoc={(name, until) =>
                run(async () => {
                  await addDoc.mutateAsync({ id: selStaff.id, name, valid_until: until || null })
                  setDocForm(null)
                })
              }
              onRemoveDoc={(docId) => run(() => removeDoc.mutateAsync({ id: selStaff.id, docId }))}
            />
          ) : null}
        </article>
      </div>
    </div>
  )
}

// ── Shared bits ──────────────────────────────────────────────────────────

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

/** Kontrak & honor and Kinerja: not built yet (scope A). A static placeholder only. */
function PlaceholderCard({ title, text }: { title: string; text: string }) {
  return (
    <section className="cm-placeholder">
      <h3 className="cm-placeholder__title">{title}</h3>
      <p className="cm-muted">{text}</p>
    </section>
  )
}

function AccountCard({
  bg, fg, icon, title, text, link,
}: { bg: string; fg: string; icon: string; title: string; text: string; link: boolean }) {
  return (
    <section className="cm-acc">
      <span className="cm-acc__icon" style={{ background: bg, color: fg }}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d={icon} />
        </svg>
      </span>
      <div className="cm-acc__text">
        <div className="cm-acc__title">{title}</div>
        <div className="cm-muted">{text}</div>
      </div>
      {link && (
        <a href="/users" className="cm-acc__link">
          Atur di Pengguna &amp; akses ↗
        </a>
      )}
    </section>
  )
}

function DeleteBox({
  blocked, name, blockedNames, nonBlockedText, busy, canDelete, onDelete, onToggleStatus, onClose, statusBtn,
}: {
  blocked: boolean
  name: string
  blockedNames: string
  nonBlockedText: string
  busy: boolean
  canDelete: boolean
  onDelete: () => void
  onToggleStatus: () => void
  onClose: () => void
  statusBtn: string
}) {
  return (
    <div role="alert" className="cm-confirm" style={{ background: blocked ? '#fbf3dd' : '#fdece8', color: blocked ? '#96731a' : '#c0402a' }}>
      {blocked
        ? `${name} masih memegang ${blockedNames}. Pindahkan level ke coach lain dulu, atau nonaktifkan saja supaya riwayat penilaiannya tetap tersimpan.`
        : nonBlockedText}
      <div className="cm-row">
        {!blocked && canDelete && (
          <button type="button" className="cm-btn cm-btn--danger" onClick={onDelete} disabled={busy}>
            Ya, hapus
          </button>
        )}
        <button type="button" className="cm-btn" onClick={onToggleStatus} disabled={busy}>
          {statusBtn}
        </button>
        <button type="button" className="cm-btn cm-btn--plain" onClick={onClose}>
          Tutup
        </button>
      </div>
    </div>
  )
}

function DocList({
  title, docs, canUpdate, docForm, setDocForm, onAdd, onRemove,
}: {
  title: string
  docs: { id: string; name: string; valid_until: string | null }[]
  canUpdate: boolean
  docForm: { name: string; until: string } | null
  setDocForm: (v: { name: string; until: string } | null) => void
  onAdd: (name: string, until: string) => void
  onRemove: (id: string) => void
}) {
  return (
    <section className="cm-sec">
      <div className="cm-sec__head">
        <h3 className="cm-mono cm-h">{title}</h3>
        {canUpdate && !docForm && (
          <button type="button" className="cm-btn cm-btn--sm" onClick={() => setDocForm({ name: '', until: '' })}>
            + Tambah
          </button>
        )}
      </div>
      {docForm && (
        <form
          className="cm-cert cm-cert--form"
          onSubmit={(e) => {
            e.preventDefault()
            if (docForm.name.trim()) onAdd(docForm.name.trim(), docForm.until)
          }}
        >
          <input aria-label="Nama dokumen" className="cm-fi" placeholder="Nama dokumen" value={docForm.name} onChange={(e) => setDocForm({ ...docForm, name: e.target.value })} />
          <input aria-label="Berlaku sampai" className="cm-fi" type="date" value={docForm.until} onChange={(e) => setDocForm({ ...docForm, until: e.target.value })} />
          <div className="cm-row">
            <button type="submit" className="cm-btn cm-btn--primary cm-btn--sm" disabled={!docForm.name.trim()}>
              Simpan
            </button>
            <button type="button" className="cm-btn cm-btn--plain cm-btn--sm" onClick={() => setDocForm(null)}>
              Batal
            </button>
          </div>
        </form>
      )}
      {docs.length === 0 && !docForm && <span className="cm-muted">Belum ada dokumen.</span>}
      {docs.map((d) => {
        const [label, bg, fg] = CERT_LOOK[certState(d.valid_until)]
        return (
          <div key={d.id} className="cm-cert">
            <div className="cm-cert__text">
              <div className="cm-cert__name">{d.name}</div>
              <div className="cm-mono cm-cert__until">BERLAKU S/D {monthYear(d.valid_until)}</div>
            </div>
            <span className="cm-mono cm-tag" style={{ background: bg, color: fg }}>
              {label}
            </span>
            {canUpdate && (
              <button type="button" className="cm-x" aria-label={`Hapus ${d.name}`} onClick={() => onRemove(d.id)}>
                ✕
              </button>
            )}
          </div>
        )
      })}
    </section>
  )
}

// ── Form ─────────────────────────────────────────────────────────────────

function PersonForm({
  form, setForm, fieldErrors, busy, refs, onSubmit, onCancel,
}: {
  form: FormState
  setForm: (f: FormState) => void
  fieldErrors: FieldError
  busy: boolean
  refs: {
    nameRef: React.RefObject<HTMLInputElement | null>
    specRef: React.RefObject<HTMLInputElement | null>
    phoneRef: React.RefObject<HTMLInputElement | null>
    extraRef: React.RefObject<HTMLInputElement | null>
    noteRef: React.RefObject<HTMLTextAreaElement | null>
    emailRef: React.RefObject<HTMLInputElement | null>
  }
  onSubmit: (e: FormEvent) => void
  onCancel: () => void
}) {
  const isCoach = form.group === 'coach'
  const roleLabel = isCoach ? 'Peran' : 'Jabatan'
  const specLabel = isCoach ? 'Spesialisasi' : 'Tugas'
  const specHint = isCoach ? 'mis. Speed Slalom & teknik dasar' : 'mis. konten Instagram & dokumentasi event'
  const extraLabel = isCoach ? 'Pengalaman' : 'Jam kerja'
  const extraHint = isCoach ? 'mis. 6 tahun melatih' : 'mis. Sen–Sab · 09.00–17.00'

  return (
    <form className="cm-form" onSubmit={onSubmit} aria-label={form.id ? 'Ubah profil' : 'Orang baru'} noValidate>
      <h2 className="cm-form__title">{form.id ? (isCoach ? 'Ubah profil coach' : 'Ubah data pegawai') : 'Orang baru'}</h2>
      <div className="cm-form__grid">
        {!form.id && (
          <label className="cm-lb">
            Kelompok
            <select
              className="cm-fi"
              value={form.group}
              onChange={(e) => {
                const group = e.target.value as Group
                setForm(emptyForm(group))
              }}
            >
              <option value="coach">Coach</option>
              <option value="staff">Pegawai</option>
            </select>
          </label>
        )}
        <label className="cm-lb">
          Nama lengkap
          <input
            ref={refs.nameRef}
            className="cm-fi"
            value={form.name}
            placeholder="Nama lengkap"
            aria-invalid={!!fieldErrors.name}
            aria-describedby={fieldErrors.name ? 'cm-err-name' : undefined}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          {fieldErrors.name && <span id="cm-err-name" className="cm-err">{fieldErrors.name}</span>}
        </label>
        {!form.id && isCoach && (
          <label className="cm-lb">
            Email (untuk login)
            <input ref={refs.emailRef} className="cm-fi" type="email" value={form.email} placeholder="nama@email.com" onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </label>
        )}
        <label className="cm-lb">
          {roleLabel}
          <select className="cm-fi" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            {isCoach
              ? (Object.keys(POSITION_LABEL) as CoachPosition[]).map((p) => (
                  <option key={p} value={p}>
                    {POSITION_LABEL[p]}
                  </option>
                ))
              : JOBS.map((j) => (
                  <option key={j} value={j}>
                    {JOB_LABEL[j]}
                  </option>
                ))}
          </select>
        </label>
        <label className="cm-lb">
          {specLabel}
          <input
            ref={refs.specRef}
            className="cm-fi"
            value={form.spec}
            placeholder={specHint}
            aria-invalid={!!fieldErrors.spec}
            aria-describedby={fieldErrors.spec ? 'cm-err-spec' : undefined}
            onChange={(e) => setForm({ ...form, spec: e.target.value })}
          />
          {fieldErrors.spec && <span id="cm-err-spec" className="cm-err">{fieldErrors.spec}</span>}
        </label>
        <label className="cm-lb">
          No. handphone
          <input
            ref={refs.phoneRef}
            className="cm-fi"
            value={form.phone}
            placeholder="08xx-xxxx-xxxx"
            aria-invalid={!!fieldErrors.phone}
            aria-describedby={fieldErrors.phone ? 'cm-err-phone' : undefined}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
          {fieldErrors.phone && <span id="cm-err-phone" className="cm-err">{fieldErrors.phone}</span>}
        </label>
        <label className="cm-lb">
          {extraLabel}
          <input
            ref={refs.extraRef}
            className="cm-fi"
            value={form.extra}
            placeholder={extraHint}
            aria-invalid={!!fieldErrors.extra}
            aria-describedby={fieldErrors.extra ? 'cm-err-extra' : undefined}
            onChange={(e) => setForm({ ...form, extra: e.target.value })}
          />
          {fieldErrors.extra && <span id="cm-err-extra" className="cm-err">{fieldErrors.extra}</span>}
        </label>
        <label className="cm-lb">
          Status
          <select className="cm-fi" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            <option value="active">Aktif</option>
            <option value="leave">Cuti</option>
            <option value="inactive">Nonaktif</option>
          </select>
        </label>
      </div>
      {isCoach ? (
        <label className="cm-lb">
          Bio singkat (tampil di landing page)
          <textarea className="cm-fi cm-fi--area" rows={3} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
        </label>
      ) : (
        <>
          <span className="cm-muted">
            Isi email bila pegawai perlu masuk aplikasi. Jika belum punya akun, akun dibuat dan undangan dikirim ke
            email ini. Kontrak dan gaji diatur nanti di Honor &amp; gaji.
          </span>
          <label className="cm-lb">
            Email akun (opsional)
            <input
              ref={refs.emailRef}
              className="cm-fi"
              type="email"
              value={form.accountEmail}
              placeholder="email akun yang sudah ada"
              aria-invalid={!!fieldErrors.accountEmail}
              aria-describedby={fieldErrors.accountEmail ? 'cm-err-email' : undefined}
              onChange={(e) => setForm({ ...form, accountEmail: e.target.value })}
            />
            {fieldErrors.accountEmail && <span id="cm-err-email" className="cm-err">{fieldErrors.accountEmail}</span>}
          </label>
        </>
      )}
      <label className="cm-lb">
        Catatan
        <textarea
          ref={refs.noteRef}
          className="cm-fi cm-fi--area"
          rows={3}
          maxLength={500}
          value={form.note}
          aria-invalid={!!fieldErrors.note}
          aria-describedby={fieldErrors.note ? 'cm-err-note' : undefined}
          onChange={(e) => setForm({ ...form, note: e.target.value })}
        />
        {fieldErrors.note && <span id="cm-err-note" className="cm-err">{fieldErrors.note}</span>}
      </label>
      {!form.id && isCoach && (
        <span className="cm-muted">Coach baru menerima undangan login lewat email. Peran Head Coach bisa mengelola pelatihan dan coach.</span>
      )}
      <div className="cm-row">
        <button type="submit" className="cm-btn cm-btn--primary" disabled={busy}>
          Simpan
        </button>
        <button type="button" className="cm-btn cm-btn--plain" onClick={onCancel}>
          Batal
        </button>
      </div>
    </form>
  )
}

// ── Coach detail ─────────────────────────────────────────────────────────

interface CoachDetailProps {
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
  onToggleAssisted: (id: string) => void
  onToggleDiscipline: (id: string) => void
  onToggleProgram: (id: string) => void
  onToggleStatus: () => void
  onDelete: () => void
  onTogglePublic: () => void
  onMove: (dir: -1 | 1) => void
  docForm: { name: string; until: string } | null
  setDocForm: (v: { name: string; until: string } | null) => void
  onAddDoc: (name: string, until: string) => void
  onRemoveDoc: (id: string) => void
}

function CoachDetail(p: CoachDetailProps) {
  const { sel } = p
  const [rBg, rFg] = POSITION_LOOK[sel.position]
  const [sBg, sFg] = STATUS_LOOK[sel.status]
  const levelName = new Map(p.levels.map((l) => [l.id, l.name]))
  const ownerOf = (levelId: string) => p.coaches.find((c) => c.id !== sel.id && c.level_ids.includes(levelId))
  const led = sel.level_ids.map((id) => levelName.get(id)).join(', ')
  const blocked = sel.level_ids.length > 0
  const order = publicOrder(p.coaches)
  const rank = sel.is_public ? order.findIndex((c) => c.id === sel.id) + 1 : null
  const metaParts = [sel.phone ? formatPhoneDisplay(sel.phone) : null, sel.joined_year ? `BERGABUNG ${sel.joined_year}` : null, sel.experience?.toUpperCase()].filter(Boolean)
  // Akun yang sudah dihapus tidak lagi "menunggu diterima": AKUN DIHAPUS saja yang tampil.
  const meta = metaParts.join(' · ') + (sel.account_status === 'pending' && !sel.account_deleted && metaParts.length ? ' · undangan belum diterima' : '')
  const max = Math.max(4, ...p.load.hours)
  const asst = sel.position === 'assistant'

  const accLook = sel.account_deleted
    ? {
        bg: '#e9eaea', fg: '#6c6e70',
        icon: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM4 4l16 16',
        title: 'Akun sudah dihapus',
        text: 'Akun login orang ini sudah dihapus di Pengguna & akses. Data di halaman ini tetap tersimpan.',
      }
    : {
        bg: '#e8f4ed', fg: '#1f7d52',
        icon: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM9 12l2 2 4-4',
        title: `Akun aplikasi: ${sel.position === 'head_coach' ? 'Head coach' : sel.position === 'assistant' ? 'Asisten' : 'Coach'}`,
        text: 'Login untuk absensi, penilaian, kurikulum, dan melihat slip honor sendiri.',
      }

  return (
    <>
      <div className="cm-profile">
        <div className="cm-photo">{sel.avatar ? <img src={sel.avatar} alt="" /> : initials(sel.name)}</div>
        <div className="cm-profile__text">
          <div className="cm-profile__line">
            <h2 className="cm-profile__name">{sel.name}</h2>
            <span className="cm-mono cm-tag cm-tag--lg" style={{ background: rBg, color: rFg }}>
              {POSITION_LABEL[sel.position].toUpperCase()}
            </span>
            <span className="cm-mono cm-tag cm-tag--lg" style={{ background: sBg, color: sFg }}>
              {STATUS_LABEL[sel.status].toUpperCase()}
            </span>
            {sel.account_deleted && (
              <span className="cm-mono cm-tag cm-tag--lg" style={{ background: '#e9eaea', color: '#6c6e70' }}>
                AKUN DIHAPUS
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
              <button type="button" className="cm-icon-btn" aria-label="Hapus atau nonaktifkan" onClick={() => p.setConfirming(true)}>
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
        <DeleteBox
          blocked={blocked}
          name={sel.name}
          blockedNames={led}
          nonBlockedText={`Hapus profil coach ${sel.name}? Akunnya tetap ada, hanya tidak lagi menjadi coach.`}
          busy={p.busy}
          canDelete={p.canDelete}
          onDelete={p.onDelete}
          onToggleStatus={p.onToggleStatus}
          onClose={() => p.setConfirming(false)}
          statusBtn={sel.status === 'inactive' ? 'Aktifkan lagi' : 'Nonaktifkan'}
        />
      )}

      <div className="cm-two">
        <section className="cm-sec">
          <h3 className="cm-mono cm-h">{asst ? 'LEVEL YANG DIDAMPINGI' : 'LEVEL YANG DIPEGANG'}</h3>
          <div className="cm-chips">
            {p.levels
              .filter((l) => l.is_active || sel.level_ids.includes(l.id) || sel.assisted_level_ids.includes(l.id))
              .map((l) => {
                if (asst) {
                  const on = sel.assisted_level_ids.includes(l.id)
                  return <Chip key={l.id} on={on} label={l.name} disabled={!p.canUpdate || p.busy} onClick={() => p.onToggleAssisted(l.id)} />
                }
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
          <span className="cm-muted">
            {asst
              ? 'Asisten mendampingi coach utama; tidak menggeser pemegang level.'
              : 'Satu level satu coach utama. Memilih level yang sudah dipegang coach lain akan memindahkannya.'}
          </span>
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
                  : sel.level_ids.length || sel.assisted_level_ids.length
                    ? 'Belum ada program yang bertemu dengan levelnya'
                    : 'Belum pegang level'}
              </span>
            </div>
          )}
        </div>
      </section>

      <ContractCard personType="coach" personId={sel.id} isCoach isHeadCoach={sel.position === 'head_coach'} selfUserId={sel.user_id} />

      <div className="cm-two">
        <DocList
          title="SERTIFIKASI"
          docs={sel.certifications}
          canUpdate={p.canUpdate}
          docForm={p.docForm}
          setDocForm={p.setDocForm}
          onAdd={p.onAddDoc}
          onRemove={p.onRemoveDoc}
        />
        <PlaceholderCard title="Kinerja 3 bulan terakhir" text="Muncul setelah absensi & penilaian berjalan." />
      </div>

      <AccountCard {...accLook} link={!sel.account_deleted} />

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
          disabled={!p.canUpdate || p.busy || sel.account_deleted}
          title={sel.account_deleted ? 'Akun sudah dihapus' : undefined}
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

// ── Staff detail ─────────────────────────────────────────────────────────

interface StaffDetailProps {
  sel: Staff
  canUpdate: boolean
  canDelete: boolean
  busy: boolean
  confirming: boolean
  setConfirming: (v: boolean) => void
  onEdit: () => void
  onToggleStatus: () => void
  onDelete: () => void
  docForm: { name: string; until: string } | null
  setDocForm: (v: { name: string; until: string } | null) => void
  onAddDoc: (name: string, until: string) => void
  onRemoveDoc: (id: string) => void
}

function StaffDetail(p: StaffDetailProps) {
  const { sel } = p
  const [rBg, rFg] = STAFF_TAG
  const [sBg, sFg] = STATUS_LOOK[sel.status]
  const metaParts = [sel.phone ? formatPhoneDisplay(sel.phone) : null, sel.joined_year ? `BERGABUNG ${sel.joined_year}` : null].filter(Boolean)
  const meta = metaParts.join(' · ') + (sel.account?.account_status === 'pending' && metaParts.length ? ' · undangan belum diterima' : '')

  const accLook = sel.account
    ? sel.account.deleted
      ? {
          bg: '#e9eaea', fg: '#6c6e70',
          icon: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM4 4l16 16',
          title: 'Akun sudah dihapus',
          text: 'Akun login orang ini sudah dihapus di Pengguna & akses. Data di halaman ini tetap tersimpan.',
          link: false,
        }
      : sel.account.role_names.length
        ? {
            bg: '#e6eff6', fg: '#2f5f85',
            icon: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z',
            title: `Akun manajemen: ${sel.account.role_names.join(', ')}`,
            text: 'Login hanya untuk mengelola sistem (pendaftaran, anggota, buku kas). Tidak ada menu slip pribadi.',
            link: true,
          }
        : {
            bg: '#e6eff6', fg: '#2f5f85',
            icon: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z',
            title: 'Akun aplikasi: belum ada peran',
            text: 'Akun ini belum diberi peran. Atur perannya di Pengguna & akses.',
            link: true,
          }
    : {
        bg: '#f4f4f4', fg: '#6c6e70',
        icon: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM4 4l16 16',
        title: 'Tanpa akun aplikasi',
        text: 'Pegawai ini tidak login. Datanya dikelola admin; slip gaji diberikan oleh Owner.',
        link: false,
      }

  return (
    <>
      <div className="cm-profile">
        <div className="cm-photo">{initials(sel.name)}</div>
        <div className="cm-profile__text">
          <div className="cm-profile__line">
            <h2 className="cm-profile__name">{sel.name}</h2>
            <span className="cm-mono cm-tag cm-tag--lg" style={{ background: rBg, color: rFg }}>
              {JOB_LABEL[sel.job].toUpperCase()}
            </span>
            <span className="cm-mono cm-tag cm-tag--lg" style={{ background: sBg, color: sFg }}>
              {STATUS_LABEL[sel.status].toUpperCase()}
            </span>
            {sel.account?.deleted && (
              <span className="cm-mono cm-tag cm-tag--lg" style={{ background: '#e9eaea', color: '#6c6e70' }}>
                AKUN DIHAPUS
              </span>
            )}
          </div>
          <div className="cm-profile__spec">{sel.duties || '—'}</div>
          <div className="cm-mono cm-profile__meta">{meta || '—'}</div>
        </div>
        {(p.canUpdate || p.canDelete) && (
          <div className="cm-row">
            {p.canUpdate && (
              <button type="button" className="cm-btn" onClick={p.onEdit}>
                Ubah profil
              </button>
            )}
            {p.canDelete && (
              <button type="button" className="cm-icon-btn" aria-label="Hapus atau nonaktifkan" onClick={() => p.setConfirming(true)}>
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#4a4c4e" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                </svg>
              </button>
            )}
          </div>
        )}
      </div>

      {p.confirming && (
        <DeleteBox
          blocked={false}
          name={sel.name}
          blockedNames=""
          nonBlockedText={`Hapus ${sel.name} permanen? Data dan dokumennya ikut terhapus.`}
          busy={p.busy}
          canDelete={p.canDelete}
          onDelete={p.onDelete}
          onToggleStatus={p.onToggleStatus}
          onClose={() => p.setConfirming(false)}
          statusBtn={sel.status === 'inactive' ? 'Aktifkan lagi' : 'Nonaktifkan'}
        />
      )}

      <div className="cm-two">
        <section className="cm-sec">
          <h3 className="cm-mono cm-h">TUGAS</h3>
          <div style={{ fontSize: 14, lineHeight: 1.5 }}>{sel.duties || '—'}</div>
        </section>
        <section className="cm-sec">
          <h3 className="cm-mono cm-h">JAM KERJA</h3>
          <div style={{ fontSize: 14, lineHeight: 1.5 }}>{sel.work_hours || '—'}</div>
          <span className="cm-muted">Tanpa absen masuk/pulang.</span>
        </section>
      </div>

      <ContractCard personType="staff" personId={sel.id} isCoach={false} isHeadCoach={false} selfUserId={sel.account?.user_id ?? null} />

      <div className="cm-two">
        <DocList
          title="DOKUMEN"
          docs={sel.documents}
          canUpdate={p.canUpdate}
          docForm={p.docForm}
          setDocForm={p.setDocForm}
          onAdd={p.onAddDoc}
          onRemove={p.onRemoveDoc}
        />
        <section className="cm-sec">
          <h3 className="cm-mono cm-h">CATATAN</h3>
          <div className="cm-note-box">{sel.note || '—'}</div>
        </section>
      </div>

      <AccountCard {...accLook} />
    </>
  )
}
