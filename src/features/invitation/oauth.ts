// "Lanjut dengan Google" untuk alur undangan (kontrak Keluarga & akses
// ayah-ibu + pegawai, desain v6 papan 2.3). Backend (allstar-backend
// src/app/api/v1/auth/router.py, _invite_page/_invite_error/
// _handle_invite_callback): GET
// /api/v1/auth/oauth/google?intent=invite&kind=family|account&token=<token
// mentah undangan>. Satu start URL dipakai oleh /terima-undangan (kind
// "family") dan /accept-invitation (kind "account").
//
// Balik ke FE (dibaca langsung dari kode backend, bukan tebakan):
//  - Sukses kind=family → {FRONTEND_URL}/terima-undangan?status=done
//    (AuthProvider sudah menukar cookie sesi jadi user lewat /auth/refresh +
//    /auth/me sebelum halaman ini membaca currentUser).
//  - Sukses kind=account → redirect pasca-OAuth normal (OAUTH_SUCCESS_REDIRECT
//    → /oauth/callback → postAuthDestination), TIDAK kembali ke halaman ini.
//  - Gagal (token tidak valid sebelum redirect ke Google, ATAU callback
//    gagal/dibatalkan/email tidak cocok/akun nonaktif): redirect ke
//    {FRONTEND_URL}/terima-undangan|accept-invitation?oauth_error=<code>
//    (+ &masked=<alamat disamarkan>, khusus email_mismatch). PENTING: backend
//    TIDAK menyertakan token asli pada redirect error ini (_invite_error
//    hanya membawa oauth_error + masked) — form manual TIDAK bisa otomatis
//    dilanjutkan dari sini karena invitation lookup butuh token. Halaman
//    harus menampilkan pesan ini sebagai layar tersendiri, bukan sebagai
//    alert di atas form (lihat pemakaian di terima-undangan/accept-invitation).
export function inviteGoogleUrl(kind: 'family' | 'account', token: string): string {
  const params = new URLSearchParams({ intent: 'invite', kind, token })
  return `/api/v1/auth/oauth/google?${params.toString()}`
}

export function inviteOauthErrorMessage(code: string | null, maskedEmail: string | null): string | null {
  if (!code) return null
  switch (code) {
    case 'email_mismatch':
      return `Undangan ini untuk ${maskedEmail || 'alamat yang diundang'}. Lanjutkan dengan akun Google itu, atau buka lagi tautan di email undangan untuk mengisi data secara manual.`
    case 'cancelled':
      return 'Lanjut dengan Google dibatalkan.'
    case 'expired':
      return 'Waktu lanjut dengan Google habis. Buka tautan undangan lagi untuk mencoba.'
    case 'disabled':
      return 'Akun ini sedang nonaktif. Hubungi admin Allstar.'
    case 'invalid':
      return 'Tautan undangan ini sudah tidak berlaku.'
    default:
      return 'Lanjut dengan Google gagal. Buka tautan undangan lagi untuk mencoba.'
  }
}
