/**
 * Isi landing page ALLSTAR Akademi Inline Skate.
 * Sumber: allstar-design pages/Main.dc.html (commit 60ea7c2).
 *
 * Nilai bertanda `// BELUM ADA: ...` adalah data yang belum tersedia di desain
 * (ditandai dengan placeholder berkurung siku `[...]`). Item bernilai `null`
 * sengaja tidak ditampilkan di halaman; isi nanti saat datanya ada.
 */

export const contact = {
  instagram: 'https://instagram.com/allstarinlineskate',
  // BELUM ADA: nomor WhatsApp admin (format wa.me, mis. https://wa.me/62812...).
  // Selama kosong, tombol kontak mengarah ke Instagram.
  whatsapp: '',
  tiktok: '',
  youtube: '',
  // BELUM ADA: nomor telepon klub untuk tautan "TELEPON" di footer.
  telepon: '',
  schedule: 'LUCKY SQUARE LT. 5, BANDUNG · PARKIR P2 TRANS STUDIO MALL',
}

/** Tujuan tombol "hubungi": WhatsApp bila ada, selain itu Instagram. */
export const contactHref = contact.whatsapp || contact.instagram

/** Statistik hero. value null = disembunyikan (datanya belum ada). */
export const stats: { value: string | null; label: string }[] = [
  { value: null, label: 'Murid terlatih' }, // BELUM ADA: jumlah murid terlatih
  { value: '5+', label: 'Tahun pengalaman' },
  { value: '5', label: 'Pelatih' },
  { value: null, label: 'Murid naik level' }, // BELUM ADA: persentase murid naik level
]

export const headCoach = {
  name: 'Kresnadea Saraga',
  role: 'Head Coach Allstar',
  avatarAlt: 'Kresnadea Saraga, head coach Allstar',
}

/** Mitra: desain belum menyertakan logo asli, hanya kotak placeholder "LOGO MITRA". */
export const partners = Array.from({ length: 6 }, () => 'LOGO MITRA') // BELUM ADA: logo mitra sebenarnya

export const trainingYears = '5 tahun'
export const foundedNote = 'Berdiri sejak tahun 2021'

export const satisfaction = '93%'

/**
 * Testimoni murid/orang tua: desain menyiapkan dua kartu kutipan dengan
 * placeholder rating/kutipan/nama, jadi disembunyikan sampai datanya ada.
 */
export const testimonials: { rating: string; quote: string; name: string; detail: string }[] = [
  // BELUM ADA: testimoni murid asli (rating, kutipan, nama) — dua kartu di
  // desain masih placeholder [RATING]/5, [Kutipan…], [NAMA MURID]/[NAMA ORANG TUA].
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
}

/**
 * Paket latihan. Baris "[JUMLAH] sesi per bulan" di desain dihapus (brief
 * §Isi 1): jumlah sesi belum ditentukan.
 */
export const plans: Plan[] = [
  {
    eyebrow: 'UNTUK YANG BARU MULAI',
    name: 'KELAS PEMULA',
    price: '350.000',
    features: ['Teknik berdiri, meluncur, dan berhenti', 'Cara jatuh yang aman'],
    cta: 'PILIH PAKET',
  },
  {
    eyebrow: 'PALING DIMINATI',
    name: 'KELAS BEGINNER-ELITE-PRO',
    price: '450.000',
    features: ['Kontrol, tikungan, dan crossover', 'Pilihan jalur speed atau slalom', 'Laporan progres berkala'],
    featured: true,
    cta: 'PILIH PAKET',
  },
  {
    eyebrow: 'PENDAMPINGAN PENUH',
    name: 'LATIHAN PRIVAT',
    price: 'Call us',
    features: ['Satu murid, satu pelatih', 'Target latihan pribadi', 'Persiapan lomba', 'Jadwal fleksibel'],
    cta: 'Call us',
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
  { label: 'TELEPON', href: contact.telepon ? `tel:${contact.telepon}` : '' },
].filter((l) => l.href !== '')
