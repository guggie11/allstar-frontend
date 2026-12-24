/**
 * Terima undangan (publik, tanpa login) — desain v6 papan 2.3. Kontrak:
 * GET /family/invitations/lookup?token= lalu salah satu dari
 * accept/{new,login}. "used" dan "invalid" tampil sebagai SATU layar
 * "Undangan tidak berlaku" (kontrak §Larangan: jangan beri petunjuk mana
 * yang terjadi — tidak membocorkan status undangan ke penyerang).
 *
 * "Lanjut dengan Google" (kontrak undangan-google.md, diselaraskan dengan
 * allstar-backend src/app/api/v1/auth/router.py): tombol di langkah "Buat
 * akun untuk menerima" membawa ke
 * GET /api/v1/auth/oauth/google?intent=invite&kind=family&token=<token>.
 * Backend memvalidasi token SEBELUM redirect ke Google.
 *  - Sukses → kembali ke halaman ini dengan ?status=done (AuthProvider sudah
 *    menukar cookie sesi jadi user lewat /auth/refresh + /auth/me sebelum
 *    halaman ini merender, jadi nama depan diambil dari situ — tidak ada
 *    respons accept/new|login untuk jalur ini).
 *  - Gagal → ?oauth_error=<code> (+ ?masked=<alamat disamarkan> khusus
 *    email_mismatch). PENTING: backend TIDAK menyertakan token asli pada
 *    redirect gagal (_invite_error di router.py hanya membawa oauth_error +
 *    masked) — form manual tidak bisa otomatis tampil lagi di sini karena
 *    lookup undangan butuh token. Ditangani sebagai layar tersendiri
 *    (GagalGoogle), bukan alert di atas form.
 *
 * DEVIASI dari board 2.3 (owner fix): "Masuk untuk menerima" JUGA mendapat
 * tombol Google + divider "atau masuk dengan kata sandi" (desain 2.3 hanya
 * menggambarkannya di "Buat akun"). Owner: orang tua kedua yang akunnya
 * sudah ada tapi hanya-Google (tanpa kata sandi) butuh jalur ini juga —
 * backend accept_google (family_service.accept_google, kind=family) sudah
 * menangani akun existing dengan aturan sama seperti accept_login minus
 * password. Tombol sama persis (kind=family, token yang sama).
 */
import { useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import axios from 'axios'
import { Loader2 } from 'lucide-react'
import { useAuthStore } from '@/features/auth/store'
import { useLogout } from '@/features/auth/queries'
import { useAcceptLogin, useAcceptNew, useInvitationLookup } from '@/features/invitation/queries'
import { inviteGoogleUrl, inviteOauthErrorMessage } from '@/features/invitation/oauth'
import { fieldForErrorCode, focusFirstError, isPhone, passwordError } from '@/features/registration/validation'
import type { ApiErrorBody } from '@/shared/api/types'
import './terima-undangan.css'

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

function apiMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const body = err.response?.data as ApiErrorBody | undefined
    return body?.error?.message ?? fallback
  }
  return fallback
}

function apiCode(err: unknown): string | undefined {
  if (axios.isAxiosError(err)) {
    const body = err.response?.data as ApiErrorBody | undefined
    return body?.error?.code
  }
  return undefined
}

