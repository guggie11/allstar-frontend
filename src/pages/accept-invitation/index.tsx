/**
 * Accept invitation (coach/pegawai) — desain v6 papan 2.3. Bahasa layout
 * sama dengan /terima-undangan: kartu putih, kop undangan, "Lanjut dengan
 * Google" lalu pemisah "atau buat kata sandi", lalu form kata sandi yang
 * sudah ada. "Tidak berlaku" dan "berhasil" memakai pola visual yang sama
 * (kontrak undangan-google.md §Frontend 2).
 *
 * Google (diselaraskan dengan allstar-backend src/app/api/v1/auth/router.py):
 * tombol membawa ke
 * GET /api/v1/auth/oauth/google?intent=invite&kind=account&token=<token>.
 * Berbeda dari /terima-undangan: sukses TIDAK kembali ke halaman ini —
 * backend memakai redirect pasca-OAuth normal (OAUTH_SUCCESS_REDIRECT →
 * /oauth/callback → postAuthDestination) karena akun pegawai langsung
 * masuk. Gagal → balik ke halaman ini dengan ?oauth_error=<code>
 * (+ ?masked=<alamat disamarkan> khusus email_mismatch) — TANPA token asli
 * (_invite_error di router.py hanya membawa oauth_error + masked), jadi
 * ditangani sebagai layar tersendiri (GagalGoogle), bukan alert di atas
 * form kata sandi.
 *
 * Email undangan (polesan-undangan §3): GET /auth/invitations/lookup?token=
 * (publik, read-only, rate-limited seperti endpoint publik lainnya) dipanggil
 * begitu token ada di URL — sukses menampilkan "Undangan untuk {email}"
 * sebagai field read-only di atas form kata sandi; gagal (token tidak
 * ditemukan/sudah dipakai/kedaluwarsa) langsung menampilkan layar "UNDANGAN
 * TIDAK BERLAKU" tanpa menunggu submit.
 */
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Link, useSearchParams } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useAcceptInvitation, useUserInvitationLookup } from '@/features/auth/queries'
import { inviteGoogleUrl, inviteOauthErrorMessage } from '@/features/invitation/oauth'
import type { ApiErrorBody } from '@/shared/api/types'
import axios from 'axios'
import './accept-invitation.css'

const schema = z
  .object({
    password: z
      .string()
      .min(8, 'Minimal 8 karakter')
      .regex(/[A-Z]/, 'Harus ada huruf besar')
      .regex(/[a-z]/, 'Harus ada huruf kecil')
      .regex(/[0-9]/, 'Harus ada angka')
      .regex(/[^A-Za-z0-9]/, 'Harus ada simbol'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Kata sandi tidak sama',
    path: ['confirmPassword'],
  })

type FormValues = z.infer<typeof schema>

function getPasswordStrength(password: string): number {
  let score = 0
  if (password.length >= 8) score++
  if (/[A-Z]/.test(password)) score++
  if (/[a-z]/.test(password)) score++
  if (/[0-9]/.test(password)) score++
  if (/[^A-Za-z0-9]/.test(password)) score++
  if (score === 0) return 0
  if (score <= 2) return 1
  if (score === 3) return 2
  if (score === 4) return 3
  return 4
}

const strengthLabels = ['', 'Lemah', 'Cukup', 'Baik', 'Kuat']
const strengthColors = ['', '#c0402a', '#b5820a', '#2b6cb0', '#1f7d52']

function GoogleMark() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
      <path fill="#4285F4" d="M22.5 12.3c0-.8-.1-1.5-.2-2.2H12v4.2h5.9c-.3 1.4-1 2.5-2.2 3.3v2.7h3.6c2-1.9 3.2-4.7 3.2-8z" />
      <path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8C3.9 20.6 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.8 14.2c-.2-.7-.4-1.4-.4-2.2s.1-1.5.4-2.2V7H2.1C1.4 8.5 1 10.2 1 12s.4 3.5 1.1 5l3.7-2.8z" />
      <path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2C17.5 2.1 15 1 12 1 7.7 1 3.9 3.4 2.1 7l3.7 2.8c.9-2.6 3.3-4.4 6.2-4.4z" />
    </svg>
  )
}

