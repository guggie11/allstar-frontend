import { describe, it, expect } from 'vitest'
import {
  attendanceDetailText,
  dayNum,
  displayStatusOf,
  dowShort,
  fullDateShortID,
  izinFormError,
  meetsLevelReqLabel,
  mondayOfISO,
  noticeFor,
  nextSessionFor,
  shiftDaysISO,
  weekDates,
  weekRangeLabel,
} from '@/features/family/jadwal-model'
import type { ScheduleSession } from '@/features/family/jadwal-types'

function session(p: Partial<ScheduleSession> & { session_id: string; date: string }): ScheduleSession {
  return {
    athlete_id: 'a1',
    start: '16:00:00',
    end: '18:00:00',
    program: 'Reguler Weekday',
    level: 'Canopus 1',
    venue: 'Lucky Square Lt. 5',
    coaches: ['Coach Sandri'],
    status: 'terjadwal',
    materials_title: null,
    my_status: 'none',
    izin_reason: null,
    can_act: true,
    ...p,
  }
}

describe('jadwal-model: minggu (Senin anchor + navigasi)', () => {
  it('mondayOfISO mengembalikan Senin minggu berisi tanggal, untuk semua hari dalam minggu', () => {
    // 2026-12-21 adalah hari Senin (dicek lewat shiftDaysISO relatif, bukan di-hardcode sebagai "benar").
    const monday = mondayOfISO('2026-12-24') // Kamis
    expect(mondayOfISO(monday)).toBe(monday) // Senin itu sendiri adalah Senin minggunya
    for (let i = 0; i < 7; i++) {
      expect(mondayOfISO(shiftDaysISO(monday, i))).toBe(monday)
    }
  })

  it('weekDates menghasilkan 7 tanggal berurutan mulai dari Senin', () => {
    const monday = mondayOfISO('2026-12-24')
    const days = weekDates(monday)
    expect(days).toHaveLength(7)
    expect(days[0]).toBe(monday)
    expect(days[6]).toBe(shiftDaysISO(monday, 6))
  })

  it('weekRangeLabel merender rentang Senin–Minggu dengan bulan', () => {
    const monday = mondayOfISO(new Date().toISOString().slice(0, 10))
    const label = weekRangeLabel(monday)
    expect(label).toMatch(/–/)
  })

  it('dowShort & dayNum konsisten dengan posisi dalam array weekDates', () => {
    const monday = mondayOfISO('2026-12-24')
    const days = weekDates(monday)
    expect(dowShort(days[0])).toBe('SEN')
    expect(dowShort(days[6])).toBe('MIN')
    expect(Number(dayNum(days[1]))).toBe(Number(dayNum(days[0])) + 1)
  })
})

describe('jadwal-model: sesi berikutnya per anak', () => {
  it('memilih sesi masa depan terdekat, mengabaikan hari ini dan sesi yang sudah izin', () => {
    const today = '2026-12-20'
    const sessions = [
      session({ session_id: 's-today', date: today }),
      session({ session_id: 's-izin', date: '2026-12-21', my_status: 'izin' }),
      session({ session_id: 's-next', date: '2026-12-23', start: '16:00:00' }),
      session({ session_id: 's-later', date: '2026-12-28' }),
    ]
    const next = nextSessionFor('a1', sessions, today)
    expect(next?.session_id).toBe('s-next')
  })

  it('mengabaikan sesi yang diliburkan', () => {
    const today = '2026-12-20'
    const sessions = [
      session({ session_id: 's-libur', date: '2026-12-21', status: 'diliburkan' }),
      session({ session_id: 's-ok', date: '2026-12-23' }),
    ]
    expect(nextSessionFor('a1', sessions, today)?.session_id).toBe('s-ok')
  })

  it('mengembalikan null bila tidak ada sesi masa depan untuk anak tsb', () => {
    const today = '2026-12-20'
    const sessions = [session({ session_id: 's1', date: '2026-12-10', athlete_id: 'a2' })]
    expect(nextSessionFor('a1', sessions, today)).toBeNull()
  })

  it('tidak mencampur sesi anak lain', () => {
    const today = '2026-12-20'
    const sessions = [
      session({ session_id: 's-other', date: '2026-12-22', athlete_id: 'a2' }),
      session({ session_id: 's-mine', date: '2026-12-25', athlete_id: 'a1' }),
    ]
    expect(nextSessionFor('a1', sessions, today)?.session_id).toBe('s-mine')
  })
})

