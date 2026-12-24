// "Lanjut dengan Google" untuk alur undangan (kontrak Keluarga & akses
// ayah-ibu + pegawai, desain v6 papan 2.3). Backend: GET
// /api/v1/auth/oauth/google?intent=invite&kind=family|account&token=<token
// mentah undangan>. Satu start URL dipakai oleh /terima-undangan (kind
// "family") dan /accept-invitation (kind "account").
//
// Error balik lewat query string di halaman yang sama (token tetap ada,
// sama seperti pola oauth_error di /login dan /daftar): ?oauth_error=<code>
// dan, khusus email_mismatch, ?invite_email=<alamat yang disamarkan, mis.
// "s***@contoh.id">. Sukses: family → ?status=done (AuthProvider sudah
// menukar cookie sesi jadi user sebelum halaman ini membaca currentUser);
// account → redirect normal pasca-OAuth (postAuthDestination), tidak
// kembali ke halaman ini.
export function inviteGoogleUrl(kind: 'family' | 'account', token: string): string {
  const params = new URLSearchParams({ intent: 'invite', kind, token })
  return `/api/v1/auth/oauth/google?${params.toString()}`
}

export function inviteOauthErrorMessage(code: string | null, maskedEmail: string | null): string | null {
  if (!code) return null
  switch (code) {
    case 'email_mismatch':
      return `Undangan ini untuk ${maskedEmail || 'alamat yang diundang'}. Lanjutkan dengan akun Google itu, atau isi data di bawah.`
    case 'cancelled':
      return 'Lanjut dengan Google dibatalkan. Coba lagi, atau isi data di bawah.'
    case 'expired':
      return 'Waktu lanjut dengan Google habis. Coba lagi, atau isi data di bawah.'
    case 'disabled':
      return 'Akun ini sedang nonaktif. Hubungi admin Allstar.'
    case 'invalid':
      return 'Tautan undangan ini sudah tidak berlaku.'
    default:
      return 'Lanjut dengan Google gagal. Coba lagi, atau isi data di bawah.'
  }
}
