import { useState, type FormEvent, type ReactNode } from 'react'
import { MapPin, Star } from 'lucide-react'
import { usePermission } from '@/features/auth/usePermission'
import {
  type ClassLevel,
  type Coach,
  type Discipline,
  type Program,
  type ProgramKind,
  type ScheduleOverride,
  type Venue,
  classLevels,
  disciplines,
  programs,
  tiers,
  useCoaches,
  venues,
} from '@/features/training/queries'
import { inputStyle, labelStyle } from '@/pages/categories/components/ModalShell'
import { apiMessage } from '@/pages/curriculum/model'
import { ActiveSwitch, CardSection, Chip, DeleteIconBtn, EditIconBtn, FormActions, InlineConfirm } from './card-ui'
import { KIND_LABELS } from './model'
import { levelMarks } from '@/pages/training/model'

/** Tier/program badge colours, design v3 board 09/5.3. */
const TIER_LOOK: Record<string, [string, string]> = {
  '#2e9e6b': ['#e8f4ed', '#1f7d52'],
  '#5b87a8': ['#eaf1f7', '#4a6f8c'],
  '#d8452a': ['#fdece8', '#c0402a'],
}
function tierLook(color: string | null | undefined) {
  const base = (color ?? '#6c6e70').toLowerCase()
  return TIER_LOOK[base] ?? [`color-mix(in srgb, ${base} 12%, white)`, `color-mix(in srgb, ${base} 80%, black)`]
}
const TAG_LOOK: Record<ProgramKind, [string, string]> = {
  regular: ['#e9eaea', '#4a4c4e'],
  private: ['#eaf1f7', '#4a6f8c'],
  seasonal: ['#fbf3dd', '#96731a'],
  event: ['#fdece8', '#c0402a'],
}

function usePerms() {
  return {
    canCreate: usePermission('training.create'),
    canUpdate: usePermission('training.update'),
    canDelete: usePermission('training.delete'),
  }
}

/** Errors from inline actions (switch, arrows) shown above the list. */
function useInlineError() {
  const [error, setError] = useState<string | null>(null)
  const run = async (action: () => Promise<unknown>, fallback: string) => {
    setError(null)
    try {
      await action()
    } catch (e) {
      setError(`${apiMessage(e, fallback)} Daftar dimuat ulang dari server.`)
    }
  }
  const banner = error ? (
    <p role="alert" className="md-alert">
      {error}
    </p>
  ) : null
  return { run, banner }
}

function FormCard({ children, onSubmit, editing }: { children: ReactNode; onSubmit: (e: FormEvent) => void; editing: boolean }) {
  return (
    <form className={`mdc-card ${editing ? 'mdc-card--editing' : 'mdc-card--adding'}`} onSubmit={onSubmit} noValidate>
      {children}
    </form>
  )
}

// ── Tempat (Venue) ───────────────────────────────────────────────────────

export function TempatCardTab() {
  const { data: items = [] } = venues.useList()
  const p = usePerms()
  const api = { create: venues.useCreate(), update: venues.useUpdate(), remove: venues.useRemove() }
  const { run, banner } = useInlineError()
  const [form, setForm] = useState<{ id: string | null; name: string; description: string; address: string } | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const startEdit = (v: Venue) => setForm({ id: v.id, name: v.name, description: v.description ?? '', address: v.address ?? '' })
  const startAdd = () => setForm({ id: null, name: '', description: '', address: '' })

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!form?.name.trim()) {
      setError('Nama wajib diisi')
      return
    }
    const body = { name: form.name.trim(), description: form.description.trim() || null, address: form.address.trim() || null }
    try {
      if (form.id) await api.update.mutateAsync({ id: form.id, ...body })
      else await api.create.mutateAsync(body)
      setForm(null)
    } catch (err) {
      setError(apiMessage(err, 'Gagal menyimpan.'))
    }
  }

  return (
    <CardSection title="Tempat" description="Lokasi latihan yang dipakai slot jadwal program." addLabel="Tambah" canCreate={p.canCreate} onAdd={startAdd}>
      {banner}
      {form && !form.id && (
        <FormCard onSubmit={save} editing={false}>
          {error && <p role="alert" className="md-alert">{error}</p>}
          <div className="md-field">
            <input className="mdc-input" style={inputStyle} aria-label="Nama tempat" placeholder="Nama tempat, mis. GOR Pajajaran" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="md-field">
            <input style={inputStyle} aria-label="Keterangan tempat" placeholder="Keterangan, mis. alamat atau patokan" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <FormActions onCancel={() => setForm(null)} busy={false} submitLabel="Tambah" />
        </FormCard>
      )}
      {items.length === 0 && !form && <p className="mdc-empty">Belum ada tempat.</p>}
      {items.map((v) => {
        const editing = form?.id === v.id
        if (editing) {
          return (
            <FormCard key={v.id} onSubmit={save} editing>
              {error && <p role="alert" className="md-alert">{error}</p>}
              <div className="md-field">
                <input style={inputStyle} aria-label="Nama tempat" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="md-field">
                <input style={inputStyle} aria-label="Keterangan tempat" placeholder="Keterangan, mis. alamat atau patokan" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <FormActions onCancel={() => setForm(null)} busy={false} submitLabel="Simpan" />
            </FormCard>
          )
        }
        if (confirming === v.id) {
          return (
            <div key={v.id} className="mdc-card">
              <InlineConfirm
                okText={`Hapus tempat ${v.name}?`}
                blockText={v.used ? `${v.name} masih dipakai ${v.used} slot jadwal. Pindahkan jadwalnya dulu, atau nonaktifkan saja.` : null}
                onConfirm={() => api.remove.mutateAsync(v.id)}
                onDeactivate={() => api.update.mutateAsync({ id: v.id, is_active: false })}
                onCancel={() => setConfirming(null)}
              />
            </div>
          )
        }
        return (
          <div key={v.id} className={`mdc-card${v.is_active ? '' : ' mdc-card--off'}`}>
            <div className="mdc-row">
              <span className="mdc-dot" style={{ background: '#f4f4f4' }} aria-hidden="true">
                <MapPin size={16} color="#4a4c4e" />
              </span>
              <div className="mdc-row__main">
                <span className="mdc-row__name mdc-row__name--sm">{v.name}</span>
                <span className="mdc-sub">{v.description || 'Belum ada keterangan'}</span>
                <span className="mdc-sub">{v.used ? `Dipakai: ${v.used} slot jadwal` : 'Belum dipakai'}</span>
              </div>
              <div className="mdc-row__actions">
                <ActiveSwitch
                  active={v.is_active}
                  label={`Tempat ${v.name} ${v.is_active ? 'aktif' : 'nonaktif'}`}
                  disabled={!p.canUpdate}
                  onToggle={() => run(() => api.update.mutateAsync({ id: v.id, is_active: !v.is_active }), 'Gagal mengubah status.')}
                />
                {p.canUpdate && <EditIconBtn label={`Ubah ${v.name}`} onClick={() => startEdit(v)} />}
                {p.canDelete && <DeleteIconBtn label={`Hapus ${v.name}`} onClick={() => setConfirming(v.id)} />}
              </div>
            </div>
          </div>
        )
      })}
    </CardSection>
  )
}

