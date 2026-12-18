// Draft for the Akun step before an account exists: what the parent/athlete
// typed so a refresh does not lose it. Never the password (brief: "draft
// akun sebelum dibuat boleh di sessionStorage TANPA kata sandi").
import type { RegKind, Relation } from './types'

const KEY = 'daftar.draft.v1'

export interface AccountDraft {
  who: RegKind
  name: string
  phone: string
  email: string
  relation: Relation
}

export function loadDraft(): Partial<AccountDraft> {
  try {
    const raw = sessionStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Partial<AccountDraft>) : {}
  } catch {
    return {}
  }
}

export function saveDraft(d: Partial<AccountDraft>): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(d))
  } catch {
    // Storage full or disabled — the form still works, just without the draft.
  }
}

export function clearDraft(): void {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    // no-op
  }
}
