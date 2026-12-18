import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import axios from 'axios'
import { useLogin } from '@/features/auth/queries'
import { oauthErrorMessage } from '@/features/auth/oauth-errors'
import { evaluatePermission } from '@/features/auth/usePermission'
import { useGoogleSignupDetails } from '@/features/registration/queries'
import { initials } from '@/features/registration/validation'
import type { ApiErrorBody } from '@/shared/api/types'
import '@/shared/styles/brand.css'
import './login.css'

const schema = z.object({
  email: z.string().email('Email tidak valid'),
  password: z.string().min(1, 'Password wajib diisi'),
})

type FormValues = z.infer<typeof schema>

function ArrowRight() {
  return (
    <svg aria-hidden="true" width="18" height="10" viewBox="0 0 18 10" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M0 5h16M12 1l4 4-4 4" />
    </svg>
  )
}

function ArrowLeft() {
  return (
    <svg aria-hidden="true" width="18" height="10" viewBox="0 0 18 10" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M18 5H2M6 1L2 5l4 4" />
    </svg>
  )
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none">
      <path d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615Z" fill="#4285F4" />
      <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18Z" fill="#34A853" />
      <path d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332Z" fill="#FBBC05" />
      <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58Z" fill="#EA4335" />
    </svg>
  )
}

/** Panel foto kiri: identitas klub, sama dengan hero landing. */
function BrandPanel() {
  return (
    <div className="lg-panel">
      <img
        className="lg-panel__photo"
        src="/landing/hero-skater-800.webp"
        srcSet="/landing/hero-skater-800.webp 800w, /landing/hero-skater-1200.webp 1200w"
        sizes="(max-width: 899px) 100vw, 50vw"
        alt=""
        width={800}
        height={533}
        fetchPriority="high"
      />
      <div className="lg-panel__shade" aria-hidden="true" />
      <div className="lg-panel__word" aria-hidden="true">
        INLINE
      </div>
      <div className="lg-panel__top">
        <Link to="/" className="lg-panel__logo" aria-label="Allstar Inline Skate, ke beranda">
          <img src="/landing/logo-160.webp" srcSet="/landing/logo-160.webp 160w, /landing/logo-320.webp 320w" sizes="70px" alt="" width={69} height={64} />
        </Link>
        <Link to="/" className="lg-back">
          <ArrowLeft /> BERANDA
        </Link>
      </div>
      <div className="lg-panel__copy lg-enter">
        <div className="lg-eyebrow">
          <span className="lg-dot" aria-hidden="true" />
          AKADEMI INLINE SKATE
        </div>
        <p className="lg-panel__title">
          SIAP
          <br />
          MELUNCUR{' '}
          <br />
          <span className="lg-accent">LAGI?</span>
        </p>
        <p className="lg-panel__lead">Masuk untuk melihat jadwal sesi, kehadiran, dan progres latihanmu bersama pelatih Allstar.</p>
      </div>
    </div>
  )
}