// ── Kategori (Discipline) ────────────────────────────────────────────────

export function KategoriCardTab() {
  const { data: items = [] } = disciplines.useList()
  const p = usePerms()
  const api = { create: disciplines.useCreate(), update: disciplines.useUpdate(), remove: disciplines.useRemove() }
  const { run, banner } = useInlineError()
  const [form, setForm] = useState<{ id: string | null; name: string; color: string } | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const startEdit = (d: Discipline) => setForm({ id: d.id, name: d.name, color: d.color ?? '#5b87a8' })
  const startAdd = () => setForm({ id: null, name: '', color: '#5b87a8' })

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!form?.name.trim()) {
      setError('Nama wajib diisi')
      return
    }
    const body = { name: form.name.trim(), color: form.color }
    try {
      if (form.id) await api.update.mutateAsync({ id: form.id, ...body })
      else await api.create.mutateAsync(body)
      setForm(null)
    } catch (err) {
      setError(apiMessage(err, 'Gagal menyimpan.'))
    }
  }

  return (
    <CardSection title="Kategori" description="Disiplin yang dipelajari dan dilombakan atlet, dipakai level kelas." addLabel="Tambah" canCreate={p.canCreate} onAdd={startAdd}>
      {banner}
      {form && !form.id && (
        <FormCard onSubmit={save} editing={false}>
          {error && <p role="alert" className="md-alert">{error}</p>}
          <div className="md-grid">
            <div className="md-field">
              <input style={inputStyle} aria-label="Nama kategori" placeholder="Nama kategori, mis. Freestyle" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="md-field">
              <input type="color" className="md-color" aria-label="Warna kategori" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} />
            </div>
          </div>
          <FormActions onCancel={() => setForm(null)} busy={false} submitLabel="Tambah" />
        </FormCard>
      )}
      {items.length === 0 && !form && <p className="mdc-empty">Belum ada kategori.</p>}
      {items.map((d) => {
        const editing = form?.id === d.id
        if (editing) {
          return (
            <FormCard key={d.id} onSubmit={save} editing>
              {error && <p role="alert" className="md-alert">{error}</p>}
              <div className="md-grid">
                <div className="md-field">
                  <input style={inputStyle} aria-label="Nama kategori" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div className="md-field">
                  <input type="color" className="md-color" aria-label="Warna kategori" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} />
                </div>
              </div>
              <FormActions onCancel={() => setForm(null)} busy={false} submitLabel="Simpan" />
            </FormCard>
          )
        }
        if (confirming === d.id) {
          return (
            <div key={d.id} className="mdc-card">
              <InlineConfirm
                okText={`Hapus kategori ${d.name}?`}
                blockText={d.used ? `${d.name} masih dipakai ${d.used} level/materi kurikulum. Lepas dari sana dulu, atau nonaktifkan saja.` : null}
                onConfirm={() => api.remove.mutateAsync(d.id)}
                onDeactivate={() => api.update.mutateAsync({ id: d.id, is_active: false })}
                onCancel={() => setConfirming(null)}
              />
            </div>
          )
        }
        return (
          <div key={d.id} className={`mdc-card${d.is_active ? '' : ' mdc-card--off'}`}>
            <div className="mdc-row">
              <span className="mdc-dot" style={{ background: d.color ?? '#6c6e70' }} aria-hidden="true" />
              <div className="mdc-row__main">
                <span className="mdc-row__name mdc-row__name--sm">{d.name}</span>
                <span className="mdc-sub">{d.used ? `Dipakai: ${d.used} level/materi kurikulum` : 'Belum dipakai'}</span>
              </div>
              <div className="mdc-row__actions">
                <ActiveSwitch
                  active={d.is_active}
                  label={`Kategori ${d.name} ${d.is_active ? 'aktif' : 'nonaktif'}`}
                  disabled={!p.canUpdate}
                  onToggle={() => run(() => api.update.mutateAsync({ id: d.id, is_active: !d.is_active }), 'Gagal mengubah status.')}
                />
                {p.canUpdate && <EditIconBtn label={`Ubah ${d.name}`} onClick={() => startEdit(d)} />}
                {p.canDelete && <DeleteIconBtn label={`Hapus ${d.name}`} onClick={() => setConfirming(d.id)} />}
              </div>
            </div>
          </div>
        )
      })}
    </CardSection>
  )
}

