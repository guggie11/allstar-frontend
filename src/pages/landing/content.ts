/**
 * Isi landing page ALLSTAR Akademi Inline Skate.
 * Sumber: allstar-design pages/Main.dc.html (commit 60ea7c2).
 *
 * Nilai bertanda `// CONTOH: ganti dengan data asli` adalah isian sementara
 * (angka, kutipan, nama) — placeholder berkurung siku `[...]` di desain
 * ditampilkan dengan angka/teks contoh yang masuk akal, bukan disembunyikan,
 * supaya layout tetap seperti desain. Ganti dengan data asli saat tersedia.
 */

export const contact = {
  instagram: 'https://instagram.com/allstarinlineskate',
  whatsapp: 'https://wa.me/6281224461907',
  whatsappDisplay: '+62 812-2446-1907',
  tiktok: '',
  youtube: '',
  schedule: 'LUCKY SQUARE LT. 5, BANDUNG · PARKIR P2 TRANS STUDIO MALL',
}

/** Tujuan tombol "hubungi": WhatsApp admin. */
export const contactHref = contact.whatsapp

/** Statistik hero. */
export const stats: { value: string; label: string }[] = [
  { value: '150+', label: 'Murid terlatih' }, // CONTOH: ganti dengan data asli
  { value: '5+', label: 'Tahun pengalaman' },
  { value: '5', label: 'Pelatih' },
  { value: '85%', label: 'Murid naik level' }, // CONTOH: ganti dengan data asli
]

export const headCoach = {
  name: 'Kresnadea Saraga',
  role: 'Head Coach Allstar',
  avatarAlt: 'Kresnadea Saraga, head coach Allstar',
}

/**
 * Mitra: desain belum menyertakan logo asli, hanya kotak placeholder
 * "LOGO MITRA" — ditampilkan apa adanya seperti desain (mockup), ganti tiap
 * kotak dengan logo asli saat tersedia.
 */
export const partners = Array.from({ length: 6 }, () => 'LOGO MITRA') // CONTOH: ganti dengan logo mitra asli

export const trainingYears = '5 tahun'
export const foundedNote = 'Berdiri sejak tahun 2021'

export const satisfaction = '93%'

/**
 * Video "Murid Nyata · Progres Nyata": desain menyiapkan kartu video tapi
 * belum ada videonya. Tampilan kartu (ikon putar dsb.) dipertahankan persis
 * desain, tapi dirender sebagai elemen statis (bukan tautan/tombol) supaya
 * tombol putar yang tidak memutar apa pun tidak menyesatkan pengguna.
 */
export const hasVideoPlaceholder = true // CONTOH: pasang video asli lalu ganti kartu ini jadi tautan

/** Testimoni murid/orang tua. */
export const testimonials: { rating: string; quote: string; name: string; detail: string }[] = [
  {
    rating: '5', // CONTOH: ganti dengan data asli
    quote:
      'Awalnya takut jatuh terus. Sekarang sudah berani meluncur sendiri dan belajar berhenti dengan benar. Coach-nya sabar banget.', // CONTOH: ganti dengan data asli
    name: 'Nadia, 9 tahun', // CONTOH: ganti dengan data asli
    detail: 'Kelas Pemula',
  },
  {
    rating: '5', // CONTOH: ganti dengan data asli
    quote:
      'Anak saya jadi lebih percaya diri, bukan cuma saat skating. Laporan progresnya rutin, jadi kami tahu apa yang sedang dilatih.', // CONTOH: ganti dengan data asli
    name: 'Ibu Rina', // CONTOH: ganti dengan data asli
    detail: 'Orang tua murid Kelas Anak',
  },
]

export interface Coach {
  name: string
  role: string
  desc: string
  levels: string
  photo: string
  alt: string
}

/**
 * Jajaran coach. Di desain, nama tampil dan foto beberapa coach tidak cocok
 * (mis. foto coach-sandri.jpg berlabel "Vicky"). Atas konfirmasi pemilik,
 * nama tampil di sini mengikuti berkas foto masing-masing; urutan kartu,
 * jabatan, deskripsi, dan level tetap persis desain.
 */
export const coaches: Coach[] = [
  {
    name: 'Sandri',
    role: 'Coach · Freestyle Slide',
    desc: 'Membangun kontrol cone, ritme kaki, dan keseimbangan satu kaki sampai trik slalom terasa mengalir.',
    levels: 'CANOPUS 1–3',
    photo: 'coach-sandri',
    alt: 'Coach Sandri, memberi salam tiga jari, memakai jersey Allstar',
  },
  {
    name: 'Vicky',
    role: 'Coach · Classic Slalom',
    desc: 'Melatih kecepatan dan ketepatan footwork dengan catatan waktu, untuk atlet yang mulai serius ikut lomba.',
    levels: 'CANOPUS 3 · SIRIUS',
    photo: 'coach-vicky',
    alt: 'Coach Vicky, berdiri menatap kamera, memakai jersey Allstar',
  },
  {
    name: 'Dani',
    role: 'Coach · Kelas Pemula',
    desc: 'Mendampingi murid baru dan anak-anak: cara jatuh yang aman, meluncur, berbelok, dan berhenti.',
    levels: 'SWIFT',
    photo: 'coach-dani',
    alt: 'Coach Dani, tersenyum sambil membentuk hati dengan jari, memakai jersey Allstar',
  },
  {
    name: 'Helmi',
    role: 'Coach · Kelas Pemula',
    desc: 'Mengajarkan slide dan pengereman lanjutan secara bertahap, dengan pelindung lengkap di setiap sesi.',
    levels: 'CANOPUS · SIRIUS',
    photo: 'coach-helmi',
    alt: 'Coach Helmi, bersedekap memakai topi, memakai jersey Allstar',
  },
]

