import { useState, type FormEvent, type ReactNode } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import {
  ModalShell,
  inputStyle,
  labelStyle,
  primaryButton,
  secondaryButton,
} from '@/pages/categories/components/ModalShell'
import {
  type CurriculumCategoryNode,
  type Material,
  type Measurement,
  type Mistake,
  type Risk,
  useCreateMaterial,
  useDeleteMaterial,
  useUpdateMaterial,
} from '@/features/curriculum/queries'
import type { Discipline, Tier } from '@/features/training/queries'
import { MEASUREMENTS, apiMessage, measurementLabel } from '@/pages/curriculum/model'

const RUBRIC = ['Belum bisa', 'Dalam proses', 'Cukup baik', 'Mahir']
const RISKS: { value: Risk; label: string }[] = [
  { value: 'low', label: 'Rendah' },
  { value: 'medium', label: 'Sedang' },
  { value: 'high', label: 'Tinggi' },
]

interface Props {
  edit: Material | null
  subcategoryId: string
  tree: CurriculumCategoryNode[]
  tiers: Tier[]
  disciplines: Discipline[]
  materials: Material[]
  onSaved: (id: string) => void
  onClose: () => void
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="md-field">
      <label style={labelStyle} htmlFor={id}>
        {label}
      </label>
      {children}
    </div>
  )
}

const orNull = (v: string) => (v.trim() ? v.trim() : null)

