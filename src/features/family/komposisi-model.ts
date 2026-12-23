// Util murni untuk Komposisi tubuh (kontrak papan 3.5, desain v6
// KomposisiTubuh.dc.html) — dipisah dari komponen supaya bisa diuji tanpa
// render (parsing desimal koma, validasi rentang, geometri grafik, dsb).
import { MONTHS_SHORT_ID, raceDateParts, todayISOWIB } from './race-model'
import type { MeasurementPointOut } from './types'

export const MIN_MEASUREMENT_DATE = '2000-01-01'

/** "27,4" (koma desimal, desain) → pembulatan half-up ke 1 desimal (kontrak §Owner decisions 6: simpan sebagai persepuluhan). */
export function roundHalfUp1(n: number): number {
  return Math.round((n + Number.EPSILON) * 10) / 10
}

/**
 * "27,4" ATAU "27.4" → 27.4 (number, 1 desimal, half-up). null bila kosong,
 * tidak bisa diparse, negatif, atau lebih dari 2 desimal di input mentah.
 */
export function parseDecimalInput(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const normalized = trimmed.replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null
  const n = Number(normalized)
  if (!Number.isFinite(n) || n < 0) return null
  return roundHalfUp1(n)
}

/** "27,4" dari number (1 desimal, koma — tampilan Indonesia). */
export function fmtComma(v: number, decimals = 1): string {
  return v.toFixed(decimals).replace('.', ',')
}

// --- Validasi rentang klien (cermin kontrak §Owner decisions 6) -----------

export function heightRangeError(cm: number | null): string | null {
  if (cm == null) return null
  if (cm < 50 || cm > 220) return 'Tinggi harus 50–220 cm.'
  return null
}

export function weightRequiredOrRangeError(kg: number | null): string | null {
  if (kg == null) return 'Isi berat badan.'
  if (kg < 5 || kg > 150) return 'Berat harus 5–150 kg.'
  return null
}

export function fatRangeError(pct: number | null): string | null {
  if (pct == null) return null
  if (pct < 2 || pct > 60) return 'Lemak tubuh harus 2–60%.'
  return null
}

export function muscleRangeError(muscleKg: number | null, weightKg: number | null): string | null {
  if (muscleKg == null) return null
  if (muscleKg <= 0) return 'Massa otot harus lebih dari 0 kg.'
  if (weightKg != null && muscleKg >= weightKg) return 'Massa otot harus kurang dari berat badan.'
  return null
}

export function skeletalRangeError(skeletalKg: number | null, muscleKg: number | null, weightKg: number | null): string | null {
  if (skeletalKg == null) return null
  if (skeletalKg <= 0) return 'Otot rangka harus lebih dari 0 kg.'
  if (muscleKg != null && skeletalKg > muscleKg) return 'Otot rangka harus kurang dari atau sama dengan massa otot.'
  if (weightKg != null && skeletalKg >= weightKg) return 'Otot rangka harus kurang dari berat badan.'
  return null
}

/** Tanggal pengukuran (kontrak §Owner decisions 5): tidak di masa depan WIB, tidak sebelum lahir, tidak sebelum 2000-01-01. */
export function measurementDateError(dateISO: string, birthDateISO?: string | null): string | null {
  if (!dateISO) return 'Isi tanggal pengukuran.'
  if (dateISO < MIN_MEASUREMENT_DATE) return 'Tanggal pengukuran tidak valid.'
  if (birthDateISO && dateISO < birthDateISO) return 'Tanggal pengukuran tidak boleh sebelum lahir.'
  if (dateISO > todayISOWIB()) return 'Tanggal pengukuran tidak boleh di masa depan.'
  return null
}

export function measuredByTooLongError(v: string): string | null {
  return v.trim().length > 60 ? 'Diukur oleh maksimal 60 huruf.' : null
}

