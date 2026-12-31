import { useState } from 'react'
import { Star } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { usePermission } from '@/features/auth/usePermission'
import {
  type ClassLevel,
  type Discipline,
  type Program,
  type Venue,
  classLevels,
  disciplines,
  programs,
  tiers,
  venues,
} from '@/features/training/queries'
import { apiMessage } from '@/pages/curriculum/model'
import { isOverCapacity } from '@/features/members/model'
import { MasterDataTabs } from '@/pages/master-data'
import '@/pages/master-data/master-data.css'
import { KIND_STRIPE, ladderOrder, levelMarks, tierLook, weeklySlots, type WeekChip } from './model'
import './training.css'

const NO_ATHLETES = 'BELUM ADA DATA ATLET'
const DAY_NAMES = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu']
const VENUE_COLORS = ['#1b1c1e', '#d8452a', '#5b87a8', '#c99a1f', '#2e9e6b']

/** Kelola pelatihan (design v3, board 09). */
export function TrainingPage() {
  const { data: levelList = [] } = classLevels.useList()
  const { data: tierList = [] } = tiers.useList()
  const { data: programList = [] } = programs.useList()
  const { data: discList = [] } = disciplines.useList()
  const { data: venueList = [] } = venues.useList()
  const [pickedLevel, setPickedLevel] = useState<string | null>(null)

  const ladder = ladderOrder(levelList, tierList)
  const totalSeats = ladder.reduce((n, l) => n + (l.capacity ?? 0), 0)
  const totalMembers = ladder.reduce((n, l) => n + l.member_count, 0)
  const activePrograms = programList.filter((p) => p.is_active).length
  const activeDiscs = discList.filter((d) => d.is_active)
  const nearFull = ladder.filter((l) => l.capacity && l.member_count >= l.capacity)

  const scrollToMaster = (e: React.MouseEvent) => {
    e.preventDefault()
    document.getElementById('kelola-master-data')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="tp-page">
      <header className="tp-head">
        <div className="tp-head__text">
          <span className="tp-eyebrow">LEVEL · PROGRAM · DISIPLIN</span>
          <h1 className="tp-h1">Kelola pelatihan</h1>
        </div>
        <a className="tp-cta" href="#kelola-master-data" onClick={scrollToMaster}>
          Kelola data master ↓
        </a>
      </header>

      <section className="tp-kpis" aria-label="Ringkasan">
        <Kpi
          label="Total atlet"
          value={String(totalMembers)}
          note={tierList.map((t) => `${t.name.toUpperCase()} ${ladder.filter((l) => l.tier_id === t.id).reduce((n, l) => n + l.member_count, 0)}`).join(' · ') || NO_ATHLETES}
        >
          <div className="tp-track" aria-hidden="true" />
        </Kpi>
        <Kpi label="Kapasitas terisi" value={totalSeats ? `${Math.round((totalMembers / totalSeats) * 100)}%` : '—'} note={`${totalMembers} DARI ${totalSeats} KURSI`}>
          <div className="tp-track" aria-hidden="true">
            <div className="tp-track__fill" style={{ width: totalSeats ? `${Math.min(100, Math.round((totalMembers / totalSeats) * 100))}%` : '0%' }} />
          </div>
        </Kpi>
        <Kpi label="Siap naik level" value="—" note="MENUNGGU DATA ABSENSI & PENILAIAN" />
        <Kpi
          label="Program aktif"
          value={`${activePrograms} / ${programList.length}`}
          note={`${activeDiscs.length} DISIPLIN AKTIF`}
        />
        <Kpi
          label="Hampir penuh"
          value={String(nearFull.length)}
          note={nearFull.length ? nearFull.map((l) => l.name.toUpperCase()).join(', ') : 'SEMUA MASIH LONGGAR'}
        />
      </section>

      <LadderSection
        ladder={ladder}
        marks={levelMarks(levelList, tierList)}
        tiersById={new Map(tierList.map((t) => [t.id, t]))}
        discs={activeDiscs}
        pickedLevel={pickedLevel}
        onPickLevel={setPickedLevel}
        programsFor={(levelId) => {
          const level = ladder.find((l) => l.id === levelId)
          const stripeByProgram = new Map(programList.map((p) => [p.id, KIND_STRIPE[p.kind] ?? KIND_STRIPE.regular]))
          return (level?.program_schedules ?? []).map((ps) => ({
            id: ps.program_id,
            name: ps.program_name,
            when: ps.text,
            stripe: stripeByProgram.get(ps.program_id) ?? KIND_STRIPE.regular,
          }))
        }}
      />

      <WeeklyCalendar
        programList={programList}
        levelList={levelList}
        ladder={ladder}
        venueList={venueList}
        onPickLevel={setPickedLevel}
      />

      <section className="tp-master" id="kelola-master-data" aria-label="Kelola master data">
        <MasterDataTabs />
      </section>
    </div>
  )
}

