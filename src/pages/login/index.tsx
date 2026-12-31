import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import axios from 'axios'
import { useLogin } from '@/features/auth/queries'
import { oauthErrorMessage } from '@/features/auth/oauth-errors'
import { resolvePostAuthDestination } from '@/features/auth/usePermission'
import { useGoogleSignupDetails } from '@/features/registration/queries'
import { initials } from '@/features/registration/validation'
import type { ApiErrorBody } from '@/shared/api/types'
import './login.css'

// Deviation deliberate #1 (lihat brief): desain memperbolehkan "Email atau
// nomor handphone", tapi POST /auth/login server hanya menerima email.
// Masuk dengan nomor HP perlu dukungan backend terpisah.
const schema = z.object({
  email: z.string().min(1, 'Isi email.').email('Format email belum benar.'),
  // Deviation #3: jangan menolak sandi <8 karakter di klien (akun lama bisa
  // lebih pendek) — cukup pastikan isian tidak kosong.
  password: z.string().min(1, 'Isi kata sandi.'),
})

type FormValues = z.infer<typeof schema>

function GoogleMark() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

/** Panel foto kiri: identitas klub + jadwal, sama persis dengan desain. */
export function BrandPhotoPanel() {
  return (
    <section className="au-photo" aria-label="Allstar Inline Skate">
      <img
        className="au-photo__img"
        src="/landing/masuk-atlet-jersey-800.webp"
        srcSet="/landing/masuk-atlet-jersey-800.webp 800w, /landing/masuk-atlet-jersey-1248.webp 1248w"
        sizes="(max-width: 760px) 100vw, 50vw"
        alt="Atlet Allstar berjersey hitam meluncur rendah dengan satu kaki terangkat di depan gedung kaca"
        width={1248}
        height={831}
        fetchPriority="high"
      />
      <div className="au-photo__shade" aria-hidden="true" />
      <Link to="/" className="au-brand" aria-label="Allstar Inline Skate, ke beranda">
        <img src="/landing/logo-160.webp" srcSet="/landing/logo-160.webp 160w, /landing/logo-320.webp 320w" sizes="56px" alt="" width={56} height={56} />
        <span style={{ display: 'flex', flexDirection: 'column' }}>
          <span className="au-brand__name">ALLSTAR</span>
          <span className="au-mono au-brand__sub">INLINE SKATE ACADEMY</span>
        </span>
      </Link>
      <div className="au-hero">
        <h2 className="au-big">Latihan terukur, progres terlihat.</h2>
        <p>Satu akun untuk atlet, orang tua, coach, dan manajemen. Pantau jadwal, kurikulum, nilai, dan iuran dari mana saja.</p>
        <div className="au-sched">
          <span>Sabtu &amp; Minggu · Lucky Square Lt. 5</span>
          <span>Senin &amp; Kamis · 16.00–18.00</span>
          <span>Rabu · Latihan bersama TSM</span>
        </div>
      </div>
    </section>
  )
}

/**
 * Tab Masuk | Daftar di atas kartu, sama di halaman Masuk dan Lupa kata sandi.
 * Sengaja navigasi (nav + aria-current), bukan role="tablist": "Daftar" pindah
 * ke halaman lain (/daftar), tidak mengganti panel di halaman ini.
 */
function AuthTabs() {
  return (
    <nav aria-label="Masuk atau daftar" className="au-tabs">
      <span aria-current="page" className="au-tab au-tab--active">
        Masuk
      </span>
      <Link to="/daftar" className="au-tab">
        Daftar
      </Link>
    </nav>
  )
}

