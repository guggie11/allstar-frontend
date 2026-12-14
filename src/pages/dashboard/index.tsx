/**
 * Dashboard atlet ALLSTAR — mockup statis dari desain "Beranda Atlet" V2.
 *
 * Belum terhubung ke API: angka, jadwal, dan status adalah contoh tetap di
 * ./athleteData.ts. Hanya sapaan (nama pengguna) dan tanggal yang nyata.
 */
import { useAuthStore } from '@/features/auth/store'
import { composition, summary } from './athleteData'
import { AthletePhoto, LevelProgress, Records, TodayTraining, TrainingHours, WeekSchedule } from './cards'
import './dashboard.css'

const dateFormat = new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

function Greeting() {
  const name = useAuthStore((s) => s.user?.name)
  const firstName = name?.trim().split(/\s+/)[0]
  const today = dateFormat.format(new Date()).replace(/\./g, '').toUpperCase()
  const mixLabel = 'Komposisi latihan bulan ini: ' + composition.map((c) => `${c.label.toLowerCase()} ${c.value} persen`).join(', ')
  return (
    <>
      <div className="ad-top">
        <span className="ad-date ad-mono">{today}</span>
        {/* Hapus penanda ini begitu kartu-kartu tersambung ke data asli. */}
        <span className="ad-sample ad-mono" role="note">
          DATA CONTOH · BELUM TERSAMBUNG
        </span>
      </div>
      <section className="ad-hello" aria-label="Ringkasan">
        <div className="ad-hello__main">
          <h1>{firstName ? `Selamat datang, ${firstName}` : 'Selamat datang'}</h1>
          <div>
            <div className="ad-mix__labels" aria-hidden="true">
              {composition.map((c) => (
                <span key={c.label} style={{ width: `${c.value}%` }}>
                  {c.label}
                </span>
              ))}
            </div>
            <div className="ad-mix__bars" role="img" aria-label={mixLabel}>
              {composition.map((c) => (
                <div key={c.label} className={`ad-mix__bar ad-mix__bar--${c.tone} ad-mono`} style={{ width: `${c.value}%` }}>
                  {c.value}%
                </div>
              ))}
            </div>
            {/* On phones the bars are too narrow for their labels: show a legend instead. */}
            <ul className="ad-mix__legend" aria-hidden="true">
              {composition.map((c) => (
                <li key={c.label}>
                  <i className={`ad-mix__swatch ad-mix__bar--${c.tone}`} />
                  {c.label}
                  <b className="ad-mono">{c.value}%</b>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <dl className="ad-summary">
          {summary.map((s) => (
            <div key={s.label}>
              <dt>{s.label}</dt>
              <dd>
                <span className="ad-big">{s.value}</span>
                <span className={`ad-delta${s.positive ? ' ad-delta--up' : ''}`}>{s.delta}</span>
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  )
}

export function DashboardPage() {
  return (
    <div className="ad">
      <Greeting />
      <div className="ad-grid">
        <AthletePhoto />
        <TrainingHours />
        <TodayTraining />
        <LevelProgress />
        <Records />
        <WeekSchedule />
      </div>
    </div>
  )
}
