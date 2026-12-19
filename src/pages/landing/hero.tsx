import { useEffect, type RefObject } from 'react'
import { Link } from 'react-router-dom'
import { headCoach, navLinks, stats } from './content'
import { ArrowRight, ArrowUpRight, CloseIcon, MenuIcon } from './parts'

export function MobileMenu({ onClose }: { onClose: (returnFocus: boolean) => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose(true)
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])
  return (
    <div className="lp-menu" id="lp-menu" role="dialog" aria-modal="true" aria-label="Menu">
      <div className="lp-menu__top">
        <img src="/landing/logo-160.webp" alt="" width={56} height={52} />
        <button type="button" className="lp-menu-btn lp-menu-btn--close" aria-label="Tutup menu" onClick={() => onClose(true)} autoFocus>
          <CloseIcon />
        </button>
      </div>
      <nav aria-label="Navigasi utama">
        {navLinks.map((l) => (
          <a key={l.href} href={l.href} onClick={() => onClose(false)}>
            {l.label}
          </a>
        ))}
      </nav>
      <Link to="/login" className="lp-btn lp-btn--ghost">
        MASUK
      </Link>
    </div>
  )
}

interface MenuProps {
  menuOpen: boolean
  onOpenMenu: () => void
  menuButtonRef: RefObject<HTMLButtonElement | null>
}

export function Header({ menuOpen, onOpenMenu, menuButtonRef }: MenuProps) {
  return (
    <header className="lp-header lp-enter">
      <a href="#beranda" className="lp-header__logo" aria-label="Allstar Inline Skate, ke beranda">
        <img src="/landing/logo-160.webp" srcSet="/landing/logo-160.webp 160w, /landing/logo-320.webp 320w" sizes="70px" alt="" width={69} height={64} />
      </a>
      <nav className="lp-nav" aria-label="Navigasi utama">
        {navLinks.map((l, i) => (
          <a key={l.href} href={l.href} aria-current={i === 0 ? 'true' : undefined}>
            {l.label}
          </a>
        ))}
      </nav>
      <Link to="/login" className="lp-btn lp-btn--ghost lp-header__login">
        MASUK
      </Link>
      <button
        ref={menuButtonRef}
        type="button"
        className="lp-menu-btn"
        aria-label="Buka menu"
        aria-expanded={menuOpen}
        aria-controls="lp-menu"
        onClick={onOpenMenu}
      >
        <MenuIcon />
      </button>
    </header>
  )
}

function HeroMain() {
  return (
    <div className="lp-hero__main">
      <div className="lp-eyebrow lp-label lp-enter lp-enter--2">
        <span className="lp-dot" aria-hidden="true" />
        AKADEMI INLINE SKATE
      </div>
      <h1 className="lp-display lp-enter lp-enter--2">
        ALLSTAR
        <br />
        AKADEMI
        <br />
        INLINE SKATE
        <br />
        <span className="lp-accent">TERBAIK</span>
      </h1>
      <p className="lp-hero__lead lp-enter lp-enter--3">
        Pelatih berpengalaman, kurikulum bertahap, dan suasana latihan yang aman, untuk membantu anak sampai dewasa meluncur lebih percaya diri.
      </p>
      <div className="lp-actions lp-enter lp-enter--3">
        <Link to="/daftar" className="lp-btn lp-btn--accent lp-btn--pill">
          DAFTAR SEKARANG
          <span className="lp-btn__circle" aria-hidden="true">
            <ArrowRight width={14} />
          </span>
        </Link>
        <a href="#paket" className="lp-btn lp-btn--ghost">
          LIHAT PROGRAM
        </a>
      </div>
      <dl className="lp-stats lp-enter lp-enter--4" style={{ gridTemplateColumns: `repeat(${stats.length}, 160px)` }}>
        {stats.map((s) => (
          <div key={s.label}>
            <dt>{s.value}</dt>
            <dd>{s.label}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function HeroSide() {
  return (
    <div className="lp-hero__side lp-enter lp-enter--4">
      <a href="#kontak" className="lp-coach-promo">
        <img className="lp-coach-promo__avatar" src="/landing/coach-kresna-avatar-160.webp" alt={headCoach.avatarAlt} width={56} height={56} />
        <span className="lp-coach-promo__text">
          <span className="lp-coach-promo__small">Ayo latihan bareng</span>
          <span className="lp-coach-promo__name">{headCoach.name}</span>
          <span className="lp-coach-promo__small">{headCoach.role}</span>
        </span>
        <span className="lp-coach-promo__go" aria-hidden="true">
          <ArrowUpRight />
        </span>
      </a>
    </div>
  )
}

/** Header berdiri sendiri (landmark banner); hero foto + isi ada di bawahnya. */
export function Hero(props: MenuProps) {
  return (
    <div id="beranda" className="lp-hero">
      <img
        className="lp-hero__photo"
        src="/landing/hero-landing-1200.webp"
        srcSet="/landing/hero-landing-700.webp 700w, /landing/hero-landing-1200.webp 1200w"
        sizes="100vw"
        alt="Atlet Allstar berjersey hitam meluncur rendah dengan satu kaki terangkat di depan gedung kaca"
        width={1200}
        height={799}
        fetchPriority="high"
      />
      <div className="lp-hero__shade" aria-hidden="true" />
      <div className="lp-hero__word" aria-hidden="true">
        INLINE
      </div>
      <Header {...props} />
      <section className="lp-hero__body" aria-label="Beranda">
        <HeroMain />
        <HeroSide />
      </section>
    </div>
  )
}
