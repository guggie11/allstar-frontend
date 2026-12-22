/**
 * Halaman Profil anak (orang tua), Tahap 1 — desain v6 papan 3.8/3.8b
 * (ProfilAnak.dc.html / ProfilKeluarga.dc.html). Orang tua melihat & mengubah
 * profil tiap anaknya. Data contoh desain (Medina/Rafa/Hendra) tidak dipakai.
 *
 * Penyimpangan dari desain (kontrak §Penyimpangan):
 * 1. Nama lengkap, jenis kelamin, tanggal lahir hanya-baca di Tahap 1.
 * 2. Menu sidebar yang belum dibangun non-aktif dengan lencana "SEGERA";
 *    "Booking Sesi Latihan" disembunyikan; item "Pendaftaran" ditambahkan.
 * 3. Tidak ada unggah file (Tahap 3), tidak ada undangan ayah/ibu (Tahap 2).
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import axios from 'axios'
import { useAuthStore } from '@/features/auth/store'
import { usePatchRelation } from '@/features/registration/queries'
import { fieldForErrorCode, focusFirstError, isEmail } from '@/features/registration/validation'
import { useAuthedBlobUrl, openAuthedFileInNewTab } from '@/features/family/blob'
import {
  useAddContact,
  useCancelInvitation,
  useDeleteContact,
  useDeleteDocument,
  useDeletePhoto,
  useFamilyAthlete,
  useFamilyAthletes,
  useFamilyMembers,
  usePhotos,
  useReportInjury,
  useResendInvitation,
  useSendInvitation,
  useSetConsent,
  useSetCoverPhoto,
  useUpdateContact,
  useUpdateDocument,
  useUpdateSection,
  useUploadPhoto,
} from '@/features/family/queries'
import {
  CONSENT_META,
  DOMINANT_HAND_LABEL,
  BLOOD_TYPE_LABEL,
  GALLERY_PHOTO_LIMIT,
  INJURY_STATUS_LABEL,
  REGISTRATION_GEAR_LABEL,
  SEX_LABEL,
  birthDateLong,
  dateShortWIB,
  documentMeta,
  documentStatusPill,
  formatPhoneDisplay,
  initialsOf,
  kidColorAt,
  maxValidUntilISOWIB,
  monthYearShortUpperWIB,
  monthYearWIB,
  monthYearLongWIB,
  todayISOWIB,
  trimOrNull,
  validateUploadFile,
  validUntilError,
} from '@/features/family/model'
import type {
  AthleteContact,
  ConsentKind,
  ContactPayload,
  DocumentItem,
  FamilyAthleteDetail,
  GearPayload,
  GeneralPayload,
  HealthPayload,
  PhotoItem,
  SchoolPayload,
  SectionKey,
} from '@/features/family/types'
import type { ApiErrorBody } from '@/shared/api/types'
import './profil-anak.css'

function apiMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const body = err.response?.data as ApiErrorBody | undefined
    if (body?.error?.message) return body.error.message
  }
  return fallback
}

function apiStatus(err: unknown): number | undefined {
  return axios.isAxiosError(err) ? err.response?.status : undefined
}

function apiCode(err: unknown): string | undefined {
  if (axios.isAxiosError(err)) {
    const body = err.response?.data as ApiErrorBody | undefined
    return body?.error?.code
  }
  return undefined
}

/** Di bawah lebar ini (tablet/ponsel) sidebar jadi laci, seperti AppLayout. */
const DRAWER_QUERY = '(max-width: 1023px)'

function useIsDrawer(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(DRAWER_QUERY)
      mq.addEventListener('change', cb)
      return () => mq.removeEventListener('change', cb)
    },
    () => window.matchMedia(DRAWER_QUERY).matches,
    () => false,
  )
}

/** Pindahkan fokus ke elemen ini begitu `value` berubah dari kosong ke berisi. */
function useFocusOnChange<T extends HTMLElement>(value: string) {
  const ref = useRef<T>(null)
  useEffect(() => {
    if (value) ref.current?.focus()
  }, [value])
  return ref
}

const ICONS: Record<string, string> = {
  home: 'M3 11l9-7 9 7v9h-6v-6H9v6H3z',
  cal: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4',
  chart: 'M4 20V11M10 20V5M16 20v-6M2 20h20',
  book: 'M4 5h7v15H4zM13 5h7v15h-7z',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5v2a3 3 0 0 0 3 3M16 6h3v2a3 3 0 0 1-3 3M12 13v4M8 20h8',
  card: 'M3 6h18v13H3zM3 10h18',
  msg: 'M4 5h16v11H9l-5 4z',
  user: 'M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6',
  scale: 'M4 4h16v16H4zM8 10a4 4 0 0 1 8 0M12 10l2.5-2.5',
  school: 'M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5',
  heart: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z',
  skate: 'M4 14h12l3-3V6M4 14v2h15v-2M6 19a1.5 1.5 0 1 0 0 .1M11 19a1.5 1.5 0 1 0 0 .1M16 19a1.5 1.5 0 1 0 0 .1',
  folder: 'M3 7h6l2 2h10v10H3z',
  photo: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15 9a1.5 1.5 0 1 0 0 .1',
  contacts: 'M6 8a3 3 0 1 0 6 0a3 3 0 1 0-6 0M2 20c.8-3.5 3.5-5 7-5s6.2 1.5 7 5M15 6a3 3 0 1 1 3 5M18 15c2 .6 3.4 2.2 4 5',
  mail: 'M4 6h16v12H4zM4 6l8 7 8-7',
}

function Icon({ name, size = 16, stroke = '#1b1c1e', width = 1.8 }: { name: string; size?: number; stroke?: string; width?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      <path d={ICONS[name]} />
    </svg>
  )
}

/**
 * Gambar privat (dokumen/foto) via blob terautentikasi, dengan kerangka
 * (skeleton) selagi memuat dan role=alert + "Coba lagi" bila gagal —
 * dipakai di viewer, grid galeri, dan "Lihat" dokumen bergambar.
 */
function AuthedImage({
  path,
  alt,
  style,
}: {
  path: string
  alt: string
  style?: React.CSSProperties
}) {
  const { url, loading, error, retry } = useAuthedBlobUrl(path)
  if (loading) {
    return <div className="pf-skel" style={style} aria-hidden="true" />
  }
  if (error) {
    return (
      <div
        role="alert"
        style={{
          ...style,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          background: '#f4f4f4',
          fontSize: 11,
          color: '#6c6e70',
          textAlign: 'center',
          padding: 6,
          boxSizing: 'border-box',
        }}
      >
        <span>{error}</span>
        <button type="button" className="pf-btn-ghost" style={{ minHeight: 26, padding: '0 8px', fontSize: 11 }} onClick={retry}>
          Coba lagi
        </button>
      </div>
    )
  }
  if (!url) return null
  return <img src={url} alt={alt} style={style} />
}

/**
 * Avatar bulat anak: foto sampul (cover) bila ada, inisial sebagai
 * cadangan instan selagi blob dimuat (menghindari lompatan tata letak) —
 * dipakai di kartu anak (HeaderCard) dan chip pemilih anak (D5).
 */
function KidAvatarCircle({
  size,
  fontSize,
  color,
  initials,
  path,
  testId,
}: {
  size: number
  fontSize: number
  color: string
  initials: string
  path: string | null
  testId?: string
}) {
  const { url } = useAuthedBlobUrl(path)
  const base: React.CSSProperties = { width: size, height: size, borderRadius: '50%', flex: 'none', display: 'grid', placeItems: 'center' }
  if (path && url) {
    return <img src={url} alt="" data-testid={testId} style={{ ...base, objectFit: 'cover' }} />
  }
  return (
    <span data-testid={testId} style={{ ...base, background: color, color: '#ffffff', fontSize, fontWeight: 600 }}>
      {initials}
    </span>
  )
}

// Item navigasi sidebar yang belum dibangun di fase ini: nonaktif + "SEGERA".
const NAV_ITEMS: Array<{ label: string; icon: string; href: string | null }> = [
  { label: 'Beranda', icon: 'home', href: null },
  { label: 'Pendaftaran', icon: 'folder', href: '/daftar' },
  { label: 'Jadwal latihan', icon: 'cal', href: null },
  { label: 'Progres', icon: 'chart', href: null },
  { label: 'Komposisi tubuh', icon: 'scale', href: null },
  { label: 'Riwayat lomba', icon: 'trophy', href: null },
  { label: 'Kelas saya', icon: 'book', href: null },
  { label: 'Pembayaran', icon: 'card', href: null },
  { label: 'Pesan', icon: 'msg', href: null },
  { label: 'Profil', icon: 'user', href: '/profil-anak' },
]

function Sidebar({ athletes }: { athletes: Array<{ is_self: boolean }> }) {
  const user = useAuthStore((s) => s.user)
  const allSelf = athletes.length > 0 && athletes.every((a) => a.is_self)
  const subtitle = allSelf ? 'ATLET' : `ORANG TUA · ${athletes.length} ANAK`
  return (
    <aside className="pf-sb">
      <a href="/" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '4px 8px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <span style={{ fontSize: 14, fontWeight: 600, letterSpacing: '0.14em' }}>ALLSTAR</span>
          <span className="pf-mono" style={{ fontSize: 10, color: '#6c6e70' }}>AKADEMI ATLET</span>
        </div>
      </a>
      <nav className="pf-sb-nav" aria-label="Menu atlet">
        {NAV_ITEMS.map((item) => {
          const current = item.label === 'Profil'
          if (!item.href) {
            return (
              <span key={item.label} className="pf-nav-disabled">
                <Icon name={item.icon} size={19} stroke="#a3a5a7" width={1.6} />
                <span style={{ flex: 1 }}>{item.label}</span>
                <span className="pf-mono" style={{ fontSize: 10, color: '#a3a5a7' }}>SEGERA</span>
              </span>
            )
          }
          return (
            <a
              key={item.label}
              href={item.href}
              aria-current={current ? 'page' : undefined}
              style={{
                background: current ? '#ffffff' : 'transparent',
                boxShadow: current ? '0 1px 2px rgba(27,28,30,0.06)' : 'none',
                fontWeight: current ? 600 : 400,
                color: current ? '#1b1c1e' : '#4a4c4e',
              }}
            >
              <Icon name={item.icon} size={19} stroke="currentColor" width={1.6} />
              <span style={{ flex: 1 }}>{item.label}</span>
            </a>
          )
        })}
      </nav>
      <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ background: '#f4f4f4', border: '1px solid #e2e3e3', borderRadius: 16, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span className="pf-mono" style={{ fontSize: 10, letterSpacing: '0.08em', color: '#6c6e70' }}>AKUN ORANG TUA</span>
          <span style={{ fontSize: 12, lineHeight: 1.5, color: '#4a4c4e' }}>Satu akun untuk semua anak. Pilih anak di atas halaman untuk melihat dan mengubah profilnya.</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 8px' }}>
          <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#1b1c1e', color: '#ffffff', display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 600, flex: 'none' }}>
            {initialsOf(user?.name ?? '')}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 500 }}>{user?.name}</div>
            <div className="pf-mono" style={{ fontSize: 10, color: '#6c6e70' }}>{subtitle}</div>
          </div>
        </div>
      </div>
    </aside>
  )
}

