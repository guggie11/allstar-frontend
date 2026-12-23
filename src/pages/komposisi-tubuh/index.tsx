/**
 * Halaman Komposisi tubuh (orang tua), kontrak papan 3.5, desain v6
 * (KomposisiTubuh.dc.html) — dibangun di atas kerangka sidebar/kartu anak
 * yang sama dengan Profil anak & Riwayat lomba (lihat features/family/shell.tsx),
 * mengikuti pola Riwayat lomba (src/pages/riwayat-lomba).
 *
 * Penyimpangan dari desain (kontrak §FE "Deviations to list"):
 * 1. Tidak ada "BERIKUTNYA · tanggal" (tidak ada jadwal berikutnya).
 * 2. Tidak ada tombol "Unduh laporan PDF".
 * 3. Tidak ada badge "DATA CONTOH" di mana pun.
 * 4. Form tambah + Ubah (pre-filled) + Hapus (konfirmasi inline) per baris
 *    riwayat ditambahkan — desain hanya data contoh baca-saja.
 * 5. Pil "WAJIB DIISI" di kartu Tinggi diganti "BELUM DIISI" (tinggi
 *    sekarang opsional, lihat kontrak §Owner decisions 2).
 * 6. Teks "SIAPA YANG MELIHAT" kontrak khusus halaman ini (hanya orang
 *    tua/wali keluarga, bukan "atlet, orang tua/wali, dan coach").
 */
import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  ErrorState,
  KidPicker,
  Sidebar,
  Skel,
  apiCode,
  apiMessage,
  useAthleteDrawer,
} from '@/features/family/shell'
import {
  useAddMeasurement,
  useDeleteMeasurement,
  useFamilyAthlete,
  useFamilyAthletes,
  useMeasurements,
  useUpdateMeasurement,
} from '@/features/family/queries'
import {
  PARAM_DEFS,
  bmiColumns,
  fatRangeError,
  fmtComma,
  heightRangeError,
  lastSix,
  measuredByTooLongError,
  measurementDateError,
  measurementFieldForCode,
  muscleRangeError,
  parseDecimalInput,
  skeletalRangeError,
  trendGeometry,
  weightRequiredOrRangeError,
  type ParamKey,
} from '@/features/family/komposisi-model'
import { raceDateLong, todayISOWIB } from '@/features/family/race-model'
import type { FamilyAthleteListItem, MeasurementPointOut, UpdateMeasurementPayload } from '@/features/family/types'
import '../profil-anak/profil-anak.css'
import '../riwayat-lomba/riwayat-lomba.css'
import './komposisi-tubuh.css'

const ACCENT = '#d8452a'

// --- Kerangka halaman (sidebar + daftar anak), sama pola dgn Riwayat lomba

function ContentSkeleton() {
  return (
    <>
      <div className="pf-card" style={{ borderRadius: 22 }}>
        <Skel width={260} height={18} />
        <div className="kt-chart-wrap" aria-hidden="true">
          <Skel width="100%" height={160} />
        </div>
      </div>
    </>
  )
}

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

// --- Form: bidang pengukuran (dipakai oleh tambah & ubah) ------------------

interface MeasurementFieldsState {
  date: string
  height: string
  weight: string
  fat: string
  muscle: string
  skeletal: string
  measuredBy: string
}

function emptyMeasurementFields(): MeasurementFieldsState {
  return { date: '', height: '', weight: '', fat: '', muscle: '', skeletal: '', measuredBy: '' }
}

function measurementFieldsFromPoint(p: MeasurementPointOut): MeasurementFieldsState {
  return {
    date: p.date,
    height: p.height_cm != null ? fmtComma(p.height_cm, 1) : '',
    weight: fmtComma(p.weight_kg, 1),
    fat: p.fat_pct != null ? fmtComma(p.fat_pct, 1) : '',
    muscle: p.muscle_kg != null ? fmtComma(p.muscle_kg, 1) : '',
    skeletal: p.skeletal_kg != null ? fmtComma(p.skeletal_kg, 1) : '',
    measuredBy: p.measured_by ?? '',
  }
}

