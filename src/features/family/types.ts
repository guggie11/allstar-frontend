// Types for /api/v1/family (kontrak Profil anak, Tahap 1, desain v6).
// Mirrors allstar-backend/src/app/api/v1/family field-for-field.

export type DominantHand = 'right' | 'left' | 'both' | null
export type BloodType = 'A' | 'B' | 'AB' | 'O' | null
export type UpdatedByRole = 'parent' | 'admin' | null
export type InjurySource = 'parent' | 'coach'
export type InjuryStatus = 'waiting' | 'recovering' | 'recovered'
export type ConsentKind = 'media' | 'internal' | 'external_race' | 'ai'

export interface FamilyAthleteListItem {
  id: string
  name: string
  first_name: string
  initials: string
  reg_no: string
  status: string
  is_self: boolean
  program: { id: string; name: string }
  level: string | null
  coach: string | null
  submitted_at: string
  age: number
  /** Foto sampul (gallery) anak ini, untuk avatar chip pemilih anak — null jika belum ada. */
  cover_photo_id?: string | null
}

interface SectionMeta {
  updated_at: string | null
  updated_by_role: UpdatedByRole
}

export interface GeneralSection extends SectionMeta {
  nickname: string | null
  birth_place: string | null
  address: string | null
  dominant_hand: DominantHand
}

export interface SchoolSection extends SectionMeta {
  school_name: string | null
  school_grade: string | null
  school_pickup: string | null
  school_note: string | null
}

export interface HealthSection extends SectionMeta {
  blood_type: BloodType
  allergy: string | null
  health_condition: string | null
  medication_carried: string | null
  routine_medication: string | null
  doctor: string | null
  insurance: string | null
  coach_message: string | null
  height_cm: number | null
  weight_kg: number | null
}

export interface GearSection extends SectionMeta {
  shoe: string | null
  helmet: string | null
  protector: string | null
  jersey: string | null
  registration_gear: string
}

export interface AccountHolder {
  name: string
  relation: string
  phone: string
  email: string
  /** true jika akun utama juga terdaftar sebagai salah satu kontak darurat (urutan 1). */
  is_emergency_contact: boolean
}

export interface AthleteContact {
  id: string
  name: string
  relation: string
  phone: string
  can_pickup: boolean
  emergency_order: 1 | 2 | null
  note: string | null
}

export interface AthleteInjury {
  id: string
  occurred_on: string
  what: string
  care: string | null
  source: InjurySource
  status: InjuryStatus
  created_at: string
}

export interface ConsentState {
  granted: boolean
  updated_at: string | null
}

export interface ConsentsOut {
  media: ConsentState
  internal: ConsentState
  external_race: ConsentState
  ai: ConsentState
}

export type DocumentKey = 'birth_cert' | 'school_card' | 'health_letter' | 'pas_photo'
export type DocumentStatus = 'missing' | 'uploaded' | 'expiring' | 'expired'

export interface DocumentFile {
  id: string
  content_type: string
  uploaded_at: string
  valid_until: string | null
  is_pdf: boolean
}

export interface DocumentItem {
  key: DocumentKey
  label: string
  required: boolean
  status: DocumentStatus
  file: DocumentFile | null
}

/** GET /family/athletes/{id}/photos — item galeri, terbaru dulu. */
export interface PhotoItem {
  id: string
  uploaded_at: string
  is_cover: boolean
  width: number
  height: number
}

export interface FamilyAthleteDetail {
  id: string
  name: string
  first_name: string
  initials: string
  reg_no: string
  status: string
  is_self: boolean
  program: { id: string; name: string }
  level: string | null
  coach: string | null
  submitted_at: string
  age: number
  sex: 'L' | 'P'
  birth_date: string
  general: GeneralSection
  school: SchoolSection | null
  health: HealthSection
  gear: GearSection
  account_holder: AccountHolder
  contacts: AthleteContact[]
  injuries: AthleteInjury[]
  consents: ConsentsOut
  documents: DocumentItem[]
  /** Foto sampul (galeri) — null jika belum ada foto. */
  cover: { id: string } | null
  photo_count: number
}

export type SectionKey = 'general' | 'school' | 'health' | 'gear'

export interface GeneralPayload {
  nickname: string | null
  birth_place: string | null
  address: string | null
  dominant_hand: DominantHand
}

export interface SchoolPayload {
  school_name: string | null
  school_grade: string | null
  school_pickup: string | null
  school_note: string | null
}

export interface HealthPayload {
  blood_type: BloodType
  allergy: string | null
  health_condition: string | null
  medication_carried: string | null
  routine_medication: string | null
  doctor: string | null
  insurance: string | null
  coach_message: string | null
}

export interface GearPayload {
  shoe: string | null
  helmet: string | null
  protector: string | null
  jersey: string | null
}

export interface ContactPayload {
  name: string
  relation: string
  phone: string
  can_pickup: boolean
  emergency_order: 1 | 2 | null
  note: string | null
}

export interface InjuryPayload {
  occurred_on: string
  what: string
  care: string | null
}

// Types for /api/v1/family/members + /family/invitations (kontrak Keluarga &
// akses ayah-ibu, Tahap 2, desain v6 papan 3.8b).