const TABS: Array<{ key: string; label: string }> = [
  { key: 'umum', label: 'Informasi umum' },
  { key: 'sekolah', label: 'Sekolah' },
  { key: 'kesehatan', label: 'Kesehatan' },
  { key: 'perlengkapan', label: 'Perlengkapan' },
  { key: 'keluarga', label: 'Keluarga & akses' },
  { key: 'cedera', label: 'Riwayat cedera' },
  { key: 'dokumen', label: 'Dokumen & izin' },
  { key: 'galeri', label: 'Galeri' },
]

type FieldDef =
  | { key: string; label: string; kind: 'text' | 'textarea'; maxLength?: number; readOnlyValue?: string; hint?: string }
  | { key: string; label: string; kind: 'select'; options: Array<{ value: string; label: string }>; readOnlyValue?: string; hint?: string }

function sectionFields(section: SectionKey, detail: FamilyAthleteDetail): FieldDef[] {
  if (section === 'general') {
    return [
      { key: 'name', label: 'Nama lengkap', kind: 'text', readOnlyValue: detail.name, hint: 'Hubungi admin untuk mengubah' },
      { key: 'nickname', label: 'Nama panggilan', kind: 'text', maxLength: 30 },
      { key: 'sex', label: 'Jenis kelamin', kind: 'text', readOnlyValue: SEX_LABEL[detail.sex] ?? detail.sex, hint: 'Hubungi admin untuk mengubah' },
      { key: 'birth_date', label: 'Tanggal lahir', kind: 'text', readOnlyValue: birthDateLong(detail.birth_date), hint: 'Hubungi admin untuk mengubah' },
      { key: 'birth_place', label: 'Tempat lahir', kind: 'text', maxLength: 60 },
      { key: 'address', label: 'Alamat', kind: 'textarea', maxLength: 200 },
      {
        key: 'dominant_hand',
        label: 'Tangan dominan',
        kind: 'select',
        options: [
          { value: '', label: '—' },
          { value: 'right', label: 'Kanan' },
          { value: 'left', label: 'Kiri' },
          { value: 'both', label: 'Kedua tangan' },
        ],
      },
    ]
  }
  if (section === 'school') {
    return [
      { key: 'school_name', label: 'Nama sekolah', kind: 'text', maxLength: 100 },
      { key: 'school_grade', label: 'Kelas', kind: 'text', maxLength: 30 },
      { key: 'school_pickup', label: 'Jam pulang', kind: 'text', maxLength: 60 },
      { key: 'school_note', label: 'Catatan', kind: 'textarea', maxLength: 300 },
    ]
  }
  if (section === 'health') {
    return [
      {
        key: 'blood_type',
        label: 'Golongan darah',
        kind: 'select',
        options: [
          { value: '', label: '—' },
          { value: 'A', label: 'A' },
          { value: 'B', label: 'B' },
          { value: 'AB', label: 'AB' },
          { value: 'O', label: 'O' },
        ],
      },
      { key: 'allergy', label: 'Alergi', kind: 'text' },
      { key: 'health_condition', label: 'Kondisi medis', kind: 'text' },
      { key: 'medication_carried', label: 'Obat dibawa', kind: 'text', maxLength: 200 },
      { key: 'routine_medication', label: 'Obat rutin', kind: 'text', maxLength: 200 },
      {
        key: 'height_weight',
        label: 'Tinggi / berat',
        kind: 'text',
        readOnlyValue: detail.health.height_cm == null && detail.health.weight_kg == null ? 'Belum tercatat' : `${detail.health.height_cm ?? '—'} cm / ${detail.health.weight_kg ?? '—'} kg`,
      },
      { key: 'doctor', label: 'Dokter / klinik', kind: 'text', maxLength: 150 },
      { key: 'insurance', label: 'Asuransi', kind: 'text', maxLength: 100 },
      { key: 'coach_message', label: 'Pesan untuk coach', kind: 'textarea', maxLength: 500 },
    ]
  }
  return [
    { key: 'shoe', label: 'Sepatu', kind: 'text', maxLength: 100 },
    { key: 'helmet', label: 'Helm', kind: 'text', maxLength: 60 },
    { key: 'protector', label: 'Pelindung', kind: 'text', maxLength: 100 },
    { key: 'jersey', label: 'Kaos klub', kind: 'text', maxLength: 30 },
    { key: 'registration_gear', label: 'Dari pendaftaran', kind: 'text', readOnlyValue: REGISTRATION_GEAR_LABEL[detail.gear.registration_gear] ?? detail.gear.registration_gear },
  ]
}

const SECTION_ICON: Record<SectionKey, { icon: string; bg: string; fg: string }> = {
  general: { icon: 'user', bg: '#eef0f1', fg: '#1b1c1e' },
  school: { icon: 'school', bg: '#e6eff6', fg: '#2f5f85' },
  health: { icon: 'heart', bg: '#fdece8', fg: '#b53a22' },
  gear: { icon: 'skate', bg: '#fff3df', fg: '#8a5a00' },
}
const SECTION_TITLE: Record<SectionKey, string> = {
  general: 'Informasi umum',
  school: 'Sekolah',
  health: 'Kesehatan',
  gear: 'Perlengkapan',
}

function sectionValues(section: SectionKey, detail: FamilyAthleteDetail): { updated_at: string | null; updated_by_role: string | null } {
  if (section === 'general') return detail.general
  if (section === 'school') return detail.school ?? { updated_at: null, updated_by_role: null }
  if (section === 'health') return detail.health
  return detail.gear
}