function Kpi(props: { label: string; value: string; note: string; children?: React.ReactNode }) {
  return (
    <div className="tp-kpi">
      <span className="tp-kpi__label">{props.label}</span>
      <span className="tp-kpi__value">{props.value}</span>
      {props.children}
      <span className="tp-kpi__note">{props.note}</span>
    </div>
  )
}

interface LadderProps {
  ladder: ClassLevel[]
  marks: Map<string, number | 'top'>
  tiersById: Map<string, { name: string; color: string | null }>
  discs: Discipline[]
  pickedLevel: string | null
  onPickLevel: (id: string | null) => void
  programsFor: (levelId: string) => { id: string; name: string; when: string; stripe: string }[]
}

function LadderSection({ ladder, marks, tiersById, discs, pickedLevel, onPickLevel, programsFor }: LadderProps) {
  const [filter, setFilter] = useState('all')

  const inFilter = (l: ClassLevel, f: string) => f === 'all' || l.discipline_ids.includes(f)
  const shown = ladder.filter((l) => inFilter(l, filter))
  // Only a class the ladder shows can be open: one that leaves the filter
  // (its discipline was just removed) hands over to the first one shown.
  const selected = shown.find((l) => l.id === pickedLevel) ?? shown[0]

  const chips = [{ id: 'all', name: 'Semua' }, ...discs].map((d) => ({
    ...d,
    n: ladder.filter((l) => inFilter(l, d.id)).length,
  }))

  const pickFilter = (f: string) => {
    setFilter(f)
    const keep = ladder.find((l) => l.id === selected?.id && inFilter(l, f))
    if (!keep) onPickLevel(ladder.find((l) => inFilter(l, f))?.id ?? null)
  }

  return (
    <section className="tp-panel" aria-labelledby="tp-ladder-title">
      <div className="tp-panel__head">
        <h2 id="tp-ladder-title" className="tp-panel__title">
          Jenjang leveling
        </h2>
        <span className="tp-panel__hint">Urutan naik level. Klik satu tahap untuk melihat syarat dan atletnya.</span>
      </div>

      <div className="tp-seg" role="group" aria-label="Saring menurut disiplin">
        {chips.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`tp-seg__item${filter === c.id ? ' tp-seg__item--on' : ''}`}
            aria-pressed={filter === c.id}
            onClick={() => pickFilter(c.id)}
          >
            <span>{c.name}</span>
            <span className="tp-seg__n">{c.n}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="tp-empty">Belum ada level untuk disiplin ini.</p>
      ) : (
        <ol className="tp-ladder">
          {shown.map((l, j) => {
            const tier = tiersById.get(l.tier_id)
            const look = tierLook(tier?.color)
            const on = l.id === selected?.id
            // Same rule as the star mark: every level of the highest tier is a top level.
            const top = marks.get(l.id) === 'top'
            return (
              <li key={l.id} className="tp-step">
                <button
                  type="button"
                  className={`tp-step__card${on ? ' tp-step__card--on' : ''}`}
                  aria-pressed={on}
                  onClick={() => onPickLevel(l.id)}
                >
                  <span className="tp-step__row">
                    <span className="tp-step__no">
                      {marks.get(l.id) === 'top' ? (
                        <span role="img" aria-label="Level tertinggi" style={{ display: 'inline-flex' }}>
                          <Star size={11} fill="currentColor" aria-hidden="true" />
                        </span>
                      ) : (
                        marks.get(l.id)
                      )}
                    </span>
                    <span className="tp-badge" style={{ background: look.soft, color: look.text }}>
                      {(tier?.name ?? '').toUpperCase()}
                    </span>
                  </span>
                  <span className="tp-step__name">{l.name}</span>
                  <span className="tp-bar" aria-hidden="true">
                    <span
                      style={{
                        width: l.capacity ? `${Math.min(100, Math.round((l.member_count / l.capacity) * 100))}%` : '0%',
                        background: isOverCapacity(l.member_count, l.capacity) ? '#c0402a' : look.bar,
                      }}
                    />
                  </span>
                  <span className="tp-step__row">
                    <span className="tp-step__count">{l.member_count}/{l.capacity ?? '—'}</span>
                    <span className="tp-step__ready">{top ? 'Level puncak' : '—'}</span>
                  </span>
                </button>
                <span className="tp-step__arrow" aria-hidden="true" style={{ visibility: j === shown.length - 1 ? 'hidden' : 'visible' }}>
                  →
                </span>
              </li>
            )
          })}
        </ol>
      )}

      {selected && (
        <div className="tp-detail">
          <Requirements key={selected.id} level={selected} next={ladder[ladder.indexOf(selected) + 1]} />
          <LevelCard
            level={selected}
            tier={tiersById.get(selected.tier_id)}
            discs={discs}
            programs={programsFor(selected.id)}
          />
        </div>
      )}
    </section>
  )
}

