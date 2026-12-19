import { Link } from 'react-router-dom'
import { contact, plans, schedules, socialLinks } from './content'
import { ArrowRight, CheckCircle, PinIcon, SectionHead } from './parts'

function ScheduleTag({ tag, style }: { tag: string; style: 'solid' | 'outline' | 'accent' }) {
  return <span className={`lp-schedule__tag lp-schedule__tag--${style}`}>{tag}</span>
}

function ScheduleCardView({ s }: { s: (typeof schedules)[number] }) {
  return (
    <div className={`lp-schedule-card${s.dark ? ' lp-schedule-card--dark' : ''}`}>
      <div className="lp-schedule-card__head">
        <ScheduleTag tag={s.tag} style={s.tagStyle} />
        <span className="lp-schedule-card__period">{s.period}</span>
      </div>
      <div className="lp-schedule-card__loc">
        <PinIcon />
        {s.location}
      </div>
      {s.rows.length > 0 && (
        <ul className="lp-schedule-card__rows">
          {s.rows.map((r) => (
            <li key={r.label}>
              <span>{r.label}</span>
              {r.time && <span className="lp-display">{r.time}</span>}
            </li>
          ))}
        </ul>
      )}
      {s.bigTime && (
        <div className="lp-schedule-card__big">
          <div className="lp-label">SETIAP</div>
          <div className="lp-display lp-schedule-card__day">{s.bigTime.day}</div>
          <div className="lp-display lp-schedule-card__time">{s.bigTime.time}</div>
        </div>
      )}
      {s.note && <p className="lp-schedule-card__note">{s.note}</p>}
      <a href={s.mapsHref} target="_blank" rel="noopener noreferrer" className="lp-schedule-card__link">
        LIHAT LOKASI <ArrowRight />
      </a>
    </div>
  )
}

export function Schedule() {
  return (
    <section id="jadwal" className="lp-block" aria-labelledby="jadwal-heading">
      <div className="lp-split-head">
        <div>
          <SectionHead no="06" title="JADWAL LATIHAN" id="jadwal-heading" />
          <h3 className="lp-display lp-h3">
            PILIH HARI,
            <br />
            <span className="lp-accent">LANGSUNG MELUNCUR</span>
          </h3>
        </div>
        <p className="lp-lead-sm lp-muted lp-testi__intro">
          Dua pilihan kelas, weekday dan weekend, ditambah latihan bersama semua kelas setiap Rabu malam.
        </p>
      </div>
      <div className="lp-schedule-grid">
        {schedules.map((s) => (
          <ScheduleCardView key={s.tag} s={s} />
        ))}
      </div>
    </section>
  )
}

function PlanCard({ plan }: { plan: (typeof plans)[number] }) {
  const tick = plan.featured ? '#0e0e0e' : '#ebe8e2'
  const isCallUs = plan.price === 'Call us'
  return (
    <div className={`lp-plan${plan.featured ? ' lp-plan--featured' : ''}`}>
      <div className="lp-plan__eyebrow lp-label">
        {plan.featured && <span className="lp-dot" aria-hidden="true" />}
        {plan.eyebrow}
      </div>
      <div className="lp-plan__name">{plan.name}</div>
      <div className="lp-plan__price">
        {isCallUs ? (
          <b>Call us</b>
        ) : (
          <>
            <b>Rp.{plan.price}</b>
            <span>/bulan</span>
          </>
        )}
      </div>
      <ul>
        {plan.features.map((f) => (
          <li key={f}>
            <CheckCircle color={tick} />
            {f}
          </li>
        ))}
      </ul>
      <a
        href={plan.href ?? '#kontak'}
        target={plan.external ? '_blank' : undefined}
        rel={plan.external ? 'noopener noreferrer' : undefined}
        className={`lp-btn ${plan.featured ? 'lp-btn--accent' : 'lp-btn--ghost'}`}
        aria-label={`Pilih paket ${plan.name.toLowerCase()}`}
      >
        {plan.cta}
      </a>
    </div>
  )
}

/**
 * Di desain, grup toggle periode harga hanya berisi satu tombol aktif
 * ("BULANAN"; "Per sesi" dihapus). Menampilkan grup dengan satu tombol saja
 * terasa janggal, jadi label periode ditampilkan statis, bukan sebagai
 * tombol toggle (brief §Isi 4).
 */
export function Pricing() {
  return (
    <section id="paket" className="lp-pricing" aria-labelledby="paket-heading">
      <img
        className="lp-pricing__bg"
        src="/landing/paket-bg-350.webp"
        alt=""
        aria-hidden="true"
        width={350}
        height={525}
      />
      <div className="lp-pricing__shade" aria-hidden="true" />
      <div className="lp-split-head lp-pricing__content">
        <div>
          <SectionHead no="07" title="PAKET LATIHAN" id="paket-heading" />
          <h3 className="lp-display lp-h3">
            PILIH KELAS
            <br />
            YANG PAS
          </h3>
          <p className="lp-lead-sm lp-pricing__intro">Paket fleksibel untuk setiap usia dan tingkat kemampuan. Mulai hari ini, satu luncuran demi satu luncuran.</p>
        </div>
        <span className="lp-period-label lp-label">BULANAN</span>
      </div>
      <div className="lp-grid-3 lp-pricing__content">
        {plans.map((p) => (
          <PlanCard key={p.name} plan={p} />
        ))}
      </div>
    </section>
  )
}

export function Join() {
  return (
    <section id="kontak" className="lp-join" aria-labelledby="kontak-heading">
      <div>
        <SectionHead no="08" title="GABUNG" id="kontak-heading" />
        <h3 className="lp-display">
          AYO MELUNCUR
          <br />
          <span className="lp-accent">BERSAMA ALLSTAR</span>
        </h3>
        <p className="lp-join__where">{contact.schedule}</p>
      </div>
      <div className="lp-actions">
        <a href={contact.whatsapp} target="_blank" rel="noopener noreferrer" className="lp-btn lp-btn--ink">
          HUBUNGI KAMI <ArrowRight />
        </a>
        <Link to="/daftar" className="lp-btn lp-btn--accent">
          DAFTAR KELAS TRIAL <ArrowRight />
        </Link>
      </div>
    </section>
  )
}

export function Footer() {
  return (
    <footer className="lp-footer">
      <img src="/landing/logo-160.webp" alt="Allstar Inline Skate" width={60} height={56} loading="lazy" />
      <nav aria-label="Media sosial">
        {socialLinks.map((l) => (
          <a key={l.label} href={l.href} target={l.href.startsWith('http') ? '_blank' : undefined} rel={l.href.startsWith('http') ? 'noopener noreferrer' : undefined}>
            {l.label}
          </a>
        ))}
      </nav>
      <nav aria-label="Dokumen legal">
        <a href="/privacy-policy">KEBIJAKAN PRIVASI</a>
        <a href="/terms-of-service">KETENTUAN LAYANAN</a>
      </nav>
      <span className="lp-footer__copy lp-label">© {new Date().getFullYear()} ALLSTAR AKADEMI. HAK CIPTA DILINDUNGI.</span>
    </footer>
  )
}
