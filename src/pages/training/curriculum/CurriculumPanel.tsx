import { useState } from 'react'
import * as LucideIcons from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { usePermission } from '@/features/auth/usePermission'
import {
  type CurriculumCategory,
  type CurriculumCategoryNode,
  type Material,
  useReferences,
  useCurriculumCategories,
  useMaterials,
  useUpdateMaterial,
} from '@/features/curriculum/queries'
import { disciplines as disciplineApi, tiers as tierApi } from '@/features/training/queries'
import { apiMessage, measurementLabel } from '@/pages/curriculum/model'
import { KurikulumTab } from '@/pages/master-data/tabs'
import { MaterialModal } from './MaterialModal'
import './curriculum-panel.css'

const ACCENT = '#d8452a'
const RUBRIC_LOOK = [
  ['BELUM BISA', '#f4f4f4', '#e2e3e3', '#4a4c4e'],
  ['DALAM PROSES', '#fbf3dd', '#f1e2b5', '#96731a'],
  ['CUKUP BAIK', '#eaf1f7', '#cddceb', '#4a6f8c'],
  ['MAHIR', '#e8f4ed', '#c7e4d3', '#1f7d52'],
]
const RISK_LOOK: Record<string, [string, string, string]> = {
  low: ['RENDAH', '#e8f4ed', '#1f7d52'],
  medium: ['SEDANG', '#fbf3dd', '#96731a'],
  high: ['TINGGI', '#fdece8', '#c0402a'],
}
const STATUS_LOOK = {
  active: { label: 'AKTIF', bg: '#e8f4ed', fg: '#1f7d52', dot: '#2e9e6b' },
  draft: { label: 'DRAFT', bg: '#e9eaea', fg: '#4a4c4e', dot: 'transparent' },
}
const SHORT: Record<string, string> = { pemula: 'PML', menengah: 'MNG', mahir: 'MHR' }
const short = (name: string) => SHORT[name.toLowerCase()] ?? name.slice(0, 3).toUpperCase()
/** "Classic Freestyle Slalom" → "CFS"; one-word names keep their first three letters. */
const initials = (name: string) => {
  const words = name.split(/\s+/).filter(Boolean)
  return words.length > 1 ? words.map((w) => w[0]).join('').toUpperCase() : name.slice(0, 3).toUpperCase()
}
const MODALITY_LABEL: Record<string, string> = { skates: 'Dengan inline skate', no_skates: 'Tanpa inline skate' }

function CategoryIcon({ name }: { name: string | null }) {
  const Icon = (name && (LucideIcons as unknown as Record<string, LucideIcon>)[name]) || LucideIcons.Folder
  return <Icon size={14} color="#ffffff" strokeWidth={2} aria-hidden="true" />
}

type Filter = { disc: string; level: string; status: string }

/**
 * Kurikulum (design v3, board 07/08), shown inside Kelola pelatihan.
 *
 * Same layout as the design. The Head Coach writes materials directly, so
 * the review counter, the "Perlu review" filter and the approval box are
 * not here; a draft is simply a material that is not active yet.
 */
