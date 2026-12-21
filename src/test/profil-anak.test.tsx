import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { ProfilAnakPage } from '@/pages/profil-anak'
import { useAuthStore } from '@/features/auth/store'
import type { FamilyAthleteDetail, FamilyAthleteListItem } from '@/features/family/types'
import { todayISOWIB } from '@/features/family/model'

const BASE = 'http://localhost:8000/api/v1/family'

function listItem(p: Partial<FamilyAthleteListItem> & { id: string; name: string }): FamilyAthleteListItem {
  return {
    first_name: p.name.split(' ')[0],
    initials: p.name.split(' ').map((w) => w[0]).slice(0, 2).join(''),
    reg_no: 'AS-2503-0117',
    status: 'active',
    is_self: false,
    program: { id: 'prog1', name: 'Reguler Weekday' },
    level: null,
    coach: null,
    submitted_at: '2026-03-04T03:00:00Z',
    age: 9,
    ...p,
  }
}

function detailOf(p: Partial<FamilyAthleteDetail> & { id: string; name: string }): FamilyAthleteDetail {
  const base = listItem(p)
  return {
    ...base,
    sex: 'P',
    birth_date: '2017-03-14',
    general: { nickname: null, birth_place: null, address: null, dominant_hand: null, updated_at: null, updated_by_role: null },
    school: { school_name: null, school_grade: null, school_pickup: null, school_note: null, updated_at: null, updated_by_role: null },
    health: {
      blood_type: null, allergy: null, health_condition: null, medication_carried: null, routine_medication: null,
      doctor: null, insurance: null, coach_message: null, height_cm: null, weight_kg: null, updated_at: null, updated_by_role: null,
    },
    gear: { shoe: null, helmet: null, protector: null, jersey: null, registration_gear: 'advice', updated_at: null, updated_by_role: null },
    account_holder: { name: 'Hendra Qurani', relation: 'Ayah', phone: '0812 1111 4471', email: 'hendra@contoh.id', is_emergency_contact: false },
    contacts: [],
    injuries: [],
    consents: {
      media: { granted: false, updated_at: null },
      internal: { granted: true, updated_at: null },
      external_race: { granted: false, updated_at: null },
      ai: { granted: false, updated_at: null },
    },
    documents: [
      { key: 'birth_cert', label: 'Akta kelahiran', status: 'missing', required: true },
      { key: 'health_letter', label: 'Surat keterangan sehat', status: 'missing', required: true },
      { key: 'photo', label: 'Pas foto', status: 'missing', required: false },
    ],
    ...p,
  }
}

let athletesList: FamilyAthleteListItem[] = []
let detailsById: Record<string, FamilyAthleteDetail> = {}
let sectionCalls: Array<{ id: string; section: string; body: unknown }> = []
let consentCalls: Array<unknown> = []
let contactCalls: { posts: unknown[]; puts: unknown[]; deletes: string[] } = { posts: [], puts: [], deletes: [] }
let injuryCalls: unknown[] = []
let nextSectionFails = false
let nextConsentFails = false
let nextContactOrderTaken = false
let familyMembers: {
  members: Array<{ user_id: string; name: string; relation: string | null; email: string; phone: string; is_owner: boolean; is_me: boolean }>
  invitation: { id: string; email: string; relation: string; status: 'pending'; expires_at: string; invited_by_name: string } | null
  can_invite: boolean
  invite_relation: 'Ayah' | 'Ibu' | null
  needs_relation: boolean
} = {
  members: [{ user_id: 'u1', name: 'Hendra Qurani', relation: 'Ayah', email: 'hendra@contoh.id', phone: '081211114471', is_owner: true, is_me: true }],
  invitation: null,
  can_invite: true,
  invite_relation: 'Ibu',
  needs_relation: false,
}
let sendInvitationCalls: Array<{ email: string }> = []
let resendInvitationCalls: string[] = []
let cancelInvitationCalls: string[] = []
let nextSendInvitationFails: { status: number; code: string; message: string } | null = null
const FAMILY_BASE = 'http://localhost:8000/api/v1/family'

