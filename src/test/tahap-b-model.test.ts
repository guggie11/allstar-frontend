import { describe, it, expect } from 'vitest'
import {
  fmtAvg,
  formatFirstSession,
  guessDecidedTerimaFromListStatus,
  hm,
  levelChangeOf,
  optionFor,
  overallAvg,
  pillOf,
  scoreBarColor,
  scoreBarsOf,
  suggestOf,
  tierAvg,
  waitLabel,
  type ScoredTrick,
} from '@/features/registration-review/model'
import type { LevelRef } from '@/features/registration-review/types'

// Tiers/levels seperti kontrak: order_index naik, t0 termuda.
const TIERS: LevelRef[] = [
  { id: 't0', name: 'Pemula', order: 0 },
  { id: 't1', name: 'Menengah', order: 1 },
  { id: 't2', name: 'Mahir', order: 2 },
]
const LEVELS: LevelRef[] = [
  { id: 'l0', name: 'Swift', order: 0 },
  { id: 'l1', name: 'Canopus 1', order: 1 },
  { id: 'l2', name: 'Canopus 2', order: 2 },
  { id: 'l3', name: 'Canopus 3', order: 3 },
  { id: 'l4', name: 'Sirius', order: 4 },
]

function scores(entries: Array<[tier: 0 | 1 | 2, score: number]>): ScoredTrick[] {
  return entries.map(([tierOrder, score]) => ({ tierOrder, score }))
}

describe('suggestOf — vektor uji kontrak §Suggested level', () => {
  it('t0[4,3] → avg 3.5 → L1 (Canopus 1)', () => {
    expect(suggestOf(scores([[0, 4], [0, 3]]), TIERS, LEVELS)?.name).toBe('Canopus 1')
  })
  it('t0[3,3] → L0 (Swift)', () => {
    expect(suggestOf(scores([[0, 3], [0, 3]]), TIERS, LEVELS)?.name).toBe('Swift')
  })
  it('t1[3] → L2 (Canopus 2)', () => {
    expect(suggestOf(scores([[1, 3]]), TIERS, LEVELS)?.name).toBe('Canopus 2')
  })
  it('t1[4,4]+t0[1] → L3 (Canopus 3)', () => {
    expect(suggestOf(scores([[1, 4], [1, 4], [0, 1]]), TIERS, LEVELS)?.name).toBe('Canopus 3')
  })
  it('t2[3] → L4 (Sirius)', () => {
    expect(suggestOf(scores([[2, 3]]), TIERS, LEVELS)?.name).toBe('Sirius')
  })
  it('t2[2], t1[5] → L3 (Canopus 3)', () => {
    expect(suggestOf(scores([[2, 2], [1, 5]]), TIERS, LEVELS)?.name).toBe('Canopus 3')
  })
  it('tanpa skor → null', () => {
    expect(suggestOf([], TIERS, LEVELS)).toBeNull()
  })
  it('bukan 3 tier/5 level → null, berapa pun skornya', () => {
    expect(suggestOf(scores([[2, 5]]), TIERS.slice(0, 2), LEVELS)).toBeNull()
    expect(suggestOf(scores([[2, 5]]), TIERS, LEVELS.slice(0, 4))).toBeNull()
  })
})

describe('tierAvg / overallAvg / fmtAvg', () => {
  it('tierAvg rata-rata skor tier itu saja, 0 bila tidak ada', () => {
    expect(tierAvg(scores([[0, 4], [0, 2], [1, 5]]), 0)).toBe(3)
    expect(tierAvg(scores([[0, 4]]), 2)).toBe(0)
  })
  it('overallAvg dibulatkan 1 desimal, null bila kosong', () => {
    expect(overallAvg(scores([[0, 4], [0, 3], [1, 3]]))).toBeCloseTo(3.3, 5)
    expect(overallAvg([])).toBeNull()
  })
  it('fmtAvg memakai koma ala Indonesia', () => {
    expect(fmtAvg(3.5)).toBe('3,5')
    expect(fmtAvg(null)).toBe('—')
  })
})

