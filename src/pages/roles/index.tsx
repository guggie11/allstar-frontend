import { useMemo, useState } from 'react'
import { ChevronRight, FileText, Loader2, Lock, Plus, Shield, ShieldCheck, Users } from 'lucide-react'

import type { Role } from '@/shared/api/types'
import {
  useCreateRole,
  useDeleteRole,
  useDuplicateRole,
  usePermissionMatrix,
  usePermissions,
  useRolePermissions,
  useRoles,
  useUpdateRole,
  useUpdateRolePermissions,
} from '@/features/roles/queries'
import { useUsers } from '@/features/users/queries'
import { isRoleLocked } from './model'
import {
  ACTION_COLUMNS,
  cellState,
  columnFull,
  countSelected,
  diffSelection,
  toggleColumn,
  toggleWithView,
} from './matrix'
import type { MatrixAction } from './matrix'
import { ACTION_HEAD, ACTION_VERB, moduleCopy, orderRows } from './labels'
import './roles.css'

type Draft = { original: Set<string>; current: Set<string> }

function apiMessage(err: unknown, fallback: string): string {
  const e = err as { response?: { data?: { error?: { message?: string } } } }
  return e?.response?.data?.error?.message ?? fallback
}

/**
 * The list endpoints answer with `total` at the top level, not under `meta`
 * as `PaginatedResponse` claims; read whichever is there.
 */
function totalOf(page: unknown): number | undefined {
  const p = page as { total?: number; meta?: { total?: number } } | undefined
  return p?.total ?? p?.meta?.total
}

const CHECK = (
  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
)

/**
 * Role & izin (design v4 board 18).
 *
 * Edits are kept per role until "Simpan perubahan", so an admin can adjust
 * several roles and save them together, or throw everything away.
 */