function renderPage(url = '/profil-anak') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/profil-anak" element={<ProfilAnakPage />} />
          <Route path="/daftar" element={<div>HALAMAN DAFTAR</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
  useAuthStore.setState({ user: { id: 'u1', name: 'Hendra Qurani', permissions: [] } as never, accessToken: 'tok', isAuthenticated: true, isLoading: false })
  const medina = detailOf({ id: 'medina', name: 'Medina Qurani', reg_no: 'AS-2503-0117', level: null, coach: null })
  const rafa = detailOf({ id: 'rafa', name: 'Rafa Qurani', reg_no: 'AS-2609-0342', is_self: false })
  athletesList = [listItem(medina), listItem(rafa)]
  detailsById = { medina, rafa }
  sectionCalls = []
  consentCalls = []
  contactCalls = { posts: [], puts: [], deletes: [] }
  injuryCalls = []
  nextSectionFails = false
  nextConsentFails = false
  nextContactOrderTaken = false
  familyMembers = {
    members: [{ user_id: 'u1', name: 'Hendra Qurani', relation: 'Ayah', email: 'hendra@contoh.id', phone: '081211114471', is_owner: true, is_me: true }],
    invitation: null,
    can_invite: true,
    invite_relation: 'Ibu',
    needs_relation: false,
  }
  sendInvitationCalls = []
  resendInvitationCalls = []
  cancelInvitationCalls = []
  nextSendInvitationFails = null

  server.use(
    http.get(`${FAMILY_BASE}/members`, () => HttpResponse.json({ data: familyMembers, message: 'OK' })),
    http.post(`${FAMILY_BASE}/invitations`, async ({ request }) => {
      const body = (await request.json()) as { email: string }
      sendInvitationCalls.push(body)
      if (nextSendInvitationFails) {
        return HttpResponse.json({ error: { code: nextSendInvitationFails.code, message: nextSendInvitationFails.message, details: [], request_id: 'x' } }, { status: nextSendInvitationFails.status })
      }
      familyMembers = {
        ...familyMembers,
        invitation: { id: 'inv1', email: body.email, relation: familyMembers.invite_relation ?? 'Ibu', status: 'pending', expires_at: '2026-12-28T03:00:00Z', invited_by_name: 'Hendra' },
      }
      return HttpResponse.json({ data: null, message: 'Undangan terkirim' }, { status: 201 })
    }),
    http.post(`${FAMILY_BASE}/invitations/:id/resend`, ({ params }) => {
      resendInvitationCalls.push(String(params.id))
      return HttpResponse.json({ data: null, message: 'OK' })
    }),
    http.delete(`${FAMILY_BASE}/invitations/:id`, ({ params }) => {
      cancelInvitationCalls.push(String(params.id))
      familyMembers = { ...familyMembers, invitation: null }
      return new HttpResponse(null, { status: 204 })
    }),
    http.patch('http://localhost:8000/api/v1/registration/me', async ({ request }) => {
      const body = (await request.json()) as { relation: 'Ayah' | 'Ibu' }
      familyMembers = { ...familyMembers, needs_relation: false, invite_relation: body.relation === 'Ayah' ? 'Ibu' : 'Ayah' }
      return HttpResponse.json({ data: { kind: 'parent', name: 'Hendra Qurani', email: 'hendra@contoh.id', phone: '0812', relation: body.relation, email_verified: true, athletes: [] }, message: 'OK' })
    }),
    http.get(`${BASE}/athletes`, () => HttpResponse.json({ data: athletesList, message: 'OK' })),
    http.get(`${BASE}/athletes/:id`, ({ params }) => {
      const d = detailsById[String(params.id)]
      if (!d) return HttpResponse.json({ error: { code: 'ATHLETE_NOT_FOUND', message: 'Anak tidak ditemukan.', details: [], request_id: 'x' } }, { status: 404 })
      return HttpResponse.json({ data: d, message: 'OK' })
    }),
    http.put(`${BASE}/athletes/:id/sections/:section`, async ({ params, request }) => {
      const body = await request.json()
      sectionCalls.push({ id: String(params.id), section: String(params.section), body })
      if (nextSectionFails) {
        return HttpResponse.json({ error: { code: 'SERVER_ERROR', message: 'Gagal menyimpan di server.', details: [], request_id: 'x' } }, { status: 500 })
      }
      const d = detailsById[String(params.id)]
      const sec = String(params.section) as 'general' | 'school' | 'health' | 'gear'
      d[sec] = { ...d[sec], ...(body as object), updated_at: '2026-12-02T05:00:00Z', updated_by_role: 'parent' } as never
      return HttpResponse.json({ data: d, message: 'Tersimpan' })
    }),
    http.post(`${BASE}/athletes/:id/contacts`, async ({ params, request }) => {
      const body = (await request.json()) as Record<string, unknown>
      contactCalls.posts.push(body)
      if (nextContactOrderTaken) {
        return HttpResponse.json({ error: { code: 'CONTACT_ORDER_TAKEN', message: 'Urutan kontak darurat ini sudah dipakai.', details: [], request_id: 'x' } }, { status: 409 })
      }
      const d = detailsById[String(params.id)]
      const contact = { id: 'c' + (d.contacts.length + 1), ...body } as FamilyAthleteDetail['contacts'][number]
      d.contacts = [...d.contacts, contact]
      return HttpResponse.json({ data: contact, message: 'OK' }, { status: 201 })
    }),
    http.put(`${BASE}/athletes/:id/contacts/:cid`, async ({ params, request }) => {
      const body = (await request.json()) as Record<string, unknown>
      contactCalls.puts.push(body)
      const d = detailsById[String(params.id)]
      d.contacts = d.contacts.map((c) => (c.id === params.cid ? { ...c, ...body } as typeof c : c))
      return HttpResponse.json({ data: d.contacts.find((c) => c.id === params.cid), message: 'OK' })
    }),
    http.delete(`${BASE}/athletes/:id/contacts/:cid`, ({ params }) => {
      contactCalls.deletes.push(String(params.cid))
      const d = detailsById[String(params.id)]
      d.contacts = d.contacts.filter((c) => c.id !== params.cid)
      return new HttpResponse(null, { status: 204 })
    }),
    http.post(`${BASE}/athletes/:id/injuries`, async ({ params, request }) => {
      const body = await request.json()
      injuryCalls.push(body)
      const d = detailsById[String(params.id)]
      d.injuries = [{ id: 'inj1', occurred_on: (body as never)['occurred_on'], what: (body as never)['what'], care: (body as never)['care'], source: 'parent', status: 'waiting', created_at: new Date().toISOString() }, ...d.injuries]
      return HttpResponse.json({ data: d, message: 'Laporan terkirim' }, { status: 201 })
    }),
    http.put(`${BASE}/athletes/:id/consents`, async ({ params, request }) => {
      const body = (await request.json()) as { kind: string; granted: boolean }
      consentCalls.push(body)
      if (nextConsentFails) {
        return HttpResponse.json({ error: { code: 'SERVER_ERROR', message: 'Gagal menyimpan izin.', details: [], request_id: 'x' } }, { status: 500 })
      }
      const d = detailsById[String(params.id)]
      d.consents = { ...d.consents, [body.kind]: { granted: body.granted, updated_at: new Date().toISOString() } }
      return HttpResponse.json({ data: d, message: 'OK' })
    }),
  )
})

