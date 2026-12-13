import { contact, partners, satisfaction, testimonials, trainingHours } from './content'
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
        {partners.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </section>
  )
}

export function About() {
  return (
    <section id="tentang" className="lp-about">
      <div className="lp-about__text">
        <div className="lp-about__kicker">
          <span className="lp-label">01</span>
          <span className="lp-tag lp-label">
            <span className="lp-dot" aria-hidden="true" />
            LEBIH DARI SEKADAR SKATING
          </span>
        </div>
        <h2 className="lp-display">
          MELATIH NYALI
          <br />
          LEWAT <span className="lp-muted">SETIAP</span>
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

function PhotoTile({ src, srcSet, alt, tag, accent, position, width, height }: { src: string; srcSet: string; alt: string; tag: string; accent?: boolean; position: string; width: number; height: number }) {
  return (
    <div className="lp-photo-tile">
      <img src={src} srcSet={srcSet} sizes="(max-width: 767px) 92vw, 440px" alt={alt} width={width} height={height} style={{ objectPosition: position }} loading="lazy" />
      <span className={`lp-photo-tile__tag lp-label ${accent ? 'lp-tag--accent' : 'lp-tag--paper'}`}>{tag}</span>
    </div>
  )
}

export function Progress() {
  return (
    <section id="progres" className="lp-block">
      <SectionHead no="02" title="PROGRES MURID" />
      <div className="lp-grid-3">
        <div className="lp-card lp-progress-stat">
          <div className="lp-card__kicker">
            <span className="lp-dot" aria-hidden="true" />
            JAM LATIHAN
          </div>
          <div>
            <div className="lp-display">{trainingHours}</div>
            <p className="lp-muted">Jam latihan yang sudah dijalani murid Allstar bersama pelatih kami.</p>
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

function Quote({ t }: { t: (typeof testimonials)[number] }) {
  return (
    <figure className="lp-card lp-quote">
      <div className="lp-stars">
        <span aria-hidden="true">★★★★★ </span>
        <b>{t.rating}/5</b>
      </div>
      <blockquote>“{t.quote}”</blockquote>
      <figcaption>
        <span className="lp-avatar" aria-hidden="true">
          {t.initials}
        </span>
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
          <SectionHead no="03" title="KATA MEREKA" />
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
      <div className="lp-grid-4">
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
        <a id="video" href={contact.instagram} target="_blank" rel="noopener noreferrer" className="lp-video-tile" aria-label="Tonton video murid di Instagram">
          <div className="lp-frame">
            <img src="/landing/level-lanjut-640.webp" alt="" width={640} height={426} loading="lazy" style={{ objectPosition: '40% 50%' }} />
          </div>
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
        </a>
      </div>
    </section>
  )
}
