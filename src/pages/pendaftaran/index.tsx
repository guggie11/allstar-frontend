import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { useSearchParams } from 'react-router-dom'
import axios from 'axios'
import { Loader2, Plus, Search, Trash2 } from 'lucide-react'
import type { ApiErrorBody } from '@/shared/api/types'
import {
  useAdminLevels,
  useAssessmentMaterials,
  useCreateTrialSlot,
  useDeleteTrialSlot,
  usePublishReport,
  useRecordAttendance,
  useRegistrationDetail,
  useRegistrationList,
  useRejectRegistration,
  useReviewCoaches,
  useRevokeFamilyMember,
  useSaveAssessment,
  useSaveDecision,
  useScheduleTrial,
  useSetReportCalled,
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
  fmtAvg,
  formatFirstSession,
  gearLabel,
  healthSummary,
  hm,
  initials,
  levelChangeLabel,
  levelChangeOf,
  maxDateISOWIB,
  metaLine,
  optionFor,
  pillOf,
  reportSent,
  scoreBarsOf,
  slotTitle,
  stepState,
  suggestOf,
  timeRange,
  todayISOWIB,
  todayLabelWIB,
  validateSlotForm,
  walkInSlotTimes,
  waitLabel,
} from '@/features/registration-review/model'
import type { ScoredTrick, SlotFormValues } from '@/features/registration-review/model'
import { REJECT_REASONS } from '@/features/registration-review/types'
import type { AssessmentMaterial, LevelRef, RegistrationDetail, RejectReason, ReviewChecks, StageFilter, TrialSlot } from '@/features/registration-review/types'
import './pendaftaran.css'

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

const STEP_LABELS = ['Cek data', 'Sesi coba', 'Asesmen', 'Penempatan', 'Laporan']

