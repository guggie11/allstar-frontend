import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { PendaftaranPage } from '@/pages/pendaftaran'

// Tes Tahap B: asesmen (step 3), penempatan & keputusan (step 4), laporan
// (step 5). Fokus pada interaksi UI utama + payload persis kontrak, bukan
// mengulang semua yang sudah diuji di pendaftaran.test.tsx (Tahap A).

const BASE = 'http://localhost:8000/api/v1/admin/registrations'

const MATERIALS = [
  { id: 'm1', name: 'Meluncur maju', hint: 'Posisi siap, dorongan kaki bergantian', tier: { id: 't0', name: 'Pemula', order: 0 }, subcategory: 'Teknik · Dorongan & meluncur', top: 'teknik', disciplines: [{ id: 'd1', name: 'Beginner' }] },
  { id: 'm2', name: 'T-stop', hint: 'Berhenti dengan satu kaki di belakang', tier: { id: 't0', name: 'Pemula', order: 0 }, subcategory: 'Teknik · Pengereman', top: 'teknik', disciplines: [{ id: 'd1', name: 'Beginner' }] },
  { id: 'm3', name: 'Crossover', hint: 'Crossover maju di tikungan', tier: { id: 't1', name: 'Menengah', order: 1 }, subcategory: 'Teknik · Belok & crossover', top: 'teknik', disciplines: [{ id: 'd2', name: 'Speed slalom' }] },
  { id: 'm4', name: 'Eagle', hint: 'Kaki terbuka, gerak menyamping', tier: { id: 't2', name: 'Mahir', order: 2 }, subcategory: 'Trik · Slalom cone', top: 'trik', disciplines: [{ id: 'd3', name: 'Classic slalom' }] },
]
const LEVELS = [
  { id: 'l0', name: 'Swift', order: 0 },
  { id: 'l1', name: 'Canopus 1', order: 1 },
  { id: 'l2', name: 'Canopus 2', order: 2 },
  { id: 'l3', name: 'Canopus 3', order: 3 },
  { id: 'l4', name: 'Sirius', order: 4 },
]

type Detail = Record<string, unknown>
let detailById: Record<string, Detail> = {}
let assessmentCalls: Array<{ id: string; body: unknown }> = []
let decisionCalls: Array<{ id: string; body: unknown }> = []
let reportCalls: Array<{ id: string; action: 'publish' | 'called'; body?: unknown }> = []

