/**
 * Codes the API sends to /login?oauth_error=… when Google sign-in fails.
 * The page shows its own wording: free text from a URL could be forged.
 */
export const OAUTH_ERRORS: Record<string, string> = {
  cancelled: 'Masuk dengan Google dibatalkan.',
  not_registered:
    'Email Google ini belum terdaftar di klub. Hubungi pengurus klub untuk dibuatkan akun, atau masuk dengan email yang sudah terdaftar.',
  // Pendaftaran terbuka dan email Google belum terdaftar: halaman Masuk
  // menampilkan blok "Akun belum ada" (lihat LoginPage), bukan banner ini —
  // didaftar di sini juga supaya oauthErrorMessage tidak pernah kosong kalau
  // kode ini muncul di tempat lain (mis. /daftar).
  no_account:
    'Akun Google ini belum terdaftar di Allstar. Lanjutkan pendaftaran lewat halaman Daftar.',
  account_inactive: 'Akun Anda sedang nonaktif. Hubungi pengurus klub.',
  email_unverified: 'Email akun Google ini belum diverifikasi oleh Google. Pakai akun Google lain atau masuk dengan password.',
  expired: 'Waktu masuk habis. Silakan coba lagi.',
  not_configured: 'Masuk dengan Google belum tersedia. Silakan masuk dengan email dan password.',
  failed: 'Masuk dengan Google gagal. Silakan coba lagi.',
}

export function oauthErrorMessage(code: string | null): string | null {
  if (!code) return null
  return OAUTH_ERRORS[code] ?? OAUTH_ERRORS.failed
}
