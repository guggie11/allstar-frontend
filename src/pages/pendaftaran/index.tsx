import { useEffect, useRef, useState, type RefObject } from 'react'
import { useSearchParams } from 'react-router-dom'
import axios from 'axios'
import { Loader2, Plus, Search, Trash2 } from 'lucide-react'
import type { ApiErrorBody } from '@/shared/api/types'
import {
  useCreateTrialSlot,
  useDeleteTrialSlot,
  useRecordAttendance,
  useRegistrationDetail,
  useRegistrationList,
  useRejectRegistration,
  useReviewCoaches,
  useRevokeFamilyMember,
  useScheduleTrial,
  useTrialSlots,
  useUpdateCapacity,
  useUpdateChecks,
  useUpdateTrialContact,
  useVenues,
} from '@/features/registration-review/queries'
import {
  REQUIRED_CHECKS,
  TABS,
  dateLong,
  dateReached,
  dateShort,
  experienceLabel,
  firstErrorKey,
  gearLabel,
  healthSummary,
  hm,
  initials,
  maxDateISOWIB,
  metaLine,
  pillOf,
  slotTitle,
  stepState,
  timeRange,
  todayISOWIB,
  todayLabelWIB,
  validateSlotForm,
  waitLabel,
} from '@/features/registration-review/model'
import type { SlotFormValues } from '@/features/registration-review/model'
import { REJECT_REASONS } from '@/features/registration-review/types'
import type { RegistrationDetail, RejectReason, ReviewChecks, StageFilter, TrialSlot } from '@/features/registration-review/types'
import './pendaftaran.css'

function apiMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const body = err.response?.data as ApiErrorBody | undefined
    return body?.error?.message ?? fallback
  }
  return fallback
}

function useDebounced(value: string, ms: number): string {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return debounced
}

/**
 * Pindahkan fokus (dan scroll ke posisinya) ke elemen ini begitu `value`
 * berubah dari kosong ke berisi — dipakai untuk alert error (supaya pembaca
 * layar langsung mengumumkannya) dan untuk pesan sukses/flash, mengikuti
 * pola `missingAlertRef` di src/pages/daftar/index.tsx.
 */
function useFocusOnChange<T extends HTMLElement>(value: string) {
  const ref = useRef<T>(null)
  useEffect(() => {
    if (value) ref.current?.focus()
  }, [value])
  return ref
}

const STEP_LABELS = ['Cek data', 'Sesi coba', 'Asesmen', 'Keputusan', 'Laporan']

