import { useState, type FormEvent, type ReactNode } from 'react'
import { Trash2 } from 'lucide-react'
import {
  ModalShell,
  inputStyle,
  labelStyle,
  primaryButton,
  secondaryButton,
} from '@/pages/categories/components/ModalShell'
import type {
  ClassLevel,
  Coach,
  Discipline,
  Program,
  ProgramKind,
  ScheduleOverride,
  Tier,
  Venue,
} from '@/features/training/queries'
import { apiMessage } from '@/pages/curriculum/model'
import { KIND_LABELS } from './model'

// ── Shared frame ───────────────────────────────────────────────────────────

interface FrameProps {
  title: string
  subtitle?: string
  onClose: () => void
  onSubmit: () => Promise<void>
  submitLabel: string
  children: ReactNode
  maxWidth?: number
}

/** Dialog with a form, a top error line and Batal / Simpan. */
function FormFrame({ title, subtitle, onClose, onSubmit, submitLabel, children, maxWidth }: FrameProps) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await onSubmit()
      onClose()
    } catch (err) {
      setError(apiMessage(err, (err as Error)?.message || 'Gagal menyimpan. Coba lagi.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <ModalShell title={title} subtitle={subtitle} onClose={onClose} maxWidth={maxWidth}>
      <form onSubmit={submit} noValidate>
        {error && (
          <p role="alert" className="md-alert">
            {error}
          </p>
        )}
        {children}
        <div className="md-form-actions">
          <button type="button" className="md-dlg-btn" style={secondaryButton} onClick={onClose}>
            Batal
          </button>
          <button type="submit" className="md-dlg-btn" style={primaryButton} disabled={busy}>
            {busy ? 'Menyimpan…' : submitLabel}
          </button>
        </div>
      </form>
    </ModalShell>
  )
}

function Field({ id, label, children, hint }: { id: string; label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="md-field">
      <label style={labelStyle} htmlFor={id}>
        {label}
      </label>
      {children}
      {hint && <p className="md-field__hint">{hint}</p>}
    </div>
  )
}

function required(name: string): string {
  const value = name.trim()
  if (!value) throw new Error('Nama wajib diisi')
  return value
}

const orNull = (v: string) => (v.trim() ? v.trim() : null)

// ── Name + colour (disciplines, tiers) ─────────────────────────────────────

interface ColoredProps {
  noun: string
  edit: Discipline | Tier | null
  onSave: (body: { name: string; color: string; description: string | null }) => Promise<unknown>
  onClose: () => void
}

export function ColoredModal({ noun, edit, onSave, onClose }: ColoredProps) {
  const [name, setName] = useState(edit?.name ?? '')
  const [color, setColor] = useState(edit?.color ?? '#5b87a8')
  const [description, setDescription] = useState(edit?.description ?? '')
  return (
    <FormFrame
      title={edit ? `Ubah ${noun.toLowerCase()}` : `${noun} baru`}
      onClose={onClose}
      submitLabel={edit ? 'Simpan' : 'Tambah'}
      onSubmit={async () => {
        await onSave({ name: required(name), color, description: orNull(description) })
      }}
    >
      <div className="md-grid md-grid--name-color">
        <Field id="md-name" label="Nama">
          <input id="md-name" autoFocus style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field id="md-color" label="Warna">
          <input
            id="md-color"
            type="color"
            className="md-color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
          />
        </Field>
      </div>
      <Field id="md-desc" label="Keterangan (opsional)">
        <input id="md-desc" style={inputStyle} value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>
    </FormFrame>
  )
}

// ── Venue ──────────────────────────────────────────────────────────────────

interface VenueProps {
  edit: Venue | null
  onSave: (body: { name: string; address: string | null; description: string | null }) => Promise<unknown>
  onClose: () => void
}

export function VenueModal({ edit, onSave, onClose }: VenueProps) {
  const [name, setName] = useState(edit?.name ?? '')
  const [address, setAddress] = useState(edit?.address ?? '')
  const [description, setDescription] = useState(edit?.description ?? '')
  return (
    <FormFrame
      title={edit ? 'Ubah tempat' : 'Tempat baru'}
      onClose={onClose}
      submitLabel={edit ? 'Simpan' : 'Tambah'}
      onSubmit={async () => {
        await onSave({ name: required(name), address: orNull(address), description: orNull(description) })
      }}
    >
      <Field id="md-name" label="Nama">
        <input id="md-name" autoFocus style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field id="md-address" label="Alamat / kota (opsional)">
        <input id="md-address" style={inputStyle} value={address} onChange={(e) => setAddress(e.target.value)} />
      </Field>
      <Field id="md-desc" label="Catatan (opsional)">
        <input id="md-desc" style={inputStyle} value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>
    </FormFrame>
  )
}

// ── Class level ────────────────────────────────────────────────────────────

interface LevelProps {
  edit: ClassLevel | null
  tierId: string | null
  tiers: Tier[]
  disciplines: Discipline[]
  coaches: Coach[]
  onSave: (body: {
    name: string
    tier_id: string
    capacity: number | null
    alias: string | null
    sessions_per_month: number | null
    coach_ids: string[]
    discipline_ids: string[]
    description: string | null
  }) => Promise<unknown>
  onClose: () => void
}

export function ClassLevelModal({ edit, tierId, tiers, disciplines, coaches, onSave, onClose }: LevelProps) {
  const [name, setName] = useState(edit?.name ?? '')
  const [alias, setAlias] = useState(edit?.alias ?? '')
  const [tier, setTier] = useState(edit?.tier_id ?? tierId ?? tiers[0]?.id ?? '')
  const [capacity, setCapacity] = useState(edit?.capacity ? String(edit.capacity) : '')
  const [sessions, setSessions] = useState(edit?.sessions_per_month ? String(edit.sessions_per_month) : '')
  // Order matters: position 1 (index 0) is the lead coach (decision #2).
  const [pickedCoaches, setPickedCoaches] = useState<string[]>(edit?.coaches.map((c) => c.id) ?? [])
  const [picked, setPicked] = useState<string[]>(edit?.discipline_ids ?? [])
  const [description, setDescription] = useState(edit?.description ?? '')
  const tierName = tiers.find((t) => t.id === tier)?.name

  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  const toggleCoach = (id: string) =>
    setPickedCoaches((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))

  return (
    <FormFrame
      title={edit ? `Ubah ${edit.name}` : `Level kelas baru${tierName ? ` di ${tierName}` : ''}`}
      subtitle="Urutan baris menentukan jenjang naik level (L1, L2, …)."
      onClose={onClose}
      submitLabel={edit ? 'Simpan' : 'Tambah'}
      maxWidth={560}
      onSubmit={async () => {
        const cap = capacity.trim() ? Number(capacity) : null
        if (cap !== null && (!Number.isInteger(cap) || cap < 1)) {
          throw new Error('Kapasitas harus bilangan bulat minimal 1')
        }
        const sess = sessions.trim() ? Number(sessions) : null
        if (sess !== null && (!Number.isInteger(sess) || sess < 1 || sess > 31)) {
          throw new Error('Sesi per bulan harus bilangan bulat 1–31')
        }
        await onSave({
          name: required(name),
          tier_id: tier,
          capacity: cap,
          alias: orNull(alias),
          sessions_per_month: sess,
          coach_ids: pickedCoaches,
          discipline_ids: picked,
          description: orNull(description),
        })
      }}
    >
      <div className="md-grid">
        <Field id="md-name" label="Nama kelas">
          <input id="md-name" autoFocus style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field id="md-alias" label="Alias (opsional)" hint='Nama lain yang ditampilkan di samping nama, mis. "Elite 4".'>
          <input id="md-alias" style={inputStyle} value={alias} onChange={(e) => setAlias(e.target.value)} />
        </Field>
        <Field id="md-tier" label="Tingkat kurikulum">
          <select id="md-tier" style={inputStyle} value={tier} onChange={(e) => setTier(e.target.value)}>
            {tiers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </Field>
        <Field id="md-capacity" label="Kapasitas atlet">
          <input
            id="md-capacity"
            type="number"
            min={1}
            inputMode="numeric"
            style={inputStyle}
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
          />
        </Field>
        <Field id="md-sessions" label="Sesi latihan / bulan (opsional)">
          <input
            id="md-sessions"
            type="number"
            min={1}
            max={31}
            inputMode="numeric"
            style={inputStyle}
            value={sessions}
            onChange={(e) => setSessions(e.target.value)}
          />
        </Field>
      </div>
      <fieldset className="md-field md-chips">
        <legend style={labelStyle}>
          Coach (bisa lebih dari satu; urutan klik menentukan coach utama)
        </legend>
        {/* Checkbox chip list kept as-is (FE review L2, documented deviation):
            design shows a multi-select dropdown for "Coach yang dipegang",
            but with click-order-determines-lead-coach semantics (decision #2
            above) a checkbox list communicates "pick + order" more directly
            than a multi-select <select>, and avoids re-deriving the lead
            coach from DOM selection order. Revisit if the design is updated
            with an explicit ordered-multi-select pattern. */}
        {coaches.length === 0 && <p className="md-field__hint">Belum ada pengguna berperan Pelatih / Head Coach.</p>}
        {coaches.map((c) => {
          const pos = pickedCoaches.indexOf(c.id)
          return (
            <label key={c.id} className={`md-chip${pos >= 0 ? ' md-chip--on' : ''}`}>
              <input type="checkbox" checked={pos >= 0} onChange={() => toggleCoach(c.id)} />
              {c.name}
              {pos === 0 && ' (utama)'}
            </label>
          )
        })}
      </fieldset>
      <fieldset className="md-field md-chips">
        <legend style={labelStyle}>Disiplin</legend>
        {disciplines.map((d) => (
          <label key={d.id} className={`md-chip${picked.includes(d.id) ? ' md-chip--on' : ''}`}>
            <input type="checkbox" checked={picked.includes(d.id)} onChange={() => toggle(d.id)} />
            {d.name}
          </label>
        ))}
      </fieldset>
      <Field id="md-desc" label="Keterangan (opsional)">
        <input id="md-desc" style={inputStyle} value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>
    </FormFrame>
  )
}

// ── Program ────────────────────────────────────────────────────────────────

interface ProgramProps {
  edit: Program | null
  venues: Venue[]
  levels: ClassLevel[]
  onSave: (body: {
    name: string
    kind: ProgramKind
    description: string | null
    level_ids: string[]
    schedule: {
      days: number[]
      start_time: string | null
      end_time: string | null
      venue_id: string | null
      together: boolean
      by_appointment: boolean
      overrides: ScheduleOverride[]
    }
  }) => Promise<unknown>
  onClose: () => void
}

const SJ = 'Sesuai janji'
const DAY_SHORT = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']
/** 30-min steps 07:00–21:00, per design (board 5.3 §Program). */
const TIME_OPTIONS = Array.from({ length: 29 }, (_, i) => {
  const total = 7 * 60 + i * 30
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
})
const hhmm = (t: string) => t.slice(0, 5)

export function ProgramModal({ edit, venues, levels, onSave, onClose }: ProgramProps) {
  const sched = edit?.schedule
  const [name, setName] = useState(edit?.name ?? '')
  const [kind, setKind] = useState<ProgramKind>(edit?.kind ?? 'regular')
  const [description, setDescription] = useState(edit?.description ?? '')
  const [takes, setTakes] = useState<string[]>(edit?.level_ids ?? [])
  const [appointmentOnly, setAppointmentOnly] = useState(sched?.by_appointment ?? false)
  const [days, setDays] = useState<number[]>(sched?.days ?? [])
  const [start, setStart] = useState(sched?.start_time ? hhmm(sched.start_time) : '')
  const [end, setEnd] = useState(sched?.end_time ? hhmm(sched.end_time) : '')
  const [venueId, setVenueId] = useState<string | null>(sched?.venue_id ?? null)
  const [together, setTogether] = useState(sched?.together ?? false)
  const [overridesOpen, setOverridesOpen] = useState((sched?.overrides.length ?? 0) > 0)
  const [overrides, setOverrides] = useState<Record<string, { start: string; end: string }>>(
    Object.fromEntries((sched?.overrides ?? []).map((o) => [o.class_level_id, { start: hhmm(o.start_time), end: hhmm(o.end_time) }])),
  )

  const toggleTake = (id: string) =>
    setTakes((t) => {
      if (t.includes(id)) {
        setOverrides((o) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== id)))
        return t.filter((x) => x !== id)
      }
      return [...t, id]
    })
  const toggleDay = (d: number) => setDays((ds) => (ds.includes(d) ? ds.filter((x) => x !== d) : [...ds, d].sort()))
  const setOverride = (levelId: string, patch: Partial<{ start: string; end: string }>) =>
    setOverrides((o) => {
      const base = o[levelId] ?? { start: '16:00', end: '18:00' }
      return { ...o, [levelId]: { ...base, ...patch } }
    })

  const keptVenues = new Set(edit?.slots.map((x) => x.venue_id))
  const venueChoices = venues.filter((v) => v.is_active || keptVenues.has(v.id))
  const keptTakes = new Set(edit?.level_ids)
  const takeChoices = levels.filter((l) => l.is_active || keptTakes.has(l.id))

  return (
    <FormFrame
      title={edit ? `Ubah ${edit.name}` : 'Program baru'}
      subtitle="Jadwal mingguan: backend mengatur slotnya, cukup isi hari dan jam di sini."
      onClose={onClose}
      submitLabel={edit ? 'Simpan' : 'Tambah'}
      maxWidth={640}
      onSubmit={async () => {
        if (!appointmentOnly && days.length > 0 && (!start || !end)) {
          throw new Error('Isi jam mulai dan jam selesai, atau kosongkan hari latihan')
        }
        if (!appointmentOnly && start && end && end <= start) {
          throw new Error('Jam selesai harus setelah jam mulai')
        }
        await onSave({
          name: required(name),
          kind,
          description: orNull(description),
          level_ids: takes,
          schedule: {
            days: appointmentOnly ? [] : days,
            start_time: appointmentOnly || !days.length ? null : `${start}:00`,
            end_time: appointmentOnly || !days.length ? null : `${end}:00`,
            venue_id: appointmentOnly ? null : venueId,
            together,
            by_appointment: appointmentOnly,
            overrides:
              together || appointmentOnly
                ? []
                : Object.entries(overrides)
                    .filter(([id]) => takes.includes(id))
                    .map(([class_level_id, v]) => ({ class_level_id, start_time: `${v.start}:00`, end_time: `${v.end}:00` })),
          },
        })
      }}
    >
      <div className="md-grid">
        <Field id="md-name" label="Nama program">
          <input id="md-name" autoFocus style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field id="md-kind" label="Jenis">
          <select id="md-kind" style={inputStyle} value={kind} onChange={(e) => setKind(e.target.value as ProgramKind)}>
            {Object.entries(KIND_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field id="md-desc" label="Keterangan (opsional)">
        <input id="md-desc" style={inputStyle} value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>

      <fieldset className="md-field md-chips">
        <legend style={labelStyle}>Level yang ikut</legend>
        {takeChoices.map((l) => {
          const on = takes.includes(l.id)
          return (
            <label key={l.id} className={`md-chip${on ? ' md-chip--on' : ''}`}>
              <input type="checkbox" checked={on} onChange={() => toggleTake(l.id)} />
              {l.name}
            </label>
          )
        })}
      </fieldset>

      <label className="md-switch-row">
        <button
          type="button"
          role="switch"
          aria-checked={appointmentOnly}
          aria-label="Tanpa jadwal tetap, sesuai janji"
          className={`md-switch${appointmentOnly ? ' md-switch--on' : ''}`}
          onClick={() => setAppointmentOnly((v) => !v)}
        >
          <span />
        </button>
        Tanpa jadwal tetap ({SJ}) — Privat, Fun Holiday, Street Rolling
      </label>

      {!appointmentOnly && (
        <>
          <fieldset className="md-field md-chips">
            <legend style={labelStyle}>Hari (bisa lebih dari satu)</legend>
            {DAY_SHORT.map((d, i) => (
              <label key={d} className={`md-chip${days.includes(i) ? ' md-chip--on' : ''}`}>
                <input type="checkbox" checked={days.includes(i)} onChange={() => toggleDay(i)} />
                {d}
              </label>
            ))}
          </fieldset>

          <div className="md-grid">
            <Field id="md-start" label="Jam mulai">
              <select id="md-start" style={inputStyle} value={start} onChange={(e) => setStart(e.target.value)}>
                <option value="">Pilih jam</option>
                {TIME_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="md-end" label="Jam selesai">
              <select id="md-end" style={inputStyle} value={end} onChange={(e) => setEnd(e.target.value)}>
                <option value="">Pilih jam</option>
                {TIME_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field id="md-venue" label="Tempat latihan">
            <select id="md-venue" style={inputStyle} value={venueId ?? ''} onChange={(e) => setVenueId(e.target.value || null)}>
              <option value="">— tempat —</option>
              {venueChoices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </Field>

          <label className="md-switch-row">
            <button
              type="button"
              role="switch"
              aria-checked={together}
              aria-label="Satu sesi bersama semua level"
              className={`md-switch${together ? ' md-switch--on' : ''}`}
              onClick={() => setTogether((v) => !v)}
            >
              <span />
            </button>
            Satu sesi bersama semua level (mis. "Latihan bersama semua level")
          </label>

          {!together && takes.length > 0 && (
            <div className="md-field">
              <button
                type="button"
                className="md-btn md-btn--ghost"
                aria-expanded={overridesOpen}
                onClick={() => setOverridesOpen((v) => !v)}
              >
                {overridesOpen ? '▾' : '▸'} Jam berbeda untuk level tertentu
              </button>
              {overridesOpen && (
                <ol className="md-slots">
                  {takes.map((id) => {
                    const l = levels.find((x) => x.id === id)
                    if (!l) return null
                    const ov = overrides[id]
                    return (
                      <li key={id} className="md-slot md-slot--override" role="group" aria-label={`Jam khusus ${l.name}`}>
                        <span className="md-slot__label">{l.name}</span>
                        <input
                          aria-label={`Jam mulai khusus ${l.name}`}
                          type="time"
                          style={inputStyle}
                          value={ov?.start ?? ''}
                          placeholder={start}
                          onChange={(e) => setOverride(id, { start: e.target.value })}
                        />
                        <input
                          aria-label={`Jam selesai khusus ${l.name}`}
                          type="time"
                          style={inputStyle}
                          value={ov?.end ?? ''}
                          placeholder={end}
                          onChange={(e) => setOverride(id, { end: e.target.value })}
                        />
                        {ov && (
                          <button
                            type="button"
                            className="md-icon"
                            aria-label={`Hapus jam khusus ${l.name}`}
                            onClick={() => setOverrides((o) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== id)))}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </li>
                    )
                  })}
                </ol>
              )}
              <p className="md-field__hint">
                Kosongkan untuk ikut jam program ({start || '—'}–{end || '—'}); isi untuk level yang jamnya beda, mis. Swift 10:00–12:00.
              </p>
            </div>
          )}
        </>
      )}
    </FormFrame>
  )
}

// ── Delete / switch off ────────────────────────────────────────────────────

interface DeleteProps {
  name: string
  /** Why it cannot be deleted; null when nothing points at it. */
  blocked: string | null
  active: boolean
  onDelete: () => Promise<unknown>
  onDeactivate: () => Promise<unknown>
  onClose: () => void
}

/** Design v3 rule: data in use is switched off, never deleted. */
export function DeleteDialog({ name, blocked, active, onDelete, onDeactivate, onClose }: DeleteProps) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const run = async (action: () => Promise<unknown>) => {
    setError(null)
    setBusy(true)
    try {
      await action()
      onClose()
    } catch (err) {
      setError(apiMessage(err, 'Gagal. Coba lagi.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <ModalShell title={`Hapus ${name}?`} onClose={onClose} maxWidth={460}>
      <p className={`md-note${blocked ? ' md-note--warn' : ' md-note--danger'}`} role="status">
        {blocked ?? `Hapus ${name} permanen? Data ini belum dipakai di mana pun.`}
      </p>
      {error && (
        <p role="alert" className="md-alert">
          {error}
        </p>
      )}
      <div className="md-form-actions">
        <button type="button" className="md-dlg-btn" style={secondaryButton} onClick={onClose}>
          Batal
        </button>
        {blocked ? (
          active && (
            <button
              type="button"
              className="md-dlg-btn"
              style={primaryButton}
              disabled={busy}
              onClick={() => run(onDeactivate)}
            >
              Nonaktifkan
            </button>
          )
        ) : (
          <button
            type="button"
            className="md-dlg-btn"
            style={primaryButton}
            disabled={busy}
            onClick={() => run(onDelete)}
          >
            Hapus permanen
          </button>
        )}
      </div>
    </ModalShell>
  )
}
