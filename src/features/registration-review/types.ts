// Types for /api/v1/admin/registrations (Tahap A, PendaftaranAdmin.dc.html
// papan 5.2). Mirrors allstar-backend/src/app/schemas/registration.py
// (bagian admin) field-for-field — lihat pendaftaran-a-api.md.

// Tahap B (board 5.2 §3-5): 'keputusan' sekarang tahap nyata — asesmen
// sudah ada, keputusan Head Coach belum disimpan. _STAGE_RANK BE: baru <
// jadwal < asesmen < keputusan < selesai.
export type Stage = 'baru' | 'jadwal' | 'asesmen' | 'keputusan' | 'selesai'
export type StageFilter = 'semua' | Stage

export interface ProgramRef {
  id: string
  name: string
}

export interface TrialSummary {
  date: string
  start: string
  end: string
  venue: string
  /** Dikirim backend sejak commit 8a31125 (review follow-up item 5). */
  contacted: boolean
}

export interface RegistrationListItem {
  id: string
  reg_no: string
  name: string
  age: number
  age_category: string
  program: ProgramRef
  parent_name: string
  stage: Stage
  status: string
  submitted_at: string
  waiting_days: number
  trial: TrialSummary | null
  decision_reason: string | null
  /** Badge "MEMBER LAMA" (kontrak §Owner decisions #3). */
  former_member: boolean
  /** null = belum dipublikasikan. Tahap-A reject (status langsung
   * 'declined', tanpa alur publish) TIDAK pernah mengisi field ini — lihat
   * `waitLabel()` untuk aturan "sudah terkirim" yang mencakup kasus itu. */
  report_published_at: string | null
}

export interface RegistrationCounts {
  semua: number
  baru: number
  jadwal: number
  asesmen: number
  keputusan: number
  selesai: number
  baru_menunggu_2_hari: number
}

export interface RegistrationListData {
  items: RegistrationListItem[]
  counts: RegistrationCounts
  total: number
  page: number
  per_page: number
}

export interface ParentInfo {
  name: string
  relation: string
  phone: string
  email: string
  kind: string
}

export interface ReviewChecks {
  data: boolean
  setuju: boolean
  kontak: boolean
  sehat: boolean
}

export interface CoachRef {
  id: string
  name: string
  specialization: string | null
}

export interface TrialDetail {
  session_id: string
  date: string
  start: string
  end: string
  venue: string
  coach: CoachRef | null
  contacted: boolean
  attended: boolean | null
  absences: number
  scheduled_at: string
}

export interface DecisionDetail {
  reason: string
  note: string | null
  decided_at: string
  decided_by_name: string | null
}

// ---- Tahap B: asesmen, penempatan & keputusan, laporan ----------------

export interface LevelRef {
  id: string
  name: string
  order?: number
}

export interface MaterialDiscipline {
  id: string
  name: string
}

/** GET .../assessment-materials — kurikulum Teknik + Trik aktif saja. */
export interface AssessmentMaterial {
  id: string
  name: string
  hint: string | null
  tier: { id: string; name: string; order: number }
  subcategory: string
  top: 'teknik' | 'trik'
  disciplines: MaterialDiscipline[]
}

export interface AssessmentScoreInput {
  material_id: string
  score: number
}

/** PUT .../{id}/assessment body. */
export interface AssessmentPayload {
  scores: AssessmentScoreInput[]
  gear_safe: boolean
  note: string
}

export interface AssessmentScoreOut {
  /** null bila material sudah dihapus setelahnya — nama/skor tetap tampil
   * dari snapshot, hanya saja tak bisa dipakai untuk pre-fill ulang. */
  material_id: string | null
  name: string
  tier_name: string
  score: number
}

export interface AssessmentDetail {
  /** null bila coach penilai sudah dihapus dari sistem. */
  coach_name: string | null
  gear_safe: boolean
  note: string
  /** null hanya secara teoretis (asesmen selalu dicap waktu saat disimpan),
   * tetap dijaga nullable sesuai skema backend. */
  assessed_at: string | null
  /** Rata-rata keseluruhan, 1 desimal. */
  avg: number | null
  suggested_level: LevelRef | null
  scores: AssessmentScoreOut[]
}