export function TerimaUndanganPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const token = params.get('token')
  const lookup = useInvitationLookup(token)
  const currentUser = useAuthStore((s) => s.user)
  const authLoading = useAuthStore((s) => s.isLoading)
  const logout = useLogout()

  // Kembali dari Google dengan undangan diterima (lihat dokumentasi di atas
  // file ini): tunggu AuthProvider menukar cookie sesi, lalu pakai nama
  // depan dari /auth/me — tidak ada respons accept/new|login untuk jalur
  // ini.
  const googleDone = params.get('status') === 'done'
  const googleErrorCode = params.get('oauth_error')
  const googleMasked = params.get('masked')
  const googleError = inviteOauthErrorMessage(googleErrorCode, googleMasked)

  const [mode, setMode] = useState<'new' | 'login'>('new')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [terms, setTerms] = useState(false)
  const [loginPassword, setLoginPassword] = useState('')
  const [tried, setTried] = useState(false)
  const [generalError, setGeneralError] = useState('')
  const [fieldErr, setFieldErr] = useState<{ phone?: string; password?: string }>({})
  const [done, setDone] = useState<string | null>(null)

  const nameRef = useRef<HTMLInputElement>(null)
  const phoneRef = useRef<HTMLInputElement>(null)
  const pwRef = useRef<HTMLInputElement>(null)
  const loginPwRef = useRef<HTMLInputElement>(null)

  const acceptNew = useAcceptNew()
  const acceptLogin = useAcceptLogin()

  // Berhasil diterima: layar sukses tidak lagi bergantung pada token di URL,
  // jadi cek ini lebih dulu — token boleh sudah dibersihkan dari alamat.
  if (done) {
    return <Berhasil firstName={done} />
  }

  // Berhasil lewat Google: tunggu AuthProvider memuat sesi dari cookie
  // sebelum memutuskan — currentUser kosong sesaat setelah redirect.
  if (googleDone) {
    if (authLoading) {
      return (
        <div className="ti">
          <main className="ti-card" style={{ alignItems: 'center', textAlign: 'center' }} role="status">
            <Loader2 className="animate-spin" aria-hidden="true" />
            <p className="ti-hint">Menyelesaikan masuk dengan Google…</p>
          </main>
        </div>
      )
    }
    if (currentUser) {
      return <Berhasil firstName={currentUser.name.split(' ')[0]} />
    }
    return <TidakBerlaku />
  }

  // Google gagal (lihat dokumentasi di atas file ini): backend tidak
  // mengembalikan token pada redirect ini, jadi form manual tidak bisa
  // ditampilkan lagi di sini — layar tersendiri dengan pesan yang sesuai.
  if (googleError && !token) {
    return <GagalGoogle message={googleError} />
  }

  if (!token) {
    return <TidakBerlaku />
  }

  if (lookup.isLoading) {
    return (
      <div className="ti">
        <main className="ti-card" style={{ alignItems: 'center', textAlign: 'center' }} role="status">
          <Loader2 className="animate-spin" aria-hidden="true" />
          <p className="ti-hint">Memuat undangan…</p>
        </main>
      </div>
    )
  }

  if (lookup.isError || !lookup.data || lookup.data.status !== 'valid') {
    return <TidakBerlaku />
  }

  const inv = lookup.data

  const nameErr = name.trim().length < 3 ? 'Isi nama lengkap.' : ''
  const phoneErr = !isPhone(phone) ? 'Nomor handphone belum benar.' : ''
  const pwErr = passwordError(password)
  const termsErr = !terms ? 'Setujui Ketentuan layanan dan Kebijakan privasi untuk melanjutkan.' : ''

  function submitNew(e: React.FormEvent) {
    e.preventDefault()
    if (nameErr || phoneErr || pwErr || termsErr) {
      setTried(true)
      focusFirstError([
        { err: nameErr, ref: nameRef },
        { err: phoneErr, ref: phoneRef },
        { err: pwErr, ref: pwRef },
      ])
      return
    }
    setGeneralError('')
    setFieldErr({})
    acceptNew.mutate(
      { token: token!, name: name.trim(), phone: phone.trim(), password, terms: true },
      {
        onSuccess: (data) => {
          setDone(data.user.name.split(' ')[0])
          navigate('/terima-undangan', { replace: true })
        },
        onError: (err) => {
          const fallback = 'Pembuatan akun gagal. Coba lagi.'
          const field = fieldForErrorCode(apiCode(err))
          if (field === 'password') {
            setFieldErr({ password: apiMessage(err, fallback) })
            pwRef.current?.focus()
          } else {
            setGeneralError(apiMessage(err, fallback))
          }
        },
      },
    )
  }

  function submitLogin(e: React.FormEvent) {
    e.preventDefault()
    if (loginPassword.length < 1) {
      setTried(true)
      loginPwRef.current?.focus()
      return
    }
    setGeneralError('')
    setFieldErr({})
    acceptLogin.mutate(
      { token: token!, email: inv.email, password: loginPassword },
      {
        onSuccess: (data) => {
          setDone(data.user.name.split(' ')[0])
          navigate('/terima-undangan', { replace: true })
        },
        onError: (err) => {
          const fallback = 'Masuk gagal. Coba lagi.'
          const field = fieldForErrorCode(apiCode(err))
          if (field === 'password') {
            setFieldErr({ password: apiMessage(err, fallback) })
          } else {
            setGeneralError(apiMessage(err, fallback))
          }
          loginPwRef.current?.focus()
        },
      },
    )
  }

  return (
    <div className="ti">
      <main className="ti-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, background: '#f4f4f4', borderRadius: 14, padding: '12px 14px' }}>
          <span style={{ width: 40, height: 40, borderRadius: '50%', background: '#1b1c1e', color: '#ffffff', display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 600, flex: 'none' }}>
            {initials(inv.inviter_name)}
          </span>
          <span style={{ flex: 1, fontSize: 13, lineHeight: 1.5 }}>
            <b style={{ fontWeight: 600 }}>{inv.inviter_name} ({inv.inviter_relation})</b> mengundang Anda sebagai <b style={{ fontWeight: 600 }}>{inv.relation}</b> untuk {childrenNames(inv.children)}.
          </span>
          <span className="ti-mono" style={{ fontSize: 9.5, padding: '3px 7px', borderRadius: 5, background: '#1b1c1e', color: '#ffffff' }}>AKSES PENUH</span>
        </div>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.7, color: '#4a4c4e' }}>
          <li>Hak sama dengan {inv.inviter_name.split(' ')[0]}: melihat semua, membayar, mengubah data, dan memberi persetujuan.</li>
          <li>Tagihan, pengingat, dan kuitansi dikirim ke Anda dan {inv.inviter_name.split(' ')[0]}.</li>
          <li>Akses orang tua hanya bisa dicabut lewat admin Allstar.</li>
        </ul>

        {currentUser ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, border: '1px solid #e2e3e3', borderRadius: 14, padding: 14 }}>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>
              Anda sedang masuk sebagai <b style={{ fontWeight: 600 }}>{currentUser.name}</b> ({currentUser.email}). Keluar dulu untuk menerima undangan ini.
            </p>
            <button
              type="button"
              disabled={logout.isPending}
              onClick={() => logout.mutate()}
              style={{ alignSelf: 'flex-start', minHeight: 46, padding: '0 18px', borderRadius: 12, border: 0, background: '#1b1c1e', color: '#ffffff', cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, fontWeight: 600 }}
            >
              Keluar
            </button>
          </div>
        ) : (
          <>
            {mode === 'new' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>Buat akun untuk menerima</h2>
                <button
                  type="button"
                  onClick={() => {
                    window.location.href = inviteGoogleUrl('family', token!)
                  }}
                  style={{ minHeight: 48, borderRadius: 12, border: '1.5px solid #dcdddd', background: '#ffffff', cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}
                >
                  <GoogleMark />
                  Lanjut dengan Google
                </button>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, color: '#6c6e70' }}>
                  <span style={{ flex: 1, height: 1, background: '#e2e3e3' }} />
                  atau isi data
                  <span style={{ flex: 1, height: 1, background: '#e2e3e3' }} />
                </div>
                <form onSubmit={submitNew} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <label className="ti-lbl" htmlFor="ti-name">
                    Nama lengkap
                    <input
                      id="ti-name"
                      ref={nameRef}
                      className="ti-fld"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      autoComplete="name"
                      aria-invalid={tried && !!nameErr}
                      aria-describedby={tried && nameErr ? 'ti-name-error' : undefined}
                      style={{ borderColor: tried && nameErr ? '#c0402a' : undefined }}
                    />
                    <span id="ti-name-error" className="ti-hint" style={{ color: '#b53a22' }} aria-live="polite">
                      {tried ? nameErr : ''}
                    </span>
                  </label>
                  <label className="ti-lbl">
                    Email
                    <input className="ti-fld" value={inv.email} readOnly />
                    <span className="ti-hint">Mengikuti email undangan, sudah terverifikasi lewat tautan ini.</span>
                  </label>
                  <label className="ti-lbl" htmlFor="ti-phone">
                    Nomor handphone
                    <input
                      id="ti-phone"
                      ref={phoneRef}
                      className="ti-fld"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="08xx xxxx xxxx"
                      autoComplete="tel"
                      aria-invalid={tried && !!phoneErr}
                      aria-describedby={tried && phoneErr ? 'ti-phone-error' : undefined}
                      style={{ borderColor: tried && phoneErr ? '#c0402a' : undefined }}
                    />
                    <span className="ti-hint">Untuk dihubungi admin dan coach. Tanpa kode SMS.</span>
                    <span id="ti-phone-error" className="ti-hint" style={{ color: '#b53a22' }} aria-live="polite">{tried ? phoneErr : ''}</span>
                  </label>
                  <label className="ti-lbl" htmlFor="ti-pw">
                    Kata sandi
                    <input
                      id="ti-pw"
                      ref={pwRef}
                      className="ti-fld"
                      type="password"
                      value={password}
                      onChange={(e) => { setPassword(e.target.value); setFieldErr((f) => ({ ...f, password: undefined })) }}
                      placeholder="Minimal 8 karakter"
                      autoComplete="new-password"
                      aria-invalid={(tried && !!pwErr) || !!fieldErr.password}
                      aria-describedby={(tried && pwErr) || fieldErr.password ? 'ti-pw-error' : undefined}
                      style={{ borderColor: (tried && pwErr) || fieldErr.password ? '#c0402a' : undefined }}
                    />
                    <span id="ti-pw-error" className="ti-hint" style={{ color: '#b53a22' }} aria-live="polite">{fieldErr.password || (tried ? pwErr : '')}</span>
                  </label>
                  <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 13, lineHeight: 1.5, color: '#4a4c4e', cursor: 'pointer' }}>
                    <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} style={{ width: 18, height: 18, marginTop: 1, accentColor: '#1b1c1e' }} />
                    <span>
                      Saya menyetujui{' '}
                      <a href="https://allstarinlineskate.com/terms-of-service" target="_blank" rel="noreferrer" style={{ color: '#1b1c1e' }}>Ketentuan layanan</a>{' '}
                      dan{' '}
                      <a href="https://allstarinlineskate.com/privacy-policy" target="_blank" rel="noreferrer" style={{ color: '#1b1c1e' }}>Kebijakan privasi</a>, termasuk pengelolaan data anak.
                    </span>
                  </label>
                  {generalError && <span role="alert" style={{ fontSize: 13, color: '#b53a22' }}>{generalError}</span>}
                  {tried && termsErr && !generalError && <span role="alert" style={{ fontSize: 13, color: '#b53a22' }}>{termsErr}</span>}
                  <button type="submit" disabled={acceptNew.isPending} style={{ minHeight: 50, borderRadius: 12, border: 0, background: '#d8452a', color: '#ffffff', cursor: 'pointer', fontFamily: 'inherit', fontSize: 15, fontWeight: 600 }}>
                    Buat akun & terima undangan
                  </button>
                  <button type="button" onClick={() => { setMode('login'); setGeneralError(''); setFieldErr({}) }} style={{ border: 0, background: 'transparent', padding: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, color: '#4a4c4e', textDecoration: 'underline' }}>
                    Sudah punya akun Allstar dengan email ini? Masuk
                  </button>
                </form>
              </div>
            )}

            {mode === 'login' && (
              <form onSubmit={submitLogin} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>Masuk untuk menerima</h2>
                <button
                  type="button"
                  onClick={() => {
                    window.location.href = inviteGoogleUrl('family', token!)
                  }}
                  style={{ minHeight: 48, borderRadius: 12, border: '1.5px solid #dcdddd', background: '#ffffff', cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}
                >
                  <GoogleMark />
                  Lanjut dengan Google
                </button>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, color: '#6c6e70' }}>
                  <span style={{ flex: 1, height: 1, background: '#e2e3e3' }} />
                  atau masuk dengan kata sandi
                  <span style={{ flex: 1, height: 1, background: '#e2e3e3' }} />
                </div>
                <label className="ti-lbl">
                  Email
                  <input className="ti-fld" value={inv.email} readOnly />
                </label>
                <label className="ti-lbl" htmlFor="ti-login-pw">
                  Kata sandi
                  <input
                    id="ti-login-pw"
                    ref={loginPwRef}
                    className="ti-fld"
                    type="password"
                    value={loginPassword}
                    onChange={(e) => { setLoginPassword(e.target.value); setFieldErr((f) => ({ ...f, password: undefined })) }}
                    autoComplete="current-password"
                    aria-invalid={(tried && loginPassword.length < 1) || !!fieldErr.password}
                    aria-describedby={(tried && loginPassword.length < 1) || fieldErr.password ? 'ti-login-pw-error' : undefined}
                    style={{ borderColor: (tried && loginPassword.length < 1) || fieldErr.password ? '#c0402a' : undefined }}
                  />
                  <a href="/forgot-password" className="ti-hint" style={{ color: '#4a4c4e' }}>Lupa kata sandi? Atur ulang lewat email.</a>
                  <span id="ti-login-pw-error" className="ti-hint" style={{ color: '#b53a22' }} aria-live="polite">
                    {fieldErr.password || (tried && loginPassword.length < 1 ? 'Masukkan kata sandi akun Anda.' : '')}
                  </span>
                </label>
                {generalError && <span role="alert" style={{ fontSize: 13, color: '#b53a22' }}>{generalError}</span>}
                <button type="submit" disabled={acceptLogin.isPending} style={{ minHeight: 50, borderRadius: 12, border: 0, background: '#d8452a', color: '#ffffff', cursor: 'pointer', fontFamily: 'inherit', fontSize: 15, fontWeight: 600 }}>
                  Masuk & terima undangan
                </button>
                <button type="button" onClick={() => { setMode('new'); setGeneralError(''); setFieldErr({}) }} style={{ border: 0, background: 'transparent', padding: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, color: '#4a4c4e', textDecoration: 'underline' }}>
                  Belum punya akun? Buat akun
                </button>
              </form>
            )}
          </>
        )}
      </main>
    </div>
  )
}