function TidakBerlaku() {
  return (
    <div className="ai">
      <main className="ai-card" style={{ alignItems: 'flex-start' }}>
        <span className="ai-mono" style={{ fontSize: 10, padding: '4px 8px', borderRadius: 6, background: '#fff3df', color: '#8a5a00' }}>UNDANGAN TIDAK BERLAKU</span>
        <h2 style={{ margin: 0, fontSize: 22, fontWeight: 600 }}>Tautan ini sudah tidak bisa dipakai</h2>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: '#4a4c4e' }}>
          Undangan sudah dipakai, atau tautannya sudah kedaluwarsa. Minta admin Allstar mengirim ulang undangan dari Anggota/Pengurus.
        </p>
        <Link to="/login" style={{ minHeight: 44, padding: '0 18px', borderRadius: 12, border: '1.5px solid #dcdddd', display: 'inline-flex', alignItems: 'center', fontSize: 14, fontWeight: 600, textDecoration: 'none' }}>
          Ke halaman Masuk
        </Link>
      </main>
    </div>
  )
}

function Berhasil() {
  return (
    <div className="ai">
      <main className="ai-card" style={{ alignItems: 'flex-start' }}>
        <span aria-hidden="true" style={{ width: 52, height: 52, borderRadius: '50%', background: '#e8f5ee', display: 'grid', placeItems: 'center' }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1f7d52" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12l4 4 10-10" />
          </svg>
        </span>
        <h2 style={{ margin: 0, fontSize: 24, fontWeight: 600, letterSpacing: '-0.02em' }}>Akun berhasil diaktifkan</h2>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: '#4a4c4e' }}>
          Kata sandi sudah dibuat. Masuk dengan email dan kata sandi baru Anda.
        </p>
        <Link to="/login" style={{ minHeight: 46, padding: '0 18px', borderRadius: 12, background: '#1b1c1e', color: '#ffffff', display: 'inline-flex', alignItems: 'center', fontSize: 14, fontWeight: 600, textDecoration: 'none' }}>
          Ke halaman Masuk
        </Link>
      </main>
    </div>
  )
}

// Google gagal/dibatalkan untuk intent=invite TANPA token di redirect
// (backend router.py: _invite_error hanya membawa oauth_error + masked) —
// tidak bisa menampilkan form kata sandi lagi di sini.
function GagalGoogle({ message }: { message: string }) {
  return (
    <div className="ai">
      <main className="ai-card" style={{ alignItems: 'flex-start' }}>
        <span className="ai-mono" style={{ fontSize: 10, padding: '4px 8px', borderRadius: 6, background: '#fff3df', color: '#8a5a00' }}>LANJUT DENGAN GOOGLE GAGAL</span>
        <h2 style={{ margin: 0, fontSize: 22, fontWeight: 600 }}>Tidak bisa melanjutkan dengan Google</h2>
        <p role="alert" style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: '#4a4c4e' }}>{message}</p>
        <Link to="/login" style={{ minHeight: 44, padding: '0 18px', borderRadius: 12, border: '1.5px solid #dcdddd', display: 'inline-flex', alignItems: 'center', fontSize: 14, fontWeight: 600, textDecoration: 'none' }}>
          Ke halaman Masuk
        </Link>
      </main>
    </div>
  )
}