export function PendaftaranPage() {
  const [params, setParams] = useSearchParams()
  const selectedId = params.get('id')
  const [tab, setTab] = useState<StageFilter>('semua')
  const [searchInput, setSearchInput] = useState('')
  const search = useDebounced(searchInput, 300)
  const [flash, setFlash] = useState('')
  const [autoSelected, setAutoSelected] = useState(false)

  // Tahap A tidak pernah menghasilkan tahap "keputusan" (lihat kontrak):
  // tab itu selalu tampil kosong, dan query-nya dimatikan (enabled:false) —
  // tidak ada permintaan sama sekali ke server saat tab ini aktif. Dipakai
  // 'semua' + '' sebagai kunci query supaya tetap berbagi cache dengan
  // tab "Semua" (dimuat saat halaman pertama kali dibuka) untuk angka KPI.
  const apiStage: StageFilter = tab === 'keputusan' ? 'semua' : tab
  const apiSearch = tab === 'keputusan' ? '' : search
  const listQuery = useRegistrationList(apiStage, apiSearch, tab !== 'keputusan')
  const list = tab === 'keputusan' ? [] : (listQuery.data?.items ?? [])
  const counts = listQuery.data?.counts

  useEffect(() => {
    if (!selectedId && !autoSelected && listQuery.data?.items.length) {
      setParams((p) => {
        const next = new URLSearchParams(p)
        next.set('id', listQuery.data!.items[0].id)
        return next
      }, { replace: true })
      setAutoSelected(true)
    }
  }, [selectedId, autoSelected, listQuery.data, setParams])

  function selectAthlete(id: string) {
    setFlash('')
    setParams((p) => {
      const next = new URLSearchParams(p)
      next.set('id', id)
      return next
    })
  }

  const detailQuery = useRegistrationDetail(selectedId)
  const detail = detailQuery.data

  const kpis: Array<{ n: string; stage: StageFilter; label: string; count: number; note: string; noteDanger: boolean }> = [
    { n: '01', stage: 'baru', label: 'Perlu dijadwalkan', count: counts?.baru ?? 0, note: `${counts?.baru_menunggu_2_hari ?? 0} menunggu ≥ 2 hari`, noteDanger: (counts?.baru_menunggu_2_hari ?? 0) > 0 },
    { n: '02', stage: 'jadwal', label: 'Sesi coba', count: counts?.jadwal ?? 0, note: 'terjadwal', noteDanger: false },
    { n: '03', stage: 'asesmen', label: 'Asesmen', count: counts?.asesmen ?? 0, note: 'diisi coach', noteDanger: false },
    { n: '04', stage: 'keputusan', label: 'Keputusan', count: 0, note: 'oleh Head Coach', noteDanger: false },
    { n: '05', stage: 'selesai', label: 'Selesai', count: counts?.selesai ?? 0, note: 'ditolak', noteDanger: false },
  ]

  return (
    <div className="pa-main" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span className="pa-mono" style={{ fontSize: 11, letterSpacing: '0.1em', color: '#6c6e70' }}>ANGGOTA · PENDAFTARAN</span>
          <h1 style={{ margin: 0, fontSize: 40, fontWeight: 600, letterSpacing: '-0.03em', lineHeight: 1.05 }}>Proses pendaftaran</h1>
        </div>
        <span className="pa-mono" style={{ fontSize: 11, color: '#6c6e70' }}>HARI INI · {todayLabelWIB()}</span>
      </header>

      <section aria-label="Ringkasan" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(170px, 100%), 1fr))', gap: 10 }}>
        {kpis.map((k) => {
          const on = tab === k.stage
          return (
            <button
              key={k.stage}
              type="button"
              onClick={() => setTab(on ? 'semua' : k.stage)}
              style={{ textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', color: '#1b1c1e', background: on ? '#ffffff' : '#f4f4f4', border: `1px solid ${on ? '#1b1c1e' : '#e2e3e3'}`, borderRadius: 16, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 6 }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#6c6e70' }}>
                <span className="pa-mono" style={{ fontSize: 10 }}>{k.n}</span>{k.label}
              </span>
              <span style={{ fontSize: 30, fontWeight: 600, letterSpacing: '-0.02em' }}>{k.count}</span>
              <span style={{ fontSize: 12, color: k.noteDanger ? '#c0402a' : '#6c6e70' }}>{k.note}</span>
            </button>
          )
        })}
      </section>

      <div style={{ background: '#f4f4f4', border: '1px solid #e2e3e3', borderRadius: 16, padding: '12px 14px', fontSize: 12, lineHeight: 1.5, color: '#4a4c4e' }}>
        <span className="pa-mono" style={{ fontSize: 10, letterSpacing: '0.08em', color: '#6c6e70', display: 'block', marginBottom: 4 }}>ALUR</span>
        Admin mengecek data dan menjadwalkan sesi coba. Coach menilai, Head Coach menetapkan level. Hasil tampil di akun orang tua.
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
        <section aria-label="Daftar pendaftar" style={{ flex: '1 1 320px', minWidth: 0, maxWidth: '100%', background: '#f4f4f4', border: '1px solid #e2e3e3', borderRadius: 20, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {TABS.map(([k, label]) => {
              const on = tab === k
              const count = k === 'semua' ? (counts?.semua ?? 0) : k === 'keputusan' ? 0 : (counts?.[k] ?? 0)
              return (
                <button
                  key={k}
                  type="button"
                  className="pa-tab"
                  aria-pressed={on}
                  onClick={() => setTab(k)}
                  style={{ border: 0, background: on ? '#1b1c1e' : 'transparent', color: on ? '#ffffff' : '#4a4c4e' }}
                >
                  {label} <span className="pa-mono" style={{ fontSize: 10, opacity: 0.7 }}>{count}</span>
                </button>
              )
            })}
          </div>
          <label className="pa-search">
            <Search size={15} strokeWidth={1.8} color="#6c6e70" aria-hidden="true" />
            <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Cari pendaftar</span>
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari nama atau no. REG…"
              style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', fontFamily: 'inherit', fontSize: 13, outline: 'none' }}
            />
          </label>
          {listQuery.isLoading && (
            <span role="status" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 12, fontSize: 13, color: '#6c6e70' }}>
              <Loader2 size={14} className="animate-spin" aria-hidden="true" /> Memuat daftar…
            </span>
          )}
          {!listQuery.isLoading && list.map((a) => {
            const on = a.id === selectedId
            const pill = pillOf(a)
            const wait = waitLabel(a)
            return (
              <button
                key={a.id}
                type="button"
                className="pa-item"
                onClick={() => selectAthlete(a.id)}
                aria-current={on}
                style={{ textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', color: '#1b1c1e', background: on ? '#ffffff' : 'transparent', border: `1.5px solid ${on ? '#d8452a' : 'transparent'}`, borderRadius: 14, padding: 12, display: 'flex', gap: 12, alignItems: 'flex-start' }}
              >
                <span style={{ width: 38, height: 38, flex: 'none', borderRadius: '50%', background: on ? '#1b1c1e' : '#e2e3e3', color: on ? '#ffffff' : '#4a4c4e', display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 600 }}>{initials(a.name)}</span>
                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ fontSize: 14, fontWeight: 600 }}>{a.name}</span>
                    <span className="pa-mono" style={{ fontSize: 10, color: '#6c6e70' }}>{a.reg_no.replace(/^REG-/, '')}</span>
                  </span>
                  <span style={{ fontSize: 12, color: '#6c6e70' }}>{metaLine(a)}</span>
                  <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 2 }}>
                    <span style={{ fontSize: 11, fontWeight: 600, padding: '3px 8px', borderRadius: 999, background: pill[1], color: pill[2] }}>{pill[0]}</span>
                    <span style={{ fontSize: 11, color: wait.color }}>{wait.text}</span>
                  </span>
                </span>
              </button>
            )
          })}
          {!listQuery.isLoading && list.length === 0 && (
            <p style={{ margin: 0, padding: 12, fontSize: 13, color: '#6c6e70' }}>Tidak ada pendaftar di tahap ini.</p>
          )}
        </section>

        <section aria-label="Detail pendaftar" style={{ flex: '999 1 560px', minWidth: 0, background: '#f4f4f4', border: '1px solid #e2e3e3', borderRadius: 20, padding: 18, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {!selectedId && !listQuery.isLoading && (
            <p style={{ margin: 0, fontSize: 14, color: '#6c6e70' }}>Pilih pendaftar dari daftar di kiri.</p>
          )}
          {selectedId && detailQuery.isLoading && (
            <span role="status" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#6c6e70' }}>
              <Loader2 size={14} className="animate-spin" aria-hidden="true" /> Memuat detail…
            </span>
          )}
          {detail && (
            <DetailPanel
              key={detail.id}
              detail={detail}
              flash={flash}
              setFlash={setFlash}
            />
          )}
        </section>
      </div>
    </div>
  )
}

