// Types for /api/v1/registration (design v4 papan 09). Mirrors
// allstar-backend/src/app/schemas/registration.py field-for-field.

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
  /** Hanya terisi saat status trial (tahap jadwal/asesmen) — kontrak admin registrations §Akun orang tua. */
  trial: { date: string; start: string; end: string; venue: string; coach_name: string } | null
  /** Hanya terisi saat status declined. */
  decision: { reason: string; note: string | null } | null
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
