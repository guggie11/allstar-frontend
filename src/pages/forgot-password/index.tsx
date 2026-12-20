import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Link } from 'react-router-dom'
import { useForgotPassword } from '@/features/auth/queries'
import { BrandPhotoPanel } from '@/pages/login'
import '@/pages/login/login.css'

const schema = z.object({
  email: z.string().min(1, 'Isi email yang terdaftar.').email('Format email belum benar.'),
})

type FormValues = z.infer<typeof schema>

/** Tab Masuk | Daftar di atas kartu — sama dengan /login, meski tab Masuk
 * di sini menuju kembali ke /login (bukan status "sedang aktif"). */
function AuthTabs() {
  return (
    <nav aria-label="Masuk atau daftar" className="au-tabs">
      <Link to="/login" className="au-tab">
        Masuk
      </Link>
      <Link to="/daftar" className="au-tab">
        Daftar
      </Link>
    </nav>
  )
}

export function ForgotPasswordPage() {
  const [submitted, setSubmitted] = useState(false)
  const forgotPassword = useForgotPassword()

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
  })

  const onSubmit = async (values: FormValues) => {
    try {
      await forgotPassword.mutateAsync(values)
    } catch {
      // Sengaja tidak ditampilkan: pesan "terkirim" di bawah tidak boleh
      // membocorkan apakah email ini terdaftar, jadi kegagalan server (mis.
      // SMTP down) tetap menampilkan status yang sama seperti yang berhasil.
      // Server sendiri mencatat kegagalan kirim email di log-nya.
      void 0
    } finally {
      setSubmitted(true)
    }
  }

  return (
    <div className="au">
      <BrandPhotoPanel />
      <main className="au-form">
        <div className="au-form__inner">
          <AuthTabs />

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="au-form-el">
            <Link to="/login" className="au-back au-back--start">
              ← Kembali ke Masuk
            </Link>
            <h1 className="au-h1 au-h1--sm">Atur ulang kata sandi</h1>

            {submitted && (
              <div className="au-status-ok" role="status">
                Tautan atur ulang sudah dikirim ke <b>{getValues('email')}</b>. Cek kotak masuk email kamu (termasuk
                folder spam) dalam beberapa menit.
              </div>
            )}

            <p className="au-sub" style={{ lineHeight: 1.55 }}>
              Masukkan email yang terdaftar. Kami kirimkan tautan untuk membuat kata sandi baru.
            </p>

            <div className="au-lbl">
              <label htmlFor="forgot-email">Email</label>
              <input
                {...register('email')}
                id="forgot-email"
                type="email"
                autoComplete="email"
                className="au-fld"
                placeholder="nama@email.com"
                aria-invalid={errors.email ? true : undefined}
                aria-describedby={errors.email ? 'forgot-email-error' : undefined}
              />
              {errors.email && (
                <p id="forgot-email-error" className="au-err">
                  {errors.email.message}
                </p>
              )}
            </div>

            <button type="submit" disabled={forgotPassword.isPending} className="au-btn-primary au-btn-primary--ink">
              {submitted ? 'Kirim ulang tautan' : 'Kirim tautan'}
            </button>
          </form>

          <p className="au-mono au-footer">ALLSTAR INLINE SKATE · LUCKY SQUARE LT. 5, BANDUNG</p>
        </div>
      </main>
    </div>
  )
}