function baseDetail(id: string, partial: Partial<Detail>): Detail {
  return {
    id, reg_no: `REG-2612-${id}`, name: 'Salsa Nabila', birth_date: '2018-10-11', age: 8, age_category: 'Anak (7–9)', sex: 'P',
    program: { id: 'p1', name: 'Reguler Weekend', kind: 'weekend' }, experience: 'none', previous_club: null, gear: 'advice',
    health_condition: null, allergy: null, injury: null, emergency_same_as_account: true, emergency_name: null, emergency_phone: null,
    media_consent: false, submitted_at: '2026-12-05T03:00:00Z', waiting_days: 14, stage: 'asesmen', status: 'trial',
    parent: { name: 'Nabila Putri', relation: 'Ibu', phone: '0838 5555 0911', email: 'nabila@test.com', kind: 'parent' },
    checks: { data: true, setuju: true, kontak: true, sehat: true },
    trial: { session_id: 'ts1', date: '2026-12-12', start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5', coach: { id: 'c1', name: 'Dani', specialization: 'Kelas Pemula' }, contacted: true, attended: true, absences: 0, scheduled_at: '2026-12-01T03:00:00Z' },
    decision: null,
    family: { members: [{ user_id: `owner-${id}`, name: 'Nabila Putri', relation: 'Ibu', email: 'nabila@test.com', is_owner: true }], invitation: null },
    former_member: false, former_level: null, assessment: null, placement: null,
    ...partial,
  }
}

function renderPage(url: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/pendaftaran" element={<PendaftaranPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  assessmentCalls = []
  decisionCalls = []
  reportCalls = []
  detailById = {
    a5: baseDetail('a5', { stage: 'asesmen' }),
    a6: baseDetail('a6', {
      stage: 'keputusan',
      assessment: {
        coach_name: 'Dani', gear_safe: true, note: 'Berani dan fokus, perlu latihan T-stop.', assessed_at: '2026-12-13T03:00:00Z',
        avg: 3.3, suggested_level: { id: 'l1', name: 'Canopus 1' },
        scores: [
          { material_id: 'm1', name: 'Meluncur maju', tier_name: 'Pemula', score: 4 },
          { material_id: 'm2', name: 'T-stop', tier_name: 'Pemula', score: 3 },
          { material_id: 'm3', name: 'Crossover', tier_name: 'Menengah', score: 3 },
        ],
      },
    }),
    a7: baseDetail('a7', {
      stage: 'keputusan', former_member: true, former_level: { id: 'l2', name: 'Canopus 2', order: 2 },
      assessment: { coach_name: 'Dani', gear_safe: true, note: 'Catatan.', assessed_at: '2026-12-13T03:00:00Z', avg: 3.5, suggested_level: { id: 'l1', name: 'Canopus 1' }, scores: [{ material_id: 'm1', name: 'Meluncur maju', tier_name: 'Pemula', score: 4 }] },
    }),
    a8: baseDetail('a8', {
      stage: 'selesai', status: 'accepted',
      assessment: { coach_name: 'Dani', gear_safe: true, note: 'Catatan laporan.', assessed_at: '2026-12-13T03:00:00Z', avg: 4, suggested_level: { id: 'l3', name: 'Canopus 3' }, scores: [{ material_id: 'm1', name: 'Meluncur maju', tier_name: 'Pemula', score: 4 }] },
      placement: { decision: 'terima', level: { id: 'l3', name: 'Canopus 3' }, reason: null, note: null, first_session: { date: '2027-01-09', start: '10:00:00', end: '14:00:00', venue: 'Lucky Square Lt. 5' }, class_schedule: 'Sabtu & Minggu · 10.00–14.00', report_published_at: null, report_called: false, level_change: null },
    }),
    a9: baseDetail('a9', {
      stage: 'selesai', status: 'declined',
      assessment: { coach_name: 'Dani', gear_safe: true, note: 'Catatan.', assessed_at: '2026-12-13T03:00:00Z', avg: 1.5, suggested_level: { id: 'l0', name: 'Swift' }, scores: [{ material_id: 'm1', name: 'Meluncur maju', tier_name: 'Pemula', score: 1 }] },
      placement: { decision: 'tolak', level: null, reason: 'Usia belum memenuhi', note: 'Daftar lagi tahun depan.', first_session: null, class_schedule: null, report_published_at: null, report_called: false, level_change: null },
    }),
    // Owner review item 2: material_id null (trik sudah dihapus setelahnya)
    // dan coach_name null (coach sudah dihapus) — tidak boleh crash.
    a10: baseDetail('a10', {
      stage: 'asesmen',
      assessment: {
        coach_name: null, gear_safe: true, note: 'Catatan lama.', assessed_at: null, avg: 3.5, suggested_level: { id: 'l1', name: 'Canopus 1' },
        scores: [
          { material_id: null, name: 'Trik yang sudah dihapus', tier_name: 'Pemula', score: 3 },
          { material_id: 'm1', name: 'Meluncur maju', tier_name: 'Pemula', score: 4 },
        ],
      },
    }),
    a11: baseDetail('a11', {
      stage: 'keputusan',
      assessment: {
        coach_name: null, gear_safe: true, note: 'Coach sudah tidak aktif lagi.', assessed_at: null, avg: 3.5, suggested_level: { id: 'l1', name: 'Canopus 1' },
        scores: [{ material_id: 'm1', name: 'Meluncur maju', tier_name: 'Pemula', score: 4 }],
      },
    }),
    // Owner review item 4: placement.options — jadwal kelas & latihan
    // pertama PER level, dipakai live ikut radiogroup "Level awal".
    a12: baseDetail('a12', {
      stage: 'keputusan',
      assessment: {
        coach_name: 'Dani', gear_safe: true, note: 'Catatan.', assessed_at: '2026-12-13T03:00:00Z', avg: 4, suggested_level: { id: 'l3', name: 'Canopus 3' },
        scores: [{ material_id: 'm1', name: 'Meluncur maju', tier_name: 'Pemula', score: 5 }],
      },
      placement: {
        decision: null, level: null, reason: null, note: null, first_session: null, class_schedule: null,
        report_published_at: null, report_called: false, level_change: null,
        options: [
          { level_id: 'l0', class_schedule: 'Sabtu & Minggu · 10.00–12.00', first_session: { date: '2027-01-09', start: '10:00:00', end: '12:00:00', venue: 'Lucky Square Lt. 5' } },
          { level_id: 'l3', class_schedule: 'Sabtu & Minggu · 10.00–14.00', first_session: { date: '2027-01-09', start: '10:00:00', end: '14:00:00', venue: 'Lucky Square Lt. 5' } },
        ],
      },
    }),
    // Review BLOCKING: kasus tepi (seharusnya tidak terjadi dari backend
    // normal — stage ikut berpindah ke 'selesai' begitu keputusan disimpan
    // — tapi tetap diuji defensif) stage masih 'keputusan' namun
    // `placement.decision` sudah terisi → tombol "Ubah asesmen" harus
    // disembunyikan.
    a13: baseDetail('a13', {
      stage: 'keputusan',
      assessment: {
        coach_name: 'Dani', gear_safe: true, note: 'Catatan.', assessed_at: '2026-12-13T03:00:00Z', avg: 4, suggested_level: { id: 'l3', name: 'Canopus 3' },
        scores: [{ material_id: 'm1', name: 'Meluncur maju', tier_name: 'Pemula', score: 4 }],
      },
      placement: {
        decision: 'terima', level: { id: 'l3', name: 'Canopus 3' }, reason: null, note: null,
        first_session: null, class_schedule: null, report_published_at: null, report_called: false, level_change: null, options: [],
      },
    }),
  }

  server.use(
    http.get(`${BASE}/assessment-materials`, () => HttpResponse.json({ data: MATERIALS, message: 'OK' })),
    http.get(`${BASE}/levels`, () => HttpResponse.json({ data: LEVELS, message: 'OK' })),
    http.get(`${BASE}/`, () => HttpResponse.json({ data: { items: [], counts: { semua: 0, baru: 0, jadwal: 0, asesmen: 0, keputusan: 0, selesai: 0, baru_menunggu_2_hari: 0 }, total: 0, page: 1, per_page: 50 }, message: 'OK' })),
    http.get(`${BASE}/:id`, ({ params }) => {
      const d = detailById[String(params.id)]
      if (!d) return HttpResponse.json({ error: { code: 'NOT_FOUND', message: 'Tidak ditemukan', details: [], request_id: 'x' } }, { status: 404 })
      return HttpResponse.json({ data: d, message: 'OK' })
    }),
    http.put(`${BASE}/:id/assessment`, async ({ params, request }) => {
      const body = (await request.json()) as { scores: Array<{ material_id: string; score: number }>; gear_safe: boolean; note: string }
      assessmentCalls.push({ id: String(params.id), body })
      const d = detailById[String(params.id)]
      if (d) {
        d.stage = 'keputusan'
        const avg = body.scores.length ? Math.round((body.scores.reduce((a, s) => a + s.score, 0) / body.scores.length) * 10) / 10 : null
        d.assessment = {
          coach_name: 'Dani', gear_safe: body.gear_safe, note: body.note, assessed_at: '2026-12-20T03:00:00Z', avg,
          suggested_level: avg !== null ? (avg >= 3 ? { id: 'l1', name: 'Canopus 1' } : { id: 'l0', name: 'Swift' }) : null,
          scores: body.scores.map((s) => ({ material_id: s.material_id, name: MATERIALS.find((m) => m.id === s.material_id)?.name ?? '—', tier_name: MATERIALS.find((m) => m.id === s.material_id)?.tier.name ?? '—', score: s.score })),
        }
      }
      return HttpResponse.json({ data: d, message: 'OK' })
    }),
    http.post(`${BASE}/:id/decision`, async ({ params, request }) => {
      const body = (await request.json()) as { decision: string; level_id?: string; reason?: string; note?: string }
      decisionCalls.push({ id: String(params.id), body })
      const d = detailById[String(params.id)]
      if (d) {
        d.stage = 'selesai'
        d.placement = {
          decision: body.decision,
          level: body.decision === 'terima' ? LEVELS.find((l) => l.id === body.level_id) ?? null : null,
          reason: body.reason ?? null, note: body.note ?? null,
          first_session: body.decision === 'terima' ? { date: '2027-01-09', start: '10:00:00', end: '14:00:00', venue: 'Lucky Square Lt. 5' } : null,
          class_schedule: body.decision === 'terima' ? 'Sabtu & Minggu · 10.00–14.00' : null,
          report_published_at: null, report_called: false, level_change: null,
        }
      }
      return HttpResponse.json({ data: d, message: 'OK' })
    }),
    http.post(`${BASE}/:id/report`, ({ params }) => {
      reportCalls.push({ id: String(params.id), action: 'publish' })
      const d = detailById[String(params.id)]
      if (d && d.placement) (d.placement as Record<string, unknown>).report_published_at = '2026-12-20T03:00:00Z'
      return HttpResponse.json({ data: d, message: 'Laporan terkirim' })
    }),
    http.patch(`${BASE}/:id/report`, async ({ params, request }) => {
      const body = (await request.json()) as { called: boolean }
      reportCalls.push({ id: String(params.id), action: 'called', body })
      const d = detailById[String(params.id)]
      if (d && d.placement) (d.placement as Record<string, unknown>).report_called = body.called
      return HttpResponse.json({ data: d, message: 'OK' })
    }),
  )
})

