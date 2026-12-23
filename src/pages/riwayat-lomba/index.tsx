/**
 * Halaman Riwayat lomba (orang tua), kontrak papan 3.6, desain v6
 * (RiwayatLomba.dc.html) — dibangun di atas kerangka sidebar/kartu anak
 * yang sama dengan Profil anak (lihat features/family/shell.tsx).
 *
 * Penyimpangan dari desain (kontrak §FE, "Deviations to list"):
 * 1. Tidak ada status "Menunggu verifikasi" / "TERVERIFIKASI" di mana pun —
 *    hasil yang dilaporkan orang tua langsung terhitung (stats, medali, PB,
 *    chart). `sel.statusLong` di desain TIDAK dipakai.
 * 2. Form menambahkan "Lokasi (opsional)" dan "Medali" (desain tidak punya
 *    keduanya secara eksplisit sebagai field terpisah).
 * 3. "Ubah" / "Hapus" tersedia di detail (lomba & tiap hasil), dengan
 *    konfirmasi inline (bukan modal) — tidak ada di desain (yang hanya
 *    data contoh baca-saja + satu form tambah).
 * 4. "Peringkat" + "dari" (field_size) bersifat opsional.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  ErrorState,
  KidPicker,
  Sidebar,
  Skel,
  apiCode,
  apiMessage,
  useAthleteDrawer,
} from '@/features/family/shell'
import { openAuthedFileInNewTab } from '@/features/family/blob'
import { trimOrNull, validateUploadFile } from '@/features/family/model'
import {
  useDeleteRace,
  useDeleteRaceFile,
  useDeleteRaceResult,
  useFamilyAthlete,
  useFamilyAthletes,
  useRaceHistory,
  useReportRaceResult,
  useUpdateRace,
  useUpdateRaceResult,
  useUploadRaceFile,
} from '@/features/family/queries'
import {
  EVENT_OPTIONS,
  MEDAL_LABEL,
  formatSecondsComma,
  formatTimeFromMs,
  isTimedEvent,
  medalColors,
  medalFromRank,
  parseSecondsInput,
  pbChartGeometry,
  raceDateError,
  raceDateParts,
  rankFieldSizeError,
  todayISOWIB,
  MIN_RACE_DATE,
} from '@/features/family/race-model'
import type { FamilyAthleteListItem, Medal, RaceEventKey, RaceOut } from '@/features/family/types'
import '../profil-anak/profil-anak.css'
import './riwayat-lomba.css'

const FLAG_ICON = 'M5 21V4M5 4h11l-2 4 2 4H5'
const MEDAL_ICON = 'M7 3h3l2 5 2-5h3l-3.5 7M12 22a5 5 0 1 0 0-10a5 5 0 0 0 0 10M12 15v4'
const TIMER_ICON = 'M12 10v4l2.5 1.5M9 2h6M12 22a8 8 0 1 0 0-16a8 8 0 0 0 0 16'

type MedalChoice = Exclude<Medal, null> | ''

// --- Kerangka halaman (sidebar + daftar anak), sama pola dgn Profil anak ---

function ContentSkeleton() {
  return (
    <>
      <div className="pf-card" style={{ borderRadius: 20 }}>
        <Skel width={260} height={16} />
      </div>
      <section className="pf-card">
        <Skel width={160} height={18} />
        <div className="rl-pb-chart" aria-hidden="true">
          <Skel width="100%" height={120} />
        </div>
      </section>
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

// --- Form: Laporkan hasil lomba (buat baru) --------------------------------

function MedalSelect({ value, onChange }: { value: MedalChoice; onChange: (v: MedalChoice) => void }) {
  return (
    <select className="pf-fld" value={value} onChange={(e) => onChange(e.target.value as MedalChoice)} aria-label="Medali">
      <option value="">Tanpa medali</option>
      <option value="emas">Emas</option>
      <option value="perak">Perak</option>
      <option value="perunggu">Perunggu</option>
    </select>
  )
}

interface ResultFieldsState {
  event: RaceEventKey
  resultValue: string
  rank: string
  fieldSize: string
  medal: MedalChoice
  medalTouched: boolean
}

function emptyResultFields(): ResultFieldsState {
  return { event: 'sprint_200', resultValue: '', rank: '', fieldSize: '', medal: '', medalTouched: false }
}

function ResultFieldsFields({
  state,
  setState,
  errors,
  idPrefix,
  refs,
}: {
  state: ResultFieldsState
  setState: (v: ResultFieldsState) => void
  errors: Record<string, string>
  idPrefix: string
  refs: Record<string, React.RefObject<HTMLInputElement | HTMLSelectElement | null>>
}) {
  const timed = isTimedEvent(state.event)
  function setRank(rank: string) {
    const nextMedal = state.medalTouched ? state.medal : medalFromRank(rank ? Number(rank) : null)
    setState({ ...state, rank, medal: nextMedal })
  }
  return (
    <>
      <label>
        Nomor lomba
        <select
          className="pf-fld"
          value={state.event}
          onChange={(e) => setState({ ...state, event: e.target.value as RaceEventKey })}
        >
          {EVENT_OPTIONS.map((o) => (
            <option key={o.key} value={o.key}>{o.label}</option>
          ))}
        </select>
      </label>
      <label>
        {timed ? 'Waktu (detik)' : 'Hasil (skor)'}
        <input
          ref={refs.result as React.RefObject<HTMLInputElement>}
          className="pf-fld"
          value={state.resultValue}
          onChange={(e) => setState({ ...state, resultValue: e.target.value })}
          placeholder={timed ? (state.event === 'm500' || state.event === 'm1000' ? 'mis. 24,6 atau 1:04,2' : 'mis. 24,6') : 'mis. Skor 7,2'}
          maxLength={timed ? undefined : 50}
          aria-invalid={errors.result ? 'true' : undefined}
          aria-describedby={errors.result ? `${idPrefix}-result-err` : undefined}
        />
        {errors.result && <span id={`${idPrefix}-result-err`} role="alert" style={{ fontSize: 11, color: '#c0402a' }}>{errors.result}</span>}
      </label>
      <label>
        Peringkat
        <input
          ref={refs.rank as React.RefObject<HTMLInputElement>}
          className="pf-fld"
          value={state.rank}
          onChange={(e) => setRank(e.target.value)}
          placeholder="mis. 2 (opsional)"
          inputMode="numeric"
          aria-invalid={errors.rank ? 'true' : undefined}
          aria-describedby={errors.rank ? `${idPrefix}-rank-err` : undefined}
        />
        {errors.rank && <span id={`${idPrefix}-rank-err`} role="alert" style={{ fontSize: 11, color: '#c0402a' }}>{errors.rank}</span>}
      </label>
      <label>
        dari (opsional)
        <input
          className="pf-fld"
          value={state.fieldSize}
          onChange={(e) => setState({ ...state, fieldSize: e.target.value })}
          placeholder="mis. 12"
          inputMode="numeric"
        />
      </label>
      <label>
        Medali
        <MedalSelect value={state.medal} onChange={(medal) => setState({ ...state, medal, medalTouched: true })} />
      </label>
    </>
  )
}

function raceFieldForCode(code: string | undefined): string | null {
  if (code === 'RACE_NAME_REQUIRED' || code === 'RACE_NAME_TOO_LONG') return 'name'
  if (code === 'RACE_LOCATION_TOO_LONG') return 'location'
  if (code === 'RACE_DATE_INVALID') return 'date'
  if (code === 'RACE_TIME_REQUIRED' || code === 'RACE_RESULT_REQUIRED' || code === 'RACE_RESULT_TOO_LONG') return 'result'
  if (code === 'RACE_RANK_INVALID') return 'rank'
  return null
}

function CreateReportForm({ athleteId, onDone, onCancel }: { athleteId: string; onDone: (raceId: string) => void; onCancel: () => void }) {
  const [name, setName] = useState('')
  const [date, setDate] = useState('')
  const [location, setLocation] = useState('')
  const [fields, setFields] = useState<ResultFieldsState>(emptyResultFields())
  const [files, setFiles] = useState<File[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [progress, setProgress] = useState('')
  const reportMutation = useReportRaceResult(athleteId)
  const uploadMutation = useUploadRaceFile(athleteId)
  const nameRef = useRef<HTMLInputElement>(null)
  const dateRef = useRef<HTMLInputElement>(null)
  const locationRef = useRef<HTMLInputElement>(null)
  const resultRef = useRef<HTMLInputElement>(null)
  const rankRef = useRef<HTMLInputElement>(null)

  function onPickFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (picked.length === 0) return
    if (files.length + picked.length > 3) {
      setFormError('Maksimal 3 lampiran per lomba.')
      return
    }
    for (const f of picked) {
      const err = validateUploadFile(f, 'document')
      if (err) {
        setFormError(err)
        return
      }
    }
    setFormError('')
    setFiles((prev) => [...prev, ...picked])
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!name.trim()) errs.name = 'Isi nama lomba dulu.'
    const dateErr = raceDateError(date)
    if (dateErr) errs.date = dateErr
    if (isTimedEvent(fields.event)) {
      if (parseSecondsInput(fields.resultValue) == null) errs.result = 'Isi waktu dalam detik, mis. 24,6.'
    } else if (!fields.resultValue.trim()) {
      errs.result = 'Isi hasil lomba.'
    }
    const rankErr = rankFieldSizeError(fields.rank, fields.fieldSize)
    if (rankErr) errs.rank = rankErr
    setErrors(errs)
    setFormError('')
    if (Object.keys(errs).length > 0) {
      requestAnimationFrame(() => {
        if (errs.name) nameRef.current?.focus()
        else if (errs.date) dateRef.current?.focus()
        else if (errs.result) resultRef.current?.focus()
        else if (errs.rank) rankRef.current?.focus()
      })
      return
    }
    const payload = {
      name: name.trim(),
      date,
      location: trimOrNull(location),
      event: fields.event,
      ...(isTimedEvent(fields.event)
        ? { time_seconds: parseSecondsInput(fields.resultValue) ?? undefined }
        : { result_text: fields.resultValue.trim() }),
      rank: fields.rank ? Number(fields.rank) : undefined,
      field_size: fields.fieldSize ? Number(fields.fieldSize) : undefined,
      medal: fields.medal || undefined,
    }
    reportMutation.mutate(payload, {
      onSuccess: async (raceOut) => {
        if (files.length > 0) {
          for (let i = 0; i < files.length; i++) {
            setProgress(`Mengunggah lampiran ${i + 1} dari ${files.length}…`)
            try {
              await uploadMutation.mutateAsync({ raceId: raceOut.id, file: files[i] })
            } catch (err) {
              if (apiCode(err) === 'RACE_FILE_LIMIT') {
                setFormError(apiMessage(err, 'Maksimal 3 lampiran per lomba.'))
                break
              }
              setFormError(apiMessage(err, 'Gagal mengunggah lampiran.'))
            }
          }
          setProgress('')
        }
        onDone(raceOut.id)
      },
      onError: (err) => {
        const code = apiCode(err)
        const field = raceFieldForCode(code)
        const fallback = 'Gagal menyimpan hasil lomba. Coba lagi.'
        if (field) {
          setErrors({ [field]: apiMessage(err, fallback) })
          requestAnimationFrame(() => {
            if (field === 'name') nameRef.current?.focus()
            else if (field === 'location') locationRef.current?.focus()
            else if (field === 'date') dateRef.current?.focus()
            else if (field === 'result') resultRef.current?.focus()
            else if (field === 'rank') rankRef.current?.focus()
          })
        } else {
          setFormError(apiMessage(err, fallback))
        }
      },
    })
  }

  const pending = reportMutation.isPending || uploadMutation.isPending

  return (
    <form onSubmit={submit} className="rl-form" aria-label="Laporkan hasil lomba">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 15, fontWeight: 600 }}>Laporkan hasil lomba</span>
      </div>
      <div className="rl-form-grid">
        <label>
          Nama lomba
          <input
            ref={nameRef}
            className="pf-fld"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="mis. Kejuaraan antarklub"
            maxLength={150}
            aria-invalid={errors.name ? 'true' : undefined}
            aria-describedby={errors.name ? 'rl-name-err' : undefined}
          />
          {errors.name && <span id="rl-name-err" role="alert" style={{ fontSize: 11, color: '#c0402a' }}>{errors.name}</span>}
        </label>
        <label>
          Tanggal
          <input
            ref={dateRef}
            type="date"
            className="pf-fld"
            value={date}
            max={todayISOWIB()}
            min={MIN_RACE_DATE}
            onChange={(e) => setDate(e.target.value)}
            aria-invalid={errors.date ? 'true' : undefined}
            aria-describedby={errors.date ? 'rl-date-err' : undefined}
          />
          {errors.date && <span id="rl-date-err" role="alert" style={{ fontSize: 11, color: '#c0402a' }}>{errors.date}</span>}
        </label>
        <label>
          Lokasi (opsional)
          <input
            ref={locationRef}
            className="pf-fld"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="mis. Bandung"
            maxLength={150}
            aria-invalid={errors.location ? 'true' : undefined}
            aria-describedby={errors.location ? 'rl-location-err' : undefined}
          />
          {errors.location && <span id="rl-location-err" role="alert" style={{ fontSize: 11, color: '#c0402a' }}>{errors.location}</span>}
        </label>
        <ResultFieldsFields
          state={fields}
          setState={setFields}
          errors={errors}
          idPrefix="rl"
          refs={{ result: resultRef, rank: rankRef }}
        />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          Lampiran (opsional, maks. 3)
          <label className="pf-file-label pf-btn-ghost" data-disabled={files.length >= 3 || pending || undefined}>
            + Pilih file
            <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple onChange={onPickFiles} disabled={files.length >= 3 || pending} />
          </label>
          {files.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {files.map((f, i) => (
                <span key={i} className="rl-file-chip">
                  {f.name}
                  <button type="button" aria-label={`Hapus ${f.name}`} onClick={() => setFiles((prev) => prev.filter((_, j) => j !== i))} style={{ border: 0, background: 'none', cursor: 'pointer', color: '#b53a22' }}>
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
      {progress && <span role="status" style={{ fontSize: 12, color: '#6c6e70' }}>{progress}</span>}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, alignItems: 'center' }}>
        {formError && <span role="alert" style={{ fontSize: 12, color: '#c0402a' }}>{formError}</span>}
        <button type="button" className="pf-btn-ghost" onClick={onCancel} disabled={pending}>Batal</button>
        <button type="submit" className="pf-btn-dark" disabled={pending}>{pending ? 'Menyimpan…' : 'Simpan hasil lomba'}</button>
      </div>
    </form>
  )
}

// --- Form: Ubah lomba (nama/tanggal/lokasi) --------------------------------

function EditRaceForm({ athleteId, race, onDone, onCancel }: { athleteId: string; race: RaceOut; onDone: () => void; onCancel: () => void }) {
  const [name, setName] = useState(race.name)
  const [date, setDate] = useState(race.date)
  const [location, setLocation] = useState(race.location ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const mutation = useUpdateRace(athleteId)
  const nameRef = useRef<HTMLInputElement>(null)
  const locationRef = useRef<HTMLInputElement>(null)
  const dateRef = useRef<HTMLInputElement>(null)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!name.trim()) errs.name = 'Isi nama lomba dulu.'
    const dateErr = raceDateError(date)
    if (dateErr) errs.date = dateErr
    setErrors(errs)
    setFormError('')
    if (Object.keys(errs).length > 0) {
      requestAnimationFrame(() => {
        if (errs.name) nameRef.current?.focus()
        else if (errs.date) dateRef.current?.focus()
      })
      return
    }
    mutation.mutate(
      { raceId: race.id, payload: { name: name.trim(), date, location: trimOrNull(location) } },
      {
        onSuccess: onDone,
        onError: (err) => {
          const field = raceFieldForCode(apiCode(err))
          const fallback = 'Gagal menyimpan. Coba lagi.'
          if (field) {
            setErrors({ [field]: apiMessage(err, fallback) })
            requestAnimationFrame(() => {
              if (field === 'name') nameRef.current?.focus()
              else if (field === 'location') locationRef.current?.focus()
              else if (field === 'date') dateRef.current?.focus()
            })
          } else {
            setFormError(apiMessage(err, fallback))
          }
        },
      },
    )
  }

  return (
    <form onSubmit={submit} className="rl-form" style={{ padding: '12px 14px' }}>
      <div className="rl-form-grid">
        <label>
          Nama lomba
          <input
            ref={nameRef}
            className="pf-fld"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={150}
            aria-invalid={errors.name ? 'true' : undefined}
            aria-describedby={errors.name ? 'rl-edit-name-err' : undefined}
          />
          {errors.name && <span id="rl-edit-name-err" role="alert" style={{ fontSize: 11, color: '#c0402a' }}>{errors.name}</span>}
        </label>
        <label>
          Tanggal
          <input
            ref={dateRef}
            type="date"
            className="pf-fld"
            value={date}
            max={todayISOWIB()}
            min={MIN_RACE_DATE}
            onChange={(e) => setDate(e.target.value)}
            aria-invalid={errors.date ? 'true' : undefined}
            aria-describedby={errors.date ? 'rl-edit-date-err' : undefined}
          />
          {errors.date && <span id="rl-edit-date-err" role="alert" style={{ fontSize: 11, color: '#c0402a' }}>{errors.date}</span>}
        </label>
        <label>
          Lokasi (opsional)
          <input
            ref={locationRef}
            className="pf-fld"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            maxLength={150}
            aria-invalid={errors.location ? 'true' : undefined}
            aria-describedby={errors.location ? 'rl-edit-location-err' : undefined}
          />
          {errors.location && <span id="rl-edit-location-err" role="alert" style={{ fontSize: 11, color: '#c0402a' }}>{errors.location}</span>}
        </label>
      </div>
      {formError && <span role="alert" style={{ fontSize: 12, color: '#c0402a' }}>{formError}</span>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" className="pf-btn-ghost" onClick={onCancel}>Batal</button>
        <button type="submit" className="pf-btn-dark" disabled={mutation.isPending}>Simpan</button>
      </div>
    </form>
  )
}

// --- Form: Ubah hasil (per nomor) ------------------------------------------

function EditResultForm({
  athleteId,
  raceId,
  result,
  onDone,
  onCancel,
}: {
  athleteId: string
  raceId: string
  result: RaceOut['results'][number]
  onDone: () => void
  onCancel: () => void
}) {
  const initialMedal: MedalChoice = (result.medal ?? '') as MedalChoice
  const [fields, setFields] = useState<ResultFieldsState>({
    event: result.event,
    resultValue: result.time_ms != null ? formatTimeFromMs(result.time_ms) : (result.result_label ?? ''),
    rank: result.rank != null ? String(result.rank) : '',
    fieldSize: result.field_size != null ? String(result.field_size) : '',
    medal: initialMedal,
    medalTouched: initialMedal !== medalFromRank(result.rank),
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const mutation = useUpdateRaceResult(athleteId)
  const resultRef = useRef<HTMLInputElement>(null)
  const rankRef = useRef<HTMLInputElement>(null)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (isTimedEvent(fields.event)) {
      if (parseSecondsInput(fields.resultValue) == null) errs.result = 'Isi waktu dalam detik, mis. 24,6.'
    } else if (!fields.resultValue.trim()) {
      errs.result = 'Isi hasil lomba.'
    }
    const rankErr = rankFieldSizeError(fields.rank, fields.fieldSize)
    if (rankErr) errs.rank = rankErr
    setErrors(errs)
    if (Object.keys(errs).length > 0) {
      requestAnimationFrame(() => {
        if (errs.result) resultRef.current?.focus()
        else if (errs.rank) rankRef.current?.focus()
      })
      return
    }
    const payload = {
      event: fields.event,
      ...(isTimedEvent(fields.event)
        ? { time_seconds: parseSecondsInput(fields.resultValue) ?? undefined }
        : { result_text: fields.resultValue.trim() }),
      rank: fields.rank ? Number(fields.rank) : undefined,
      field_size: fields.fieldSize ? Number(fields.fieldSize) : undefined,
      medal: fields.medal || undefined,
    }
    mutation.mutate(
      { raceId, resultId: result.id, payload },
      {
        onSuccess: onDone,
        onError: (err) => {
          const field = raceFieldForCode(apiCode(err))
          const fallback = 'Gagal menyimpan. Coba lagi.'
          if (field === 'result' || field === 'rank') {
            setErrors({ [field]: apiMessage(err, fallback) })
            requestAnimationFrame(() => {
              if (field === 'result') resultRef.current?.focus()
              else rankRef.current?.focus()
            })
          } else {
            setFormError(apiMessage(err, fallback))
          }
        },
      },
    )
  }

  return (
    <>
      <form onSubmit={submit} className="rl-form" style={{ borderRadius: 0, border: 0, borderTop: '1px solid #eeeeee', padding: '12px 14px' }}>
        <div className="rl-form-grid">
          <ResultFieldsFields state={fields} setState={setFields} errors={errors} idPrefix={`er-${result.id}`} refs={{ result: resultRef, rank: rankRef }} />
        </div>
        {formError && <span role="alert" style={{ fontSize: 12, color: '#c0402a' }}>{formError}</span>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="pf-btn-ghost" onClick={onCancel}>Batal</button>
          <button type="submit" className="pf-btn-dark" disabled={mutation.isPending}>Simpan</button>
        </div>
      </form>
    </>
  )
}

function EditResultFormRow(props: Parameters<typeof EditResultForm>[0]) {
  return (
    <tr>
      <td colSpan={5} style={{ padding: 0 }}>
        <EditResultForm {...props} />
      </td>
    </tr>
  )
}

// --- Grafik PB ---------------------------------------------------------

function PbChart({ chart }: { chart: Array<{ race_id: string; date: string; ms: number }> }) {
  const geo = pbChartGeometry(chart)
  return (
    <div className="rl-pb-card">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 600 }}>Rekor pribadi · Sprint 200 m</div>
          <div style={{ fontSize: 12, color: '#6c6e70' }}>Waktu terbaik di setiap lomba, makin rendah makin cepat</div>
        </div>
        {geo.summary && <span className="pf-mono" style={{ fontSize: 11, color: '#1f7d52' }}>{geo.summary}</span>}
      </div>
      {chart.length === 0 ? (
        <div style={{ padding: '18px 0', textAlign: 'center', fontSize: 13, color: '#6c6e70' }}>Belum ada data Sprint 200 m.</div>
      ) : (
        <div role="img" aria-label={geo.aria} className="rl-pb-chart">
          {geo.points && (
            <svg aria-hidden="true" viewBox="0 0 600 140" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: 140, overflow: 'visible' }}>
              <line x1="0" y1="139.5" x2="600" y2="139.5" stroke="#e2e3e3" strokeWidth="1" />
              <polyline points={geo.points} fill="none" stroke="#1b1c1e" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            </svg>
          )}
          {geo.dots.map((d, i) => (
            <div key={i}>
              <div className="rl-pb-dot" style={{ left: `${d.leftPct}%`, top: d.topPx, background: d.current ? '#1b1c1e' : '#ffffff' }} />
              <span className="pf-mono rl-pb-label" style={{ left: `${d.leftPct}%`, top: d.topPx, fontWeight: d.current ? 600 : 400 }}>{d.label}</span>
              <span className="pf-mono rl-pb-month" style={{ left: `${d.leftPct}%` }}>{d.month}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// --- Konten utama ------------------------------------------------------

function RiwayatLombaContent({ list, athleteId }: { list: FamilyAthleteListItem[]; athleteId: string }) {
  const [, setParams] = useSearchParams()
  const athleteQuery = useFamilyAthlete(athleteId)
  const raceQuery = useRaceHistory(athleteId)
  const { isDrawer, drawerOpen, setDrawerOpen, drawerPanelRef, drawerToggleRef } = useAthleteDrawer()

  const [reportOpen, setReportOpen] = useState(false)
  const [yearFilter, setYearFilter] = useState('Semua')
  const [discFilter, setDiscFilter] = useState('Semua')
  const [selectedRaceId, setSelectedRaceId] = useState<string | null>(null)
  const [editingRace, setEditingRace] = useState(false)
  const [confirmDeleteRace, setConfirmDeleteRace] = useState(false)
  const [editingResultId, setEditingResultId] = useState<string | null>(null)
  const [confirmDeleteResultId, setConfirmDeleteResultId] = useState<string | null>(null)
  const [confirmDeleteFileId, setConfirmDeleteFileId] = useState<string | null>(null)
  const [actionError, setActionError] = useState('')

  const deleteRaceMutation = useDeleteRace(athleteId)
  const deleteResultMutation = useDeleteRaceResult(athleteId)
  const deleteFileMutation = useDeleteRaceFile(athleteId)
  const uploadFileMutation = useUploadRaceFile(athleteId)
  const [addFilePending, setAddFilePending] = useState(false)

  function selectAthlete(id: string) {
    setParams((p) => {
      const next = new URLSearchParams(p)
      next.set('anak', id)
      return next
    })
  }

  if (athleteQuery.isError || raceQuery.isError) {
    return (
      <div className="pf-shell">
        {!isDrawer && <Sidebar athletes={list} active="Riwayat lomba" />}
        <main className="pf-main">
          <ErrorState
            message={apiMessage(athleteQuery.error ?? raceQuery.error, 'Gagal memuat riwayat lomba.')}
            onRetry={() => {
              void athleteQuery.refetch()
              void raceQuery.refetch()
            }}
          />
        </main>
      </div>
    )
  }

  if (athleteQuery.isLoading || raceQuery.isLoading || !athleteQuery.data || !raceQuery.data) {
    return (
      <div className="pf-shell">
        {!isDrawer && <Sidebar athletes={list} active="Riwayat lomba" />}
        <main className="pf-main">
          <ContentSkeleton />
        </main>
      </div>
    )
  }

  const detail = athleteQuery.data
  const history = raceQuery.data

  const years = [...history.years].sort((a, b) => b - a)
  const totalNomor = history.races.reduce((sum, r) => sum + r.results.length, 0)
  const emasColor = medalColors('emas')
  const perakColor = medalColors('perak')
  const perungguColor = medalColors('perunggu')
  const pbValue = history.stats.pb_200 ? formatSecondsComma(history.stats.pb_200.ms / 1000, 1) : '—'
  const pbSub = history.stats.pb_200?.sub_text ?? ''
  const raceStats: Array<{ label: string; value: string; sub: string; icon: string; iconBg: string; iconFg: string }> = [
    { label: 'Lomba diikuti', value: String(history.stats.races), sub: `${totalNomor} nomor`, icon: FLAG_ICON, iconBg: '#f4f4f4', iconFg: '#1b1c1e' },
    { label: 'Emas', value: String(history.stats.medals.emas), sub: '', icon: MEDAL_ICON, iconBg: emasColor.bg, iconFg: emasColor.fg },
    { label: 'Perak', value: String(history.stats.medals.perak), sub: '', icon: MEDAL_ICON, iconBg: perakColor.bg, iconFg: perakColor.fg },
    { label: 'Perunggu', value: String(history.stats.medals.perunggu), sub: '', icon: MEDAL_ICON, iconBg: perungguColor.bg, iconFg: perungguColor.fg },
    { label: 'PB Sprint 200 m', value: pbValue, sub: pbSub, icon: TIMER_ICON, iconBg: '#e8f5ee', iconFg: '#1f7d52' },
  ]

  const shown = history.races.filter((r) => {
    const y = raceDateParts(r.date).year
    const yearOk = yearFilter === 'Semua' || y === yearFilter
    const discOk = discFilter === 'Semua' || r.discipline === discFilter
    return yearOk && discOk
  })
  const sel = history.races.find((r) => r.id === selectedRaceId) ?? history.races[0]

  const yearChips = ['Semua', ...years.map(String)]
  const discChips = ['Semua', 'Speed', 'Slalom', 'Campuran']

  function onReportDone(raceId: string) {
    setReportOpen(false)
    setSelectedRaceId(raceId)
    setYearFilter('Semua')
    setDiscFilter('Semua')
  }

  return (
    <div className="pf-shell">
      {isDrawer ? (
        <div className="pf-drawer" data-open={drawerOpen || undefined} hidden={!drawerOpen}>
          <div className="pf-drawer__backdrop" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
          <div className="pf-drawer__panel" ref={drawerPanelRef} role="dialog" aria-modal="true" aria-label="Menu navigasi">
            <Sidebar athletes={list} active="Riwayat lomba" />
          </div>
        </div>
      ) : (
        <Sidebar athletes={list} active="Riwayat lomba" />
      )}
      <main className="pf-main">
        {isDrawer && (
          <button type="button" ref={drawerToggleRef} className="pf-drawer-toggle" onClick={() => setDrawerOpen(true)} aria-label="Buka menu">
            ☰ Menu
          </button>
        )}
        <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span className="pf-mono" style={{ fontSize: 11, letterSpacing: '0.1em', color: '#6c6e70' }}>PROGRES · RIWAYAT PERLOMBAAN</span>
            <h1 style={{ margin: 0, fontSize: 40, fontWeight: 600, letterSpacing: '-0.03em', lineHeight: 1.05 }}>Riwayat lomba</h1>
            <span style={{ fontSize: 14, color: '#4a4c4e' }}>
              {detail.name} · {detail.age} tahun{detail.level ? ` · ${detail.level}` : ''} · {detail.program.name}{detail.coach ? ` · Coach ${detail.coach}` : ''}
            </span>
          </div>
          <KidPicker list={list} activeId={athleteId} onSelect={selectAthlete} />
        </header>

        <section aria-labelledby="lomba-h" className="pf-card" style={{ borderRadius: 22, padding: 20 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <h2 id="lomba-h" style={{ margin: 0, fontSize: 22, fontWeight: 600, letterSpacing: '-0.01em' }}>Semua lomba</h2>
              <span style={{ fontSize: 13, color: '#4a4c4e' }}>Hasil dilaporkan orang tua dan langsung tercatat.</span>
            </div>
            <button
              type="button"
              className="pf-btn-dark"
              style={{ minHeight: 40, padding: '0 16px', borderRadius: 12 }}
              aria-expanded={reportOpen}
              onClick={() => { setReportOpen((v) => !v); setActionError('') }}
            >
              {reportOpen ? 'Tutup formulir' : '+ Laporkan hasil lomba'}
            </button>
          </div>

          <PbChart chart={history.pb_chart} />

          <div className="rl-stats-wrap">
            <div className="rl-stats">
              {raceStats.map((s) => (
                <div key={s.label} className="rl-stat">
                  <span aria-hidden="true" style={{ flex: 'none', width: 36, height: 36, borderRadius: 10, background: s.iconBg, color: s.iconFg, display: 'grid', placeItems: 'center' }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={s.icon} /></svg>
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12, color: '#6c6e70' }}>{s.label}</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '4px 8px', marginTop: 2 }}>
                      <span style={{ fontSize: 24, fontWeight: 600, letterSpacing: '-0.02em' }}>{s.value}</span>
                      {s.sub && <span className="pf-mono" style={{ fontSize: 11, color: '#1f7d52' }}>{s.sub}</span>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {reportOpen && (
            <CreateReportForm athleteId={athleteId} onDone={onReportDone} onCancel={() => setReportOpen(false)} />
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <div role="group" aria-label="Tahun" className="rl-chip-group">
              {yearChips.map((y) => (
                <button
                  key={y}
                  type="button"
                  className="rl-chip"
                  aria-pressed={yearFilter === y}
                  onClick={() => setYearFilter(y)}
                  style={{ background: yearFilter === y ? '#1b1c1e' : 'transparent', color: yearFilter === y ? '#ffffff' : '#4a4c4e' }}
                >
                  {y}
                </button>
              ))}
            </div>
            <div role="group" aria-label="Disiplin" className="rl-chip-group">
              {discChips.map((d) => (
                <button
                  key={d}
                  type="button"
                  className="rl-chip"
                  aria-pressed={discFilter === d}
                  onClick={() => setDiscFilter(d)}
                  style={{ background: discFilter === d ? '#1b1c1e' : 'transparent', color: discFilter === d ? '#ffffff' : '#4a4c4e' }}
                >
                  {d}
                </button>
              ))}
            </div>
            <span className="pf-mono" style={{ marginLeft: 'auto', fontSize: 11, color: '#6c6e70' }}>
              {shown.length} DARI {history.races.length} LOMBA
            </span>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-start' }}>
            <ul className="rl-race-list">
              {shown.map((r) => {
                const on = r.id === sel?.id
                const dp = raceDateParts(r.date)
                const best = r.results.reduce<Medal>((b, e) => {
                  const rank: Record<string, number> = { emas: 3, perak: 2, perunggu: 1 }
                  return (rank[e.medal ?? ''] ?? 0) > (rank[b ?? ''] ?? 0) ? e.medal : b
                }, null)
                const colors = medalColors(best)
                return (
                  <li key={r.id}>
                    <button
                      type="button"
                      className="rl-race-card"
                      aria-pressed={on}
                      onClick={() => setSelectedRaceId(r.id)}
                      style={{ border: `1px solid ${on ? '#d8452a' : '#e2e3e3'}`, boxShadow: on ? 'inset 0 0 0 1px #d8452a' : 'none' }}
                    >
                      <span className="pf-mono" style={{ flex: 'none', width: 46, textAlign: 'center', fontSize: 10, lineHeight: 1.3, color: '#6c6e70' }}>
                        <b style={{ display: 'block', fontSize: 18, fontWeight: 600, color: '#1b1c1e' }}>{dp.day}</b>
                        {dp.mon} {dp.year.slice(2)}
                      </span>
                      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
                        <span style={{ fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.name}</span>
                        <span style={{ fontSize: 12, color: '#6c6e70' }}>{r.discipline} · {r.results.length} nomor{r.location ? ` · ${r.location}` : ''}</span>
                      </span>
                      <span style={{ flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                        <span className="pf-mono" style={{ fontSize: 10, letterSpacing: '0.04em', padding: '3px 7px', borderRadius: 5, background: colors.bg, color: colors.fg }}>{r.best_label}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
              {shown.length === 0 && (
                <li style={{ background: '#ffffff', border: '1px dashed #c9cacb', borderRadius: 16, padding: 22, textAlign: 'center', fontSize: 13, color: '#6c6e70' }}>
                  Belum ada lomba untuk filter ini.
                </li>
              )}
            </ul>

            {sel ? (
              <article className="rl-detail">
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span className="pf-mono" style={{ fontSize: 11, letterSpacing: '0.06em', color: '#6c6e70' }}>
                      {raceDateParts(sel.date).day} {raceDateParts(sel.date).mon} {raceDateParts(sel.date).year} · {sel.discipline.toUpperCase()}
                    </span>
                    <h3 style={{ margin: 0, fontSize: 22, fontWeight: 600, letterSpacing: '-0.01em' }}>{sel.name}</h3>
                    {sel.location && <span style={{ fontSize: 13, color: '#4a4c4e' }}>{sel.location}</span>}
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignSelf: 'flex-start' }}>
                    {!editingRace && !confirmDeleteRace && (
                      <>
                        <button type="button" className="pf-btn-ghost" onClick={() => setEditingRace(true)}>Ubah</button>
                        <button type="button" className="pf-btn-ghost" style={{ color: '#b53a22' }} onClick={() => setConfirmDeleteRace(true)}>Hapus</button>
                      </>
                    )}
                    {confirmDeleteRace && (
                      <>
                        <span style={{ fontSize: 12, color: '#6c6e70', alignSelf: 'center' }}>Yakin hapus lomba ini (semua hasil &amp; lampiran ikut terhapus)?</span>
                        <button
                          type="button"
                          className="pf-btn-ghost"
                          style={{ color: '#b53a22' }}
                          onClick={() => deleteRaceMutation.mutate(sel.id, {
                            onSettled: () => setConfirmDeleteRace(false),
                            onSuccess: () => setSelectedRaceId(null),
                            onError: (err) => setActionError(apiMessage(err, 'Gagal menghapus lomba.')),
                          })}
                        >
                          Ya, hapus
                        </button>
                        <button type="button" className="pf-btn-ghost" onClick={() => setConfirmDeleteRace(false)}>Batal</button>
                      </>
                    )}
                  </div>
                </div>

                {editingRace && (
                  <EditRaceForm athleteId={athleteId} race={sel} onDone={() => setEditingRace(false)} onCancel={() => setEditingRace(false)} />
                )}

                {actionError && <span role="alert" style={{ fontSize: 12, color: '#c0402a' }}>{actionError}</span>}

                <div className="rl-detail-table-wrap rl-results-table-view" style={{ border: '1px solid #e2e3e3', borderRadius: 14, overflow: 'hidden' }}>
                  <table>
                    <thead>
                      <tr className="pf-mono" style={{ fontSize: 10, letterSpacing: '0.06em', color: '#6c6e70', background: '#f7f7f7' }}>
                        <th scope="col">NOMOR</th>
                        <th scope="col" data-align="right">HASIL</th>
                        <th scope="col" data-align="right">PERINGKAT</th>
                        <th scope="col" data-align="right">MEDALI</th>
                        <th scope="col" data-align="right">AKSI</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sel.results.map((e) => {
                        const colors = medalColors(e.medal)
                        if (editingResultId === e.id) {
                          return (
                            <EditResultFormRow
                              key={e.id}
                              athleteId={athleteId}
                              raceId={sel.id}
                              result={e}
                              onDone={() => setEditingResultId(null)}
                              onCancel={() => setEditingResultId(null)}
                            />
                          )
                        }
                        return (
                          <tr key={e.id}>
                            <td>
                              <span style={{ fontWeight: 500 }}>{e.event_label}</span>{' '}
                              {e.is_pb_new && (
                                <span className="pf-mono" style={{ fontSize: 9.5, padding: '2px 6px', borderRadius: 4, background: '#e8f5ee', color: '#1f7d52' }}>PB BARU</span>
                              )}
                            </td>
                            <td className="pf-mono rl-num" style={{ textAlign: 'right' }}>{e.result_label}</td>
                            <td className="pf-mono rl-num" style={{ textAlign: 'right' }}>{e.rank_label}</td>
                            <td style={{ textAlign: 'right' }}>
                              <span className="pf-mono rl-num" style={{ fontSize: 10, padding: '3px 7px', borderRadius: 5, background: colors.bg, color: colors.fg }}>{MEDAL_LABEL[e.medal ?? '']}</span>
                            </td>
                            <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                              {confirmDeleteResultId === e.id ? (
                                <>
                                  <button
                                    type="button"
                                    className="pf-btn-ghost"
                                    style={{ color: '#b53a22' }}
                                    onClick={() => deleteResultMutation.mutate({ raceId: sel.id, resultId: e.id }, {
                                      onSettled: () => setConfirmDeleteResultId(null),
                                      onError: (err) => setActionError(apiMessage(err, 'Gagal menghapus hasil.')),
                                    })}
                                  >
                                    Ya, hapus
                                  </button>
                                  <button type="button" className="pf-btn-ghost" onClick={() => setConfirmDeleteResultId(null)}>Batal</button>
                                </>
                              ) : (
                                <>
                                  <button type="button" className="pf-btn-ghost" onClick={() => setEditingResultId(e.id)}>Ubah</button>
                                  <button type="button" className="pf-btn-ghost" style={{ color: '#b53a22' }} onClick={() => setConfirmDeleteResultId(e.id)}>Hapus</button>
                                </>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                {/* <560px (kontainer .rl-detail): kartu bertumpuk menggantikan tabel
                    — kolom tidak lagi dipotong/discroll horizontal (lihat laporan bug),
                    tombol Ubah/Hapus selalu terlihat penuh di dalam viewport. */}
                <div className="rl-results-cards">
                  {sel.results.map((e) => {
                    const colors = medalColors(e.medal)
                    if (editingResultId === e.id) {
                      return (
                        <div key={e.id} className="rl-result-card">
                          <EditResultForm
                            athleteId={athleteId}
                            raceId={sel.id}
                            result={e}
                            onDone={() => setEditingResultId(null)}
                            onCancel={() => setEditingResultId(null)}
                          />
                        </div>
                      )
                    }
                    return (
                      <div key={e.id} className="rl-result-card">
                        <div>
                          <span style={{ fontWeight: 500, fontSize: 14 }}>{e.event_label}</span>{' '}
                          {e.is_pb_new && (
                            <span className="pf-mono" style={{ fontSize: 9.5, padding: '2px 6px', borderRadius: 4, background: '#e8f5ee', color: '#1f7d52' }}>PB BARU</span>
                          )}
                        </div>
                        <div className="rl-result-card-line pf-mono">
                          <span>Hasil: {e.result_label}</span>
                          <span>·</span>
                          <span>Peringkat: {e.rank_label}</span>
                          <span>·</span>
                          <span style={{ padding: '3px 7px', borderRadius: 5, background: colors.bg, color: colors.fg }}>{MEDAL_LABEL[e.medal ?? '']}</span>
                        </div>
                        <div className="rl-result-card-actions">
                          {confirmDeleteResultId === e.id ? (
                            <>
                              <button
                                type="button"
                                className="pf-btn-ghost"
                                style={{ color: '#b53a22' }}
                                onClick={() => deleteResultMutation.mutate({ raceId: sel.id, resultId: e.id }, {
                                  onSettled: () => setConfirmDeleteResultId(null),
                                  onError: (err) => setActionError(apiMessage(err, 'Gagal menghapus hasil.')),
                                })}
                              >
                                Ya, hapus
                              </button>
                              <button type="button" className="pf-btn-ghost" onClick={() => setConfirmDeleteResultId(null)}>Batal</button>
                            </>
                          ) : (
                            <>
                              <button type="button" className="pf-btn-ghost" onClick={() => setEditingResultId(e.id)}>Ubah</button>
                              <button type="button" className="pf-btn-ghost" style={{ color: '#b53a22' }} onClick={() => setConfirmDeleteResultId(e.id)}>Hapus</button>
                            </>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                  {sel.coach_note && (
                    <div style={{ flex: '1 1 240px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <span className="pf-mono" style={{ fontSize: 11, letterSpacing: '0.08em', color: '#6c6e70' }}>CATATAN COACH</span>
                      <span style={{ fontSize: 14, lineHeight: 1.5 }}>{sel.coach_note}</span>
                    </div>
                  )}
                  <div style={{ flex: '1 1 180px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <span className="pf-mono" style={{ fontSize: 11, letterSpacing: '0.08em', color: '#6c6e70' }}>LAMPIRAN</span>
                    {sel.files.map((f) => (
                      <div key={f.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <button
                          type="button"
                          style={{ fontSize: 13, fontWeight: 500, color: '#c0402a', background: 'none', border: 0, cursor: 'pointer', padding: 0, fontFamily: 'inherit' }}
                          onClick={() => {
                            openAuthedFileInNewTab(`/family/athletes/${athleteId}/races/${sel.id}/files/${f.id}`).catch(() =>
                              setActionError('Gagal membuka lampiran.'),
                            )
                          }}
                        >
                          {f.label} ↗
                        </button>
                        {confirmDeleteFileId === f.id ? (
                          <>
                            <button
                              type="button"
                              className="pf-btn-ghost"
                              style={{ color: '#b53a22' }}
                              onClick={() => deleteFileMutation.mutate({ raceId: sel.id, fileId: f.id }, { onSettled: () => setConfirmDeleteFileId(null) })}
                            >
                              Ya, hapus
                            </button>
                            <button type="button" className="pf-btn-ghost" onClick={() => setConfirmDeleteFileId(null)}>Batal</button>
                          </>
                        ) : (
                          <button type="button" className="pf-btn-ghost" style={{ color: '#b53a22' }} onClick={() => setConfirmDeleteFileId(f.id)}>Hapus</button>
                        )}
                      </div>
                    ))}
                    {sel.files.length === 0 && <span style={{ fontSize: 12, color: '#6c6e70' }}>Belum ada lampiran.</span>}
                    {sel.files.length < 3 && (
                      <label className="pf-file-label pf-btn-ghost" data-disabled={addFilePending || undefined} style={{ alignSelf: 'flex-start' }}>
                        {addFilePending ? 'Mengunggah…' : '+ Tambah lampiran'}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          disabled={addFilePending}
                          onChange={(e) => {
                            const file = e.target.files?.[0]
                            e.target.value = ''
                            if (!file) return
                            const err = validateUploadFile(file, 'document')
                            if (err) {
                              setActionError(err)
                              return
                            }
                            setActionError('')
                            setAddFilePending(true)
                            uploadFileMutation.mutate(
                              { raceId: sel.id, file },
                              {
                                onSettled: () => setAddFilePending(false),
                                onError: (e2) => setActionError(apiMessage(e2, 'Gagal mengunggah lampiran.')),
                              },
                            )
                          }}
                        />
                      </label>
                    )}
                  </div>
                </div>
              </article>
            ) : (
              <div style={{ flex: '3 1 460px' }} />
            )}
          </div>
        </section>
      </main>
    </div>
  )
}

export function RiwayatLombaPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const athletesQuery = useFamilyAthletes()
  const list = athletesQuery.data ?? []
  const requestedId = params.get('anak')
  const activeId = (requestedId && list.some((a) => a.id === requestedId) ? requestedId : list[0]?.id) ?? null

  useEffect(() => {
    if (athletesQuery.isSuccess && list.length === 0) {
      navigate('/daftar', { replace: true })
    }
  }, [athletesQuery.isSuccess, list.length, navigate])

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
      <RiwayatLombaContent list={list} athleteId={activeId} />
    </div>
  )
}
