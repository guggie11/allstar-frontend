/**
 * Isi landing page ALLSTAR Akademi Inline Skate.
 *
 * PROTOTYPE: nilai bertanda `// CONTOH` adalah isian sementara (angka, nama,
 * harga, testimoni, mitra, lokasi). Ganti dengan data asli klub sebelum
 * landing page dipromosikan. Tautan yang kosong ('') tidak ditampilkan.
 */

export const contact = {
  instagram: 'https://instagram.com/allstarinlineskate',
  // Diisi nomor WhatsApp admin (format wa.me, mis. https://wa.me/62812...).
  // Selama kosong, tombol kontak mengarah ke Instagram.
  whatsapp: '',
  tiktok: '',
  youtube: '',
  /** Lokasi dan jadwal latihan. */
  schedule: 'Lapangan Banteng, Jakarta Pusat · Sabtu & Minggu, 07.00–09.00', // CONTOH
}

/** Tujuan tombol daftar/hubungi: WhatsApp bila ada, selain itu Instagram. */
export const contactHref = contact.whatsapp || contact.instagram

export const stats = [
  { value: '350+', label: 'Murid terlatih' }, // CONTOH
  { value: '8+', label: 'Tahun pengalaman' }, // CONTOH
  { value: '12', label: 'Pelatih' }, // CONTOH
  { value: '92%', label: 'Murid naik level' }, // CONTOH
]

export const headCoach = {
  name: 'Coach Raka Pratama', // CONTOH
  initials: 'RP',
  role: 'Pelatih Kepala Allstar',
}

export const partners = [
  'Roda Sport', // CONTOH
  'Arena Gerak', // CONTOH
  'Kinetic Wheels', // CONTOH
  'Juara Cup', // CONTOH
  'Satu Langkah Kids', // CONTOH
  'Lintas Kota', // CONTOH
]

export const trainingHours = '12K+' // CONTOH
export const satisfaction = '96%' // CONTOH

export const testimonials = [
  {
    rating: '5.0', // CONTOH
    quote:
      'Awalnya takut jatuh terus. Sekarang sudah berani meluncur sendiri dan belajar berhenti dengan benar. Coach-nya sabar banget.', // CONTOH
    name: 'Nadia, 9 tahun', // CONTOH
    initials: 'N',
    detail: 'Kelas Pemula',
  },
  {
    rating: '4.9', // CONTOH
    quote:
      'Anak saya jadi lebih percaya diri, bukan cuma saat skating. Laporan progresnya rutin, jadi kami tahu apa yang sedang dilatih.', // CONTOH
    name: 'Ibu Rina', // CONTOH
    initials: 'R',
    detail: 'Orang tua murid Kelas Anak',
  },
]

export type Period = 'bulan' | 'sesi'

export interface Plan {
  eyebrow: string
  name: string
  price: Record<Period, string>
  features: string[]
  featured?: boolean
}

export const plans: Plan[] = [
  {
    eyebrow: 'UNTUK YANG BARU MULAI',
    name: 'KELAS PEMULA',
    price: { bulan: '450.000', sesi: '65.000' }, // CONTOH
    features: [
      'Teknik berdiri, meluncur, dan berhenti',
      'Cara jatuh yang aman',
      '8 sesi per bulan', // CONTOH
    ],
  },
  {
    eyebrow: 'PALING DIMINATI',
    name: 'KELAS REGULER',
    price: { bulan: '650.000', sesi: '60.000' }, // CONTOH
    features: [
      'Kontrol, tikungan, dan crossover',
      'Pilihan jalur speed atau slalom',
      'Laporan progres berkala',
      '12 sesi per bulan', // CONTOH
    ],
    featured: true,
  },
  {
    eyebrow: 'PENDAMPINGAN PENUH',
    name: 'LATIHAN PRIVAT',
    price: { bulan: '1.200.000', sesi: '325.000' }, // CONTOH
    features: ['Satu murid, satu pelatih', 'Target latihan pribadi', 'Persiapan lomba', 'Jadwal fleksibel'],
  },
]

export const navLinks = [
  { href: '#beranda', label: 'BERANDA' },
  { href: '#tentang', label: 'TENTANG' },
  { href: '#paket', label: 'PROGRAM' },
  { href: '#progres', label: 'PROGRES MURID' },
  { href: '#kontak', label: 'KONTAK' },
]

export const socialLinks = [
  { label: 'INSTAGRAM', href: contact.instagram },
  { label: 'TIKTOK', href: contact.tiktok },
  { label: 'YOUTUBE', href: contact.youtube },
  { label: 'WHATSAPP', href: contact.whatsapp },
].filter((l) => l.href !== '')