describe('Profil anak — header, tab, is_self', () => {
  it('menampilkan kartu anak (reg_no, level default, kelas, usia) dan urutan tab sesuai desain', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Profil Medina' })).toBeInTheDocument()
    expect(screen.getByText('AS-2503-0117')).toBeInTheDocument()
    // Teks pendek ("Setelah sesi coba") supaya tidak pecah ke 2 baris di 1440;
    // kalimat lengkap tetap ada lewat title/aria-label untuk pembaca layar.
    const levelCell = screen.getByText('Setelah sesi coba')
    expect(levelCell).toBeInTheDocument()
    expect(levelCell).toHaveAttribute('title', 'Ditentukan setelah sesi coba')
    expect(levelCell).toHaveAttribute('aria-label', 'Ditentukan setelah sesi coba')
    expect(screen.getByText('Reguler Weekday')).toBeInTheDocument()
    expect(screen.getByText('9 tahun')).toBeInTheDocument()
    // "Bergabung" dipendekkan ("Mar 2026") supaya satu baris di 390;
    // kalimat lengkap tetap lewat title/aria-label.
    const joinedCell = screen.getByText('Mar 2026')
    expect(joinedCell).toHaveAttribute('title', 'Mendaftar Maret 2026')
    expect(joinedCell).toHaveAttribute('aria-label', 'Mendaftar Maret 2026')
    const tabs = screen.getAllByRole('tab').map((t) => t.textContent)
    expect(tabs).toEqual(['Informasi umum', 'Sekolah', 'Kesehatan', 'Perlengkapan', 'Keluarga & akses', 'Riwayat cedera', 'Dokumen & izin', 'Galeri'])
  })

  it('is_self: judul "Profil saya" dan tab Sekolah disembunyikan', async () => {
    detailsById.medina.is_self = true
    athletesList[0].is_self = true
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Profil saya' })).toBeInTheDocument()
    const tabs = screen.getAllByRole('tab').map((t) => t.textContent)
    expect(tabs).not.toContain('Sekolah')
  })

  it('?anak= memilih anak, ?tab=keluarga membuka Keluarga & akses', async () => {
    renderPage('/profil-anak?anak=rafa&tab=keluarga')
    expect(await screen.findByRole('heading', { name: 'Profil Rafa' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Yang bisa memantau Rafa' })).toBeInTheDocument()
  })

  it('akun tanpa anak diarahkan ke /daftar', async () => {
    athletesList = []
    renderPage()
    expect(await screen.findByText('HALAMAN DAFTAR')).toBeInTheDocument()
  })
})

describe('Informasi umum — baca-saja vs. bisa diubah, payload persis kontrak', () => {
  it('nama/jenis kelamin/tanggal lahir baca-saja dengan petunjuk hubungi admin', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Profil Medina' })
    expect(screen.getByText('Medina Qurani')).toBeInTheDocument()
    expect(screen.getByText('Perempuan')).toBeInTheDocument()
    expect(screen.getByText('14 Maret 2017')).toBeInTheDocument()
    expect(screen.getAllByText('Hubungi admin untuk mengubah').length).toBeGreaterThanOrEqual(3)
  })

  it('Ubah → isi field → Simpan mengirim payload persis kontrak (string kosong → null)', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Profil Medina' })
    await user.click(screen.getByRole('button', { name: 'Ubah' }))
    await user.type(screen.getByLabelText('Nama panggilan'), 'Medina')
    await user.type(screen.getByLabelText('Tempat lahir'), 'Bandung')
    await user.selectOptions(screen.getByLabelText('Tangan dominan'), 'right')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(sectionCalls).toHaveLength(1))
    expect(sectionCalls[0]).toEqual({
      id: 'medina',
      section: 'general',
      body: { nickname: 'Medina', birth_place: 'Bandung', address: null, dominant_hand: 'right' },
    })
    expect(await screen.findByRole('status')).toHaveTextContent('Tersimpan.')
    expect(screen.getByText(/DIUBAH ORANG TUA/)).toBeInTheDocument()
  })

  it('Batal mengembalikan nilai tanpa memanggil server', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Profil Medina' })
    await user.click(screen.getByRole('button', { name: 'Ubah' }))
    await user.type(screen.getByLabelText('Nama panggilan'), 'Coretan')
    await user.click(screen.getByRole('button', { name: 'Batal' }))
    expect(screen.queryByLabelText('Nama panggilan')).not.toBeInTheDocument()
    expect(screen.queryByText('Coretan')).not.toBeInTheDocument()
    expect(screen.getAllByText('Belum diisi').length).toBeGreaterThan(0)
    expect(sectionCalls).toHaveLength(0)
  })

  it('validasi panjang: field > batas menampilkan error dan fokus ke field pertama, tidak memanggil server', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Profil Medina' })
    await user.click(screen.getByRole('button', { name: 'Ubah' }))
    const nickname = screen.getByLabelText('Nama panggilan')
    await user.type(nickname, 'x'.repeat(31))
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText('Nama panggilan maksimal 30 karakter.')).toBeInTheDocument()
    await waitFor(() => expect(nickname).toHaveFocus())
    expect(sectionCalls).toHaveLength(0)
  })

  it('kegagalan server menampilkan pesan dan TIDAK keluar dari mode ubah', async () => {
    const user = userEvent.setup()
    nextSectionFails = true
    renderPage()
    await screen.findByRole('heading', { name: 'Profil Medina' })
    await user.click(screen.getByRole('button', { name: 'Ubah' }))
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Gagal menyimpan di server.')
    expect(screen.getByRole('button', { name: 'Batal' })).toBeInTheDocument()
  })
})