function TidakBerlaku() {
  return (
    <div className="ti">
      <main className="ti-card" style={{ alignItems: 'flex-start' }}>
        <span className="ti-mono" style={{ fontSize: 10, padding: '4px 8px', borderRadius: 6, background: '#fff3df', color: '#8a5a00' }}>UNDANGAN TIDAK BERLAKU</span>
        <h2 style={{ margin: 0, fontSize: 22, fontWeight: 600 }}>Tautan ini sudah tidak bisa dipakai</h2>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: '#4a4c4e' }}>
          Undangan sudah diterima, atau orang tua lain sudah terhubung untuk anak ini. Bila Anda merasa ini keliru, minta orang tua lain mengirim ulang undangan dari Profil anak, atau hubungi admin Allstar.
        </p>
        <a href="/login" style={{ minHeight: 44, padding: '0 18px', borderRadius: 12, border: '1.5px solid #dcdddd', display: 'inline-flex', alignItems: 'center', fontSize: 14, fontWeight: 600, textDecoration: 'none' }}>
          Ke halaman Masuk
        </a>
      </main>
    </div>
  )
}

// Google gagal/dibatalkan untuk intent=invite TANPA token di redirect
// (lihat dokumentasi di atas file ini) — tidak bisa menampilkan undangan
// atau form manual lagi di sini, hanya pesan + ajakan minta tautan baru.
function GagalGoogle({ message }: { message: string }) {
  return (
    <div className="ti">
      <main className="ti-card" style={{ alignItems: 'flex-start' }}>
        <span className="ti-mono" style={{ fontSize: 10, padding: '4px 8px', borderRadius: 6, background: '#fff3df', color: '#8a5a00' }}>LANJUT DENGAN GOOGLE GAGAL</span>
        <h2 style={{ margin: 0, fontSize: 22, fontWeight: 600 }}>Tidak bisa melanjutkan dengan Google</h2>
        <p role="alert" style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: '#4a4c4e' }}>{message}</p>
        <a href="/login" style={{ minHeight: 44, padding: '0 18px', borderRadius: 12, border: '1.5px solid #dcdddd', display: 'inline-flex', alignItems: 'center', fontSize: 14, fontWeight: 600, textDecoration: 'none' }}>
          Ke halaman Masuk
        </a>
      </main>
    </div>
  )
}