/** Validasi klien (kontrak §Owner decisions 6, cermin rentang server) — mengembalikan errors per field + nilai terparsing. */
function validateMeasurementFields(
  f: MeasurementFieldsState,
  birthDate?: string | null,
): { errors: Record<string, string>; height: number | null; weight: number | null; fat: number | null; muscle: number | null; skeletal: number | null } {
  const errors: Record<string, string> = {}
  const dateErr = measurementDateError(f.date, birthDate)
  if (dateErr) errors.date = dateErr

  const heightParsed = f.height.trim() ? parseDecimalInput(f.height) : null
  if (f.height.trim() && heightParsed == null) errors.height = 'Tinggi tidak valid, mis. 131,9.'
  else {
    const e = heightRangeError(heightParsed)
    if (e) errors.height = e
  }

  const weightParsed = f.weight.trim() ? parseDecimalInput(f.weight) : null
  if (f.weight.trim() && weightParsed == null) errors.weight = 'Berat tidak valid, mis. 27,4.'
  else {
    const e = weightRequiredOrRangeError(weightParsed)
    if (e) errors.weight = e
  }

  const fatParsed = f.fat.trim() ? parseDecimalInput(f.fat) : null
  if (f.fat.trim() && fatParsed == null) errors.fat = 'Lemak tubuh tidak valid, mis. 18,5.'
  else {
    const e = fatRangeError(fatParsed)
    if (e) errors.fat = e
  }

  const muscleParsed = f.muscle.trim() ? parseDecimalInput(f.muscle) : null
  if (f.muscle.trim() && muscleParsed == null) errors.muscle = 'Massa otot tidak valid, mis. 21,0.'
  else {
    const e = muscleRangeError(muscleParsed, weightParsed)
    if (e) errors.muscle = e
  }

  const skeletalParsed = f.skeletal.trim() ? parseDecimalInput(f.skeletal) : null
  if (f.skeletal.trim() && skeletalParsed == null) errors.skeletal = 'Otot rangka tidak valid, mis. 1,3.'
  else {
    const e = skeletalRangeError(skeletalParsed, muscleParsed, weightParsed)
    if (e) errors.skeletal = e
  }

  const byErr = measuredByTooLongError(f.measuredBy)
  if (byErr) errors.measured_by = byErr

  return { errors, height: heightParsed, weight: weightParsed, fat: fatParsed, muscle: muscleParsed, skeletal: skeletalParsed }
}

function MeasurementFieldsFields({
  state,
  setState,
  errors,
  idPrefix,
  refs,
}: {
  state: MeasurementFieldsState
  setState: (v: MeasurementFieldsState) => void
  errors: Record<string, string>
  idPrefix: string
  refs: Record<string, React.RefObject<HTMLInputElement | null>>
}) {
  return (
    <>
      <label>
        Tanggal
        <input
          ref={refs.date}
          type="date"
          className="pf-fld"
          value={state.date}
          max={todayISOWIB()}
          onChange={(e) => setState({ ...state, date: e.target.value })}
          aria-invalid={errors.date ? 'true' : undefined}
          aria-describedby={errors.date ? `${idPrefix}-date-err` : undefined}
        />
        {errors.date && <span id={`${idPrefix}-date-err`} role="alert" style={{ fontSize: 11, color: '#c0402a' }}>{errors.date}</span>}
      </label>
      <label>
        Tinggi (cm)
        <input
          ref={refs.height}
          className="pf-fld"
          value={state.height}
          onChange={(e) => setState({ ...state, height: e.target.value })}
          placeholder="mis. 131,9 (opsional)"
          inputMode="decimal"
          aria-invalid={errors.height ? 'true' : undefined}
          aria-describedby={errors.height ? `${idPrefix}-height-err` : undefined}
        />
        {errors.height && <span id={`${idPrefix}-height-err`} role="alert" style={{ fontSize: 11, color: '#c0402a' }}>{errors.height}</span>}
      </label>
      <label>
        Berat (kg)
        <input
          ref={refs.weight}
          className="pf-fld"
          value={state.weight}
          onChange={(e) => setState({ ...state, weight: e.target.value })}
          placeholder="mis. 27,4"
          inputMode="decimal"
          aria-invalid={errors.weight ? 'true' : undefined}
          aria-describedby={errors.weight ? `${idPrefix}-weight-err` : undefined}
        />
        {errors.weight && <span id={`${idPrefix}-weight-err`} role="alert" style={{ fontSize: 11, color: '#c0402a' }}>{errors.weight}</span>}
      </label>
      <label>
        Lemak (%)
        <input
          ref={refs.fat}
          className="pf-fld"
          value={state.fat}
          onChange={(e) => setState({ ...state, fat: e.target.value })}
          placeholder="mis. 18,5 (opsional)"
          inputMode="decimal"
          aria-invalid={errors.fat ? 'true' : undefined}
          aria-describedby={errors.fat ? `${idPrefix}-fat-err` : undefined}
        />
        {errors.fat && <span id={`${idPrefix}-fat-err`} role="alert" style={{ fontSize: 11, color: '#c0402a' }}>{errors.fat}</span>}
      </label>
      <label>
        Massa otot (kg)
        <input
          ref={refs.muscle}
          className="pf-fld"
          value={state.muscle}
          onChange={(e) => setState({ ...state, muscle: e.target.value })}
          placeholder="mis. 21,0 (opsional)"
          inputMode="decimal"
          aria-invalid={errors.muscle ? 'true' : undefined}
          aria-describedby={errors.muscle ? `${idPrefix}-muscle-err` : undefined}
        />
        {errors.muscle && <span id={`${idPrefix}-muscle-err`} role="alert" style={{ fontSize: 11, color: '#c0402a' }}>{errors.muscle}</span>}
      </label>
      <label>
        Otot rangka (kg)
        <input
          ref={refs.skeletal}
          className="pf-fld"
          value={state.skeletal}
          onChange={(e) => setState({ ...state, skeletal: e.target.value })}
          placeholder="mis. 1,3 (opsional)"
          inputMode="decimal"
          aria-invalid={errors.skeletal ? 'true' : undefined}
          aria-describedby={errors.skeletal ? `${idPrefix}-skeletal-err` : undefined}
        />
        {errors.skeletal && <span id={`${idPrefix}-skeletal-err`} role="alert" style={{ fontSize: 11, color: '#c0402a' }}>{errors.skeletal}</span>}
      </label>
      <label>
        Diukur oleh (opsional)
        <input
          ref={refs.measuredBy}
          className="pf-fld"
          value={state.measuredBy}
          onChange={(e) => setState({ ...state, measuredBy: e.target.value })}
          placeholder="mis. Coach Sandri / Di rumah"
          maxLength={60}
          aria-invalid={errors.measured_by ? 'true' : undefined}
          aria-describedby={errors.measured_by ? `${idPrefix}-by-err` : undefined}
        />
        {errors.measured_by && <span id={`${idPrefix}-by-err`} role="alert" style={{ fontSize: 11, color: '#c0402a' }}>{errors.measured_by}</span>}
      </label>
    </>
  )
}