describe('scoreBarColor / scoreBarsOf', () => {
  it('hijau ≥4, biru ≥3, merah di bawah itu', () => {
    expect(scoreBarColor(5)).toBe('#2e9e6b')
    expect(scoreBarColor(4)).toBe('#2e9e6b')
    expect(scoreBarColor(3)).toBe('#7ba7c7')
    expect(scoreBarColor(2)).toBe('#d8452a')
    expect(scoreBarColor(1)).toBe('#d8452a')
  })
  it('scoreBarsOf menghitung lebar persen dan label gabungan', () => {
    const bars = scoreBarsOf([{ name: 'Meluncur maju', tier_name: 'Pemula', score: 4 }])
    expect(bars).toEqual([{ label: 'Meluncur maju · Pemula', value: 4, widthPct: 80, color: '#2e9e6b' }])
  })
})

describe('levelChangeOf', () => {
  it('tetap/naik/turun berdasar order_index level', () => {
    const l1 = LEVELS[1]
    const l2 = LEVELS[2]
    expect(levelChangeOf(l1, l1)).toBe('tetap')
    expect(levelChangeOf(l2, l1)).toBe('naik')
    expect(levelChangeOf(l1, l2)).toBe('turun')
    expect(levelChangeOf(null, l1)).toBeNull()
    expect(levelChangeOf(l1, null)).toBeNull()
  })
})

describe('hm — format jam, buang detik, pakai titik (Owner review item 3)', () => {
  it('memotong detik dari "HH:MM:SS" dan ganti : jadi .', () => {
    expect(hm('10:00:00')).toBe('10.00')
    expect(hm('09:05:30')).toBe('09.05')
  })
})