export function RolesPage() {
  const { data: rolesPage, isLoading: loadingRoles } = useRoles(1, 100)
  const { data: matrix, isLoading: loadingMatrix } = usePermissionMatrix()
  const { data: catalogue = [] } = usePermissions()
  const { data: usersPage } = useUsers({ page: 1, per_page: 1 })
  const saveMutation = useUpdateRolePermissions()

  const roles: Role[] = useMemo(() => rolesPage?.data ?? [], [rolesPage])
  const rows = useMemo(() => orderRows(matrix?.rows ?? []), [matrix])

  const [picked, setPicked] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [flash, setFlash] = useState('')
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [form, setForm] = useState<null | 'add' | 'edit'>(null)

  const cur = roles.find((r) => r.id === picked) ?? roles[0]
  const { data: curPerms, isLoading: loadingPerms } = useRolePermissions(cur?.id ?? '')
  const serverSet = useMemo(() => new Set((curPerms ?? []).map((p) => p.slug)), [curPerms])

  const idBySlug = useMemo(() => {
    const map = new Map<string, string>()
    catalogue.forEach((p) => map.set(p.slug, p.id))
    return map
  }, [catalogue])

  const dirtyIds = Object.entries(drafts)
    .filter(([, d]) => diffSelection(d.original, d.current).dirty)
    .map(([id]) => id)
  const anyDirty = dirtyIds.length > 0

  if (loadingRoles || loadingMatrix) {
    return (
      <div className="rz-loading">
        <Loader2 size={15} className="animate-spin" aria-hidden="true" />
        Memuat role dan izin…
      </div>
    )
  }
  if (!cur) return <div className="rz-loading">Belum ada role.</div>

  const role = cur
  const locked = isRoleLocked(role)
  const draft = drafts[role.id]
  const granted = draft?.current ?? serverSet
  const original = draft?.original ?? serverSet

  function pick(id: string | null) {
    setPicked(id)
    setConfirmDelete(false)
    setForm(null)
    setFlash('')
    setSaveError('')
  }

  function change(next: Set<string>) {
    if (locked) return
    setDrafts((d) => ({ ...d, [role.id]: { original, current: next } }))
    setFlash('')
    setSaveError('')
  }

  async function saveAll() {
    if (!anyDirty || saving) return
    setSaving(true)
    setSaveError('')
    const results = await Promise.allSettled(
      dirtyIds.map((roleId) => {
        const ids = [...drafts[roleId].current]
          .map((slug) => idBySlug.get(slug))
          .filter((id): id is string => Boolean(id))
        return saveMutation.mutateAsync({ roleId, permission_ids: ids }).then(() => roleId)
      }),
    )
    const done = results
      .filter((r): r is PromiseFulfilledResult<string> => r.status === 'fulfilled')
      .map((r) => r.value)
    setDrafts((d) => {
      const next = { ...d }
      done.forEach((id) => delete next[id])
      return next
    })
    if (done.length < results.length) {
      const names = dirtyIds
        .filter((id) => !done.includes(id))
        .map((id) => roles.find((r) => r.id === id)?.name ?? id)
      setSaveError(`Gagal menyimpan izin untuk ${names.join(', ')}. Perubahannya masih ada di layar; coba simpan lagi.`)
    } else {
      setFlash('Perubahan disimpan.')
    }
    setSaving(false)
  }

  const totalSelected = countSelected(rows, granted)
  const statusText = saveError
    || flash
    || (locked
      ? 'Super admin selalu punya akses penuh.'
      : anyDirty
        ? `Ada perubahan yang belum disimpan${dirtyIds.includes(role.id) ? '' : ' di role lain'}.`
        : 'Izin sudah tersimpan.')
  const statusTone = saveError || (anyDirty && !flash) ? 'warn' : 'calm'

  const stats = [
    { n: rows.length, label: 'Menu & data di matriks izin', Icon: FileText },
    { n: totalOf(usersPage) ?? '—', label: 'Pengguna terdaftar', Icon: Users },
    { n: roles.length, label: 'Role di Allstar', Icon: Shield },
  ]

  return (
    <div className="rz">
      <section aria-label="Ringkasan" className="rz-stats">
        {stats.map(({ n, label, Icon }) => (
          <div key={label} className="rz-stat">
            <div className="rz-stat__text">
              <span className="rz-stat__n">{n}</span>
              <span className="rz-stat__label">{label}</span>
            </div>
            <Icon size={24} strokeWidth={1.5} color="#6c6e70" aria-hidden="true" />
          </div>
        ))}
      </section>

      <section aria-labelledby="rz-title" className="rz-card">
        <div className="rz-card__head">
          <div className="rz-card__titles">
            <h2 id="rz-title" className="rz-h2">Role &amp; izin</h2>
            <p className="rz-sub">Atur apa yang bisa dilihat dan dilakukan setiap peran di aplikasi Allstar.</p>
          </div>
          <button type="button" className="rz-btn rz-btn--accent" onClick={() => setForm(form === 'add' ? null : 'add')}>
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Tambah role
          </button>
        </div>

        {form === 'add' && (
          <AddRoleForm
            roles={roles}
            onCancel={() => setForm(null)}
            onCreated={(id) => pick(id)}
          />
        )}

        <div className="rz-body">
          <div className="rz-roles">
            <span className="rz-eyebrow">ROLE DI ALLSTAR</span>
            {roles.map((r) => (
              <button
                key={r.id}
                type="button"
                className="rz-role"
                aria-pressed={r.id === role.id}
                onClick={() => pick(r.id)}
              >
                <ShieldCheck size={20} strokeWidth={1.6} aria-hidden="true" />
                <span className="rz-role__text">
                  <span className="rz-role__name">{r.name}</span>
                  <span className="rz-role__sub">
                    {r.user_count ?? 0} pengguna{r.description ? ` · ${r.description}` : ''}
                    {!r.is_active && ' · nonaktif'}
                  </span>
                  {dirtyIds.includes(r.id) && <span className="rz-role__dirty">● BELUM DISIMPAN</span>}
                </span>
                <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" />
              </button>
            ))}
            <div className="rz-roles__note">
              <Lock size={20} strokeWidth={1.6} color="#4a4c4e" aria-hidden="true" />
              <span>Akses diberikan lewat role. Setiap orang hanya mendapat izin dari role yang dipegangnya.</span>
            </div>
          </div>

          <div className="rz-detail">
            <div className="rz-detail__head">
              <div className="rz-detail__titles">
                <h3 className="rz-h3">{role.name}</h3>
                <span className="rz-detail__count">
                  {role.user_count ?? 0} pengguna · {totalSelected} izin dipilih
                </span>
                {role.description && <span className="rz-detail__desc">{role.description}</span>}
              </div>
              <div className="rz-detail__tools">
                {!locked && form !== 'edit' && (
                  <button type="button" className="rz-link" onClick={() => setForm('edit')}>
                    Ubah nama &amp; keterangan
                  </button>
                )}
                <span className={`rz-badge${locked ? ' rz-badge--locked' : ''}`}>
                  {locked ? 'Bawaan · terkunci' : 'Bisa diubah'}
                </span>
              </div>
            </div>

            {form === 'edit' && !locked && (
              <EditRoleForm key={role.id} role={role} onDone={() => setForm(null)} />
            )}

            <div className="rz-scroll">
              <div role="table" aria-label={`Izin untuk role ${role.name}`} className="rz-table">
                <div role="row" className="rz-row rz-row--head">
                  <span role="columnheader">MENU / DATA</span>
                  {ACTION_COLUMNS.map((a) => (
                    <span role="columnheader" key={a} className="rz-col">
                      <button
                        type="button"
                        className="rz-colbtn"
                        disabled={locked || loadingPerms}
                        title={`${columnFull(rows, granted, a) ? 'Hapus' : 'Beri'} izin ${ACTION_VERB[a]} untuk semua menu`}
                        onClick={() => change(toggleColumn(rows, granted, a))}
                      >
                        {ACTION_HEAD[a]}
                      </button>
                    </span>
                  ))}
                </div>
                {rows.map((row) => {
                  const copy = moduleCopy(row)
                  return (
                    <div role="row" key={row.module} className="rz-row">
                      <span role="rowheader" className="rz-rowhead">
                        <span className="rz-rowhead__label">{copy.label}</span>
                        {copy.note && <span className="rz-rowhead__note">{copy.note}</span>}
                        {row.extra.length > 0 && (
                          <span className="rz-rowhead__extra">
                            juga: {row.extra.map((s) => s.split('.').pop()).join(', ')}
                          </span>
                        )}
                      </span>
                      {ACTION_COLUMNS.map((a: MatrixAction) => {
                        const state = cellState(row, a, granted)
                        if (state === 'unavailable') {
                          return (
                            <span role="cell" key={a} className="rz-col">
                              <span className="rz-na" aria-label="Tidak berlaku">—</span>
                            </span>
                          )
                        }
                        const on = state === 'granted'
                        const changed = on !== original.has(row.cells[a].slug as string)
                        return (
                          <span role="cell" key={a} className="rz-col">
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={on}
                              aria-label={`${ACTION_VERB[a]} ${copy.label}`}
                              title={row.cells[a].description ?? undefined}
                              disabled={locked || loadingPerms}
                              className={`rz-ck${on ? ' is-on' : ''}${changed ? ' is-changed' : ''}${locked ? ' is-locked' : ''}`}
                              onClick={() => change(toggleWithView(row, granted, a))}
                            >
                              {CHECK}
                            </button>
                          </span>
                        )
                      })}
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="rz-foot">
              <span role="status" className={`rz-status rz-status--${statusTone}`}>{statusText}</span>
              <div className="rz-foot__actions">
                {!locked && !role.is_system && (
                  <DeleteRoleButton
                    role={role}
                    confirm={confirmDelete}
                    onAsk={() => setConfirmDelete(true)}
                    onDeleted={() => {
                      setDrafts((d) => {
                        const next = { ...d }
                        delete next[role.id]
                        return next
                      })
                      // Roles are listed by name, so a deletable role can be
                      // first: falling back to roles[0] could reopen it.
                      pick(roles.find((r) => r.id !== role.id)?.id ?? null)
                    }}
                  />
                )}
                <button
                  type="button"
                  className="rz-btn rz-btn--ghost"
                  disabled={!anyDirty || saving}
                  onClick={() => { setDrafts({}); setSaveError(''); setFlash('') }}
                >
                  Batalkan
                </button>
                <button
                  type="button"
                  className="rz-btn rz-btn--accent"
                  disabled={!anyDirty || saving}
                  onClick={() => void saveAll()}
                >
                  {saving
                    ? <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                    : <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
                  Simpan perubahan
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <p className="rz-note">
        <Lock size={16} strokeWidth={1.6} aria-hidden="true" />
        Izin langsung berlaku di server. Menu di layar pengguna menyesuaikan saat halaman dimuat ulang.
      </p>
    </div>
  )
}

function AddRoleForm({
  roles,
  onCancel,
  onCreated,
}: {
  roles: Role[]
  onCancel: () => void
  onCreated: (id: string) => void
}) {
  const [name, setName] = useState('')
  const [from, setFrom] = useState('')
  const [err, setErr] = useState('')
  const create = useCreateRole()
  const duplicate = useDuplicateRole()
  const busy = create.isPending || duplicate.isPending

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const n = name.trim()
    if (n.length < 3) return setErr('Isi nama role, minimal 3 huruf.')
    if (roles.some((r) => r.name.toLowerCase() === n.toLowerCase())) return setErr('Nama role ini sudah ada.')
    try {
      const created = from
        ? await duplicate.mutateAsync({ id: from, name: n })
        : await create.mutateAsync({ name: n })
      onCreated(created.id)
    } catch (error) {
      setErr(apiMessage(error, 'Role gagal dibuat. Coba lagi.'))
    }
  }

  return (
    <form className="rz-form" onSubmit={(e) => void submit(e)} noValidate>
      <label className="rz-field rz-field--wide">
        Nama role
        <input
          type="text"
          value={name}
          onChange={(e) => { setName(e.target.value); setErr('') }}
          placeholder="contoh: Admin pendaftaran"
          aria-invalid={Boolean(err)}
          className={err ? 'is-error' : ''}
          autoFocus
        />
      </label>
      <label className="rz-field">
        Salin izin dari
        <select value={from} onChange={(e) => setFrom(e.target.value)}>
          <option value="">Mulai kosong</option>
          {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
      </label>
      <button type="submit" className="rz-btn rz-btn--dark" disabled={busy}>Buat role</button>
      <button type="button" className="rz-btn rz-btn--ghost" onClick={onCancel}>Batal</button>
      {err && <span className="rz-form__err" role="alert">{err}</span>}
    </form>
  )
}

function EditRoleForm({ role, onDone }: { role: Role; onDone: () => void }) {
  const [name, setName] = useState(role.name)
  const [desc, setDesc] = useState(role.description ?? '')
  const [active, setActive] = useState(role.is_active)
  const [err, setErr] = useState('')
  const update = useUpdateRole()

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const n = name.trim()
    if (n.length < 3) return setErr('Isi nama role, minimal 3 huruf.')
    try {
      await update.mutateAsync({
        id: role.id,
        name: n,
        description: desc.trim(),
        ...(role.is_system ? {} : { is_active: active }),
      })
      onDone()
    } catch (error) {
      setErr(apiMessage(error, 'Role gagal disimpan. Coba lagi.'))
    }
  }

  return (
    <form className="rz-form rz-form--edit" onSubmit={(e) => void submit(e)} noValidate>
      <label className="rz-field">
        Nama role
        <input
          type="text"
          value={name}
          onChange={(e) => { setName(e.target.value); setErr('') }}
          aria-invalid={Boolean(err)}
          className={err ? 'is-error' : ''}
        />
      </label>
      <label className="rz-field rz-field--wide">
        Keterangan
        <input type="text" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Tugas singkat role ini" />
      </label>
      {!role.is_system && (
        <label className="rz-check">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
          Role aktif
        </label>
      )}
      <button type="submit" className="rz-btn rz-btn--dark" disabled={update.isPending}>Simpan</button>
      <button type="button" className="rz-btn rz-btn--ghost" onClick={onDone}>Batal</button>
      {err && <span className="rz-form__err" role="alert">{err}</span>}
    </form>
  )
}

function DeleteRoleButton({
  role,
  confirm,
  onAsk,
  onDeleted,
}: {
  role: Role
  confirm: boolean
  onAsk: () => void
  onDeleted: () => void
}) {
  const del = useDeleteRole()
  const [err, setErr] = useState('')
  const members = role.user_count ?? 0
  const text = err || (confirm ? (members ? `Pindahkan ${members} pengguna dulu` : 'Yakin hapus?') : 'Hapus role')
  return (
    <button
      type="button"
      className="rz-btn rz-btn--danger"
      disabled={(confirm && members > 0) || del.isPending}
      onClick={() => {
        if (!confirm) return onAsk()
        if (members) return
        del.mutate(role.id, {
          onSuccess: onDeleted,
          onError: (error) => setErr(apiMessage(error, 'Role gagal dihapus')),
        })
      }}
    >
      {text}
    </button>
  )
}
