import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import axios from 'axios'
import { Loader2 } from 'lucide-react'
import { useAuthStore } from '@/features/auth/store'
import { oauthErrorMessage } from '@/features/auth/oauth-errors'
import type { ApiErrorBody } from '@/shared/api/types'
import {
  useAddAthlete,
  useCreateAccount,
  useCreateGoogleAccount,
  useDeleteAthlete,
  useGoogleSignupDetails,
  usePrograms,
  useRegistrationLevels,
  useRegistrationMe,
  useResendRegistrationVerification,
  useSubmitRegistration,
  useUpdateAthlete,
} from '@/features/registration/queries'
import { clearDraft, loadDraft, saveDraft } from '@/features/registration/draft'
import { ageCategory, ageOf, focusFirstError, initials, isEmail, isPhone, passwordError } from '@/features/registration/validation'
import type { AthleteOut, Experience, Gear, Relation } from '@/features/registration/types'
import { dateLong, formatFirstSession, timeRange } from '@/features/registration-review/model'
import { useSendInvitation } from '@/features/family/queries'
import './daftar.css'

type Stage = 'pilih' | 'akun' | 'anak' | 'setuju' | 'ringkas' | 'status'
type Kind = 'parent' | 'self'

const STEP_ORDER: Stage[] = ['akun', 'anak', 'setuju', 'ringkas']

const EXP_OPTIONS: Array<[Experience, string]> = [
  ['none', 'Belum pernah main'],
  ['self_taught', 'Pernah main sendiri'],
  ['club', 'Pernah ikut klub'],
]
const GEAR_OPTIONS: Array<[Gear, string, string]> = [
  ['complete', 'Sudah punya semua', 'Sepatu & pelindung lengkap'],
  ['skates_only', 'Baru punya sepatu', 'Pelindung belum lengkap'],
  ['advice', 'Butuh saran', 'Coach bantu pilih ukuran & jenis'],
]

interface AthleteDraftForm {
  id: string | null
  name: string
  dob: string
  sex: '' | 'L' | 'P'
  exp: Experience
  club: string
  gear: Gear
  cond: string
  allergy: string
  injury: string
  ecSame: boolean
  ecName: string
  ecWa: string
  program: string
  /** Kontrak §Daftar: "Sudah member ALLSTAR" + "Level terakhir". */
  formerMember: boolean
  formerLevelId: string
}

function blankKid(): AthleteDraftForm {
  return {
    id: null,
    name: '',
    dob: '',
    sex: '',
    exp: 'none',
    club: '',
    gear: 'complete',
    cond: '',
    allergy: '',
    injury: '',
    ecSame: true,
    ecName: '',
    ecWa: '',
    program: '',
    formerMember: false,
    formerLevelId: '',
  }
}

function fromServer(a: AthleteOut): AthleteDraftForm {
  return {
    id: a.id,
    name: a.name,
    dob: a.birth_date,
    sex: a.sex as 'L' | 'P',
    exp: a.experience,
    club: a.previous_club ?? '',
    gear: a.gear,
    cond: a.health_condition ?? '',
    allergy: a.allergy ?? '',
    injury: a.injury ?? '',
    ecSame: a.emergency_same_as_account,
    ecName: a.emergency_name ?? '',
    ecWa: a.emergency_phone ?? '',
    program: a.program_id,
    formerMember: a.former_member,
    formerLevelId: a.former_level_id ?? '',
  }
}

function athleteMeta(a: AthleteOut): string {
  return `${a.age} th · ${ageCategory(a.age).split(' (')[0]} · ${a.program_name}`
}

/** Header: logo + optional stepper, matches rg-top from the design. */
function TopBar({
  stage,
  kind,
  draftChip,
  rightSlot,
}: {
  stage: Stage
  kind: Kind
  draftChip: boolean
  rightSlot: React.ReactNode
}) {
  const showStepper = stage !== 'pilih' && stage !== 'status'
  const curIdx = STEP_ORDER.indexOf(stage)
  const labels: Record<Stage, string> = {
    pilih: '',
    akun: 'Akun',
    anak: kind === 'parent' ? 'Data anak' : 'Data diri',
    setuju: 'Persetujuan',
    ringkas: 'Ringkasan',
    status: '',
  }
  return (
    <header className="rg-top">
      <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none' }}>
        <img src="/landing/logo-160.webp" alt="Allstar Inline Skate" style={{ height: 42, width: 'auto', display: 'block' }} />
        <span style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: 14, fontWeight: 600, letterSpacing: '0.14em' }}>ALLSTAR</span>
          <span className="rg-mono" style={{ fontSize: 10, color: '#6c6e70' }}>PENDAFTARAN</span>
        </span>
      </Link>
      {showStepper && (
        <ol
          className="rg-step"
          aria-label="Langkah pendaftaran"
          style={{ listStyle: 'none', margin: '0 auto', padding: 0, display: 'flex', gap: 6, flex: '0 1 560px' }}
        >
          {STEP_ORDER.map((s, i) => {
            const current = s === stage
            const done = i < curIdx
            return (
              <li key={s} style={{ flex: 1, minWidth: 0 }}>
                <span style={{ width: '100%', padding: '4px 0', display: 'flex', flexDirection: 'column', gap: 6, textAlign: 'left' }}>
                  <span
                    style={{
                      height: 4,
                      width: '100%',
                      borderRadius: 999,
                      background: current || done ? '#d8452a' : '#dcdddd',
                      display: 'block',
                    }}
                  />
                  <span style={{ display: 'flex', gap: 6, alignItems: 'baseline', fontSize: 13, fontWeight: current ? 600 : 400, color: current ? '#1b1c1e' : '#6c6e70' }}>
                    <span className="rg-mono" style={{ fontSize: 10 }}>{String(i + 1).padStart(2, '0')}</span>
                    {labels[s]}
                  </span>
                </span>
              </li>
            )
          })}
        </ol>
      )}
      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 12, fontSize: 13 }}>
        {draftChip && (
          <span
            role="status"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#ffffff', border: '1px solid #e2e3e3', borderRadius: 999, padding: '6px 10px', fontSize: 12, color: '#4a4c4e' }}
          >
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#2e9e6b' }} />
            Draft tersimpan otomatis
          </span>
        )}
        {rightSlot}
      </div>
    </header>
  )
}

/** 1 · Pilih jenis pendaftaran */
function PilihStep({ onPick }: { onPick: (k: Kind) => void }) {
  const opts: Array<{ kind: Kind; title: string; desc: string; icon: string }> = [
    {
      kind: 'parent',
      title: 'Saya orang tua, ingin mendaftarkan anak',
      desc: 'Satu akun untuk semua anak. Data orang tua cukup diisi sekali, status tiap anak bisa dipantau.',
      icon: 'M8 7a3 3 0 1 0 0 .1M3 20c.7-3.5 2.4-5.5 5-5.5s4.3 2 5 5.5M17 10a2 2 0 1 0 0 .1M14.5 20c.4-2.5 1.2-4 2.5-4s2.1 1.5 2.5 4',
    },
    {
      kind: 'self',
      title: 'Saya mendaftar untuk diri sendiri',
      desc: 'Untuk atlet dewasa usia 18 tahun ke atas.',
      icon: 'M12 7a3.5 3.5 0 1 0 0 .1M5 21c.8-4 3.4-6.5 7-6.5s6.2 2.5 7 6.5',
    },
  ]
  return (
    <div style={{ maxWidth: 980, margin: '0 auto', display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'stretch' }}>
      <div style={{ flex: '1 1 380px', position: 'relative', minHeight: 520, borderRadius: 24, overflow: 'hidden', background: '#1b1c1e' }}>
        <img
          src="/landing/daftar-anak-berhelm-735.webp"
          srcSet="/landing/daftar-anak-berhelm-500.webp 500w, /landing/daftar-anak-berhelm-735.webp 735w"
          sizes="(max-width: 760px) 100vw, 380px"
          alt=""
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
        />
        <div
          aria-hidden="true"
          style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(27,28,30,0) 40%, rgba(27,28,30,0.85) 100%)' }}
        />
        <p style={{ position: 'absolute', left: 24, right: 24, bottom: 24, margin: 0, color: '#ffffff', fontSize: 26, fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1.15 }}>
          Satu akun orang tua untuk semua anak.
        </p>
      </div>
      <div style={{ flex: '1 1 420px', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 18 }}>
        <h1 className="rg-h1">Daftar di Allstar</h1>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: '#4a4c4e' }}>
          Siapa yang akan berlatih? Level tidak perlu dipilih: coach menentukannya setelah sesi coba.
        </p>
        {opts.map((o) => (
          <button
            key={o.kind}
            type="button"
            onClick={() => onPick(o.kind)}
            style={{
              display: 'flex', alignItems: 'center', gap: 16, textAlign: 'left', padding: 20, borderRadius: 18,
              border: '1.5px solid #dcdddd', background: '#ffffff', cursor: 'pointer', fontFamily: 'inherit', color: '#1b1c1e',
            }}
          >
            <span style={{ width: 48, height: 48, flex: 'none', borderRadius: 14, background: '#f4f4f4', display: 'grid', placeItems: 'center' }}>
              <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1b1c1e" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
                <path d={o.icon} />
              </svg>
            </span>
            <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 16, fontWeight: 600 }}>{o.title}</span>
              <span style={{ fontSize: 13, color: '#6c6e70', lineHeight: 1.45 }}>{o.desc}</span>
            </span>
            <span aria-hidden="true" style={{ fontSize: 20, color: '#6c6e70' }}>→</span>
          </button>
        ))}
        <p className="rg-hint" style={{ margin: 0 }}>
          Pendaftaran butuh sekitar 5 menit per anak. Isian tersimpan otomatis sebagai draft.
        </p>
      </div>
    </div>
  )
}

