import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { usePermission } from '@/features/auth/usePermission'
import {
  type ClassLevel,
  type Discipline,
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
import { KIND_STRIPE, ladderOrder, scheduleFor, tierLook } from './model'
import './training.css'

const NO_ATHLETES = 'BELUM ADA DATA ATLET'

/** Kelola pelatihan (design v3, board 09). */
export function TrainingPage() {
  const { data: levelList = [] } = classLevels.useList()
  const { data: tierList = [] } = tiers.useList()
  const { data: programList = [] } = programs.useList()
  const { data: discList = [] } = disciplines.useList()
  const { data: venueList = [] } = venues.useList()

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
        tiersById={new Map(tierList.map((t) => [t.id, t]))}
        discs={activeDiscs}
        programsFor={(levelId) =>
          programList
            .filter((p) => p.is_active && p.level_ids.includes(levelId))
            .map((p) => ({
              id: p.id,
              name: p.name,
              when: scheduleFor(p, levelId, venueList),
              stripe: KIND_STRIPE[p.kind] ?? KIND_STRIPE.regular,
            }))
        }
      />

      <section className="tp-master" id="kelola-master-data" aria-labelledby="tp-master-title">
        <div className="tp-master__head">
          <h2 id="tp-master-title" className="tp-master__title">
            Kelola master data
          </h2>
          <span className="tp-master__desc">
            Tambah, ubah, dan hapus level, program, kategori, tempat, dan kurikulum.
          </span>
        </div>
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
  tiersById: Map<string, { name: string; color: string | null }>
  discs: Discipline[]
  programsFor: (levelId: string) => { id: string; name: string; when: string; stripe: string }[]
}

function LadderSection({ ladder, tiersById, discs, programsFor }: LadderProps) {
  const [filter, setFilter] = useState('all')
  const [picked, setPicked] = useState<string | null>(null)

  const inFilter = (l: ClassLevel, f: string) => f === 'all' || l.discipline_ids.includes(f)
  const shown = ladder.filter((l) => inFilter(l, filter))
  // Only a class the ladder shows can be open: one that leaves the filter
  // (its discipline was just removed) hands over to the first one shown.
  const selected = shown.find((l) => l.id === picked) ?? shown[0]

  const chips = [{ id: 'all', name: 'Semua' }, ...discs].map((d) => ({
    ...d,
    n: ladder.filter((l) => inFilter(l, d.id)).length,
  }))

  const pickFilter = (f: string) => {
    setFilter(f)
    const keep = ladder.find((l) => l.id === selected?.id && inFilter(l, f))
    if (!keep) setPicked(ladder.find((l) => inFilter(l, f))?.id ?? null)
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
            const index = ladder.indexOf(l)
            const tier = tiersById.get(l.tier_id)
            const look = tierLook(tier?.color)
            const on = l.id === selected?.id
            const top = index === ladder.length - 1
            return (
              <li key={l.id} className="tp-step">
                <button
                  type="button"
                  className={`tp-step__card${on ? ' tp-step__card--on' : ''}`}
                  aria-pressed={on}
                  onClick={() => setPicked(l.id)}
                >
                  <span className="tp-step__row">
                    <span className="tp-step__no">L{index + 1}</span>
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