describe('Step 3 — Asesmen murid', () => {
  it('menilai trik, isi catatan, dan simpan mengirim payload sesuai kontrak', async () => {
    const user = userEvent.setup()
    renderPage('/pendaftaran?id=a5')
    expect(await screen.findByText('3 · Asesmen murid')).toBeInTheDocument()
    await screen.findByText('Meluncur maju')
    await user.click(screen.getByRole('checkbox', { name: /Meluncur maju/ }))
    await user.click(screen.getByRole('radio', { name: 'Meluncur maju nilai 4' }))
    await user.type(screen.getByLabelText(/Catatan coach/), 'Sudah bisa meluncur lurus.')
    await user.click(screen.getByRole('button', { name: /Simpan asesmen/ }))
    await waitFor(() => expect(assessmentCalls).toHaveLength(1))
    expect(assessmentCalls[0].body).toEqual({ scores: [{ material_id: 'm1', score: 4 }], gear_safe: false, note: 'Sudah bisa meluncur lurus.' })
  })

  it('error kontrak persis saat trik belum dinilai / catatan kosong', async () => {
    const user = userEvent.setup()
    renderPage('/pendaftaran?id=a5')
    await screen.findByText('3 · Asesmen murid')
    await user.click(await screen.findByRole('button', { name: /Simpan asesmen/ }))
    expect(await screen.findByText('Pilih minimal satu trik untuk dinilai.')).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: /Meluncur maju/ }))
    await user.click(screen.getByRole('button', { name: /Simpan asesmen/ }))
    expect(await screen.findByText('Nilai 1 trik yang belum diisi.')).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Meluncur maju nilai 3' }))
    await user.click(screen.getByRole('button', { name: /Simpan asesmen/ }))
    expect(await screen.findByText('Tulis catatan coach untuk orang tua.')).toBeInTheDocument()
    expect(assessmentCalls).toHaveLength(0)
  })

  it('filter tingkat trik menampilkan trik sesuai tier', async () => {
    const user = userEvent.setup()
    renderPage('/pendaftaran?id=a5')
    await screen.findByText('Meluncur maju')
    expect(screen.queryByText('Crossover')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Menengah/ }))
    expect(await screen.findByText('Crossover')).toBeInTheDocument()
  })
})

