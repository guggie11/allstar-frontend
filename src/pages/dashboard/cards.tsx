import { useEffect, useState } from 'react'
import {
  ICONS,
  TRAINING_START_SECONDS,
  TRAINING_TARGET_SECONDS,
  athlete,
  levelProgress,
  records,
  schedule,
  tasks as initialTasks,
  weekHours,
  weekTotal,
  type IconName,
} from './athleteData'

function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={ICONS[name]} />
    </svg>
  )
}

export function AthletePhoto() {
  return (
    <figure className="ad-photo">
      <img
        src="/landing/hero-skater-800.webp"
        srcSet="/landing/hero-skater-800.webp 800w, /landing/hero-skater-1200.webp 1200w"
        sizes="(max-width: 720px) 92vw, (max-width: 1180px) 45vw, 22vw"
        alt={`Foto ${athlete.name} sedang meluncur`}
        width={800}
        height={533}
      />
      <figcaption>
        <div>
          <div className="ad-photo__name">{athlete.name}</div>
          <div className="ad-sub">{athlete.detail}</div>
        </div>
        <span className="ad-chip ad-mono">{athlete.points}</span>
      </figcaption>
    </figure>
  )
}

export function TrainingHours() {
  const peak = Math.max(...weekHours.map((d) => d.hours))
  const label = 'Jam latihan per hari: ' + weekHours.map((d) => `${d.name} ${String(d.hours).replace('.', ',')} jam`).join(', ')
  return (
    <section className="ad-card" aria-labelledby="ad-hours">
      <div className="ad-card__head">
        <h2 id="ad-hours">Jam latihan</h2>
        <button type="button" className="ad-round ad-round--sm" aria-label="Lihat detail jam latihan (segera tersedia)" title="Segera tersedia" disabled>
          ↗
        </button>
      </div>
      <div className="ad-hours__total">
        <b>{weekTotal}</b>
        <span className="ad-sub">minggu ini</span>
      </div>
      <ul className="ad-bars" role="img" aria-label={label}>
        {weekHours.map((d) => {
          const tone = d.hours === 0 ? ' ad-bars__bar--zero' : d.hours === peak ? ' ad-bars__bar--peak' : ''
          return (
            <li key={d.day}>
              <span className="ad-bars__tip ad-mono" style={{ visibility: d.tip ? 'visible' : 'hidden' }}>
                {d.tip ?? '-'}
              </span>
              <span className={`ad-bars__bar${tone}`} style={{ height: Math.max(6, d.hours * 50) }} />
              <span className="ad-bars__day ad-mono">{d.day}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

const RING = 2 * Math.PI * 70
const pad = (n: number) => String(n).padStart(2, '0')

function formatClock(total: number) {
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

export function TodayTraining() {
  const [elapsed, setElapsed] = useState(TRAINING_START_SECONDS)
  const [running, setRunning] = useState(false)

  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => setElapsed((e) => e + 1), 1000)
    return () => window.clearInterval(id)
  }, [running])

  const offset = RING * (1 - Math.min(1, elapsed / TRAINING_TARGET_SECONDS))
  return (
    <section className="ad-card" aria-labelledby="ad-today">
      <div className="ad-card__head">
        <h2 id="ad-today">Latihan hari ini</h2>
        <span className="ad-kicker ad-mono">TARGET {TRAINING_TARGET_SECONDS / 60} MNT</span>
      </div>
      <div className="ad-timer">
        <div className="ad-ring">
          <svg aria-hidden="true" width="176" height="176" viewBox="0 0 180 180">
            <circle cx="90" cy="90" r="84" fill="none" stroke="#a3a5a7" strokeWidth="2" strokeDasharray="1 6" />
            <circle cx="90" cy="90" r="70" fill="none" stroke="#e2e3e3" strokeWidth="12" />
            <circle className="ad-ring__arc" cx="90" cy="90" r="70" fill="none" stroke="var(--ad-accent)" strokeWidth="12" strokeLinecap="round" strokeDasharray={RING.toFixed(2)} strokeDashoffset={offset.toFixed(2)} />
          </svg>
          <div className="ad-ring__text">
            <span role="timer" className="ad-ring__clock ad-mono">
              {formatClock(elapsed)}
            </span>
            <span className="ad-sub">waktu latihan</span>
          </div>
        </div>
      </div>
      <div className="ad-timer__bar">
        <button type="button" className="ad-round" aria-label={running ? 'Jeda latihan' : 'Mulai latihan'} onClick={() => setRunning((r) => !r)}>
          {running ? (
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14">
              <path d="M3 2h3v10H3zM8 2h3v10H8z" fill="currentColor" />
            </svg>
          ) : (
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14">
              <path d="M3 1l10 6-10 6z" fill="currentColor" />
            </svg>
          )}
        </button>
        <button
          type="button"
          className="ad-round"
          aria-label="Ulang dari nol"
          onClick={() => {
            setRunning(false)
            setElapsed(0)
          }}
        >
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5" />
          </svg>
        </button>
        <span className={`ad-status ad-mono${running ? ' ad-status--on' : ''}`} aria-live="polite">
          {running ? 'BERJALAN' : 'DIJEDA'}
        </span>
      </div>
    </section>
  )
}

export function LevelProgress() {
  const [tasks, setTasks] = useState(initialTasks)
  const done = tasks.filter((t) => t.done).length
  return (
    <section className="ad-card ad-level" aria-labelledby="ad-level">
      <div className="ad-card__head">
        <h2 id="ad-level">Menuju {levelProgress.target}</h2>
        <span className="ad-big">{levelProgress.percent}</span>
      </div>
      <ul className="ad-level__parts">
        {levelProgress.parts.map((p) => (
          <li key={p.label}>
            <div className="ad-level__pct ad-mono">{p.value}</div>
            <div className={`ad-level__bar ad-level__bar--${p.tone}`} aria-label={`${p.label} ${p.value}`} role="img">
              {p.label}
            </div>
          </li>
        ))}
      </ul>
      <div className="ad-level__note">
        <i aria-hidden="true" />
        Ketahanan · uji level <b className="ad-mono">{levelProgress.nextTest}</b>
      </div>
      <div className="ad-tasks">
        <div className="ad-tasks__head">
          <h3>Tugas latihan</h3>
          <span className="ad-tasks__count" aria-label={`${done} dari ${tasks.length} selesai`}>
            {done}/{tasks.length}
          </span>
        </div>
        <ul>
          {tasks.map((t, i) => (
            <li key={t.title} className={`ad-task${t.done ? ' ad-task--done' : ''}`}>
              <span className="ad-task__icon" aria-hidden="true">
                <Icon name={t.icon} />
              </span>
              <div className="ad-task__text">
                <div className="ad-task__title">{t.title}</div>
                <div className="ad-task__when ad-mono">{t.when}</div>
              </div>
              <button
                type="button"
                className="ad-check"
                aria-pressed={t.done}
                aria-label={`Tandai selesai: ${t.title}`}
                onClick={() => setTasks((all) => all.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))}
              >
                <span>
                  <svg aria-hidden="true" width="12" height="12" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                    <path d="M2 7l3 3 7-7" />
                  </svg>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export function Records() {
  const [open, setOpen] = useState<string | null>(records[0].id)
  return (
    <section className="ad-card ad-records" aria-label="Catatan atlet">
      {records.map((r) => {
        const isOpen = open === r.id
        return (
          <div key={r.id} className="ad-record">
            <h3>
              <button type="button" className="ad-record__btn" aria-expanded={isOpen} aria-controls={`ad-rec-${r.id}`} onClick={() => setOpen(isOpen ? null : r.id)}>
                <span>{r.title}</span>
                <span className={`ad-pill ad-pill--${r.tone} ad-mono`}>{r.pill}</span>
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#6c6e70" strokeWidth="1.6" strokeLinecap="round">
                  <path d="M2 5l5 5 5-5" />
                </svg>
              </button>
            </h3>
            {isOpen && (
              <div id={`ad-rec-${r.id}`} className="ad-record__body">
                <span className="ad-record__icon" aria-hidden="true">
                  <Icon name={r.icon} size={18} />
                </span>
                <div>
                  <div className="ad-record__line1">{r.line1}</div>
                  <div className="ad-sub">{r.line2}</div>
                </div>
              </div>
            )}
          </div>
        )
      })}
    </section>
  )
}

export function WeekSchedule() {
  return (
    <section className="ad-card ad-schedule" aria-labelledby="ad-schedule">
      <div className="ad-card__head">
        <span className="ad-pager ad-mono" aria-hidden="true">
          ‹ {schedule.prev}
        </span>
        <h2 id="ad-schedule">{schedule.title}</h2>
        <span className="ad-pager ad-mono" aria-hidden="true">
          {schedule.next} ›
        </span>
      </div>
      <div className="ad-week">
        <div />
        {schedule.days.map((d) => (
          <div key={d.date} className={`ad-week__day${'highlight' in d && d.highlight ? ' ad-week__day--today' : ''}`}>
            <span>{d.name}</span>
            <br />
            <span className="ad-mono">{d.date}</span>
          </div>
        ))}
        {schedule.hours.map((h, i) => (
          <div key={h} className="ad-week__hour ad-mono" style={{ gridRow: i + 2 }}>
            {h}
          </div>
        ))}
        {schedule.events.map((e) => (
          <div
            key={e.title}
            className={`ad-event ad-event--${e.tone}`}
            style={{ gridColumn: `${e.col + 2} / span ${e.span}`, gridRow: e.row + 2 }}
            title={`${e.title} · ${e.meta}`}
          >
            <div className="ad-event__title">{e.title}</div>
            <div className="ad-event__meta ad-mono">{e.meta}</div>
          </div>
        ))}
      </div>
      {/* Phones: the week grid is too narrow, so the same events read as a list. */}
      <ol className="ad-agenda">
        {schedule.events.map((e) => {
          const day = schedule.days[e.col]
          return (
            <li key={e.title} className={`ad-agenda__item ad-event--${e.tone}`}>
              <span className="ad-agenda__day ad-mono">
                {day.name.toUpperCase()}
                <b>{day.date}</b>
              </span>
              <span className="ad-agenda__text">
                <span className="ad-agenda__title">{e.title}</span>
                <span className="ad-agenda__meta ad-mono">{e.meta}</span>
              </span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