describe('Kesehatan — tinggi/berat belum tercatat, payload kontrak', () => {
  it('Tinggi / berat tampil "Belum tercatat" dan tidak bisa diubah', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Kesehatan' }))
    expect(screen.getByText('Belum tercatat')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ubah' }))
    expect(screen.queryByLabelText('Tinggi / berat')).not.toBeInTheDocument()
  })

  it('payload kesehatan mengirim semua field termasuk alergi & kondisi medis', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Kesehatan' }))
    await user.click(screen.getByRole('button', { name: 'Ubah' }))
    await user.selectOptions(screen.getByLabelText('Golongan darah'), 'O')
    await user.type(screen.getByLabelText('Alergi'), 'Udang')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(sectionCalls).toHaveLength(1))
    expect(sectionCalls[0].section).toBe('health')
    expect(sectionCalls[0].body).toEqual({
      blood_type: 'O', allergy: 'Udang', health_condition: null, medication_carried: null,
      routine_medication: null, doctor: null, insurance: null, coach_message: null,
    })
  })
})

describe('Sekolah — tersembunyi untuk is_self', () => {
  it('PUT section=school pada is_self tidak dipakai (tab disembunyikan)', async () => {
    detailsById.medina.is_self = true
    athletesList[0].is_self = true
    renderPage()
    await screen.findByRole('heading', { name: 'Profil saya' })
    expect(screen.queryByRole('tab', { name: 'Sekolah' })).not.toBeInTheDocument()
  })
})

describe('Keluarga & akses — akun pemilik tampil di kartu anggota keluarga', () => {
  it('akun pemilik (owner) tampil baca-saja di kartu "Yang bisa memantau", info dari account_holder+family/members', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Keluarga & akses' }))
    const heading = await screen.findByRole('heading', { name: 'Yang bisa memantau Medina' })
    const card = heading.closest('section')!
    expect(within(card).getByText('Hendra Qurani (Anda)')).toBeInTheDocument()
    expect(within(card).getByText('Ayah')).toBeInTheDocument()
    expect(within(card).getByText(/hendra@contoh.id/)).toBeInTheDocument()
    // Tidak ada kartu "Akun utama" terpisah lagi (digabung ke sini, desain v6 3.8b).
    expect(screen.queryByRole('heading', { name: 'Akun utama' })).not.toBeInTheDocument()
  })

  it('tambah kontak mengirim payload kontrak dan tampil di daftar', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Keluarga & akses' }))
    await user.click(screen.getByRole('button', { name: '＋ Tambah kontak' }))
    await user.type(screen.getByLabelText('Nama'), 'Sari Qurani')
    await user.type(screen.getByLabelText('Hubungan'), 'Ibu')
    await user.type(screen.getByLabelText('No. HP'), '081322904471')
    await user.click(screen.getByLabelText('Boleh menjemput'))
    await user.selectOptions(screen.getByLabelText('Kontak darurat ke'), '2')
    await user.click(screen.getByRole('button', { name: 'Simpan kontak' }))
    await waitFor(() => expect(contactCalls.posts).toHaveLength(1))
    expect(contactCalls.posts[0]).toEqual({ name: 'Sari Qurani', relation: 'Ibu', phone: '081322904471', can_pickup: true, emergency_order: 2, note: null })
    expect(await screen.findByText('Sari Qurani')).toBeInTheDocument()
  })

  it('hapus kontak perlu konfirmasi lalu memanggil DELETE', async () => {
    detailsById.medina.contacts = [{ id: 'c1', name: 'Ibu Rahmah', relation: 'Nenek', phone: '0857', can_pickup: true, emergency_order: null, note: null }]
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Keluarga & akses' }))
    await user.click(screen.getByRole('button', { name: 'Hapus' }))
    expect(screen.getByText('Yakin hapus?')).toBeInTheDocument()
    expect(contactCalls.deletes).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'Ya, hapus' }))
    await waitFor(() => expect(contactCalls.deletes).toEqual(['c1']))
  })
})