function fieldRefFocus(refs: Record<string, React.RefObject<HTMLInputElement | null>>, errs: Record<string, string>) {
  // Urutan fokus = urutan field di form (tanggal dulu, dst).
  const order = ['date', 'height', 'weight', 'fat', 'muscle', 'skeletal', 'measured_by']
  for (const key of order) {
    if (errs[key]) {
      const refKey = key === 'measured_by' ? 'measuredBy' : key
      refs[refKey]?.current?.focus()
      return
    }
  }
}

// --- Form: Catat pengukuran (buat baru) ------------------------------------

function CreateMeasurementForm({
  athleteId,
  birthDate,
  onDone,
  onCancel,
}: {
  athleteId: string
  birthDate: string
  onDone: () => void
  onCancel: () => void
}) {
  const [fields, setFields] = useState<MeasurementFieldsState>(emptyMeasurementFields())
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const mutation = useAddMeasurement(athleteId)
  const refs = {
    date: useRef<HTMLInputElement>(null),
    height: useRef<HTMLInputElement>(null),
    weight: useRef<HTMLInputElement>(null),
    fat: useRef<HTMLInputElement>(null),
    muscle: useRef<HTMLInputElement>(null),
    skeletal: useRef<HTMLInputElement>(null),
    measuredBy: useRef<HTMLInputElement>(null),
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const { errors: errs, height, weight, fat, muscle, skeletal } = validateMeasurementFields(fields, birthDate)
    setErrors(errs)
    setFormError('')
    if (Object.keys(errs).length > 0) {
      requestAnimationFrame(() => fieldRefFocus(refs, errs))
      return
    }
    mutation.mutate(
      {
        date: fields.date,
        weight_kg: weight!,
        height_cm: height ?? undefined,
        fat_pct: fat ?? undefined,
        muscle_kg: muscle ?? undefined,
        skeletal_kg: skeletal ?? undefined,
        measured_by: fields.measuredBy.trim() || undefined,
      },
      {
        onSuccess: onDone,
        onError: (err) => {
          const code = apiCode(err)
          const field = measurementFieldForCode(code)
          const fallback = 'Gagal menyimpan pengukuran. Coba lagi.'
          if (field) {
            const message =
              code === 'MEASUREMENT_DATE_EXISTS'
                ? apiMessage(err, 'Sudah ada pengukuran di tanggal ini.')
                : apiMessage(err, fallback)
            const nextErrs = { [field]: message }
            setErrors(nextErrs)
            requestAnimationFrame(() => fieldRefFocus(refs, nextErrs))
          } else {
            setFormError(apiMessage(err, fallback))
          }
        },
      },
    )
  }

  return (
    <form onSubmit={submit} className="kt-form" aria-label="Catat pengukuran" noValidate>
      <span style={{ fontSize: 15, fontWeight: 600 }}>Catat pengukuran</span>
      <div className="kt-form-grid">
        <MeasurementFieldsFields state={fields} setState={setFields} errors={errors} idPrefix="kt-add" refs={refs} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, alignItems: 'center' }}>
        {formError && <span role="alert" style={{ fontSize: 12, color: '#c0402a' }}>{formError}</span>}
        <button type="button" className="pf-btn-ghost" onClick={onCancel} disabled={mutation.isPending}>Batal</button>
        <button type="submit" className="pf-btn-dark" disabled={mutation.isPending}>{mutation.isPending ? 'Menyimpan…' : 'Simpan pengukuran'}</button>
      </div>
    </form>
  )
}

// --- Form: Ubah pengukuran --------------------------------------------------