// ── Level (Tier compact manager + Class levels, design board 5.3) ───────

interface LevelFormState {
  id: string | null
  name: string
  alias: string
  desc: string
  tier_id: string
  capacity: string
  sessions: string
  reqAtt: string
  reqMat: string
  reqTest: boolean
  coachIds: string[]
  programIds: string[]
  discIds: string[]
}

export function LevelCardTab() {
  const { data: tierList = [] } = tiers.useList()
  const { data: levelList = [] } = classLevels.useList()
  const { data: discList = [] } = disciplines.useList()
  const { data: programList = [] } = programs.useList()
  const p = usePerms()
  const { data: coaches = [] } = useCoaches(p.canCreate || p.canUpdate)
  const tierApi = { create: tiers.useCreate(), update: tiers.useUpdate(), remove: tiers.useRemove() }
  const levelApi = { create: classLevels.useCreate(), update: classLevels.useUpdate(), reorder: classLevels.useReorder(), remove: classLevels.useRemove() }
  const { run, banner } = useInlineError()

  const [cat, setCat] = useState('all')
  const [tierForm, setTierForm] = useState<{ id: string | null; name: string; color: string } | null>(null)
  const [tierConfirm, setTierConfirm] = useState<string | null>(null)
  const [tiersOpen, setTiersOpen] = useState(false)
  const [form, setForm] = useState<LevelFormState | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const discName = new Map(discList.map((d) => [d.id, d.name]))
  const inCat = (l: ClassLevel, c: string) => c === 'all' || l.discipline_ids.includes(c)
  const shown = levelList.filter((l) => inCat(l, cat))
  const marks = levelMarks(levelList, tierList)
  const chips = [{ id: 'all', name: 'Semua' }, ...discList.filter((d) => d.is_active)].map((d) => ({
    ...d,
    n: levelList.filter((l) => inCat(l, d.id)).length,
  }))

  const startAdd = () =>
    setForm({ id: null, name: '', alias: '', desc: '', tier_id: tierList[0]?.id ?? '', capacity: '', sessions: '', reqAtt: '80', reqMat: '100', reqTest: true, coachIds: [], programIds: [], discIds: [] })
  const startEdit = (l: ClassLevel) =>
    setForm({
      id: l.id, name: l.name, alias: l.alias ?? '', desc: l.description ?? '', tier_id: l.tier_id,
      capacity: l.capacity ? String(l.capacity) : '', sessions: l.sessions_per_month ? String(l.sessions_per_month) : '',
      reqAtt: String(l.promo_attendance_pct), reqMat: String(l.promo_material_pct), reqTest: l.promo_exam,
      coachIds: l.coaches.map((c) => c.id), programIds: l.program_ids, discIds: l.discipline_ids,
    })

  const toggleIn = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!form) return
    if (!form.name.trim()) {
      setError('Nama wajib diisi')
      return
    }
    const cap = form.capacity.trim() ? Number(form.capacity) : null
    if (cap !== null && (!Number.isInteger(cap) || cap < 1)) {
      setError('Kapasitas harus bilangan bulat minimal 1')
      return
    }
    const sess = form.sessions.trim() ? Number(form.sessions) : null
    const body = {
      name: form.name.trim(),
      tier_id: form.tier_id,
      capacity: cap,
      alias: form.alias.trim() || null,
      sessions_per_month: sess,
      coach_ids: form.coachIds,
      discipline_ids: form.discIds,
      program_ids: form.programIds,
      description: form.desc.trim() || null,
      promo_attendance_pct: Math.max(0, Math.min(100, parseInt(form.reqAtt, 10) || 0)),
      promo_material_pct: Math.max(0, Math.min(100, parseInt(form.reqMat, 10) || 0)),
      promo_exam: form.reqTest,
    }
    try {
      if (form.id) await levelApi.update.mutateAsync({ id: form.id, ...body })
      else await levelApi.create.mutateAsync(body)
      setForm(null)
    } catch (err) {
      setError(apiMessage(err, 'Gagal menyimpan.'))
    }
  }

  const levelForm = (editing: boolean) =>
    form && (
      <FormCard onSubmit={save} editing={editing}>
        {error && <p role="alert" className="md-alert">{error}</p>}
        <div className="md-grid">
          <div className="md-field">
            <input style={inputStyle} aria-label="Nama level" placeholder="Nama, mis. Canopus 4" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="md-field">
            <input style={inputStyle} aria-label="Alias atau nama lain level" placeholder="Alias, mis. Elite 4" value={form.alias} onChange={(e) => setForm({ ...form, alias: e.target.value })} />
          </div>
        </div>
        <div className="md-field">
          <textarea style={{ ...inputStyle, minHeight: 56, resize: 'vertical' }} rows={2} aria-label="Deskripsi level" placeholder="Deskripsi singkat level, maksimal dua baris" value={form.desc} onChange={(e) => setForm({ ...form, desc: e.target.value })} />
        </div>
        <fieldset role="group" aria-label="Syarat kelulusan" className="md-field" style={{ padding: 10, background: '#f4f4f4', borderRadius: 10, border: 'none' }}>
          <legend style={{ ...labelStyle, fontWeight: 600, color: 'var(--color-text-primary)' }}>Syarat kelulusan naik level</legend>
          <div className="md-grid">
            <div className="md-field">
              <label style={labelStyle} htmlFor="lv-att">Kehadiran min. (% dari sesi)</label>
              <input id="lv-att" type="number" min={0} max={100} style={inputStyle} value={form.reqAtt} onChange={(e) => setForm({ ...form, reqAtt: e.target.value })} />
            </div>
            <div className="md-field">
              <label style={labelStyle} htmlFor="lv-mat">Materi wajib dikuasai (%)</label>
              <input id="lv-mat" type="number" min={0} max={100} style={inputStyle} value={form.reqMat} onChange={(e) => setForm({ ...form, reqMat: e.target.value })} />
            </div>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 32, fontSize: 13 }}>
            <input type="checkbox" checked={form.reqTest} onChange={(e) => setForm({ ...form, reqTest: e.target.checked })} style={{ width: 18, height: 18, accentColor: 'var(--color-primary)' }} />
            Wajib uji kenaikan level oleh coach
          </label>
        </fieldset>
        <div className="md-grid">
          <div className="md-field">
            <label style={labelStyle} htmlFor="lv-tier">Tingkat</label>
            <select id="lv-tier" style={inputStyle} value={form.tier_id} onChange={(e) => setForm({ ...form, tier_id: e.target.value })}>
              {tierList.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
          <div className="md-field">
            <label style={labelStyle} htmlFor="lv-cap">Kapasitas (maks. atlet)</label>
            <input id="lv-cap" type="number" min={1} style={inputStyle} placeholder="mis. 8" value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} />
          </div>
        </div>
        <div className="md-grid">
          <div className="md-field">
            <input type="number" min={0} style={inputStyle} aria-label="Jumlah sesi latihan per bulan" placeholder="Sesi / bulan" value={form.sessions} onChange={(e) => setForm({ ...form, sessions: e.target.value })} />
          </div>
          <a href="/keuangan/tarif" className="mdc-sub" style={{ ...inputStyle, display: 'flex', alignItems: 'center', justifyContent: 'space-between', border: '1px dashed #c9cacb', background: '#f4f4f4', textDecoration: 'none' }}>
            <span>Harga diatur di <b style={{ color: 'var(--color-text-primary)' }}>Keuangan › Tarif</b></span>
            <span aria-hidden="true">↗</span>
          </a>
        </div>
        <fieldset role="group" aria-label="Coach" className="md-field mdc-chips-row">
          <legend className="mdc-sub">Coach (bisa lebih dari satu)</legend>
          {coaches.map((c: Coach) => (
            <Chip key={c.id} label={c.name} on={form.coachIds.includes(c.id)} onToggle={() => setForm({ ...form, coachIds: toggleIn(form.coachIds, c.id) })} />
          ))}
        </fieldset>
        <fieldset role="group" aria-label="Program" className="md-field mdc-chips-row">
          <legend className="mdc-sub">Program (bisa lebih dari satu)</legend>
          {programList.map((pr) => (
            <Chip key={pr.id} label={pr.name} on={form.programIds.includes(pr.id)} onToggle={() => setForm({ ...form, programIds: toggleIn(form.programIds, pr.id) })} />
          ))}
        </fieldset>
        <fieldset role="group" aria-label="Kategori" className="md-field mdc-chips-row">
          <legend className="mdc-sub">Kategori (bisa lebih dari satu)</legend>
          {discList.filter((d) => d.is_active).map((d) => (
            <Chip key={d.id} label={d.name} on={form.discIds.includes(d.id)} onToggle={() => setForm({ ...form, discIds: toggleIn(form.discIds, d.id) })} />
          ))}
        </fieldset>
        <FormActions onCancel={() => setForm(null)} busy={false} submitLabel={form.id ? 'Simpan' : 'Tambah'} />
      </FormCard>
    )

  return (
    <CardSection
      title="Level"
      description="Tambah, ubah, dan hapus level kelas. Urutan baris menentukan jenjang naik level."
      addLabel="Tambah"
      canCreate={p.canCreate}
      onAdd={startAdd}
      filters={
        <div role="group" aria-label="Filter kategori level" className="mdc-seg">
          {chips.map((c) => (
            <button key={c.id} type="button" className={`mdc-seg__item${cat === c.id ? ' mdc-seg__item--on' : ''}`} aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
              {c.name}
              <span className="mdc-seg__n">{c.n}</span>
            </button>
          ))}
        </div>
      }
    >
      {banner}
      {/* Deviation: design doesn't manage "Tingkat" as its own entity (only a
          tier string per level), but the backend has it as a real resource
          other data points at — kept as a compact collapsible manager here. */}
      <div className="mdc-card">
        <button type="button" className="mdc-btn--ghost" style={{ alignSelf: 'flex-start' }} aria-expanded={tiersOpen} onClick={() => setTiersOpen((v) => !v)}>
          {tiersOpen ? '▾' : '▸'} Kelola tingkat ({tierList.length})
        </button>
        {tiersOpen && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {tierList.map((t) => {
              const editingTier = tierForm?.id === t.id
              if (editingTier && tierForm) {
                return (
                  <form
                    key={t.id}
                    className="mdc-row"
                    onSubmit={async (e) => {
                      e.preventDefault()
                      await run(() => tierApi.update.mutateAsync({ id: t.id, name: tierForm.name, color: tierForm.color }), 'Gagal menyimpan.')
                      setTierForm(null)
                    }}
                  >
                    <input style={inputStyle} aria-label="Nama tingkat" value={tierForm.name} onChange={(e) => setTierForm({ ...tierForm, name: e.target.value })} />
                    <input type="color" className="md-color" aria-label="Warna tingkat" value={tierForm.color} onChange={(e) => setTierForm({ ...tierForm, color: e.target.value })} />
                    <FormActions onCancel={() => setTierForm(null)} busy={false} submitLabel="Simpan" />
                  </form>
                )
              }
              if (tierConfirm === t.id) {
                return (
                  <InlineConfirm
                    key={t.id}
                    okText={`Hapus tingkat ${t.name}?`}
                    blockText={t.used ? `${t.name} masih dipakai ${t.used} level/materi kurikulum. Lepas dari sana dulu, atau nonaktifkan saja.` : null}
                    onConfirm={() => tierApi.remove.mutateAsync(t.id)}
                    onDeactivate={() => tierApi.update.mutateAsync({ id: t.id, is_active: false })}
                    onCancel={() => setTierConfirm(null)}
                  />
                )
              }
              return (
                <div key={t.id} className="mdc-row">
                  <span className="mdc-dot" style={{ background: t.color ?? '#6c6e70' }} aria-hidden="true" />
                  <span className="mdc-row__main mdc-row__name--sm">{t.name}</span>
                  <div className="mdc-row__actions">
                    <ActiveSwitch active={t.is_active} label={`Tingkat ${t.name} ${t.is_active ? 'aktif' : 'nonaktif'}`} disabled={!p.canUpdate} onToggle={() => run(() => tierApi.update.mutateAsync({ id: t.id, is_active: !t.is_active }), 'Gagal mengubah status.')} />
                    {p.canUpdate && <EditIconBtn label={`Ubah tingkat ${t.name}`} onClick={() => setTierForm({ id: t.id, name: t.name, color: t.color ?? '#5b87a8' })} />}
                    {p.canDelete && <DeleteIconBtn label={`Hapus tingkat ${t.name}`} onClick={() => setTierConfirm(t.id)} />}
                  </div>
                </div>
              )
            })}
            {p.canCreate && (
              <button type="button" className="mdc-btn--ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setTierForm({ id: null, name: '', color: '#5b87a8' })}>
                ＋ Tingkat
              </button>
            )}
            {tierForm && !tierForm.id && (
              <form
                className="mdc-row"
                onSubmit={async (e) => {
                  e.preventDefault()
                  await tierApi.create.mutateAsync({ name: tierForm.name, color: tierForm.color })
                  setTierForm(null)
                }}
              >
                <input style={inputStyle} aria-label="Nama tingkat baru" placeholder="Nama tingkat" value={tierForm.name} onChange={(e) => setTierForm({ ...tierForm, name: e.target.value })} />
                <input type="color" className="md-color" aria-label="Warna tingkat baru" value={tierForm.color} onChange={(e) => setTierForm({ ...tierForm, color: e.target.value })} />
                <FormActions onCancel={() => setTierForm(null)} busy={false} submitLabel="Tambah" />
              </form>
            )}
          </div>
        )}
      </div>

      {form && !form.id && levelForm(false)}
      {shown.length === 0 && <p className="mdc-empty">Belum ada level di kategori ini.</p>}
      {shown.map((l, i) => {
        const editing = form?.id === l.id
        if (editing) return <span key={l.id}>{levelForm(true)}</span>
        if (confirming === l.id) {
          const blockedByMembers = l.member_count > 0
          const blockedByUse = !blockedByMembers && l.used > 0
          return (
            <div key={l.id} className="mdc-card">
              <InlineConfirm
                okText={`Hapus level ${l.name}? Jadwal dan centang programnya ikut terhapus.`}
                blockText={
                  blockedByMembers
                    ? `${l.name} masih punya ${l.member_count} atlet. Pindahkan atlet ke level lain dulu sebelum menghapus.`
                    : blockedByUse
                      ? `${l.name} masih dipakai ${l.used} slot jadwal/program. Lepas dari program tersebut dulu, atau nonaktifkan saja.`
                      : null
                }
                onConfirm={() => levelApi.remove.mutateAsync(l.id)}
                onDeactivate={() => levelApi.update.mutateAsync({ id: l.id, is_active: false })}
                onCancel={() => setConfirming(null)}
              />
            </div>
          )
        }
        const tier = tierList.find((t) => t.id === l.tier_id)
        const [soft, text] = tierLook(tier?.color)
        const mark = marks.get(l.id)
        return (
          <div key={l.id} className={`mdc-card${l.is_active ? '' : ' mdc-card--off'}`}>
            <div className="mdc-row" style={{ alignItems: 'flex-start' }}>
              <span className="mdc-no" style={{ background: soft, color: text }}>
                {mark === 'top' ? (
                  <span role="img" aria-label="Level tertinggi" style={{ display: 'inline-flex' }}>
                    <Star size={20} fill="currentColor" aria-hidden="true" />
                  </span>
                ) : (
                  mark
                )}
              </span>
              <div className="mdc-row__main">
                <div className="mdc-row__title">
                  <span className="mdc-row__name">{l.name}</span>
                  {l.alias && <span className="mdc-row__alias">{l.alias}</span>}
                  <span className="mdc-badge" style={{ background: soft, color: text }}>{(tier?.name ?? '').toUpperCase()}</span>
                </div>
                <div className="mdc-desc">{l.description || 'Belum ada deskripsi'}</div>
                <div className="mdc-meta">
                  <span>{l.member_count}/{l.capacity ?? '—'} atlet</span>
                  <span>{l.sessions_per_month ? `${l.sessions_per_month} sesi/bln` : '— sesi/bln'}</span>
                  <a href="/keuangan/tarif">Harga di Tarif</a>
                  <span>{l.discipline_ids.map((id) => discName.get(id)).filter(Boolean).join(', ') || 'Belum ada kategori'}</span>
                </div>
              </div>
              <div className="mdc-row__actions">
                <ActiveSwitch active={l.is_active} label={`Level ${l.name} ${l.is_active ? 'aktif' : 'nonaktif'}`} disabled={!p.canUpdate} onToggle={() => run(() => levelApi.update.mutateAsync({ id: l.id, is_active: !l.is_active }), 'Gagal mengubah status.')} />
                {p.canUpdate && (
                  <>
                    <button type="button" className="md-icon" aria-label={`Naikkan urutan ${l.name}`} disabled={i === 0} onClick={() => { const a = [...levelList]; const j = levelList.indexOf(l); [a[j - 1], a[j]] = [a[j], a[j - 1]]; run(() => levelApi.reorder.mutateAsync(a), 'Gagal mengubah urutan.') }}>↑</button>
                    <button type="button" className="md-icon" aria-label={`Turunkan urutan ${l.name}`} disabled={i === shown.length - 1} onClick={() => { const a = [...levelList]; const j = levelList.indexOf(l); [a[j + 1], a[j]] = [a[j], a[j + 1]]; run(() => levelApi.reorder.mutateAsync(a), 'Gagal mengubah urutan.') }}>↓</button>
                    <EditIconBtn label={`Ubah ${l.name}`} onClick={() => startEdit(l)} />
                  </>
                )}
                {p.canDelete && <DeleteIconBtn label={`Hapus ${l.name}`} onClick={() => setConfirming(l.id)} />}
              </div>
            </div>
          </div>
        )
      })}
    </CardSection>
  )
}