describe('formatFirstSession — satu formatter admin + akun orang tua (Owner review item 1)', () => {
  it('objek lengkap: tanggal panjang · jam tanpa detik · tempat', () => {
    expect(formatFirstSession({ date: '2027-01-09', start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5' }))
      .toBe('Sabtu, 9 Januari 2027 · 10.00–12.00 · Lucky Square Lt. 5')
  })
  it('venue null → tempat dihilangkan (bukan "· null")', () => {
    expect(formatFirstSession({ date: '2027-01-09', start: '10:00:00', end: '12:00:00', venue: null }))
      .toBe('Sabtu, 9 Januari 2027 · 10.00–12.00')
  })
  it('null (belum dijadwalkan) → "Dijadwalkan admin"', () => {
    expect(formatFirstSession(null)).toBe('Dijadwalkan admin')
  })
})

describe('waitLabel — "Laporan terkirim" vs "belum dikirim" (Owner review item 4)', () => {
  it('report_published_at terisi (Tahap B publish) → sudah terkirim', () => {
    expect(waitLabel({ stage: 'selesai', waiting_days: 0, status: 'accepted', report_published_at: '2026-12-20T03:00:00Z' }).text)
      .toBe('Laporan terkirim')
  })
  it('Tahap B tolak/terima BELUM dipublikasikan (status masih trial) → belum dikirim', () => {
    expect(waitLabel({ stage: 'selesai', waiting_days: 0, status: 'trial', report_published_at: null }).text)
      .toBe('Laporan belum dikirim')
  })
  it('tolak Tahap A (reject_registration): status declined, report_published_at SELALU null → tetap dianggap sudah terkirim', () => {
    expect(waitLabel({ stage: 'selesai', waiting_days: 0, status: 'declined', report_published_at: null }).text)
      .toBe('Laporan terkirim')
  })
  it('bukan tahap selesai → teks menunggu N hari', () => {
    expect(waitLabel({ stage: 'asesmen', waiting_days: 3, status: 'trial', report_published_at: null }).text)
      .toBe('Menunggu 3 hari')
  })
})

describe('pillOf — pil "Diterima"/"Ditolak" ikuti keputusan, bukan status (Owner review item 1)', () => {
  it('bukan tahap selesai → pakai STAGE_PILL', () => {
    expect(pillOf({ stage: 'keputusan', status: 'trial' })[0]).toBe('Siap diputuskan')
  })
  it('BUG: baru selesai "Simpan keputusan · terima", status MASIH trial (belum publish) → harus "Diterima", bukan "Ditolak"', () => {
    const pill = pillOf({ stage: 'selesai', status: 'trial', placement: { decision: 'terima', level: { id: 'l3', name: 'Canopus 3' } } })
    expect(pill[0]).toBe('Diterima · Canopus 3')
    expect(pill).toEqual(['Diterima · Canopus 3', '#e8f4ed', '#1f6b47'])
  })
  it('keputusan tolak tersimpan, belum publish (status masih trial) → "Ditolak"', () => {
    expect(pillOf({ stage: 'selesai', status: 'trial', placement: { decision: 'tolak', level: null } })[0]).toBe('Ditolak')
  })
  it('sudah publish terima (status accepted) → "Diterima · {level}"', () => {
    expect(pillOf({ stage: 'selesai', status: 'accepted', placement: { decision: 'terima', level: { id: 'l0', name: 'Swift' } } })[0]).toBe('Diterima · Swift')
  })
  it('sudah publish tolak (status declined) → "Ditolak"', () => {
    expect(pillOf({ stage: 'selesai', status: 'declined', placement: { decision: 'tolak', level: null } })[0]).toBe('Ditolak')
  })
  it('tolak Tahap A (reject_registration): status declined langsung, tanpa placement → tetap "Ditolak"', () => {
    expect(pillOf({ stage: 'selesai', status: 'declined' })[0]).toBe('Ditolak')
  })
  it('daftar (list, tanpa placement): status accepted → "Diterima" tanpa level (belum tersedia di list)', () => {
    expect(pillOf({ stage: 'selesai', status: 'accepted' })[0]).toBe('Diterima')
  })
  it('daftar (list, tanpa placement): terima tersimpan belum publish (status trial, decision_reason kosong) → "Diterima"', () => {
    expect(pillOf({ stage: 'selesai', status: 'trial', decision_reason: null })[0]).toBe('Diterima')
  })
  it('daftar (list, tanpa placement): tolak tersimpan belum publish (status trial, decision_reason terisi) → "Ditolak"', () => {
    expect(pillOf({ stage: 'selesai', status: 'trial', decision_reason: 'Usia belum memenuhi' })[0]).toBe('Ditolak')
  })
})

describe('optionFor — preview jadwal per level, live ikut radiogroup (Owner review item 4)', () => {
  const OPTIONS = [
    { level_id: 'l0', class_schedule: 'Sabtu & Minggu · 10.00–12.00', first_session: { date: '2027-01-09', start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5' } },
    { level_id: 'l3', class_schedule: 'Sabtu & Minggu · 10.00–14.00', first_session: { date: '2027-01-09', start: '10:00:00', end: '14:00:00', venue: 'Lucky Square Lt. 5' } },
    { level_id: 'l4', class_schedule: null, first_session: null },
  ]
  it('level dipilih punya opsi → kembalikan jadwal/latihan pertama level itu', () => {
    expect(optionFor(OPTIONS, 'l3')?.class_schedule).toBe('Sabtu & Minggu · 10.00–14.00')
    expect(formatFirstSession(optionFor(OPTIONS, 'l3')?.first_session ?? null)).toBe('Sabtu, 9 Januari 2027 · 10.00–14.00 · Lucky Square Lt. 5')
  })
  it('ganti level yang dipilih → jadwal ikut berubah (bukan dari level lain)', () => {
    expect(optionFor(OPTIONS, 'l0')?.class_schedule).toBe('Sabtu & Minggu · 10.00–12.00')
  })
  it('opsi level ada tapi class_schedule/first_session null → fallback di formatFirstSession/pemanggil', () => {
    expect(optionFor(OPTIONS, 'l4')?.class_schedule).toBeNull()
    expect(formatFirstSession(optionFor(OPTIONS, 'l4')?.first_session ?? null)).toBe('Dijadwalkan admin')
  })
  it('level null/tidak ketemu di opsi → null', () => {
    expect(optionFor(OPTIONS, null)).toBeNull()
    expect(optionFor(OPTIONS, 'l9-tidak-ada')).toBeNull()
  })
})

describe('guessDecidedTerimaFromListStatus — heuristik eksplisit list (Review item 4)', () => {
  it('status accepted → true (sudah terima, dipublikasikan)', () => {
    expect(guessDecidedTerimaFromListStatus('accepted', null)).toBe(true)
  })
  it('status declined → false, apapun decision_reason', () => {
    expect(guessDecidedTerimaFromListStatus('declined', null)).toBe(false)
    expect(guessDecidedTerimaFromListStatus('declined', 'Usia belum memenuhi')).toBe(false)
  })
  it('status trial & decision_reason kosong → true (terima tersimpan, belum publish)', () => {
    expect(guessDecidedTerimaFromListStatus('trial', null)).toBe(true)
    expect(guessDecidedTerimaFromListStatus('trial', undefined)).toBe(true)
  })
  it('status trial & decision_reason terisi → false (tolak tersimpan, belum publish)', () => {
    expect(guessDecidedTerimaFromListStatus('trial', 'Usia belum memenuhi')).toBe(false)
  })
})