function EditableSection({
  section,
  detail,
  athleteId,
  onOpenGallery,
}: {
  section: SectionKey
  detail: FamilyAthleteDetail
  athleteId: string
  onOpenGallery?: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [values, setValues] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [flash, setFlash] = useState('')
  const mutation = useUpdateSection(athleteId, section)
  const fields = sectionFields(section, detail)
  const meta = sectionValues(section, detail)
  const firstErrorRef = useRef<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null>(null)
  const flashRef = useFocusOnChange<HTMLDivElement>(flash)

  function startEdit() {
    const seed: Record<string, string> = {}
    for (const f of fields) {
      if ('readOnlyValue' in f && f.readOnlyValue !== undefined) continue
      const raw = (detail as unknown as Record<string, Record<string, unknown>>)[section === 'school' ? 'school' : section]?.[f.key]
      seed[f.key] = raw == null ? '' : String(raw)
    }
    setValues(seed)
    setErrors({})
    setEditing(true)
  }

  function cancel() {
    setEditing(false)
    setErrors({})
  }

  function buildPayload(): GeneralPayload | SchoolPayload | HealthPayload | GearPayload {
    const v = (k: string) => trimOrNull(values[k] ?? '')
    if (section === 'general') {
      return { nickname: v('nickname'), birth_place: v('birth_place'), address: v('address'), dominant_hand: (v('dominant_hand') as GeneralPayload['dominant_hand']) ?? null }
    }
    if (section === 'school') {
      return { school_name: v('school_name'), school_grade: v('school_grade'), school_pickup: v('school_pickup'), school_note: v('school_note') }
    }
    if (section === 'health') {
      return {
        blood_type: (v('blood_type') as HealthPayload['blood_type']) ?? null,
        allergy: v('allergy'),
        health_condition: v('health_condition'),
        medication_carried: v('medication_carried'),
        routine_medication: v('routine_medication'),
        doctor: v('doctor'),
        insurance: v('insurance'),
        coach_message: v('coach_message'),
      }
    }
    return { shoe: v('shoe'), helmet: v('helmet'), protector: v('protector'), jersey: v('jersey') }
  }

  function validate(): Record<string, string> {
    const errs: Record<string, string> = {}
    for (const f of fields) {
      if ('readOnlyValue' in f && f.readOnlyValue !== undefined) continue
      if (f.kind !== 'select' && f.maxLength && (values[f.key] ?? '').length > f.maxLength) {
        errs[f.key] = `${f.label} maksimal ${f.maxLength} karakter.`
      }
    }
    return errs
  }

  function save() {
    const errs = validate()
    setErrors(errs)
    if (Object.keys(errs).length > 0) {
      requestAnimationFrame(() => firstErrorRef.current?.focus())
      return
    }
    mutation.mutate(buildPayload(), {
      onSuccess: () => {
        setEditing(false)
        setFlash('Tersimpan.')
      },
      onError: (err) => setErrors({ _form: apiMessage(err, 'Gagal menyimpan. Coba lagi.') }),
    })
  }

  const foot = meta.updated_at ? `DIUBAH ${meta.updated_by_role === 'admin' ? 'ADMIN' : 'ORANG TUA'} · ${dateShortWIB(meta.updated_at)}` : 'DARI PENDAFTARAN'
  const sIcon = SECTION_ICON[section]
  let firstErrorAssigned = false

  return (
    <section aria-label={SECTION_TITLE[section]} className="pf-card">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span aria-hidden="true" style={{ width: 32, height: 32, borderRadius: 10, background: sIcon.bg, display: 'grid', placeItems: 'center', flex: 'none' }}>
          <Icon name={sIcon.icon} stroke={sIcon.fg} />
        </span>
        <h2 style={{ margin: 0, flex: 1, fontSize: 16, fontWeight: 600 }}>{SECTION_TITLE[section]}</h2>
        <button
          type="button"
          className="pf-btn-ghost"
          style={editing ? { background: '#1b1c1e', color: '#ffffff' } : undefined}
          onClick={editing ? save : startEdit}
          disabled={mutation.isPending}
        >
          {editing ? 'Simpan' : 'Ubah'}
        </button>
        {editing && (
          <button type="button" className="pf-btn-ghost" onClick={cancel}>
            Batal
          </button>
        )}
      </div>
      {errors._form && (
        <span role="alert" style={{ fontSize: 12, color: '#b53a22' }}>{errors._form}</span>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'flex-start' }}>
      {section === 'general' && (
        <PhotoViewer athleteId={athleteId} cover={detail.cover} initials={detail.initials} onOpenGallery={onOpenGallery} />
      )}
      <dl className="pf-dl">
        {fields.map((f) => {
          const ro = 'readOnlyValue' in f && f.readOnlyValue !== undefined
          const showEdit = editing && !ro
          const fieldError = errors[f.key]
          const describedBy = fieldError ? `${section}-${f.key}-err` : undefined
          let inputRef: ((el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null) => void) | undefined
          if (fieldError && !firstErrorAssigned) {
            firstErrorAssigned = true
            inputRef = (el) => {
              firstErrorRef.current = el
            }
          }
          return (
            <div key={f.key} className="pf-row">
              <dt className="pf-dt">{f.label}</dt>
              <dd className="pf-dd">
                {!showEdit && (
                  <span style={!ro && !(ro ? f.readOnlyValue : fieldValue(section, f.key, detail)) ? { color: '#b53a22', fontWeight: 600 } : undefined}>
                    {ro ? f.readOnlyValue : fieldValue(section, f.key, detail) || 'Belum diisi'}
                  </span>
                )}
                {showEdit && f.kind === 'select' && (
                  <select
                    aria-label={f.label}
                    aria-invalid={fieldError ? 'true' : undefined}
                    aria-describedby={describedBy}
                    ref={inputRef as (el: HTMLSelectElement | null) => void}
                    className="pf-fld"
                    value={values[f.key] ?? ''}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  >
                    {f.options.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                )}
                {showEdit && f.kind === 'textarea' && (
                  <textarea
                    aria-label={f.label}
                    aria-invalid={fieldError ? 'true' : undefined}
                    aria-describedby={describedBy}
                    ref={inputRef as (el: HTMLTextAreaElement | null) => void}
                    className="pf-fld"
                    value={values[f.key] ?? ''}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  />
                )}
                {showEdit && f.kind === 'text' && (
                  <input
                    aria-label={f.label}
                    aria-invalid={fieldError ? 'true' : undefined}
                    aria-describedby={describedBy}
                    ref={inputRef as (el: HTMLInputElement | null) => void}
                    className="pf-fld"
                    value={values[f.key] ?? ''}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  />
                )}
                {fieldError && (
                  <span id={describedBy} role="alert" style={{ display: 'block', fontSize: 11, color: '#c0402a', marginTop: 4 }}>
                    {fieldError}
                  </span>
                )}
                {!editing && 'hint' in f && f.hint && (
                  <span style={{ display: 'block', fontSize: 11, color: '#6c6e70', marginTop: 2 }}>{f.hint}</span>
                )}
              </dd>
            </div>
          )
        })}
      </dl>
      </div>
      {flash && (
        <div ref={flashRef} role="status" tabIndex={-1} style={{ fontSize: 12, background: '#e8f5ee', color: '#1f7d52', borderRadius: 10, padding: '8px 12px' }}>
          {flash}
        </div>
      )}
      <span className="pf-mono" style={{ fontSize: 10, letterSpacing: '0.03em', color: '#6c6e70' }}>{foot}</span>
    </section>
  )
}

function fieldValue(section: SectionKey, key: string, detail: FamilyAthleteDetail): string {
  const obj = (section === 'general' ? detail.general : section === 'school' ? detail.school : section === 'health' ? detail.health : detail.gear) as
    | Record<string, unknown>
    | null
  if (!obj) return ''
  const v = obj[key]
  if (key === 'dominant_hand' && typeof v === 'string') return DOMINANT_HAND_LABEL[v] ?? ''
  if (key === 'blood_type' && typeof v === 'string') return BLOOD_TYPE_LABEL[v] ?? ''
  return v == null ? '' : String(v)
}

const CONTACT_LABEL_TAG = (c: AthleteContact): string => {
  const parts: string[] = []
  if (c.can_pickup) parts.push('MENJEMPUT')
  if (c.emergency_order) parts.push(`KONTAK DARURAT ${c.emergency_order}`)
  return parts.join(' · ') || 'KONTAK'
}

function ContactForm({
  athleteId,
  existing,
  takenOrders,
  onClose,
}: {
  athleteId: string
  existing: AthleteContact | null
  /** Urutan (1/2) yang sudah dipakai akun utama atau kontak LAIN — kontak ini sendiri (saat diubah) tetap boleh mempertahankan urutannya. */
  takenOrders: Array<1 | 2>
  onClose: () => void
}) {
  const [name, setName] = useState(existing?.name ?? '')
  const [relation, setRelation] = useState(existing?.relation ?? '')
  const [phone, setPhone] = useState(existing?.phone ?? '')
  const [canPickup, setCanPickup] = useState(existing?.can_pickup ?? false)
  const [order, setOrder] = useState<string>(existing?.emergency_order ? String(existing.emergency_order) : '')
  const [note, setNote] = useState(existing?.note ?? '')
  const [error, setError] = useState('')
  const addMutation = useAddContact(athleteId)
  const updateMutation = useUpdateContact(athleteId)
  const pending = addMutation.isPending || updateMutation.isPending

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim() || !relation.trim() || !phone.trim()) {
      setError('Isi nama, hubungan, dan nomor HP.')
      return
    }
    const payload: ContactPayload = {
      name: name.trim(),
      relation: relation.trim(),
      phone: phone.trim(),
      can_pickup: canPickup,
      emergency_order: order ? (Number(order) as 1 | 2) : null,
      note: trimOrNull(note),
    }
    const opts = {
      onSuccess: () => onClose(),
      onError: (err: unknown) => setError(apiMessage(err, 'Gagal menyimpan kontak.')),
    }
    if (existing) updateMutation.mutate({ id: existing.id, payload }, opts)
    else addMutation.mutate(payload, opts)
  }

  return (
    <form onSubmit={submit} style={{ border: '1.5px solid #d8452a', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, fontSize: 12 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>Nama
          <input className="pf-fld" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>Hubungan
          <input className="pf-fld" value={relation} onChange={(e) => setRelation(e.target.value)} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>No. HP
          <input className="pf-fld" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>Kontak darurat ke
          <select className="pf-fld" value={order} onChange={(e) => setOrder(e.target.value)}>
            <option value="">Bukan kontak darurat</option>
            {(!takenOrders.includes(1) || existing?.emergency_order === 1) && <option value="1">1</option>}
            {(!takenOrders.includes(2) || existing?.emergency_order === 2) && <option value="2">2</option>}
          </select>
        </label>
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
        <input type="checkbox" checked={canPickup} onChange={(e) => setCanPickup(e.target.checked)} />
        Boleh menjemput
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>Catatan
        <input className="pf-fld" value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      {error && <span role="alert" style={{ fontSize: 12, color: '#b53a22' }}>{error}</span>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="submit" className="pf-btn-dark" disabled={pending}>Simpan kontak</button>
        <button type="button" className="pf-btn-ghost" onClick={onClose}>Batal</button>
      </div>
    </form>
  )
}

const FAMILY_RELATION_LABEL: Record<string, string> = { Ayah: 'Ayah', Ibu: 'Ibu' }

function RelationLabel({ relation }: { relation: string | null }) {
  if (!relation) {
    return <span style={{ fontSize: 12, color: '#9a9c9e', fontStyle: 'italic' }}>Hubungan belum diisi</span>
  }
  return <span style={{ fontSize: 12, color: '#4a4c4e' }}>{FAMILY_RELATION_LABEL[relation] ?? relation}</span>
}

/**
 * "Yang bisa memantau {anak}" — kontrak Keluarga & akses ayah-ibu (Tahap 2,
 * desain v6 papan 3.8b). Keluarga-wide (BUKAN per anak): satu
 * GET /family/members dipakai untuk semua anak di akun ini.
 */
function FamilyAccess({ firstName, ownerIsEmergencyContact }: { firstName: string; ownerIsEmergencyContact: boolean }) {
  const membersQuery = useFamilyMembers()
  const [inviteOpen, setInviteOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [relationPick, setRelationPick] = useState<'Ayah' | 'Ibu'>('Ayah')
  const [error, setError] = useState('')
  const [emailFieldErr, setEmailFieldErr] = useState('')
  const [tried, setTried] = useState(false)
  const [flash, setFlash] = useState('')
  const [confirmCancel, setConfirmCancel] = useState(false)
  const sendInvitation = useSendInvitation()
  const resendInvitation = useResendInvitation()
  const cancelInvitation = useCancelInvitation()
  const patchRelation = usePatchRelation()
  const flashRef = useFocusOnChange<HTMLDivElement>(flash)
  const emailRef = useRef<HTMLInputElement>(null)

  if (membersQuery.isLoading || !membersQuery.data) {
    return (
      <section aria-labelledby="fa-h" className="pf-card">
        <Skel width={220} height={16} />
      </section>
    )
  }
  const data = membersQuery.data

  function toggleInvite() {
    setInviteOpen((v) => !v)
    setError('')
    setEmailFieldErr('')
    setTried(false)
  }

  function saveRelation(e: React.FormEvent) {
    e.preventDefault()
    patchRelation.mutate(relationPick, {
      onError: (err) => setError(apiMessage(err, 'Hubungan gagal disimpan. Coba lagi.')),
    })
  }

  const clientEmailErr = !isEmail(email) ? 'Isi email yang benar.' : ''
  const emailErrShown = tried ? clientEmailErr || emailFieldErr : ''

  function submitInvite(e: React.FormEvent) {
    e.preventDefault()
    if (clientEmailErr) {
      setTried(true)
      focusFirstError([{ err: clientEmailErr, ref: emailRef }])
      return
    }
    setError('')
    setEmailFieldErr('')
    sendInvitation.mutate(
      { email: email.trim() },
      {
        onSuccess: () => {
          setInviteOpen(false)
          setEmail('')
          setError('')
          setTried(false)
          setFlash(`Undangan terkirim ke ${email.trim()}.`)
        },
        onError: (err) => {
          const fallback = 'Undangan gagal dikirim. Coba lagi.'
          if (fieldForErrorCode(apiCode(err)) === 'email') {
            setTried(true)
            setEmailFieldErr(apiMessage(err, fallback))
            emailRef.current?.focus()
          } else {
            setError(apiMessage(err, fallback))
          }
        },
      },
    )
  }

  return (
    <section aria-labelledby="fa-h" className="pf-card">
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
        <span aria-hidden="true" style={{ width: 32, height: 32, borderRadius: 10, background: '#eef0f1', display: 'grid', placeItems: 'center', flex: 'none' }}>
          <Icon name="contacts" />
        </span>
        <div style={{ flex: 1, minWidth: 220 }}>
          <h2 id="fa-h" style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Yang bisa memantau {firstName}</h2>
          <span style={{ fontSize: 12, color: '#6c6e70' }}>
            Ayah dan ibu masuk dengan akun masing-masing, punya hak yang sama, dan bisa memantau semua anak. Tagihan dan kuitansi dikirim ke keduanya.
          </span>
        </div>
        {data.can_invite && (
          <button type="button" className="pf-btn-dark" onClick={toggleInvite} aria-expanded={inviteOpen}>
            {inviteOpen ? 'Tutup' : '＋ Undang orang tua'}
          </button>
        )}
      </div>

      {inviteOpen && data.needs_relation && (
        <form onSubmit={saveRelation} style={{ border: '1.5px solid #d8452a', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span style={{ fontSize: 13 }}>Sebelum mengundang, pilih hubungan Anda dengan anak:</span>
          <div role="radiogroup" aria-label="Hubungan dengan anak" style={{ display: 'flex', gap: 6 }}>
            {(['Ayah', 'Ibu'] as const).map((r) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={relationPick === r}
                onClick={() => setRelationPick(r)}
                style={{ flex: 1, minHeight: 44, borderRadius: 12, border: `1.5px solid ${relationPick === r ? '#1b1c1e' : '#dcdddd'}`, background: relationPick === r ? '#1b1c1e' : '#ffffff', color: relationPick === r ? '#ffffff' : '#1b1c1e', cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, fontWeight: 600 }}
              >
                {r}
              </button>
            ))}
          </div>
          {error && <span role="alert" style={{ fontSize: 12, color: '#b53a22' }}>{error}</span>}
          <button type="submit" className="pf-btn-dark" style={{ alignSelf: 'flex-start' }} disabled={patchRelation.isPending}>
            Lanjut
          </button>
        </form>
      )}

      {inviteOpen && !data.needs_relation && (
        <form onSubmit={submitInvite} style={{ border: '1.5px solid #d8452a', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10, fontSize: 12 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, color: '#4a4c4e' }}>
              Email
              <input
                id="fa-invite-email"
                ref={emailRef}
                type="email"
                className="pf-fld"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setEmailFieldErr('') }}
                placeholder="nama@email.com"
                aria-invalid={!!emailErrShown}
                aria-describedby={emailErrShown ? 'fa-invite-email-error' : undefined}
                style={{ borderColor: emailErrShown ? '#c0402a' : undefined }}
              />
              <span id="fa-invite-email-error" style={{ fontSize: 11, color: '#b53a22' }} aria-live="polite">{emailErrShown}</span>
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, color: '#4a4c4e' }}>
              Hubungan dengan anak
              <input className="pf-fld" readOnly value={data.invite_relation ?? ''} style={{ background: '#f4f4f4', color: '#4a4c4e' }} />
            </label>
          </div>
          {error && <span role="alert" style={{ fontSize: 12, color: '#b53a22' }}>{error}</span>}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            <button type="submit" className="pf-btn-dark" disabled={sendInvitation.isPending}>Kirim undangan</button>
            <span style={{ fontSize: 11, color: '#6c6e70' }}>Undangan hanya dikirim lewat email.</span>
          </div>
        </form>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {data.members.map((m) => (
          <div key={m.user_id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, border: '1px solid #e2e3e3', borderRadius: 14, padding: '12px 14px', background: m.is_me ? '#fafafa' : '#ffffff' }}>
            <span style={{ width: 38, height: 38, flex: 'none', borderRadius: '50%', background: '#1b1c1e', color: '#ffffff', display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 600 }}>
              {initialsOf(m.name)}
            </span>
            <div style={{ flex: 1, minWidth: 200, display: 'flex', flexDirection: 'column', gap: 3 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 14, fontWeight: 600 }}>{m.name}{m.is_me ? ' (Anda)' : ''}</span>
                <RelationLabel relation={m.relation} />
                <span className="pf-mono" style={{ fontSize: 9.5, padding: '3px 6px', borderRadius: 5, background: '#1b1c1e', color: '#ffffff' }}>ORANG TUA · AKSES PENUH</span>
                <span className="pf-mono" style={{ fontSize: 9.5, padding: '3px 6px', borderRadius: 5, background: '#e8f5ee', color: '#1f7d52' }}>AKTIF</span>
                {m.is_owner && ownerIsEmergencyContact && (
                  <span className="pf-mono" style={{ fontSize: 9.5, letterSpacing: '0.04em', padding: '3px 6px', borderRadius: 5, background: '#eef0f1', color: '#4a4c4e' }}>
                    KONTAK DARURAT 1
                  </span>
                )}
              </div>
              <span style={{ fontSize: 12, color: '#6c6e70' }}>{m.email}</span>
              {m.phone && <span className="pf-mono" style={{ fontSize: 12 }}>{formatPhoneDisplay(m.phone)}</span>}
            </div>
          </div>
        ))}
        {data.invitation && (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, border: '1px solid #e2e3e3', borderRadius: 14, padding: '12px 14px', background: '#ffffff' }}>
            <span aria-hidden="true" style={{ width: 38, height: 38, flex: 'none', borderRadius: '50%', background: '#7d7f81', display: 'grid', placeItems: 'center' }}>
              <Icon name="mail" stroke="#ffffff" />
            </span>
            <div style={{ flex: 1, minWidth: 200, display: 'flex', flexDirection: 'column', gap: 3 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 14, fontWeight: 600 }}>{data.invitation.email}</span>
                <span style={{ fontSize: 12, color: '#4a4c4e' }}>{FAMILY_RELATION_LABEL[data.invitation.relation] ?? data.invitation.relation}</span>
                <span className="pf-mono" style={{ fontSize: 9.5, padding: '3px 6px', borderRadius: 5, background: '#fff3df', color: '#8a5a00' }}>UNDANGAN MENUNGGU</span>
              </div>
              <span style={{ fontSize: 12, color: '#6c6e70' }}>Diundang {data.invitation.invited_by_name} · berlaku s/d {dateShortWIB(data.invitation.expires_at)}</span>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="pf-btn-ghost"
                disabled={resendInvitation.isPending}
                onClick={() =>
                  resendInvitation.mutate(data.invitation!.id, {
                    onSuccess: () => setFlash(`Undangan untuk ${data.invitation!.email} dikirim ulang.`),
                    onError: (err) => setFlash(apiMessage(err, 'Gagal mengirim ulang undangan.')),
                  })
                }
              >
                Kirim ulang
              </button>
              {confirmCancel ? (
                <>
                  <span style={{ fontSize: 12, color: '#6c6e70', alignSelf: 'center' }}>Yakin batalkan?</span>
                  <button
                    type="button"
                    className="pf-btn-ghost"
                    style={{ color: '#b53a22' }}
                    onClick={() =>
                      cancelInvitation.mutate(data.invitation!.id, {
                        onSettled: () => setConfirmCancel(false),
                        onSuccess: () => setFlash('Undangan dibatalkan.'),
                      })
                    }
                  >
                    Ya, batalkan
                  </button>
                  <button type="button" className="pf-btn-ghost" onClick={() => setConfirmCancel(false)}>Batal</button>
                </>
              ) : (
                <button type="button" className="pf-btn-ghost" style={{ color: '#b53a22' }} onClick={() => setConfirmCancel(true)}>
                  Batalkan
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      <div style={{ fontSize: 12, lineHeight: 1.5, color: '#6c6e70', background: '#f7f7f7', borderRadius: 10, padding: '10px 12px' }}>
        Akses ayah atau ibu tidak bisa dicabut dari aplikasi oleh orang tua lainnya. Bila ada perubahan hak asuh, hubungi admin Allstar dengan dokumen pendukung.
      </div>
      {flash && (
        <div ref={flashRef} tabIndex={-1} role="status" style={{ fontSize: 12, background: '#e8f5ee', color: '#1f7d52', borderRadius: 10, padding: '10px 12px' }}>
          {flash}
        </div>
      )}
    </section>
  )
}

function KeluargaAkses({ detail, athleteId }: { detail: FamilyAthleteDetail; athleteId: string }) {
  const [formOpen, setFormOpen] = useState<'new' | string | null>(null)
  const deleteMutation = useDeleteContact(athleteId)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  // Urutan sudah dipakai akun utama + SEMUA kontak (dikurangi urutan milik
  // kontak yang sedang diubah sendiri, dilakukan di ContactForm itu sendiri).
  const takenOrders: Array<1 | 2> = [
    ...(detail.account_holder.is_emergency_contact ? ([1] as const) : []),
    ...detail.contacts.map((c) => c.emergency_order).filter((o): o is 1 | 2 => o !== null),
  ]

  return (
    <>
      <FamilyAccess firstName={detail.first_name} ownerIsEmergencyContact={detail.account_holder.is_emergency_contact} />

      <section aria-labelledby="pf-kd" className="pf-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <h2 id="pf-kd" style={{ margin: 0, flex: 1, fontSize: 16, fontWeight: 600 }}>Kontak darurat &amp; penjemput</h2>
          <button type="button" className="pf-btn-ghost" onClick={() => setFormOpen('new')} disabled={detail.contacts.length >= 6}>
            ＋ Tambah kontak
          </button>
        </div>
        {detail.contacts.length >= 6 && <span style={{ fontSize: 11, color: '#6c6e70' }}>Maksimal 6 kontak per anak.</span>}
        {formOpen === 'new' && (
          <ContactForm athleteId={athleteId} existing={null} takenOrders={takenOrders} onClose={() => setFormOpen(null)} />
        )}
        {detail.contacts.map((c) => (
          <div key={c.id} style={{ border: '1px solid #e2e3e3', borderRadius: 14, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
            {formOpen === c.id ? (
              <ContactForm athleteId={athleteId} existing={c} takenOrders={takenOrders} onClose={() => setFormOpen(null)} />
            ) : (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, alignItems: 'center' }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>
                    {c.name} <span style={{ fontWeight: 400, fontSize: 12, color: '#4a4c4e' }}>· {c.relation}</span>
                  </span>
                  <span className="pf-mono" style={{ fontSize: 9.5, letterSpacing: '0.04em', padding: '3px 6px', borderRadius: 5, background: '#eef0f1', color: '#4a4c4e' }}>
                    {CONTACT_LABEL_TAG(c)}
                  </span>
                </div>
                <span className="pf-mono" style={{ fontSize: 12 }}>{formatPhoneDisplay(c.phone)}</span>
                {c.note && <span className="pf-mono" style={{ fontSize: 10, color: '#6c6e70' }}>{c.note}</span>}
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="pf-btn-ghost" onClick={() => setFormOpen(c.id)}>Ubah</button>
                  {confirmDelete === c.id ? (
                    <>
                      <span style={{ fontSize: 12, color: '#6c6e70', alignSelf: 'center' }}>Yakin hapus?</span>
                      <button type="button" className="pf-btn-ghost" style={{ color: '#b53a22' }} onClick={() => deleteMutation.mutate(c.id, { onSettled: () => setConfirmDelete(null) })}>
                        Ya, hapus
                      </button>
                      <button type="button" className="pf-btn-ghost" onClick={() => setConfirmDelete(null)}>Batal</button>
                    </>
                  ) : (
                    <button type="button" className="pf-btn-ghost" style={{ color: '#b53a22' }} onClick={() => setConfirmDelete(c.id)}>
                      Hapus
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        ))}
        {detail.contacts.length === 0 && formOpen !== 'new' && (
          <div style={{ border: '1px dashed #c9cacb', borderRadius: 14, padding: 18, textAlign: 'center', fontSize: 13, color: '#6c6e70' }}>Belum ada kontak darurat/penjemput.</div>
        )}
      </section>
    </>
  )
}

function RiwayatCedera({ detail, athleteId }: { detail: FamilyAthleteDetail; athleteId: string }) {
  const [open, setOpen] = useState(false)
  const [date, setDate] = useState('')
  const [what, setWhat] = useState('')
  const [care, setCare] = useState('')
  const [error, setError] = useState('')
  const mutation = useReportInjury(athleteId)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!what.trim()) {
      setError('Isi jenis cedera dulu.')
      return
    }
    mutation.mutate(
      { occurred_on: date || todayISOWIB(), what: what.trim(), care: trimOrNull(care) },
      {
        onSuccess: () => {
          setOpen(false)
          setDate('')
          setWhat('')
          setCare('')
          setError('')
        },
        onError: (err) => setError(apiMessage(err, 'Gagal mengirim laporan.')),
      },
    )
  }

  return (
    <section aria-labelledby="pf-cd" className="pf-card">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span aria-hidden="true" style={{ width: 32, height: 32, borderRadius: 10, background: '#fdece8', display: 'grid', placeItems: 'center', flex: 'none' }}>
          <Icon name="heart" stroke="#b53a22" />
        </span>
        <div style={{ flex: 1 }}>
          <h2 id="pf-cd" style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Riwayat cedera</h2>
          <span style={{ fontSize: 12, color: '#6c6e70' }}>Dicatat coach saat latihan/lomba, atau dilaporkan orang tua untuk cedera di luar latihan.</span>
        </div>
        <button type="button" className="pf-btn-dark" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {open ? 'Tutup' : '＋ Laporkan cedera'}
        </button>
      </div>
      {open && (
        <form onSubmit={submit} style={{ border: '1px solid #d8452a', borderRadius: 14, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, fontSize: 12 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>Tanggal
              <input type="date" className="pf-fld" value={date} max={todayISOWIB()} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>Cedera &amp; bagian tubuh
              <input className="pf-fld" value={what} onChange={(e) => setWhat(e.target.value)} placeholder="mis. Pergelangan kaki kanan terkilir" />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>Penanganan / saran dokter
              <input className="pf-fld" value={care} onChange={(e) => setCare(e.target.value)} placeholder="mis. Istirahat 1 minggu" />
            </label>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, alignItems: 'center' }}>
            {error && <span role="alert" style={{ fontSize: 12, color: '#c0402a' }}>{error}</span>}
            <span style={{ fontSize: 12, color: '#6c6e70' }}>Coach akan diberi tahu dan menyesuaikan latihan.</span>
            <button type="submit" className="pf-btn-dark" disabled={mutation.isPending}>Kirim ke coach</button>
          </div>
        </form>
      )}
      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {detail.injuries.map((i) => {
          const st = INJURY_STATUS_LABEL[i.status] ?? i.status
          const stColors: Record<string, [string, string]> = {
            waiting: ['#fdece8', '#b53a22'],
            recovering: ['#fff3df', '#8a5a00'],
            recovered: ['#e8f5ee', '#1f7d52'],
          }
          const [bg, fg] = stColors[i.status] ?? ['#eef0f1', '#4a4c4e']
          return (
            <li key={i.id} style={{ border: '1px solid #e2e3e3', borderRadius: 14, padding: '12px 14px', display: 'flex', gap: 14, alignItems: 'flex-start' }}>
              <span className="pf-mono" style={{ flex: 'none', width: 52, textAlign: 'center', fontSize: 10, lineHeight: 1.3, color: '#6c6e70' }}>
                {dateShortWIB(i.occurred_on)}
              </span>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{i.what}</span>
                  <span className="pf-mono" style={{ fontSize: 9.5, padding: '3px 6px', borderRadius: 5, background: '#eef0f1', color: '#4a4c4e' }}>
                    {i.source === 'parent' ? 'DI LUAR LATIHAN' : 'LATIHAN'}
                  </span>
                </div>
                {i.care && <span style={{ fontSize: 13, color: '#4a4c4e' }}>{i.care}</span>}
              </div>
              <span className="pf-mono" style={{ flex: 'none', fontSize: 10, letterSpacing: '0.04em', padding: '4px 8px', borderRadius: 6, background: bg, color: fg }}>{st}</span>
            </li>
          )
        })}
        {detail.injuries.length === 0 && (
          <li style={{ border: '1px dashed #c9cacb', borderRadius: 14, padding: 18, textAlign: 'center', fontSize: 13, color: '#6c6e70' }}>Belum ada catatan cedera.</li>
        )}
      </ol>
    </section>
  )
}

/**
 * Viewer foto di tab "Informasi umum" (`sec.showPhoto` desain): panah
 * sebelumnya/berikutnya (nonaktif bila <2 foto), lencana "FOTO DEFAULT",
 * hitungan "FOTO n / N" / "BELUM ADA FOTO", dan checkbox untuk menjadikan
 * foto yang ditampilkan sebagai foto default.
 */
function PhotoViewer({
  athleteId,
  cover,
  initials,
  onOpenGallery,
}: {
  athleteId: string
  cover: { id: string } | null
  initials: string
  onOpenGallery?: () => void
}) {
  const photosQuery = usePhotos(athleteId)
  const [index, setIndex] = useState<number | null>(null)
  const setCoverMutation = useSetCoverPhoto(athleteId)
  const photos = useMemo(() => photosQuery.data ?? [], [photosQuery.data])
  const n = photos.length

  if (photosQuery.isLoading) {
    return (
      <div style={{ flex: '0 0 200px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="pf-skel pf-pv-box" aria-hidden="true" />
        <Skel width={70} height={10} />
      </div>
    )
  }

  const coverIdx = cover ? photos.findIndex((p) => p.id === cover.id) : -1
  const curIdx = n === 0 ? 0 : index == null ? Math.max(0, coverIdx) : ((index % n) + n) % n
  const current = photos[curIdx]
  const isCover = !!current && !!cover && current.id === cover.id

  return (
    <div style={{ flex: '0 0 200px', display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="pf-pv-box" style={{ border: `1.5px solid ${isCover ? '#d8452a' : '#e2e3e3'}` }}>
        {current ? (
          <AuthedImage
            path={`/family/athletes/${athleteId}/photos/${current.id}/file?size=full`}
            alt={`Foto ${curIdx + 1}`}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
            <span aria-hidden="true" style={{ width: 72, height: 72, borderRadius: '50%', background: '#7d7f81', color: '#ffffff', display: 'grid', placeItems: 'center', fontSize: 22, fontWeight: 600 }}>
              {initials}
            </span>
          </div>
        )}
        {isCover && <span className="pf-badge-cover">FOTO DEFAULT</span>}
        {n >= 1 && (
          <>
            <button type="button" className="pf-pv-arrow" style={{ left: 8 }} disabled={n < 2} aria-label="Foto sebelumnya" onClick={() => setIndex(curIdx - 1)}>
              <svg aria-hidden="true" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="#1b1c1e" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
            </button>
            <button type="button" className="pf-pv-arrow" style={{ right: 8 }} disabled={n < 2} aria-label="Foto berikutnya" onClick={() => setIndex(curIdx + 1)}>
              <svg aria-hidden="true" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="#1b1c1e" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
            </button>
          </>
        )}
      </div>
      <span className="pf-mono" style={{ fontSize: 10, color: '#6c6e70', textAlign: 'center' }}>
        {n ? `FOTO ${curIdx + 1} / ${n}` : 'BELUM ADA FOTO'}
      </span>
      {current && (
        <label className="pf-checkbox-row">
          <input
            type="checkbox"
            checked={isCover}
            disabled={isCover || setCoverMutation.isPending}
            onChange={() => setCoverMutation.mutate(current.id)}
            style={{ width: 16, height: 16, accentColor: '#1b1c1e', margin: 0 }}
          />
          Jadikan foto default
        </label>
      )}
      {onOpenGallery && (
        <button type="button" className="pf-btn-ghost" onClick={onOpenGallery}>
          Kelola galeri
        </button>
      )}
    </div>
  )
}

const DOCUMENT_ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf'

/** Satu baris dokumen: meta mono, pil status, aksi Lihat/Unggah atau Ganti+Hapus, + form tanggal khusus surat sehat. */
function DocumentRow({ doc, athleteId }: { doc: DocumentItem; athleteId: string }) {
  const updateMutation = useUpdateDocument(athleteId)
  const deleteMutation = useDeleteDocument(athleteId)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState('')
  const [healthFormOpen, setHealthFormOpen] = useState(false)
  const [validUntil, setValidUntil] = useState(doc.file?.valid_until ?? '')
  const pill = documentStatusPill(doc)
  const meta = documentMeta(doc)
  const isHealthLetter = doc.key === 'health_letter'

  // doc.file berubah (unggah baru / dihapus) tanpa DocumentRow remount (key
  // tetap doc.key) — tanpa ini, "Berlaku sampai" lokal tetap basi: hapus
  // surat sehat lalu "Unggah" lagi akan ter-prefill tanggal lama yang sudah
  // tidak relevan, bukan kosong.
  useEffect(() => {
    setValidUntil(doc.file?.valid_until ?? '')
  }, [doc.file?.valid_until])

  function submitFile(file: File) {
    const err = validateUploadFile(file, 'document')
    if (err) {
      setError(err)
      return
    }
    if (isHealthLetter) {
      if (!validUntil) {
        setError('Isi tanggal "Berlaku sampai" dulu.')
        return
      }
      const dateErr = validUntilError(validUntil)
      if (dateErr) {
        setError(dateErr)
        return
      }
    }
    setError('')
    updateMutation.mutate(
      { key: doc.key, file, validUntil: isHealthLetter ? validUntil : undefined },
      {
        onSuccess: () => setHealthFormOpen(false),
        onError: (err) => setError(apiMessage(err, 'Gagal mengunggah dokumen.')),
      },
    )
  }

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) submitFile(file)
  }

  async function onLihat() {
    try {
      await openAuthedFileInNewTab(`/family/athletes/${athleteId}/documents/${doc.key}/file`)
    } catch {
      setError('Gagal membuka file.')
    }
  }

  return (
    <li className="pf-doc-row">
      <span style={{ flex: '1 1 160px', minWidth: 0 }}>
        {doc.label}
        <br />
        <span className="pf-mono" style={{ fontSize: 10, color: '#6c6e70' }}>{meta}</span>
      </span>
      <span className="pf-pill" style={{ background: pill.bg, color: pill.fg }}>{pill.label}</span>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        {doc.file && (
          <button type="button" className="pf-btn-ghost" onClick={onLihat}>
            Lihat
          </button>
        )}
        {isHealthLetter ? (
          !healthFormOpen && (
            <button
              type="button"
              className={doc.file ? 'pf-btn-ghost' : 'pf-btn-primary'}
              onClick={() => {
                setHealthFormOpen(true)
                setError('')
              }}
            >
              {doc.file ? 'Ganti' : 'Unggah'}
            </button>
          )
        ) : (
          <label
            className={`pf-file-label ${doc.file ? 'pf-btn-ghost' : 'pf-btn-primary'}`}
            data-disabled={updateMutation.isPending || undefined}
          >
            {updateMutation.isPending ? 'Mengunggah…' : doc.file ? 'Ganti' : 'Unggah'}
            <input type="file" accept={DOCUMENT_ACCEPT} onChange={onPick} disabled={updateMutation.isPending} />
          </label>
        )}
        {doc.file && !confirmDelete && (
          <button type="button" className="pf-btn-ghost" style={{ color: '#b53a22' }} onClick={() => setConfirmDelete(true)}>
            Hapus
          </button>
        )}
        {confirmDelete && (
          <>
            <span style={{ fontSize: 12, color: '#6c6e70' }}>Yakin hapus?</span>
            <button
              type="button"
              className="pf-btn-ghost"
              style={{ color: '#b53a22' }}
              onClick={() => deleteMutation.mutate(doc.key, { onSettled: () => setConfirmDelete(false) })}
            >
              Ya, hapus
            </button>
            <button type="button" className="pf-btn-ghost" onClick={() => setConfirmDelete(false)}>
              Batal
            </button>
          </>
        )}
      </div>
      {isHealthLetter && healthFormOpen && (
        <div style={{ flexBasis: '100%', display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', border: '1.5px solid #d8452a', borderRadius: 10, padding: '8px 10px' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
            Berlaku sampai
            <input type="date" className="pf-fld" value={validUntil} max={maxValidUntilISOWIB()} onChange={(e) => setValidUntil(e.target.value)} />
          </label>
          <label className="pf-file-label pf-btn-primary" data-disabled={updateMutation.isPending || !validUntil || undefined}>
            {updateMutation.isPending ? 'Mengunggah…' : 'Pilih file'}
            <input type="file" accept={DOCUMENT_ACCEPT} onChange={onPick} disabled={updateMutation.isPending || !validUntil} />
          </label>
          <button
            type="button"
            className="pf-btn-ghost"
            onClick={() => {
              setHealthFormOpen(false)
              setError('')
            }}
          >
            Batal
          </button>
        </div>
      )}
      {error && (
        <span role="alert" style={{ flexBasis: '100%', fontSize: 11, color: '#c0402a' }}>
          {error}
        </span>
      )}
    </li>
  )
}

function DokumenIzin({ detail, athleteId }: { detail: FamilyAthleteDetail; athleteId: string }) {
  const mutation = useSetConsent(athleteId)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14, alignItems: 'start' }}>
      <section aria-labelledby="pf-dk" className="pf-card">
        <h2 id="pf-dk" style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Dokumen</h2>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column' }}>
          {detail.documents.map((d) => (
            <DocumentRow key={d.key} doc={d} athleteId={athleteId} />
          ))}
        </ul>
      </section>
      <section aria-labelledby="pf-iz" className="pf-card">
        <h2 id="pf-iz" style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Izin &amp; persetujuan</h2>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column' }}>
          {CONSENT_META.map((c) => {
            const on = detail.consents[c.kind].granted
            return (
              <li key={c.kind} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '9px 0', borderTop: '1px solid #f0f0f0' }}>
                <span style={{ flex: 1, fontSize: 13 }}>
                  {c.label}
                  <br />
                  <span style={{ fontSize: 11, color: '#6c6e70' }}>{c.hint}</span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={c.label}
                  className="pf-switch"
                  style={{ background: on ? '#1f7d52' : '#c9cacb', justifyContent: on ? 'flex-end' : 'flex-start' }}
                  disabled={mutation.isPending}
                  onClick={() => mutation.mutate({ kind: c.kind as ConsentKind, granted: !on })}
                >
                  <span />
                </button>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}

/** Satu kartu foto di grid Galeri: lencana FOTO UTAMA, mono "when", toggle sampul, hapus dengan konfirmasi inline. */
function GalleryPhoto({ photo, athleteId, first, index }: { photo: PhotoItem; athleteId: string; first: string; index: number }) {
  const setCoverMutation = useSetCoverPhoto(athleteId)
  const deleteMutation = useDeletePhoto(athleteId)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const when = `DIUNGGAH ${monthYearShortUpperWIB(photo.uploaded_at)}`
  const on = photo.is_cover

  return (
    <figure className="pf-gl-figure" style={{ borderColor: on ? '#d8452a' : '#e2e3e3' }}>
      <div className="pf-gl-img-wrap">
        <AuthedImage
          path={`/family/athletes/${athleteId}/photos/${photo.id}/file?size=thumb`}
          alt={`Foto ${first} ${index + 1}`}
          style={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover' }}
        />
        {on && <span className="pf-badge-cover">FOTO UTAMA</span>}
      </div>
      <figcaption style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="pf-mono" style={{ fontSize: 10, color: '#6c6e70' }}>{when}</span>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="pf-btn-ghost"
            style={{ flex: 1, background: on ? '#1b1c1e' : '#ffffff', color: on ? '#ffffff' : '#1b1c1e' }}
            aria-pressed={on}
            disabled={on || setCoverMutation.isPending}
            onClick={() => setCoverMutation.mutate(photo.id)}
          >
            {on ? 'Foto utama' : 'Jadikan foto utama'}
          </button>
          {!confirmDelete ? (
            <button type="button" className="pf-icon-btn" aria-label={`Hapus foto ${index + 1}`} onClick={() => setConfirmDelete(true)}>
              <svg aria-hidden="true" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="#4a4c4e" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>
            </button>
          ) : (
            <>
              <span style={{ fontSize: 11, color: '#6c6e70', alignSelf: 'center' }}>Yakin?</span>
              <button type="button" className="pf-btn-ghost" style={{ color: '#b53a22' }} onClick={() => deleteMutation.mutate(photo.id, { onSettled: () => setConfirmDelete(false) })}>
                Ya, hapus
              </button>
              <button type="button" className="pf-btn-ghost" onClick={() => setConfirmDelete(false)}>
                Batal
              </button>
            </>
          )}
        </div>
      </figcaption>
    </figure>
  )
}

function Galeri({ first, athleteId }: { first: string; athleteId: string }) {
  const photosQuery = usePhotos(athleteId)
  const uploadMutation = useUploadPhoto(athleteId)
  const [progressText, setProgressText] = useState('')
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)
  const photos = photosQuery.data ?? []

  async function addPhotos(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (files.length === 0) return
    // Pertahanan kedua di luar atribut `disabled` pada <input>: event
    // `change` tetap bisa terpicu secara programatik pada elemen disabled
    // (mis. dispatchEvent langsung / alat uji) — tanpa guard ini, unggah
    // tetap berjalan walau kontrol UI sudah terlihat nonaktif.
    if (photos.length >= GALLERY_PHOTO_LIMIT) return
    setError('')
    setUploading(true)
    // Kontrak: satu per request, BERURUTAN (bukan Promise.all) — dan BERHENTI
    // (bukan lanjut mencoba sisanya) begitu server membalas PHOTO_LIMIT.
    // Batas 20 adalah sumber kebenaran SERVER (409 PHOTO_LIMIT): tombol di
    // bawah sudah dinonaktifkan begitu `photos.length` lokal mencapai 20,
    // tapi di dalam loop ini kita tidak menghitung ulang sendiri — count
    // lokal bisa basi (race antar tab/perangkat), jadi tiap file tetap
    // dikirim ke server dan server-lah yang memutuskan kapan 409 terjadi.
    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      setProgressText(`Mengunggah ${i + 1} dari ${files.length}…`)
      const typeErr = validateUploadFile(file, 'image')
      if (typeErr) {
        setError(typeErr)
        continue
      }
      try {
        await uploadMutation.mutateAsync(file)
      } catch (err) {
        if (apiCode(err) === 'PHOTO_LIMIT') {
          setError(apiMessage(err, 'Maksimal 20 foto per anak. Hapus foto lama dulu.'))
          break
        }
        setError(apiMessage(err, 'Gagal mengunggah foto.'))
      }
    }
    setUploading(false)
    setProgressText('')
  }

  const atLimit = photos.length >= GALLERY_PHOTO_LIMIT

  return (
    <section aria-labelledby="pf-gl" className="pf-card">
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
        <span aria-hidden="true" style={{ width: 32, height: 32, borderRadius: 10, background: '#eef0f1', display: 'grid', placeItems: 'center', flex: 'none' }}>
          <Icon name="photo" />
        </span>
        <div style={{ flex: 1, minWidth: 200 }}>
          <h2 id="pf-gl" style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Galeri {first}</h2>
          <span style={{ fontSize: 12, color: '#6c6e70' }}>Foto utama membantu coach mengenali anak.</span>
        </div>
        <label className="pf-file-label" data-disabled={uploading || atLimit || undefined}>
          ＋ Tambah foto
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={addPhotos} disabled={uploading || atLimit} />
        </label>
      </div>
      {progressText && (
        <span role="status" style={{ fontSize: 12, color: '#6c6e70' }}>
          {progressText}
        </span>
      )}
      {error && (
        <span role="alert" style={{ fontSize: 12, color: '#c0402a' }}>
          {error}
        </span>
      )}
      {photosQuery.isLoading ? (
        <div className="pf-gallery-grid">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="pf-skel" style={{ aspectRatio: '1 / 1', borderRadius: 14 }} aria-hidden="true" />
          ))}
        </div>
      ) : (
        <div className="pf-gallery-grid">
          {photos.map((p, i) => (
            <GalleryPhoto key={p.id} photo={p} athleteId={athleteId} first={first} index={i} />
          ))}
        </div>
      )}
      {!photosQuery.isLoading && photos.length === 0 && (
        <div style={{ border: '1px dashed #c9cacb', borderRadius: 14, padding: 24, textAlign: 'center', fontSize: 13, color: '#6c6e70' }}>
          Belum ada foto. Tambahkan foto agar coach mudah mengenali {first}.
        </div>
      )}
      <span className="pf-mono" style={{ fontSize: 10, letterSpacing: '0.03em', color: '#6c6e70' }}>
        TERLIHAT OLEH ORANG TUA · PUBLIKASI MENGIKUTI IZIN FOTO &amp; VIDEO
      </span>
    </section>
  )
}

function HeaderCard({ detail, color }: { detail: FamilyAthleteDetail; color: string }) {
  const levelFull = detail.level ?? 'Ditentukan setelah sesi coba'
  const levelShort = detail.level ?? 'Setelah sesi coba'
  const coach = detail.coach ?? '—'
  const joinedFull = `Mendaftar ${monthYearLongWIB(detail.submitted_at)}`
  const joinedShort = monthYearWIB(detail.submitted_at)
  const nowrap: React.CSSProperties = { margin: 0, fontSize: 13, whiteSpace: 'nowrap' }
  return (
    <div className="pf-card" style={{ borderRadius: 20 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 14 }}>
        <KidAvatarCircle
          size={56}
          fontSize={18}
          color={color}
          initials={detail.initials}
          path={detail.cover ? `/family/athletes/${detail.id}/photos/${detail.cover.id}/file?size=thumb` : null}
          testId="kid-avatar-header"
        />
        <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '8px 18px', flex: 1 }}>
          <div><dt style={{ fontSize: 11, color: '#6c6e70' }}>No. pendaftaran</dt><dd className="pf-mono" style={nowrap}>{detail.reg_no}</dd></div>
          <div><dt style={{ fontSize: 11, color: '#6c6e70' }}>Level</dt><dd style={nowrap} title={levelFull} aria-label={levelFull}>{levelShort}</dd></div>
          <div><dt style={{ fontSize: 11, color: '#6c6e70' }}>Kelas</dt><dd style={nowrap}>{detail.program.name}</dd></div>
          <div><dt style={{ fontSize: 11, color: '#6c6e70' }}>Coach</dt><dd style={nowrap}>{coach}</dd></div>
          <div><dt style={{ fontSize: 11, color: '#6c6e70' }}>Bergabung</dt><dd style={nowrap} title={joinedFull} aria-label={joinedFull}>{joinedShort}</dd></div>
          <div><dt style={{ fontSize: 11, color: '#6c6e70' }}>Usia</dt><dd style={nowrap}>{detail.age} tahun</dd></div>
        </dl>
      </div>
    </div>
  )
}

/** Blok abu-abu generik untuk status memuat — ukuran tetap supaya tidak ada "layout jump" saat data asli datang. */
function Skel({ width, height = 14, radius = 6 }: { width: number | string; height?: number; radius?: number }) {
  return <div className="pf-skel" style={{ width, height, borderRadius: radius }} aria-hidden="true" />
}

/** Kerangka kartu anak (HeaderCard) + tablist + satu kartu bagian, dipakai saat `detailQuery` masih memuat. */
function ContentSkeleton() {
  return (
    <>
      <div className="pf-card" style={{ borderRadius: 20 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 14 }}>
          <div className="pf-skel" style={{ width: 56, height: 56, borderRadius: '50%' }} aria-hidden="true" />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '8px 18px', flex: 1 }}>
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <Skel width={70} height={10} />
                <Skel width={90} height={13} />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="pf-tablist">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skel key={i} width={92} height={32} radius={12} />
        ))}
      </div>
      <section className="pf-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div className="pf-skel" style={{ width: 32, height: 32, borderRadius: 10 }} aria-hidden="true" />
          <Skel width={140} height={16} />
        </div>
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="pf-row">
            <Skel width={100} height={12} />
            <Skel width="60%" height={13} />
          </div>
        ))}
      </section>
    </>
  )
}