function EditMeasurementForm({
  athleteId,
  point,
  birthDate,
  onDone,
  onCancel,
}: {
  athleteId: string
  point: MeasurementPointOut
  birthDate: string
  onDone: () => void
  onCancel: () => void
}) {
  const [fields, setFields] = useState<MeasurementFieldsState>(measurementFieldsFromPoint(point))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const mutation = useUpdateMeasurement(athleteId)
  const refs = {
    date: useRef<HTMLInputElement>(null),
    height: useRef<HTMLInputElement>(null),
    weight: useRef<HTMLInputElement>(null),
    fat: useRef<HTMLInputElement>(null),
    muscle: useRef<HTMLInputElement>(null),
    skeletal: useRef<HTMLInputElement>(null),
    measuredBy: useRef<HTMLInputElement>(null),
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const { errors: errs, height, weight, fat, muscle, skeletal } = validateMeasurementFields(fields, birthDate)
    setErrors(errs)
    setFormError('')
    if (Object.keys(errs).length > 0) {
      requestAnimationFrame(() => fieldRefFocus(refs, errs))
      return
    }
    // PATCH: bidang opsional yang dikosongkan dikirim null (kontrak: "nullable fields can be cleared with null").
    const payload: UpdateMeasurementPayload = {
      date: fields.date,
      weight_kg: weight!,
      height_cm: height,
      fat_pct: fat,
      muscle_kg: muscle,
      skeletal_kg: skeletal,
      measured_by: fields.measuredBy.trim() || null,
    }
    mutation.mutate(
      { id: point.id, payload },
      {
        onSuccess: onDone,
        onError: (err) => {
          const code = apiCode(err)
          const field = measurementFieldForCode(code)
          const fallback = 'Gagal menyimpan. Coba lagi.'
          if (field) {
            const message =
              code === 'MEASUREMENT_DATE_EXISTS'
                ? apiMessage(err, 'Sudah ada pengukuran di tanggal ini.')
                : apiMessage(err, fallback)
            const nextErrs = { [field]: message }
            setErrors(nextErrs)
            requestAnimationFrame(() => fieldRefFocus(refs, nextErrs))
          } else {
            setFormError(apiMessage(err, fallback))
          }
        },
      },
    )
  }

  return (
    <form onSubmit={submit} className="kt-form" style={{ border: '1px solid #e2e3e3', borderRadius: 0, borderTop: '1px solid #eeeeee' }} noValidate>
      <div className="kt-form-grid">
        <MeasurementFieldsFields state={fields} setState={setFields} errors={errors} idPrefix={`kt-edit-${point.id}`} refs={refs} />
      </div>
      {formError && <span role="alert" style={{ fontSize: 12, color: '#c0402a' }}>{formError}</span>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" className="pf-btn-ghost" onClick={onCancel} disabled={mutation.isPending}>Batal</button>
        <button type="submit" className="pf-btn-dark" disabled={mutation.isPending}>Simpan</button>
      </div>
    </form>
  )
}

// --- Konten utama ------------------------------------------------------

function KomposisiTubuhContent({ list, athleteId }: { list: FamilyAthleteListItem[]; athleteId: string }) {
  const [, setParams] = useSearchParams()
  const athleteQuery = useFamilyAthlete(athleteId)
  const measurementsQuery = useMeasurements(athleteId)
  const { isDrawer, drawerOpen, setDrawerOpen, drawerPanelRef, drawerToggleRef } = useAthleteDrawer()

  const [addOpen, setAddOpen] = useState(false)
  const [param, setParam] = useState<ParamKey>('bw')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [actionError, setActionError] = useState('')

  const deleteMutation = useDeleteMeasurement(athleteId)

  function selectAthlete(id: string) {
    setParams((p) => {
      const next = new URLSearchParams(p)
      next.set('anak', id)
      return next
    })
  }

  if (athleteQuery.isError || measurementsQuery.isError) {
    return (
      <div className="pf-shell">
        {!isDrawer && <Sidebar athletes={list} active="Komposisi tubuh" />}
        <main className="pf-main">
          <ErrorState
            message={apiMessage(athleteQuery.error ?? measurementsQuery.error, 'Gagal memuat data komposisi tubuh.')}
            onRetry={() => {
              void athleteQuery.refetch()
              void measurementsQuery.refetch()
            }}
          />
        </main>
      </div>
    )
  }

  if (athleteQuery.isLoading || measurementsQuery.isLoading || !athleteQuery.data || !measurementsQuery.data) {
    return (
      <div className="pf-shell">
        {!isDrawer && <Sidebar athletes={list} active="Komposisi tubuh" />}
        <main className="pf-main">
          <ContentSkeleton />
        </main>
      </div>
    )
  }

  const detail = athleteQuery.data
  const data = measurementsQuery.data
  const latestPoint: MeasurementPointOut | null = data.history[0] ?? data.series[data.series.length - 1] ?? null
  const meta = data.latest
  const hasData = latestPoint != null && meta != null
  const last6 = lastSix(data.series)
  const cur = PARAM_DEFS.find((d) => d.key === param)!
  const geo = hasData ? trendGeometry(last6, param, ACCENT) : null
  const isBmi = param === 'bmi'
  const bmiCols = isBmi ? bmiColumns(last6) : []

  function heightNoteOf(): string {
    if (!meta) return ''
    return meta.height_cm == null ? 'tinggi badan belum tercatat' : `tinggi ${fmtComma(meta.height_cm, 1)} cm`
  }

  const params = hasData
    ? PARAM_DEFS.map((def) => {
        const key = def.key
        const missing = key === 'tb' && latestPoint!.height_cm == null
        const on = param === key
        let value: string
        let unit = def.unit
        let desc = def.desc
        let ref = def.ref
        let sub = ''
        let subDelta = ''
        let delta = ''
        if (key === 'tb') {
          value = missing ? 'Belum tercatat' : fmtComma(latestPoint!.height_cm!, 1)
          unit = missing ? '' : def.unit
          if (missing) {
            desc = meta!.height_last_cm != null
              ? `Pengukuran ${raceDateLong(meta!.date)} · terakhir ${fmtComma(meta!.height_last_cm, 1)} cm (${raceDateLong(meta!.height_last_date!)})`
              : 'Tinggi badan belum pernah dicatat.'
          }
        } else if (key === 'bw') {
          value = fmtComma(latestPoint!.weight_kg, 1)
          delta = meta!.deltas.weight ?? ''
        } else if (key === 'bmi') {
          value = latestPoint!.bmi != null ? fmtComma(latestPoint!.bmi, 1) : '—'
          delta = meta!.deltas.bmi ?? ''
          if (latestPoint!.height_cm == null && meta!.height_last_cm != null) {
            ref = `SEMENTARA PAKAI TINGGI ${raceDateLong(meta!.height_last_date!).toUpperCase()}`
          }
        } else if (key === 'bfp') {
          value = latestPoint!.fat_pct != null ? fmtComma(latestPoint!.fat_pct, 1) : '—'
          delta = meta!.deltas.fat_pct ?? ''
          if (latestPoint!.fat_kg != null) {
            sub = `${fmtComma(latestPoint!.fat_kg, 1)} kg`
            subDelta = meta!.deltas.fat_kg ?? ''
          }
        } else {
          value = latestPoint!.muscle_kg != null ? fmtComma(latestPoint!.muscle_kg, 1) : '—'
          delta = meta!.deltas.muscle ?? ''
          if (latestPoint!.skeletal_kg != null) {
            sub = `Otot rangka ${fmtComma(latestPoint!.skeletal_kg, 1)} kg`
            subDelta = meta!.deltas.skeletal ?? ''
          }
        }
        return {
          key, name: def.name, unit, sub, subDelta, delta, desc, ref, value, missing, on,
        }
      })
    : []

  return (
    <div className="pf-shell">
      {isDrawer ? (
        <div className="pf-drawer" data-open={drawerOpen || undefined} hidden={!drawerOpen}>
          <div className="pf-drawer__backdrop" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
          <div className="pf-drawer__panel" ref={drawerPanelRef} role="dialog" aria-modal="true" aria-label="Menu navigasi">
            <Sidebar athletes={list} active="Komposisi tubuh" />
          </div>
        </div>
      ) : (
        <Sidebar athletes={list} active="Komposisi tubuh" />
      )}
      <main className="pf-main">
        {isDrawer && (
          <button type="button" ref={drawerToggleRef} className="pf-drawer-toggle" onClick={() => setDrawerOpen(true)} aria-label="Buka menu">
            ☰ Menu
          </button>
        )}
        <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span className="pf-mono" style={{ fontSize: 11, letterSpacing: '0.1em', color: '#6c6e70' }}>PROGRES · KOMPOSISI TUBUH</span>
            <h1 style={{ margin: 0, fontSize: 40, fontWeight: 600, letterSpacing: '-0.03em', lineHeight: 1.05 }}>Komposisi tubuh</h1>
            <span style={{ fontSize: 14, color: '#4a4c4e' }}>
              {detail.name} · {detail.age} tahun{detail.level ? ` · ${detail.level}` : ''} · {detail.program.name}
            </span>
          </div>
          <KidPicker list={list} activeId={athleteId} onSelect={selectAthlete} />
        </header>

        <section id="komposisi" aria-labelledby="komp-h" className="pf-card" style={{ borderRadius: 22, padding: 20 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <h2 id="komp-h" style={{ margin: 0, fontSize: 22, fontWeight: 600, letterSpacing: '-0.01em' }}>Pengukuran terakhir</h2>
              {hasData ? (
                <span style={{ fontSize: 13, color: '#4a4c4e' }}>
                  Pengukuran {raceDateLong(meta!.date)}{meta!.measured_by ? ` · diukur ${meta!.measured_by}` : ''} · timbangan analisis komposisi tubuh (BIA) · {heightNoteOf()}
                </span>
              ) : (
                <span style={{ fontSize: 13, color: '#4a4c4e' }}>Belum ada pengukuran yang dicatat untuk anak ini.</span>
              )}
            </div>
            <button
              type="button"
              className="pf-btn-dark"
              style={{ minHeight: 40, padding: '0 16px', borderRadius: 12 }}
              aria-expanded={addOpen}
              onClick={() => { setAddOpen((v) => !v); setActionError('') }}
            >
              {addOpen ? 'Tutup formulir' : '+ Catat pengukuran'}
            </button>
          </div>

          {addOpen && (
            <CreateMeasurementForm
              athleteId={athleteId}
              birthDate={detail.birth_date}
              onDone={() => setAddOpen(false)}
              onCancel={() => setAddOpen(false)}
            />
          )}

          {!hasData && !addOpen && (
            <div style={{ background: '#ffffff', border: '1px dashed #c9cacb', borderRadius: 16, padding: 24, textAlign: 'center', fontSize: 13, color: '#6c6e70' }}>
              Catat pengukuran berat, tinggi, dan komposisi tubuh anak setiap bulan untuk melihat trennya di sini.
            </div>
          )}

          {hasData && (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                <div style={{ flex: '3 1 520px', minWidth: 0, background: '#ffffff', border: '1px solid #e2e3e3', borderRadius: 18, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div role="group" aria-label="Pilih grafik" className="kt-tabs">
                    {PARAM_DEFS.map((d) => (
                      <button
                        key={d.key}
                        type="button"
                        className="kt-tab"
                        aria-pressed={param === d.key}
                        onClick={() => setParam(d.key)}
                        style={{ background: param === d.key ? '#1b1c1e' : 'transparent', color: param === d.key ? '#ffffff' : '#4a4c4e' }}
                      >
                        {d.name}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
                    <div>
                      <div style={{ fontSize: 15, fontWeight: 600 }}>Tren {cur.name}</div>
                      <div style={{ fontSize: 12, color: '#6c6e70' }}>{cur.desc} · {last6.length} pengukuran terakhir{geo?.hint ?? ''}</div>
                    </div>
                    {geo && <span className="pf-mono" style={{ fontSize: 11, color: '#4a4c4e' }}>{geo.range}</span>}
                  </div>
                  <div role="img" aria-label={geo?.aria ?? `Belum ada data ${cur.name.toLowerCase()}.`} className="kt-chart-wrap">
                    {geo && geo.points && (
                      <svg aria-hidden="true" viewBox="0 0 600 160" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: 160, overflow: 'visible' }}>
                        <line x1="0" y1="159.5" x2="600" y2="159.5" stroke="#e2e3e3" strokeWidth="1" />
                        {geo.areaPath && <path d={geo.areaPath} fill="rgba(216,69,42,0.08)" stroke="none" />}
                        <polyline points={geo.points} fill="none" stroke={ACCENT} strokeWidth="2" vectorEffect="non-scaling-stroke" />
                      </svg>
                    )}
                    {geo?.dots.map((d, i) => (
                      <div key={i}>
                        <div className="kt-chart-dot" style={{ left: `${d.leftPct}%`, top: d.topPx, background: d.bg }} />
                        <span className="pf-mono kt-chart-label" style={{ left: `${d.leftPct}%`, top: d.topPx, fontWeight: d.weight, color: d.color }}>{d.label}</span>
                        <span className="pf-mono kt-chart-month" style={{ left: `${d.leftPct}%` }}>{d.month}</span>
                      </div>
                    ))}
                  </div>
                  {isBmi && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px dashed #e2e3e3', paddingTop: 10 }}>
                      <div className="kt-bmi-cols">
                        {bmiCols.map((b, i) => (
                          <div key={i} style={{ background: '#f4f4f4', borderRadius: 10, padding: 8, display: 'flex', flexDirection: 'column', gap: 2, fontWeight: b.bold ? 600 : 400 }}>
                            <span className="pf-mono" style={{ fontSize: 10, color: '#6c6e70' }}>{b.month}</span>
                            <span className="pf-mono" style={{ fontSize: 11 }}>TB {b.h}</span>
                            <span className="pf-mono" style={{ fontSize: 11 }}>BB {b.w}</span>
                          </div>
                        ))}
                      </div>
                      <span style={{ fontSize: 12, lineHeight: 1.5, color: '#4a4c4e' }}>
                        BMI = berat (kg) ÷ tinggi (m)². Untuk anak, BMI dibaca dengan persentil BMI menurut usia dan jenis kelamin, bukan kategori orang dewasa.
                      </span>
                    </div>
                  )}
                </div>
                <div style={{ flex: '2 1 300px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {meta!.coach_note && (
                    <div style={{ background: '#ffffff', border: '1px solid #e2e3e3', borderRadius: 18, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <span className="pf-mono" style={{ fontSize: 11, letterSpacing: '0.08em', color: '#6c6e70' }}>CATATAN COACH · {raceDateLong(meta!.date)}</span>
                      <span style={{ fontSize: 14, lineHeight: 1.5 }}>{meta!.coach_note}</span>
                    </div>
                  )}
                  <div style={{ background: '#eef4f9', border: '1px solid #d3e3ef', borderRadius: 18, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <span className="pf-mono" style={{ fontSize: 11, letterSpacing: '0.08em', color: '#2f5f85' }}>CARA MEMBACA</span>
                    <span style={{ fontSize: 13, lineHeight: 1.55, color: '#24425c' }}>
                      Untuk anak dan remaja, angka dibaca bersama tinggi dan usia (grafik pertumbuhan), bukan rentang orang dewasa. Hasil timbangan adalah estimasi, bukan diagnosis. Yang dilihat adalah tren dari bulan ke bulan. Untuk pertanyaan kesehatan, konsultasikan dengan dokter anak.
                    </span>
                  </div>
                  <div style={{ background: '#f4f4f4', border: '1px solid #e2e3e3', borderRadius: 16, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <span className="pf-mono" style={{ fontSize: 10, letterSpacing: '0.08em', color: '#6c6e70' }}>SIAPA YANG MELIHAT</span>
                    <span style={{ fontSize: 12, lineHeight: 1.5, color: '#4a4c4e' }}>Data komposisi tubuh hanya terlihat oleh orang tua/wali di akun keluarga ini.</span>
                  </div>
                </div>
              </div>

              <div className="kt-comp-grid" role="list">
                {params.map((p) => (
                  <button
                    key={p.key}
                    role="listitem"
                    type="button"
                    className="kt-param-card"
                    aria-pressed={p.on}
                    onClick={() => setParam(p.key)}
                    style={{
                      background: p.missing ? '#fffaf8' : '#ffffff',
                      border: `1px solid ${p.on ? ACCENT : p.missing ? '#f0c4b8' : '#e2e3e3'}`,
                      boxShadow: p.on ? `inset 0 0 0 1px ${ACCENT}` : 'none',
                    }}
                  >
                    <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <span style={{ fontSize: 13, fontWeight: 600 }}>{p.name}</span>
                      {p.delta && <span className="pf-mono" style={{ fontSize: 10, color: '#4a4c4e' }}>{p.delta}</span>}
                    </span>
                    <span style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
                      <span style={{ fontSize: p.missing ? 18 : 24, fontWeight: 600, letterSpacing: '-0.02em', color: p.missing ? '#b53a22' : '#1b1c1e' }}>{p.value}</span>
                      {p.unit && <span style={{ fontSize: 12, color: '#6c6e70' }}>{p.unit}</span>}
                    </span>
                    {p.sub && (
                      <span style={{ fontSize: 12, color: '#1b1c1e' }}>
                        <b style={{ fontWeight: 600 }}>{p.sub}</b>{' '}
                        {p.subDelta && <span className="pf-mono" style={{ fontSize: 10, color: '#4a4c4e' }}>{p.subDelta}</span>}
                      </span>
                    )}
                    {p.missing && (
                      <span className="pf-mono" style={{ alignSelf: 'flex-start', fontSize: 9.5, letterSpacing: '0.05em', padding: '3px 7px', borderRadius: 5, background: '#fdece8', color: '#b53a22' }}>
                        BELUM DIISI
                      </span>
                    )}
                    <span style={{ fontSize: 12, color: '#4a4c4e' }}>{p.desc}</span>
                    <span className="pf-mono" style={{ fontSize: 9.5, letterSpacing: '0.03em', color: '#6c6e70', borderTop: '1px dashed #e2e3e3', paddingTop: 6 }}>{p.ref}</span>
                  </button>
                ))}
              </div>
            </>
          )}

          {hasData && (
            <div className="kt-history-wrap" style={{ background: '#ffffff', border: '1px solid #e2e3e3', borderRadius: 18, overflow: 'hidden' }}>
              <div style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, borderBottom: '1px solid #e2e3e3' }}>
                <span style={{ fontSize: 15, fontWeight: 600 }}>Riwayat pengukuran</span>
                <span className="pf-mono" style={{ fontSize: 10, color: '#6c6e70' }}>SETIAP BULAN · SEBELUM LATIHAN</span>
              </div>

              {actionError && <div role="alert" style={{ padding: '8px 18px', fontSize: 12, color: '#c0402a' }}>{actionError}</div>}

              <div className="kt-history-table-view" style={{ overflowX: 'auto' }}>
                <table className="kt-history-table">
                  <thead>
                    <tr className="pf-mono" style={{ fontSize: 10, letterSpacing: '0.06em', color: '#6c6e70' }}>
                      <th scope="col" data-align="left">TANGGAL</th>
                      <th scope="col">TINGGI (CM)</th>
                      <th scope="col">BERAT (KG)</th>
                      <th scope="col">BMI</th>
                      <th scope="col">LEMAK (%)</th>
                      <th scope="col">LEMAK (KG)</th>
                      <th scope="col">OTOT (KG)</th>
                      <th scope="col">OTOT RANGKA (KG)</th>
                      <th scope="col" data-align="left">DIUKUR OLEH</th>
                      <th scope="col" data-align="left">AKSI</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.history.map((h) => {
                      if (editingId === h.id) {
                        return (
                          <tr key={h.id}>
                            <td colSpan={10} style={{ padding: 0, textAlign: 'left' }}>
                              <EditMeasurementForm athleteId={athleteId} point={h} birthDate={detail.birth_date} onDone={() => setEditingId(null)} onCancel={() => setEditingId(null)} />
                            </td>
                          </tr>
                        )
                      }
                      return (
                        <tr key={h.id} className="kt-row">
                          <td data-align="left">{raceDateLong(h.date)}</td>
                          <td className="pf-mono" style={{ color: h.height_cm == null ? '#b53a22' : '#1b1c1e' }}>{h.height_cm == null ? 'BELUM' : fmtComma(h.height_cm, 1)}</td>
                          <td className="pf-mono">{fmtComma(h.weight_kg, 1)}</td>
                          <td className="pf-mono">{h.bmi != null ? fmtComma(h.bmi, 1) : '—'}</td>
                          <td className="pf-mono">{h.fat_pct != null ? fmtComma(h.fat_pct, 1) : '—'}</td>
                          <td className="pf-mono">{h.fat_kg != null ? fmtComma(h.fat_kg, 1) : '—'}</td>
                          <td className="pf-mono">{h.muscle_kg != null ? fmtComma(h.muscle_kg, 1) : '—'}</td>
                          <td className="pf-mono">{h.skeletal_kg != null ? fmtComma(h.skeletal_kg, 1) : '—'}</td>
                          <td data-align="left" style={{ color: '#4a4c4e' }}>{h.measured_by ?? '—'}</td>
                          <td data-align="left" style={{ whiteSpace: 'nowrap' }}>
                            {confirmDeleteId === h.id ? (
                              <>
                                <button
                                  type="button"
                                  className="pf-btn-ghost"
                                  style={{ color: '#b53a22' }}
                                  onClick={() => deleteMutation.mutate(h.id, {
                                    onSettled: () => setConfirmDeleteId(null),
                                    onError: (err) => setActionError(apiMessage(err, 'Gagal menghapus pengukuran.')),
                                  })}
                                >
                                  Ya, hapus
                                </button>
                                <button type="button" className="pf-btn-ghost" onClick={() => setConfirmDeleteId(null)}>Batal</button>
                              </>
                            ) : (
                              <>
                                <button type="button" className="pf-btn-ghost" onClick={() => setEditingId(h.id)}>Ubah</button>
                                <button type="button" className="pf-btn-ghost" style={{ color: '#b53a22' }} onClick={() => setConfirmDeleteId(h.id)}>Hapus</button>
                              </>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {/* <560px (kontainer .kt-history-wrap): tabel diganti kartu bertumpuk
                  — sama pola dgn Riwayat lomba, kolom tidak lagi terpotong/scroll
                  horizontal, tombol Ubah/Hapus tetap terlihat penuh di viewport. */}
              <div className="kt-history-cards" style={{ padding: 12 }}>
                {data.history.map((h) => {
                  if (editingId === h.id) {
                    return (
                      <div key={h.id} className="kt-history-card">
                        <EditMeasurementForm athleteId={athleteId} point={h} birthDate={detail.birth_date} onDone={() => setEditingId(null)} onCancel={() => setEditingId(null)} />
                      </div>
                    )
                  }
                  return (
                    <div key={h.id} className="kt-history-card">
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{raceDateLong(h.date)}</div>
                      <div className="kt-history-card-grid pf-mono">
                        <span>Tinggi: <span style={{ color: h.height_cm == null ? '#b53a22' : undefined }}>{h.height_cm == null ? 'BELUM' : `${fmtComma(h.height_cm, 1)} cm`}</span></span>
                        <span>Berat: {fmtComma(h.weight_kg, 1)} kg</span>
                        <span>BMI: {h.bmi != null ? fmtComma(h.bmi, 1) : '—'}</span>
                        <span>Lemak: {h.fat_pct != null ? `${fmtComma(h.fat_pct, 1)}%` : '—'}</span>
                        <span>Otot: {h.muscle_kg != null ? `${fmtComma(h.muscle_kg, 1)} kg` : '—'}</span>
                        <span>Otot rangka: {h.skeletal_kg != null ? `${fmtComma(h.skeletal_kg, 1)} kg` : '—'}</span>
                      </div>
                      <div style={{ fontSize: 12, color: '#6c6e70' }}>Diukur oleh: {h.measured_by ?? '—'}</div>
                      <div className="kt-history-card-actions">
                        {confirmDeleteId === h.id ? (
                          <>
                            <button
                              type="button"
                              className="pf-btn-ghost"
                              style={{ color: '#b53a22' }}
                              onClick={() => deleteMutation.mutate(h.id, {
                                onSettled: () => setConfirmDeleteId(null),
                                onError: (err) => setActionError(apiMessage(err, 'Gagal menghapus pengukuran.')),
                              })}
                            >
                              Ya, hapus
                            </button>
                            <button type="button" className="pf-btn-ghost" onClick={() => setConfirmDeleteId(null)}>Batal</button>
                          </>
                        ) : (
                          <>
                            <button type="button" className="pf-btn-ghost" onClick={() => setEditingId(h.id)}>Ubah</button>
                            <button type="button" className="pf-btn-ghost" style={{ color: '#b53a22' }} onClick={() => setConfirmDeleteId(h.id)}>Hapus</button>
                          </>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  )
}

export function KomposisiTubuhPage() {
  const athletesQuery = useFamilyAthletes()
  const list = athletesQuery.data ?? []
  const [params] = useSearchParams()
  const requestedId = params.get('anak')
  const activeId = (requestedId && list.some((a) => a.id === requestedId) ? requestedId : list[0]?.id) ?? null

  if (athletesQuery.isLoading) {
    return (
      <div className="pf">
        <PageSkeleton />
      </div>
    )
  }
  if (athletesQuery.isError || !activeId) {
    return (
      <div className="pf">
        <PageSkeleton />
      </div>
    )
  }

  return (
    <div className="pf">
      <KomposisiTubuhContent list={list} athleteId={activeId} />
    </div>
  )
}