/** Kode error server (kontrak §API) → field form, untuk fokus & pesan field-level. */
export function measurementFieldForCode(code: string | undefined): string | null {
  if (code === 'MEASUREMENT_DATE_INVALID' || code === 'MEASUREMENT_DATE_EXISTS') return 'date'
  if (code === 'HEIGHT_OUT_OF_RANGE') return 'height'
  if (code === 'WEIGHT_REQUIRED' || code === 'WEIGHT_OUT_OF_RANGE') return 'weight'
  if (code === 'FAT_OUT_OF_RANGE') return 'fat'
  if (code === 'MUSCLE_OUT_OF_RANGE') return 'muscle'
  if (code === 'SKELETAL_OUT_OF_RANGE') return 'skeletal'
  if (code === 'MEASURED_BY_TOO_LONG') return 'measured_by'
  return null
}

// --- Grafik tren (viewBox 600x160, kontainer 190px — sama persis matematika
// KomposisiTubuh.dc.html yOf/xOf/dots/area) ---------------------------------

export type ParamKey = 'tb' | 'bw' | 'bmi' | 'bfp' | 'mm'

export interface ParamDef {
  key: ParamKey
  name: string
  desc: string
  unit: string
  decimals: number
  ref: string
}

export const PARAM_DEFS: ParamDef[] = [
  { key: 'tb', name: 'Tinggi Badan', desc: 'Diukur tanpa sepatu', unit: 'cm', decimals: 1, ref: 'DIPAKAI UNTUK MENGHITUNG BMI' },
  { key: 'bw', name: 'Berat Badan', desc: 'Baca bersama tinggi & usia', unit: 'kg', decimals: 1, ref: 'DIUKUR SEBELUM LATIHAN' },
  { key: 'bmi', name: 'BMI', desc: 'Indeks massa tubuh', unit: '', decimals: 1, ref: 'ANAK: PERSENTIL BMI MENURUT USIA' },
  { key: 'bfp', name: 'Lemak Tubuh', desc: 'Persentase & massa lemak', unit: '%', decimals: 1, ref: 'ACUAN BERBEDA PER USIA & JENIS KELAMIN' },
  { key: 'mm', name: 'Massa Otot', desc: 'Total otot & otot rangka', unit: 'kg', decimals: 1, ref: 'OTOT RANGKA = YANG DILATIH SAAT SKATING' },
]

export function seriesValueOf(p: MeasurementPointOut, key: ParamKey): number | null {
  switch (key) {
    case 'tb':
      return p.height_cm
    case 'bw':
      return p.weight_kg
    case 'bmi':
      return p.bmi
    case 'bfp':
      return p.fat_pct
    case 'mm':
      return p.muscle_kg
  }
}

function monthLabelOf(dateISO: string): string {
  return raceDateParts(dateISO).mon
}

export interface ChartDot {
  leftPct: number
  topPx: string
  label: string
  color: string
  bg: string
  weight: number
  month: string
}

export interface ChartGeometry {
  points: string
  areaPath: string
  dots: ChartDot[]
  range: string
  aria: string
  hint: string
}

/** Terakhir 6 pengukuran (series kontrak: oldest→newest, semua) — kontrak FE §"6 pengukuran terakhir". */
export function lastSix(series: MeasurementPointOut[]): MeasurementPointOut[] {
  return series.slice(-6)
}

/**
 * Geometri grafik tren untuk satu parameter (tb/bw/bmi/bfp/mm) — mengikuti
 * persis matematika desain (yOf/xOf/dots/area/range/aria), kecuali spasi
 * horizontal yang mengikuti JUMLAH titik aktual (bukan selalu 6) supaya
 * grafik tetap benar saat riwayat < 6 pengukuran. null bila tidak ada satu
 * pun nilai terisi untuk parameter ini.
 */
