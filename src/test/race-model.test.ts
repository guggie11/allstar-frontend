import { describe, it, expect } from 'vitest'
import {
  disciplineOfEvent,
  formatSecondsComma,
  formatTimeFromMs,
  isTimedEvent,
  medalFromRank,
  parseSecondsInput,
  pbChartGeometry,
  raceDateError,
  rankFieldSizeError,
  todayISOWIB,
} from '@/features/family/race-model'

describe('parseSecondsInput — kontrak "Waktu (detik)" koma desimal', () => {
  it('menerima koma sebagai desimal: "24,6" → 24.6', () => {
    expect(parseSecondsInput('24,6')).toBe(24.6)
  })
  it('menerima titik juga: "24.6" → 24.6', () => {
    expect(parseSecondsInput('24.6')).toBe(24.6)
  })
  it('menerima 2 desimal: "24,62" → 24.62', () => {
    expect(parseSecondsInput('24,62')).toBeCloseTo(24.62)
  })
  it('menerima bilangan bulat: "25" → 25', () => {
    expect(parseSecondsInput('25')).toBe(25)
  })
  it('menolak kosong', () => {
    expect(parseSecondsInput('')).toBeNull()
    expect(parseSecondsInput('   ')).toBeNull()
  })
  it('menolak teks bukan angka', () => {
    expect(parseSecondsInput('abc')).toBeNull()
    expect(parseSecondsInput('24,6 dtk')).toBeNull()
  })
  it('menolak 0 dan negatif', () => {
    expect(parseSecondsInput('0')).toBeNull()
    expect(parseSecondsInput('-5')).toBeNull()
  })
  it('menolak >= 10 menit (600 detik) — batas server time_ms < 10 menit', () => {
    expect(parseSecondsInput('600')).toBeNull()
    expect(parseSecondsInput('599.99')).not.toBeNull()
  })
  it('menolak lebih dari 2 desimal', () => {
    expect(parseSecondsInput('24,123')).toBeNull()
  })
})

describe('parseSecondsInput — owner decision: terima juga m:ss,d untuk 500 m/1.000 m (≥60 dtk)', () => {
  it('"1:04,2" → 64.2 detik', () => {
    expect(parseSecondsInput('1:04,2')).toBeCloseTo(64.2)
  })
  it('"1:04.2" (titik) → 64.2 detik juga diterima', () => {
    expect(parseSecondsInput('1:04.2')).toBeCloseTo(64.2)
  })
  it('"64,2" (detik polos) tetap diterima, hasil sama dengan "1:04,2"', () => {
    expect(parseSecondsInput('64,2')).toBeCloseTo(64.2)
  })
  it('"64,25" (2 desimal, detik polos) diterima', () => {
    expect(parseSecondsInput('64,25')).toBeCloseTo(64.25)
  })
  it('"1:4,2" (detik satu digit, bukan 2 digit) DITOLAK — sabotase', () => {
    expect(parseSecondsInput('1:4,2')).toBeNull()
  })
  it('"1:60,0" (detik di luar 00-59) ditolak', () => {
    expect(parseSecondsInput('1:60,0')).toBeNull()
  })
  it('"abc" ditolak', () => {
    expect(parseSecondsInput('abc')).toBeNull()
  })
  it('"0" ditolak (<=0)', () => {
    expect(parseSecondsInput('0')).toBeNull()
  })
  it('"0:00,0" (m:ss, total 0 detik) ditolak', () => {
    expect(parseSecondsInput('0:00,0')).toBeNull()
  })
  it('>= 10 menit (600 detik) ditolak di kedua bentuk — sama pesan server RACE_TIME_REQUIRED', () => {
    expect(parseSecondsInput('600')).toBeNull()
    expect(parseSecondsInput('10:00,0')).toBeNull()
    expect(parseSecondsInput('9:59,9')).not.toBeNull()
  })
})

describe('formatTimeFromMs — owner decision: m:ss,d begitu waktu >= 60 detik, FE prefill form Ubah', () => {
  it('< 60 detik → "24,8" (seperti formatSecondsComma)', () => {
    expect(formatTimeFromMs(24800)).toBe('24,8')
  })
  it('>= 60 detik → "1:04,2"', () => {
    expect(formatTimeFromMs(64200)).toBe('1:04,2')
  })
  it('round-trip: parseSecondsInput(formatTimeFromMs(ms)) kembali ke detik yang sama', () => {
    const ms = 64200
    const formatted = formatTimeFromMs(ms)
    const parsedSeconds = parseSecondsInput(formatted)
    expect(Math.round((parsedSeconds ?? 0) * 1000)).toBe(ms)
  })
  it('detik bulat dua digit tetap berpad nol (mis. 1:04 bukan 1:4)', () => {
    expect(formatTimeFromMs(64000)).toBe('1:04,0')
  })
})

describe('formatSecondsComma', () => {
  it('format 1 desimal dengan koma', () => {
    expect(formatSecondsComma(24.8, 1)).toBe('24,8')
  })
  it('format 2 desimal dengan koma', () => {
    expect(formatSecondsComma(24.0, 2)).toBe('24,00')
  })
})

describe('medalFromRank — prefilled dari peringkat, bukan dari field lain (kontrak §Owner decisions 3)', () => {
  it('rank 1 → emas', () => expect(medalFromRank(1)).toBe('emas'))
  it('rank 2 → perak', () => expect(medalFromRank(2)).toBe('perak'))
  it('rank 3 → perunggu', () => expect(medalFromRank(3)).toBe('perunggu'))
  it('rank 4+ → tanpa medali (kosong)', () => expect(medalFromRank(4)).toBe(''))
  it('rank null/kosong → tanpa medali', () => expect(medalFromRank(null)).toBe(''))
})

