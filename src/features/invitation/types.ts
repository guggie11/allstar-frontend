// Types for public /api/v1/family/invitations/* (kontrak Keluarga & akses
// ayah-ibu, desain v6 papan 2.3 "Terima undangan"). Tanpa login.

export type InvitationLookupStatus = 'valid' | 'used' | 'invalid'

export interface InvitationChild {
  first_name: string
  initials: string
  meta: string
}

export interface InvitationLookup {
  status: InvitationLookupStatus
  inviter_name: string
  inviter_relation: string
  relation: string
  email: string
  children: InvitationChild[]
}

export interface AcceptNewPayload {
  token: string
  name: string
  phone: string
  password: string
  terms: true
}

export interface AcceptLoginPayload {
  token: string
  email: string
  password: string
}

export interface AcceptGooglePayload {
  token: string
}
