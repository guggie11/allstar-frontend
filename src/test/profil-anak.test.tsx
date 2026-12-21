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

  server.use(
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
    expect(screen.getByRole('heading', { name: 'Akun utama' })).toBeInTheDocument()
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

describe('Keluarga & akses — akun utama & kontak darurat', () => {
  it('akun utama tampil baca-saja dari account_holder', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Keluarga & akses' }))
    const card = screen.getByRole('heading', { name: 'Akun utama' }).closest('section')!
    expect(within(card).getByText('Hendra Qurani')).toBeInTheDocument()
    expect(within(card).getByText('Ayah')).toBeInTheDocument()
    expect(within(card).getByText(/hendra@contoh.id/)).toBeInTheDocument()
    expect(within(card).getByText('AKUN UTAMA')).toBeInTheDocument()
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
  it('akun utama bertanda "KONTAK DARURAT 1" bila is_emergency_contact true', async () => {
    detailsById.medina.account_holder = { ...detailsById.medina.account_holder, is_emergency_contact: true }
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Keluarga & akses' }))
    const card = screen.getByRole('heading', { name: 'Akun utama' }).closest('section')!
    expect(within(card).getByText('KONTAK DARURAT 1')).toBeInTheDocument()
  })

  it('tidak ada badge "KONTAK DARURAT 1" bila is_emergency_contact false', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Keluarga & akses' }))
    const card = screen.getByRole('heading', { name: 'Akun utama' }).closest('section')!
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
  it('nomor akun utama & kontak darurat tampil dikelompokkan 4-4-sisanya, bukan apa adanya', async () => {
    detailsById.medina.account_holder = { ...detailsById.medina.account_holder, phone: '081211114444' }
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
