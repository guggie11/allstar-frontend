import { useDashboardSummary } from '@/features/sessions/queries'
import { hm as hmSl } from '@/pages/sesi-latihan/model'
import { dateNum, dayName, fullDateMono, weekGrid } from './model'
import './coach-dashboard.css'

const ATTENTION_LABEL: Record<string, { tag: string; bg: string; fg: string }> = {
  alpa_3x: { tag: 'ABSEN 3×', bg: '#fdece8', fg: '#c0402a' },
  health_letter: { tag: 'SURAT SEHAT', bg: '#fbf3dd', fg: '#96731a' },
}

export function CoachDashboardPage() {
  const { data, isLoading, isError, refetch } = useDashboardSummary()

  if (isLoading) {
    return (
      <div className="cd-page">
        <div className="cd-skel" />
        <div className="cd-skel" style={{ height: 220 }} />
      </div>
    )
  }
  if (isError || !data) {
    return (
      <div className="cd-page">
        <div role="alert" className="cd-error">
          Gagal memuat dashboard.{' '}
          <button type="button" className="cd-link" onClick={() => void refetch()}>Coba lagi</button>
        </div>
      </div>
    )
  }

  const now = new Date()
  const today = data.schedule.find((s) => s.session_id === data.today_session_id) ?? data.schedule.find((s) => s.is_today)
  const week = weekGrid(data.schedule, now)

  return (
    <div className="cd-page">
      <header className="cd-head">
        <span className="cd-mono cd-eyebrow">{fullDateMono(now.toISOString())}</span>
      </header>

      <section className="cd-hero">
        <div className="cd-hero__text">
          <h1 className="cd-h1">Halo, Coach</h1>
          <p className="cd-sub">
            {today ? `Sesi hari ini: ${today.program_name}, mulai ${hmSl(today.start_time)}.` : 'Tidak ada sesi terjadwal hari ini.'}
          </p>
        </div>
        <div className="cd-kpis">
          <div className="cd-kpi"><div className="cd-kpi__label">Atlet aktif</div><div className="cd-kpi__value">{data.kpi.active_athletes}</div></div>
          <div className="cd-kpi"><div className="cd-kpi__label">Kehadiran minggu ini</div><div className="cd-kpi__value">{data.kpi.attendance_pct_week != null ? `${data.kpi.attendance_pct_week}%` : '—'}</div></div>
          <div className="cd-kpi">
            <div className="cd-kpi__label">Sesi minggu ini</div>
            <div className="cd-kpi__value">{data.kpi.sessions_total}<span className="cd-mono cd-kpi__tag">{data.kpi.sessions_sent} SELESAI</span></div>
          </div>
        </div>
      </section>

      <div className="cd-grid">
        {today && (
          <div className="cd-c2 cd-today">
            <div className="cd-today__tag">
              <span className="cd-mono cd-today__badge">SESI HARI INI · MULAI {hmSl(today.start_time)}</span>
              <span className="cd-mono cd-today__day">{dayName(today.date).toUpperCase()}</span>
            </div>
            <div className="cd-today__main">
              <div>
                <h2 className="cd-h2">{today.program_name}</h2>
                <div className="cd-today__sub">{today.class_level_name}</div>
              </div>
              <div className="cd-today__time">
                <div className="cd-mono cd-today__hhmm">{hmSl(today.start_time)}–{hmSl(today.end_time)}</div>
                <div className="cd-today__venue">{today.venue_name ?? '—'}</div>
              </div>
            </div>
            <div className="cd-today__actions">
              <a href={`/sesi-latihan?sesi=${today.session_id}`} className="cd-today__cta">Mulai absensi ↗</a>
              <a href="/studio" className="cd-today__ghost">Rencana latihan</a>
            </div>
          </div>
        )}

        <div className="cd-c2 cd-classes">
          <div className="cd-section-head"><h2 className="cd-h2sm">Kelas</h2></div>
          <div className="cd-classes__list">
            {data.classes.map((c) => (
              <div key={c.class_level_id} className="cd-class">
                <div className="cd-class__top"><span className="cd-class__name">{c.name}</span></div>
                <div className="cd-class__count">{c.member_count}<span className="cd-class__unit">atlet</span></div>
                <div>
                  <div className="cd-class__att-row"><span>Kehadiran</span><span className="cd-mono">{c.attendance_pct_week != null ? `${c.attendance_pct_week}%` : '—'}</span></div>
                  <div className="cd-progress"><div className="cd-progress__fill" style={{ width: `${c.attendance_pct_week ?? 0}%` }} /></div>
                </div>
              </div>
            ))}
            {!data.classes.length && <p className="cd-muted">Belum ada kelas untuk coach ini.</p>}
          </div>
        </div>

        <div className="cd-c2 cd-week">
          <div className="cd-section-head"><h2 className="cd-h2sm">Jadwal minggu ini</h2></div>
          <div className="cd-week__grid">
            {week.map((d) => (
              <div key={d.date} className="cd-day">
                <div className="cd-day__name">{dayName(d.date)}</div>
                <div className="cd-mono cd-day__num">{dateNum(d.date)}</div>
                {d.sessions.map((s, i) => (
                  <div key={i} className="cd-day__sess" title={`${s.title} · ${s.time}`}>
                    <div className="cd-day__sess-title">{s.title}</div>
                    <div className="cd-mono cd-day__sess-time">{s.time}</div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>

        <div className="cd-alerts">
          <h2 className="cd-h2sm">Perlu perhatian</h2>
          {data.attention.map((a) => {
            const look = ATTENTION_LABEL[a.reason] ?? { tag: a.reason.toUpperCase(), bg: '#e9eaea', fg: '#4a4c4e' }
            return (
              <div key={`${a.athlete_id}-${a.reason}`} className="cd-alert">
                <span className="cd-mono cd-alert__tag" style={{ background: look.bg, color: look.fg }}>{look.tag}</span>
                <span className="cd-alert__title">{a.name}</span>
                <span className="cd-alert__note">{a.detail}</span>
              </div>
            )
          })}
          {!data.attention.length && <p className="cd-muted">Tidak ada yang perlu perhatian saat ini.</p>}
        </div>

        <div className="cd-levelup">
          <div className="cd-section-head"><h2 className="cd-h2sm">Uji level</h2></div>
          <p className="cd-muted">{data.uji_level.message}</p>
          {data.uji_level.available && (
            <a href="/studio" className="cd-levelup__cta">Atur penilaian</a>
          )}
        </div>
      </div>
    </div>
  )
}