export interface Facility {
  label: string
  title: string
  desc: string
}

export const facilities: Facility[] = [
  { label: 'ARENA LATIHAN', title: 'Lucky Square Lt. 5, Bandung', desc: 'Kelas weekend dan weekday di satu tempat.' },
  { label: 'LATIHAN BERSAMA', title: 'Parkir P2 Trans Studio Mall', desc: 'Sesi gabungan semua kelas setiap Rabu malam.' },
  { label: 'PERLENGKAPAN', title: 'Cone, rintangan slalom & timing', desc: 'Untuk latihan slalom, battle slide, dan speed.' },
  { label: 'PINJAMAN PEMULA', title: 'Sepatu & pelindung', desc: 'Tersedia untuk kelas percobaan, jadi tidak perlu beli dulu.' },
]

export const systemFeatures = [
  'Progres per materi kurikulum, dari belajar sampai mahir',
  'Kehadiran, catatan, dan penilaian dari coach',
  'Syarat dan kemajuan menuju level berikutnya',
  'Jadwal latihan dan status iuran dalam satu akun',
]

export interface ScheduleCard {
  tag: string
  tagStyle: 'solid' | 'outline' | 'accent'
  period: string
  location: string
  rows: { label: string; time: string }[]
  note: string
  mapsHref: string
  dark?: boolean
  bigTime?: { day: string; time: string }
}

export const schedules: ScheduleCard[] = [
  {
    tag: 'KELAS WEEKEND',
    tagStyle: 'solid',
    period: 'SABTU & MINGGU',
    location: 'Lucky Square Lt. 5, Bandung',
    rows: [
      { label: 'Swift', time: '10.00–12.00' },
      { label: 'Canopus & Sirius', time: '10.00–14.00' },
    ],
    note: '',
    mapsHref: 'https://www.google.com/maps/search/?api=1&query=Lucky+Square+Bandung',
  },
  {
    tag: 'KELAS WEEKDAY',
    tagStyle: 'outline',
    period: 'SENIN & KAMIS',
    location: 'Lucky Square Lt. 5, Bandung',
    rows: [{ label: 'Swift (beginner)', time: '' }],
    note: 'Cocok untuk murid yang ingin latihan sepulang sekolah atau kerja.',
    mapsHref: 'https://www.google.com/maps/search/?api=1&query=Lucky+Square+Bandung',
  },
  {
    tag: 'SEMUA KELAS',
    tagStyle: 'accent',
    period: 'LATIHAN BERSAMA',
    location: 'Parkir P2 Trans Studio Mall',
    rows: [],
    note: 'Semua kelas, Swift, Canopus, Sirius, weekday dan weekend, berlatih bersama di satu tempat.',
    mapsHref: 'https://www.google.com/maps/search/?api=1&query=Parkir+P2+Trans+Studio+Mall+Bandung',
    dark: true,
    bigTime: { day: 'RABU', time: '18.30–20.30' },
  },
]

export interface Plan {
  eyebrow: string
  name: string
  price: string
  features: string[]
  featured?: boolean
  cta: string
  /** Tujuan tombol; default '#kontak'. Latihan privat mengarah ke WhatsApp. */
  href?: string
  external?: boolean
}

export const plans: Plan[] = [
  {
    eyebrow: 'UNTUK YANG BARU MULAI',
    name: 'KELAS PEMULA',
    price: '350.000',
    features: ['Teknik berdiri, meluncur, dan berhenti', 'Cara jatuh yang aman', '8 sesi per bulan'], // CONTOH: ganti dengan data asli
    cta: 'PILIH PAKET',
  },
  {
    eyebrow: 'PALING DIMINATI',
    name: 'KELAS BEGINNER-ELITE-PRO',
    price: '450.000',
    features: ['Kontrol, tikungan, dan crossover', 'Pilihan jalur speed atau slalom', 'Laporan progres berkala', '8 sesi per bulan'], // CONTOH: ganti dengan data asli
    featured: true,
    cta: 'PILIH PAKET',
  },
  {
    eyebrow: 'PENDAMPINGAN PENUH',
    name: 'LATIHAN PRIVAT',
    price: 'Call us',
    features: ['Satu murid, satu pelatih', 'Target latihan pribadi', 'Persiapan lomba', 'Jadwal fleksibel'],
    cta: 'Call us',
    href: contact.whatsapp,
    external: true,
  },
]

export const navLinks = [
  { href: '#beranda', label: 'BERANDA' },
  { href: '#tentang', label: 'TENTANG' },
  { href: '#paket', label: 'PROGRAM' },
  { href: '#progres', label: 'PROGRES MURID' },
  { href: '#coach', label: 'COACH' },
  { href: '#fasilitas', label: 'FASILITAS' },
  { href: '#jadwal', label: 'JADWAL' },
  { href: '#kontak', label: 'KONTAK' },
]

export const socialLinks = [
  { label: 'INSTAGRAM', href: contact.instagram },
  { label: 'TIKTOK', href: contact.tiktok },
  { label: 'YOUTUBE', href: contact.youtube },
  { label: contact.whatsappDisplay, href: contact.whatsapp },
].filter((l) => l.href !== '')
