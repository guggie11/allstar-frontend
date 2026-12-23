import { useState, type FormEvent, type ReactNode } from 'react'
import { Plus, Trash2 } from 'lucide-react'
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
  Slot,
  Tier,
  Venue,
} from '@/features/training/queries'
import { apiMessage } from '@/pages/curriculum/model'
import { KIND_LABELS, WEEKDAYS } from './model'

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
    slots: Slot[]
  }) => Promise<unknown>
  onClose: () => void
}

const hhmm = (t: string) => t.slice(0, 5)

export function ProgramModal({ edit, venues, levels, onSave, onClose }: ProgramProps) {
  const [name, setName] = useState(edit?.name ?? '')
  const [kind, setKind] = useState<ProgramKind>(edit?.kind ?? 'regular')
  const [description, setDescription] = useState(edit?.description ?? '')
  const levelRank = new Map(levels.map((l, i) => [l.id, i]))
  const [takes, setTakes] = useState<string[]>(edit?.level_ids ?? [])
  const [slots, setSlots] = useState<Slot[]>(
    // Day, then time, then class in ladder order: how a coach reads a week.
    [...(edit?.slots ?? [])]
      .sort(
        (a, b) =>
          a.weekday - b.weekday ||
          a.start_time.localeCompare(b.start_time) ||
          (levelRank.get(a.class_level_id ?? '') ?? -1) - (levelRank.get(b.class_level_id ?? '') ?? -1),
      )
      .map((s) => ({
      weekday: s.weekday,
      start_time: hhmm(s.start_time),
      end_time: hhmm(s.end_time),
      venue_id: s.venue_id,
      class_level_id: s.class_level_id,
    })),
  )

  const patch = (i: number, change: Partial<Slot>) =>
    setSlots((all) => all.map((s, j) => (j === i ? { ...s, ...change } : s)))
  // Switched-off rows are not offered for new slots (the server refuses
  // them); ones this program already uses stay so it can be saved as is.
  const keptVenues = new Set(edit?.slots.map((x) => x.venue_id))
  const keptLevels = new Set(edit?.slots.map((x) => x.class_level_id))
  const venueChoices = venues.filter((v) => v.is_active || keptVenues.has(v.id))
  const keptTakes = new Set(edit?.level_ids)
  const takeChoices = levels.filter((l) => l.is_active || keptTakes.has(l.id))
  // A slot reserved for one class must be for a class the program takes.
  const levelChoices = levels.filter(
    (l) => takes.includes(l.id) && (l.is_active || keptLevels.has(l.id)),
  )
  const add = () =>
    setSlots((all) => [
      ...all,
      {
        weekday: 5,
        start_time: '10:00',
        end_time: '12:00',
        venue_id: venueChoices[0]?.id ?? null,
        class_level_id: null,
      },
    ])

  return (
    <FormFrame
      title={edit ? `Ubah ${edit.name}` : 'Program baru'}
      subtitle="Slot jadwal dipakai Pelatihan studio untuk membuat sesi tiap bulan."
      onClose={onClose}
      submitLabel={edit ? 'Simpan' : 'Tambah'}
      maxWidth={760}
      onSubmit={async () => {
        const bad = slots.findIndex((s) => !s.start_time || !s.end_time || s.end_time <= s.start_time)
        if (bad >= 0) throw new Error(`Slot ${bad + 1}: jam selesai harus setelah jam mulai`)
        await onSave({ name: required(name), kind, description: orNull(description), level_ids: takes, slots })
      }}
    >
      <div className="md-grid">
        <Field id="md-name" label="Nama program">
          <input id="md-name" autoFocus style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field id="md-kind" label="Jenis">
          <select
            id="md-kind"
            style={inputStyle}
            value={kind}
            onChange={(e) => setKind(e.target.value as ProgramKind)}
          >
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
              <input
                type="checkbox"
                checked={on}
                onChange={() => {
                  setTakes((t) => (on ? t.filter((x) => x !== l.id) : [...t, l.id]))
                  // Its reserved slots go back to "Semua level".
                  if (on) setSlots((all) => all.map((s) => (s.class_level_id === l.id ? { ...s, class_level_id: null } : s)))
                }}
              />
              {l.name}
            </label>
          )
        })}
      </fieldset>

      <div className="md-field">
        <span style={labelStyle}>Jadwal mingguan</span>
        {slots.length === 0 && (
          <p className="md-field__hint">Belum ada slot. Program privat atau musiman boleh tanpa jadwal tetap.</p>
        )}
        <ol className="md-slots">
          {slots.map((s, i) => (
            <li key={i} className="md-slot" aria-label={`Slot ${i + 1}`}>
              <select
                aria-label={`Hari slot ${i + 1}`}
                style={inputStyle}
                value={s.weekday}
                onChange={(e) => patch(i, { weekday: Number(e.target.value) })}
              >
                {WEEKDAYS.map((d, n) => (
                  <option key={d} value={n}>
                    {d}
                  </option>
                ))}
              </select>
              <input
                aria-label={`Jam mulai slot ${i + 1}`}
                type="time"
                style={inputStyle}
                value={s.start_time}
                onChange={(e) => patch(i, { start_time: e.target.value })}
              />
              <input
                aria-label={`Jam selesai slot ${i + 1}`}
                type="time"
                style={inputStyle}
                value={s.end_time}
                onChange={(e) => patch(i, { end_time: e.target.value })}
              />
              <select
                aria-label={`Tempat slot ${i + 1}`}
                style={inputStyle}
                value={s.venue_id ?? ''}
                onChange={(e) => patch(i, { venue_id: e.target.value || null })}
              >
                <option value="">— tempat —</option>
                {venueChoices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
              <select
                aria-label={`Level slot ${i + 1}`}
                style={inputStyle}
                value={s.class_level_id ?? ''}
                onChange={(e) => patch(i, { class_level_id: e.target.value || null })}
              >
                <option value="">Semua level</option>
                {levelChoices.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="md-icon"
                aria-label={`Hapus slot ${i + 1}`}
                onClick={() => setSlots((all) => all.filter((_, j) => j !== i))}
              >
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ol>
        <button type="button" className="md-btn md-btn--ghost" onClick={add}>
          <Plus size={14} /> Slot jadwal
        </button>
      </div>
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