describe('isTimedEvent / disciplineOfEvent — enam nomor tetap (kontrak §Owner decisions 7)', () => {
  it('nomor Speed timed', () => {
    expect(isTimedEvent('sprint_200')).toBe(true)
    expect(isTimedEvent('m500')).toBe(true)
    expect(isTimedEvent('m1000')).toBe(true)
    expect(disciplineOfEvent('sprint_200')).toBe('Speed')
  })
  it('nomor Slalom free-text', () => {
    expect(isTimedEvent('classic_slalom')).toBe(false)
    expect(isTimedEvent('speed_slalom')).toBe(false)
    expect(isTimedEvent('battle_slide')).toBe(false)
    expect(disciplineOfEvent('battle_slide')).toBe('Slalom')
  })
})

describe('raceDateError — kontrak §Owner decisions 6 (lomba masa lalu, tidak sebelum 2000, tidak di masa depan WIB)', () => {
  it('kosong → error', () => {
    expect(raceDateError('')).toBeTruthy()
  })
  it('sebelum 2000-01-01 → error', () => {
    expect(raceDateError('1999-12-31')).toBeTruthy()
  })
  it('hari ini WIB → valid', () => {
    expect(raceDateError(todayISOWIB())).toBeNull()
  })
  it('tanggal lampau wajar → valid', () => {
    expect(raceDateError('2025-03-15')).toBeNull()
  })
  it('masa depan → error', () => {
    const future = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10)
    expect(raceDateError(future)).toBeTruthy()
  })
})

describe('rankFieldSizeError — peringkat opsional, field_size (jika diisi) >= peringkat', () => {
  it('keduanya kosong → valid (opsional)', () => {
    expect(rankFieldSizeError('', '')).toBeNull()
  })
  it('field_size tanpa peringkat → error', () => {
    expect(rankFieldSizeError('', '10')).toBeTruthy()
  })
  it('peringkat tanpa field_size → valid', () => {
    expect(rankFieldSizeError('2', '')).toBeNull()
  })
  it('field_size < peringkat → error', () => {
    expect(rankFieldSizeError('5', '3')).toBeTruthy()
  })
  it('field_size >= peringkat → valid', () => {
    expect(rankFieldSizeError('2', '12')).toBeNull()
  })
  it('peringkat bukan bilangan bulat positif → error', () => {
    expect(rankFieldSizeError('0', '')).toBeTruthy()
    expect(rankFieldSizeError('-1', '')).toBeTruthy()
  })
})

describe('pbChartGeometry — kontrak §PB rule (nilai/urutan dari server, FE menghitung geometri & ringkasan)', () => {
  it('tanpa data → tanpa ringkasan, dots kosong', () => {
    const geo = pbChartGeometry([])
    expect(geo.dots).toHaveLength(0)
    expect(geo.summary).toBeNull()
  })
  it('satu titik → tanpa ringkasan (kontrak: "if only one point show no summary line")', () => {
    const geo = pbChartGeometry([{ race_id: 'r1', date: '2026-03-15', ms: 25900 }])
    expect(geo.dots).toHaveLength(1)
    expect(geo.summary).toBeNull()
  })
  it('membaik (waktu makin rendah) → "↓ X DTK SEJAK LOMBA PERTAMA"', () => {
    const geo = pbChartGeometry([
      { race_id: 'r1', date: '2025-03-16', ms: 28100 },
      { race_id: 'r2', date: '2026-11-29', ms: 24800 },
    ])
    expect(geo.summary).toBe('↓ 3,3 DTK SEJAK LOMBA PERTAMA')
  })
  it('memburuk (waktu makin tinggi) → "↑ X DTK …" jujur, bukan disembunyikan', () => {
    const geo = pbChartGeometry([
      { race_id: 'r1', date: '2025-03-16', ms: 24000 },
      { race_id: 'r2', date: '2026-11-29', ms: 26000 },
    ])
    expect(geo.summary).toBe('↑ 2,0 DTK SEJAK LOMBA PERTAMA')
  })
  it('dots terurut sama dengan input (ascending by date, kontrak)', () => {
    const geo = pbChartGeometry([
      { race_id: 'r1', date: '2025-03-16', ms: 28100 },
      { race_id: 'r2', date: '2025-11-23', ms: 26400 },
      { race_id: 'r3', date: '2026-11-29', ms: 24800 },
    ])
    expect(geo.dots.map((d) => d.label)).toEqual(['28,1', '26,4', '24,8'])
    expect(geo.dots[2].current).toBe(true)
    expect(geo.dots[0].current).toBe(false)
  })

  it('aria-label pakai koma Indonesia ("26,1 detik"), BUKAN titik ("26.1 detik") — bug ditemukan di tes integrasi', () => {
    const geo = pbChartGeometry([
      { race_id: 'r1', date: '2025-08-10', ms: 26100 },
      { race_id: 'r2', date: '2026-03-08', ms: 24800 },
    ])
    expect(geo.aria).toContain('26,1 detik')
    expect(geo.aria).toContain('24,8 detik')
    expect(geo.aria).not.toMatch(/\d\.\d detik/)
  })

  it('aria-label satu titik juga pakai koma', () => {
    const geo = pbChartGeometry([{ race_id: 'r1', date: '2026-03-15', ms: 25900 }])
    expect(geo.aria).toContain('25,9 detik')
    expect(geo.aria).not.toMatch(/\d\.\d detik/)
  })
})