/** Add or edit one material card. New materials start as drafts. */
export function MaterialModal({ edit, subcategoryId, tree, tiers, disciplines, materials, onSaved, onClose }: Props) {
  const create = useCreateMaterial()
  const update = useUpdateMaterial()
  const remove = useDeleteMaterial()

  const subs = tree.flatMap((c) => c.children.map((s) => ({ ...s, catName: c.name })))
  const activeTiers = tiers.filter((t) => t.is_active || t.id === edit?.tier_id)
  const [name, setName] = useState(edit?.name ?? '')
  const [sub, setSub] = useState(edit?.subcategory_id ?? subcategoryId)
  const [tier, setTier] = useState(edit?.tier_id ?? activeTiers[0]?.id ?? '')
  const [discs, setDiscs] = useState<string[]>(edit?.discipline_ids ?? [])
  const [measurement, setMeasurement] = useState<Measurement | ''>(edit?.measurement ?? '')
  const subRow = subs.find((s) => s.id === sub)
  const [required, setRequired] = useState(edit?.required ?? subRow?.default_required ?? true)
  const [active, setActive] = useState(edit?.is_active ?? false)
  const [objective, setObjective] = useState(edit?.objective ?? '')
  const [steps, setSteps] = useState<string[]>(edit?.steps.length ? edit.steps : [''])
  const [mistakes, setMistakes] = useState<Mistake[]>(edit?.mistakes.length ? edit.mistakes : [{ mistake: '', cue: '' }])
  const [rubric, setRubric] = useState<string[]>(edit?.rubric.length === 4 ? edit.rubric : ['', '', '', ''])
  const [risk, setRisk] = useState<Risk>(edit?.risk ?? 'low')
  const [gear, setGear] = useState(edit?.protective_gear ?? '')
  const [equipment, setEquipment] = useState(edit?.equipment ?? '')
  const [dose, setDose] = useState(edit?.dose ?? '')
  const [video, setVideo] = useState(edit?.video_url ?? '')
  const [prereqs, setPrereqs] = useState<string[]>(edit?.prerequisite_ids ?? [])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  // Prerequisites: same tier or lower, never itself (the server re-checks loops).
  const tierRank = new Map(tiers.map((t, i) => [t.id, i]))
  const prereqChoices = materials.filter(
    (m) => m.id !== edit?.id && (tierRank.get(m.tier_id) ?? 0) <= (tierRank.get(tier) ?? 0),
  )
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!name.trim()) return setError('Nama materi wajib diisi')
    const filledRubric = rubric.map((r) => r.trim())
    const someRubric = filledRubric.some(Boolean)
    if (someRubric && !filledRubric.every(Boolean)) return setError('Rubrik diisi keempatnya, atau kosongkan semua')
    if (video.trim() && !/^https?:\/\/\S+$/.test(video.trim())) return setError('Tautan video harus diawali http:// atau https://')
    const cleanMistakes = mistakes.filter((m) => m.mistake.trim() || m.cue.trim())
    if (cleanMistakes.some((m) => !m.mistake.trim() || !m.cue.trim())) {
      return setError('Setiap kesalahan umum perlu aba-aba koreksinya')
    }
    const body = {
      name: name.trim(),
      subcategory_id: sub,
      tier_id: tier,
      discipline_ids: discs,
      measurement: measurement || null,
      required,
      is_active: active,
      objective: orNull(objective),
      steps: steps.map((s) => s.trim()).filter(Boolean),
      mistakes: cleanMistakes.map((m) => ({ mistake: m.mistake.trim(), cue: m.cue.trim() })),
      rubric: someRubric ? filledRubric : [],
      risk,
      protective_gear: orNull(gear),
      equipment: orNull(equipment),
      dose: orNull(dose),
      video_url: orNull(video),
      prerequisite_ids: prereqs.filter((id) => prereqChoices.some((m) => m.id === id)),
    }
    setBusy(true)
    try {
      const saved = edit ? await update.mutateAsync({ id: edit.id, ...body }) : await create.mutateAsync(body)
      onSaved(saved.id)
      onClose()
    } catch (err) {
      setError(apiMessage(err, 'Gagal menyimpan materi.'))
    } finally {
      setBusy(false)
    }
  }

  const doDelete = async () => {
    if (!edit) return
    setError(null)
    setBusy(true)
    try {
      await remove.mutateAsync(edit.id)
      onClose()
    } catch (err) {
      setError(apiMessage(err, 'Gagal menghapus materi.'))
      setConfirmDelete(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <ModalShell
      title={edit ? `Ubah ${edit.name}` : 'Materi baru'}
      subtitle={subRow ? `${subRow.catName} › ${subRow.name}` : undefined}
      onClose={onClose}
      maxWidth={760}
    >
      <form onSubmit={submit} noValidate className="mm">
        {error && (
          <p role="alert" className="md-alert">
            {error}
          </p>
        )}
        <div className="md-grid">
          <Field id="mm-name" label="Nama materi">
            <input id="mm-name" autoFocus style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field id="mm-sub" label="Subkategori">
            <select id="mm-sub" style={inputStyle} value={sub} onChange={(e) => setSub(e.target.value)}>
              {tree.map((c) => (
                <optgroup key={c.id} label={c.name}>
                  {c.children.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </Field>
          <Field id="mm-tier" label="Level">
            <select id="mm-tier" style={inputStyle} value={tier} onChange={(e) => setTier(e.target.value)}>
              {activeTiers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
          <Field id="mm-measure" label="Cara ukur">
            <select
              id="mm-measure"
              style={inputStyle}
              value={measurement}
              onChange={(e) => setMeasurement(e.target.value as Measurement | '')}
            >
              <option value="">Ikuti subkategori ({measurementLabel(subRow?.default_measurement ?? 'rubric')})</option>
              {MEASUREMENTS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <fieldset className="md-field md-chips">
          <legend style={labelStyle}>Disiplin (kosong = Umum)</legend>
          {disciplines
            .filter((d) => d.is_active || discs.includes(d.id))
            .map((d) => (
              <label key={d.id} className={`md-chip${discs.includes(d.id) ? ' md-chip--on' : ''}`}>
                <input type="checkbox" checked={discs.includes(d.id)} onChange={() => setDiscs(toggle(discs, d.id))} />
                {d.name}
              </label>
            ))}
        </fieldset>

        <div className="mm-switches">
          <label className="mm-switch">
            <input type="checkbox" checked={required} onChange={() => setRequired(!required)} />
            Wajib naik level
          </label>
          <label className="mm-switch">
            <input type="checkbox" checked={active} onChange={() => setActive(!active)} />
            Aktif (tanpa centang = draft)
          </label>
        </div>

        <Field id="mm-objective" label="Tujuan">
          <textarea
            id="mm-objective"
            rows={2}
            style={{ ...inputStyle, height: 'auto', resize: 'vertical' }}
            value={objective}
            onChange={(e) => setObjective(e.target.value)}
          />
        </Field>

        <div className="md-field">
          <span style={labelStyle}>Langkah</span>
          <ol className="mm-list">
            {steps.map((s, i) => (
              <li key={i} className="mm-row">
                <input
                  aria-label={`Langkah ${i + 1}`}
                  style={inputStyle}
                  value={s}
                  onChange={(e) => setSteps(steps.map((x, j) => (j === i ? e.target.value : x)))}
                />
                <button type="button" className="md-icon" aria-label={`Hapus langkah ${i + 1}`} onClick={() => setSteps(steps.filter((_, j) => j !== i))}>
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ol>
          <button type="button" className="md-btn md-btn--ghost" onClick={() => setSteps([...steps, ''])}>
            <Plus size={14} /> Langkah
          </button>
        </div>

        <div className="md-field">
          <span style={labelStyle}>Kesalahan umum → aba-aba koreksi</span>
          <ol className="mm-list">
            {mistakes.map((m, i) => (
              <li key={i} className="mm-row mm-row--pair">
                <input
                  aria-label={`Kesalahan ${i + 1}`}
                  placeholder="Kesalahan"
                  style={inputStyle}
                  value={m.mistake}
                  onChange={(e) => setMistakes(mistakes.map((x, j) => (j === i ? { ...x, mistake: e.target.value } : x)))}
                />
                <input
                  aria-label={`Aba-aba ${i + 1}`}
                  placeholder="Aba-aba"
                  style={inputStyle}
                  value={m.cue}
                  onChange={(e) => setMistakes(mistakes.map((x, j) => (j === i ? { ...x, cue: e.target.value } : x)))}
                />
                <button type="button" className="md-icon" aria-label={`Hapus kesalahan ${i + 1}`} onClick={() => setMistakes(mistakes.filter((_, j) => j !== i))}>
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ol>
          <button type="button" className="md-btn md-btn--ghost" onClick={() => setMistakes([...mistakes, { mistake: '', cue: '' }])}>
            <Plus size={14} /> Kesalahan
          </button>
        </div>

        <fieldset className="md-field mm-rubric">
          <legend style={labelStyle}>Rubrik penguasaan</legend>
          {RUBRIC.map((label, i) => (
            <label key={label} className="mm-rubric__cell">
              <span>{label}</span>
              <textarea
                aria-label={`Rubrik ${label}`}
                rows={3}
                style={{ ...inputStyle, height: 'auto', resize: 'vertical' }}
                value={rubric[i]}
                onChange={(e) => setRubric(rubric.map((x, j) => (j === i ? e.target.value : x)))}
              />
            </label>
          ))}
        </fieldset>

        <div className="md-grid">
          <Field id="mm-risk" label="Risiko">
            <select id="mm-risk" style={inputStyle} value={risk} onChange={(e) => setRisk(e.target.value as Risk)}>
              {RISKS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </Field>
          <Field id="mm-gear" label="Pelindung wajib">
            <input id="mm-gear" style={inputStyle} value={gear} onChange={(e) => setGear(e.target.value)} />
          </Field>
          <Field id="mm-equip" label="Alat">
            <input id="mm-equip" style={inputStyle} value={equipment} onChange={(e) => setEquipment(e.target.value)} />
          </Field>
          <Field id="mm-dose" label="Durasi · repetisi">
            <input id="mm-dose" placeholder="mis. 15 mnt · 6 putaran" style={inputStyle} value={dose} onChange={(e) => setDose(e.target.value)} />
          </Field>
        </div>
        <Field id="mm-video" label="Tautan video referensi">
          <input id="mm-video" type="url" placeholder="https://" style={inputStyle} value={video} onChange={(e) => setVideo(e.target.value)} />
        </Field>

        <fieldset className="md-field md-chips">
          <legend style={labelStyle}>Prasyarat (level sama atau di bawahnya)</legend>
          {prereqChoices.length === 0 && <span className="md-field__hint">Belum ada materi lain di level ini atau di bawahnya.</span>}
          {prereqChoices.map((m) => (
            <label key={m.id} className={`md-chip${prereqs.includes(m.id) ? ' md-chip--on' : ''}`}>
              <input type="checkbox" checked={prereqs.includes(m.id)} onChange={() => setPrereqs(toggle(prereqs, m.id))} />
              {m.name}
            </label>
          ))}
        </fieldset>

        <div className="md-form-actions mm-actions">
          {edit &&
            (confirmDelete ? (
              <span className="mm-confirm">
                Hapus permanen?
                <button type="button" className="md-dlg-btn" style={primaryButton} onClick={doDelete} disabled={busy}>
                  Ya, hapus
                </button>
                <button type="button" className="md-dlg-btn" style={secondaryButton} onClick={() => setConfirmDelete(false)}>
                  Tidak
                </button>
              </span>
            ) : (
              <button type="button" className="md-dlg-btn mm-delete" style={secondaryButton} onClick={() => setConfirmDelete(true)}>
                Hapus materi
              </button>
            ))}
          <button type="button" className="md-dlg-btn" style={secondaryButton} onClick={onClose}>
            Batal
          </button>
          <button type="submit" className="md-dlg-btn" style={primaryButton} disabled={busy}>
            {busy ? 'Menyimpan…' : edit ? 'Simpan' : 'Tambah'}
          </button>
        </div>
      </form>
    </ModalShell>
  )
}