describe('Yang bisa memantau {anak} — Keluarga & akses ayah-ibu (Tahap 2, kontrak Keluarga & akses)', () => {
  it('satu orang tua: kartu member sendiri + tombol undang, tanpa undangan menunggu', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Keluarga & akses' }))
    const heading = await screen.findByRole('heading', { name: 'Yang bisa memantau Medina' })
    const card = heading.closest('section')!
    expect(within(card).getByText('Hendra Qurani (Anda)')).toBeInTheDocument()
    expect(within(card).getByText('ORANG TUA · AKSES PENUH')).toBeInTheDocument()
    expect(within(card).getByText('AKTIF')).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: '＋ Undang orang tua' })).toBeInTheDocument()
    expect(within(card).queryByText('UNDANGAN MENUNGGU')).not.toBeInTheDocument()
  })

  it('undangan menunggu: badge, Kirim ulang & Batalkan (konfirmasi inline)', async () => {
    familyMembers = { ...familyMembers, invitation: { id: 'inv1', email: 'sari@contoh.id', relation: 'Ibu', status: 'pending', expires_at: '2026-12-28T03:00:00Z', invited_by_name: 'Hendra' } }
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Keluarga & akses' }))
    await screen.findByText('UNDANGAN MENUNGGU')
    expect(screen.getByText(/sari@contoh.id/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Kirim ulang' }))
    await waitFor(() => expect(resendInvitationCalls).toEqual(['inv1']))
    await user.click(screen.getByRole('button', { name: 'Batalkan' }))
    expect(screen.getByText('Yakin batalkan?')).toBeInTheDocument()
    expect(cancelInvitationCalls).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'Ya, batalkan' }))
    await waitFor(() => expect(cancelInvitationCalls).toEqual(['inv1']))
    await waitFor(() => expect(screen.queryByText('UNDANGAN MENUNGGU')).not.toBeInTheDocument())
  })

  it('dua orang tua: tidak bisa mengundang lagi (can_invite false → tombol undang disembunyikan)', async () => {
    familyMembers = {
      members: [
        { user_id: 'u1', name: 'Hendra Qurani', relation: 'Ayah', email: 'hendra@contoh.id', phone: '081211114471', is_owner: true, is_me: true },
        { user_id: 'u2', name: 'Sari Qurani', relation: 'Ibu', email: 'sari@contoh.id', phone: '081322222290', is_owner: false, is_me: false },
      ],
      invitation: null,
      can_invite: false,
      invite_relation: null,
      needs_relation: false,
    }
    renderPage()
    await userEvent.setup().click(await screen.findByRole('tab', { name: 'Keluarga & akses' }))
    expect(screen.getByText('Sari Qurani')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '＋ Undang orang tua' })).not.toBeInTheDocument()
  })

  it('relation null (belum diisi, akun lama) tampil "Hubungan belum diisi" dengan gaya muted', async () => {
    familyMembers = {
      members: [
        { user_id: 'u1', name: 'Hendra Qurani', relation: null, email: 'hendra@contoh.id', phone: '081211114471', is_owner: true, is_me: true },
        { user_id: 'u2', name: 'Sari Qurani', relation: 'Ibu', email: 'sari@contoh.id', phone: '081322222290', is_owner: false, is_me: false },
      ],
      invitation: null,
      can_invite: false,
      invite_relation: null,
      needs_relation: false,
    }
    renderPage()
    await userEvent.setup().click(await screen.findByRole('tab', { name: 'Keluarga & akses' }))
    expect(await screen.findByText('Hubungan belum diisi')).toBeInTheDocument()
    expect(screen.queryByText('null')).not.toBeInTheDocument()
  })

  it('needs_relation: form undangan minta pilih Ayah/Ibu lebih dulu (PATCH /registration/me)', async () => {
    familyMembers = { ...familyMembers, needs_relation: true, invite_relation: null }
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Keluarga & akses' }))
    await user.click(screen.getByRole('button', { name: '＋ Undang orang tua' }))
    expect(screen.getByText('Sebelum mengundang, pilih hubungan Anda dengan anak:')).toBeInTheDocument()
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Ibu' }))
    await user.click(screen.getByRole('button', { name: 'Lanjut' }))
    await screen.findByLabelText('Email')
    expect(screen.getByLabelText('Hubungan dengan anak')).toHaveValue('Ayah')
  })

  it('error 409 FAMILY_FULL dari server tampil apa adanya saat kirim undangan', async () => {
    nextSendInvitationFails = { status: 409, code: 'FAMILY_FULL', message: 'Keluarga ini sudah punya 2 orang tua.' }
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Keluarga & akses' }))
    await user.click(screen.getByRole('button', { name: '＋ Undang orang tua' }))
    await user.type(screen.getByLabelText('Email'), 'sari@contoh.id')
    await user.click(screen.getByRole('button', { name: 'Kirim undangan' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Keluarga ini sudah punya 2 orang tua.')
  })

  it('email kosong/tak valid: blok submit dengan aria-invalid+describedby di field, fokus pindah ke situ', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Keluarga & akses' }))
    await user.click(screen.getByRole('button', { name: '＋ Undang orang tua' }))
    await user.click(screen.getByRole('button', { name: 'Kirim undangan' }))
    const emailField = screen.getByLabelText(/^Email/)
    expect(emailField).toHaveAttribute('aria-invalid', 'true')
    expect(emailField).toHaveFocus()
    const describedBy = emailField.getAttribute('aria-describedby')!
    expect(document.getElementById(describedBy)).toHaveTextContent('Isi email yang benar.')
    expect(sendInvitationCalls).toHaveLength(0)
  })

  it('error field-level (EMAIL_TAKEN_OTHER_FAMILY) terikat ke field email, bukan alert umum', async () => {
    nextSendInvitationFails = { status: 409, code: 'EMAIL_TAKEN_OTHER_FAMILY', message: 'Email ini sudah dipakai akun lain.' }
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Keluarga & akses' }))
    await user.click(screen.getByRole('button', { name: '＋ Undang orang tua' }))
    await user.type(screen.getByLabelText(/^Email/), 'sari@contoh.id')
    await user.click(screen.getByRole('button', { name: 'Kirim undangan' }))
    const emailField = await screen.findByLabelText(/^Email/)
    await waitFor(() => expect(emailField).toHaveAttribute('aria-invalid', 'true'))
    const describedBy = emailField.getAttribute('aria-describedby')!
    expect(document.getElementById(describedBy)).toHaveTextContent('Email ini sudah dipakai akun lain.')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('kirim undangan sukses menutup form dan menampilkan flash', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Keluarga & akses' }))
    await user.click(screen.getByRole('button', { name: '＋ Undang orang tua' }))
    await user.type(screen.getByLabelText('Email'), 'sari@contoh.id')
    await user.click(screen.getByRole('button', { name: 'Kirim undangan' }))
    await waitFor(() => expect(sendInvitationCalls).toEqual([{ email: 'sari@contoh.id' }]))
    expect(await screen.findByRole('status')).toHaveTextContent('Undangan terkirim ke sari@contoh.id.')
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument()
  })
})

describe('Riwayat cedera — laporkan cedera orang tua', () => {
  it('kirim laporan memanggil POST dengan payload kontrak', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Riwayat cedera' }))
    await user.click(screen.getByRole('button', { name: '＋ Laporkan cedera' }))
    expect(screen.getByLabelText('Tanggal')).toHaveAttribute('max', todayISOWIB())
    await user.type(screen.getByLabelText(/Cedera & bagian tubuh/), 'Pergelangan kaki kanan terkilir')
    await user.type(screen.getByLabelText(/Penanganan/), 'Istirahat 1 minggu')
    await user.click(screen.getByRole('button', { name: 'Kirim ke coach' }))
    await waitFor(() => expect(injuryCalls).toHaveLength(1))
    expect(injuryCalls[0]).toMatchObject({ what: 'Pergelangan kaki kanan terkilir', care: 'Istirahat 1 minggu' })
    expect(await screen.findByText('Pergelangan kaki kanan terkilir')).toBeInTheDocument()
    expect(screen.getByText('MENUNGGU COACH')).toBeInTheDocument()
  })

  it('validasi: jenis cedera wajib diisi', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Riwayat cedera' }))
    await user.click(screen.getByRole('button', { name: '＋ Laporkan cedera' }))
    await user.click(screen.getByRole('button', { name: 'Kirim ke coach' }))
    expect(await screen.findByText('Isi jenis cedera dulu.')).toBeInTheDocument()
    expect(injuryCalls).toHaveLength(0)
  })
})