export function CurriculumPanel() {
  const { data: tree = [] } = useCurriculumCategories()
  const { data: materials = [] } = useMaterials()
  const { data: tierList = [] } = tierApi.useList()
  const { data: discList = [] } = disciplineApi.useList()
  const canCreate = usePermission('curriculum.create')
  const canUpdate = usePermission('curriculum.update')
  const canDelete = usePermission('curriculum.delete')
  const canManageCategories = canCreate || canUpdate || canDelete
  const update = useUpdateMaterial()

  const [filter, setFilter] = useState<Filter>({ disc: 'all', level: 'all', status: 'all' })
  const [openCats, setOpenCats] = useState<Record<string, boolean>>({})
  const [openSubs, setOpenSubs] = useState<Record<string, boolean>>({})
  const [allOpen, setAllOpen] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  const [form, setForm] = useState<{ edit: Material | null; subcategoryId: string } | null>(null)
  const [arranging, setArranging] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const tierById = new Map(tierList.map((t) => [t.id, t]))
  const discById = new Map(discList.map((d) => [d.id, d]))
  const byId = new Map(materials.map((m) => [m.id, m]))
  const subById = new Map<string, { sub: CurriculumCategory; cat: CurriculumCategoryNode }>()
  tree.forEach((cat) => cat.children.forEach((sub) => subById.set(sub.id, { sub, cat })))

  const visible = (m: Material) =>
    (filter.disc === 'all' ||
      (filter.disc === 'none' ? m.discipline_ids.length === 0 : m.discipline_ids.includes(filter.disc))) &&
    (filter.level === 'all' || m.tier_id === filter.level) &&
    (filter.status === 'all' || !m.is_active)
  const filtering = filter.disc !== 'all' || filter.level !== 'all' || filter.status !== 'all'

  const selected = (picked && byId.get(picked)) || materials.find(visible) || null

  const pills = (
    key: keyof Filter,
    label: string,
    options: { value: string; label: string }[],
  ) => (
    <div role="group" aria-label={label} className="kp-seg">
      {options.map((o) => {
        const on = filter[key] === o.value
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            className={`kp-seg__item${on ? ' kp-seg__item--on' : ''}`}
            onClick={() => setFilter({ ...filter, [key]: o.value })}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )

  const toggleRequired = async (m: Material) => {
    setError(null)
    try {
      await update.mutateAsync({ id: m.id, required: !m.required })
    } catch (e) {
      setError(apiMessage(e, 'Gagal mengubah materi.'))
    }
  }
  const activate = async (m: Material) => {
    setError(null)
    try {
      await update.mutateAsync({ id: m.id, is_active: true })
    } catch (e) {
      setError(apiMessage(e, 'Gagal mengaktifkan materi.'))
    }
  }

  const nActive = materials.filter((m) => m.is_active).length
  const nRequired = materials.filter((m) => m.is_active && m.required).length

  return (
    <div className="kp">
      <header className="kp-head">
        <div className="kp-head__text">
          <span className="kp-mono kp-eyebrow">KATEGORI → SUBKATEGORI → MATERI</span>
          <h2 className="kp-title">Kurikulum</h2>
        </div>
        <div className="kp-counters">
          <span className="kp-counter">
            <b>{nActive}</b> materi aktif
          </span>
          <span className="kp-counter">
            <b>{nRequired}</b> wajib naik level
          </span>
        </div>
      </header>

      <div className="kp-filters">
        {pills('disc', 'Disiplin', [
          { value: 'all', label: 'Semua' },
          { value: 'none', label: 'Umum' },
          ...discList.filter((d) => d.is_active).map((d) => ({ value: d.id, label: d.name })),
        ])}
        {pills('level', 'Level', [
          { value: 'all', label: 'Semua' },
          ...tierList.filter((t) => t.is_active).map((t) => ({ value: t.id, label: t.name })),
        ])}
        {pills('status', 'Status', [
          { value: 'all', label: 'Semua' },
          { value: 'draft', label: 'Belum aktif' },
        ])}
        <span className="kp-filters__end">
          {canManageCategories && (
            <button type="button" className="kp-btn" aria-pressed={arranging} onClick={() => setArranging(!arranging)}>
              {arranging ? 'Selesai atur kategori' : 'Atur kategori'}
            </button>
          )}
          {!arranging && (
            <button
              type="button"
              className="kp-btn"
              onClick={() => {
                setAllOpen(!allOpen)
                setOpenCats({})
                setOpenSubs({})
              }}
            >
              {allOpen ? 'Tutup semua' : 'Buka semua'}
            </button>
          )}
        </span>
      </div>

      {error && (
        <p role="alert" className="md-alert">
          {error}
        </p>
      )}

      {arranging ? (
        <KurikulumTab />
      ) : (
        <div className="kp-body">
          <nav aria-label="Pohon kurikulum" className="kp-tree">
            <ul role="tree" className="kp-tree__list">
              {tree.map((cat, ci) => {
                const inCat = materials.filter((m) => subById.get(m.subcategory_id)?.cat.id === cat.id)
                const catOpen =
                  allOpen ||
                  (openCats[cat.id] ?? ci === 0) ||
                  (filtering && inCat.some(visible))
                return (
                  <li key={cat.id} role="treeitem" aria-expanded={catOpen}>
                    <button
                      type="button"
                      className="kp-tr kp-cat"
                      onClick={() => {
                        setOpenCats({ ...openCats, [cat.id]: !catOpen })
                        setAllOpen(false)
                      }}
                    >
                      <Chevron open={catOpen} size={12} />
                      <span className="kp-cat__icon" style={{ background: cat.color ?? '#6c6e70' }}>
                        <CategoryIcon name={cat.icon} />
                      </span>
                      <span className="kp-cat__name">{cat.name}</span>
                      <span className="kp-mono kp-count">{inCat.length} MATERI</span>
                    </button>
                    {catOpen && (
                      <ul role="group" className="kp-subs">
                        {cat.children.map((sub) => {
                          const all = materials.filter((m) => m.subcategory_id === sub.id)
                          const shown = all.filter(visible)
                          const subOpen =
                            allOpen ||
                            (openSubs[sub.id] ?? (selected?.subcategory_id === sub.id)) ||
                            (filtering && shown.length > 0)
                          return (
                            <li key={sub.id} role="treeitem" aria-expanded={subOpen}>
                              <div className="kp-sub">
                                <button
                                  type="button"
                                  className="kp-tr kp-sub__btn"
                                  style={{ color: all.length ? '#1b1c1e' : '#6c6e70' }}
                                  onClick={() => {
                                    setOpenSubs({ ...openSubs, [sub.id]: !subOpen })
                                    setAllOpen(false)
                                  }}
                                >
                                  <Chevron open={subOpen} size={10} hidden={all.length === 0} />
                                  <span className="kp-sub__name">{sub.name}</span>
                                  <span className="kp-mono kp-count">
                                    {filtering ? `${shown.length}/${all.length}` : all.length}
                                  </span>
                                </button>
                                {canCreate && (
                                  <button
                                    type="button"
                                    className="kp-add"
                                    aria-label={`Tambah materi di ${sub.name}`}
                                    title="Tambah materi"
                                    onClick={() => setForm({ edit: null, subcategoryId: sub.id })}
                                  >
                                    {/* An icon, not the "＋" glyph: Geist has no full-width plus. */}
                                    <LucideIcons.Plus size={15} strokeWidth={1.8} aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                              {subOpen && shown.length > 0 && (
                                <ul role="group" className="kp-mats">
                                  {shown.map((m) => {
                                    const on = m.id === selected?.id
                                    const look = m.is_active ? STATUS_LOOK.active : STATUS_LOOK.draft
                                    const tier = tierById.get(m.tier_id)
                                    const discs = m.discipline_ids
                                      .map((id) => discById.get(id)?.name)
                                      .filter((n): n is string => !!n)
                                      .map(initials)
                                      .join(', ')
                                    return (
                                      <li key={m.id} role="treeitem" aria-selected={on}>
                                        <button
                                          type="button"
                                          className={`kp-tr kp-mat${on ? ' kp-mat--on' : ''}`}
                                          onClick={() => setPicked(m.id)}
                                        >
                                          <span
                                            aria-hidden="true"
                                            className={`kp-dot${m.is_active ? '' : ' kp-dot--draft'}`}
                                            style={{ background: look.dot }}
                                          />
                                          <span className="kp-mat__text">
                                            <span className="kp-mat__name">{m.name}</span>
                                            <span className="kp-mono kp-mat__meta">
                                              {m.code ? `${m.code} · ` : ''}
                                              {short(tier?.name ?? '')} · {discs || 'UMUM'}
                                              {m.required ? ' · ★' : ''}
                                            </span>
                                          </span>
                                          {!m.is_active && (
                                            <span className="kp-mono kp-pill" style={{ background: look.bg, color: look.fg }}>
                                              DRAFT
                                            </span>
                                          )}
                                        </button>
                                      </li>
                                    )
                                  })}
                                </ul>
                              )}
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </li>
                )
              })}
            </ul>
            <div className="kp-legend">
              <span>
                <span className="kp-dot" style={{ background: '#2e9e6b' }} />
                Aktif
              </span>
              <span>
                <span className="kp-dot kp-dot--draft" />
                Draft
              </span>
              <span className="kp-mono kp-legend__end">★ = WAJIB NAIK LEVEL</span>
            </div>
          </nav>

          {selected ? (
            <MaterialCard
              m={selected}
              where={subById.get(selected.subcategory_id)}
              tierName={tierById.get(selected.tier_id)?.name ?? '—'}
              discNames={selected.discipline_ids.map((id) => discById.get(id)?.name ?? '').filter(Boolean)}
              materials={materials}
              canUpdate={canUpdate}
              busy={update.isPending}
              onPick={setPicked}
              onToggleRequired={() => toggleRequired(selected)}
              onActivate={() => activate(selected)}
              onEdit={() => setForm({ edit: selected, subcategoryId: selected.subcategory_id })}
            />
          ) : (
            <article className="kp-card kp-card--empty">
              <p>
                {materials.length === 0
                  ? 'Belum ada materi. Tambahkan lewat tombol ＋ di subkategori.'
                  : 'Tidak ada materi yang cocok dengan saringan ini.'}
              </p>
            </article>
          )}
        </div>
      )}

      {form && (
        <MaterialModal
          edit={form.edit}
          subcategoryId={form.subcategoryId}
          tree={tree}
          tiers={tierList}
          disciplines={discList}
          materials={materials}
          onSaved={(id) => setPicked(id)}
          onClose={() => setForm(null)}
        />
      )}
    </div>
  )
}

function Chevron({ open, size, hidden }: { open: boolean; size: number; hidden?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 12 12"
      fill="none"
      stroke="#6c6e70"
      strokeWidth={1.6}
      strokeLinecap="round"
      style={{ transform: open ? 'rotate(90deg)' : 'none', flex: 'none', visibility: hidden ? 'hidden' : 'visible' }}
    >
      <path d="M4 2l4 4-4 4" />
    </svg>
  )
}

interface CardProps {
  m: Material
  where: { sub: CurriculumCategory; cat: CurriculumCategoryNode } | undefined
  tierName: string
  discNames: string[]
  materials: Material[]
  canUpdate: boolean
  busy: boolean
  onPick: (id: string) => void
  onToggleRequired: () => void
  onActivate: () => void
  onEdit: () => void
}

function MaterialCard({ m, where, tierName, discNames, materials, canUpdate, busy, onPick, onToggleRequired, onActivate, onEdit }: CardProps) {
  const look = m.is_active ? STATUS_LOOK.active : STATUS_LOOK.draft
  const measurement = m.measurement ?? where?.sub.default_measurement ?? 'rubric'
  const risk = RISK_LOOK[m.risk] ?? RISK_LOOK.low
  const byId = new Map(materials.map((x) => [x.id, x]))
  const prereqs = m.prerequisite_ids.map((id) => byId.get(id)).filter((x): x is Material => !!x)
  const unlocks = materials.filter((x) => x.prerequisite_ids.includes(m.id))

  return (
    <article className="kp-card" aria-label={m.name}>
      <div className="kp-card__head">
        <div className="kp-card__title">
          <span className="kp-mono kp-path">
            {`${m.code ? `${m.code} · ` : ''}${where?.cat.name ?? ''} › ${where?.sub.name ?? ''}`.toUpperCase()}
          </span>
          <h3 className="kp-card__name">{m.name}</h3>
        </div>
        <span className="kp-card__side">
          <span className="kp-mono kp-status" style={{ background: look.bg, color: look.fg }}>
            {look.label}
          </span>
          {canUpdate && (
            <button type="button" className="kp-btn kp-btn--sm" onClick={onEdit}>
              Ubah
            </button>
          )}
        </span>
      </div>

      {!m.is_active && (
        <div className="kp-draft">
          <div className="kp-draft__text">
            <b>Draft.</b> Belum terlihat oleh atlet dan belum bisa dipakai di sesi.
          </div>
          {canUpdate && (
            <button type="button" className="kp-dark" onClick={onActivate} disabled={busy}>
              Aktifkan
            </button>
          )}
        </div>
      )}

      <div className="kp-facts">
        <div className="kp-fact">
          <div className="kp-fact__label">Level</div>
          <div className="kp-fact__value">{tierName}</div>
        </div>
        <div className="kp-fact">
          <div className="kp-fact__label">Disiplin</div>
          <div className="kp-fact__value">{discNames.length ? discNames.join(', ') : 'Umum'}</div>
        </div>
        <div className="kp-fact">
          <div className="kp-fact__label">Cara ukur</div>
          <div className="kp-fact__value">{measurementLabel(measurement)}</div>
        </div>
        <div className="kp-fact">
          <div className="kp-fact__label">Modalitas</div>
          <div className="kp-fact__value">{m.modality ? MODALITY_LABEL[m.modality] : '—'}</div>
        </div>
        <div className="kp-fact">
          <div className="kp-fact__label">Kelompok usia</div>
          <div className="kp-fact__value">{m.age_group ? `${m.age_group} tahun` : 'Semua usia'}</div>
        </div>
        <div className="kp-fact kp-fact--switch">
          <div>
            <div className="kp-fact__label">Wajib naik level</div>
            <div className="kp-fact__value">{m.required ? 'Ya' : 'Tidak'}</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={m.required}
            aria-label="Wajib naik level"
            className="kp-switch"
            disabled={!canUpdate || busy}
            style={{ background: m.required ? ACCENT : '#dcdddd', justifyContent: m.required ? 'flex-end' : 'flex-start' }}
            onClick={onToggleRequired}
          >
            <span />
          </button>
        </div>
      </div>

      <section className="kp-sec">
        <h4 className="kp-mono kp-h">TUJUAN</h4>
        <p className="kp-objective">{m.objective || '—'}</p>
      </section>

      <div className="kp-two">
        <section className="kp-sec kp-sec--8">
          <h4 className="kp-mono kp-h">LANGKAH</h4>
          {m.steps.length ? (
            <ol className="kp-steps">
              {m.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          ) : (
            <span className="kp-none">—</span>
          )}
        </section>
        <section className="kp-sec kp-sec--8">
          <h4 className="kp-mono kp-h">KESALAHAN UMUM → ABA-ABA</h4>
          {m.mistakes.length ? (
            m.mistakes.map((x, i) => (
              <div key={i} className="kp-mistake">
                <span className="kp-mistake__m">{x.mistake}</span>
                <span className="kp-mistake__c">“{x.cue}”</span>
              </div>
            ))
          ) : (
            <span className="kp-none">—</span>
          )}
        </section>
      </div>

      <section className="kp-sec kp-sec--8">
        <h4 className="kp-mono kp-h">RUBRIK PENGUASAAN</h4>
        <div className="kp-rubric">
          {RUBRIC_LOOK.map(([label, bg, border, fg], i) => (
            <div key={label} className="kp-rubric__cell" style={{ background: bg, borderColor: border }}>
              <span className="kp-mono kp-rubric__label" style={{ color: fg }}>
                {label}
              </span>
              <span className="kp-rubric__text">{m.rubric[i] || '—'}</span>
            </div>
          ))}
        </div>
      </section>

      {m.safety_notes && (
        <section className="kp-sec kp-sec--8 kp-safety">
          <h4 className="kp-mono kp-h">CATATAN KESELAMATAN</h4>
          <p className="kp-safety__text">{m.safety_notes}</p>
        </section>
      )}

      <div className="kp-meta">
        <div className="kp-meta__item">
          <span className="kp-mono kp-h">RISIKO &amp; PELINDUNG</span>
          <span>
            <span className="kp-mono kp-risk" style={{ background: risk[1], color: risk[2] }}>
              {risk[0]}
            </span>{' '}
            {m.protective_gear || '—'}
          </span>
        </div>
        <div className="kp-meta__item">
          <span className="kp-mono kp-h">ALAT</span>
          <span>{m.equipment || '—'}</span>
        </div>
        <div className="kp-meta__item">
          <span className="kp-mono kp-h">DURASI · REPETISI</span>
          <span>{m.dose || '—'}</span>
        </div>
        <div className="kp-meta__item">
          <span className="kp-mono kp-h">VIDEO REFERENSI</span>
          {m.video_url ? (
            <a href={m.video_url} target="_blank" rel="noreferrer" className="kp-video">
              Tautan video ↗
            </a>
          ) : (
            <span>{m.video_note || '—'}</span>
          )}
        </div>
      </div>

      <section className="kp-sec kp-sec--8 kp-prereq">
        <h4 className="kp-mono kp-h">PRASYARAT · MEMBUKA MATERI</h4>
        <div className="kp-chain">
          {prereqs.length ? (
            prereqs.map((p) => (
              <button key={p.id} type="button" className="kp-chip kp-chip--grey" onClick={() => onPick(p.id)}>
                {p.code ? `${p.code} · ` : ''}
                {p.name}
              </button>
            ))
          ) : (
            <span className="kp-chip kp-chip--grey">Tanpa prasyarat</span>
          )}
          <span aria-hidden="true" className="kp-arrow">
            →
          </span>
          <span className="kp-chip kp-chip--self">Materi ini</span>
          <span aria-hidden="true" className="kp-arrow">
            →
          </span>
          {unlocks.map((u) => (
            <button key={u.id} type="button" className="kp-chip" onClick={() => onPick(u.id)}>
              {u.code ? `${u.code} · ` : ''}
              {u.name}
            </button>
          ))}
          {m.unlock_note && <span className="kp-chip">{m.unlock_note}</span>}
          {!unlocks.length && !m.unlock_note && <span className="kp-chip">Belum ada</span>}
        </div>
        {m.prerequisite_note && (
          <p className="kp-prereq-note">
            <span className="kp-mono kp-h">SYARAT LAIN</span> {m.prerequisite_note}
          </p>
        )}
        <span className="kp-note">Prasyarat tidak boleh melingkar dan tidak boleh dari level yang lebih tinggi.</span>
      </section>

      {m.sources && <Sources codes={m.sources} />}
    </article>
  )
}

/** Reference codes ("S1; S3") with the titles they stand for. */
function Sources({ codes }: { codes: string }) {
  const { data: refs = [] } = useReferences()
  const byCode = new Map(refs.map((r) => [r.code, r]))
  const list = codes.split(/[;,]/).map((c) => c.trim()).filter(Boolean)
  return (
    <section className="kp-sec kp-sec--8 kp-sources">
      <h4 className="kp-mono kp-h">SUMBER</h4>
      <ul className="kp-sources__list">
        {list.map((code) => {
          const ref = byCode.get(code)
          const label = ref ? `${ref.author ? `${ref.author} — ` : ''}${ref.title}${ref.year ? ` (${ref.year})` : ''}` : ''
          return (
            <li key={code}>
              <span className="kp-mono kp-sources__code">{code}</span>{' '}
              {ref?.url ? (
                <a href={ref.url} target="_blank" rel="noreferrer">
                  {label} ↗
                </a>
              ) : (
                label
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