export interface FamilyMember {
  user_id: string
  name: string
  /** Null bila akun dibuat sebelum memilih Ayah/Ibu (lihat needs_relation). */
  relation: string | null
  email: string
  phone: string
  is_owner: boolean
  is_me: boolean
}

export interface FamilyPendingInvitation {
  id: string
  email: string
  relation: string
  status: 'pending'
  expires_at: string
  invited_by_name: string
}

export interface FamilyMembersOut {
  members: FamilyMember[]
  invitation: FamilyPendingInvitation | null
  can_invite: boolean
  invite_relation: 'Ayah' | 'Ibu' | null
  needs_relation: boolean
}

export interface SendInvitationPayload {
  email: string
}

// Types for /api/v1/family/athletes/{id}/races (kontrak Riwayat lomba,
// papan 3.6, desain v6). Mirrors allstar-backend schemas/family.py
// field-for-field (final alignment TODO: lihat laporan).

export type RaceEventKey = 'sprint_200' | 'm500' | 'm1000' | 'classic_slalom' | 'speed_slalom' | 'battle_slide'
export type RaceDiscipline = 'Speed' | 'Slalom' | 'Campuran'
export type Medal = 'emas' | 'perak' | 'perunggu' | null

export interface RaceResultOut {
  id: string
  event: RaceEventKey
  event_label: string
  time_ms: number | null
  result_label: string
  rank: number | null
  field_size: number | null
  rank_label: string
  medal: Medal
  is_pb_new: boolean
}

export interface RaceFileOut {
  id: string
  content_type: string
  is_pdf: boolean
  label: string
}

export interface RaceOut {
  id: string
  name: string
  date: string
  location: string | null
  discipline: RaceDiscipline
  coach_note: string | null
  best_label: string
  results: RaceResultOut[]
  files: RaceFileOut[]
}

export interface PbChartPoint {
  race_id: string
  date: string
  ms: number
}

export interface RaceStats {
  races: number
  medals: { emas: number; perak: number; perunggu: number }
  pb_200: { ms: number; sub_text: string | null } | null
}

export interface RaceHistoryOut {
  stats: RaceStats
  pb_chart: PbChartPoint[]
  years: number[]
  races: RaceOut[]
}

export interface ReportResultPayload {
  name: string
  date: string
  location?: string | null
  event: RaceEventKey
  time_seconds?: number
  result_text?: string
  rank?: number | null
  field_size?: number | null
  medal?: Exclude<Medal, null>
}

export interface UpdateRacePayload {
  name?: string
  date?: string
  location?: string | null
}

export interface UpdateResultPayload {
  event?: RaceEventKey
  time_seconds?: number
  result_text?: string
  rank?: number | null
  field_size?: number | null
  medal?: Exclude<Medal, null>
}

// Types for /api/v1/family/athletes/{id}/measurements (kontrak Komposisi
// tubuh, papan 3.5, desain v6 KomposisiTubuh.dc.html). Mirrors
// allstar-backend schemas/family.py field-for-field (final alignment TODO:
// lihat laporan).

export type MeasurementDelta = string | null

export interface MeasurementPointOut {
  id: string
  date: string
  height_cm: number | null
  /** Tinggi yang DIPAKAI untuk BMI — bisa dari pengukuran ini atau carried dari pengukuran lebih lama (lihat height_carried). */
  height_used_cm: number | null
  /** true bila height_used_cm berasal dari pengukuran SEBELUMNYA (tinggi pengukuran ini sendiri belum diisi). */
  height_carried: boolean
  weight_kg: number
  bmi: number | null
  fat_pct: number | null
  fat_kg: number | null
  muscle_kg: number | null
  skeletal_kg: number | null
  measured_by: string | null
}

export interface MeasurementDeltas {
  weight: MeasurementDelta
  bmi: MeasurementDelta
  fat_pct: MeasurementDelta
  fat_kg: MeasurementDelta
  muscle: MeasurementDelta
  skeletal: MeasurementDelta
}

export interface MeasurementCardsOut {
  date: string
  measured_by: string | null
  height_cm: number | null
  height_last_cm: number | null
  height_last_date: string | null
  deltas: MeasurementDeltas
  coach_note: string | null
}

export interface MeasurementHistoryOut {
  latest: MeasurementCardsOut | null
  series: MeasurementPointOut[]
  history: MeasurementPointOut[]
}

export interface MeasurementPayload {
  date: string
  weight_kg: number
  height_cm?: number | null
  fat_pct?: number | null
  muscle_kg?: number | null
  skeletal_kg?: number | null
  measured_by?: string | null
}

export type UpdateMeasurementPayload = Partial<MeasurementPayload>

// Types for GET /api/v1/family/athletes/{id}/home (kontrak beranda-atlet.md,
// Tahap A, desain v8 AtletHome.dc.html / BerandaHP.dc.html). Hasil agregat
// satu endpoint — FE tidak memanggil /measurements, /payments dkk terpisah
// untuk Beranda (kontrak §Backend: "ONE aggregate endpoint").
// Diverifikasi field-demi-field terhadap bh-backend commit 10da6c9
// (app/schemas/family_home.py AthleteHomeOut dkk) — nama field & bentuk
// SAMA PERSIS (snake_case Python → sama di JSON, pydantic tidak alias).