export type LevelChange = 'tetap' | 'naik' | 'turun' | null

export interface FirstSession {
  date: string
  start: string
  end: string
  venue: string | null
}

/** Preview jadwal per level (board 5.2 step 4, sebelum keputusan disimpan)
 * — satu per level kelas aktif. Dipakai live mengikuti radiogroup "Level
 * awal" (desain schedOf/firstOf). */
export interface PlacementOption {
  level_id: string
  class_schedule: string | null
  first_session: FirstSession | null
}

export interface PlacementDetail {
  decision: 'terima' | 'tolak' | null
  level: LevelRef | null
  reason: string | null
  note: string | null
  first_session: FirstSession | null
  class_schedule: string | null
  report_published_at: string | null
  report_called: boolean
  level_change: LevelChange
  options: PlacementOption[]
}

/** POST .../{id}/decision body. */
export interface DecisionPayload {
  decision: 'terima' | 'tolak'
  level_id?: string
  reason?: RejectReason
  note?: string | null
}

export interface RegistrationDetail {
  id: string
  reg_no: string
  name: string
  birth_date: string
  age: number
  age_category: string
  sex: 'L' | 'P'
  program: { id: string; name: string; kind: string }
  experience: string
  previous_club: string | null
  gear: string
  health_condition: string | null
  allergy: string | null
  injury: string | null
  emergency_same_as_account: boolean
  emergency_name: string | null
  emergency_phone: string | null
  media_consent: boolean
  submitted_at: string
  waiting_days: number
  stage: Stage
  status: string
  parent: ParentInfo
  checks: ReviewChecks
  trial: TrialDetail | null
  decision: DecisionDetail | null
  family: FamilyAdminInfo
  former_member: boolean
  former_level: LevelRef | null
  assessment: AssessmentDetail | null
  placement: PlacementDetail | null
}

export interface FamilyAdminMember {
  user_id: string
  name: string
  /** Null bila akun dibuat sebelum memilih Ayah/Ibu. */
  relation: string | null
  email: string
  is_owner: boolean
}

export interface FamilyAdminInvitation {
  email: string
  relation: string
  expires_at: string
}

export interface FamilyAdminInfo {
  members: FamilyAdminMember[]
  invitation: FamilyAdminInvitation | null
}

export interface TrialSlot {
  key: string
  /** null untuk slot khusus (lihat `custom`). */
  program_slot_id: string | null
  date: string
  /** 0 = Senin … 6 = Minggu (seperti program_slots). Tampilan memakai `date`. */
  weekday: number
  start: string
  end: string
  venue: string
  level_name: string | null
  capacity: number
  booked: number
  full: boolean
  /** Slot sesi coba admin (bukan dari jadwal latihan program). */
  custom: boolean
  /** Selalu terisi untuk slot khusus; terisi untuk slot program bila sesinya sudah ada. */
  trial_session_id: string | null
}

export interface Venue {
  id: string
  name: string
}

export interface Coach {
  id: string
  name: string
  specialization: string | null
  position: string | null
}

/** Payload kapasitas: salah satu dari dua bentuk (slot khusus vs slot program) — lihat kontrak. */
export type CapacityPayload =
  | { trial_session_id: string; capacity: number }
  | { program_slot_id: string; date: string; capacity: number }

/** Payload jadwal sesi coba: salah satu dari dua bentuk (slot khusus vs slot program). */
export type SchedulePayload =
  | { trial_session_id: string; coach_id: string; contacted: boolean }
  | { program_slot_id: string; date: string; coach_id: string; contacted: boolean }

export interface CreateTrialSlotPayload {
  date: string
  start: string
  end: string
  venue_id: string
  capacity: number
}

export const REJECT_REASONS = [
  'Usia belum memenuhi',
  'Perlu surat izin dokter dulu',
  'Kelas penuh · masuk daftar tunggu',
  'Tidak hadir sesi coba 2 kali',
  'Lainnya',
] as const
export type RejectReason = (typeof REJECT_REASONS)[number]