export function trendGeometry(points: MeasurementPointOut[], key: ParamKey, accent = '#d8452a'): ChartGeometry | null {
  const def = PARAM_DEFS.find((d) => d.key === key)!
  const cs = points.map((p) => seriesValueOf(p, key))
  const valid = cs.map((v, i) => [v, i] as [number | null, number]).filter((pair): pair is [number, number] => pair[0] != null)
  if (valid.length === 0) return null
  const months = points.map((p) => monthLabelOf(p.date))
  const fv = (v: number) => fmtComma(v, def.decimals)

  if (points.length === 1) {
    const [v] = valid[0]
    return {
      points: '',
      areaPath: '',
      dots: [{ leftPct: 50, topPx: '85.0px', label: fv(v), color: '#1b1c1e', bg: accent, weight: 600, month: months[0] }],
      range: `${months[0]} ${fv(v)}${def.unit ? ' ' + def.unit.toUpperCase() : ''}`,
      aria: `Grafik ${def.name} ${raceDateParts(points[0].date).mon} ${raceDateParts(points[0].date).year}: ${fv(v)}`,
      hint: '',
    }
  }

  const vals = valid.map(([v]) => v)
  const lo = Math.min(...vals)
  const hi = Math.max(...vals)
  const pad = (hi - lo) * 0.35 || Math.max(Math.abs(hi) * 0.05, 1)
  const yOf = (v: number) => 150 - ((v - (lo - pad)) / (hi + pad - (lo - pad))) * 130
  const xOf = (i: number) => 30 + i * (540 / (points.length - 1))
  const pts = valid.map(([v, i]) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(' ')
  const firstIdx = valid[0][1]
  const lastValid = valid[valid.length - 1]
  const lastValidIdx = lastValid[1]
  const areaPath = `M${xOf(firstIdx).toFixed(1)},160 L${pts.replace(/ /g, ' L')} L${xOf(lastValidIdx).toFixed(1)},160 Z`

  const lastIdx = cs.length - 1
  const lastMissing = cs[lastIdx] == null
  const rangeUnit = def.unit ? ` ${def.unit.toUpperCase()}` : ''
  let range = `${months[firstIdx]} ${fv(valid[0][0])} → ${months[lastValidIdx]} ${fv(lastValid[0])}${rangeUnit}`
  if (lastMissing) range += ` · ${months[lastIdx]} BELUM`
  if (key === 'mm') {
    const sk = points.map((p) => p.skeletal_kg)
    const skValid = sk.filter((v): v is number => v != null)
    if (skValid.length > 0) range += ` · OTOT RANGKA ${fv(skValid[0])} → ${fv(skValid[skValid.length - 1])} KG`
  }

  const aria = `Grafik ${def.name} ${months[0]} sampai ${months[months.length - 1]} ${raceDateParts(points[points.length - 1].date).year}: ${cs
    .map((v, i) => `${months[i]} ${v == null ? 'belum tercatat' : fv(v)}`)
    .join(', ')}`

  const dots: ChartDot[] = cs.map((v, i) =>
    v == null
      ? { leftPct: Number(((xOf(i) / 600) * 100).toFixed(2)), topPx: '150.0px', label: 'BELUM', color: '#b53a22', bg: '#ffffff', weight: 600, month: months[i] }
      : {
          leftPct: Number(((xOf(i) / 600) * 100).toFixed(2)),
          topPx: `${yOf(v).toFixed(1)}px`,
          label: fv(v),
          color: '#1b1c1e',
          bg: i === lastValidIdx ? accent : '#ffffff',
          weight: i === lastValidIdx ? 600 : 400,
          month: months[i],
        },
  )

  const hint =
    key === 'bmi'
      ? ' · dihitung dari berat dan tinggi badan'
      : key === 'tb' && lastMissing
        ? ` · pengukuran ${months[lastIdx]} belum diisi`
        : ''

  return { points: pts, areaPath, dots, range, aria, hint }
}

export interface BmiCol {
  month: string
  h: string
  w: string
  bold: boolean
}

/** Kolom penjelas BMI (TB/BB per bulan) — ditampilkan hanya saat tab BMI aktif. */
export function bmiColumns(points: MeasurementPointOut[]): BmiCol[] {
  const lastIdx = points.length - 1
  return points.map((p, i) => ({
    month: monthLabelOf(p.date),
    h: p.height_cm == null ? `— (pakai ${p.height_used_cm != null ? fmtComma(p.height_used_cm, 1) : '—'})` : fmtComma(p.height_cm, 1),
    w: fmtComma(p.weight_kg, 1),
    bold: i === lastIdx,
  }))
}

export const MONTHS_ID = MONTHS_SHORT_ID
