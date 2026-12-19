import { coaches, facilities, foundedNote, hasVideoPlaceholder, partners, satisfaction, systemFeatures, testimonials, trainingYears } from './content'
import { Asterisk, PlayIcon, SectionHead } from './parts'

export function Partners() {
  return (
    <section className="lp-partners" aria-label="Mitra">
      <div className="lp-partners__title">
        DIDUKUNG
        <br />
        OLEH MITRA
      </div>
      <ul>
        {partners.map((p, i) => (
          <li key={i}>{p}</li>
        ))}
      </ul>
    </section>
  )
}

export function About() {
  return (
    <section id="tentang" className="lp-about" aria-labelledby="tentang-heading">
      <div className="lp-about__text">
        <div className="lp-about__kicker">
          <span className="lp-label">01</span>
          <span className="lp-tag lp-label">
            <span className="lp-dot" aria-hidden="true" />
            LEBIH DARI SEKADAR SKATING
          </span>
        </div>
        <h2 id="tentang-heading" className="lp-display">
          MELATIH NYALI
          <br />
          DI <span className="lp-muted">SETIAP</span>
          <br />
          <span className="lp-accent">LUNCURAN</span>
        </h2>
        <p className="lp-about__lead lp-muted">
          Kami membantu murid membangun keseimbangan, teknik yang benar, dan rasa percaya diri, lewat latihan terarah dan dukungan pelatih di setiap sesi.
        </p>
        <Asterisk />
      </div>
      <div className="lp-about__photo">
        <img
          src="/landing/sepatu-merah-640.webp"
          srcSet="/landing/sepatu-merah-420.webp 420w, /landing/sepatu-merah-640.webp 640w"
          sizes="(max-width: 767px) 92vw, 400px"
          alt="Sepatu inline skate merah di jalanan kota"
          width={640}
          height={960}
          loading="lazy"
        />
      </div>
    </section>
  )
}

function PhotoTile({
  src,
  srcSet,
  alt,
  tag,
  accent,
  position,
  width,
  height,
}: {
  src: string
  srcSet: string
  alt: string
  tag: string
  accent?: boolean
  position: string
  width: number
  height: number
}) {
  return (
    <div className="lp-photo-tile">
      <img src={src} srcSet={srcSet} sizes="(max-width: 767px) 92vw, 440px" alt={alt} width={width} height={height} style={{ objectPosition: position }} loading="lazy" />
      <span className={`lp-photo-tile__tag lp-label ${accent ? 'lp-tag--accent' : 'lp-tag--paper'}`}>{tag}</span>
    </div>
  )
}

export function Progress() {
  return (
    <section id="progres" className="lp-block" aria-labelledby="progres-heading">
      <SectionHead no="02" title="PROGRES MURID" id="progres-heading" />
      <div className="lp-grid-3">
        <div className="lp-card lp-progress-stat">
          <div className="lp-card__kicker">
            <span className="lp-dot" aria-hidden="true" />
            JAM LATIHAN
          </div>
          <div>
            <div className="lp-display">{trainingYears}</div>
            <p className="lp-muted">{foundedNote}</p>
          </div>
        </div>
        <PhotoTile
          src="/landing/kelas-anak-735.webp"
          srcSet="/landing/kelas-anak-480.webp 480w, /landing/kelas-anak-735.webp 735w"
          alt="Tiga anak berlatih inline skate dengan helm dan pelindung"
          tag="KELAS ANAK"
          position="50% 35%"
          width={735}
          height={727}
        />
        <PhotoTile
          src="/landing/level-lanjut-1200.webp"
          srcSet="/landing/level-lanjut-640.webp 640w, /landing/level-lanjut-1200.webp 1200w"
          alt="Skater melakukan tikungan rendah di jalan kota saat senja"
          tag="LEVEL LANJUT"
          position="40% 50%"
          width={1200}
          height={799}
          accent
        />
      </div>
    </section>
  )
}

