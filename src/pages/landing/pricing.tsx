import { useState } from 'react'
import { contact, contactHref, plans, socialLinks, type Period, type Plan } from './content'
import { ArrowRight, CheckCircle, SectionHead } from './parts'

function PlanCard({ plan, period }: { plan: Plan; period: Period }) {
  const tick = plan.featured ? '#0e0e0e' : '#ebe8e2'
  return (
    <div className={`lp-plan${plan.featured ? ' lp-plan--featured' : ''}`}>
      <div className="lp-plan__eyebrow lp-label">
        {plan.featured && <span className="lp-dot" aria-hidden="true" />}
        {plan.eyebrow}
      </div>
      <div className="lp-plan__name">{plan.name}</div>
      <div className="lp-plan__price">
        <b>Rp{plan.price[period]}</b>
        <span>/{period}</span>
      </div>
      <ul>
        {plan.features.map((f) => (
          <li key={f}>
            <CheckCircle color={tick} />
            {f}
          </li>
        ))}
      </ul>
      <a href="#kontak" className={`lp-btn ${plan.featured ? 'lp-btn--accent' : 'lp-btn--ghost'}`} aria-label={`Pilih paket ${plan.name.toLowerCase()}`}>
        PILIH PAKET
      </a>
    </div>
  )
}

export function Pricing() {
  const [period, setPeriod] = useState<Period>('bulan')
  return (
    <section id="paket" className="lp-pricing">
      <div className="lp-split-head">
        <div>
          <SectionHead no="04" title="PAKET LATIHAN" />
          <h3 className="lp-display lp-h3">
            PILIH KELAS
            <br />
            YANG PAS
          </h3>
          <p className="lp-lead-sm lp-pricing__intro">Paket fleksibel untuk setiap usia dan tingkat kemampuan. Mulai hari ini, satu luncuran demi satu luncuran.</p>
        </div>
        <div className="lp-toggle" role="group" aria-label="Periode harga">
          <button type="button" aria-pressed={period === 'bulan'} onClick={() => setPeriod('bulan')}>
            BULANAN
          </button>
          <button type="button" aria-pressed={period === 'sesi'} onClick={() => setPeriod('sesi')}>
            PER SESI
          </button>
        </div>
      </div>
      <div className="lp-grid-3">
        {plans.map((p) => (
          <PlanCard key={p.name} plan={p} period={period} />
        ))}
      </div>
    </section>
  )
}

export function Join() {
  return (
    <section id="kontak" className="lp-join">
      <div>
        <SectionHead no="05" title="GABUNG" />
        <h3 className="lp-display">
          AYO MELUNCUR
          <br />
          <span className="lp-accent">BERSAMA ALLSTAR</span>
        </h3>
        <p className="lp-join__where">{contact.schedule}</p>
      </div>
      <div className="lp-actions">
        <a href={contactHref} target="_blank" rel="noopener noreferrer" className="lp-btn lp-btn--ink">
          HUBUNGI KAMI <ArrowRight />
        </a>
        <a href={contactHref} target="_blank" rel="noopener noreferrer" className="lp-btn lp-btn--accent">
          DAFTAR KELAS PERCOBAAN <ArrowRight />
        </a>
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
          <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer">
            {l.label}
          </a>
        ))}
      </nav>
      <span className="lp-footer__copy lp-label">© {new Date().getFullYear()} ALLSTAR AKADEMI. HAK CIPTA DILINDUNGI.</span>
    </footer>
  )
}