export function PendaftaranPage() {
  const [params, setParams] = useSearchParams()
  const selectedId = params.get('id')
  const [tab, setTab] = useState<StageFilter>('semua')
  const [searchInput, setSearchInput] = useState('')
  const search = useDebounced(searchInput, 300)
  const [flash, setFlash] = useState('')
  const [autoSelected, setAutoSelected] = useState(false)

  const listQuery = useRegistrationList(tab, search)
  const list = listQuery.data?.items ?? []
  const counts = listQuery.data?.counts

  // KPI '05 Selesai' butuh berapa yang laporannya BELUM dikirim (desain
  // §pillOf/kpis) — ini perlu item per-item (report_published_at/status),
  // bukan hanya total dari `counts`. Ambil daftar 'selesai' terpisah dari
  // tab aktif supaya kartu selalu akurat walau admin sedang di tab lain.
  const selesaiQuery = useRegistrationList('selesai', '')
  const selesaiBelumTerkirim = (selesaiQuery.data?.items ?? []).filter((a) => a.stage === 'selesai' && !reportSent(a)).length
  // Owner review item 5 (backend commit 8a31125): kartu '02' desain pakai
  // "{n} belum dihubungi" (PendaftaranAdmin.dc.html kpis[1]), bukan teks
  // statis — backend sekarang mengirim trial.contacted di list.
  const jadwalQuery = useRegistrationList('jadwal', '')
  const jadwalBelumDihubungi = (jadwalQuery.data?.items ?? []).filter((a) => a.stage === 'jadwal' && !a.trial?.contacted).length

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
    { n: '01', stage: 'baru', label: 'Perlu dijadwalkan', count: counts?.baru ?? 0, note: `${counts?.baru_menunggu_2_hari ?? 0} menunggu ≥ 2 hari`, noteDanger: false },
    { n: '02', stage: 'jadwal', label: 'Sesi coba terjadwal', count: counts?.jadwal ?? 0, note: `${jadwalBelumDihubungi} belum dihubungi`, noteDanger: jadwalBelumDihubungi > 0 },
    { n: '03', stage: 'asesmen', label: 'Menunggu asesmen', count: counts?.asesmen ?? 0, note: 'diisi coach', noteDanger: false },
    { n: '04', stage: 'keputusan', label: 'Siap diputuskan', count: counts?.keputusan ?? 0, note: 'oleh Head Coach', noteDanger: false },
    { n: '05', stage: 'selesai', label: 'Selesai', count: counts?.selesai ?? 0, note: `${selesaiBelumTerkirim} laporan belum dikirim`, noteDanger: selesaiBelumTerkirim > 0 },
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
              const count = k === 'semua' ? (counts?.semua ?? 0) : (counts?.[k] ?? 0)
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
                    {a.former_member && (
                      <span className="pa-mono" style={{ fontSize: 9.5, fontWeight: 600, padding: '3px 6px', borderRadius: 5, background: '#eef0f1', color: '#4a4c4e' }}>MEMBER LAMA</span>
                    )}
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
  // Review item 1: pesan server untuk 409 REGISTRATION_STAGE_INVALID/
  // ALREADY_DECIDED harus tetap tampil walau tahap berpindah (mis. refetch
  // membawa detail ke stage 'selesai' sehingga KeputusanStage lenyap) —
  // disimpan di level DetailPanel (bukan state lokal child), role=alert.
  const [flashErr, setFlashErr] = useState('')
  const flashErrRef = useFocusOnChange<HTMLDivElement>(flashErr)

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
      {flashErr && (
        <div ref={flashErrRef} tabIndex={-1} role="alert" style={{ background: '#fdece8', color: '#a2321d', borderRadius: 12, padding: '10px 14px', fontSize: 13 }}>{flashErr}</div>
      )}

      {rejectOpen ? (
        <RejectPanel detail={detail} onClose={() => setRejectOpen(false)} onDone={(msg) => { setFlash(msg); setRejectOpen(false) }} />
      ) : (
        <>
          {detail.stage === 'baru' && <BaruStage detail={detail} onFlash={setFlash} onReject={() => setRejectOpen(true)} />}
          {detail.stage === 'jadwal' && <JadwalStage detail={detail} onFlash={setFlash} onReject={() => setRejectOpen(true)} />}
          {detail.stage === 'asesmen' && <AsesmenStage detail={detail} onFlash={setFlash} onReject={() => setRejectOpen(true)} />}
          {detail.stage === 'keputusan' && <KeputusanStage detail={detail} onFlash={setFlash} onFlashErr={setFlashErr} />}
          {detail.stage === 'selesai' && <SelesaiStage detail={detail} onFlash={setFlash} />}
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
      <button
        type="button"
        className="pa-btn2"
        style={{ alignSelf: 'flex-start', minHeight: 44 }}
        onClick={() => {
          const t = walkInSlotTimes()
          setValues((v) => ({ ...v, ...t }))
          setErrors((e) => ({ ...e, date: undefined, start: undefined, end: undefined }))
        }}
      >
        Sekarang (walk-in)
      </button>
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

const RATING_LEGEND = '1 belum bisa · 2 perlu dibantu · 3 bisa dengan arahan · 4 bisa sendiri · 5 mahir'

function uniqueTiers(materials: AssessmentMaterial[]): LevelRef[] {
  const seen = new Map<string, LevelRef>()
  for (const m of materials) if (!seen.has(m.tier.id)) seen.set(m.tier.id, { id: m.tier.id, name: m.tier.name, order: m.tier.order })
  return [...seen.values()].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
}

function uniqueDisciplines(materials: AssessmentMaterial[]): Array<{ id: string; name: string }> {
  const seen = new Map<string, { id: string; name: string }>()
  for (const m of materials) for (const d of m.disciplines) if (!seen.has(d.id)) seen.set(d.id, d)
  return [...seen.values()]
}

/** radiogroup 1–5 dengan navigasi panah kiri/kanan (roving tabindex), 44px di pointer:coarse. */
function ScoreRadioGroup({ label, value, onChange }: { label: string; value: number | undefined; onChange: (n: number) => void }) {
  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, n: number) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault()
      const next = n >= 5 ? 1 : n + 1
      onChange(next)
      ;(e.currentTarget.parentElement?.children[next - 1] as HTMLElement | undefined)?.focus()
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault()
      const prev = n <= 1 ? 5 : n - 1
      onChange(prev)
      ;(e.currentTarget.parentElement?.children[prev - 1] as HTMLElement | undefined)?.focus()
    }
  }
  return (
    <div role="radiogroup" aria-label={label} className="pa-score-group" style={{ display: 'flex', gap: 4 }}>
      {[1, 2, 3, 4, 5].map((n) => {
        const on = value === n
        return (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={`${label} nilai ${n}`}
            tabIndex={on || (value === undefined && n === 1) ? 0 : -1}
            onClick={() => onChange(n)}
            onKeyDown={(e) => onKeyDown(e, n)}
            className="pa-score-btn"
            style={{ border: `1.5px solid ${on ? '#1b1c1e' : '#dcdddd'}`, background: on ? '#1b1c1e' : '#ffffff', color: on ? '#ffffff' : '#1b1c1e' }}
          >
            {n}
          </button>
        )
      })}
    </div>
  )
}