function Requirements({ level, next }: { level: ClassLevel; next: ClassLevel | undefined }) {
  const canUpdate = usePermission('training.update')
  const update = classLevels.useUpdate()
  const [draft, setDraft] = useState<null | { att: string; mat: string; months: string; exam: boolean }>(null)
  const [error, setError] = useState<string | null>(null)

  if (!next) {
    return (
      <div className="tp-card tp-req">
        <div className="tp-req__head">
          <span className="tp-req__title">Syarat naik level</span>
        </div>
        <p className="tp-req__top">{level.name} adalah level puncak, tanpa syarat naik.</p>
      </div>
    )
  }

  const startEdit = () => {
    setError(null)
    setDraft({
      att: String(level.promo_attendance_pct),
      mat: String(level.promo_material_pct),
      months: String(level.promo_min_months),
      exam: level.promo_exam,
    })
  }
  const save = async () => {
    if (!draft) return
    const nums = [draft.att, draft.mat, draft.months].map((v) => Number(v))
    if (nums.some((n) => !Number.isInteger(n) || n < 0) || nums[0] > 100 || nums[1] > 100) {
      setError('Persen harus 0–100 dan bulan bilangan bulat.')
      return
    }
    try {
      await update.mutateAsync({
        id: level.id,
        promo_attendance_pct: nums[0],
        promo_material_pct: nums[1],
        promo_min_months: nums[2],
        promo_exam: draft.exam,
      })
      setDraft(null)
    } catch (e) {
      setError(apiMessage(e, 'Gagal menyimpan syarat.'))
    }
  }

  const rows: { mark: React.ReactNode; text: string }[] = draft
    ? [
        { mark: <NumberInput label="Kehadiran minimal (%)" value={draft.att} onChange={(att) => setDraft({ ...draft, att })} suffix="%" />, text: 'Kehadiran minimal 3 bulan terakhir' },
        { mark: <NumberInput label="Materi wajib dikuasai (%)" value={draft.mat} onChange={(mat) => setDraft({ ...draft, mat })} suffix="%" />, text: 'Materi wajib level ini dikuasai (status Mahir di Kurikulum)' },
        { mark: <NumberInput label="Masa minimal (bulan)" value={draft.months} onChange={(months) => setDraft({ ...draft, months })} suffix="bln" />, text: 'Masa minimal di level ini' },
        {
          mark: (
            <button
              type="button"
              role="switch"
              aria-checked={draft.exam}
              aria-label="Wajib uji level"
              className={`md-switch${draft.exam ? ' md-switch--on' : ''}`}
              onClick={() => setDraft({ ...draft, exam: !draft.exam })}
            >
              <span />
            </button>
          ),
          text: draft.exam ? 'Lulus uji kenaikan level oleh coach' : 'Tanpa uji, cukup rekomendasi coach',
        },
      ]
    : [
        { mark: `${level.promo_attendance_pct}%`, text: 'Kehadiran minimal 3 bulan terakhir' },
        { mark: `${level.promo_material_pct}%`, text: 'Materi wajib level ini dikuasai (status Mahir di Kurikulum)' },
        { mark: `${level.promo_min_months} bln`, text: 'Masa minimal di level ini' },
        {
          mark: level.promo_exam ? 'Wajib' : '—',
          text: level.promo_exam ? 'Lulus uji kenaikan level oleh coach' : 'Tanpa uji, cukup rekomendasi coach',
        },
      ]

  return (
    <div className="tp-card tp-req">
      <div className="tp-req__head">
        <span className="tp-req__title">
          Syarat naik dari {level.name} ke {next.name}
        </span>
        {canUpdate &&
          (draft ? (
            <span className="tp-req__actions">
              <button type="button" className="tp-btn" onClick={() => setDraft(null)}>
                Batal
              </button>
              <button type="button" className="tp-btn tp-btn--dark" onClick={save} disabled={update.isPending}>
                Selesai
              </button>
            </span>
          ) : (
            <button type="button" className="tp-btn" onClick={startEdit}>
              Ubah syarat
            </button>
          ))}
      </div>
      {error && (
        <p role="alert" className="md-alert">
          {error}
        </p>
      )}
      <ul className={`tp-req__list${draft ? ' tp-req__list--edit' : ''}`}>
        {rows.map((r) => (
          <li key={r.text.slice(0, 12)} className="tp-req__row">
            <span className="tp-req__mark">{r.mark}</span>
            <span>{r.text}</span>
          </li>
        ))}
      </ul>
      <div className="tp-spread">
        <span className="tp-mono-label">SEBARAN PROGRES ATLET DI {level.name.toUpperCase()}</span>
        <div className="tp-spread__bar" aria-hidden="true" />
        <span className="tp-spread__legend">
          <span>
            Baru mulai <b>—</b>
          </span>
          <span>
            Sedang berjalan <b>—</b>
          </span>
          <span className="tp-good">
            Siap naik <b>—</b>
          </span>
        </span>
        <span className="tp-spread__note">Terisi setelah atlet ditempatkan di level dan absensi berjalan.</span>
      </div>
    </div>
  )
}