/** Status gagal generik (pesan server + tombol "Coba lagi" yang memuat ulang). */
function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="pf-card"
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 12, maxWidth: 420 }}
    >
      <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Gagal memuat</h2>
      <p style={{ margin: 0, fontSize: 14, color: '#6c6e70' }}>{message}</p>
      <button type="button" className="pf-btn-dark" onClick={onRetry}>
        Coba lagi
      </button>
    </div>
  )
}

/** Kerangka halaman penuh (sidebar + header + kartu), dipakai sebelum daftar anak diketahui. */
function PageSkeleton() {
  return (
    <div className="pf-shell">
      <aside className="pf-sb" aria-hidden="true">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '4px 8px' }}>
          <Skel width={110} height={16} />
        </div>
        <div className="pf-sb-nav">
          {Array.from({ length: 10 }).map((_, i) => (
            <Skel key={i} width="100%" height={44} radius={14} />
          ))}
        </div>
      </aside>
      <main className="pf-main">
        <header style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <Skel width={220} height={11} />
          <Skel width={320} height={40} radius={8} />
          <Skel width={420} height={14} />
        </header>
        <ContentSkeleton />
      </main>
    </div>
  )
}

function ProfilAnakContent({ list, athleteId }: { list: Array<{ id: string; first_name: string; initials: string; is_self: boolean; cover_photo_id?: string | null }>; athleteId: string }) {
  const [params, setParams] = useSearchParams()
  const detailQuery = useFamilyAthlete(athleteId)
  const tabParam = params.get('tab')
  const [tab, setTab] = useState(tabParam === 'keluarga' ? 'keluarga' : 'umum')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const isDrawer = useIsDrawer()
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const drawerPanelRef = useRef<HTMLDivElement | null>(null)
  const drawerToggleRef = useRef<HTMLButtonElement | null>(null)
  const drawerWasOpenRef = useRef(false)

  function drawerFocusables(panel: HTMLElement): HTMLElement[] {
    return Array.from(
      panel.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    )
  }

  // Laci (≤1023px), seperti dialog modal APG: pindahkan fokus ke elemen
  // terfokus pertama saat dibuka, jebak Tab/Shift+Tab di dalam panel,
  // Escape menutup, kunci gulir latar belakang selama terbuka.
  useEffect(() => {
    if (!isDrawer || !drawerOpen) return
    const panel = drawerPanelRef.current
    if (!panel) return
    const items = drawerFocusables(panel)
    items[0]?.focus()

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        setDrawerOpen(false)
        return
      }
      if (e.key !== 'Tab' || !panel) return
      const items = drawerFocusables(panel)
      if (items.length === 0) return
      const first = items[0]
      const last = items[items.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [isDrawer, drawerOpen])

  // Fokus kembali ke tombol "☰ Menu" begitu laci ditutup (lewat Escape,
  // klik backdrop, atau cara lain) — bukan hilang ke <body>.
  useEffect(() => {
    if (drawerWasOpenRef.current && !drawerOpen) {
      drawerToggleRef.current?.focus()
    }
    drawerWasOpenRef.current = drawerOpen
  }, [drawerOpen])

  // Jaga tab aktif selalu terlihat SEPENUHNYA di dalam strip (gulir
  // horizontal saja — tidak pernah menggulir halaman secara vertikal), baik
  // saat mount (mis. ?tab=keluarga, termasuk begitu kerangka/skeleton
  // selesai dan tab sungguhan baru terpasang ke DOM) maupun saat ganti tab.
  // Catatan: scrollIntoView({inline:'nearest'}) bawaan browser hanya
  // menjamin SATU sisi elemen masuk ke area terlihat (bukan keduanya), jadi
  // dihitung manual supaya sisi kiri & kanan tab sama-sama di dalam strip.
  useEffect(() => {
    const scrollActiveIntoView = () => {
      const el = tabRefs.current[tab]
      const strip = el?.parentElement
      if (!el || !strip) return
      const elRect = el.getBoundingClientRect()
      const stripRect = strip.getBoundingClientRect()
      if (elRect.left < stripRect.left) {
        strip.scrollLeft -= stripRect.left - elRect.left
      } else if (elRect.right > stripRect.right) {
        strip.scrollLeft += elRect.right - stripRect.right
      }
    }
    scrollActiveIntoView()
    // Font kustom (Geist) bisa memuat belakangan dan menggeser lebar tab
    // (FOUT) setelah pengukuran pertama — ukur ulang begitu font stabil.
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(scrollActiveIntoView)
    }
  }, [tab, detailQuery.isLoading])

  useEffect(() => {
    if (tabParam === 'keluarga') setTab('keluarga')
  }, [tabParam, athleteId])

  // ?anak= basi (anak sudah dihapus/dipindah akun lain) → server membalas
  // 404 ATHLETE_NOT_FOUND. Lepas parameter supaya halaman induk otomatis
  // jatuh ke anak pertama, alih-alih diam di kerangka selamanya.
  useEffect(() => {
    if (detailQuery.isError && apiCode(detailQuery.error) === 'ATHLETE_NOT_FOUND') {
      setParams(
        (p) => {
          const next = new URLSearchParams(p)
          next.delete('anak')
          return next
        },
        { replace: true },
      )
    }
  }, [detailQuery.isError, detailQuery.error, setParams])

  if (detailQuery.isError) {
    if (apiCode(detailQuery.error) === 'ATHLETE_NOT_FOUND') {
      // Sedang dialihkan ke anak pertama (lihat efek di atas) — tampilkan
      // kerangka, bukan status gagal, supaya tidak berkedip sesaat.
      return (
        <div className="pf-shell">
          {!isDrawer && <Sidebar athletes={list} />}
          <main className="pf-main">
            <ContentSkeleton />
          </main>
        </div>
      )
    }
    return (
      <div className="pf-shell">
        {!isDrawer && <Sidebar athletes={list} />}
        <main className="pf-main">
          <ErrorState
            message={apiMessage(detailQuery.error, 'Gagal memuat profil anak.')}
            onRetry={() => void detailQuery.refetch()}
          />
        </main>
      </div>
    )
  }

  if (detailQuery.isLoading || !detailQuery.data) {
    return (
      <div className="pf-shell">
        {!isDrawer && <Sidebar athletes={list} />}
        <main className="pf-main">
          <ContentSkeleton />
        </main>
      </div>
    )
  }
  const detail = detailQuery.data
  const visibleTabs = TABS.filter((t) => !(t.key === 'sekolah' && detail.is_self))
  const kidColor = (id: string) => kidColorAt(list.findIndex((k) => k.id === id))

  function selectAthlete(id: string) {
    setParams((p) => {
      const next = new URLSearchParams(p)
      next.set('anak', id)
      return next
    })
  }

  // APG tabs pattern — roving tabindex + aktivasi otomatis: fokus
  // mengikuti pilihan (ArrowLeft/Right menggulung, Home/End ke ujung,
  // tab yang dipilih langsung aktif, bukan menunggu Enter/Space).
  function moveTab(key: string) {
    setTab(key)
    tabRefs.current[key]?.focus()
  }

  function onTabKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    let nextIndex = index
    if (e.key === 'ArrowLeft') nextIndex = (index - 1 + visibleTabs.length) % visibleTabs.length
    else if (e.key === 'ArrowRight') nextIndex = (index + 1) % visibleTabs.length
    else if (e.key === 'Home') nextIndex = 0
    else if (e.key === 'End') nextIndex = visibleTabs.length - 1
    moveTab(visibleTabs[nextIndex].key)
  }

  return (
    <div className="pf-shell">
      {isDrawer ? (
        <div className="pf-drawer" data-open={drawerOpen || undefined} hidden={!drawerOpen}>
          <div className="pf-drawer__backdrop" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
          <div className="pf-drawer__panel" ref={drawerPanelRef} role="dialog" aria-modal="true" aria-label="Menu navigasi">
            <Sidebar athletes={list} />
          </div>
        </div>
      ) : (
        <Sidebar athletes={list} />
      )}
      <main className="pf-main">
        {isDrawer && (
          <button type="button" ref={drawerToggleRef} className="pf-drawer-toggle" onClick={() => setDrawerOpen(true)} aria-label="Buka menu">
            ☰ Menu
          </button>
        )}
        <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span className="pf-mono" style={{ fontSize: 11, letterSpacing: '0.1em', color: '#6c6e70' }}>PROFIL · DATA DIRI · KESEHATAN · CEDERA</span>
            <h1 style={{ margin: 0, fontSize: 40, fontWeight: 600, letterSpacing: '-0.03em', lineHeight: 1.05 }}>
              {detail.is_self ? 'Profil saya' : `Profil ${detail.first_name}`}
            </h1>
            <span style={{ fontSize: 14, color: '#4a4c4e' }}>
              {detail.is_self ? 'Perubahan data kesehatan langsung terlihat oleh coach kelas.' : 'Dikelola oleh orang tua/wali. Perubahan data kesehatan langsung terlihat oleh coach kelas.'}
            </span>
          </div>
          {list.length > 1 && (
            <div role="group" aria-label="Pilih anak" style={{ display: 'flex', gap: 4, padding: 4, background: '#ffffff', border: '1px solid #e2e3e3', borderRadius: 16 }}>
              {list.map((k) => {
                const on = k.id === athleteId
                return (
                  <button
                    key={k.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => selectAthlete(k.id)}
                    style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 40, padding: '0 14px 0 6px', borderRadius: 12, border: 0, background: on ? '#1b1c1e' : 'transparent', color: on ? '#ffffff' : '#1b1c1e', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 600 }}
                  >
                    <KidAvatarCircle
                      size={28}
                      fontSize={11}
                      color={kidColor(k.id)}
                      initials={k.initials}
                      path={k.cover_photo_id ? `/family/athletes/${k.id}/photos/${k.cover_photo_id}/file?size=thumb` : null}
                      testId={`kid-avatar-chip-${k.id}`}
                    />
                    {k.first_name}
                  </button>
                )
              })}
            </div>
          )}
        </header>

        <HeaderCard detail={detail} color={kidColor(athleteId)} />

        <div role="tablist" aria-label="Bagian profil" className="pf-tablist">
          {visibleTabs.map((t, i) => {
            const on = tab === t.key
            return (
              <button
                key={t.key}
                ref={(el) => {
                  tabRefs.current[t.key] = el
                }}
                role="tab"
                aria-selected={on}
                tabIndex={on ? 0 : -1}
                className="pf-tab"
                style={{ background: on ? '#1b1c1e' : 'transparent', color: on ? '#ffffff' : '#1b1c1e', fontWeight: on ? 600 : 500 }}
                onClick={() => setTab(t.key)}
                onKeyDown={(e) => onTabKeyDown(e, i)}
              >
                {t.label}
                {t.key === 'galeri' && detail.photo_count > 0 && (
                  <span className="pf-mono" style={{ fontSize: 10, color: on ? '#d6d7d8' : '#6c6e70' }}>{detail.photo_count}</span>
                )}
              </button>
            )
          })}
        </div>

        {(tab === 'umum' || tab === 'sekolah' || tab === 'kesehatan' || tab === 'perlengkapan') && (
          <EditableSection
            section={tab === 'umum' ? 'general' : tab === 'sekolah' ? 'school' : tab === 'kesehatan' ? 'health' : 'gear'}
            detail={detail}
            athleteId={athleteId}
            onOpenGallery={tab === 'umum' ? () => setTab('galeri') : undefined}
          />
        )}
        {tab === 'keluarga' && <KeluargaAkses detail={detail} athleteId={athleteId} />}
        {tab === 'cedera' && <RiwayatCedera detail={detail} athleteId={athleteId} />}
        {tab === 'dokumen' && <DokumenIzin detail={detail} athleteId={athleteId} />}
        {tab === 'galeri' && <Galeri first={detail.first_name} athleteId={athleteId} />}
      </main>
    </div>
  )
}