export function AcceptInvitationPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')
  const googleErrorCode = searchParams.get('oauth_error')
  const googleMasked = searchParams.get('masked')
  const googleError = inviteOauthErrorMessage(googleErrorCode, googleMasked)

  const lookup = useUserInvitationLookup(token)
  const mutation = useAcceptInvitation()
  const [success, setSuccess] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
  })

  const passwordValue = watch('password') ?? ''
  const strengthLevel = getPasswordStrength(passwordValue)

  const onSubmit = async (values: FormValues) => {
    if (!token) return
    setApiError(null)
    try {
      await mutation.mutateAsync({ token, password: values.password })
      setSuccess(true)
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const body = err.response?.data as ApiErrorBody | undefined
        const msg = body?.error?.message ?? 'Pembuatan kata sandi gagal. Coba lagi.'
        setApiError(msg)
      }
    }
  }

  const tokenInvalid =
    !token ||
    lookup.isError ||
    (!!apiError &&
      (apiError.toLowerCase().includes('invalid') ||
        apiError.toLowerCase().includes('expired') ||
        apiError.toLowerCase().includes('not found') ||
        apiError.toLowerCase().includes('kedaluwarsa') ||
        apiError.toLowerCase().includes('tidak valid')))

  if (success) {
    return <Berhasil />
  }

  // Google gagal (lihat dokumentasi di atas file ini): tanpa token pada
  // redirect ini, jadi dicek SEBELUM tokenInvalid supaya pesannya spesifik,
  // bukan "tidak berlaku" yang generik.
  if (googleError && !token) {
    return <GagalGoogle message={googleError} />
  }

  if (tokenInvalid) {
    return <TidakBerlaku />
  }

  // Lookup belum selesai (token ada dan lookup belum error): tunggu sebelum
  // menampilkan form, supaya "Undangan untuk {email}" tidak berkedip kosong.
  if (lookup.isLoading || !lookup.data) {
    return (
      <div className="ai">
        <main className="ai-card" style={{ alignItems: 'center', textAlign: 'center' }} role="status">
          <Loader2 className="animate-spin" aria-hidden="true" />
          <p className="ai-hint">Memuat undangan…</p>
        </main>
      </div>
    )
  }

  return (
    <div className="ai">
      <main className="ai-card">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="ai-mono" style={{ fontSize: 9.5, padding: '3px 7px', borderRadius: 5, background: '#1b1c1e', color: '#ffffff', alignSelf: 'flex-start' }}>UNDANGAN AKUN</span>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>Anda diundang ke Klub ALLSTAR Inline Skate</h2>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: '#6c6e70' }}>
            Pengurus klub sudah membuatkan akun untuk Anda. Lanjutkan dengan Google, atau buat kata sandi untuk mengaktifkannya.
          </p>
        </div>

        <label className="ai-lbl">
          Undangan untuk
          <input className="ai-fld" value={lookup.data.email} readOnly />
        </label>

        <button
          type="button"
          onClick={() => {
            window.location.href = inviteGoogleUrl('account', token!)
          }}
          style={{ minHeight: 48, borderRadius: 12, border: '1.5px solid #dcdddd', background: '#ffffff', cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}
        >
          <GoogleMark />
          Lanjut dengan Google
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, color: '#6c6e70' }}>
          <span style={{ flex: 1, height: 1, background: '#e2e3e3' }} />
          atau buat kata sandi
          <span style={{ flex: 1, height: 1, background: '#e2e3e3' }} />
        </div>

        <form onSubmit={handleSubmit(onSubmit)} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label className="ai-lbl" htmlFor="ai-password">
            Kata sandi
            <input
              {...register('password')}
              id="ai-password"
              type="password"
              autoComplete="new-password"
              className="ai-fld"
              placeholder="Minimal 8 karakter"
              aria-invalid={errors.password ? true : undefined}
              aria-describedby={errors.password ? 'ai-password-error' : undefined}
              style={{ borderColor: errors.password ? '#c0402a' : undefined }}
            />
            {passwordValue.length > 0 && (
              <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ display: 'flex', gap: 4 }}>
                  {[1, 2, 3, 4].map((bar) => (
                    <span
                      key={bar}
                      style={{
                        flex: 1,
                        height: 4,
                        borderRadius: 2,
                        background: bar <= strengthLevel ? strengthColors[strengthLevel] : '#e2e3e3',
                      }}
                    />
                  ))}
                </span>
                {strengthLevel > 0 && (
                  <span className="ai-hint" style={{ color: strengthColors[strengthLevel], fontWeight: 500 }}>
                    {strengthLabels[strengthLevel]}
                  </span>
                )}
              </span>
            )}
            {errors.password && (
              <span id="ai-password-error" className="ai-hint" style={{ color: '#b53a22' }} role="alert">
                {errors.password.message}
              </span>
            )}
          </label>

          <label className="ai-lbl" htmlFor="ai-confirm-password">
            Ulangi kata sandi
            <input
              {...register('confirmPassword')}
              id="ai-confirm-password"
              type="password"
              autoComplete="new-password"
              className="ai-fld"
              placeholder="Minimal 8 karakter"
              aria-invalid={errors.confirmPassword ? true : undefined}
              aria-describedby={errors.confirmPassword ? 'ai-confirm-password-error' : undefined}
              style={{ borderColor: errors.confirmPassword ? '#c0402a' : undefined }}
            />
            {errors.confirmPassword && (
              <span id="ai-confirm-password-error" className="ai-hint" style={{ color: '#b53a22' }} role="alert">
                {errors.confirmPassword.message}
              </span>
            )}
          </label>

          {apiError && (
            <span role="alert" style={{ fontSize: 13, color: '#b53a22' }}>
              {apiError}
            </span>
          )}

          <button
            type="submit"
            disabled={mutation.isPending}
            style={{ minHeight: 50, borderRadius: 12, border: 0, background: '#d8452a', color: '#ffffff', cursor: mutation.isPending ? 'not-allowed' : 'pointer', fontFamily: 'inherit', fontSize: 15, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
          >
            {mutation.isPending && <Loader2 className="animate-spin" width={16} height={16} aria-hidden="true" />}
            Buat kata sandi &amp; aktifkan akun
          </button>
        </form>
      </main>
    </div>
  )
}
