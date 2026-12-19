/** Ikon garis kecil dari desain (stroke mengikuti warna teks). */

export function ArrowRight({ width = 18 }: { width?: number }) {
  return (
    <svg aria-hidden="true" width={width} height="10" viewBox="0 0 18 10" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M0 5h16M12 1l4 4-4 4" />
    </svg>
  )
}

export function ArrowUpRight() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M2 12L12 2M4 2h8v8" />
    </svg>
  )
}

export function PlayIcon({ size = 14 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={Math.round(size * 1.15)} viewBox="0 0 14 16">
      <path d="M2 1l11 7-11 7z" fill="#0e0e0e" />
    </svg>
  )
}

export function CheckCircle({ color }: { color: string }) {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke={color} strokeWidth="1.5">
      <circle cx="8" cy="8" r="7" />
      <path d="M5 8l2 2 4-4" />
    </svg>
  )
}

export function MenuIcon() {
  return (
    <svg aria-hidden="true" width="28" height="14" viewBox="0 0 28 14" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M0 1h28M0 13h28" />
    </svg>
  )
}

export function CloseIcon() {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M1 1l20 20M21 1L1 21" />
    </svg>
  )
}

export function Asterisk() {
  return (
    <svg className="lp-about__star" aria-hidden="true" width="72" height="72" viewBox="0 0 72 72" fill="none" stroke="#86827a" strokeWidth="1.5">
      <path d="M36 0v72M0 36h72M10.5 10.5l51 51M61.5 10.5l-51 51" />
    </svg>
  )
}

export function PinIcon() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM9.5 10a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0" />
    </svg>
  )
}

/** Label bernomor di atas judul bagian: "02  PROGRES MURID  ——". */
export function SectionHead({ no, title, id }: { no: string; title: string; id?: string }) {
  return (
    <div className="lp-section-head">
      <span className="lp-label">{no}</span>
      <h2 id={id}>{title}</h2>
      <span className="lp-rule" aria-hidden="true" />
    </div>
  )
}