function DetailPanel({
  detail,
  flash,
  setFlash,
}: {
  detail: RegistrationDetail
  flash: string
  setFlash: (s: string) => void
}) {
  const pill = pillOf(detail)
  const [rejectOpen, setRejectOpen] = useState(false)
  const flashRef = useFocusOnChange<HTMLDivElement>(flash)

  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 14 }}>
        <span style={{ width: 52, height: 52, flex: 'none', borderRadius: '50%', background: '#1b1c1e', color: '#ffffff', display: 'grid', placeItems: 'center', fontSize: 17, fontWeight: 600 }}>{initials(detail.name)}</span>
        <div style={{ flex: '1 1 240px', display: 'flex', flexDirection: 'column', gap: 3 }}>
          <h2 style={{ margin: 0, fontSize: 24, fontWeight: 600, letterSpacing: '-0.01em' }}>{detail.name}</h2>
          <span style={{ fontSize: 13, color: '#4a4c4e' }}>
            {detail.reg_no} · {detail.age} tahun · {detail.program.name} · didaftarkan {detail.parent.name} ({detail.parent.relation})
          </span>
        </div>
        <span style={{ fontSize: 12, fontWeight: 600, padding: '6px 10px', borderRadius: 999, background: pill[1], color: pill[2] }}>{pill[0]}</span>
      </div>

      <ol aria-label="Tahap proses" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 6 }}>
        {STEP_LABELS.map((label, i) => {
          const state = stepState(detail, i)
          const done = state === 'done'
          const now = state === 'now'
          return (
            <li key={label} aria-current={now ? 'step' : undefined} style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
              <span style={{ height: 4, borderRadius: 999, background: done ? '#2e9e6b' : now ? '#d8452a' : '#dcdddd' }} />
              <span className="pa-step-label" style={{ fontSize: 12, fontWeight: now ? 600 : 400, color: done || now ? '#1b1c1e' : '#6c6e70', overflowWrap: 'break-word' }}>
                <span className="pa-mono" style={{ fontSize: 10 }}>{String(i + 1).padStart(2, '0')}</span> {label}
              </span>
            </li>
          )
        })}
      </ol>

      {flash && (
        <div ref={flashRef} tabIndex={-1} role="status" style={{ background: '#e8f4ed', color: '#1f6b47', borderRadius: 12, padding: '10px 14px', fontSize: 13 }}>{flash}</div>
      )}

      {rejectOpen ? (
        <RejectPanel detail={detail} onClose={() => setRejectOpen(false)} onDone={(msg) => { setFlash(msg); setRejectOpen(false) }} />
      ) : (
        <>
          {detail.stage === 'baru' && <BaruStage detail={detail} onFlash={setFlash} onReject={() => setRejectOpen(true)} />}
          {detail.stage === 'jadwal' && <JadwalStage detail={detail} onFlash={setFlash} onReject={() => setRejectOpen(true)} />}
          {detail.stage === 'asesmen' && <AsesmenStage detail={detail} onReject={() => setRejectOpen(true)} />}
          {detail.stage === 'selesai' && <SelesaiStage detail={detail} />}
        </>
      )}
      <AkunKeluarga detail={detail} />
    </>
  )
}

/** Blok "Akun keluarga" — kontrak admin §5: daftar akun ayah/ibu + undangan
 * menunggu, dengan "Cabut akses" (konfirmasi inline, pola yang sama dengan
 * hapus slot khusus di BaruStage). */
function AkunKeluarga({ detail }: { detail: RegistrationDetail }) {
  const ownerId = detail.family.members.find((m) => m.is_owner)?.user_id ?? null
  const revoke = useRevokeFamilyMember(detail.id, ownerId)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [err, setErr] = useState('')

  return (
    <div className="pa-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h3 style={{ margin: 0, fontSize: 16 }}>Akun keluarga</h3>
      {err && <span role="alert" style={{ fontSize: 12, color: '#c0402a' }}>{err}</span>}
      {detail.family.members.map((m) => {
        const confirming = confirmId === m.user_id
        return (
          <div key={m.user_id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, border: '1px solid #e2e3e3', borderRadius: 12, padding: '10px 12px' }}>
            <span style={{ flex: '1 1 220px', display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                {m.name}{' '}
                {m.relation ? (
                  <span style={{ fontWeight: 400, color: '#4a4c4e' }}>· {m.relation}</span>
                ) : (
                  <span style={{ fontWeight: 400, color: '#9a9c9e', fontStyle: 'italic' }}>· Hubungan belum diisi</span>
                )}
              </span>
              <span style={{ fontSize: 12, color: '#6c6e70' }}>{m.email}</span>
            </span>
            <span className="pa-mono" style={{ fontSize: 9.5, padding: '3px 6px', borderRadius: 5, background: m.is_owner ? '#1b1c1e' : '#eef0f1', color: m.is_owner ? '#ffffff' : '#4a4c4e' }}>
              {m.is_owner ? 'AKUN UTAMA' : 'TERTAUT'}
            </span>
            {!m.is_owner && !confirming && (
              <button type="button" className="pa-btn2" style={{ color: '#b53a22', borderColor: '#f0cfc6' }} onClick={() => setConfirmId(m.user_id)}>
                Cabut akses
              </button>
            )}
            {!m.is_owner && confirming && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#fdf6f4', borderRadius: 10, padding: '6px 10px' }}>
                <span style={{ fontSize: 12 }}>Yakin cabut akses {m.name.split(' ')[0]}?</span>
                <button
                  type="button"
                  className="pa-btn2"
                  style={{ color: '#b53a22', borderColor: '#f0cfc6' }}
                  disabled={revoke.isPending}
                  onClick={() =>
                    revoke.mutate(m.user_id, {
                      onSuccess: () => setConfirmId(null),
                      onError: (e) => {
                        setConfirmId(null)
                        setErr(apiMessage(e, 'Akses gagal dicabut. Coba lagi.'))
                      },
                    })
                  }
                >
                  Ya, cabut
                </button>
                <button type="button" className="pa-btn2" onClick={() => setConfirmId(null)}>Batal</button>
              </div>
            )}
          </div>
        )
      })}
      {detail.family.invitation && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, border: '1px solid #e2e3e3', borderRadius: 12, padding: '10px 12px' }}>
          <span style={{ flex: '1 1 220px', display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>{detail.family.invitation.email} <span style={{ fontWeight: 400, color: '#4a4c4e' }}>· {detail.family.invitation.relation}</span></span>
            <span style={{ fontSize: 12, color: '#6c6e70' }}>Berlaku s/d {dateShort(detail.family.invitation.expires_at.slice(0, 10))}</span>
          </span>
          <span className="pa-mono" style={{ fontSize: 9.5, padding: '3px 6px', borderRadius: 5, background: '#fff3df', color: '#8a5a00' }}>UNDANGAN MENUNGGU</span>
        </div>
      )}
      {detail.family.members.length <= 1 && !detail.family.invitation && (
        <span style={{ fontSize: 12, color: '#6c6e70' }}>Belum ada orang tua kedua yang terhubung atau diundang.</span>
      )}
    </div>
  )
}