function NumberInput(props: { label: string; value: string; suffix: string; onChange: (v: string) => void }) {
  return (
    <span className="tp-num">
      <input
        type="number"
        inputMode="numeric"
        min={0}
        aria-label={props.label}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
      />
      <span>{props.suffix}</span>
    </span>
  )
}

interface CardProps {
  level: ClassLevel
  tier: { name: string; color: string | null } | undefined
  discs: Discipline[]
  programs: { id: string; name: string; when: string; stripe: string }[]
}

function LevelCard({ level, tier, discs, programs: rows }: CardProps) {
  const canUpdate = usePermission('training.update')
  const update = classLevels.useUpdate()
  const qc = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const look = tierLook(tier?.color)

  const toggle = async (id: string) => {
    setError(null)
    // Start from the newest copy in the cache, not the prop this render
    // received: a toggle saved a moment ago may not have reached it yet.
    const cached = qc
      .getQueryData<ClassLevel[]>(['training', 'class-levels'])
      ?.find((l) => l.id === level.id)
    const current = cached?.discipline_ids ?? level.discipline_ids
    const on = current.includes(id)
    try {
      await update.mutateAsync({
        id: level.id,
        discipline_ids: on ? current.filter((x) => x !== id) : [...current, id],
      })
    } catch (e) {
      setError(apiMessage(e, 'Gagal mengubah disiplin.'))
    }
  }

  return (
    <div className="tp-card tp-level">
      <div className="tp-level__head">
        <div className="tp-level__id">
          <span className="tp-badge tp-badge--lg" style={{ background: look.soft, color: look.text }}>
            {(tier?.name ?? '').toUpperCase()}
          </span>
          <span className="tp-level__name">
            {level.name}
            {level.alias && <span className="tp-level__alias"> ({level.alias})</span>}
          </span>
          <span className="tp-level__coach">
            Coach: {level.coaches.length ? level.coaches.map((c) => c.name).join(', ') : 'belum ditentukan'}
          </span>
        </div>
        <span className="tp-level__count">{level.member_count}/{level.capacity ?? '—'}</span>
      </div>
      <div className="tp-level__sessions">
        <span className="tp-mono-label">{level.sessions_per_month ? `${level.sessions_per_month} SESI/BULAN` : 'SESI/BULAN BELUM DIATUR'}</span>
      </div>

      <div className="tp-chips" role="group" aria-label={`Disiplin ${level.name}`}>
        {discs.map((d) => {
          const on = level.discipline_ids.includes(d.id)
          return (
            <button
              key={d.id}
              type="button"
              className={`tp-chip${on ? ' tp-chip--on' : ''}`}
              aria-pressed={on}
              disabled={!canUpdate || update.isPending}
              onClick={() => toggle(d.id)}
            >
              {on ? '✓' : '+'} {d.name}
            </button>
          )
        })}
      </div>
      {error && (
        <p role="alert" className="md-alert">
          {error}
        </p>
      )}

      <div className="tp-sched">
        {rows.length === 0 && <p className="tp-empty">Belum ikut program aktif mana pun.</p>}
        {rows.map((p) => (
          <div key={p.id} className="tp-sched__row">
            <span className="tp-sched__stripe" style={{ background: p.stripe }} />
            <span className="tp-sched__text">
              <span className="tp-sched__name">{p.name}</span>
              <span className="tp-sched__when">{p.when}</span>
            </span>
          </div>
        ))}
      </div>

      <div className="tp-ready">
        <span className="tp-mono-label">SIAP NAIK</span>
        <div className="tp-ready__row">
          <span className="tp-avatar tp-avatar--empty">—</span>
          <span>Belum ada atlet yang memenuhi syarat</span>
        </div>
      </div>
    </div>
  )
}