// ── Program (design board 5.3 §Program, kontrak §1) ─────────────────────

const SJ = 'Sesuai janji'
const DAY_SHORT = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']
const TIME_OPTIONS = Array.from({ length: 29 }, (_, i) => {
  const total = 7 * 60 + i * 30
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
})
const hhmm = (t: string) => t.slice(0, 5)

interface ProgramFormState {
  id: string | null
  name: string
  kind: ProgramKind
  desc: string
  takes: string[]
  days: number[]
  start: string
  end: string
  venueId: string | null
  together: boolean
  overridesOpen: boolean
  overrides: Record<string, { start: string; end: string }>
}

export function ProgramCardTab() {
  const { data: items = [] } = programs.useList()
  const { data: venueList = [] } = venues.useList()
  const { data: levelList = [] } = classLevels.useList()
  const p = usePerms()
  const api = { create: programs.useCreate(), update: programs.useUpdate(), remove: programs.useRemove() }
  const { run, banner } = useInlineError()
  const [form, setForm] = useState<ProgramFormState | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const startAdd = () =>
    setForm({ id: null, name: '', kind: 'regular', desc: '', takes: [], days: [], start: '', end: '', venueId: null, together: false, overridesOpen: false, overrides: {} })
  const startEdit = (pr: Program) => {
    const s = pr.schedule
    setForm({
      id: pr.id, name: pr.name, kind: pr.kind, desc: pr.description ?? '', takes: pr.level_ids,
      days: s.by_appointment ? [] : s.days,
      start: s.by_appointment ? SJ : s.start_time ? hhmm(s.start_time) : '',
      end: s.by_appointment ? SJ : s.end_time ? hhmm(s.end_time) : '',
      venueId: s.by_appointment ? null : s.venue_id,
      together: s.together, overridesOpen: s.overrides.length > 0,
      overrides: Object.fromEntries(s.overrides.map((o) => [o.class_level_id, { start: hhmm(o.start_time), end: hhmm(o.end_time) }])),
    })
  }

  const appointmentOnly = form ? form.start === SJ || form.end === SJ : false
  const toggleDay = (d: number) => form && setForm({ ...form, days: form.days.includes(d) ? form.days.filter((x) => x !== d) : [...form.days, d].sort() })
  const toggleTake = (id: string) =>
    form &&
    setForm({
      ...form,
      takes: form.takes.includes(id) ? form.takes.filter((x) => x !== id) : [...form.takes, id],
      overrides: form.takes.includes(id) ? Object.fromEntries(Object.entries(form.overrides).filter(([k]) => k !== id)) : form.overrides,
    })
  const setOverride = (levelId: string, patch: Partial<{ start: string; end: string }>) =>
    form &&
    setForm({
      ...form,
      overrides: { ...form.overrides, [levelId]: { ...(form.overrides[levelId] ?? { start: '', end: '' }), ...patch } },
    })

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!form) return
    if (!form.name.trim()) {
      setError('Nama wajib diisi')
      return
    }
    if (!appointmentOnly && form.days.length > 0 && (!form.start || !form.end)) {
      setError('Isi jam mulai dan jam selesai, atau kosongkan hari latihan')
      return
    }
    if (!appointmentOnly && form.start && form.end && form.end <= form.start) {
      setError('Jam selesai harus setelah jam mulai')
      return
    }
    const body = {
      name: form.name.trim(),
      kind: form.kind,
      description: form.desc.trim() || null,
      level_ids: form.takes,
      schedule: {
        days: appointmentOnly ? [] : form.days,
        start_time: appointmentOnly || !form.days.length ? null : `${form.start}:00`,
        end_time: appointmentOnly || !form.days.length ? null : `${form.end}:00`,
        venue_id: appointmentOnly ? null : form.venueId,
        together: form.together,
        by_appointment: appointmentOnly,
        overrides:
          form.together || appointmentOnly
            ? []
            : (Object.entries(form.overrides)
                .filter(([id, v]) => form.takes.includes(id) && v.start && v.end)
                .map(([class_level_id, v]) => ({ class_level_id, start_time: `${v.start}:00`, end_time: `${v.end}:00` })) as ScheduleOverride[]),
      },
    }
    try {
      if (form.id) await api.update.mutateAsync({ id: form.id, ...body })
      else await api.create.mutateAsync(body)
      setForm(null)
    } catch (err) {
      setError(apiMessage(err, 'Gagal menyimpan.'))
    }
  }

  const timeSelect = (id: string, label: string, value: string, onChange: (v: string) => void) => (
    <div className="md-field">
      <label style={labelStyle} htmlFor={id}>{label}</label>
      <select id={id} style={inputStyle} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Pilih jam</option>
        <option value={SJ}>{SJ}</option>
        {TIME_OPTIONS.map((t) => (
          <option key={t} value={t}>{t}</option>
        ))}
      </select>
    </div>
  )

  const programForm = (editing: boolean) =>
    form && (
      <FormCard onSubmit={save} editing={editing}>
        {error && <p role="alert" className="md-alert">{error}</p>}
        <div className="md-field">
          <input style={inputStyle} aria-label="Nama program" placeholder="Nama program, mis. Kids Camp" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>
        <div className="md-grid">
          <div className="md-field">
            <select style={inputStyle} aria-label="Jenis" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as ProgramKind })}>
              {Object.entries(KIND_LABELS).map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
          </div>
          <div className="md-field">
            <input style={inputStyle} aria-label="Keterangan" placeholder="Keterangan" value={form.desc} onChange={(e) => setForm({ ...form, desc: e.target.value })} />
          </div>
        </div>
        {!appointmentOnly && (
          <fieldset role="group" aria-label="Hari latihan" className="md-field mdc-chips-row">
            <legend className="mdc-sub">Hari (bisa lebih dari satu)</legend>
            {DAY_SHORT.map((d, i) => (
              <Chip key={d} label={d} on={form.days.includes(i)} onToggle={() => toggleDay(i)} />
            ))}
          </fieldset>
        )}
        <div className="md-grid">
          {timeSelect('pg-start', 'Jam mulai', form.start, (v) => setForm({ ...form, start: v }))}
          {timeSelect('pg-end', 'Jam berakhir', form.end, (v) => setForm({ ...form, end: v }))}
        </div>
        {!appointmentOnly && (
          <fieldset role="group" aria-label="Tempat latihan" className="md-field mdc-chips-row">
            <legend className="mdc-sub">Tempat latihan</legend>
            {venueList.filter((v) => v.is_active || v.id === form.venueId).map((v) => (
              <Chip key={v.id} label={v.name} on={form.venueId === v.id} onToggle={() => setForm({ ...form, venueId: form.venueId === v.id ? null : v.id })} />
            ))}
          </fieldset>
        )}
        <fieldset role="group" aria-label="Level yang ikut" className="md-field mdc-chips-row">
          <legend className="mdc-sub">Level yang ikut</legend>
          {levelList.filter((l) => l.is_active || form.takes.includes(l.id)).map((l) => (
            <Chip key={l.id} label={l.name} on={form.takes.includes(l.id)} onToggle={() => toggleTake(l.id)} />
          ))}
        </fieldset>
        {!appointmentOnly && (
          <label className="md-switch-row">
            <ActiveSwitch active={form.together} label="Satu sesi bersama semua level" onToggle={() => setForm({ ...form, together: !form.together })} />
            Satu sesi bersama semua level (mis. "Latihan bersama semua level")
          </label>
        )}
        {!appointmentOnly && !form.together && form.takes.length > 0 && (
          <div className="md-field">
            <button type="button" className="mdc-btn--ghost" aria-expanded={form.overridesOpen} onClick={() => setForm({ ...form, overridesOpen: !form.overridesOpen })}>
              {form.overridesOpen ? '▾' : '▸'} Jam berbeda untuk level tertentu
            </button>
            {form.overridesOpen && (
              <ol className="md-slots">
                {form.takes.map((id) => {
                  const l = levelList.find((x) => x.id === id)
                  if (!l) return null
                  const ov = form.overrides[id]
                  return (
                    <li key={id} className="md-slot md-slot--override" role="group" aria-label={`Jam khusus ${l.name}`}>
                      <span className="md-slot__label">{l.name}</span>
                      <select aria-label={`Jam mulai khusus ${l.name}`} style={inputStyle} value={ov?.start ?? ''} onChange={(e) => setOverride(id, { start: e.target.value })}>
                        <option value="">Ikut program</option>
                        {TIME_OPTIONS.map((t) => (
                          <option key={t} value={t}>{t}</option>
                        ))}
                      </select>
                      <select aria-label={`Jam berakhir khusus ${l.name}`} style={inputStyle} value={ov?.end ?? ''} onChange={(e) => setOverride(id, { end: e.target.value })}>
                        <option value="">Ikut program</option>
                        {TIME_OPTIONS.map((t) => (
                          <option key={t} value={t}>{t}</option>
                        ))}
                      </select>
                      {ov && (
                        <button type="button" className="md-icon" aria-label={`Hapus jam khusus ${l.name}`} onClick={() => setForm({ ...form, overrides: Object.fromEntries(Object.entries(form.overrides).filter(([k]) => k !== id)) })}>
                          ✕
                        </button>
                      )}
                    </li>
                  )
                })}
              </ol>
            )}
            <p className="md-field__hint">Kosongkan untuk ikut jam program; isi untuk level yang jamnya beda, mis. Swift 10:00–12:00.</p>
          </div>
        )}
        <FormActions onCancel={() => setForm(null)} busy={false} submitLabel={form.id ? 'Simpan' : 'Tambah'} />
      </FormCard>
    )

  return (
    <CardSection title="Program" description="Paket latihan yang bisa diikuti atlet, beserta jadwal mingguannya." addLabel="Tambah" canCreate={p.canCreate} onAdd={startAdd}>
      {banner}
      {form && !form.id && programForm(false)}
      {items.length === 0 && !form && <p className="mdc-empty">Belum ada program.</p>}
      {items.map((pr) => {
        const editing = form?.id === pr.id
        if (editing) return <span key={pr.id}>{programForm(true)}</span>
        const [tagBg, tagFg] = TAG_LOOK[pr.kind] ?? TAG_LOOK.regular
        if (confirming === pr.id) {
          return (
            <div key={pr.id} className="mdc-card">
              <InlineConfirm
                okText={`Hapus program ${pr.name}?`}
                blockText={pr.used ? `Program '${pr.name}' masih dipakai ${pr.used} atlet dan/atau riwayat sesi. Nonaktifkan saja.` : null}
                onConfirm={() => api.remove.mutateAsync(pr.id)}
                onDeactivate={() => api.update.mutateAsync({ id: pr.id, is_active: false })}
                onCancel={() => setConfirming(null)}
              />
            </div>
          )
        }
        return (
          <div key={pr.id} className={`mdc-card${pr.is_active ? '' : ' mdc-card--off'}`}>
            <div className="mdc-row">
              <div className="mdc-row__main">
                <div className="mdc-row__title">
                  <span className="mdc-row__name mdc-row__name--sm">{pr.name}</span>
                  <span className="mdc-badge" style={{ background: tagBg, color: tagFg }}>{KIND_LABELS[pr.kind]?.toUpperCase()}</span>
                </div>
                <span className="mdc-sub">{pr.schedule_text}</span>
                {pr.description && <span className="mdc-sub">{pr.description}</span>}
              </div>
              <div className="mdc-row__actions">
                <ActiveSwitch active={pr.is_active} label={`Program ${pr.name} ${pr.is_active ? 'aktif' : 'nonaktif'}`} disabled={!p.canUpdate} onToggle={() => run(() => api.update.mutateAsync({ id: pr.id, is_active: !pr.is_active }), 'Gagal mengubah status.')} />
                {p.canUpdate && <EditIconBtn label={`Ubah ${pr.name}`} onClick={() => startEdit(pr)} />}
                {p.canDelete && <DeleteIconBtn label={`Hapus ${pr.name}`} onClick={() => setConfirming(pr.id)} />}
              </div>
            </div>
          </div>
        )
      })}
    </CardSection>
  )
}