function BaruStage({ detail, onFlash, onReject }: { detail: RegistrationDetail; onFlash: (s: string) => void; onReject: () => void }) {
  const updateChecks = useUpdateChecks(detail.id)
  const [checks, setChecks] = useState<ReviewChecks>(detail.checks)
  useEffect(() => setChecks(detail.checks), [detail.checks])
  const [checkErr, setCheckErr] = useState('')
  const checkErrRef = useFocusOnChange<HTMLSpanElement>(checkErr)

  const [slotKey, setSlotKey] = useState('')
  const [coachId, setCoachId] = useState('')
  const [contacted, setContacted] = useState(false)
  const [scheduleErr, setScheduleErr] = useState('')
  const [capacityErr, setCapacityErr] = useState<Record<string, string>>({})
  const [capacityPending, setCapacityPending] = useState<Record<string, boolean>>({})
  const [addSlotOpen, setAddSlotOpen] = useState(false)
  const [deleteErr, setDeleteErr] = useState<Record<string, string>>({})
  const [deleteConfirmKey, setDeleteConfirmKey] = useState<string | null>(null)

  const slotsQuery = useTrialSlots(detail.id)
  const coachesQuery = useReviewCoaches()
  const capacityMutation = useUpdateCapacity(detail.id)
  const scheduleMutation = useScheduleTrial(detail.id)
  const deleteSlotMutation = useDeleteTrialSlot(detail.id)
  const scheduleErrRef = useFocusOnChange<HTMLDivElement>(scheduleErr)

  function changeCapacity(s: TrialSlot, next: number) {
    setCapacityErr((e) => ({ ...e, [s.key]: '' }))
    setCapacityPending((p) => ({ ...p, [s.key]: true }))
    const payload = s.custom
      ? { trial_session_id: s.trial_session_id!, capacity: next }
      : { program_slot_id: s.program_slot_id!, date: s.date, capacity: next }
    capacityMutation.mutate(payload, {
      onError: (err) => setCapacityErr((e) => ({ ...e, [s.key]: apiMessage(err, 'Kapasitas gagal diubah. Coba lagi.') })),
      onSettled: () => setCapacityPending((p) => ({ ...p, [s.key]: false })),
    })
  }

  function deleteSlot(s: TrialSlot) {
    setDeleteErr((e) => ({ ...e, [s.key]: '' }))
    deleteSlotMutation.mutate(s.trial_session_id!, {
      onSuccess: () => {
        setDeleteConfirmKey(null)
        if (slotKey === s.key) setSlotKey('')
      },
      onError: (err) => {
        setDeleteConfirmKey(null)
        setDeleteErr((e) => ({ ...e, [s.key]: apiMessage(err, 'Slot gagal dihapus. Coba lagi.') }))
      },
    })
  }

  async function toggleCheck(key: keyof ReviewChecks) {
    const prev = checks
    const next = { ...checks, [key]: !checks[key] }
    setChecks(next)
    setCheckErr('')
    try {
      await updateChecks.mutateAsync(next)
    } catch (err) {
      setChecks(prev)
      setCheckErr(apiMessage(err, 'Perubahan gagal disimpan. Coba lagi.'))
    }
  }

  const allChecked = checks.data && checks.setuju && checks.kontak && checks.sehat
  const missingParts: string[] = []
  if (!allChecked) missingParts.push('4 pengecekan data')
  if (!slotKey) missingParts.push('slot sesi coba')
  if (!coachId) missingParts.push('coach penilai')
  const canSchedule = missingParts.length === 0

  async function schedule() {
    if (!canSchedule) {
      setScheduleErr(`Lengkapi dulu: ${missingParts.join(', ')}.`)
      return
    }
    const slot = (slotsQuery.data ?? []).find((s) => s.key === slotKey)
    if (!slot) return
    setScheduleErr('')
    const payload = slot.custom
      ? { trial_session_id: slot.trial_session_id!, coach_id: coachId, contacted }
      : { program_slot_id: slot.program_slot_id!, date: slot.date, coach_id: coachId, contacted }
    try {
      await scheduleMutation.mutateAsync(payload)
      onFlash(`Sesi coba ${detail.name.split(' ')[0]} dijadwalkan ${dateShort(slot.date)} · ${timeRange(slot.start, slot.end)}. Jadwal tampil di akun orang tua; hubungi lewat telepon untuk konfirmasi.`)
    } catch (err) {
      setScheduleErr(apiMessage(err, 'Jadwal gagal disimpan. Coba lagi.'))
    }
  }

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-start' }}>
      <div className="pa-card" style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <h3 style={{ margin: 0, fontSize: 16 }}>1 · Cek data pendaftaran</h3>
          <span className="pa-mono" style={{ fontSize: 10, color: '#6c6e70' }}>MASUK {dateShort(detail.submitted_at.slice(0, 10)).toUpperCase()}</span>
        </div>
        <dl className="pa-kv">
          <dt>Tanggal lahir</dt><dd>{dateShort(detail.birth_date)} · {detail.age} tahun ({detail.age_category})</dd>
          <dt>Program diminati</dt><dd>{detail.program.name}</dd>
          <dt>Pengalaman</dt><dd>{experienceLabel(detail.experience)}{detail.previous_club ? ` · ${detail.previous_club}` : ''}</dd>
          <dt>Perlengkapan</dt><dd>{gearLabel(detail.gear)}</dd>
          <dt>Kesehatan</dt><dd style={{ color: healthSummary(detail) === 'Tidak ada catatan' ? '#1b1c1e' : '#b53a22' }}>{healthSummary(detail)}</dd>
          <dt>Orang tua</dt><dd>{detail.parent.name} ({detail.parent.relation})</dd>
          <dt>Handphone</dt><dd className="pa-mono"><a href={`tel:${detail.parent.phone}`}>{detail.parent.phone}</a></dd>
          <dt>Email</dt><dd>{detail.parent.email}</dd>
        </dl>
        <div style={{ borderTop: '1px solid #efefef', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {REQUIRED_CHECKS.map(([key, label]) => (
            <label key={key} className="pa-check-row" style={{ cursor: 'pointer' }}>
              <input type="checkbox" checked={checks[key]} onChange={() => void toggleCheck(key)} style={{ width: 17, height: 17, accentColor: '#1b1c1e' }} />
              {label}
            </label>
          ))}
          {checkErr && <span ref={checkErrRef} tabIndex={-1} role="alert" style={{ fontSize: 12, color: '#c0402a' }}>{checkErr}</span>}
        </div>
      </div>

      <div className="pa-card" data-testid="pa-schedule-card" style={{ flex: '1 1 300px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h3 style={{ margin: 0, fontSize: 16 }}>2 · Jadwalkan sesi coba</h3>
        <fieldset style={{ border: 0, margin: 0, padding: 0, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <legend style={{ fontSize: 13, fontWeight: 500, padding: 0, marginBottom: 8 }}>Pilih slot</legend>
          {slotsQuery.isLoading && <span style={{ fontSize: 13, color: '#6c6e70' }}>Memuat slot…</span>}
          {(slotsQuery.data ?? []).map((s) => {
            const on = slotKey === s.key
            const min = Math.max(1, s.booked)
            const canDelete = s.custom && s.booked === 0
            const confirming = deleteConfirmKey === s.key
            return (
              <div key={s.key} className="pa-slot-item" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div
                  className="pa-slot-row"
                  style={{ border: `1.5px solid ${on ? '#1b1c1e' : '#e2e3e3'}`, background: on ? '#f4f4f4' : '#ffffff' }}
                >
                  <label
                    className="pa-slot-label"
                    style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', alignItems: 'center', gap: 10, cursor: s.full ? 'not-allowed' : 'pointer', opacity: s.full ? 0.5 : 1 }}
                  >
                    <input
                      type="radio"
                      name="slot"
                      checked={on}
                      disabled={s.full}
                      onChange={() => setSlotKey(s.key)}
                      style={{ width: 17, height: 17, accentColor: '#1b1c1e', flex: 'none' }}
                    />
                    <span style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <span className="pa-slot-title" style={{ fontSize: 14, fontWeight: 600 }}>{slotTitle(s.date, s.start, s.end)}</span>
                      <span style={{ fontSize: 12, color: '#6c6e70', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span>{s.venue}{s.level_name ? ` · ${s.level_name}` : ''}</span>
                        {s.custom && (
                          <span className="pa-pill-custom">SLOT KHUSUS</span>
                        )}
                      </span>
                    </span>
                    <span className="pa-mono" style={{ fontSize: 11, color: s.full ? '#c0402a' : '#6c6e70', flex: 'none' }}>{s.booked}/{s.capacity}</span>
                  </label>
                  <div className="pa-slot-controls">
                    <CapacityStepper
                      capacity={s.capacity}
                      min={min}
                      disabled={capacityPending[s.key]}
                      onChange={(cap) => changeCapacity(s, cap)}
                    />
                    {canDelete && !confirming && (
                      <button
                        type="button"
                        className="pa-slot-delete"
                        aria-label={`Hapus slot khusus ${dateShort(s.date)} ${hm(s.start)}`}
                        onClick={() => setDeleteConfirmKey(s.key)}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
                {confirming && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#fdf6f4', borderRadius: 10, padding: '8px 10px' }}>
                    <span style={{ fontSize: 12, flex: 1 }}>Yakin hapus slot khusus ini?</span>
                    <button type="button" onClick={() => deleteSlot(s)} disabled={deleteSlotMutation.isPending} className="pa-btn2" style={{ color: '#b53a22', borderColor: '#f0cfc6' }}>Ya, hapus</button>
                    <button type="button" onClick={() => setDeleteConfirmKey(null)} className="pa-btn2">Batal</button>
                  </div>
                )}
                {capacityErr[s.key] && (
                  <span role="alert" style={{ fontSize: 12, color: '#c0402a' }}>{capacityErr[s.key]}</span>
                )}
                {deleteErr[s.key] && (
                  <span role="alert" style={{ fontSize: 12, color: '#c0402a' }}>{deleteErr[s.key]}</span>
                )}
              </div>
            )
          })}
          {!slotsQuery.isLoading && (slotsQuery.data ?? []).length === 0 && (
            <span style={{ fontSize: 13, color: '#6c6e70' }}>Tidak ada slot sesi coba tersedia 28 hari ke depan untuk program ini.</span>
          )}
          {addSlotOpen ? (
            <AddSlotForm
              onCancel={() => setAddSlotOpen(false)}
              onCreated={(slot) => {
                setSlotKey(slot.key)
                setAddSlotOpen(false)
                onFlash('Slot khusus dibuat.')
              }}
              athleteId={detail.id}
            />
          ) : (
            <button type="button" className="pa-btn2 pa-btn-icon" style={{ alignSelf: 'flex-start' }} onClick={() => setAddSlotOpen(true)}>
              <Plus size={14} /> Tambah slot
            </button>
          )}
        </fieldset>
        <label className="pa-lbl" htmlFor="pa-coach">Coach penilai
          <select id="pa-coach" className="pa-fld" value={coachId} onChange={(e) => setCoachId(e.target.value)}>
            <option value="">Pilih coach</option>
            {(coachesQuery.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>{c.name}{c.specialization ? ` · ${c.specialization}` : ''}</option>
            ))}
          </select>
        </label>
        <label className="pa-check-row">
          <input type="checkbox" checked={contacted} onChange={() => setContacted((v) => !v)} style={{ width: 17, height: 17, accentColor: '#1b1c1e' }} />
          Orang tua sudah dihubungi lewat telepon
        </label>
        {!canSchedule && <span style={{ fontSize: 12, color: '#6c6e70' }}>Lengkapi dulu: {missingParts.join(', ')}.</span>}
        {scheduleErr && <div ref={scheduleErrRef} tabIndex={-1} role="alert" style={{ background: '#fdece8', color: '#a2321d', borderRadius: 10, padding: '10px 12px', fontSize: 13 }}>{scheduleErr}</div>}
        <button type="button" onClick={() => void schedule()} disabled={!canSchedule || scheduleMutation.isPending} className="pa-btn" style={{ background: '#d8452a', color: '#ffffff' }}>
          {scheduleMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" style={{ marginRight: 8 }} />}
          Simpan jadwal sesi coba
        </button>
        <button type="button" onClick={onReject} className="pa-btn2" style={{ color: '#b53a22', borderColor: '#f0cfc6' }}>Tolak pendaftaran</button>
      </div>
    </div>
  )
}

function CapacityStepper({ capacity, min, onChange, disabled }: { capacity: number; min: number; onChange: (n: number) => void; disabled?: boolean }) {
  return (
    <div role="group" aria-label="Ubah kapasitas slot" style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
      <button type="button" aria-label="Kurangi kapasitas" disabled={disabled || capacity <= min} onClick={() => onChange(Math.max(min, capacity - 1))} className="pa-capacity-btn">−</button>
      <span className="pa-mono" style={{ fontSize: 11, minWidth: 18, textAlign: 'center' }}>{capacity}</span>
      <button type="button" aria-label="Tambah kapasitas" disabled={disabled || capacity >= 30} onClick={() => onChange(Math.min(30, capacity + 1))} className="pa-capacity-btn">+</button>
    </div>
  )
}

/**
 * Form inline "+ Tambah slot" — bikin slot sesi coba khusus (berlaku untuk
 * SEMUA program, bukan hanya pendaftar yang sedang dibuka). Validasi klien
 * mencerminkan kontrak server (lihat model.validateSlotForm); error server
 * (409 kembar, 422 lain) ditampilkan apa adanya dari `error.message`.
 */
function AddSlotForm({
  athleteId,
  onCreated,
  onCancel,
}: {
  athleteId: string
  onCreated: (slot: TrialSlot) => void
  onCancel: () => void
}) {
  const venuesQuery = useVenues()
  const createMutation = useCreateTrialSlot(athleteId)
  const [values, setValues] = useState<SlotFormValues>({ date: '', start: '', end: '', venueId: '', capacity: 6 })
  const [errors, setErrors] = useState<ReturnType<typeof validateSlotForm>>({})
  const [serverErr, setServerErr] = useState('')

  const dateRef = useRef<HTMLInputElement>(null)
  const startRef = useRef<HTMLInputElement>(null)
  const endRef = useRef<HTMLInputElement>(null)
  const venueRef = useRef<HTMLSelectElement>(null)
  const capacityRef = useRef<HTMLInputElement>(null)
  const serverErrRef = useFocusOnChange<HTMLDivElement>(serverErr)
  const fieldRefs: Record<string, RefObject<HTMLInputElement | HTMLSelectElement | null>> = {
    date: dateRef,
    start: startRef,
    end: endRef,
    venueId: venueRef,
    capacity: capacityRef,
  }

  function set<K extends keyof SlotFormValues>(key: K, value: SlotFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  async function submit() {
    const nextErrors = validateSlotForm(values)
    setErrors(nextErrors)
    const first = firstErrorKey(nextErrors)
    if (first) {
      fieldRefs[first]?.current?.focus()
      return
    }
    setServerErr('')
    try {
      const slot = await createMutation.mutateAsync({
        date: values.date,
        start: values.start,
        end: values.end,
        venue_id: values.venueId,
        capacity: values.capacity,
      })
      onCreated(slot)
    } catch (err) {
      setServerErr(apiMessage(err, 'Slot gagal dibuat. Coba lagi.'))
    }
  }

  const today = todayISOWIB()
  const max = maxDateISOWIB()

  return (
    <div className="pa-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }} aria-label="Tambah slot sesi coba khusus">
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <label className="pa-lbl" htmlFor="pa-slot-date" style={{ flex: '1 1 140px' }}>Tanggal
          <input
            ref={dateRef}
            id="pa-slot-date"
            type="date"
            className="pa-fld"
            min={today}
            max={max}
            value={values.date}
            onChange={(e) => set('date', e.target.value)}
            aria-invalid={Boolean(errors.date)}
            aria-describedby={errors.date ? 'pa-slot-date-err' : undefined}
          />
        </label>
        <label className="pa-lbl" htmlFor="pa-slot-start" style={{ flex: '1 1 110px' }}>Jam mulai
          <input
            ref={startRef}
            id="pa-slot-start"
            type="time"
            step={900}
            className="pa-fld"
            value={values.start}
            onChange={(e) => set('start', e.target.value)}
            aria-invalid={Boolean(errors.start)}
            aria-describedby={errors.start ? 'pa-slot-start-err' : undefined}
          />
        </label>
        <label className="pa-lbl" htmlFor="pa-slot-end" style={{ flex: '1 1 110px' }}>Jam selesai
          <input
            ref={endRef}
            id="pa-slot-end"
            type="time"
            step={900}
            className="pa-fld"
            value={values.end}
            onChange={(e) => set('end', e.target.value)}
            aria-invalid={Boolean(errors.end)}
            aria-describedby={errors.end ? 'pa-slot-end-err' : undefined}
          />
        </label>
      </div>
      {errors.date && <span id="pa-slot-date-err" role="alert" style={{ fontSize: 12, color: '#c0402a' }}>{errors.date}</span>}
      {errors.start && <span id="pa-slot-start-err" role="alert" style={{ fontSize: 12, color: '#c0402a' }}>{errors.start}</span>}
      {errors.end && <span id="pa-slot-end-err" role="alert" style={{ fontSize: 12, color: '#c0402a' }}>{errors.end}</span>}

      <label className="pa-lbl" htmlFor="pa-slot-venue">Tempat
        <select
          ref={venueRef}
          id="pa-slot-venue"
          className="pa-fld"
          value={values.venueId}
          onChange={(e) => set('venueId', e.target.value)}
          aria-invalid={Boolean(errors.venueId)}
          aria-describedby={errors.venueId ? 'pa-slot-venue-err' : undefined}
        >
          <option value="">Pilih tempat</option>
          {(venuesQuery.data ?? []).map((v) => (
            <option key={v.id} value={v.id}>{v.name}</option>
          ))}
        </select>
      </label>
      {errors.venueId && <span id="pa-slot-venue-err" role="alert" style={{ fontSize: 12, color: '#c0402a' }}>{errors.venueId}</span>}

      <label className="pa-lbl" htmlFor="pa-slot-capacity" style={{ maxWidth: 140 }}>Kapasitas
        <input
          ref={capacityRef}
          id="pa-slot-capacity"
          type="number"
          min={1}
          max={30}
          className="pa-fld"
          value={values.capacity}
          onChange={(e) => set('capacity', Number(e.target.value))}
          aria-invalid={Boolean(errors.capacity)}
          aria-describedby={errors.capacity ? 'pa-slot-capacity-err' : undefined}
        />
      </label>
      {errors.capacity && <span id="pa-slot-capacity-err" role="alert" style={{ fontSize: 12, color: '#c0402a' }}>{errors.capacity}</span>}

      {serverErr && <div ref={serverErrRef} tabIndex={-1} role="alert" style={{ background: '#fdece8', color: '#a2321d', borderRadius: 10, padding: '10px 12px', fontSize: 13 }}>{serverErr}</div>}

      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" onClick={() => void submit()} disabled={createMutation.isPending} className="pa-btn" style={{ background: '#1b1c1e', color: '#ffffff' }}>
          {createMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" style={{ marginRight: 8 }} />}
          Simpan slot
        </button>
        <button type="button" onClick={onCancel} className="pa-btn2">Batal</button>
      </div>
    </div>
  )
}

function JadwalStage({ detail, onFlash, onReject }: { detail: RegistrationDetail; onFlash: (s: string) => void; onReject: () => void }) {
  const trial = detail.trial!
  const contactMutation = useUpdateTrialContact(detail.id)
  const attendanceMutation = useRecordAttendance(detail.id)
  const [confirmAbsen, setConfirmAbsen] = useState(false)
  const [attendErr, setAttendErr] = useState('')
  const attendErrRef = useFocusOnChange<HTMLDivElement>(attendErr)
  const reached = dateReached(trial.date)

  async function toggleContact() {
    try {
      await contactMutation.mutateAsync({ contacted: !trial.contacted })
    } catch {
      // The checkbox state comes from server data (not local), so a failed
      // request simply leaves it unchanged on the next render — no empty catch.
      setAttendErr('Gagal menyimpan status kontak. Coba lagi.')
    }
  }

  async function markHadir() {
    setAttendErr('')
    try {
      await attendanceMutation.mutateAsync({ attended: true })
      onFlash('Kehadiran dicatat. Menunggu asesmen oleh coach.')
    } catch (err) {
      setAttendErr(apiMessage(err, 'Gagal menyimpan kehadiran. Coba lagi.'))
    }
  }

  async function markAbsen() {
    setAttendErr('')
    try {
      await attendanceMutation.mutateAsync({ attended: false })
      onFlash(trial.absences + 1 >= 2 ? 'Tidak hadir 2×. Jadwalkan ulang atau tolak dengan alasan ini.' : 'Ketidakhadiran dicatat. Pilih slot baru.')
      setConfirmAbsen(false)
    } catch (err) {
      setAttendErr(apiMessage(err, 'Gagal menyimpan kehadiran. Coba lagi.'))
    }
  }

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-start' }}>
      <div className="pa-card" style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h3 style={{ margin: 0, fontSize: 16 }}>Sesi coba terjadwal</h3>
        <dl className="pa-kv">
          <dt>Waktu</dt><dd style={{ fontWeight: 600 }}>{dateLong(trial.date)} · {timeRange(trial.start, trial.end)}</dd>
          <dt>Tempat</dt><dd>{trial.venue}</dd>
          <dt>Coach penilai</dt><dd>{trial.coach?.name ?? '—'}</dd>
          <dt>Orang tua</dt><dd>{detail.parent.name} · <span className="pa-mono">{detail.parent.phone}</span></dd>
        </dl>
        <label className="pa-check-row" style={{ background: trial.contacted ? '#e8f4ed' : '#fdf3e2', borderRadius: 10, padding: '10px 12px' }}>
          <input type="checkbox" checked={trial.contacted} onChange={() => void toggleContact()} style={{ width: 17, height: 17, accentColor: '#1b1c1e' }} />
          Orang tua sudah dihubungi lewat telepon
        </label>
        <span style={{ fontSize: 12, color: '#6c6e70' }}>Jadwal ini juga tampil di akun orang tua.</span>
        <RescheduleButton detail={detail} onFlash={onFlash} />
      </div>
      <div className="pa-card" style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h3 style={{ margin: 0, fontSize: 16 }}>Kehadiran sesi coba</h3>
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: '#4a4c4e' }}>Isi setelah sesi coba berlangsung. Kalau hadir, lanjut ke asesmen oleh coach.</p>
        {!reached && (
          <span style={{ fontSize: 12, color: '#6c6e70' }}>Belum bisa diisi: sesi coba dijadwalkan {dateShort(trial.date)}, belum tiba.</span>
        )}
        {attendErr && <div ref={attendErrRef} tabIndex={-1} role="alert" style={{ background: '#fdece8', color: '#a2321d', borderRadius: 10, padding: '10px 12px', fontSize: 13 }}>{attendErr}</div>}
        <button type="button" disabled={!reached || attendanceMutation.isPending} onClick={() => void markHadir()} className="pa-btn" style={{ background: '#1b1c1e', color: '#ffffff' }}>Hadir · lanjut asesmen</button>
        {!confirmAbsen ? (
          <button type="button" disabled={!reached || attendanceMutation.isPending} onClick={() => setConfirmAbsen(true)} className="pa-btn2">Tidak hadir · jadwalkan ulang</button>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, background: '#fdf6f4', borderRadius: 12, padding: 12 }}>
            <span style={{ fontSize: 13 }}>Yakin tandai tidak hadir? Slot akan dikosongkan dan perlu dijadwalkan ulang.</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" onClick={() => void markAbsen()} className="pa-btn" style={{ background: '#c0402a', color: '#ffffff' }}>Ya, tidak hadir</button>
              <button type="button" onClick={() => setConfirmAbsen(false)} className="pa-btn2">Batal</button>
            </div>
          </div>
        )}
        {trial.absences > 0 && (
          <span style={{ fontSize: 12, color: '#96731a' }}>
            Tidak hadir {trial.absences}×. {trial.absences >= 2 ? 'Ketidakhadiran kedua bisa jadi alasan penolakan.' : ''}
          </span>
        )}
        <button type="button" onClick={onReject} className="pa-btn2" style={{ color: '#b53a22', borderColor: '#f0cfc6', alignSelf: 'flex-start' }}>Tolak pendaftaran</button>
      </div>
    </div>
  )
}

/** "Ubah jadwal" kembali ke pilihan slot (tahap 'baru' versi reschedule, lihat kontrak POST .../schedule). */
function RescheduleButton({ detail, onFlash }: { detail: RegistrationDetail; onFlash: (s: string) => void }) {
  // Mengubah jadwal memakai endpoint /schedule yang sama (kontrak #6): yang
  // perlu terjadi di sini hanyalah membawa admin kembali ke panel pilih slot.
  // Reuse BaruStage dengan memaksa tampilan slot adalah cara termudah tanpa
  // state tambahan di server; di sini cukup tombol yang memuat ulang detail
  // dengan menandai "ubah jadwal" lewat state lokal induk — diimplementasikan
  // sebagai tombol yang membuka kembali panel 'baru' secara visual.
  const [open, setOpen] = useState(false)
  if (open) {
    return (
      <BaruStage
        detail={{ ...detail, stage: 'baru' }}
        onFlash={(msg) => {
          // Teruskan pesan sukses yang sesungguhnya ke flash halaman (dulu
          // dibuang di sini) lalu tutup panel supaya kartu "Sesi coba
          // terjadwal" yang sudah diperbarui kembali tampil.
          onFlash(msg)
          setOpen(false)
        }}
        onReject={() => setOpen(false)}
      />
    )
  }
  return (
    <button type="button" className="pa-btn2" onClick={() => setOpen(true)}>Ubah jadwal</button>
  )
}

function AsesmenStage({ detail, onReject }: { detail: RegistrationDetail; onReject: () => void }) {
  const trial = detail.trial!
  return (
    <div className="pa-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h3 style={{ margin: 0, fontSize: 16 }}>3 · Asesmen murid</h3>
      <dl className="pa-kv">
        <dt>Sesi coba</dt><dd>{dateLong(trial.date)} · {timeRange(trial.start, trial.end)}</dd>
        <dt>Coach penilai</dt><dd>{trial.coach?.name ?? '—'}</dd>
        <dt>Kehadiran</dt><dd style={{ color: '#1f7d52', fontWeight: 600 }}>Hadir</dd>
      </dl>
      <div style={{ background: '#f4f4f4', borderRadius: 12, padding: '12px 14px', fontSize: 13, lineHeight: 1.5, color: '#4a4c4e' }}>
        Asesmen oleh coach dan keputusan Head Coach menyusul di tahap berikutnya.
      </div>
      <button type="button" onClick={onReject} className="pa-btn2" style={{ color: '#b53a22', borderColor: '#f0cfc6', alignSelf: 'flex-start' }}>Tolak pendaftaran</button>
    </div>
  )
}

function SelesaiStage({ detail }: { detail: RegistrationDetail }) {
  const decision = detail.decision
  return (
    <article aria-label="Laporan hasil" style={{ background: '#ffffff', border: '1px solid #e2e3e3', borderRadius: 16, overflow: 'hidden' }}>
      <div style={{ background: '#1b1c1e', color: '#ffffff', padding: '18px 20px', display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 16, fontWeight: 600 }}>Laporan hasil pendaftaran</span>
          <span className="pa-mono" style={{ fontSize: 10, color: '#dcdddd' }}>{detail.reg_no}</span>
        </div>
        <span style={{ fontSize: 12, fontWeight: 600, padding: '6px 10px', borderRadius: 999, background: '#ffffff', color: '#1b1c1e' }}>BELUM DITERIMA</span>
      </div>
      <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <dl className="pa-kv">
          <dt>Nama</dt><dd style={{ fontWeight: 600 }}>{detail.name}</dd>
          <dt>Usia</dt><dd>{detail.age} tahun · {detail.age_category}</dd>
        </dl>
        <div style={{ background: '#fdf6f4', borderRadius: 12, padding: 12 }}>
          <div className="pa-mono" style={{ fontSize: 10, color: '#a2321d' }}>ALASAN</div>
          <div style={{ fontSize: 14, fontWeight: 600, marginTop: 4 }}>{decision?.reason ?? '—'}</div>
        </div>
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55 }}><b>Saran:</b> {decision?.note ?? '—'}</p>
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55, color: '#4a4c4e' }}>
          Admin akan menghubungi lewat telepon bila ingin berdiskusi. Pendaftaran bisa diajukan lagi dari akun orang tua.
        </p>
      </div>
    </article>
  )
}

function RejectPanel({
  detail,
  onClose,
  onDone,
}: {
  detail: RegistrationDetail
  onClose: () => void
  onDone: (msg: string) => void
}) {
  const reject = useRejectRegistration(detail.id)
  const [reason, setReason] = useState<RejectReason | ''>(
    detail.trial && detail.trial.absences >= 2 ? 'Tidak hadir sesi coba 2 kali' : '',
  )
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')
  const errRef = useFocusOnChange<HTMLDivElement>(err)
  const noteRequired = reason === 'Lainnya'

  async function confirm() {
    if (!reason) {
      setErr('Pilih alasan penolakan.')
      return
    }
    if (noteRequired && !note.trim()) {
      setErr('Tulis saran untuk orang tua: wajib diisi untuk alasan "Lainnya".')
      return
    }
    setErr('')
    try {
      await reject.mutateAsync({ reason, note: note.trim() || null })
      onDone('Pendaftaran ditolak. Laporan siap dikirim ke akun orang tua.')
    } catch (error) {
      setErr(apiMessage(error, 'Penolakan gagal disimpan. Coba lagi.'))
    }
  }

  return (
    <div className="pa-card" style={{ borderColor: '#f0cfc6', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h3 style={{ margin: 0, fontSize: 16 }}>Tolak tanpa sesi coba</h3>
      <label className="pa-lbl" htmlFor="pa-reject-reason">Alasan
        <select id="pa-reject-reason" className="pa-fld" value={reason} onChange={(e) => setReason(e.target.value as RejectReason)}>
          <option value="">Pilih alasan</option>
          {REJECT_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </label>
      <label className="pa-lbl" htmlFor="pa-reject-note">Saran untuk orang tua
        <textarea id="pa-reject-note" className="pa-fld" value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      {err && <div ref={errRef} tabIndex={-1} role="alert" style={{ background: '#fdece8', color: '#a2321d', borderRadius: 10, padding: '10px 12px', fontSize: 13 }}>{err}</div>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" onClick={() => void confirm()} disabled={reject.isPending} className="pa-btn" style={{ background: '#c0402a', color: '#ffffff' }}>Tolak &amp; buat laporan</button>
        <button type="button" onClick={onClose} className="pa-btn2">Batal</button>
      </div>
    </div>
  )
}