export function LoginPage() {
  const navigate = useNavigate()
  const login = useLogin()
  const [params] = useSearchParams()
  const oauthErrorCode = params.get('oauth_error')
  const isNoAccount = oauthErrorCode === 'no_account'
  const googleError = isNoAccount ? null : oauthErrorMessage(oauthErrorCode)
  // The server already set the signup ticket cookie when it sent us here
  // (see allstar-backend oauth_callback), so the name/email Google gave can
  // be shown without asking the user to sign in with Google again.
  const googleAccount = useGoogleSignupDetails(isNoAccount)

  const {
    register,
    handleSubmit,
    formState: { errors },
    setError,
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
  })

  const onSubmit = async (values: FormValues) => {
    try {
      const data = await login.mutateAsync(values)
      // Parents/athletes have no dashboard access: the staff console would
      // just bounce them to /forbidden, so send them straight to their own
      // registration instead.
      const next = evaluatePermission(data.user, 'dashboard.read') ? '/dashboard' : '/daftar'
      void navigate(next)
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const body = err.response?.data as ApiErrorBody | undefined
        const msg = body?.error?.message ?? 'Login gagal. Coba lagi.'
        setError('root', { message: msg })
      }
    }
  }

  return (
    <div className="lg">
      <div className="lg-page">
        <BrandPanel />
        <main className="lg-main">
          <div className="lg-card lg-enter lg-enter--2">
            <div className="lg-head">
              <span className="lg-label">01</span>
              <span className="lg-head__title">AREA ANGGOTA</span>
              <span className="lg-rule" aria-hidden="true" />
            </div>
            <h1 className="lg-title">MASUK</h1>
            <p className="lg-sub">Pakai email yang didaftarkan pengurus klub.</p>

            {isNoAccount ? (
              <div className="lg-form" role="status">
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, background: 'var(--grey-100, #f4f4f4)', borderRadius: 14, padding: 12 }}>
                  <span style={{ width: 44, height: 44, flex: 'none', borderRadius: '50%', background: '#2e9e6b', color: '#ffffff', display: 'grid', placeItems: 'center', fontSize: 14, fontWeight: 600 }}>
                    {googleAccount.data ? initials(googleAccount.data.name) : 'G'}
                  </span>
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {googleAccount.data ? (
                      <>
                        <span style={{ fontSize: 15, fontWeight: 600 }}>{googleAccount.data.name}</span>
                        <span style={{ fontSize: 13, color: 'var(--grey-700)' }}>{googleAccount.data.email}</span>
                      </>
                    ) : (
                      <span style={{ fontSize: 13, color: 'var(--grey-700)' }}>Akun Google</span>
                    )}
                  </span>
                </div>
                <h2 style={{ margin: '8px 0 0', fontSize: 24, fontWeight: 700 }}>Akun belum ada</h2>
                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: 'var(--grey-700)' }}>
                  Akun Google ini belum terdaftar di Allstar. Lanjutkan pendaftaran? Nama dan email dari Google akan
                  langsung terisi, jadi kamu tidak perlu membuat kata sandi.
                </p>
                <button
                  type="button"
                  className="lg-btn lg-btn--accent"
                  style={{ marginTop: 4 }}
                  onClick={() => {
                    void navigate('/daftar?google=1')
                  }}
                >
                  LANJUTKAN PENDAFTARAN
                </button>
                <button
                  type="button"
                  className="lg-btn lg-btn--outline"
                  onClick={() => {
                    window.location.href = '/api/v1/auth/oauth/google'
                  }}
                >
                  PAKAI AKUN GOOGLE LAIN
                </button>
                <div style={{ background: 'var(--grey-100, #f4f4f4)', borderRadius: 12, padding: '12px 14px', fontSize: 13, lineHeight: 1.5, color: 'var(--grey-700)' }}>
                  <b style={{ color: 'var(--ink)' }}>Coach atau pengurus?</b> Akun coach dan admin tidak dibuat lewat
                  pendaftaran. Minta undangan dari admin Allstar, lalu terima undangan dengan email yang sama.
                </div>
              </div>
            ) : (
              <>
                <form onSubmit={handleSubmit(onSubmit)} noValidate className="lg-form">
                  {googleError && (
                    <div className="lg-alert" role="alert">
                      {googleError}
                    </div>
                  )}
                  <div className="lg-field">
                    <label htmlFor="login-email" className="lg-label">
                      EMAIL
                    </label>
                    <input
                      {...register('email')}
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      className="lg-input"
                      placeholder="you@example.com"
                      aria-invalid={errors.email ? true : undefined}
                      aria-describedby={errors.email ? 'login-email-error' : undefined}
                    />
                    {errors.email && (
                      <p id="login-email-error" className="lg-error">
                        {errors.email.message}
                      </p>
                    )}
                  </div>

                  <div className="lg-field">
                    <div className="lg-field__row">
                      <label htmlFor="login-password" className="lg-label">
                        PASSWORD
                      </label>
                      <Link to="/forgot-password" className="lg-link">
                        Lupa password?
                      </Link>
                    </div>
                    <input
                      {...register('password')}
                      id="login-password"
                      type="password"
                      autoComplete="current-password"
                      className="lg-input"
                      placeholder="••••••••"
                      aria-invalid={errors.password ? true : undefined}
                      aria-describedby={errors.password ? 'login-password-error' : undefined}
                    />
                    {errors.password && (
                      <p id="login-password-error" className="lg-error">
                        {errors.password.message}
                      </p>
                    )}
                  </div>

                  {errors.root && (
                    <div className="lg-alert" role="alert">
                      {errors.root.message}
                    </div>
                  )}

                  <button type="submit" disabled={login.isPending} className="lg-btn lg-btn--accent">
                    {login.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                    MASUK
                    {!login.isPending && <ArrowRight />}
                  </button>
                </form>

                <div className="lg-or">
                  <span aria-hidden="true" />
                  <span className="lg-label">ATAU</span>
                  <span aria-hidden="true" />
                </div>

                <button
                  type="button"
                  className="lg-btn lg-btn--outline"
                  onClick={() => {
                    window.location.href = '/api/v1/auth/oauth/google'
                  }}
                >
                  <GoogleMark />
                  LANJUT DENGAN GOOGLE
                </button>
              </>
            )}

            <p className="lg-note">
              Belum punya akun?{' '}
              <Link to="/daftar" className="lg-link" style={{ color: 'var(--ink)' }}>
                Daftar sekarang
              </Link>
            </p>
          </div>
        </main>
      </div>
    </div>
  )
}
