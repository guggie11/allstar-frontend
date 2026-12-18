import type { MatrixAction, MatrixRow } from './matrix'

/**
 * Indonesian names for the permission modules, as the club's admins know the
 * screens. A module the backend adds later still shows, under its own label.
 */
const MODULES: Record<string, { label: string; note: string }> = {
  dashboard: { label: 'Dashboard', note: 'Ringkasan sesuai peran' },
  training: { label: 'Pelatihan', note: 'Kelola pelatihan, Pelatihan studio, Coach, Master data' },
  curriculum: { label: 'Kurikulum', note: 'Materi per kategori' },
  category: { label: 'Data referensi', note: 'Kategori dan grup kategori' },
  users: { label: 'Pengguna', note: 'Akun, undangan, role pengguna' },
  roles: { label: 'Role & izin', note: 'Halaman ini' },
  permissions: { label: 'Katalog izin', note: 'Daftar izin yang bisa diberikan' },
  menu: { label: 'Menu', note: 'Susunan menu samping' },
  notifications: { label: 'Notifikasi', note: 'Pemberitahuan di aplikasi' },
  settings: { label: 'Pengaturan', note: 'Tampilan dan pengaturan aplikasi' },
  audit: { label: 'Log aktivitas', note: 'Riwayat perubahan' },
  profile: { label: 'Profil sendiri', note: 'Mengubah profil akun sendiri' },
}

const ORDER = Object.keys(MODULES)

export function moduleCopy(row: Pick<MatrixRow, 'module' | 'label'>): { label: string; note: string } {
  return MODULES[row.module] ?? { label: row.label, note: '' }
}

/** Club screens first, platform plumbing last; unknown modules at the end. */
export function orderRows(rows: MatrixRow[]): MatrixRow[] {
  const rank = (m: string) => {
    const i = ORDER.indexOf(m)
    return i === -1 ? ORDER.length : i
  }
  return [...rows].sort((a, b) => rank(a.module) - rank(b.module) || a.module.localeCompare(b.module))
}

export const ACTION_HEAD: Record<MatrixAction, string> = {
  read: 'LIHAT',
  create: 'BUAT',
  update: 'UBAH',
  delete: 'HAPUS',
  approve: 'SETUJUI',
}

export const ACTION_VERB: Record<MatrixAction, string> = {
  read: 'lihat',
  create: 'buat',
  update: 'ubah',
  delete: 'hapus',
  approve: 'setujui',
}
