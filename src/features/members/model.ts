import type { MemberStatus } from './queries'

/** Inisial 1-2 huruf, mis. "Kirana Dewi" → "KD". */
export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

export const STATUS_LABEL: Record<MemberStatus, string> = {
  active: 'AKTIF',
  cuti: 'CUTI',
  nonaktif: 'NONAKTIF',
}

export const STATUS_LOOK: Record<MemberStatus, [string, string]> = {
  active: ['#e8f4ed', '#1f7d52'],
  cuti: ['#fbf3dd', '#96731a'],
  nonaktif: ['#e9eaea', '#4a4c4e'],
}

/** "8 / 12" (desain), atau "8" bila kapasitas null (kontrak §Kelas). */
export function fillLabel(count: number, capacity: number | null): string {
  return capacity ? `${count} / ${capacity}` : String(count)
}

export function isOverCapacity(count: number, capacity: number | null): boolean {
  return capacity !== null && count >= capacity
}

/**
 * Status baru harus beda dari status sekarang (kontrak §3: cuti tanpa batas
 * waktu, admin reaktivasi; nonaktif perlu alasan). cuti/nonaktif WAJIB
 * reason (sabotage check: jangan lupa ini).
 */
export function validateStatusChange(
  current: MemberStatus,
  next: MemberStatus,
  reason: string,
): string | null {
  if (current === next) return 'Status baru harus berbeda dari status sekarang.'
  if ((next === 'cuti' || next === 'nonaktif') && !reason.trim()) {
    return next === 'cuti' ? 'Alasan cuti wajib diisi.' : 'Alasan nonaktif wajib diisi.'
  }
  return null
}

/** Pindah level tanpa uji level butuh alasan (desain §Kelas & level). */
export function validateLevelMove(levelChanged: boolean, reason: string): string | null {
  if (levelChanged && !reason.trim()) {
    return 'Tulis alasan perubahan level. Perubahan level tanpa uji level dicatat di riwayat.'
  }
  return null
}

/**
 * Coach pilihan harus salah satu coach level atlet (sabotage check: jangan
 * sampai coach dari level lain bisa dipilih). `null`/'' artinya "belum
 * ditentukan", selalu diperbolehkan.
 */
export function validateCoachInLevel(coachId: string | null | undefined, levelCoachIds: string[]): boolean {
  if (!coachId) return true
  return levelCoachIds.includes(coachId)
}

export interface IssueCounts {
  no_level: number
  no_program: number
  over_capacity: number
  cuti: number
}

/** Daftar "Perlu tindakan" dari ringkasan (kontrak §Anggota: hanya item yang
 * bisa dihitung sekarang — tanpa data iuran/absensi). */
export function issueList(issues: IssueCounts): Array<{ key: string; label: string; count: number }> {
  return [
    { key: 'no_level', label: 'Belum punya level', count: issues.no_level },
    { key: 'no_program', label: 'Belum punya program', count: issues.no_program },
    { key: 'over_capacity', label: 'Level melebihi kapasitas', count: issues.over_capacity },
    { key: 'cuti', label: 'Sedang cuti', count: issues.cuti },
  ]
}

export function totalIssues(issues: IssueCounts): number {
  return issues.no_level + issues.no_program + issues.over_capacity + issues.cuti
}

/** "Menampilkan 1–12 dari 45 anggota" (desain §Anggota pagination). */
export function rangeText(page: number, pageSize: number, shown: number, total: number): string {
  if (total === 0) return '0 anggota'
  const start = (page - 1) * pageSize + 1
  const end = start + shown - 1
  return `Menampilkan ${start}–${end} dari ${total} anggota`
}