function AsesmenStage({ detail, onFlash, onReject, editMode, onCancel, onStageInvalid }: { detail: RegistrationDetail; onFlash: (s: string) => void; onReject?: () => void; editMode?: boolean; onCancel?: () => void; onStageInvalid?: (msg: string) => void }) {
  const trial = detail.trial!
  const materialsQuery = useAssessmentMaterials()
  const levelsQuery = useAdminLevels()
  const saveMutation = useSaveAssessment(detail.id)
  const materials = materialsQuery.data ?? []
  const tiers = uniqueTiers(materials)
  const disciplines = uniqueDisciplines(materials)

  // material_id bisa null bila trik sudah dihapus setelah dinilai — snapshot
  // nama/skor tetap tampil di "Hasil asesmen", tapi tidak bisa dipakai lagi
  // untuk pre-fill rubrik (lewati, jangan sampai bikin key/paylaod null).
  const existingScores = (detail.assessment?.scores ?? []).filter(
    (s): s is typeof s & { material_id: string } => s.material_id !== null,
  )
  const [picks, setPicks] = useState<string[]>(existingScores.map((s) => s.material_id))
  const [scores, setScores] = useState<Record<string, number>>(
    Object.fromEntries(existingScores.map((s) => [s.material_id, s.score])),
  )
  const [gearSafe, setGearSafe] = useState(detail.assessment?.gear_safe ?? false)
  const [note, setNote] = useState(detail.assessment?.note ?? '')
  const [tierId, setTierId] = useState('')
  const [discId, setDiscId] = useState('semua')
  const [err, setErr] = useState('')
  const errRef = useFocusOnChange<HTMLSpanElement>(err)

  useEffect(() => {
    if (!tierId && tiers.length) setTierId(tiers[0].id)
  }, [tierId, tiers])

  const byId = new Map(materials.map((m) => [m.id, m]))
  const visibleMaterials = materials.filter((m) => m.tier.id === tierId && (discId === 'semua' || m.disciplines.some((d) => d.id === discId)))

  function toggle(id: string) {
    setErr('')
    setPicks((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.concat(id)))
  }
  function remove(id: string) {
    setErr('')
    setPicks((p) => p.filter((x) => x !== id))
    setScores((s) => {
      const next = { ...s }
      delete next[id]
      return next
    })
  }

  const scoredTricks: ScoredTrick[] = picks
    .filter((id) => scores[id] !== undefined && byId.get(id))
    .map((id) => ({ tierOrder: byId.get(id)!.tier.order, score: scores[id] }))
  const avg = scoredTricks.length ? Math.round((scoredTricks.reduce((a, s) => a + s.score, 0) / scoredTricks.length) * 10) / 10 : null
  const suggested = scoredTricks.length ? suggestOf(scoredTricks, tiers, levelsQuery.data ?? []) : null
  const missing = picks.filter((id) => scores[id] === undefined).length

  async function save() {
    if (!picks.length) { setErr('Pilih minimal satu trik untuk dinilai.'); return }
    if (missing) { setErr(`Nilai ${missing} trik yang belum diisi.`); return }
    if (!note.trim()) { setErr('Tulis catatan coach untuk orang tua.'); return }
    setErr('')
    try {
      await saveMutation.mutateAsync({
        scores: picks.map((id) => ({ material_id: id, score: scores[id] })),
        gear_safe: gearSafe,
        note: note.trim(),
      })
      if (editMode) {
        onFlash('Asesmen diperbarui. Level saran & hasil ikut diperbarui.')
        onCancel?.()
      } else {
        onFlash('Asesmen tersimpan. Head Coach bisa menetapkan level.')
      }
    } catch (e) {
      const code = apiCode(e)
      const msg = apiMessage(e, 'Asesmen gagal disimpan. Coba lagi.')
      // Review item 1: 409 REGISTRATION_STAGE_INVALID (atau ALREADY_DECIDED
      // bila backend suatu saat mengirimnya di endpoint ini) berarti stage
      // sudah berubah di server (mis. admin lain menyimpan keputusan)
      // selagi form "Ubah asesmen" terbuka — tutup form kembali ke step 4
      // dan tampilkan pesan server di sana (role=alert), bukan di form
      // basi yang baru saja tertutup.
      if (editMode && (code === 'REGISTRATION_STAGE_INVALID' || code === 'ALREADY_DECIDED') && onStageInvalid) {
        onStageInvalid(msg)
        return
      }
      setErr(msg)
    }
  }

  const statusText = err || (!picks.length ? 'Belum ada trik dipilih' : missing ? `${missing} trik belum dinilai` : 'Semua trik sudah dinilai')
  const statusOk = !err && picks.length > 0 && missing === 0

  return (
    <div className="pa-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <h3 style={{ margin: 0, fontSize: 16 }}>3 · {editMode ? 'Ubah asesmen' : 'Asesmen murid'}</h3>
        <span className="pa-mono" style={{ fontSize: 10, color: '#6c6e70' }}>
          DIISI COACH · {(trial.coach?.name ?? '—').split(' ')[0].toUpperCase()} · SESI {dateShort(trial.date).toUpperCase()}
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, background: '#f4f4f4', borderRadius: 12, padding: 12 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>Pilih trik dari Kurikulum</span>
          <div role="group" aria-label="Tingkat trik" style={{ display: 'flex', flexWrap: 'wrap', gap: 4, background: '#ffffff', border: '1px solid #e2e3e3', borderRadius: 10, padding: 3 }}>
            {tiers.map((t) => {
              const on = tierId === t.id
              const items = materials.filter((m) => m.tier.id === t.id && (discId === 'semua' || m.disciplines.some((d) => d.id === discId)))
              const picked = items.filter((m) => picks.includes(m.id)).length
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setTierId(t.id)}
                  style={{ minHeight: 34, padding: '0 10px', border: 0, borderRadius: 8, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12, fontWeight: 600, background: on ? '#1b1c1e' : 'transparent', color: on ? '#ffffff' : '#4a4c4e' }}
                >
                  {t.name} <span className="pa-mono" style={{ fontSize: 10, fontWeight: 400, opacity: 0.75 }}>{picked ? `${picked}/${items.length}` : items.length}</span>
                </button>
              )
            })}
          </div>
        </div>
        <div role="group" aria-label="Filter disiplin" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 12, color: '#6c6e70', marginRight: 2 }}>Disiplin</span>
          <button type="button" aria-pressed={discId === 'semua'} onClick={() => setDiscId('semua')} style={{ minHeight: 32, padding: '0 12px', border: `1px solid ${discId === 'semua' ? '#1b1c1e' : '#e2e3e3'}`, borderRadius: 999, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12, fontWeight: 500, background: discId === 'semua' ? '#1b1c1e' : '#ffffff', color: discId === 'semua' ? '#ffffff' : '#4a4c4e' }}>Semua</button>
          {disciplines.map((d) => (
            <button key={d.id} type="button" aria-pressed={discId === d.id} onClick={() => setDiscId(d.id)} style={{ minHeight: 32, padding: '0 12px', border: `1px solid ${discId === d.id ? '#1b1c1e' : '#e2e3e3'}`, borderRadius: 999, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12, fontWeight: 500, background: discId === d.id ? '#1b1c1e' : '#ffffff', color: discId === d.id ? '#ffffff' : '#4a4c4e' }}>{d.name}</button>
          ))}
        </div>
        {materialsQuery.isLoading && <span style={{ fontSize: 13, color: '#6c6e70' }}>Memuat kurikulum…</span>}
        {!materialsQuery.isLoading && visibleMaterials.length === 0 && (
          <p style={{ margin: 0, padding: '10px 12px', background: '#ffffff', borderRadius: 10, fontSize: 13, color: '#6c6e70' }}>Belum ada trik untuk disiplin ini di tingkat ini.</p>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(200px, 100%), 1fr))', gap: 6 }}>
          {visibleMaterials.map((m) => {
            const on = picks.includes(m.id)
            return (
              <label key={m.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 12px', background: '#ffffff', borderRadius: 10, border: `1.5px solid ${on ? '#1b1c1e' : '#e2e3e3'}`, cursor: 'pointer' }}>
                <input type="checkbox" checked={on} onChange={() => toggle(m.id)} style={{ width: 17, height: 17, margin: '1px 0 0', flex: 'none', accentColor: '#1b1c1e' }} />
                <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>{m.name}</span>
                  {m.hint && <span style={{ fontSize: 11, lineHeight: 1.4, color: '#6c6e70' }}>{m.hint}</span>}
                  <span className="pa-mono" style={{ fontSize: 9.5, lineHeight: 1.4, letterSpacing: '0.04em', color: '#4a4c4e' }}>
                    {m.subcategory.toUpperCase()} · {m.disciplines.map((d) => d.name).join(', ').toUpperCase()}
                  </span>
                </span>
              </label>
            )
          })}
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>Trik yang dinilai</span>
        <span className="pa-mono" style={{ fontSize: 10, color: '#6c6e70' }}>{picks.length} TRIK DIPILIH</span>
      </div>
      {picks.length === 0 && (
        <p style={{ margin: 0, padding: 12, border: '1px dashed #dcdddd', borderRadius: 12, fontSize: 13, color: '#6c6e70' }}>
          Belum ada trik dipilih. Centang trik dari {tiers.map((t) => t.name).join(', ')} di atas.
        </p>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {picks.map((id) => {
          const m = byId.get(id)
          if (!m) return null
          return (
            <div key={id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 14px', padding: '8px 0', borderBottom: '1px solid #f2f2f2' }}>
              <span style={{ flex: '1 1 200px', display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{m.name}</span>
                  <span className="pa-mono" style={{ fontSize: 9.5, letterSpacing: '0.06em', padding: '2px 6px', borderRadius: 4, background: '#efefef', color: '#4a4c4e' }}>{m.tier.name.toUpperCase()}</span>
                </span>
                {m.hint && <span style={{ fontSize: 12, color: '#6c6e70' }}>{m.hint}</span>}
              </span>
              <ScoreRadioGroup label={m.name} value={scores[id]} onChange={(n) => { setErr(''); setScores((s) => ({ ...s, [id]: n })) }} />
              <button type="button" aria-label={`Hapus ${m.name} dari asesmen`} onClick={() => remove(id)} className="pa-capacity-btn" style={{ width: 38, height: 38, borderRadius: 10, border: '1.5px solid #dcdddd', background: '#ffffff', color: '#6c6e70', display: 'grid', placeItems: 'center' }}>
                <span aria-hidden="true">×</span>
              </button>
            </div>
          )
        })}
      </div>
      <span style={{ fontSize: 12, color: '#6c6e70' }}>{RATING_LEGEND}</span>
      <label className="pa-check-row">
        <input type="checkbox" checked={gearSafe} onChange={() => setGearSafe((v) => !v)} style={{ width: 17, height: 17, accentColor: '#1b1c1e' }} />
        Perlengkapan aman dipakai (helm, pelindung, sepatu pas)
      </label>
      <label className="pa-lbl" htmlFor="pa-asesmen-note">Catatan coach (tampil di laporan untuk orang tua)
        <textarea id="pa-asesmen-note" className="pa-fld" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Contoh: sudah bisa meluncur lurus, perlu latihan berhenti T-stop." />
      </label>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, background: '#f4f4f4', borderRadius: 12, padding: '12px 14px' }}>
        <span style={{ fontSize: 13 }}>Rata-rata <b>{fmtAvg(avg)}</b> · saran level <b style={{ color: '#b53a22' }}>{suggested?.name ?? '—'}</b></span>
        <span ref={errRef} tabIndex={-1} role={err ? 'alert' : undefined} style={{ fontSize: 12, color: statusOk ? '#1f7d52' : '#c0402a' }}>{statusText}</span>
      </div>
      <button type="button" onClick={() => void save()} disabled={saveMutation.isPending} className="pa-btn" style={{ background: '#d8452a', color: '#ffffff', alignSelf: 'flex-end' }}>
        {saveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" style={{ marginRight: 8 }} />}
        {editMode ? 'Simpan perubahan asesmen' : 'Simpan asesmen · lanjut penempatan'}
      </button>
      {editMode ? (
        <button type="button" onClick={onCancel} className="pa-btn2" style={{ alignSelf: 'flex-start' }}>Batal</button>
      ) : (
        onReject && <button type="button" onClick={onReject} className="pa-btn2" style={{ color: '#b53a22', borderColor: '#f0cfc6', alignSelf: 'flex-start' }}>Tolak pendaftaran</button>
      )}
    </div>
  )
}

function KeputusanStage({ detail, onFlash, onFlashErr }: { detail: RegistrationDetail; onFlash: (s: string) => void; onFlashErr: (s: string) => void }) {
  const levelsQuery = useAdminLevels()
  const decisionMutation = useSaveDecision(detail.id)
  const assessment = detail.assessment
  const bars = scoreBarsOf(assessment?.scores ?? [])
  // Review BLOCKING: kontrak D6 & backend (PUT /assessment diizinkan di
  // stage asesmen MAUPUN keputusan) mengizinkan asesmen diubah selama
  // keputusan belum disimpan — FE sebelumnya tidak punya jalan untuk itu.
  const [editingAsesmen, setEditingAsesmen] = useState(false)
  const decisionSaved = detail.placement?.decision != null

  const [levelId, setLevelId] = useState(detail.placement?.level?.id ?? assessment?.suggested_level?.id ?? '')
  const [decision, setDecision] = useState<'terima' | 'tolak' | ''>('')
  const [reason, setReason] = useState<RejectReason | ''>('')
  const [reasonNote, setReasonNote] = useState('')
  const [err, setErr] = useState('')
  const errRef = useFocusOnChange<HTMLDivElement>(err)

  const levels = levelsQuery.data ?? []
  const chosenLevel = levels.find((l) => l.id === levelId) ?? null
  const change = detail.former_member ? levelChangeOf(chosenLevel, detail.former_level) : null

  const decideText = decision === 'tolak' ? 'Simpan keputusan · tolak' : decision === 'terima' ? `Simpan keputusan · terima di ${chosenLevel?.name ?? '—'}` : 'Pilih terima atau tolak'
  const decideBg = decision === 'tolak' ? '#c0402a' : decision === 'terima' ? '#d8452a' : '#b9babb'

  async function decide() {
    if (!decision) { setErr('Pilih terima atau tolak.'); return }
    if (decision === 'terima' && !levelId) { setErr('Pilih level awal.'); return }
    if (decision === 'tolak' && !reason) { setErr('Pilih alasan penolakan.'); return }
    setErr('')
    try {
      await decisionMutation.mutateAsync(
        decision === 'terima'
          ? { decision: 'terima', level_id: levelId, note: reasonNote.trim() || undefined }
          : { decision: 'tolak', reason: reason as RejectReason, note: reasonNote.trim() || undefined },
      )
      onFlash('Keputusan tersimpan. Periksa laporan lalu kirim ke akun orang tua.')
    } catch (e) {
      setErr(apiMessage(e, 'Keputusan gagal disimpan. Coba lagi.'))
    }
  }

  return (
    <>
      {editingAsesmen ? (
        <AsesmenStage
          detail={detail}
          onFlash={onFlash}
          editMode
          onCancel={() => setEditingAsesmen(false)}
          onStageInvalid={(msg) => { setEditingAsesmen(false); onFlashErr(msg) }}
        />
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-start' }}>
          <div className="pa-card" style={{ flex: '1 1 280px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>Hasil asesmen</h3>
              {!decisionSaved && (
                <button type="button" className="pa-btn2" onClick={() => setEditingAsesmen(true)}>Ubah asesmen</button>
              )}
            </div>
            {bars.map((b) => (
          <div key={b.label} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
              <span>{b.label}</span>
              <span className="pa-mono">{b.value}/5</span>
            </div>
            <div style={{ height: 6, borderRadius: 999, background: '#efefef' }}>
              <div style={{ height: 6, borderRadius: 999, width: `${b.widthPct}%`, background: b.color }} />
            </div>
          </div>
        ))}
        <span style={{ fontSize: 13, color: '#4a4c4e' }}>Rata-rata <b>{fmtAvg(assessment?.avg ?? null)}</b> · {assessment?.coach_name ?? '—'}</span>
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, background: '#f4f4f4', borderRadius: 10, padding: '10px 12px' }}>&quot;{assessment?.note ?? '—'}&quot;</p>
      </div>
      <div className="pa-card" style={{ flex: '1 1 320px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h3 style={{ margin: 0, fontSize: 16 }}>4 · Penempatan &amp; keputusan</h3>
        {detail.former_member && detail.former_level && (
          <span style={{ fontSize: 12, color: '#6c6e70' }}>Level terakhir: <b>{detail.former_level.name}</b></span>
        )}
        <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
          <legend style={{ fontSize: 13, fontWeight: 500, padding: 0, marginBottom: 8 }}>Level awal</legend>
          <div role="radiogroup" aria-label="Level awal" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {levels.map((l) => {
              const on = levelId === l.id
              const sug = assessment?.suggested_level?.id === l.id
              return (
                <button
                  key={l.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setLevelId(l.id)}
                  style={{ position: 'relative', minHeight: 42, padding: '0 14px', borderRadius: 10, border: `1.5px solid ${on ? '#1b1c1e' : '#dcdddd'}`, background: on ? '#1b1c1e' : '#ffffff', color: on ? '#ffffff' : '#1b1c1e', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 600 }}
                >
                  {l.name}{' '}
                  <span className="pa-mono" style={{ display: 'block', fontSize: 9, fontWeight: 500, color: on ? '#ffffff' : '#b53a22' }}>{sug ? 'SARAN' : ' '}</span>
                </button>
              )
            })}
          </div>
        </fieldset>
        {change && <span style={{ fontSize: 12, color: '#6c6e70' }}>{levelChangeLabel(change)}</span>}
        <dl className="pa-kv">
          <dt>Program</dt><dd>{detail.program.name}</dd>
          <dt>Jadwal kelas</dt><dd>{optionFor(detail.placement?.options ?? [], levelId)?.class_schedule ?? 'Ditentukan setelah keputusan disimpan'}</dd>
          <dt>Latihan pertama</dt><dd style={{ fontWeight: 600 }}>
            {formatFirstSession(optionFor(detail.placement?.options ?? [], levelId)?.first_session ?? null)}
          </dd>
        </dl>
        <div role="radiogroup" aria-label="Keputusan" style={{ display: 'flex', gap: 6 }}>
          {([['terima', 'Terima'], ['tolak', 'Tolak']] as const).map(([k, label]) => {
            const on = decision === k
            const c = k === 'terima' ? '#2e9e6b' : '#c0402a'
            return (
              <button key={k} type="button" role="radio" aria-checked={on} onClick={() => { setErr(''); setDecision(k) }} style={{ flex: 1, minHeight: 44, borderRadius: 12, border: `1.5px solid ${on ? c : '#dcdddd'}`, background: on ? c : '#ffffff', color: on ? '#ffffff' : '#1b1c1e', cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, fontWeight: 600 }}>{label}</button>
            )
          })}
        </div>
        {decision === 'tolak' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <label className="pa-lbl" htmlFor="pa-dec-reason">Alasan
              <select id="pa-dec-reason" className="pa-fld" value={reason} onChange={(e) => setReason(e.target.value as RejectReason)}>
                <option value="">Pilih alasan</option>
                {REJECT_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>
            <label className="pa-lbl" htmlFor="pa-dec-note">Saran untuk orang tua
              <textarea id="pa-dec-note" className="pa-fld" value={reasonNote} onChange={(e) => setReasonNote(e.target.value)} />
            </label>
          </div>
        )}
        {err && <div ref={errRef} tabIndex={-1} role="alert" style={{ background: '#fdece8', color: '#a2321d', borderRadius: 10, padding: '10px 12px', fontSize: 13 }}>{err}</div>}
        <button type="button" onClick={() => void decide()} disabled={!decision || decisionMutation.isPending} className="pa-btn" style={{ background: decideBg, color: '#ffffff' }}>
          {decisionMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" style={{ marginRight: 8 }} />}
          {decideText}
        </button>
        <span style={{ fontSize: 12, color: '#6c6e70' }}>Keputusan ditetapkan Head Coach. Setelah disimpan, laporan hasil dibuat otomatis.</span>
          </div>
        </div>
      )}
    </>
  )
}

function SelesaiStage({ detail, onFlash }: { detail: RegistrationDetail; onFlash: (s: string) => void }) {
  const decision = detail.decision
  const placement = detail.placement
  // Kontrak Kelas+Anggota §1: Tahap B "Diterima" sekarang langsung mengisi
  // status `active` (bukan `accepted` yang transien). `accepted` tetap
  // diperiksa untuk data lama sebelum migrasi.
  const accepted = detail.status === 'accepted' || detail.status === 'active' || placement?.decision === 'terima'
  const publishMutation = usePublishReport(detail.id)
  const calledMutation = useSetReportCalled(detail.id)
  const published = Boolean(placement?.report_published_at) || Boolean(decision) // Tahap-A reject: terkirim otomatis
  const bars = scoreBarsOf(detail.assessment?.scores ?? [])
  const [publishErr, setPublishErr] = useState('')

  async function publish() {
    setPublishErr('')
    try {
      await publishMutation.mutateAsync()
      onFlash(`Laporan tampil di akun ${detail.parent.name.split(' ')[0]}.`)
    } catch (e) {
      setPublishErr(apiMessage(e, 'Laporan gagal dikirim. Coba lagi.'))
    }
  }

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-start' }}>
      <article aria-label="Laporan hasil" style={{ flex: '2 1 380px', background: '#ffffff', border: '1px solid #e2e3e3', borderRadius: 16, overflow: 'hidden' }}>
        <div style={{ background: '#1b1c1e', color: '#ffffff', padding: '18px 20px', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 16, fontWeight: 600 }}>Laporan hasil sesi coba</span>
            <span className="pa-mono" style={{ fontSize: 10, color: '#dcdddd' }}>{detail.reg_no}</span>
          </div>
          <span style={{ fontSize: 12, fontWeight: 600, padding: '6px 10px', borderRadius: 999, background: accepted ? '#2e9e6b' : '#ffffff', color: accepted ? '#ffffff' : '#1b1c1e' }}>
            {accepted ? 'DITERIMA' : 'BELUM DITERIMA'}
          </span>
        </div>
        <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <dl className="pa-kv">
            <dt>Nama</dt><dd style={{ fontWeight: 600 }}>{detail.name}</dd>
            <dt>Usia</dt><dd>{detail.age} tahun · {detail.age_category}</dd>
            <dt>Coach penilai</dt><dd>{detail.assessment?.coach_name ?? detail.trial?.coach?.name ?? '—'}</dd>
          </dl>
          {accepted ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <div style={{ flex: '1 1 140px', background: '#f4f4f4', borderRadius: 12, padding: 12 }}>
                  <div className="pa-mono" style={{ fontSize: 10, color: '#6c6e70' }}>LEVEL AWAL</div>
                  <div style={{ fontSize: 22, fontWeight: 600, marginTop: 4 }}>{placement?.level?.name ?? '—'}</div>
                </div>
                <div style={{ flex: '2 1 220px', background: '#f4f4f4', borderRadius: 12, padding: 12 }}>
                  <div className="pa-mono" style={{ fontSize: 10, color: '#6c6e70' }}>LATIHAN PERTAMA</div>
                  <div style={{ fontSize: 14, fontWeight: 600, marginTop: 6, lineHeight: 1.4 }}>
                    {formatFirstSession(placement?.first_session ?? null)}
                  </div>
                </div>
              </div>
              {bars.map((b) => (
                <div key={b.label} style={{ display: 'grid', gridTemplateColumns: '170px 1fr 36px', alignItems: 'center', gap: 10, fontSize: 12 }}>
                  <span>{b.label}</span>
                  <div style={{ height: 6, borderRadius: 999, background: '#efefef' }}>
                    <div style={{ height: 6, borderRadius: 999, width: `${b.widthPct}%`, background: b.color }} />
                  </div>
                  <span className="pa-mono" style={{ textAlign: 'right' }}>{b.value}/5</span>
                </div>
              ))}
              <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55 }}><b>Catatan coach:</b> {detail.assessment?.note ?? '—'}</p>
              <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55, color: '#4a4c4e' }}>
                Bawa sepatu inline skate, helm, dan pelindung lutut, siku, serta pergelangan tangan. Iuran bulanan mulai berlaku di bulan pertama latihan.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ background: '#fdf6f4', borderRadius: 12, padding: 12 }}>
                <div className="pa-mono" style={{ fontSize: 10, color: '#a2321d' }}>ALASAN</div>
                <div style={{ fontSize: 14, fontWeight: 600, marginTop: 4 }}>{placement?.reason ?? decision?.reason ?? '—'}</div>
              </div>
              <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55 }}><b>Saran:</b> {placement?.note ?? decision?.note ?? '—'}</p>
              <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55, color: '#4a4c4e' }}>
                Admin akan menghubungi lewat telepon bila ingin berdiskusi. Pendaftaran bisa diajukan lagi dari akun orang tua.
              </p>
            </div>
          )}
        </div>
      </article>
      <div className="pa-card" style={{ flex: '1 1 240px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h3 style={{ margin: 0, fontSize: 16 }}>5 · Kirim laporan</h3>
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: '#4a4c4e' }}>
          Laporan muncul di halaman status pendaftaran di akun orang tua ({detail.parent.name}).
        </p>
        {publishErr && <div role="alert" style={{ background: '#fdece8', color: '#a2321d', borderRadius: 10, padding: '10px 12px', fontSize: 13 }}>{publishErr}</div>}
        <button type="button" disabled={published || publishMutation.isPending} onClick={() => void publish()} className="pa-btn" style={{ background: published ? '#2e9e6b' : '#d8452a', color: '#ffffff' }}>
          {publishMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" style={{ marginRight: 8 }} />}
          {published ? 'Terkirim ke akun orang tua ✓' : 'Tampilkan di akun orang tua'}
        </button>
        <label className="pa-check-row">
          <input
            type="checkbox"
            checked={placement?.report_called ?? false}
            onChange={() => calledMutation.mutate(!(placement?.report_called ?? false))}
            style={{ width: 17, height: 17, accentColor: '#1b1c1e' }}
          />
          Sudah dijelaskan ke orang tua lewat telepon
        </label>
        {accepted && (
          <span style={{ fontSize: 12, color: '#6c6e70' }}>
            Setelah dikirim, {detail.name.split(' ')[0]} tercatat di level {placement?.level?.name ?? '—'}.
          </span>
        )}
      </div>
    </div>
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
