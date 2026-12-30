import { useRef, useState } from 'react'
import { useDashboardSummary, useCheckIn, useIzin, useUndoCheckIn, useSendReminder } from '@/features/sessions/queries'
import type { DashboardTodayAthlete, DashboardTodaySession } from '@/features/sessions/queries'
import { hm as hmSl, initials, isEditable, isPreWindow } from '@/pages/sesi-latihan/model'
import { apiMessage } from '@/pages/curriculum/model'
import {
  attentionWithoutHealthLetter,
  canSendReminder,
  dateNum,
  dayName,
  formatDelta,
  fullDateMono,
  heroConfirmedCount,
  nextCycleAction,
  visibleRosterRows,
  weekGrid,
} from './model'
import './coach-dashboard.css'

const ATTENTION_LABEL: Record<string, { tag: string; bg: string; fg: string }> = {
  alpa_3x: { tag: 'ABSEN 3×', bg: '#fdece8', fg: '#c0402a' },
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
  const attention = attentionWithoutHealthLetter(data.attention)
  const activeDelta = formatDelta(data.kpi.active_athletes_delta)
  const attendanceDelta = formatDelta(data.kpi.attendance_pct_week_delta, '%')

  return (
    <div className="cd-page">
      <header className="cd-head">
        <span className="cd-mono cd-eyebrow">{fullDateMono(now.toISOString())}</span>
        {/* Deviation (kontrak item 6): the sidebar is the shared app layout
            used by every role, so "Buat Sesi Latihan" lives in the
            dashboard header instead of the design's coach-only rail. */}
        <a href="/studio" className="cd-head__cta">Buat Sesi Latihan <span aria-hidden="true">＋</span></a>
      </header>

      <section className="cd-hero">
        <div className="cd-hero__text">
          <h1 className="cd-h1">Halo, Coach</h1>
          <p className="cd-sub">
            {today ? `Sesi hari ini: ${today.program_name}, mulai ${hmSl(today.start_time)}.` : 'Tidak ada sesi terjadwal hari ini.'}
          </p>
        </div>
        <div className="cd-kpis">
          <div className="cd-kpi">
            <div className="cd-kpi__label">Atlet aktif</div>
            <div className="cd-kpi__value">
              {data.kpi.active_athletes}
              {activeDelta && <span className="cd-mono cd-kpi__delta cd-kpi__delta--good">{activeDelta}</span>}
            </div>
          </div>
          <div className="cd-kpi">
            <div className="cd-kpi__label">Kehadiran minggu ini</div>
            <div className="cd-kpi__value">
              {data.kpi.attendance_pct_week != null ? `${data.kpi.attendance_pct_week}%` : '—'}
              {attendanceDelta && <span className="cd-mono cd-kpi__delta">{attendanceDelta}</span>}
            </div>
          </div>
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
                <div className="cd-today__sub">
                  {today.class_level_name === 'Semua level' ? 'Semua kelas' : today.class_level_name}
                </div>
              </div>
              <div className="cd-today__time">
                <div className="cd-mono cd-today__hhmm">{hmSl(today.start_time)}–{hmSl(today.end_time)}</div>
                <div className="cd-today__venue">{today.venue_name ?? '—'}</div>
              </div>
            </div>
            {data.today && data.today.session_id === today.session_id && (
              <div className="cd-today__stats">
                <div className="cd-today__stat"><div className="cd-today__stat-label">Terdaftar</div><div className="cd-today__stat-value">{data.today.roster_count}</div></div>
                <div className="cd-today__stat"><div className="cd-today__stat-label">Konfirmasi hadir</div><div className="cd-today__stat-value">{heroConfirmedCount(data.today)}</div></div>
                <div className="cd-today__stat"><div className="cd-today__stat-label">Izin</div><div className="cd-today__stat-value">{data.today.izin_count}</div></div>
              </div>
            )}
            <div className="cd-today__actions">
              <a href={`/sesi-latihan?sesi=${today.session_id}`} className="cd-today__cta">Mulai absensi ↗</a>
              {data.today && data.today.session_id === today.session_id && (
                <ReminderButton session={data.today} />
              )}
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

        {data.today && <AbsensiMalamIni session={data.today} />}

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
          {attention.map((a) => {
            const look = ATTENTION_LABEL[a.reason] ?? { tag: a.reason.toUpperCase(), bg: '#e9eaea', fg: '#4a4c4e' }
            return (
              <div key={`${a.athlete_id}-${a.reason}`} className="cd-alert">
                <span className="cd-mono cd-alert__tag" style={{ background: look.bg, color: look.fg }}>{look.tag}</span>
                <span className="cd-alert__title">{a.name}</span>
                <span className="cd-alert__note">{a.detail}</span>
              </div>
            )
          })}
          {!attention.length && <p className="cd-muted">Tidak ada yang perlu perhatian saat ini.</p>}
        </div>

        <div className="cd-levelup">
          <div className="cd-section-head"><h2 className="cd-h2sm">Uji level</h2></div>
          <p className="cd-muted">{data.uji_level.message}</p>
          {data.uji_level.available && (
            <a href="/studio" className="cd-levelup__cta">Atur penilaian</a>
          )}
        </div>

        {/* Deviation (kontrak item 6): "LOKASI LATIHAN" moved from the
            (shared, role-agnostic) sidebar into the dashboard body. */}
        <div className="cd-venues">
          <h2 className="cd-h2sm">Lokasi latihan</h2>
          {data.venues.map((v) => (
            <div key={v.name} className="cd-venue">
              <div className="cd-venue__name">{v.name}</div>
              <div className="cd-venue__note">{v.note}</div>
            </div>
          ))}
          {!data.venues.length && <p className="cd-muted">Belum ada lokasi latihan.</p>}
        </div>
      </div>
    </div>
  )
}