export function DaftarPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const authLoading = useAuthStore((s) => s.isLoading)

  const draft = useMemo(() => loadDraft(), [])
  const [stage, setStage] = useState<Stage>('pilih')
  const [kind, setKind] = useState<Kind>(draft.who ?? 'parent')
  const [via] = useState<'manual' | 'google'>(params.get('google') === '1' ? 'google' : 'manual')
  const [tried, setTried] = useState(false)
  const [formError, setFormError] = useState('')
  const [bootstrapped, setBootstrapped] = useState(false)

  // Akun — manual fields
  const [name, setName] = useState(draft.name ?? '')
  const [phone, setPhone] = useState(draft.phone ?? '')
  const [email, setEmail] = useState(draft.email ?? '')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [relation, setRelation] = useState<Relation>(draft.relation ?? 'Ibu')

  // Anak
  const [cur, setCur] = useState<AthleteDraftForm | null>(null)
  const [returnTo, setReturnTo] = useState<Stage | null>(null)

  // Refs for a11y focus management: after a failed submit, focus moves to
  // the first invalid control (see focusFirstError).
  const akunNameRef = useRef<HTMLInputElement>(null)
  const akunPhoneRef = useRef<HTMLInputElement>(null)
  const akunEmailRef = useRef<HTMLInputElement>(null)
  const akunPwRef = useRef<HTMLInputElement>(null)
  const inviteEmailRef = useRef<HTMLInputElement>(null)
  const kidNameRef = useRef<HTMLInputElement>(null)
  const kidDobRef = useRef<HTMLInputElement>(null)
  const kidSexRef = useRef<HTMLSelectElement>(null)
  const kidClubRef = useRef<HTMLInputElement>(null)
  const kidFormerLevelRef = useRef<HTMLSelectElement>(null)
  const kidEcNameRef = useRef<HTMLInputElement>(null)
  const kidEcWaRef = useRef<HTMLInputElement>(null)
  const kidProgramRef = useRef<HTMLDivElement>(null)

  // Persetujuan
  const [consents, setConsents] = useState({ aturan: false, risiko: false, data: false, media: false })

  // Undang ayah/ibu kedua (opsional, desain v6 papan 2.2 "inv2") — dikirim
  // SETELAH pendaftaran berhasil, tidak menggagalkan pendaftaran bila gagal.
  const [inviteOn, setInviteOn] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const sendInvitation = useSendInvitation()

  const meQuery = useRegistrationMe(isAuthenticated)
  const programsQuery = usePrograms()
  const levelsQuery = useRegistrationLevels()
  const googleQuery = useGoogleSignupDetails(via === 'google' && !isAuthenticated)

  const createAccount = useCreateAccount()
  const createGoogleAccount = useCreateGoogleAccount()
  const addAthlete = useAddAthlete()
  const updateAthlete = useUpdateAthlete()
  const deleteAthlete = useDeleteAthlete()
  const resendVerification = useResendRegistrationVerification()
  const submitRegistration = useSubmitRegistration()

  const oauthErrorCode = params.get('oauth_error')
  // 'no_account' is never sent here by the server (allstar-backend only adds
  // it to /login?oauth_error=…, see oauth_callback's `_page()`): a real
  // Google sign-up redirects straight to /daftar?google=1, ticket already
  // set. The code is only reachable on this page via a hand-crafted URL, so
  // showing its wording ("...lanjutkan pendaftaran lewat halaman Daftar")
  // while already on /daftar would be confusing dead-flow text.
  const oauthMessage = oauthErrorCode === 'no_account' ? null : oauthErrorMessage(oauthErrorCode)

  // Entry routing: a signed-in account with a registration already in
  // progress lands on the right step instead of "pilih".
  useEffect(() => {
    if (authLoading || bootstrapped) return
    if (!isAuthenticated) {
      setBootstrapped(true)
      return
    }
    if (meQuery.isSuccess) {
      const data = meQuery.data
      setKind(data.kind)
      if (data.athletes.some((a) => a.status !== 'draft')) {
        setStage('status')
      } else {
        setStage('anak')
        setCur(data.athletes.length ? null : blankKid())
      }
      setBootstrapped(true)
    } else if (meQuery.isError) {
      // Signed in but no registrant profile (e.g. staff account): start fresh.
      setStage('pilih')
      setBootstrapped(true)
    }
  }, [authLoading, isAuthenticated, meQuery.isSuccess, meQuery.isError, meQuery.data, bootstrapped])

  useEffect(() => {
    if (via === 'google' && !bootstrapped) setStage('akun')
  }, [via, bootstrapped])

  const me = meQuery.data

  function persistDraft(next: Partial<typeof draft>) {
    saveDraft({ who: kind, name, phone, email, relation, ...next })
  }

  const nameErr = name.trim().length < 3 ? 'Isi nama lengkap.' : ''
  const phoneErr = !isPhone(phone) ? 'Nomor handphone diawali 08, 10–13 angka.' : ''
  const emailErr = via === 'google' ? '' : !isEmail(email) ? 'Format email belum benar.' : ''
  const pwErr = via === 'google' ? '' : passwordError(password)
  const inviteErr = inviteOn && !isEmail(inviteEmail) ? 'Isi email ayah/ibu atau matikan pilihan undangan.' : ''
  const akunShown = tried

  async function submitAkunManual(e: React.FormEvent) {
    e.preventDefault()
    if (nameErr || phoneErr || emailErr || pwErr || inviteErr) {
      setTried(true)
      focusFirstError([
        { err: nameErr, ref: akunNameRef },
        { err: phoneErr, ref: akunPhoneRef },
        { err: emailErr, ref: akunEmailRef },
        { err: pwErr, ref: akunPwRef },
        { err: inviteErr, ref: inviteEmailRef },
      ])
      return
    }
    setFormError('')
    try {
      await createAccount.mutateAsync({
        kind,
        name: name.trim(),
        email: email.trim(),
        password,
        phone: phone.trim(),
        relation: kind === 'parent' ? relation : null,
      })
      clearDraft()
      setTried(false)
      setCur(blankKid())
      setStage('anak')
    } catch (err) {
      setFormError(apiMessage(err, 'Pembuatan akun gagal. Coba lagi.'))
    }
  }

  async function submitAkunGoogle(e: React.FormEvent) {
    e.preventDefault()
    if (nameErr || phoneErr || inviteErr) {
      setTried(true)
      focusFirstError([
        { err: nameErr, ref: akunNameRef },
        { err: phoneErr, ref: akunPhoneRef },
        { err: inviteErr, ref: inviteEmailRef },
      ])
      return
    }
    setFormError('')
    try {
      await createGoogleAccount.mutateAsync({
        kind,
        name: name.trim(),
        phone: phone.trim(),
        relation: kind === 'parent' ? relation : null,
      })
      clearDraft()
      setTried(false)
      setCur(blankKid())
      setStage('anak')
    } catch (err) {
      setFormError(apiMessage(err, 'Pembuatan akun gagal. Coba lagi.'))
    }
  }

  // Prefill name/email once Google tells us who this is.
  useEffect(() => {
    if (googleQuery.data) {
      setName((n) => n || googleQuery.data!.name)
      setEmail(googleQuery.data!.email)
    }
  }, [googleQuery.data])

  const c = cur ?? blankKid()
  const ca = ageOf(c.dob)
  const kidNameErr = c.name.trim().length < 3 ? 'Isi nama lengkap.' : ''
  const dobErr = !c.dob
    ? 'Isi tanggal lahir.'
    : ca === null
      ? 'Tanggal lahir tidak valid.'
      : kind === 'parent' && ca < 4
        ? 'Usia minimal 4 tahun.'
        : kind === 'parent' && ca > 17
          ? 'Usia anak maksimal 17 tahun untuk pendaftaran lewat orang tua.'
          : kind === 'self' && ca < 18
            ? 'Atlet di bawah 18 tahun didaftarkan oleh orang tua.'
            : kind === 'self' && ca > 70
              ? 'Usia maksimal 70 tahun.'
              : ''
  const sexErr = !c.sex ? 'Pilih jenis kelamin.' : ''
  const clubErr = c.exp === 'club' && !c.club.trim() ? 'Sebutkan nama klubnya.' : ''
  const formerLevelErr = c.formerMember && !c.formerLevelId ? 'Pilih level terakhir.' : ''
  const ecNeeded = kind === 'self' || !c.ecSame
  const ecNameErr = ecNeeded && c.ecName.trim().length < 3 ? 'Isi nama kontak darurat.' : ''
  const ecWaErr = ecNeeded && !isPhone(c.ecWa) ? 'Nomor diawali 08, 10–13 angka.' : ''
  const programErr = !c.program ? 'Pilih satu program.' : ''
  const kidTried = tried

  async function saveKid(e: React.FormEvent) {
    e.preventDefault()
    if (kidNameErr || dobErr || sexErr || clubErr || formerLevelErr || ecNameErr || ecWaErr || programErr) {
      setTried(true)
      focusFirstError([
        { err: kidNameErr, ref: kidNameRef },
        { err: dobErr, ref: kidDobRef },
        { err: sexErr, ref: kidSexRef },
        { err: clubErr, ref: kidClubRef },
        { err: formerLevelErr, ref: kidFormerLevelRef },
        { err: ecNameErr, ref: kidEcNameRef },
        { err: ecWaErr, ref: kidEcWaRef },
        { err: programErr, ref: kidProgramRef },
      ])
      return
    }
    setFormError('')
    const payload = {
      name: c.name.trim(),
      birth_date: c.dob,
      sex: c.sex as 'L' | 'P',
      experience: c.exp,
      previous_club: c.exp === 'club' ? c.club.trim() : null,
      gear: c.gear,
      health_condition: c.cond.trim() || null,
      allergy: c.allergy.trim() || null,
      injury: c.injury.trim() || null,
      emergency_same_as_account: kind === 'parent' ? c.ecSame : false,
      emergency_name: ecNeeded ? c.ecName.trim() : null,
      emergency_phone: ecNeeded ? c.ecWa.trim() : null,
      program_id: c.program,
      former_member: c.formerMember,
      former_level_id: c.formerMember ? c.formerLevelId : null,
    }
    try {
      if (c.id) {
        await updateAthlete.mutateAsync({ id: c.id, payload })
      } else {
        await addAthlete.mutateAsync(payload)
      }
      setTried(false)
      if (kind === 'self') {
        setCur(null)
        setStage('setuju')
        return
      }
      const back = returnTo
      setCur(null)
      setReturnTo(null)
      if (back) setStage(back)
    } catch (err) {
      setFormError(apiMessage(err, 'Data gagal disimpan. Coba lagi.'))
    }
  }

  const draftAthletes = me?.athletes.filter((a) => a.status === 'draft') ?? []
  const submittedAthletes = me?.athletes.filter((a) => a.status !== 'draft') ?? []

  async function submitSetuju(e: React.FormEvent) {
    e.preventDefault()
    if (!(consents.aturan && consents.risiko && consents.data)) {
      setTried(true)
      return
    }
    setTried(false)
    setStage('ringkas')
  }

  async function doSubmitAll() {
    if (me && !me.email_verified) {
      setTried(true)
      return
    }
    setFormError('')
    try {
      await submitRegistration.mutateAsync({
        rules: consents.aturan,
        risk: consents.risiko,
        data: consents.data,
        media: consents.media,
      })
      if (inviteOn && inviteEmail.trim()) {
        try {
          await sendInvitation.mutateAsync({ email: inviteEmail.trim() })
        } catch (err) {
          setFormError(apiMessage(err, 'Undangan gagal dikirim. Bisa dicoba lagi dari Profil anak › Keluarga & akses.'))
        }
      }
      setStage('status')
    } catch (err) {
      setFormError(apiMessage(err, 'Pengiriman gagal. Coba lagi.'))
    }
  }

  if (authLoading || (isAuthenticated && !bootstrapped)) {
    return (
      <div className="rg" style={{ display: 'grid', placeItems: 'center' }}>
        <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
      </div>
    )
  }

  return (
    <div className="rg">
      <TopBar
        stage={stage}
        kind={kind}
        draftChip={!['pilih', 'akun', 'status'].includes(stage)}
        rightSlot={
          stage === 'status' ? (
            <span style={{ color: '#4a4c4e' }}>
              <button type="button" className="rg-lnk" style={{ color: '#4a4c4e' }} onClick={() => navigate('/login')}>
                Keluar
              </button>
            </span>
          ) : (
            <span style={{ color: '#4a4c4e' }}>
              Sudah punya akun? <Link to="/login" style={{ fontWeight: 600, color: '#b53a22', textDecoration: 'underline' }}>Masuk</Link>
            </span>
          )
        }
      />
      <main className="rg-main">
        {stage === 'pilih' && (
          <PilihStep
            onPick={(k) => {
              setKind(k)
              persistDraft({ who: k })
              setStage('akun')
            }}
          />
        )}

        {stage === 'akun' && (
          <div style={{ maxWidth: 560, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span className="rg-mono" style={{ fontSize: 11, letterSpacing: '0.08em', color: '#6c6e70' }}>LANGKAH 1 · ±1 MENIT</span>
              <h1 className="rg-h1" style={{ fontSize: 34 }}>{kind === 'parent' ? 'Buat akun orang tua' : 'Buat akun atlet'}</h1>
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: '#6c6e70' }}>
                {kind === 'parent' ? 'Akun ini dipakai untuk mendaftarkan dan memantau semua anak.' : 'Akun ini dipakai untuk jadwal, progres, dan iuran kamu.'}
              </p>
            </div>

            {oauthMessage && (
              <div role="alert" style={{ background: '#fdece8', color: '#a2321d', borderRadius: 12, padding: '12px 14px', fontSize: 13 }}>
                {oauthMessage}
              </div>
            )}

            {via === 'manual' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => {
                    persistDraft({})
                    window.location.href = '/api/v1/auth/oauth/google?intent=register'
                  }}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 52, border: '1.5px solid #dcdddd', borderRadius: 14, background: '#ffffff', cursor: 'pointer', fontFamily: 'inherit', fontSize: 15, fontWeight: 600, color: '#1b1c1e' }}
                >
                  <GoogleMark /> Lanjut dengan Google
                </button>
                {kind === 'parent' && <span className="rg-hint" style={{ textAlign: 'center' }}>Gunakan akun Google milik orang tua/wali, bukan milik anak.</span>}
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 12, color: '#6c6e70' }}>
                  <span style={{ flex: 1, height: 1, background: '#dcdddd' }} />
                  atau isi manual
                  <span style={{ flex: 1, height: 1, background: '#dcdddd' }} />
                </div>
              </div>
            )}

            {via === 'google' && googleQuery.isLoading && (
              <div className="rg-card" style={{ textAlign: 'center' }}>Menghubungkan ke Google…</div>
            )}

            {via === 'google' && googleQuery.isError && (
              <div className="rg-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <p style={{ margin: 0, fontSize: 14, color: '#4a4c4e' }}>
                  {getRegistrationErrorMessage(googleQuery.error, 'Waktu pendaftaran dengan Google habis. Klik Lanjut dengan Google sekali lagi.')}
                </p>
                <button
                  type="button"
                  className="rg-btn"
                  style={{ background: '#1b1c1e', color: '#ffffff' }}
                  onClick={() => {
                    window.location.href = '/api/v1/auth/oauth/google?intent=register'
                  }}
                >
                  Lanjut dengan Google
                </button>
              </div>
            )}

            {(via === 'manual' || (via === 'google' && googleQuery.isSuccess)) && (
              <form
                onSubmit={via === 'google' ? submitAkunGoogle : submitAkunManual}
                noValidate
                style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
              >
                {formError && (
                  <div role="alert" style={{ background: '#fdece8', color: '#a2321d', borderRadius: 12, padding: '12px 14px', fontSize: 13 }}>
                    {formError}
                  </div>
                )}
                <div className="rg-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {via === 'google' && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, background: '#f4f4f4', borderRadius: 12, padding: 12 }}>
                      <span style={{ width: 44, height: 44, flex: 'none', borderRadius: '50%', background: '#2e9e6b', color: '#ffffff', display: 'grid', placeItems: 'center', fontSize: 14, fontWeight: 600 }}>
                        {initials(googleQuery.data?.name ?? '')}
                      </span>
                      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                        <span style={{ fontSize: 13, color: '#6c6e70' }}>Masuk dengan Google</span>
                        <span style={{ fontSize: 15, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>{googleQuery.data?.email}</span>
                      </span>
                    </div>
                  )}
                  <label className="rg-lbl" htmlFor="daftar-akun-nama">
                    Nama lengkap
                    <input
                      id="daftar-akun-nama"
                      ref={akunNameRef}
                      className="rg-fld"
                      type="text"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      aria-invalid={akunShown && !!nameErr}
                      aria-describedby={akunShown && nameErr ? 'daftar-akun-nama-error' : undefined}
                      style={{ borderColor: akunShown && nameErr ? '#c0402a' : '#dcdddd' }}
                    />
                    {via === 'google' && <span className="rg-hint">Diambil dari Google. Ubah kalau di Google tertulis nama panggilan.</span>}
                    <span id="daftar-akun-nama-error" className="rg-err" aria-live="polite">{akunShown ? nameErr : ''}</span>
                  </label>
                  {kind === 'parent' && (
                    <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
                      <legend style={{ fontSize: 13, fontWeight: 500, padding: 0, marginBottom: 8 }}>Hubungan dengan anak</legend>
                      <div role="radiogroup" style={{ display: 'flex', gap: 6 }}>
                        {(['Ayah', 'Ibu'] as Relation[]).map((r) => (
                          <button
                            key={r}
                            type="button"
                            role="radio"
                            aria-checked={relation === r}
                            onClick={() => setRelation(r)}
                            style={{
                              flex: 1, minHeight: 44, borderRadius: 12, border: `1.5px solid ${relation === r ? '#1b1c1e' : '#dcdddd'}`,
                              background: relation === r ? '#1b1c1e' : '#ffffff', color: relation === r ? '#ffffff' : '#1b1c1e',
                              cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, fontWeight: 600,
                            }}
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  )}
                  {kind === 'parent' && (
                    <div style={{ border: '1px solid #e2e3e3', borderRadius: 14, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10, background: '#fafafa' }}>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={inviteOn}
                        onClick={() => setInviteOn((v) => !v)}
                        style={{ display: 'flex', alignItems: 'center', gap: 10, border: 0, background: 'transparent', padding: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, fontWeight: 500, color: '#1b1c1e', textAlign: 'left' }}
                      >
                        <span style={{ width: 36, height: 22, flex: 'none', borderRadius: 999, padding: 3, boxSizing: 'border-box', background: inviteOn ? '#1f7d52' : '#c9cacb', display: 'flex', justifyContent: inviteOn ? 'flex-end' : 'flex-start' }}>
                          <span style={{ width: 16, height: 16, borderRadius: '50%', background: '#ffffff' }} />
                        </span>
                        Undang {relation === 'Ibu' ? 'ayah' : 'ibu'} untuk ikut memantau (opsional)
                      </button>
                      {inviteOn ? (
                        <label className="rg-lbl" htmlFor="daftar-akun-undang-email">
                          Email {relation === 'Ibu' ? 'ayah' : 'ibu'}
                          <input
                            id="daftar-akun-undang-email"
                            ref={inviteEmailRef}
                            className="rg-fld"
                            type="email"
                            value={inviteEmail}
                            onChange={(e) => setInviteEmail(e.target.value)}
                            placeholder="nama@email.com"
                            aria-invalid={akunShown && !!inviteErr}
                            aria-describedby={akunShown && inviteErr ? 'daftar-akun-undang-email-error' : undefined}
                            style={{ borderColor: akunShown && inviteErr ? '#c0402a' : '#dcdddd' }}
                          />
                          <span className="rg-hint">
                            Undangan dikirim setelah pendaftaran terkirim. {relation === 'Ibu' ? 'Ayah' : 'Ibu'} membuat akun sendiri dan punya hak yang sama dengan Anda.
                          </span>
                          <span id="daftar-akun-undang-email-error" className="rg-err" aria-live="polite">{akunShown ? inviteErr : ''}</span>
                        </label>
                      ) : (
                        <span className="rg-hint">Bisa juga nanti dari Profil anak › Keluarga &amp; akses.</span>
                      )}
                    </div>
                  )}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <label className="rg-lbl" htmlFor="rg-wa">Nomor handphone</label>
                    <input
                      id="rg-wa"
                      ref={akunPhoneRef}
                      className="rg-fld"
                      type="tel"
                      autoComplete="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="08xx xxxx xxxx"
                      aria-invalid={akunShown && !!phoneErr}
                      aria-describedby={akunShown && phoneErr ? 'daftar-akun-telp-error' : undefined}
                      style={{ borderColor: akunShown && phoneErr ? '#c0402a' : '#dcdddd' }}
                    />
                    <span className="rg-hint">
                      {via === 'google'
                        ? 'Google tidak memberikan nomor handphone, jadi isi di sini. Nomor ini dipakai admin dan coach untuk menghubungi soal sesi coba, jadwal, dan iuran.'
                        : 'Dipakai admin dan coach untuk menghubungi soal sesi coba, jadwal, dan iuran.'}
                    </span>
                    <span id="daftar-akun-telp-error" className="rg-err" aria-live="polite">{akunShown ? phoneErr : ''}</span>
                  </div>
                  {via === 'manual' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                      <label className="rg-lbl" htmlFor="daftar-akun-email">
                        Email
                        <input
                          id="daftar-akun-email"
                          ref={akunEmailRef}
                          className="rg-fld"
                          type="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="nama@email.com"
                          aria-invalid={akunShown && !!emailErr}
                          aria-describedby={akunShown && emailErr ? 'daftar-akun-email-error' : undefined}
                          style={{ borderColor: akunShown && emailErr ? '#c0402a' : '#dcdddd' }}
                        />
                        <span className="rg-hint">Kami kirim tautan verifikasi ke email ini.</span>
                        <span id="daftar-akun-email-error" className="rg-err" aria-live="polite">{akunShown ? emailErr : ''}</span>
                      </label>
                      <label className="rg-lbl" htmlFor="daftar-akun-sandi">
                        Kata sandi
                        <span style={{ position: 'relative', display: 'block' }}>
                          <input
                            id="daftar-akun-sandi"
                            ref={akunPwRef}
                            className="rg-fld"
                            type={showPw ? 'text' : 'password'}
                            autoComplete="new-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Minimal 8 karakter"
                            aria-invalid={akunShown && !!pwErr}
                            aria-describedby={akunShown && pwErr ? 'daftar-akun-sandi-error' : undefined}
                            style={{ paddingRight: 90, borderColor: akunShown && pwErr ? '#c0402a' : '#dcdddd' }}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPw((v) => !v)}
                            aria-label={showPw ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                            style={{ position: 'absolute', right: 5, top: 5, height: 36, padding: '0 12px', border: 0, borderRadius: 9, background: '#f4f4f4', cursor: 'pointer', fontFamily: 'inherit', fontSize: 12, fontWeight: 600, color: '#4a4c4e' }}
                          >
                            {showPw ? 'Sembunyi' : 'Lihat'}
                          </button>
                        </span>
                        <span id="daftar-akun-sandi-error" className="rg-err" aria-live="polite">{akunShown ? pwErr : ''}</span>
                      </label>
                    </div>
                  )}
                  {via === 'google' && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, fontSize: 13 }}>
                      <span>
                        <span className="rg-hint" style={{ display: 'block' }}>Email</span>
                        {googleQuery.data?.email}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: '#1f7d52', background: '#e8f4ed', borderRadius: 999, padding: '5px 10px' }}>
                        ✓ Terverifikasi oleh Google
                      </span>
                    </div>
                  )}
                </div>
                <button
                  type="submit"
                  className="rg-btn"
                  style={{ background: '#d8452a', color: '#ffffff' }}
                  disabled={createAccount.isPending || createGoogleAccount.isPending}
                >
                  {(createAccount.isPending || createGoogleAccount.isPending) && <Loader2 className="h-4 w-4 animate-spin" style={{ marginRight: 8 }} />}
                  Buat akun & lanjut
                </button>
                <button
                  type="button"
                  onClick={() => setStage('pilih')}
                  className="rg-lnk"
                  style={{ alignSelf: 'center', color: '#4a4c4e', fontWeight: 500 }}
                >
                  ← Ganti jenis pendaftaran
                </button>
              </form>
            )}
          </div>
        )}

        {stage === 'anak' && (
          <div style={{ maxWidth: 1240, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
            {me && !me.email_verified && (
              <div role="status" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px 16px', background: '#eaf1f7', color: '#2f5370', borderRadius: 14, padding: '12px 16px', fontSize: 13, lineHeight: 1.45 }}>
                <span style={{ flex: '1 1 320px' }}>
                  Tautan verifikasi sudah dikirim ke <b>{me.email}</b>. Kamu bisa verifikasi sambil tetap mengisi; pendaftaran baru bisa dikirim setelah email terverifikasi.
                </span>
                <button
                  type="button"
                  className="rg-lnk"
                  style={{ color: '#2f5370' }}
                  disabled={resendVerification.isPending}
                  onClick={() => resendVerification.mutate()}
                >
                  {resendVerification.isSuccess ? 'Terkirim ulang ✓' : 'Kirim ulang tautan'}
                </button>
              </div>
            )}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'flex-start' }}>
              <div style={{ flex: '999 1 600px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
                {cur ? (
                  <form onSubmit={saveKid} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <span className="rg-mono" style={{ fontSize: 11, letterSpacing: '0.08em', color: '#6c6e70' }}>
                        {kind === 'parent' ? (cur.id ? 'UBAH DATA ANAK' : `LANGKAH 2 · ANAK KE-${draftAthletes.length + submittedAthletes.length + 1}`) : 'LANGKAH 2 · DATA DIRI'}
                      </span>
                      <h1 className="rg-h1" style={{ fontSize: 34 }}>
                        {kind === 'parent' ? (cur.id ? `Ubah data ${cur.name.split(' ')[0] || 'anak'}` : me?.athletes.length ? 'Tambah anak lain' : 'Data anak') : 'Data diri atlet'}
                      </h1>
                    </div>
                    {formError && (
                      <div role="alert" style={{ background: '#fdece8', color: '#a2321d', borderRadius: 12, padding: '12px 14px', fontSize: 13 }}>{formError}</div>
                    )}

                    <section className="rg-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                      <h2 className="rg-h3">Data diri</h2>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <label className="rg-lbl" htmlFor="daftar-anak-nama">
                          Nama lengkap
                          <input
                            id="daftar-anak-nama"
                            ref={kidNameRef}
                            className="rg-fld"
                            type="text"
                            value={cur.name}
                            onChange={(e) => setCur({ ...c, name: e.target.value })}
                            placeholder="Sesuai akta lahir"
                            aria-invalid={kidTried && !!kidNameErr}
                            aria-describedby={kidTried && kidNameErr ? 'daftar-anak-nama-error' : undefined}
                            style={{ borderColor: kidTried && kidNameErr ? '#c0402a' : '#dcdddd' }}
                          />
                          <span id="daftar-anak-nama-error" className="rg-err" aria-live="polite">{kidTried ? kidNameErr : ''}</span>
                        </label>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                          <label className="rg-lbl" htmlFor="daftar-anak-dob" style={{ flex: '1 1 170px' }}>
                            Tanggal lahir
                            <input
                              id="daftar-anak-dob"
                              ref={kidDobRef}
                              className="rg-fld"
                              type="date"
                              value={cur.dob}
                              onChange={(e) => setCur({ ...c, dob: e.target.value })}
                              aria-invalid={kidTried && !!dobErr}
                              aria-describedby={kidTried && dobErr ? 'daftar-anak-dob-error' : undefined}
                              style={{ borderColor: kidTried && dobErr ? '#c0402a' : '#dcdddd' }}
                            />
                            <span id="daftar-anak-dob-error" className="rg-err" aria-live="polite">{kidTried ? dobErr : ''}</span>
                          </label>
                          <label className="rg-lbl" htmlFor="daftar-anak-sex" style={{ flex: '1 1 150px' }}>
                            Jenis kelamin
                            <select
                              id="daftar-anak-sex"
                              ref={kidSexRef}
                              className="rg-fld"
                              value={cur.sex}
                              onChange={(e) => setCur({ ...c, sex: e.target.value as 'L' | 'P' | '' })}
                              aria-invalid={kidTried && !!sexErr}
                              aria-describedby={kidTried && sexErr ? 'daftar-anak-sex-error' : undefined}
                              style={{ borderColor: kidTried && sexErr ? '#c0402a' : '#dcdddd' }}
                            >
                              <option value="">Pilih</option>
                              <option value="L">Laki-laki</option>
                              <option value="P">Perempuan</option>
                            </select>
                            <span id="daftar-anak-sex-error" className="rg-err" aria-live="polite">{kidTried ? sexErr : ''}</span>
                          </label>
                        </div>
                        {ca !== null && ca >= 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', fontSize: 13 }}>
                            <span style={{ background: '#f4f4f4', borderRadius: 999, padding: '6px 12px' }}>Usia <b>{ca} tahun</b></span>
                            <span style={{ background: '#1b1c1e', color: '#ffffff', borderRadius: 999, padding: '6px 12px' }}>Kategori {ageCategory(ca)}</span>
                            <span className="rg-hint">dihitung otomatis</span>
                          </div>
                        )}
                      </div>
                    </section>

                    <section className="rg-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <h2 className="rg-h3">Pengalaman inline skate</h2>
                      <div role="radiogroup" aria-label="Pengalaman" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {EXP_OPTIONS.map(([val, label]) => (
                          <label key={val} className="rg-opt" style={{ border: `1.5px solid ${cur.exp === val ? '#1b1c1e' : '#e2e3e3'}`, alignItems: 'center' }}>
                            <input type="radio" name="exp" checked={cur.exp === val} onChange={() => setCur({ ...c, exp: val })} style={{ width: 18, height: 18, margin: 0, accentColor: '#1b1c1e' }} />
                            {label}
                          </label>
                        ))}
                      </div>
                      {cur.exp === 'club' && (
                        <label className="rg-lbl" htmlFor="daftar-anak-klub">
                          Nama klub sebelumnya
                          <input
                            id="daftar-anak-klub"
                            ref={kidClubRef}
                            className="rg-fld"
                            type="text"
                            value={cur.club}
                            onChange={(e) => setCur({ ...c, club: e.target.value })}
                            aria-invalid={kidTried && !!clubErr}
                            aria-describedby={kidTried && clubErr ? 'daftar-anak-klub-error' : undefined}
                            style={{ borderColor: kidTried && clubErr ? '#c0402a' : '#dcdddd' }}
                          />
                          <span id="daftar-anak-klub-error" className="rg-err" aria-live="polite">{kidTried ? clubErr : ''}</span>
                        </label>
                      )}
                      <div style={{ borderTop: '1px solid #e2e3e3', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, cursor: 'pointer', minHeight: 32 }}>
                          <input
                            type="checkbox"
                            checked={cur.formerMember}
                            onChange={() => setCur({ ...c, formerMember: !c.formerMember, formerLevelId: c.formerMember ? '' : c.formerLevelId })}
                            style={{ width: 18, height: 18, accentColor: '#1b1c1e' }}
                          />
                          Sudah member ALLSTAR
                        </label>
                        {cur.formerMember && (
                          <label className="rg-lbl" htmlFor="daftar-anak-former-level">
                            Level terakhir
                            <select
                              id="daftar-anak-former-level"
                              ref={kidFormerLevelRef}
                              className="rg-fld"
                              value={cur.formerLevelId}
                              onChange={(e) => setCur({ ...c, formerLevelId: e.target.value })}
                              aria-invalid={kidTried && !!formerLevelErr}
                              aria-describedby={kidTried && formerLevelErr ? 'daftar-anak-former-level-error' : undefined}
                              style={{ borderColor: kidTried && formerLevelErr ? '#c0402a' : '#dcdddd' }}
                            >
                              <option value="">Pilih level</option>
                              {(levelsQuery.data ?? []).map((l) => (
                                <option key={l.id} value={l.id}>{l.name}</option>
                              ))}
                            </select>
                            <span className="rg-hint">Coach tetap menilai ulang di sesi coba.</span>
                            <span id="daftar-anak-former-level-error" className="rg-err" aria-live="polite">{kidTried ? formerLevelErr : ''}</span>
                          </label>
                        )}
                      </div>
                    </section>

                    <section className="rg-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <h2 className="rg-h3">Perlengkapan</h2>
                      <div role="radiogroup" aria-label="Perlengkapan" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {GEAR_OPTIONS.map(([val, label, hint]) => (
                          <label key={val} className="rg-opt" style={{ flex: '1 1 200px', border: `1.5px solid ${cur.gear === val ? '#1b1c1e' : '#e2e3e3'}` }}>
                            <input type="radio" name="gear" checked={cur.gear === val} onChange={() => setCur({ ...c, gear: val })} style={{ width: 18, height: 18, margin: '1px 0 0', accentColor: '#1b1c1e' }} />
                            <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                              <span style={{ fontWeight: 600 }}>{label}</span>
                              <span className="rg-hint">{hint}</span>
                            </span>
                          </label>
                        ))}
                      </div>
                      <span className="rg-hint">Wajib saat latihan: sepatu inline skate, helm, pelindung lutut, siku, dan pergelangan tangan.</span>
                    </section>

                    <section className="rg-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
                        <h2 className="rg-h3">Kesehatan</h2>
                        <span className="rg-hint">Hanya dilihat coach dan admin</span>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                        <label className="rg-lbl" style={{ flex: '1 1 240px' }}>
                          Kondisi khusus <span className="rg-hint">contoh: asma, epilepsi. Kosongkan jika tidak ada.</span>
                          <textarea className="rg-fld" value={cur.cond} onChange={(e) => setCur({ ...c, cond: e.target.value })} />
                        </label>
                        <label className="rg-lbl" style={{ flex: '1 1 240px' }}>
                          Alergi <span className="rg-hint">makanan, obat, atau lainnya.</span>
                          <textarea className="rg-fld" value={cur.allergy} onChange={(e) => setCur({ ...c, allergy: e.target.value })} />
                        </label>
                      </div>
                      <label className="rg-lbl">
                        Cedera yang pernah dialami <span className="rg-hint">contoh: patah tulang lengan kiri, 2024.</span>
                        <textarea className="rg-fld" value={cur.injury} onChange={(e) => setCur({ ...c, injury: e.target.value })} />
                      </label>
                      <div style={{ borderTop: '1px solid #efefef', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <span style={{ fontSize: 13, fontWeight: 600 }}>Kontak darurat</span>
                        {kind === 'parent' && (
                          <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, cursor: 'pointer', minHeight: 32 }}>
                            <input type="checkbox" checked={cur.ecSame} onChange={() => setCur({ ...c, ecSame: !c.ecSame })} style={{ width: 18, height: 18, accentColor: '#1b1c1e' }} />
                            Sama dengan akun ({name} · {phone})
                          </label>
                        )}
                        {ecNeeded && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                            <label className="rg-lbl" htmlFor="daftar-anak-ecnama" style={{ flex: '1 1 220px' }}>
                              Nama kontak darurat
                              <input
                                id="daftar-anak-ecnama"
                                ref={kidEcNameRef}
                                className="rg-fld"
                                type="text"
                                value={cur.ecName}
                                onChange={(e) => setCur({ ...c, ecName: e.target.value })}
                                aria-invalid={kidTried && !!ecNameErr}
                                aria-describedby={kidTried && ecNameErr ? 'daftar-anak-ecnama-error' : undefined}
                                style={{ borderColor: kidTried && ecNameErr ? '#c0402a' : '#dcdddd' }}
                              />
                              <span id="daftar-anak-ecnama-error" className="rg-err" aria-live="polite">{kidTried ? ecNameErr : ''}</span>
                            </label>
                            <label className="rg-lbl" htmlFor="daftar-anak-ectelp" style={{ flex: '1 1 200px' }}>
                              Nomor telepon
                              <input
                                id="daftar-anak-ectelp"
                                ref={kidEcWaRef}
                                className="rg-fld"
                                type="tel"
                                value={cur.ecWa}
                                onChange={(e) => setCur({ ...c, ecWa: e.target.value })}
                                placeholder="08xx"
                                aria-invalid={kidTried && !!ecWaErr}
                                aria-describedby={kidTried && ecWaErr ? 'daftar-anak-ectelp-error' : undefined}
                                style={{ borderColor: kidTried && ecWaErr ? '#c0402a' : '#dcdddd' }}
                              />
                              <span id="daftar-anak-ectelp-error" className="rg-err" aria-live="polite">{kidTried ? ecWaErr : ''}</span>
                            </label>
                          </div>
                        )}
                      </div>
                    </section>

                    <section className="rg-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <h2 className="rg-h3">Minat program</h2>
                      <div
                        ref={kidProgramRef}
                        role="radiogroup"
                        aria-label="Program"
                        tabIndex={-1}
                        aria-invalid={kidTried && !!programErr}
                        aria-describedby={kidTried && programErr ? 'daftar-anak-program-error' : undefined}
                        style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))', gap: 8 }}
                      >
                        {(programsQuery.data ?? []).map((p) => (
                          <label key={p.id} className="rg-opt" style={{ border: `1.5px solid ${cur.program === p.id ? '#1b1c1e' : '#e2e3e3'}` }}>
                            <input type="radio" name="prog" checked={cur.program === p.id} onChange={() => setCur({ ...c, program: p.id })} style={{ width: 18, height: 18, margin: '1px 0 0', accentColor: '#1b1c1e' }} />
                            <span style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                              <span style={{ fontWeight: 600 }}>{p.name}</span>
                              <span className="rg-hint">{p.schedule}</span>
                            </span>
                          </label>
                        ))}
                      </div>
                      <span id="daftar-anak-program-error" className="rg-err" aria-live="polite">{kidTried ? programErr : ''}</span>
                      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', background: '#f4f4f4', borderRadius: 12, padding: '12px 14px', fontSize: 13, lineHeight: 1.5, color: '#4a4c4e' }}>
                        <span>
                          <b style={{ color: '#1b1c1e' }}>Level tidak perlu dipilih.</b> Coach menentukan level awal (Swift, Canopus, atau Sirius) setelah sesi coba, supaya {kind === 'parent' ? 'anak' : 'kamu'} tidak masuk kelas yang terlalu tinggi atau terlalu rendah.
                        </span>
                      </div>
                    </section>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'flex-end' }}>
                      {kind === 'parent' && me && me.athletes.length > 0 && (
                        <button
                          type="button"
                          className="rg-btn2"
                          style={{ minHeight: 50 }}
                          onClick={() => {
                            const back = returnTo
                            setCur(null)
                            setReturnTo(null)
                            setTried(false)
                            if (back) setStage(back)
                          }}
                        >
                          Batal
                        </button>
                      )}
                      <button type="submit" className="rg-btn" style={{ background: '#1b1c1e', color: '#ffffff' }} disabled={addAthlete.isPending || updateAthlete.isPending}>
                        {(addAthlete.isPending || updateAthlete.isPending) && <Loader2 className="h-4 w-4 animate-spin" style={{ marginRight: 8 }} />}
                        {kind === 'parent' ? (cur.id ? 'Simpan perubahan' : 'Simpan data anak') : 'Simpan & lanjut'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="rg-card" role="status" style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: 28 }}>
                    <span style={{ width: 52, height: 52, borderRadius: '50%', background: '#e8f4ed', display: 'grid', placeItems: 'center' }}>✓</span>
                    <h1 className="rg-h1" style={{ fontSize: 30 }}>
                      {me && me.athletes.length ? `Data ${me.athletes.map((a) => a.name.split(' ')[0]).join(', ')} tersimpan` : 'Tersimpan'}
                    </h1>
                    <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: '#4a4c4e' }}>
                      Ada kakak atau adik yang ikut berlatih? Tambahkan sekarang: data orang tua tidak perlu diisi ulang.
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                      {kind === 'parent' && (
                        <button type="button" className="rg-btn" style={{ background: '#ffffff', color: '#1b1c1e', border: '1.5px solid #1b1c1e' }} onClick={() => setCur(blankKid())}>
                          + Tambah anak lain
                        </button>
                      )}
                      <button type="button" className="rg-btn" style={{ background: '#d8452a', color: '#ffffff' }} onClick={() => setStage('setuju')}>
                        Lanjut ke persetujuan →
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <aside aria-label="Daftar anak" style={{ flex: '1 1 300px', minWidth: 0, background: '#f4f4f4', border: '1px solid #e2e3e3', borderRadius: 20, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <h2 className="rg-h3">{kind === 'parent' ? 'Anak yang didaftarkan' : 'Atlet'}</h2>
                  <span className="rg-mono" style={{ fontSize: 11, color: '#6c6e70' }}>{me?.athletes.length ?? 0}</span>
                </div>
                {(me?.athletes ?? []).map((a) => (
                  <div key={a.id} style={{ background: '#ffffff', borderRadius: 14, padding: 12, display: 'flex', alignItems: 'center', gap: 12, border: `1.5px solid ${cur?.id === a.id ? '#d8452a' : 'transparent'}` }}>
                    <span style={{ width: 40, height: 40, flex: 'none', borderRadius: '50%', background: '#1b1c1e', color: '#ffffff', display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 600 }}>{initials(a.name)}</span>
                    <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <span style={{ fontSize: 14, fontWeight: 600 }}>{a.name}</span>
                      <span style={{ fontSize: 12, color: '#6c6e70' }}>{athleteMeta(a)}</span>
                    </span>
                    {a.status === 'draft' && (
                      <>
                        <button type="button" className="rg-lnk" style={{ color: '#4a4c4e', fontWeight: 500 }} onClick={() => { setCur(fromServer(a)); setTried(false) }}>Ubah</button>
                        <button
                          type="button"
                          className="rg-lnk"
                          style={{ fontWeight: 500 }}
                          onClick={async () => {
                            await deleteAthlete.mutateAsync(a.id)
                            if (cur?.id === a.id) setCur(null)
                          }}
                        >
                          Hapus
                        </button>
                      </>
                    )}
                  </div>
                ))}
                {!me?.athletes.length && <p style={{ margin: 0, fontSize: 13, color: '#6c6e70', lineHeight: 1.5 }}>Belum ada. Data yang disimpan muncul di sini.</p>}
                <div style={{ borderTop: '1px solid #e2e3e3', paddingTop: 10, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 12px', fontSize: 12 }}>
                  <span style={{ color: '#6c6e70' }}>Akun</span><span>{me?.name ?? name}</span>
                  <span style={{ color: '#6c6e70' }}>Handphone</span><span className="rg-mono">{me?.phone ?? phone}</span>
                </div>
              </aside>
            </div>
          </div>
        )}

        {stage === 'setuju' && (
          <SetujuStep
            kind={kind}
            consents={consents}
            setConsents={setConsents}
            tried={tried}
            onBack={() => setStage('anak')}
            onSubmit={submitSetuju}
            names={(me?.athletes ?? draftAthletes).map((a) => a.name.split(' ')[0])}
          />
        )}

        {stage === 'ringkas' && me && (
          <RingkasStep
            me={me}
            kind={kind}
            consents={consents}
            tried={tried}
            formError={formError}
            submitting={submitRegistration.isPending}
            inviteOn={inviteOn}
            inviteEmail={inviteEmail}
            onEditAkun={() => setStage('akun')}
            onEditKid={(a) => { setCur(fromServer(a)); setReturnTo('ringkas'); setStage('anak') }}
            onAddKid={() => { setCur(blankKid()); setReturnTo('ringkas'); setStage('anak') }}
            onBack={() => setStage('setuju')}
            onResend={() => resendVerification.mutate()}
            resent={resendVerification.isSuccess}
            onMarkChecked={() => void meQuery.refetch()}
            onSubmit={doSubmitAll}
          />
        )}

        {stage === 'status' && me && <StatusStep me={me} kind={kind} onAddKid={() => { setCur(blankKid()); setStage('anak') }} />}
      </main>
    </div>
  )
}

function apiMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const body = err.response?.data as ApiErrorBody | undefined
    return body?.error?.message ?? fallback
  }
  return fallback
}

function getRegistrationErrorMessage(err: unknown, fallback: string): string {
  return apiMessage(err, fallback)
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

function SetujuStep({
  kind,
  consents,
  setConsents,
  tried,
  onBack,
  onSubmit,
  names,
}: {
  kind: Kind
  consents: { aturan: boolean; risiko: boolean; data: boolean; media: boolean }
  setConsents: (f: (c: typeof consents) => typeof consents) => void
  tried: boolean
  onBack: () => void
  onSubmit: (e: React.FormEvent) => void
  names: string[]
}) {
  const kidWord = kind === 'parent' ? 'anak' : 'saya'
  const faceWord = kind === 'parent' ? 'anak' : 'kamu'
  const CONS: Array<{ key: 'aturan' | 'risiko' | 'data'; title: string; text: string; link: string; href: string }> = [
    { key: 'aturan', title: 'Ketentuan Layanan & aturan klub', text: 'Mematuhi jadwal, tata tertib latihan, kewajiban iuran bulanan, dan wajib memakai helm serta pelindung.', link: 'Baca Ketentuan Layanan', href: 'https://allstarinlineskate.com/terms-of-service' },
    { key: 'risiko', title: 'Pernyataan risiko cedera', text: 'Inline skate adalah olahraga dengan risiko jatuh dan cedera. Klub menerapkan prosedur keselamatan, namun risiko tidak bisa dihilangkan sepenuhnya.', link: 'Baca bagian keselamatan', href: 'https://allstarinlineskate.com/terms-of-service#s5' },
    {
      key: 'data',
      title: kind === 'parent' ? 'Izin pengelolaan data anak' : 'Izin pengelolaan data pribadi',
      text: (kind === 'parent' ? 'Sebagai orang tua/wali, saya mengizinkan Allstar mengelola data anak ' : 'Saya mengizinkan Allstar mengelola data saya ') + '(identitas, kesehatan, progres latihan) untuk keperluan latihan dan administrasi, sesuai UU Pelindungan Data Pribadi.',
      link: 'Baca Kebijakan Privasi', href: 'https://allstarinlineskate.com/privacy-policy#s5',
    },
  ]
  const names2 = names.length <= 1 ? names[0] ?? '—' : names.slice(0, -1).join(', ') + ' dan ' + names[names.length - 1]
  const missing = tried && !(consents.aturan && consents.risiko && consents.data)
  const missingAlertRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (missing) missingAlertRef.current?.focus()
  }, [missing])
  return (
    <form onSubmit={onSubmit} noValidate style={{ maxWidth: 720, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span className="rg-mono" style={{ fontSize: 11, letterSpacing: '0.08em', color: '#6c6e70' }}>LANGKAH 3 · SEKALI UNTUK SEMUA {kind === 'parent' ? 'ANAK' : 'ATLET'}</span>
        <h1 className="rg-h1" style={{ fontSize: 34 }}>Persetujuan</h1>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: '#6c6e70' }}>Berlaku untuk {names2}.</p>
      </div>
      {missing && (
        <div ref={missingAlertRef} role="alert" tabIndex={-1} style={{ background: '#fdece8', color: '#a2321d', borderRadius: 12, padding: '12px 14px', fontSize: 13 }}>
          Centang ketiga persetujuan wajib untuk melanjutkan.
        </div>
      )}
      <div className="rg-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <h2 className="rg-h3">Wajib</h2>
          <button type="button" className="rg-lnk" onClick={() => setConsents((c) => ({ ...c, aturan: true, risiko: true, data: true }))}>Setujui ketiganya</button>
        </div>
        {CONS.map((cn) => {
          const on = consents[cn.key]
          const miss = tried && !on
          return (
            <label key={cn.key} className="rg-opt" style={{ border: `1.5px solid ${on ? '#1b1c1e' : miss ? '#c0402a' : '#e2e3e3'}`, background: miss ? '#fdf6f4' : '#ffffff' }}>
              <input type="checkbox" checked={on} onChange={() => setConsents((c) => ({ ...c, [cn.key]: !c[cn.key] }))} style={{ width: 18, height: 18, margin: '1px 0 0', accentColor: '#1b1c1e' }} />
              <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontWeight: 600 }}>{cn.title}</span>
                <span className="rg-hint">{cn.text}</span>
                <a href={cn.href} target="_blank" rel="noreferrer" style={{ fontSize: 12, fontWeight: 600, color: '#b53a22' }}>{cn.link}</a>
              </span>
            </label>
          )
        })}
      </div>
      <div className="rg-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 className="rg-h3">Tidak wajib</h2>
        <label className="rg-opt" style={{ border: `1.5px solid ${consents.media ? '#1b1c1e' : '#e2e3e3'}` }}>
          <input type="checkbox" checked={consents.media} onChange={() => setConsents((c) => ({ ...c, media: !c.media }))} style={{ width: 18, height: 18, margin: '1px 0 0', accentColor: '#1b1c1e' }} />
          <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontWeight: 600 }}>Izin publikasi foto &amp; video</span>
            <span className="rg-hint">
              Foto dan video {kidWord} saat latihan atau lomba boleh dipakai di Instagram dan materi promosi Allstar. Tanpa izin ini, wajah {faceWord} akan disamarkan atau tidak dipakai. Bisa diubah kapan saja di akun.
            </span>
          </span>
        </label>
      </div>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'space-between' }}>
        <button type="button" onClick={onBack} className="rg-btn2" style={{ minHeight: 50 }}>← Kembali</button>
        <button type="submit" className="rg-btn" style={{ background: '#d8452a', color: '#ffffff' }}>Lihat ringkasan →</button>
      </div>
    </form>
  )
}