export function ProfilAnakPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const athletesQuery = useFamilyAthletes()

  const list = useMemo(() => athletesQuery.data ?? [], [athletesQuery.data])
  const requestedId = params.get('anak')
  const activeId = (requestedId && list.some((a) => a.id === requestedId) ? requestedId : list[0]?.id) ?? null

  useEffect(() => {
    if (athletesQuery.isSuccess && list.length === 0) {
      navigate('/daftar', { replace: true })
    }
  }, [athletesQuery.isSuccess, list.length, navigate])

  // 401/403 (termasuk FORBIDDEN dari _me untuk akun non-pendaftar, mis.
  // staf/admin tanpa anak) → perlakukan sama seperti daftar kosong: ke
  // /daftar, bukan diam di kerangka selamanya.
  useEffect(() => {
    if (athletesQuery.isError) {
      const status = apiStatus(athletesQuery.error)
      if (status === 401 || status === 403) {
        navigate('/daftar', { replace: true })
      }
    }
  }, [athletesQuery.isError, athletesQuery.error, navigate])

  if (athletesQuery.isLoading) {
    return (
      <div className="pf">
        <PageSkeleton />
      </div>
    )
  }
  if (athletesQuery.isError) {
    const status = apiStatus(athletesQuery.error)
    if (status === 401 || status === 403) {
      // Sedang dialihkan ke /daftar (lihat efek di atas) — kerangka, bukan status gagal.
      return (
        <div className="pf">
          <PageSkeleton />
        </div>
      )
    }
    return (
      <div className="pf">
        <div className="pf-shell">
          <main className="pf-main">
            <ErrorState
              message={apiMessage(athletesQuery.error, 'Gagal memuat daftar anak.')}
              onRetry={() => void athletesQuery.refetch()}
            />
          </main>
        </div>
      </div>
    )
  }
  if (!activeId) {
    return (
      <div className="pf">
        <PageSkeleton />
      </div>
    )
  }

  return (
    <div className="pf">
      <ProfilAnakContent list={list} athleteId={activeId} />
    </div>
  )
}