function Berhasil({ firstName }: { firstName: string }) {
  return (
    <div className="ti">
      <main className="ti-card" style={{ alignItems: 'flex-start' }}>
        <span aria-hidden="true" style={{ width: 52, height: 52, borderRadius: '50%', background: '#e8f5ee', display: 'grid', placeItems: 'center' }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1f7d52" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12l4 4 10-10" />
          </svg>
        </span>
        <h2 style={{ margin: 0, fontSize: 24, fontWeight: 600, letterSpacing: '-0.02em' }}>Selamat datang, {firstName}</h2>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: '#4a4c4e' }}>
          Akun Anda sudah terhubung dan ikut memantau anak-anak keluarga ini.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <a href="/daftar" style={{ minHeight: 46, padding: '0 18px', borderRadius: 12, background: '#1b1c1e', color: '#ffffff', display: 'inline-flex', alignItems: 'center', fontSize: 14, fontWeight: 600, textDecoration: 'none' }}>
            Buka Beranda
          </a>
          <a href="/profil-anak?tab=keluarga" style={{ minHeight: 46, padding: '0 18px', borderRadius: 12, border: '1.5px solid #dcdddd', display: 'inline-flex', alignItems: 'center', fontSize: 14, fontWeight: 600, textDecoration: 'none' }}>
            Lihat Keluarga & akses
          </a>
        </div>
      </main>
    </div>
  )
}

function initials(name: string): string {
  return (name || '?').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('')
}

function childrenNames(children: Array<{ first_name: string }>): string {
  if (children.length === 0) return 'anak-anak'
  if (children.length === 1) return children[0].first_name
  return children.slice(0, -1).map((c) => c.first_name).join(', ') + ' & ' + children[children.length - 1].first_name
}