export function Coach() {
  return (
    <section id="coach" className="lp-block" aria-labelledby="coach-heading">
      <div className="lp-split-head">
        <div>
          <SectionHead no="03" title="JAJARAN COACH" id="coach-heading" />
          <p className="lp-display lp-section-lead">
            PELATIH yang <span className="lp-accent">berpengalaman</span>
          </p>
        </div>
        <p className="lp-lead-sm lp-muted lp-coach__intro">
          Setiap kelas dipegang coach Allstar dan diawasi Head Coach. Kurikulum dan kenaikan level diputuskan bersama, bukan sendiri-sendiri.
        </p>
      </div>
      <ul className="lp-coach-list">
        <li className="lp-coach-head">
          <img
            className="lp-coach-head__photo"
            src="/landing/coach-head-600.webp"
            srcSet="/landing/coach-head-400.webp 400w, /landing/coach-head-600.webp 600w"
            sizes="(max-width: 720px) 100vw, 320px"
            alt="Kresnadea Saraga, Head Coach Allstar, berdiri bersedekap memakai jersey Allstar"
            width={600}
            height={800}
            style={{ objectPosition: '50% 10%' }}
            loading="lazy"
          />
          <div className="lp-coach-head__body">
            <span className="lp-tag--accent lp-label lp-coach-head__badge">HEAD COACH</span>
            <div className="lp-coach-head__info">
              <h3 className="lp-display">Kresnadea Saraga</h3>
              <p>Memimpin kurikulum, menyusun pelatihan tiap level, dan memutuskan kenaikan level dari Swift sampai Sirius.</p>
              <span className="lp-label lp-coach-head__levels">SEMUA LEVEL · SEMUA DISIPLIN</span>
            </div>
          </div>
        </li>
        {coaches.map((c) => (
          <li key={c.photo} className="lp-coach-card">
            <img
              src={`/landing/${c.photo}-480.webp`}
              srcSet={`/landing/${c.photo}-320.webp 320w, /landing/${c.photo}-480.webp 480w`}
              sizes="(max-width: 720px) 50vw, 200px"
              alt={c.alt}
              width={480}
              height={480}
              style={{ objectPosition: '50% 30%' }}
              loading="lazy"
            />
            <div className="lp-coach-card__body">
              <span className="lp-display lp-coach-card__name">{c.name}</span>
              <span className="lp-coach-card__role">{c.role}</span>
              <span className="lp-coach-card__desc">{c.desc}</span>
              <span className="lp-coach-card__levels">
                <span className="lp-dot" aria-hidden="true" />
                {c.levels}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function Facilities() {
  return (
    <section id="fasilitas" className="lp-block" aria-labelledby="fasilitas-heading">
      <div className="lp-split-head">
        <div>
          <SectionHead no="04" title="FASILITAS & SISTEM" id="fasilitas-heading" />
          <p className="lp-display lp-section-lead">
            Fasilitas lengkap, <span className="lp-accent">progres terpantau</span>
          </p>
        </div>
        <p className="lp-lead-sm lp-muted lp-coach__intro">
          Latihan di tempat yang siap pakai, dan setiap kemajuan atlet tercatat. Orang tua dan atlet bisa melihatnya kapan saja secara online.
        </p>
      </div>
      <div className="lp-facilities">
        <ul className="lp-facility-grid">
          {facilities.map((f) => (
            <li key={f.label} className="lp-card lp-facility-card">
              <span className="lp-card__kicker">
                <span className="lp-dot" aria-hidden="true" />
                {f.label}
              </span>
              <span className="lp-facility-card__title">{f.title}</span>
              <span className="lp-facility-card__desc">{f.desc}</span>
            </li>
          ))}
        </ul>
        <div className="lp-system">
          <div className="lp-system__text">
            <span className="lp-tag--accent lp-label lp-system__badge">TERBARU</span>
            <h3 className="lp-display">Allstar Intelligent System</h3>
            <p>Progres latihan setiap atlet bisa dilihat online, dari HP maupun laptop.</p>
            <ul className="lp-system__list">
              {systemFeatures.map((f) => (
                <li key={f}>
                  <span aria-hidden="true" />
                  {f}
                </li>
              ))}
            </ul>
            <a href="/login" className="lp-btn lp-btn--accent lp-system__cta">
              MASUK KE SISTEM <span aria-hidden="true">→</span>
            </a>
          </div>
          <figure className="lp-system__figure">
            <img
              src="/landing/sistem-dashboard-1600.webp"
              srcSet="/landing/sistem-dashboard-800.webp 800w, /landing/sistem-dashboard-1600.webp 1600w"
              sizes="(max-width: 767px) 92vw, 600px"
              alt="Tampilan beranda atlet di Allstar Intelligent System: jam latihan, kurikulum dicapai, progres menuju level berikutnya, jadwal, dan tugas latihan"
              width={1600}
              height={947}
              loading="lazy"
            />
            <figcaption className="lp-label">TAMPILAN BERANDA ATLET</figcaption>
          </figure>
        </div>
      </div>
    </section>
  )
}

function Quote({ t }: { t: (typeof testimonials)[number] }) {
  return (
    <figure className="lp-card lp-quote">
      <div className="lp-stars">
        <span aria-hidden="true">★★★★★ </span>
        <b>{t.rating}/5</b>
      </div>
      <blockquote>“{t.quote}”</blockquote>
      <figcaption>
        <span className="lp-avatar" aria-hidden="true" />
        <span>
          <span className="lp-quote__name">{t.name}</span>
          <span className="lp-quote__detail">{t.detail}</span>
        </span>
      </figcaption>
    </figure>
  )
}

export function Testimonials() {
  return (
    <section className="lp-block" aria-labelledby="lp-testimoni">
      <div className="lp-split-head">
        <div>
          <SectionHead no="05" title="KATA MEREKA" />
          <h3 id="lp-testimoni" className="lp-display lp-h3">
            CERITA DARI
            <br />
            LAPANGAN
          </h3>
        </div>
        <p className="lp-lead-sm lp-muted lp-testi__intro">
          Murid dan orang tua bercerita tentang perjalanan mereka bersama Allstar, dari langkah pertama sampai lomba pertama.
        </p>
      </div>
      <div className="lp-testi-grid">
        <div className="lp-card lp-satisfaction">
          <div className="lp-card__kicker">
            <span className="lp-dot" aria-hidden="true" />
            KEPUASAN MURID
          </div>
          <div className="lp-display">{satisfaction}</div>
          <p className="lp-muted">Murid merasa lebih seimbang, lebih berani, dan lebih percaya diri setelah berlatih.</p>
        </div>
        {testimonials.map((t) => (
          <Quote key={t.name} t={t} />
        ))}
        {hasVideoPlaceholder && (
          // Belum ada video asli: kartu ditampilkan persis desain (ikon putar,
          // teks) tapi sebagai elemen statis, bukan tautan/tombol yang bisa
          // diklik — ikon putar yang tidak memutar apa pun akan menyesatkan.
          <div id="video" className="lp-video-tile">
            <div className="lp-video-tile__bg" aria-hidden="true" />
            <div className="lp-video-tile__over">
              <span className="lp-play" aria-hidden="true">
                <PlayIcon size={16} />
              </span>
              <span>
                Murid Nyata
                <br />
                Progres Nyata
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