// ── Weekly calendar (owner request, section 3 of the contract) ─────────────

interface WeeklyProps {
  programList: Program[]
  levelList: Pick<ClassLevel, 'id' | 'name'>[]
  /** The class ladder in order — tie-breaks same-time chips (review B1). */
  ladder: Pick<ClassLevel, 'id'>[]
  venueList: Venue[]
  onPickLevel: (id: string | null) => void
}

function WeeklyCalendar({ programList, levelList, ladder, venueList, onPickLevel }: WeeklyProps) {
  const [venueId, setVenueId] = useState<string | null>(null)
  const [programId, setProgramId] = useState<string | null>(null)
  const days = weeklySlots(programList, levelList, venueList, { venueId, programId }, ladder)
  const venueColor = new Map(venueList.map((v, i) => [v.id, VENUE_COLORS[i % VENUE_COLORS.length]]))
  const hasAny = days.some((d) => d.length > 0)

  const pick = (chip: WeekChip) => {
    if (!chip.levelId) return
    onPickLevel(chip.levelId)
    document.querySelector('.tp-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <section className="tp-panel tp-week" aria-labelledby="tp-week-title">
      <div className="tp-panel__head">
        <h2 id="tp-week-title" className="tp-panel__title">
          Jadwal mingguan
        </h2>
        <span className="tp-panel__hint">Semua kelas dari program yang aktif, Senin–Minggu.</span>
      </div>

      <div className="tp-week__filters">
        <label className="tp-week__filter">
          <span>Tempat</span>
          <select value={venueId ?? ''} onChange={(e) => setVenueId(e.target.value || null)}>
            <option value="">Semua tempat</option>
            {venueList.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
        <label className="tp-week__filter">
          <span>Program</span>
          <select value={programId ?? ''} onChange={(e) => setProgramId(e.target.value || null)}>
            <option value="">Semua program</option>
            {programList.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {!hasAny ? (
        <p className="tp-empty">Belum ada jadwal program untuk ditampilkan.</p>
      ) : (
        <div className="tp-week__grid">
          {days.map((chips, i) => (
            <div key={i} className="tp-week__day">
              <span className="tp-week__dayname">{DAY_NAMES[i]}</span>
              {chips.length === 0 && <span className="tp-week__none">—</span>}
              {chips.map((c, j) => {
                const color = c.venueId ? (venueColor.get(c.venueId) ?? '#6c6e70') : '#6c6e70'
                const clickable = !!c.levelId
                return (
                  <button
                    key={`${c.programId}-${j}`}
                    type="button"
                    className="tp-week__chip"
                    style={{ background: color }}
                    disabled={!clickable}
                    aria-label={`${c.programName} · ${c.levelLabel} · ${c.time}${c.venueId ? ` · ${c.venueName}` : ''}`}
                    onClick={() => pick(c)}
                  >
                    <span className="tp-week__chip-title">
                      {c.programName} · {c.levelLabel}
                    </span>
                    <span className="tp-week__chip-time">{c.time}</span>
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      )}

      {venueList.length > 0 && (
        <div className="tp-week__legend">
          {venueList.map((v) => (
            <span key={v.id} className="tp-week__legend-item">
              <span className="tp-week__legend-dot" style={{ background: venueColor.get(v.id) }} />
              {v.name}
            </span>
          ))}
        </div>
      )}
    </section>
  )
}