describe('Step 4 — Penempatan & keputusan', () => {
  it('menampilkan hasil asesmen (score bars) dan SARAN level dari suggestOf', async () => {
    renderPage('/pendaftaran?id=a6')
    expect(await screen.findByText('Hasil asesmen')).toBeInTheDocument()
    expect(screen.getByText('Meluncur maju · Pemula')).toBeInTheDocument()
    const canopus1 = await screen.findByRole('radio', { name: /Canopus 1/ })
    expect(within(canopus1).getByText('SARAN')).toBeInTheDocument()
  })

  it('terima: pilih level lalu simpan mengirim level_id, tombol menampilkan nama level', async () => {
    const user = userEvent.setup()
    renderPage('/pendaftaran?id=a6')
    await screen.findByText('Hasil asesmen')
    await user.click(await screen.findByRole('radio', { name: 'Canopus 2' }))
    await user.click(screen.getByRole('radio', { name: 'Terima' }))
    expect(await screen.findByRole('button', { name: 'Simpan keputusan · terima di Canopus 2' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Simpan keputusan · terima di Canopus 2' }))
    await waitFor(() => expect(decisionCalls).toHaveLength(1))
    expect(decisionCalls[0].body).toMatchObject({ decision: 'terima', level_id: 'l2' })
  })

  it('tolak: wajib pilih alasan sebelum simpan', async () => {
    const user = userEvent.setup()
    renderPage('/pendaftaran?id=a6')
    await screen.findByText('Hasil asesmen')
    await user.click(screen.getByRole('radio', { name: 'Tolak' }))
    await user.click(screen.getByRole('button', { name: 'Simpan keputusan · tolak' }))
    expect(await screen.findByText('Pilih alasan penolakan.')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Alasan'), 'Usia belum memenuhi')
    await user.click(screen.getByRole('button', { name: 'Simpan keputusan · tolak' }))
    await waitFor(() => expect(decisionCalls).toHaveLength(1))
    expect(decisionCalls[0].body).toMatchObject({ decision: 'tolak', reason: 'Usia belum memenuhi' })
  })

  it('member lama: menampilkan Level terakhir dan status naik/turun/tetap', async () => {
    renderPage('/pendaftaran?id=a7')
    expect(await screen.findByText('Level terakhir:')).toBeInTheDocument()
    expect(screen.getByText('Canopus 2')).toBeInTheDocument()
  })
})

describe('Step 5 — Laporan', () => {
  it('diterima: menampilkan level awal, latihan pertama, dan tombol kirim laporan', async () => {
    const user = userEvent.setup()
    renderPage('/pendaftaran?id=a8')
    expect(await screen.findByText('DITERIMA')).toBeInTheDocument()
    expect(screen.getByText('Canopus 3')).toBeInTheDocument()
    const publishBtn = screen.getByRole('button', { name: 'Tampilkan di akun orang tua' })
    await user.click(publishBtn)
    await waitFor(() => expect(reportCalls.some((c) => c.action === 'publish')).toBe(true))
    expect(await screen.findByRole('button', { name: 'Terkirim ke akun orang tua ✓' })).toBeDisabled()
  })

  it('ditolak (Tahap B): menampilkan alasan & saran dari placement', async () => {
    renderPage('/pendaftaran?id=a9')
    expect(await screen.findByText('BELUM DITERIMA')).toBeInTheDocument()
    expect(screen.getByText('Usia belum memenuhi')).toBeInTheDocument()
    expect(screen.getByText(/Daftar lagi tahun depan\./)).toBeInTheDocument()
  })

  it('checkbox "sudah dijelaskan lewat telepon" memanggil PATCH called', async () => {
    const user = userEvent.setup()
    renderPage('/pendaftaran?id=a8')
    await screen.findByText('DITERIMA')
    await user.click(screen.getByRole('checkbox', { name: /Sudah dijelaskan ke orang tua lewat telepon/ }))
    await waitFor(() => expect(reportCalls.some((c) => c.action === 'called')).toBe(true))
  })
})

describe('Owner review — nullability backend asli (item 2)', () => {
  it('material_id null dilewati saat pre-fill (tidak crash), skor valid tetap terisi', async () => {
    renderPage('/pendaftaran?id=a10')
    await screen.findByText('Meluncur maju')
    // Trik yang masih ada materialnya tetap pre-checked & skornya terisi.
    expect(screen.getByRole('checkbox', { name: /Meluncur maju/ })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Meluncur maju nilai 4', checked: true })).toBeInTheDocument()
  })

  it('coach_name null & assessed_at null tidak membuat "Rata-rata" crash, tampil "—"', async () => {
    renderPage('/pendaftaran?id=a11')
    await screen.findByText('Hasil asesmen')
    expect(screen.getByText((_, el) => el?.textContent === 'Rata-rata 3,5 · —')).toBeInTheDocument()
  })
})

describe('Owner review — placement.options: jadwal live ikut level dipilih (item 4)', () => {
  it('level SARAN (default) → jadwal & latihan pertama dari options level itu', async () => {
    renderPage('/pendaftaran?id=a12')
    await screen.findByText('Hasil asesmen')
    // Default terpilih = suggested_level (Canopus 3, l3).
    expect(screen.getByText('Sabtu & Minggu · 10.00–14.00')).toBeInTheDocument()
    expect(screen.getByText('Sabtu, 9 Januari 2027 · 10.00–14.00 · Lucky Square Lt. 5')).toBeInTheDocument()
  })

  it('klik level lain → jadwal & latihan pertama berganti ke level itu (bukan statis)', async () => {
    const user = userEvent.setup()
    renderPage('/pendaftaran?id=a12')
    await screen.findByText('Hasil asesmen')
    await user.click(await screen.findByRole('radio', { name: /Swift/ }))
    expect(screen.getByText('Sabtu & Minggu · 10.00–12.00')).toBeInTheDocument()
    expect(screen.getByText('Sabtu, 9 Januari 2027 · 10.00–12.00 · Lucky Square Lt. 5')).toBeInTheDocument()
    expect(screen.queryByText('Sabtu & Minggu · 10.00–14.00')).not.toBeInTheDocument()
  })
})

describe('Review BLOCKING — "Ubah asesmen" di stage keputusan (sebelum keputusan disimpan)', () => {
  it('tombol "Ubah asesmen" tampil di kartu Hasil asesmen saat keputusan belum disimpan', async () => {
    renderPage('/pendaftaran?id=a6')
    await screen.findByText('Hasil asesmen')
    expect(screen.getByRole('button', { name: 'Ubah asesmen' })).toBeInTheDocument()
  })

  it('tombol "Ubah asesmen" DISEMBUNYIKAN begitu placement.decision sudah terisi', async () => {
    renderPage('/pendaftaran?id=a13')
    await screen.findByText('Hasil asesmen')
    expect(screen.queryByRole('button', { name: 'Ubah asesmen' })).not.toBeInTheDocument()
  })

  it('klik "Ubah asesmen" membuka form step 3 pre-filled dari assessment tersimpan', async () => {
    const user = userEvent.setup()
    renderPage('/pendaftaran?id=a6')
    await screen.findByText('Hasil asesmen')
    await user.click(screen.getByRole('button', { name: 'Ubah asesmen' }))
    expect(await screen.findByText('3 · Ubah asesmen')).toBeInTheDocument()
    // Pre-fill: 3 trik a6 (m1=4, m2=3, m3=3) sudah tercentang & skornya terisi.
    expect(screen.getByRole('checkbox', { name: /Meluncur maju/ })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Meluncur maju nilai 4', checked: true })).toBeInTheDocument()
    expect(screen.getByDisplayValue('Berani dan fokus, perlu latihan T-stop.')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /Perlengkapan aman/ })).toBeChecked()
  })

  it('"Batal" kembali ke step 4 tanpa mengirim apa pun', async () => {
    const user = userEvent.setup()
    renderPage('/pendaftaran?id=a6')
    await screen.findByText('Hasil asesmen')
    await user.click(screen.getByRole('button', { name: 'Ubah asesmen' }))
    await screen.findByText('3 · Ubah asesmen')
    await user.click(screen.getByRole('button', { name: 'Batal' }))
    expect(await screen.findByText('Hasil asesmen')).toBeInTheDocument()
    expect(screen.getByText('4 · Penempatan & keputusan')).toBeInTheDocument()
    expect(assessmentCalls).toHaveLength(0)
  })

  it('simpan perubahan asesmen: PUT lalu kembali ke step 4 dengan hasil & saran diperbarui', async () => {
    const user = userEvent.setup()
    renderPage('/pendaftaran?id=a6')
    await screen.findByText('Hasil asesmen')
    await user.click(screen.getByRole('button', { name: 'Ubah asesmen' }))
    await screen.findByText('3 · Ubah asesmen')
    // Naikkan nilai Meluncur maju dari 4 → 5.
    await user.click(screen.getByRole('radio', { name: 'Meluncur maju nilai 5' }))
    await user.click(screen.getByRole('button', { name: 'Simpan perubahan asesmen' }))
    await waitFor(() => expect(assessmentCalls).toHaveLength(1))
    expect(await screen.findByText('Hasil asesmen')).toBeInTheDocument()
    expect(screen.getByText('4 · Penempatan & keputusan')).toBeInTheDocument()
    // Rata-rata baru (5+3+3)/3 = 3.67 ≈ 3,7 — bukan nilai lama 3,3.
    expect(screen.getByText((_, el) => el?.textContent === 'Rata-rata 3,7 · Dani')).toBeInTheDocument()
  })
})

describe('Review item 1 — useSaveAssessment onError (409 REGISTRATION_STAGE_INVALID)', () => {
  it('simpan di mode edit → 409 REGISTRATION_STAGE_INVALID: detail dimuat ulang, form tertutup, pesan server tampil role=alert', async () => {
    const user = userEvent.setup()
    let rejected = false
    server.use(
      http.put(`${BASE}/:id/assessment`, async () => {
        // Server menolak: stage sudah berubah (mis. admin lain menyimpan
        // keputusan) sejak form "Ubah asesmen" dibuka.
        rejected = true
        return HttpResponse.json(
          { error: { code: 'REGISTRATION_STAGE_INVALID', message: 'Pendaftaran ini sudah diputuskan Head Coach lain.', details: [], request_id: 'x' } },
          { status: 409 },
        )
      }),
      // Refetch setelah 409: detail sekarang sudah di stage 'selesai' dengan
      // keputusan tersimpan (disimulasikan admin lain) — HANYA setelah PUT
      // ditolak; permintaan GET awal (sebelum "Ubah asesmen") tetap normal.
      // Path EKSAK (bukan wildcard ":id") supaya tidak ikut menimpa
      // `/levels` & `/assessment-materials` yang juga satu-segmen.
      http.get(`${BASE}/a6`, () => {
        if (!rejected) return HttpResponse.json({ data: detailById.a6, message: 'OK' })
        return HttpResponse.json({
          data: {
            ...detailById.a6,
            stage: 'selesai',
            placement: { decision: 'terima', level: { id: 'l1', name: 'Canopus 1' }, reason: null, note: null, first_session: null, class_schedule: null, report_published_at: null, report_called: false, level_change: null, options: [] },
          },
          message: 'OK',
        })
      }),
    )
    renderPage('/pendaftaran?id=a6')
    await screen.findByText('Hasil asesmen')
    await user.click(screen.getByRole('button', { name: 'Ubah asesmen' }))
    await screen.findByText('3 · Ubah asesmen')
    await user.click(screen.getByRole('button', { name: 'Simpan perubahan asesmen' }))
    // Form "Ubah asesmen" tertutup; refetch membawa detail ke stage nyata
    // ('selesai', karena decision sudah tersimpan admin lain) — halaman
    // pindah ke step 5 Laporan, BUKAN balik ke step 4/3 yang sudah basi.
    expect(await screen.findByText('Laporan hasil sesi coba')).toBeInTheDocument()
    expect(screen.queryByText('3 · Ubah asesmen')).not.toBeInTheDocument()
    expect(screen.queryByText('Hasil asesmen')).not.toBeInTheDocument()
    // "Ubah asesmen" sama sekali tak ada lagi (stage sudah bukan keputusan).
    expect(screen.queryByRole('button', { name: 'Ubah asesmen' })).not.toBeInTheDocument()
    // Pesan server tampil sebagai alert, bertahan lintas perpindahan tahap
    // (disimpan di level DetailPanel, bukan state lokal KeputusanStage).
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Pendaftaran ini sudah diputuskan Head Coach lain.')
  })
})

describe('Review item 2 — level pilihan admin dikunci saat "Ubah asesmen" mengubah saran', () => {
  it('level yang sudah dipilih tetap terpilih setelah simpan, walau tag SARAN pindah ke level baru', async () => {
    const user = userEvent.setup()
    renderPage('/pendaftaran?id=a6')
    await screen.findByText('Hasil asesmen')
    // a6: SARAN awal = Canopus 1 (l1, avg 3.3). Admin memilih level LAIN,
    // Canopus 3 (l3), menyimpang dari saran.
    await user.click(await screen.findByRole('radio', { name: /Canopus 3/ }))
    expect(screen.getByRole('radio', { name: /Canopus 3/, checked: true })).toBeInTheDocument()
    // Buka "Ubah asesmen", turunkan semua skor jadi 1 → avg baru < 3 → mock
    // PUT mengirim suggested_level baru (Swift, l0) sesuai logika mock.
    await user.click(screen.getByRole('button', { name: 'Ubah asesmen' }))
    await screen.findByText('3 · Ubah asesmen')
    await user.click(screen.getByRole('radio', { name: 'Meluncur maju nilai 1' }))
    await user.click(screen.getByRole('radio', { name: 'T-stop nilai 1' }))
    await user.click(screen.getByRole('radio', { name: 'Crossover nilai 1' }))
    await user.click(screen.getByRole('button', { name: 'Simpan perubahan asesmen' }))
    await waitFor(() => expect(assessmentCalls).toHaveLength(1))
    await screen.findByText('Hasil asesmen')
    // Level yang SUDAH DIPILIH admin (Canopus 3) tetap terpilih — bukan
    // otomatis pindah ke SARAN baru.
    expect(screen.getByRole('radio', { name: /Canopus 3/, checked: true })).toBeInTheDocument()
    // Tag SARAN sendiri pindah mengikuti saran baru (Swift), bukan lagi di
    // Canopus 1 ataupun Canopus 3.
    const swiftBtn = screen.getByRole('radio', { name: /Swift/ })
    expect(within(swiftBtn).getByText('SARAN')).toBeInTheDocument()
    const canopus1Btn = screen.getByRole('radio', { name: /Canopus 1/ })
    expect(within(canopus1Btn).queryByText('SARAN')).not.toBeInTheDocument()
  })
})
