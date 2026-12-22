import { describe, it, expect } from 'vitest'
import {
  fmtAvg,
  levelChangeOf,
  overallAvg,
  scoreBarColor,
  scoreBarsOf,
  suggestOf,
  tierAvg,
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