export interface BerandaLevelRef {
  id: string
  name: string
  alias: string | null
}

export interface BerandaCoachRef {
  id: string
  name: string
}

export interface BerandaHeaderOut {
  id: string
  name: string
  first_name: string
  initials: string
  /** 'pending' | 'trial' | 'accepted' | 'active' | 'declined' dst — sama kosakata dgn /family/athletes & /daftar. */
  status: string
  level: BerandaLevelRef | null
  program: { id: string; name: string } | null
  coach: BerandaCoachRef | null
  /** decided_at atau created_at (UTC) — FE memformat "sejak {bulan} {tahun}" (lihat sinceLabel). */
  member_since: string | null
  cover_photo_id: string | null
}

export interface BerandaKpis {
  sessions_month_attended: number
  sessions_month_total: number
  races_this_year: number
  /** null bila belum ada sesi yang bisa dihitung di jendela 3 bulan — KPI tampil "—" bukan "0%". */
  attendance_3mo_pct: number | null
}

export interface BerandaHourBar {
  /** 0=Senin .. 6=Minggu (WIB). */
  weekday: number
  date: string
  hours: number
}

export interface BerandaHoursWeek {
  /** Selalu 7, Senin..Minggu. */
  bars: BerandaHourBar[]
  total_hours: number
  week_start: string
  week_end: string
}

export interface BerandaMeasurementDeltas {
  weight: string | null
  bmi: string | null
  fat_pct: string | null
  fat_kg: string | null
  muscle: string | null
  skeletal: string | null
}

/** Sama persis CardsOut (GET /family/athletes/{id}/measurements) — kartu "Pengukuran terakhir". */
export interface BerandaMeasurementCard {
  date: string
  measured_by: string | null
  height_cm: number | null
  height_last_cm: number | null
  height_last_date: string | null
  deltas: BerandaMeasurementDeltas
  coach_note: string | null
}

export interface BerandaWeightPoint {
  date: string
  weight_kg: number
}

export interface BerandaMeasurement {
  has_data: boolean
  latest: BerandaMeasurementCard | null
  /** Sampai 6 titik, oldest dulu — satu titik terakhir per bulan kalender. */
  trend: BerandaWeightPoint[]
}

/** Kosakata sama persis PaymentKidOut (halaman Pembayaran) — 'ditolak' BUKAN status terpisah (lihat reject_reason). */
export type BerandaPaymentStatus = 'lunas' | 'menunggu' | 'terlambat' | 'belum' | 'dispensasi' | 'none'

export interface BerandaPayment {
  has_invoice: boolean
  status: BerandaPaymentStatus
  amount: number | null
  due_date: string | null
  reject_reason: string | null
  next_due: string | null
}

export interface BerandaHealth {
  allergy: string | null
  health_condition: string | null
  blood_type: string | null
  doctor: string | null
  /** golongan darah DAN dokter terisi (deviation backend, bukan field eksplisit di kontrak). */
  complete: boolean
}

// --- Tahap B: Report sesi + Jadwal minggu depan (kontrak beranda-tahapB.md) -

export type ReportTrend = 'up' | 'down' | 'same' | 'new'

export interface BerandaReportItem {
  material_id: string
  name: string
  score: number
  trend: ReportTrend
  delta: number | null
}

/** Salah satu dari ≤3 sesi terkirim terakhir, terlama dulu (kontrak §Report sesi: "newest last"). */
export interface BerandaReportSession {
  session_id: string
  date: string
  coach_name: string
  note: string | null
  items: BerandaReportItem[]
}

export type NextWeekKind = 'regular' | 'bersama' | 'libur'

export interface BerandaNextWeekSession {
  date: string
  start: string
  end: string
  kind: NextWeekKind
  label: string
  cancel_reason: string | null
}

export interface BerandaNextWeek {
  start: string
  end: string
  sessions: BerandaNextWeekSession[]
}

export interface BerandaHomeOut {
  today: string
  /** true selagi status pending/trial (kontrak §Status gates) — FE pakai field ini langsung, tidak menebak dari `athlete.status`. */
  gated: boolean
  athlete: BerandaHeaderOut
  /** Nama hari singkat slot reguler anak ini, mis. ["Sen","Kam"] — selalu array (bisa kosong), tidak pernah null. */
  subtitle_days: string[]
  kpis: BerandaKpis | null
  hours_week: BerandaHoursWeek | null
  measurement: BerandaMeasurement
  payment: BerandaPayment
  health: BerandaHealth
  /** ≤3 sesi terkirim terakhir (terbaru di akhir array) — null saat gated. */
  report_sessions: BerandaReportSession[] | null
  materials_scored: number
  /** null bila tidak ada denominator kurikulum yang bisa diandalkan (kontrak §Report sesi). */
  materials_total: number | null
  /** Senin–Minggu berikutnya (WIB) — null saat gated. */
  next_week: BerandaNextWeek | null
}
