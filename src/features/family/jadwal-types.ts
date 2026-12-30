// Types for /api/v1/family/schedule + .../sessions/{id}/confirm|izin +
// .../attendance (kontrak jadwal-latihan.md, desain v6
// JadwalLatihan.dc.html). Mirrors allstar-backend
// src/app/schemas/schedule.py field-for-field (diperiksa terhadap commit
// jl-backend 30f5213 "feat(jadwal-latihan): backend lengkap").

export type SessionStatus = 'terjadwal' | 'berlangsung' | 'terkirim' | 'diliburkan'

/** `my_status`: RSVP atau absensi coach untuk sesi ini, dari sudut pandang keluarga. Absensi coach menang atas RSVP begitu dicatat. */
export type MyStatus = 'none' | 'konfirmasi' | 'izin' | 'hadir' | 'telat' | 'alpa'

export type IzinReason = 'sakit' | 'sekolah' | 'keluarga' | 'lainnya'

export interface ScheduleAthlete {
  athlete_id: string
  name: string
  initials: string
  program: string
  level: string | null
}

export interface ScheduleSession {
  session_id: string
  athlete_id: string
  /** "YYYY-MM-DD", kalender klub (WIB). */
  date: string
  /** "HH:MM:SS" waktu klub lokal (bukan UTC — sama seperti sesi-latihan `time`). */
  start: string
  end: string
  program: string
  level: string | null
  /** null bila venue sesi belum diisi (kontrak backend: `venue: str | None`). */
  venue: string | null
  coaches: string[]
  status: SessionStatus
  materials_title: string | null
  my_status: MyStatus
  izin_reason: string | null
  /** true bila masih bisa konfirmasi/izin: sebelum mulai dan bukan diliburkan. */
  can_act: boolean
}

/** `next_session` dari backend — dipakai hanya sebagai referensi; FE menghitung sendiri dari `sessions` (lihat `nextSessionFor`) supaya dites murni tanpa bergantung urutan field server. */
export interface NextSessionRef {
  athlete_id: string
  session_id: string | null
}

export interface FamilyScheduleOut {
  athletes: ScheduleAthlete[]
  sessions: ScheduleSession[]
  next_session: NextSessionRef[]
}

export interface MonthAttendance {
  /** "YYYY-MM-DD" — tanggal 1 bulan tsb (kontrak backend: `month: date`). */
  month: string
  hadir: number
  izin: number
  alpa: number
  total: number
  pct: number | null
}

export interface RecentAttendanceItem {
  session_id: string
  date: string
  status: 'hadir' | 'telat' | 'izin' | 'alpa'
  izin_reason: string | null
}

export interface AthleteAttendanceOut {
  hadir: number
  izin: number
  alpa: number
  /** Total dihitung (tidak termasuk izin, diliburkan, & sesi mendatang). */
  total: number
  /** null bila belum ada sesi dihitung (total 0) — ditampilkan sebagai "—" di FE. */
  pct: number | null
  meets_level_req: boolean
  per_month: MonthAttendance[]
  recent: RecentAttendanceItem[]
}

export interface IzinPayload {
  reason: IzinReason
  note?: string | null
}
