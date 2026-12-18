// Validation + small formatting helpers shared by the Daftar steps.
// Mirrors the design's DCLogic rules (Register.dc.html) and the server's
// own validators (normalize_phone / RegisterRequest password policy) so the
// client never contradicts the API.

export function isEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test((v || '').trim())
}

export function isPhone(v: string): boolean {
  const digits = (v || '').replace(/[^0-9]/g, '').replace(/^62/, '0')
  return /^08[0-9]{8,11}$/.test(digits)
}

export function passwordErrors(v: string): string[] {
  const errs: string[] = []
  if ((v || '').length < 8) errs.push('minimal 8 karakter')
  if (!/[A-Z]/.test(v)) errs.push('huruf besar')
  if (!/[a-z]/.test(v)) errs.push('huruf kecil')
  if (!/[0-9]/.test(v)) errs.push('angka')
  if (!/[!@#$%^&*()_+\-=[\]{}|;':",./<>?]/.test(v)) errs.push('simbol')
  return errs
}

export function passwordError(v: string): string {
  const errs = passwordErrors(v)
  if (!errs.length) return ''
  return 'Kata sandi perlu ' + errs.join(', ') + '.'
}

const TODAY = () => new Date()

export function ageOf(dob: string): number | null {
  if (!dob) return null
  const b = new Date(dob + 'T00:00:00')
  if (Number.isNaN(b.getTime())) return null
  const today = TODAY()
  let a = today.getFullYear() - b.getFullYear()
  if (today < new Date(today.getFullYear(), b.getMonth(), b.getDate())) a--
  return a
}

export function ageCategory(a: number | null): string {
  if (a === null) return ''
  if (a <= 6) return 'Usia dini (≤6)'
  if (a <= 9) return 'Anak (7–9)'
  if (a <= 12) return 'Pra-remaja (10–12)'
  if (a <= 17) return 'Remaja (13–17)'
  return 'Dewasa (18+)'
}

export function initials(name: string): string {
  return (name || '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('')
}
