/**
 * Terima undangan (publik, tanpa login) — desain v6 papan 2.3. Kontrak:
 * GET /family/invitations/lookup?token= lalu salah satu dari
 * accept/{new,login}. "used" dan "invalid" tampil sebagai SATU layar
 * "Undangan tidak berlaku" (kontrak §Larangan: jangan beri petunjuk mana
 * yang terjadi — tidak membocorkan status undangan ke penyerang).
 *
 * PENYIMPANGAN DISENGAJA: tombol "Lanjut dengan Google" TIDAK dibuat.
 * Backend menghentikan endpoint accept/google karena cookie tiket Google
 * (allstar_signup) di-scope ke path pendaftaran biasa, bukan ke alur
 * undangan ini — lihat kontrak keluarga-akses.md §Larangan. Hanya "Buat
 * akun" (email+kata sandi) dan "Masuk" yang tersedia di halaman ini.
 */
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import axios from 'axios'
import { Loader2 } from 'lucide-react'
import { useAcceptLogin, useAcceptNew, useInvitationLookup } from '@/features/invitation/queries'
import { isPhone, passwordError } from '@/features/registration/validation'
import type { ApiErrorBody } from '@/shared/api/types'
import './terima-undangan.css'

function apiMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const body = err.response?.data as ApiErrorBody | undefined
    return body?.error?.message ?? fallback
  }
  return fallback
}

export function TerimaUndanganPage() {
  const [params] = useSearchParams()
  const token = params.get('token')
  const lookup = useInvitationLookup(token)

  const [mode, setMode] = useState<'new' | 'login'>('new')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [terms, setTerms] = useState(false)
  const [loginPassword, setLoginPassword] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState<string | null>(null)

  const acceptNew = useAcceptNew()
  const acceptLogin = useAcceptLogin()

  if (!token) {
    return <TidakBerlaku />
  }

  if (done) {
    return <Berhasil firstName={done} />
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

  function submitNew(e: React.FormEvent) {
    e.preventDefault()
    if (name.trim().length < 3 || !isPhone(phone)) {
      setError('Isi nama dan nomor handphone yang benar.')
      return
    }
    const pwErr = passwordError(password)
    if (pwErr) {
      setError(pwErr)
      return
    }
    if (!terms) {
      setError('Setujui Ketentuan layanan dan Kebijakan privasi untuk melanjutkan.')
      return
    }
    setError('')
    acceptNew.mutate(
      { token: token!, name: name.trim(), phone: phone.trim(), password, terms: true },
      {
        onSuccess: (data) => setDone(data.user.name.split(' ')[0]),
        onError: (err) => setError(apiMessage(err, 'Pembuatan akun gagal. Coba lagi.')),
      },
    )
  }

  function submitLogin(e: React.FormEvent) {
    e.preventDefault()
    if (loginPassword.length < 1) {
      setError('Masukkan kata sandi akun Anda.')
      return
    }
    setError('')
    acceptLogin.mutate(
      { token: token!, email: inv.email, password: loginPassword },
      {
        onSuccess: (data) => setDone(data.user.name.split(' ')[0]),
        onError: (err) => setError(apiMessage(err, 'Masuk gagal. Coba lagi.')),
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

        {mode === 'new' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>Buat akun untuk menerima</h2>
            <form onSubmit={submitNew} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <label className="ti-lbl" htmlFor="ti-name">
                Nama lengkap
                <input id="ti-name" className="ti-fld" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
              </label>
              <label className="ti-lbl">
                Email
                <input className="ti-fld" value={inv.email} readOnly />
                <span className="ti-hint">Mengikuti email undangan, sudah terverifikasi lewat tautan ini.</span>
              </label>
              <label className="ti-lbl" htmlFor="ti-phone">
                Nomor handphone
                <input id="ti-phone" className="ti-fld" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="08xx xxxx xxxx" autoComplete="tel" />
                <span className="ti-hint">Untuk dihubungi admin dan coach. Tanpa kode SMS.</span>
              </label>
              <label className="ti-lbl" htmlFor="ti-pw">
                Kata sandi
                <input id="ti-pw" className="ti-fld" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Minimal 8 karakter" autoComplete="new-password" />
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
              {error && <span role="alert" style={{ fontSize: 13, color: '#b53a22' }}>{error}</span>}
              <button type="submit" disabled={acceptNew.isPending} style={{ minHeight: 50, borderRadius: 12, border: 0, background: '#d8452a', color: '#ffffff', cursor: 'pointer', fontFamily: 'inherit', fontSize: 15, fontWeight: 600 }}>
                Buat akun & terima undangan
              </button>
              <button type="button" onClick={() => { setMode('login'); setError('') }} style={{ border: 0, background: 'transparent', padding: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, color: '#4a4c4e', textDecoration: 'underline' }}>
                Sudah punya akun Allstar dengan email ini? Masuk
              </button>
            </form>
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={submitLogin} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>Masuk untuk menerima</h2>
            <label className="ti-lbl">
              Email
              <input className="ti-fld" value={inv.email} readOnly />
            </label>
            <label className="ti-lbl" htmlFor="ti-login-pw">
              Kata sandi
              <input id="ti-login-pw" className="ti-fld" type="password" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} autoComplete="current-password" />
              <a href="/forgot-password" className="ti-hint" style={{ color: '#4a4c4e' }}>Lupa kata sandi? Atur ulang lewat email.</a>
            </label>
            {error && <span role="alert" style={{ fontSize: 13, color: '#b53a22' }}>{error}</span>}
            <button type="submit" disabled={acceptLogin.isPending} style={{ minHeight: 50, borderRadius: 12, border: 0, background: '#d8452a', color: '#ffffff', cursor: 'pointer', fontFamily: 'inherit', fontSize: 15, fontWeight: 600 }}>
              Masuk & terima undangan
            </button>
            <button type="button" onClick={() => { setMode('new'); setError('') }} style={{ border: 0, background: 'transparent', padding: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, color: '#4a4c4e', textDecoration: 'underline' }}>
              Belum punya akun? Buat akun
            </button>
          </form>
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