export function LoginPage() {
  const navigate = useNavigate()
  const login = useLogin()
  const [params] = useSearchParams()
  const [showPw, setShowPw] = useState(false)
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
      // registration instead — or to their Beranda once a child is active.
      const next = await resolvePostAuthDestination(data.user)
      void navigate(next)
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const body = err.response?.data as ApiErrorBody | undefined
        const msg = body?.error?.message ?? 'Email/kata sandi salah. Coba lagi, atau pakai "Lupa kata sandi?".'
        setError('root', { message: msg })
      }
    }
  }

  const topAlert = isNoAccount ? null : googleError ?? errors.root?.message

  return (
    <div className="au">
      <BrandPhotoPanel />
      <main className="au-form">
        <div className="au-form__inner">
          <AuthTabs />

          {isNoAccount ? (
            <div className="au-block" role="status">
              <div className="au-chip">
                <span className="au-chip__ini">{googleAccount.data ? initials(googleAccount.data.name) : 'G'}</span>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {googleAccount.data ? (
                    <>
                      <span className="au-chip__name">{googleAccount.data.name}</span>
                      <span className="au-chip__email">{googleAccount.data.email}</span>
                    </>
                  ) : (
                    <span className="au-chip__email">Akun Google</span>
                  )}
                </span>
              </div>
              <h1 className="au-h1 au-h1--sm">Akun belum ada</h1>
              <p className="au-body">
                Akun Google ini belum terdaftar di Allstar. Lanjutkan pendaftaran? Nama dan email dari Google akan
                langsung terisi, jadi kamu tidak perlu membuat kata sandi.
              </p>
              <Link to="/daftar?google=1" className="au-link-btn">
                Lanjutkan pendaftaran
              </Link>
              <button
                type="button"
                className="au-btn-outline"
                onClick={() => {
                  window.location.href = '/api/v1/auth/oauth/google'
                }}
              >
                Pakai akun Google lain
              </button>
              <div className="au-coach-note">
                <b>Coach atau pengurus?</b> Akun coach dan admin tidak dibuat lewat pendaftaran. Minta undangan dari
                admin Allstar, lalu terima undangan dengan email yang sama.
              </div>
              <Link to="/login" className="au-back">
                ← Kembali ke Masuk
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} noValidate className="au-form-el">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <h1 className="au-h1">Selamat datang kembali</h1>
                <p className="au-sub">Masuk untuk melihat jadwal, progres, dan iuran latihan.</p>
              </div>

              {topAlert && (
                <div className="au-alert" role="alert">
                  {topAlert}
                </div>
              )}

              <div className="au-lbl">
                <label htmlFor="login-email">Email</label>
                <input
                  {...register('email')}
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  className="au-fld"
                  placeholder="nama@email.com"
                  aria-invalid={errors.email ? true : undefined}
                  aria-describedby={errors.email ? 'login-email-error' : undefined}
                />
                {errors.email && (
                  <p id="login-email-error" className="au-err">
                    {errors.email.message}
                  </p>
                )}
              </div>

              <div className="au-lbl">
                <span className="au-pw-row">
                  <label htmlFor="login-password">Kata sandi</label>
                  <Link to="/forgot-password" className="au-forgot-link">
                    Lupa kata sandi?
                  </Link>
                </span>
                <span className="au-pw-wrap">
                  <input
                    {...register('password')}
                    id="login-password"
                    type={showPw ? 'text' : 'password'}
                    autoComplete="current-password"
                    className="au-fld"
                    placeholder="Minimal 8 karakter"
                    aria-invalid={errors.password ? true : undefined}
                    aria-describedby={errors.password ? 'login-password-error' : undefined}
                  />
                  <button
                    type="button"
                    className="au-pw-toggle"
                    onClick={() => setShowPw((v) => !v)}
                    aria-pressed={showPw}
                    aria-label={showPw ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  >
                    {showPw ? 'Sembunyi' : 'Lihat'}
                  </button>
                </span>
                {errors.password && (
                  <p id="login-password-error" className="au-err">
                    {errors.password.message}
                  </p>
                )}
              </div>

              <button type="submit" disabled={login.isPending} className="au-btn-primary">
                Masuk
              </button>

              <div className="au-or">
                <span className="au-rule" aria-hidden="true" />
                atau
                <span className="au-rule" aria-hidden="true" />
              </div>

              <button
                type="button"
                className="au-btn-google"
                onClick={() => {
                  window.location.href = '/api/v1/auth/oauth/google'
                }}
              >
                <GoogleMark />
                Masuk dengan Google
              </button>

              <p className="au-note">
                Belum punya akun?{' '}
                <Link to="/daftar" className="au-note-link">
                  Daftar sekarang
                </Link>
              </p>
            </form>
          )}

          <p className="au-mono au-footer">ALLSTAR INLINE SKATE · LUCKY SQUARE LT. 5, BANDUNG</p>
        </div>
      </main>
    </div>
  )
}
