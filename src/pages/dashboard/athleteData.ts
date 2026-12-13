/**
 * Isi contoh dashboard atlet (desain "Beranda Atlet" V2).
 *
 * PROTOTYPE: semua angka, nama, jadwal, dan status di file ini adalah contoh
 * tetap, belum dari API. Ganti per bagian saat datanya tersedia.
 */

/** Path ikon garis 24x24 dari desain. */
export const ICONS = {
  stretch: 'M12 4a2 2 0 1 0 0 .1M12 7v6l-4 7M12 13l4 7M6 9h12',
  wheel: 'M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
  video: 'M3 6h13v12H3zM16 10l5-3v10l-5-3',
  note: 'M5 3h14v18H5zM9 8h6M9 12h6M9 16h4',
  flag: 'M5 21V4h12l-2 4 2 4H5',
  card: 'M3 6h18v13H3zM3 10h18',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5v2a3 3 0 0 0 3 3M16 6h3v2a3 3 0 0 1-3 3M12 13v4M8 20h8',
  shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z',
} as const

export type IconName = keyof typeof ICONS

export const composition = [
  { label: 'Speed', value: 40, tone: 'ink' },
  { label: 'Slalom', value: 20, tone: 'accent' },
  { label: 'Teknik dasar', value: 30, tone: 'hatch' },
  { label: 'Istirahat', value: 10, tone: 'outline' },
] as const

export const summary = [
  { label: 'Sesi bulan ini', value: '24', delta: '+4', positive: true },
  { label: 'Lomba diikuti', value: '3', delta: '2026', positive: false },
  { label: 'Kehadiran', value: '92%', delta: '+5%', positive: true },
]

export const athlete = {
  name: 'Raka Pratama',
  detail: 'Speed Skating · Level 4',
  points: '1.240 PTS',
}

/** Jam latihan per hari minggu ini; hari dengan sorotan diberi tip. */
export const weekHours = [
  { day: 'SEN', name: 'Senin', hours: 1 },
  { day: 'SEL', name: 'Selasa', hours: 1.5 },
  { day: 'RAB', name: 'Rabu', hours: 0 },
  { day: 'KAM', name: 'Kamis', hours: 1.5 },
  { day: 'JUM', name: 'Jumat', hours: 0.5 },
  { day: 'SAB', name: 'Sabtu', hours: 2, tip: '2J 00M' },
  { day: 'MIN', name: 'Minggu', hours: 0 },
]
export const weekTotal = '6,5 j'

/** Stopwatch latihan hari ini: target 90 menit, sudah berjalan 35:20. */
export const TRAINING_TARGET_SECONDS = 90 * 60
export const TRAINING_START_SECONDS = 35 * 60 + 20

export const levelProgress = {
  target: 'Level 5',
  percent: '62%',
  parts: [
    { label: 'Teknik', value: '80%', weight: 5, tone: 'accent' },
    { label: 'Speed', value: '60%', weight: 3, tone: 'ink' },
    { label: 'Ketahanan', value: '40%', weight: 2, tone: 'blue' },
  ],
  nextTest: 'SAB 19 DES',
} as const

export const tasks: { title: string; when: string; icon: IconName; done: boolean }[] = [
  { title: 'Pemanasan & peregangan', when: 'SEN 15:00', icon: 'stretch', done: true },
  { title: 'Drill crossover 10 putaran', when: 'SEL 15:30', icon: 'wheel', done: true },
  { title: 'Sprint 200 m × 4', when: 'KAM 15:00', icon: 'bolt', done: false },
  { title: 'Tonton video review', when: 'KAM 16:00', icon: 'video', done: false },
  { title: 'Isi jurnal latihan', when: 'JUM 19:00', icon: 'note', done: false },
  { title: 'Simulasi uji level', when: 'SAB 16:00', icon: 'flag', done: false },
]

export type PillTone = 'good' | 'review' | 'neutral' | 'muted'

export const records: { id: string; title: string; line1: string; line2: string; icon: IconName; pill: string; tone: PillTone }[] = [
  { id: 'alat', title: 'Perlengkapan', line1: 'Sepatu Allstar 3×110 mm', line2: 'Ukuran 41 · cek roda tiap 2 minggu', icon: 'wheel', pill: 'CEK RODA', tone: 'neutral' },
  { id: 'bayar', title: 'Pembayaran', line1: 'Kelas Reguler · Lunas', line2: 'Tagihan berikutnya 1 Januari 2027', icon: 'card', pill: 'LUNAS', tone: 'good' },
  { id: 'sertifikat', title: 'Sertifikat level', line1: 'Level 4 · Speed Skating', line2: 'Diterbitkan Oktober 2026', icon: 'trophy', pill: 'LV 4', tone: 'muted' },
  { id: 'sehat', title: 'Data kesehatan', line1: 'Formulir perlu diperbarui', line2: 'Terakhir diisi Juni 2026', icon: 'shield', pill: 'PERLU DIISI', tone: 'review' },
]

export const schedule = {
  title: 'Jadwal · Desember 2026',
  prev: 'NOV',
  next: 'JAN',
  days: [
    { name: 'Sen', date: 14 },
    { name: 'Sel', date: 15 },
    { name: 'Rab', date: 16 },
    { name: 'Kam', date: 17 },
    { name: 'Jum', date: 18 },
    { name: 'Sab', date: 19, highlight: true },
  ],
  hours: ['15:00', '16:00', '17:00', '18:00'],
  /** col: indeks hari (0 = Sen), row: indeks jam (0 = 15:00), span dalam kolom. */
  events: [
    { title: 'Latihan speed', meta: '15:00–16:30 · Lapangan Banteng', col: 0, row: 0, span: 2, tone: 'ink' },
    { title: 'Review video teknik', meta: '16:00 · ONLINE', col: 2, row: 1, span: 2, tone: 'plain' },
    { title: 'Uji kenaikan level', meta: 'SAB 17:00 · BAWA KARTU', col: 4, row: 2, span: 2, tone: 'accent' },
  ],
} as const