describe('Dokumen & izin', () => {
  it('dokumen tampil BELUM DIUNGGAH tanpa tombol unggah', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Dokumen & izin' }))
    expect(screen.getAllByText('BELUM DIUNGGAH')).toHaveLength(3)
    expect(screen.queryByRole('button', { name: /[Uu]nggah/ })).not.toBeInTheDocument()
  })

  it('sakelar izin langsung simpan, kembalikan bila gagal', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Dokumen & izin' }))
    const sw = screen.getByRole('switch', { name: 'Foto & video untuk publikasi' })
    expect(sw).toHaveAttribute('aria-checked', 'false')
    await user.click(sw)
    await waitFor(() => expect(sw).toHaveAttribute('aria-checked', 'true'))
    expect(consentCalls).toContainEqual({ kind: 'media', granted: true })

    nextConsentFails = true
    const sw2 = screen.getByRole('switch', { name: 'Dokumentasi internal latihan' })
    expect(sw2).toHaveAttribute('aria-checked', 'true')
    await user.click(sw2)
    await waitFor(() => expect(sw2).toHaveAttribute('aria-checked', 'true'))
  })
})

describe('Galeri — keadaan kosong, tanpa tombol tambah', () => {
  it('menampilkan teks kosong dan "segera tersedia" tanpa tombol tambah foto', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Galeri' }))
    expect(screen.getByText('Belum ada foto.')).toBeInTheDocument()
    expect(screen.getByText('Unggah foto segera tersedia.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Tambah foto/ })).not.toBeInTheDocument()
  })
})

describe('account_holder.is_emergency_contact — badge & urutan kontak darurat (perbaikan integrasi)', () => {
  it('kartu pemilik (FamilyAccess) bertanda "KONTAK DARURAT 1" bila is_emergency_contact true', async () => {
    detailsById.medina.account_holder = { ...detailsById.medina.account_holder, is_emergency_contact: true }
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Keluarga & akses' }))
    const heading = await screen.findByRole('heading', { name: 'Yang bisa memantau Medina' })
    const card = heading.closest('section')!
    expect(within(card).getByText('KONTAK DARURAT 1')).toBeInTheDocument()
  })

  it('tidak ada badge "KONTAK DARURAT 1" bila is_emergency_contact false', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Keluarga & akses' }))
    const heading = await screen.findByRole('heading', { name: 'Yang bisa memantau Medina' })
    const card = heading.closest('section')!
    expect(within(card).queryByText('KONTAK DARURAT 1')).not.toBeInTheDocument()
  })

  it('form tambah kontak TIDAK menawarkan urutan "1" bila akun utama sudah kontak darurat 1', async () => {
    detailsById.medina.account_holder = { ...detailsById.medina.account_holder, is_emergency_contact: true }
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Keluarga & akses' }))
    await user.click(screen.getByRole('button', { name: '＋ Tambah kontak' }))
    const select = screen.getByLabelText('Kontak darurat ke') as HTMLSelectElement
    const values = Array.from(select.options).map((o) => o.value)
    expect(values).toEqual(['', '2'])
  })

  it('form tambah kontak MENAWARKAN urutan "1" & "2" bila akun utama bukan kontak darurat', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Keluarga & akses' }))
    await user.click(screen.getByRole('button', { name: '＋ Tambah kontak' }))
    const select = screen.getByLabelText('Kontak darurat ke') as HTMLSelectElement
    const values = Array.from(select.options).map((o) => o.value)
    expect(values).toEqual(['', '1', '2'])
  })

  it('form tambah kontak TIDAK menawarkan "1" bila KONTAK LAIN (bukan akun utama) sudah urutan 1', async () => {
    detailsById.medina.contacts = [{ id: 'c1', name: 'Nenek Ani', relation: 'Nenek', phone: '0857', can_pickup: true, emergency_order: 1, note: null }]
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Keluarga & akses' }))
    await user.click(screen.getByRole('button', { name: '＋ Tambah kontak' }))
    const select = screen.getByLabelText('Kontak darurat ke') as HTMLSelectElement
    const values = Array.from(select.options).map((o) => o.value)
    expect(values).toEqual(['', '2'])
  })

  it('mengubah kontak yang sudah urutan 1 tetap menawarkan "1" (urutannya sendiri, bukan konflik)', async () => {
    detailsById.medina.contacts = [{ id: 'c1', name: 'Nenek Ani', relation: 'Nenek', phone: '0857', can_pickup: true, emergency_order: 1, note: null }]
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Keluarga & akses' }))
    await user.click(screen.getByRole('button', { name: 'Ubah' }))
    const select = screen.getByLabelText('Kontak darurat ke') as HTMLSelectElement
    const values = Array.from(select.options).map((o) => o.value)
    expect(values).toEqual(['', '1', '2'])
    expect(select.value).toBe('1')
  })

  it('bila urutan 1 DAN 2 sudah dipakai kontak lain, form tambah hanya menawarkan "Bukan kontak darurat"', async () => {
    detailsById.medina.contacts = [
      { id: 'c1', name: 'Nenek Ani', relation: 'Nenek', phone: '0857', can_pickup: true, emergency_order: 1, note: null },
      { id: 'c2', name: 'Kakek Budi', relation: 'Kakek', phone: '0811', can_pickup: true, emergency_order: 2, note: null },
    ]
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Keluarga & akses' }))
    await user.click(screen.getByRole('button', { name: '＋ Tambah kontak' }))
    const select = screen.getByLabelText('Kontak darurat ke') as HTMLSelectElement
    const values = Array.from(select.options).map((o) => o.value)
    expect(values).toEqual([''])
  })

  it('409 CONTACT_ORDER_TAKEN dari server tampil apa adanya', async () => {
    nextContactOrderTaken = true
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Keluarga & akses' }))
    await user.click(screen.getByRole('button', { name: '＋ Tambah kontak' }))
    await user.type(screen.getByLabelText('Nama'), 'Sari Qurani')
    await user.type(screen.getByLabelText('Hubungan'), 'Ibu')
    await user.type(screen.getByLabelText('No. HP'), '081322904471')
    await user.selectOptions(screen.getByLabelText('Kontak darurat ke'), '1')
    await user.click(screen.getByRole('button', { name: 'Simpan kontak' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Urutan kontak darurat ini sudah dipakai.')
  })
})

describe('Format nomor HP — satu bentuk tampilan di seluruh tab Keluarga & akses', () => {
  it('nomor pemilik (FamilyAccess) & kontak darurat tampil dikelompokkan 4-4-sisanya, bukan apa adanya', async () => {
    familyMembers = { ...familyMembers, members: [{ ...familyMembers.members[0], phone: '081211114444' }] }
    detailsById.medina.contacts = [{ id: 'c1', name: 'Sari Qurani', relation: 'Ibu', phone: '081322223333', can_pickup: true, emergency_order: 2, note: null }]
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Keluarga & akses' }))
    expect(screen.getByText('0812 1111 4444')).toBeInTheDocument()
    expect(screen.getByText('0813 2222 3333')).toBeInTheDocument()
    expect(screen.queryByText('081211114444')).not.toBeInTheDocument()
    expect(screen.queryByText('081322223333')).not.toBeInTheDocument()
  })
})

describe('Warna avatar per anak — stabil & berbeda per anak', () => {
  it('kartu anak & pemilih anak memakai warna berbeda untuk Medina dan Rafa', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Profil Medina' })
    const headerBg = getComputedStyle(screen.getByTestId('kid-avatar-header')).backgroundColor
    const medinaChipBg = getComputedStyle(screen.getByTestId('kid-avatar-chip-medina')).backgroundColor
    const rafaChipBg = getComputedStyle(screen.getByTestId('kid-avatar-chip-rafa')).backgroundColor
    // Kartu profil Medina memakai warna yang sama dengan chip Medina di pemilih anak...
    expect(headerBg).toBe(medinaChipBg)
    // ...tapi berbeda dari warna chip Rafa.
    expect(headerBg).not.toBe(rafaChipBg)
  })
})

describe('Status memuat — kerangka (skeleton), bukan hanya teks', () => {
  it('menampilkan kerangka kartu/tab, bukan teks "Memuat…" polos, sebelum data datang', async () => {
    server.use(http.get(`${BASE}/athletes/:id`, async () => new Promise(() => {})))
    renderPage()
    // Tunggu melewati status memuat level halaman (daftar anak sudah resolve,
    // sidebar tampil) — baru dari situ status memuat PROFIL ANAK (detail)
    // yang sedang diuji benar-benar aktif, bukan skeleton transisi awal.
    await screen.findByText('AKUN ORANG TUA')
    expect(screen.queryByText('Memuat…')).not.toBeInTheDocument()
    expect(document.querySelectorAll('.pf-skel').length).toBeGreaterThan(0)
  })
})

describe('GET /family/athletes gagal — tidak boleh diam di kerangka selamanya', () => {
  it('403 FORBIDDEN (akun non-pendaftar, mis. staf/admin) → dialihkan ke /daftar', async () => {
    server.use(
      http.get(`${BASE}/athletes`, () =>
        HttpResponse.json({ error: { code: 'FORBIDDEN', message: 'Akses ditolak', details: [], request_id: 'x' } }, { status: 403 }),
      ),
    )
    renderPage()
    await screen.findByText('HALAMAN DAFTAR')
  })

  it('401 (sesi habis) → dialihkan ke /daftar', async () => {
    server.use(
      http.get(`${BASE}/athletes`, () =>
        HttpResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Sesi berakhir.', details: [], request_id: 'x' } }, { status: 401 }),
      ),
    )
    renderPage()
    await screen.findByText('HALAMAN DAFTAR')
  })

  it('500 (error lain) → status gagal dengan pesan server & tombol "Coba lagi" yang memuat ulang', async () => {
    let attempt = 0
    server.use(
      http.get(`${BASE}/athletes`, () => {
        attempt += 1
        if (attempt === 1) {
          return HttpResponse.json({ error: { code: 'SERVER_ERROR', message: 'Server lagi bermasalah.', details: [], request_id: 'x' } }, { status: 500 })
        }
        return HttpResponse.json({ data: athletesList, message: 'OK' })
      }),
    )
    const user = userEvent.setup()
    renderPage()
    expect(await screen.findByText('Server lagi bermasalah.')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Gagal memuat')
    expect(screen.queryByText('HALAMAN DAFTAR')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Coba lagi' }))
    await screen.findByRole('heading', { name: 'Profil Medina' })
  })

  it('"Coba lagi" langsung berganti kerangka (tidak bisa diklik ganda selama memuat ulang)', async () => {
    let attempt = 0
    let release: () => void = () => {}
    const held = new Promise<void>((r) => {
      release = r
    })
    server.use(
      http.get(`${BASE}/athletes`, async () => {
        attempt += 1
        if (attempt === 1) {
          return HttpResponse.json({ error: { code: 'SERVER_ERROR', message: 'Server lagi bermasalah.', details: [], request_id: 'x' } }, { status: 500 })
        }
        await held
        return HttpResponse.json({ data: athletesList, message: 'OK' })
      }),
    )
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Server lagi bermasalah.')
    await user.click(screen.getByRole('button', { name: 'Coba lagi' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Coba lagi' })).not.toBeInTheDocument())
    expect(attempt).toBe(2)
    release()
    await screen.findByRole('heading', { name: 'Profil Medina' })
  })
})

describe('GET /family/athletes/:id gagal — ?anak= basi atau error lain', () => {
  it('404 ATHLETE_NOT_FOUND (?anak= anak yang sudah dihapus/bukan milik akun) → jatuh ke anak pertama', async () => {
    renderPage('/profil-anak?anak=anak-yang-tidak-ada')
    await screen.findByRole('heading', { name: 'Profil Medina' })
  })

  it('500 (error lain pada detail anak) → status gagal dengan tombol "Coba lagi"', async () => {
    let attempt = 0
    server.use(
      http.get(`${BASE}/athletes/:id`, ({ params }) => {
        attempt += 1
        if (attempt === 1) {
          return HttpResponse.json({ error: { code: 'SERVER_ERROR', message: 'Profil anak gagal dimuat.', details: [], request_id: 'x' } }, { status: 500 })
        }
        const d = detailsById[String(params.id)]
        return HttpResponse.json({ data: d, message: 'OK' })
      }),
    )
    const user = userEvent.setup()
    renderPage()
    expect(await screen.findByText('Profil anak gagal dimuat.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Coba lagi' }))
    await screen.findByRole('heading', { name: 'Profil Medina' })
  })
})

function mockDrawerMode() {
  window.matchMedia = ((query: string) => ({
    matches: query === '(max-width: 1023px)',
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

describe('Laci (≤1023px) — fokus modal (APG), jebakan Tab, Escape, kunci gulir', () => {
  it('membuka laci memindahkan fokus ke elemen pertama di panel (logo ALLSTAR)', async () => {
    mockDrawerMode()
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Profil Medina' })
    await user.click(screen.getByRole('button', { name: 'Buka menu' }))
    const dialog = screen.getByRole('dialog', { name: 'Menu navigasi' })
    await waitFor(() => expect(within(dialog).getByRole('link', { name: /ALLSTAR/i })).toHaveFocus())
  })

  it('Tab dari elemen terakhir melingkar ke elemen pertama (jebakan fokus)', async () => {
    mockDrawerMode()
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Profil Medina' })
    await user.click(screen.getByRole('button', { name: 'Buka menu' }))
    const dialog = screen.getByRole('dialog', { name: 'Menu navigasi' })
    const focusables = within(dialog).getAllByRole('link')
    const last = focusables[focusables.length - 1]
    last.focus()
    await user.tab()
    expect(focusables[0]).toHaveFocus()
  })

  it('Shift+Tab dari elemen pertama melingkar ke elemen terakhir', async () => {
    mockDrawerMode()
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Profil Medina' })
    await user.click(screen.getByRole('button', { name: 'Buka menu' }))
    const dialog = screen.getByRole('dialog', { name: 'Menu navigasi' })
    const focusables = within(dialog).getAllByRole('link')
    focusables[0].focus()
    await user.tab({ shift: true })
    expect(focusables[focusables.length - 1]).toHaveFocus()
  })

  it('Escape menutup laci dan mengembalikan fokus ke tombol "☰ Menu"', async () => {
    mockDrawerMode()
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Profil Medina' })
    const toggle = screen.getByRole('button', { name: 'Buka menu' })
    await user.click(toggle)
    expect(screen.getByRole('dialog', { name: 'Menu navigasi' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Menu navigasi' })).not.toBeInTheDocument()
    expect(toggle).toHaveFocus()
  })

  it('gulir body terkunci (overflow:hidden) selama laci terbuka, lepas saat ditutup', async () => {
    mockDrawerMode()
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Profil Medina' })
    expect(document.body.style.overflow).not.toBe('hidden')
    await user.click(screen.getByRole('button', { name: 'Buka menu' }))
    expect(document.body.style.overflow).toBe('hidden')
    await user.keyboard('{Escape}')
    expect(document.body.style.overflow).not.toBe('hidden')
  })
})

describe('Tab bagian profil — roving tabindex & navigasi panah (APG)', () => {
  it('hanya tab aktif yang tabIndex=0; yang lain -1', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Profil Medina' })
    const tabs = screen.getAllByRole('tab')
    tabs.forEach((t) => {
      expect(t).toHaveAttribute('tabindex', t.getAttribute('aria-selected') === 'true' ? '0' : '-1')
    })
  })

  it('ArrowRight memindah fokus KE tab berikutnya DAN langsung mengaktifkannya (aktivasi otomatis)', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Profil Medina' })
    const umum = screen.getByRole('tab', { name: 'Informasi umum' })
    umum.focus()
    await user.keyboard('{ArrowRight}')
    const sekolah = screen.getByRole('tab', { name: 'Sekolah' })
    expect(sekolah).toHaveFocus()
    expect(sekolah).toHaveAttribute('aria-selected', 'true')
    expect(umum).toHaveAttribute('aria-selected', 'false')
  })

  it('ArrowLeft dari tab pertama menggulung ke tab terakhir (Galeri)', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Profil Medina' })
    screen.getByRole('tab', { name: 'Informasi umum' }).focus()
    await user.keyboard('{ArrowLeft}')
    const galeri = screen.getByRole('tab', { name: 'Galeri' })
    expect(galeri).toHaveFocus()
    expect(galeri).toHaveAttribute('aria-selected', 'true')
  })

  it('End memindah & mengaktifkan tab terakhir; Home kembali ke tab pertama', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Profil Medina' })
    screen.getByRole('tab', { name: 'Informasi umum' }).focus()
    await user.keyboard('{End}')
    expect(screen.getByRole('tab', { name: 'Galeri' })).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{Home}')
    expect(screen.getByRole('tab', { name: 'Informasi umum' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Informasi umum' })).toHaveFocus()
  })
})