function RingkasStep({
  me,
  kind,
  consents,
  tried,
  formError,
  submitting,
  inviteOn,
  inviteEmail,
  onEditAkun,
  onEditKid,
  onAddKid,
  onBack,
  onResend,
  resent,
  onMarkChecked,
  onSubmit,
}: {
  me: NonNullable<ReturnType<typeof useRegistrationMe>['data']>
  kind: Kind
  consents: { aturan: boolean; risiko: boolean; data: boolean; media: boolean }
  tried: boolean
  formError: string
  submitting: boolean
  inviteOn: boolean
  inviteEmail: string
  onEditAkun: () => void
  onEditKid: (a: AthleteOut) => void
  onAddKid: () => void
  onBack: () => void
  onResend: () => void
  resent: boolean
  onMarkChecked: () => void
  onSubmit: () => void
}) {
  const draftAthletes = me.athletes.filter((a) => a.status === 'draft')
  const needVerify = !me.email_verified
  const blockedAlertRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (tried && needVerify) blockedAlertRef.current?.focus()
  }, [tried, needVerify])
  return (
    <div style={{ maxWidth: 1040, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span className="rg-mono" style={{ fontSize: 11, letterSpacing: '0.08em', color: '#6c6e70' }}>LANGKAH 4 · PERIKSA SEBELUM DIKIRIM</span>
        <h1 className="rg-h1" style={{ fontSize: 34 }}>Ringkasan pendaftaran</h1>
      </div>
      {needVerify && (
        <div role="alert" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px 16px', background: '#fdf3e2', color: '#7a5a12', borderRadius: 14, padding: '12px 16px', fontSize: 13, lineHeight: 1.45 }}>
          <span style={{ flex: '1 1 320px' }}><b>Email belum terverifikasi.</b> Buka tautan yang kami kirim ke {me.email}, lalu klik &quot;Sudah verifikasi&quot;.</span>
          <button type="button" className="rg-btn2" style={{ minHeight: 38, fontSize: 13 }} onClick={onMarkChecked}>Sudah verifikasi</button>
          <button type="button" className="rg-lnk" style={{ color: '#7a5a12' }} onClick={onResend}>{resent ? 'Terkirim ulang ✓' : 'Kirim ulang tautan'}</button>
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
        <div style={{ flex: '999 1 560px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <section className="rg-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <h2 className="rg-h3">{kind === 'parent' ? 'Orang tua / wali' : 'Akun atlet'}</h2>
              <button type="button" className="rg-lnk" style={{ color: '#4a4c4e', fontWeight: 500 }} onClick={onEditAkun}>Ubah</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '8px 16px', fontSize: 13 }}>
              <span><span className="rg-hint" style={{ display: 'block' }}>Nama</span>{me.name}{kind === 'parent' ? ` (${me.relation})` : ''}</span>
              <span><span className="rg-hint" style={{ display: 'block' }}>Handphone</span><span className="rg-mono">{me.phone}</span></span>
              <span><span className="rg-hint" style={{ display: 'block' }}>Email</span>{me.email} <span style={{ color: me.email_verified ? '#1f7d52' : '#96731a', fontSize: 12 }}>· {me.email_verified ? 'terverifikasi' : 'belum diverifikasi'}</span></span>
              {inviteOn && inviteEmail.trim() && (
                <span><span className="rg-hint" style={{ display: 'block' }}>Orang tua kedua</span>{inviteEmail.trim()} · undangan dikirim setelah pendaftaran</span>
              )}
            </div>
          </section>
          {me.athletes.map((a) => (
            <section key={a.id} className="rg-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ width: 44, height: 44, flex: 'none', borderRadius: '50%', background: '#1b1c1e', color: '#ffffff', display: 'grid', placeItems: 'center', fontSize: 14, fontWeight: 600 }}>{initials(a.name)}</span>
                <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={{ fontSize: 16, fontWeight: 600 }}>{a.name}</span>
                  <span style={{ fontSize: 12, color: '#6c6e70' }}>{athleteMeta(a)}{a.reg_no ? ` · ${a.reg_no}` : ''}</span>
                </span>
                {a.status === 'draft' && <button type="button" className="rg-lnk" style={{ color: '#4a4c4e', fontWeight: 500 }} onClick={() => onEditKid(a)}>Ubah</button>}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px 16px', fontSize: 13, lineHeight: 1.45 }}>
                <span><span className="rg-hint" style={{ display: 'block' }}>Program</span><b>{a.program_name}</b></span>
                <span><span className="rg-hint" style={{ display: 'block' }}>Pengalaman</span>{expLabel(a.experience)}{a.experience === 'club' ? ` · ${a.previous_club}` : ''}</span>
                <span><span className="rg-hint" style={{ display: 'block' }}>Perlengkapan</span>{gearLabel(a.gear)}</span>
                <span><span className="rg-hint" style={{ display: 'block' }}>Kesehatan</span>{[a.health_condition, a.allergy && `Alergi ${a.allergy.toLowerCase()}`, a.injury && `Cedera: ${a.injury}`].filter(Boolean).join(' · ') || 'Tidak ada catatan'}</span>
                <span><span className="rg-hint" style={{ display: 'block' }}>Kontak darurat</span>{a.emergency_same_as_account ? `${me.name} · ${me.phone}` : `${a.emergency_name} · ${a.emergency_phone}`}</span>
                <span><span className="rg-hint" style={{ display: 'block' }}>Level</span>{a.former_member ? `Member lama · level terakhir ${a.former_level?.name ?? '—'}` : 'Ditentukan coach setelah sesi coba'}</span>
              </div>
            </section>
          ))}
          {kind === 'parent' && (
            <button type="button" className="rg-btn2" style={{ alignSelf: 'flex-start' }} onClick={onAddKid}>+ Tambah anak lain</button>
          )}
        </div>
        <aside style={{ flex: '1 1 300px', minWidth: 0, background: '#1b1c1e', color: '#ffffff', borderRadius: 20, padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 className="rg-h3" style={{ color: '#ffffff' }}>Siap dikirim</h2>
          {me.athletes.map((a) => (
            <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 13, color: '#dcdddd' }}>
              <span>{a.name.split(' ')[0]}{a.status !== 'draft' ? ' (sudah dikirim)' : ''}</span>
              <span style={{ textAlign: 'right' }}>{a.program_name}</span>
            </div>
          ))}
          <div style={{ fontSize: 12, fontWeight: 600, color: '#dcdddd' }}>Biaya pendaftaran: Gratis</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: '#b9babb' }}>
            <span>Persetujuan: aturan klub, risiko cedera, data pribadi ✓</span>
            <span>Publikasi foto/video: {consents.media ? 'diizinkan' : 'tidak diizinkan'}</span>
          </div>
          {formError && <div role="alert" style={{ background: '#fdece8', color: '#a2321d', borderRadius: 10, padding: '10px 12px', fontSize: 12 }}>{formError}</div>}
          {tried && needVerify && (
            <div ref={blockedAlertRef} role="alert" tabIndex={-1} style={{ background: '#fdece8', color: '#a2321d', borderRadius: 10, padding: '10px 12px', fontSize: 12 }}>
              Verifikasi email dulu sebelum mengirim.
            </div>
          )}
          <button type="button" className="rg-btn" style={{ background: '#d8452a', color: '#ffffff' }} disabled={submitting || !draftAthletes.length} onClick={onSubmit}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" style={{ marginRight: 8 }} />}
            {draftAthletes.length > 1 ? `Kirim pendaftaran ${draftAthletes.length} ${kind === 'parent' ? 'anak' : 'atlet'}` : 'Kirim pendaftaran'}
          </button>
          <button type="button" className="rg-lnk" style={{ color: '#dcdddd', fontWeight: 500, alignSelf: 'center' }} onClick={onBack}>← Kembali ke persetujuan</button>
        </aside>
      </div>
    </div>
  )
}

function expLabel(e: Experience): string {
  return { none: 'Belum pernah main', self_taught: 'Pernah main sendiri', club: 'Pernah ikut klub' }[e]
}
function gearLabel(g: Gear): string {
  return { complete: 'Sudah punya semua', skates_only: 'Baru punya sepatu', advice: 'Butuh saran' }[g]
}

const STATUS_PILL: Record<string, [string, string, string]> = {
  pending: ['Menunggu konfirmasi', '#fdf3e2', '#7a5a12'],
  trial: ['Sesi coba dijadwalkan', '#eaf1f7', '#2f5370'],
  accepted: ['Diterima · siap latihan', '#e8f4ed', '#1f6b47'],
  active: ['Sudah mulai latihan', '#1b1c1e', '#ffffff'],
  declined: ['Belum bisa diterima', '#fdece8', '#a2321d'],
}
const STATUS_RANK: Record<string, number> = { pending: 1, trial: 2, accepted: 3, active: 4, declined: 1 }
const STATUS_BODY: Record<string, string> = {
  pending: 'Terkirim. Admin akan meninjau data ini dan mengabari lewat email.',
  trial: 'Sesi coba sudah dijadwalkan. Detailnya di bawah dan juga sudah dikirim ke email Anda.',
  accepted: 'Diterima. Admin akan mengabari lewat email soal latihan pertama.',
  active: 'Sudah mulai latihan. Jadwal dan progres bisa dipantau dari akun.',
  declined: 'Admin akan menghubungi untuk menjelaskan dan memberi pilihan lain.',
}

/** Headline + body kotak status (board 2.2). Hanya Tahap B yang PUBLISH
 * laporan ke `a.report` (lihat `parent_report_out()` backend —
 * `report_published_at` TIDAK PERNAH diisi oleh tolak Tahap A), jadi
 * `a.report` yang menentukan apakah kita pakai teks desain Tahap B
 * ("Diterima · level awal …" / "Perlu dibicarakan") atau teks lama
 * (pending/trial/active/Tahap-A declined) yang tidak berubah. */
function statusHeadlineBody(a: AthleteOut): { headline: string | null; body: string } {
  if (a.report) {
    const nm = a.name.split(' ')[0]
    if (a.report.result === 'diterima') {
      return {
        headline: `Diterima · level awal ${a.report.level ?? '—'}`,
        body: `Selamat, ${nm} diterima di Allstar. Datang di latihan pertama sesuai jadwal di bawah.`,
      }
    }
    return {
      headline: 'Perlu dibicarakan',
      body: 'Admin akan menghubungi lewat telepon untuk menjelaskan dan memberi pilihan program lain.',
    }
  }
  return { headline: null, body: STATUS_BODY[a.status] ?? STATUS_BODY.pending }
}

function StatusStep({ me, kind, onAddKid }: { me: NonNullable<ReturnType<typeof useRegistrationMe>['data']>; kind: Kind; onAddKid: () => void }) {
  const sentAthletes = me.athletes.filter((a) => a.status !== 'draft')
  const draftAthletes = me.athletes.filter((a) => a.status === 'draft')
  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span className="rg-mono" style={{ fontSize: 11, letterSpacing: '0.08em', color: '#6c6e70' }}>
            AKUN {kind === 'parent' ? `ORANG TUA · ${me.relation?.toUpperCase()}` : 'ATLET'}
          </span>
          <h1 className="rg-h1" style={{ fontSize: 34 }}>Halo, {kind === 'parent' ? `${me.relation} ${me.name.split(' ')[0]}` : me.name.split(' ')[0]}</h1>
        </div>
        {kind === 'parent' && (
          <div style={{ display: 'flex', gap: 8 }}>
            <Link to="/profil-anak" className="rg-btn2">Profil anak</Link>
            <button type="button" className="rg-btn2" onClick={onAddKid}>+ Daftarkan anak lain</button>
          </div>
        )}
        {kind === 'self' && (
          <div style={{ display: 'flex', gap: 8 }}>
            <Link to="/profil-anak" className="rg-btn2">Profil saya</Link>
          </div>
        )}
      </div>
      {sentAthletes.map((a) => {
        const pill = STATUS_PILL[a.status] ?? STATUS_PILL.pending
        const rank = STATUS_RANK[a.status] ?? 1
        const labels = ['Terkirim', 'Sesi coba', 'Diterima', 'Mulai latihan']
        const { headline, body } = statusHeadlineBody(a)
        return (
          <section key={a.id} className="rg-card" style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: 20 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
              <span style={{ width: 48, height: 48, flex: 'none', borderRadius: '50%', background: '#1b1c1e', color: '#ffffff', display: 'grid', placeItems: 'center', fontSize: 15, fontWeight: 600 }}>{initials(a.name)}</span>
              <span style={{ flex: '1 1 200px', display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontSize: 18, fontWeight: 600 }}>{a.name}</span>
                <span style={{ fontSize: 12, color: '#6c6e70' }}>{athleteMeta(a)}</span>
              </span>
              <span className="rg-mono" style={{ fontSize: 11, color: '#6c6e70' }}>{a.reg_no}</span>
              <span style={{ fontSize: 12, fontWeight: 600, padding: '6px 10px', borderRadius: 999, background: pill[1], color: pill[2] }}>{pill[0]}</span>
            </div>
            <ol aria-label="Tahap pendaftaran" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6 }}>
              {labels.map((label, i) => (
                <li key={label} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ height: 4, borderRadius: 999, background: i < rank ? (a.status === 'declined' ? '#c0402a' : '#2e9e6b') : '#dcdddd' }} />
                  <span style={{ fontSize: 12, color: i < rank ? '#1b1c1e' : '#6c6e70', fontWeight: i === rank - 1 ? 600 : 400 }}>{label}</span>
                </li>
              ))}
            </ol>
            <div style={{ background: '#f4f4f4', borderRadius: 14, padding: '14px 16px', fontSize: 14, lineHeight: 1.5, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {headline && <span style={{ fontWeight: 600, color: '#1b1c1e' }}>{headline}</span>}
              <span style={{ color: '#4a4c4e' }}>{body}</span>
            </div>
            {a.status === 'trial' && a.trial && (
              <div style={{ background: '#eaf1f7', borderRadius: 14, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#2f5370' }}>Sesi coba</span>
                <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 16px', margin: 0, fontSize: 13 }}>
                  <dt style={{ color: '#4a4c4e' }}>Waktu</dt><dd style={{ margin: 0 }}>{dateLong(a.trial.date)} · {timeRange(a.trial.start, a.trial.end)}</dd>
                  <dt style={{ color: '#4a4c4e' }}>Tempat</dt><dd style={{ margin: 0 }}>{a.trial.venue ?? 'Diinfokan admin'}</dd>
                  <dt style={{ color: '#4a4c4e' }}>Perlengkapan</dt><dd style={{ margin: 0 }}>Sepatu inline skate, helm, pelindung lutut, siku, dan pergelangan tangan</dd>
                </dl>
              </div>
            )}
            {/* Kontrak Kelas+Anggota §1: Diterima Tahap B kini langsung
                `active`; `accepted` tetap ditangani untuk data lama. */}
            {(a.status === 'accepted' || a.status === 'active') && a.report && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-start' }}>
                <dl style={{ flex: '1 1 280px', margin: 0, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 14px', fontSize: 13 }}>
                  <dt style={{ color: '#6c6e70' }}>Level awal</dt><dd style={{ margin: 0, fontWeight: 600 }}>{a.report.level ?? '—'}</dd>
                  <dt style={{ color: '#6c6e70' }}>Program</dt><dd style={{ margin: 0 }}>{a.report.program ?? a.program_name}</dd>
                  <dt style={{ color: '#6c6e70' }}>Latihan pertama</dt><dd style={{ margin: 0 }}>{formatFirstSession(a.report.first_session)}</dd>
                  <dt style={{ color: '#6c6e70' }}>Yang dibawa</dt><dd style={{ margin: 0 }}>Sepatu inline skate, helm, pelindung lutut, siku, dan pergelangan tangan</dd>
                  <dt style={{ color: '#6c6e70' }}>Iuran bulanan</dt><dd style={{ margin: 0 }}>Mulai berlaku di bulan pertama latihan. Status iuran bisa dilihat di akun setelah latihan dimulai.</dd>
                </dl>
                <div style={{ flex: '1 1 220px', display: 'flex', flexDirection: 'column', gap: 8, background: '#ffffff', borderRadius: 12, padding: 14 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#1f7d52' }}>Tanpa biaya pendaftaran</span>
                  <span style={{ fontSize: 13, color: '#4a4c4e', lineHeight: 1.5 }}>Tidak ada yang perlu dibayar sekarang. Cukup datang di latihan pertama sesuai jadwal.</span>
                </div>
              </div>
            )}
            {a.status === 'declined' && (a.report ?? a.decision) && (
              <div style={{ background: '#fdf6f4', borderRadius: 14, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#a2321d' }}>Ditolak</span>
                <span style={{ fontSize: 13 }}><b>Alasan:</b> {a.report?.reason ?? a.decision?.reason}</span>
                {(a.report?.advice ?? a.decision?.note) && <span style={{ fontSize: 13 }}><b>Saran:</b> {a.report?.advice ?? a.decision?.note}</span>}
              </div>
            )}
          </section>
        )
      })}
      {draftAthletes.length > 0 && (
        <div className="rg-card" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
          <span style={{ flex: '1 1 260px', fontSize: 14 }}>
            {draftAthletes.map((a) => a.name.split(' ')[0]).join(', ')} belum dikirim. Periksa ringkasan lalu kirim.
          </span>
        </div>
      )}
    </div>
  )
}