describe('jadwal-model: status tampilan (absensi coach menang atas RSVP)', () => {
  it('diliburkan selalu LIBUR walau ada RSVP/izin', () => {
    expect(displayStatusOf(session({ session_id: 's', date: '2026-12-21', status: 'diliburkan', my_status: 'konfirmasi' }))).toBe('libur')
  })
  it('status coach (hadir/telat/alpa) menang atas konfirmasi RSVP', () => {
    expect(displayStatusOf(session({ session_id: 's', date: '2026-12-21', my_status: 'hadir' }))).toBe('hadir')
    expect(displayStatusOf(session({ session_id: 's', date: '2026-12-21', my_status: 'telat' }))).toBe('telat')
    expect(displayStatusOf(session({ session_id: 's', date: '2026-12-21', my_status: 'alpa' }))).toBe('alpa')
  })
  it('izin dan konfirmasi dari keluarga ditampilkan bila belum ada absensi coach', () => {
    expect(displayStatusOf(session({ session_id: 's', date: '2026-12-21', my_status: 'izin' }))).toBe('izin')
    expect(displayStatusOf(session({ session_id: 's', date: '2026-12-21', my_status: 'konfirmasi' }))).toBe('konfirmasi')
  })
  it('belum dikonfirmasi bila tidak ada status apa pun', () => {
    expect(displayStatusOf(session({ session_id: 's', date: '2026-12-21', my_status: 'none' }))).toBe('none')
  })
})

describe('jadwal-model: notice panel detail', () => {
  it('pesan libur, izin (dengan alasan), dan tidak hadir berbeda', () => {
    expect(noticeFor(session({ session_id: 's', date: '2026-12-21', status: 'diliburkan' }))).toMatch(/libur/i)
    expect(noticeFor(session({ session_id: 's', date: '2026-12-21', my_status: 'izin', izin_reason: 'Sakit' }))).toMatch(/Sakit/)
    expect(noticeFor(session({ session_id: 's', date: '2026-12-21', my_status: 'alpa' }))).toMatch(/tidak hadir/i)
    expect(noticeFor(session({ session_id: 's', date: '2026-12-21', my_status: 'none' }))).toBeNull()
  })
})

describe('jadwal-model: validasi form izin', () => {
  it('menolak bila alasan belum dipilih', () => {
    expect(izinFormError('', '')).toBe('Pilih alasan dulu.')
  })
  it('menolak catatan lebih dari 300 karakter', () => {
    expect(izinFormError('sakit', 'a'.repeat(301))).toMatch(/300/)
  })
  it('lolos dengan alasan valid + catatan pendek atau kosong', () => {
    expect(izinFormError('sakit', '')).toBeNull()
    expect(izinFormError('lainnya', 'demam sejak kemarin')).toBeNull()
  })
})

describe('jadwal-model: riwayat kehadiran', () => {
  it('meetsLevelReqLabel memakai ambang 80%', () => {
    expect(meetsLevelReqLabel(80).label).toMatch(/MEMENUHI/)
    expect(meetsLevelReqLabel(79).label).toMatch(/DI BAWAH/)
    expect(meetsLevelReqLabel(100).color).toBe('#1f7d52')
    expect(meetsLevelReqLabel(0).color).toBe('#b53a22')
  })
  it('attendanceDetailText merender ringkasan x dari y sesi', () => {
    expect(attendanceDetailText(10, 2, 1, 11)).toMatch(/10 dari 11 sesi/)
  })
})

describe('jadwal-model: format tanggal (tidak ada ISO mentah)', () => {
  it('fullDateShortID merender dalam Bahasa Indonesia, bukan YYYY-MM-DD', () => {
    const label = fullDateShortID('2026-12-21')
    expect(label).not.toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(label).toMatch(/Des/)
  })
})