function ReminderButton({ session }: { session: DashboardTodaySession }) {
  const remind = useSendReminder(session.session_id)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const can = canSendReminder(session)

  async function send() {
    setMsg('')
    setErr('')
    try {
      const res = await remind.mutateAsync()
      setMsg(`Pengingat terkirim ke ${res.sent} orang tua.`)
    } catch (e) {
      setErr(apiMessage(e, 'Pengingat gagal dikirim.'))
    }
  }

  return (
    <div className="cd-remind">
      <button
        type="button"
        className="cd-today__remind"
        aria-disabled={!can || remind.isPending}
        disabled={!can || remind.isPending}
        onClick={() => void send()}
      >
        {remind.isPending ? 'Mengirim…' : 'Kirim pengingat'}
      </button>
      {msg && <div role="status" className="cd-remind__msg">{msg}</div>}
      {err && <div role="alert" className="cd-remind__err">{err}</div>}
    </div>
  )
}

function AbsensiMalamIni({ session }: { session: DashboardTodaySession }) {
  const checkIn = useCheckIn(session.session_id)
  const izin = useIzin(session.session_id)
  const undo = useUndoCheckIn(session.session_id)
  const pendingRef = useRef<Set<string>>(new Set())
  const [pending, setPending] = useState<Set<string>>(new Set())
  const [error, setError] = useState('')

  const editable = isEditable(session)
  const future = isPreWindow(session)
  const clickable = editable && !future

  const rows = visibleRosterRows(session.athletes)
  const remaining = session.roster_count - rows.length

  async function cycle(a: DashboardTodayAthlete) {
    if (!clickable || pendingRef.current.has(a.athlete_id)) return
    pendingRef.current.add(a.athlete_id)
    setPending(new Set(pendingRef.current))
    try {
      const action = nextCycleAction(a.status)
      if (action === 'checkin_hadir') await checkIn.mutateAsync({ athlete_id: a.athlete_id, status: 'hadir' })
      else if (action === 'izin') await izin.mutateAsync({ athlete_id: a.athlete_id, reason: '' })
      else await undo.mutateAsync(a.athlete_id)
    } catch (e) {
      setError(apiMessage(e, 'Gagal mengubah status kehadiran.'))
    } finally {
      pendingRef.current.delete(a.athlete_id)
      setPending(new Set(pendingRef.current))
    }
  }

  const label = (status: DashboardTodayAthlete['status']) =>
    ({ belum: 'BELUM', hadir: 'HADIR', telat: 'TELAT', izin: 'IZIN', alpa: 'ALPA' })[status]
  const pillStyle = (status: DashboardTodayAthlete['status']) =>
    ({
      belum: { bg: '#ffffff', fg: '#4a4c4e', border: '#dcdddd' },
      hadir: { bg: '#e8f4ed', fg: '#1f7d52', border: '#e8f4ed' },
      telat: { bg: '#fbf3dd', fg: '#7a5c12', border: '#fbf3dd' },
      izin: { bg: '#fbf3dd', fg: '#96731a', border: '#fbf3dd' },
      alpa: { bg: '#fdece8', fg: '#b53a22', border: '#fdece8' },
    })[status]

  return (
    <div id="absensi" className="cd-c2 cd-r2 cd-absensi">
      <div className="cd-section-head">
        <div>
          <h2 className="cd-h2sm">Absensi malam ini</h2>
          <div className="cd-mono cd-absensi__count">
            {session.athletes.filter((a) => a.status === 'hadir' || a.status === 'telat').length} HADIR ·{' '}
            {session.athletes.filter((a) => a.status === 'izin').length} IZIN ·{' '}
            {session.athletes.filter((a) => a.status === 'belum' || a.status === 'alpa').length} BELUM
          </div>
        </div>
      </div>
      {error && <div role="alert" className="cd-error">{error}</div>}
      {!clickable && (
        <p className="cd-muted cd-absensi__note">
          {future
            ? 'Check-in dibuka 60 menit sebelum sesi dimulai — status belum bisa diubah dari sini.'
            : 'Sesi ini sudah terkunci atau Anda tidak bertugas di sini — tampilan hanya baca.'}
        </p>
      )}
      <div className="cd-roster">
        <div className="cd-mono cd-roster__head">
          <span>ATLET</span><span>KELAS</span><span>KEHADIRAN BULAN INI</span><span>STATUS MALAM INI</span>
        </div>
        {rows.map((a) => {
          const pill = pillStyle(a.status)
          const busy = pending.has(a.athlete_id)
          return (
            <div key={a.athlete_id} className="cd-roster__row">
              <div className="cd-roster__id">
                <span className="cd-roster__avatar">{initials(a.name)}</span>
                <div>
                  <div className="cd-roster__name">{a.name}</div>
                  <div className="cd-mono cd-roster__level">{a.level != null ? `LEVEL ${a.level}` : ''}</div>
                </div>
              </div>
              <span className="cd-roster__cls">{a.class_level_name}</span>
              <span className="cd-mono cd-roster__pct">{a.attendance_pct_month != null ? `${a.attendance_pct_month}%` : '—'}</span>
              <button
                type="button"
                className="cd-roster__status"
                aria-label={`Status ${a.name}: ${label(a.status).toLowerCase()}${clickable ? '. Klik untuk mengganti' : ''}`}
                aria-busy={busy || undefined}
                disabled={!clickable || busy}
                style={{ background: pill.bg, color: pill.fg, borderColor: pill.border }}
                onClick={() => void cycle(a)}
              >
                {label(a.status)} {clickable ? '⌄' : ''}
              </button>
            </div>
          )
        })}
        {!rows.length && <div className="cd-roster__empty">Belum ada atlet terdaftar.</div>}
      </div>
      <div className="cd-roster__foot">
        <span className="cd-muted">Klik status untuk mengganti: Belum → Hadir → Izin</span>
        <a href={`/sesi-latihan?sesi=${session.session_id}`} className="cd-roster__link">
          Lihat {remaining > 0 ? session.roster_count : rows.length} atlet ↗
        </a>
      </div>
    </div>
  )
}
