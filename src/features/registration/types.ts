// Types for /api/v1/registration (design v4 papan 09). Mirrors
// allstar-backend/src/app/schemas/registration.py field-for-field.
import type { FirstSession } from '@/features/registration-review/types'

export type RegKind = 'parent' | 'self'
export type Relation = 'Ayah' | 'Ibu' | 'Wali'
export type Experience = 'none' | 'self_taught' | 'club'
export type Gear = 'complete' | 'skates_only' | 'advice'
export type AthleteStatus = 'draft' | 'pending' | 'trial' | 'accepted' | 'active' | 'declined'

export interface ProgramOption {
  id: string
  name: string
  kind: string
  schedule: string
}

export interface AccountCreatePayload {
  kind: RegKind
  name: string
  email: string
  password: string
  phone: string
  relation: Relation | null
}

export interface GoogleAccountCreatePayload {
  kind: RegKind
  name: string
  phone: string
  relation: Relation | null
}

export interface GoogleSignupDetails {
  email: string
  name: string
}

export interface AthletePayload {
  name: string
  birth_date: string
  sex: 'L' | 'P'
  experience: Experience
  previous_club: string | null
  gear: Gear
  health_condition: string | null
  allergy: string | null
  injury: string | null
  emergency_same_as_account: boolean
  emergency_name: string | null
  emergency_phone: string | null
  program_id: string
  /** Kontrak Tahap B §Daftar: opsional, default false; `former_level_id`
   * wajib bila true (422 bila diisi tapi former_member false — validator
   * server membersihkannya). */
  former_member: boolean
  former_level_id: string | null
}

/** Level aktif untuk select "Level terakhir" — GET /registration/levels (publik). */
export interface LevelOption {
  id: string
  name: string
}

/** Laporan hasil sesi coba di akun orang tua (board 2.2) — hanya terisi
 * setelah admin publikasikan (`report_published_at`), tolak Tahap A
 * termasuk (selalu "terpublikasi"). Bentuk persis `ParentReportOut` di
 * backend (registration.py ~635) — `first_session` OBJEK, bukan string. */
export interface AthleteReport {
  result: 'diterima' | 'ditolak'
  level: string | null
  program: string | null
  first_session: FirstSession | null
  coach_name: string | null
  scores: Array<{ name: string; tier_name: string; score: number }>
  note: string | null
  reason: string | null
  advice: string | null
}

export interface AthleteOut extends AthletePayload {
  id: string
  is_self: boolean
  age: number
  age_category: string
  program_name: string
  status: AthleteStatus
  reg_no: string | null
  submitted_at: string | null
  media_consent: boolean
  /** `ParentTrialOut` backend (registration.py) juga punya `coach_name`,
   * tapi FE sengaja TIDAK memakainya di sini — kartu status Daftar tidak
   * pernah menampilkan nama coach sebelum laporan dipublikasikan (lihat
   * `statusHeadlineBody`/kartu "Sesi coba dijadwalkan"). Field ekstra di
   * respons JSON diabaikan dengan aman oleh TS/axios, bukan bug. */
  trial: { date: string; start: string; end: string; venue: string | null } | null
  /** Hanya terisi saat status declined (Tahap A, sebelum Tahap B — pertahankan untuk kompatibilitas). */
  decision: { reason: string; note: string | null } | null
  /** Hanya terisi setelah laporan dipublikasikan (board 2.2). */
  report: AthleteReport | null
  /** Nama level terakhir (member lama) — null bila `former_member` false
   * atau levelnya sudah tidak aktif/dihapus. Dikirim backend sejak e9cb028. */
  former_level: { id: string; name: string } | null
}

export interface RegistrationOut {
  kind: RegKind
  name: string
  email: string
  phone: string
  relation: Relation | null
  email_verified: boolean
  athletes: AthleteOut[]
}

export interface SubmitPayload {
  rules: boolean
  risk: boolean
  data: boolean
  media: boolean
}
