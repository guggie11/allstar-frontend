import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { useAuthStore } from '@/features/auth/store'
import { AnggotaPage } from '@/pages/anggota'
import { currentMonthShort } from '@/features/members/model'
import type { MemberDetail, MemberListItem, MemberSummary } from '@/features/members/queries'

const ROOTS = ['http://localhost:8000/api/v1', 'http://localhost/api/v1']

const member = (over: Partial<MemberListItem> = {}): MemberListItem => ({
  id: 'm1',
  reg_no: 'REG-2026-00001',
  name: 'Kirana Dewi',
  age: 9,
  sex: 'P',
  is_self: false,
  parent_name: 'Budi Dewi',
  phone: '0812-xxxx-1200',
  level: { id: 'swift', name: 'Swift', alias: null },
  program: { id: 'we', name: 'Reguler Weekend' },
  coach: { id: 'c1', name: 'Coach Dani' },
  status: 'active',
  since: '2026-07-01T00:00:00Z',
  attendance_pct: null,
  invoice_status: 'none',
  ...over,
})

const members: MemberListItem[] = [
  member(),
  member({ id: 'm2', name: 'Laras Wening', status: 'cuti', coach: null }),
]

const detail = (m: MemberListItem): MemberDetail => ({
  id: m.id,
  reg_no: m.reg_no,
  name: m.name,
  birth_date: '2017-05-01',
  age: m.age,
  sex: m.sex,
  is_self: m.is_self,
  status: m.status,
  level: m.level,
  program: m.program,
  coach: m.coach,
  coach_options: m.level ? [{ id: 'c1', name: 'Coach Dani' }] : [],
  parent_name: m.parent_name,
  phone: m.phone,
  family_accounts: [{ user_id: 'u-parent', name: m.parent_name ?? 'Orang tua', relation: 'Ayah', phone: '0812-xxxx-1200', is_owner: true }],
  since: m.since,
  cuti_note: m.status === 'cuti' ? 'Cedera lutut' : null,
  nonaktif_reason: null,
  attendance_pct: m.attendance_pct,
  invoice_status: m.invoice_status,
  history: [{ id: 'e1', kind: 'status', from_value: null, to_value: 'active', from_label: null, to_label: 'Aktif', reason: null, by_user_name: 'Admin · Rina', at: '2026-12-03T06:42:42Z' }],
})

const summary: MemberSummary = {
  active: 1,
  cuti: 1,
  nonaktif: 0,
  total: 2,
  new_this_month: 0,
  per_level: [
    { id: 'swift', name: 'Swift', alias: null, capacity: 20, member_count: 1 },
    { id: 'full', name: 'Canopus 1', alias: null, capacity: 2, member_count: 2 },
    { id: 'over', name: 'Canopus 2', alias: null, capacity: 2, member_count: 3 },
  ],
  per_program: [{ id: 'we', name: 'Reguler Weekend', member_count: 1 }],
  issues: [
    { kind: 'no_level', label: 'Anggota tanpa level', count: 0 },
    { kind: 'no_program', label: 'Anggota tanpa program', count: 0 },
    { kind: 'over_capacity', label: '0 level melebihi kapasitas', count: 0 },
    { kind: 'cuti', label: 'Sedang cuti', count: 1 },
  ],
  needs_action_members: 1,
}

function login(permissions: string[]) {
  useAuthStore.setState({
    user: { id: 'u', name: 'U', email: 'u@x', status: 'active', roles: [], permissions } as never,
    isAuthenticated: true,
  })
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/anggota']}>
        <AnggotaPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  members[0].status = 'active'
  members[1].status = 'cuti'
  members[0].attendance_pct = null
  members[1].attendance_pct = null
  members[0].invoice_status = 'none'
  members[1].invoice_status = 'none'
  server.use(
    ...ROOTS.flatMap((root) => [
      http.get(`${root}/training/class-levels`, () => HttpResponse.json({ data: [], message: 'ok' })),
      http.get(`${root}/training/programs`, () => HttpResponse.json({ data: [], message: 'ok' })),
      http.get(`${root}/training/coaches`, () => HttpResponse.json({ data: [], message: 'ok' })),
      http.get(`${root}/members/summary`, () => HttpResponse.json({ data: summary, message: 'ok' })),
      http.get(`${root}/members`, ({ request }) => {
        const url = new URL(request.url)
        const issue = url.searchParams.get('issue')
        const status = url.searchParams.get('status')
        let filtered = members
        if (issue === 'any') filtered = members.filter((m) => !m.level || !m.program || m.status === 'cuti')
        else if (issue === 'no_level') filtered = members.filter((m) => !m.level)
        else if (issue === 'no_program') filtered = members.filter((m) => !m.program)
        else if (issue === 'over_capacity') filtered = []
        else if (issue === 'cuti') filtered = members.filter((m) => m.status === 'cuti')
        else if (status) filtered = members.filter((m) => m.status === status)
        return HttpResponse.json({ data: { items: filtered, total: filtered.length, page: 1, page_size: 20 }, message: 'ok' })
      }),
      http.get(`${root}/members/:id`, ({ params }) => {
        const m = members.find((x) => x.id === params.id) ?? members[0]
        return HttpResponse.json({ data: detail(m), message: 'ok' })
      }),
      http.post(`${root}/members/:id/status`, async ({ params, request }) => {
        const body = (await request.json()) as { status: MemberListItem['status'] }
        const m = members.find((x) => x.id === params.id)
        if (m) m.status = body.status
        return HttpResponse.json({ data: detail(members.find((x) => x.id === params.id)!), message: 'ok' })
      }),
    ]),
  )
})

describe('AnggotaPage', () => {
  it('shows the KPI strip and member list', async () => {
    login(['members.read', 'members.update'])
    renderPage()
    expect(await screen.findByText('Kirana Dewi')).toBeInTheDocument()
    expect(screen.getByText('Laras Wening')).toBeInTheDocument()
    expect(screen.getByText('Anggota aktif')).toBeInTheDocument()
  })

  it('table columns match the design exactly: no separate Coach column, HADIR/IURAN/ASESMEN added (design L160-161)', async () => {
    login(['members.read', 'members.update'])
    renderPage()
    await screen.findByText('Kirana Dewi')
    const headers = screen.getAllByRole('columnheader').map((h) => h.textContent)
    expect(headers).toEqual(['ANGGOTA · ORANG TUA', 'LEVEL · PROGRAM', 'HADIR', `IURAN ${currentMonthShort()}`, 'ASESMEN', 'STATUS'])
    expect(screen.queryByRole('columnheader', { name: 'COACH' })).toBeNull()
    // Coach still shown, just folded into the LEVEL · PROGRAM meta line.
    expect(screen.getByText(/Reguler Weekend · Coach Dani/)).toBeInTheDocument()
    // The not-built-yet column (Asesmen) renders "—" with an accessible
    // label, not a blank/dead cell; Hadir is now real (kontrak
    // anggota-hadir.md) and both seeded members have no attendance_pct yet,
    // so it also reads "—" but with a per-member label. Iuran is now real
    // too (kontrak kelola-iuran.md): "none" invoice_status reads "—".
    expect(screen.getAllByLabelText(/^Hadir: .* —$/).length).toBeGreaterThan(0)
    expect(screen.getAllByLabelText(/^Iuran .*: —$/).length).toBeGreaterThan(0)
    expect(screen.getAllByLabelText('Asesmen ulang: belum tersedia').length).toBeGreaterThan(0)
  })

  it('IURAN chip: LUNAS/BELUM/TERLAMBAT/DIBEKUKAN colours match the design', async () => {
    login(['members.read', 'members.update'])
    members[0].invoice_status = 'lunas'
    members[1].invoice_status = 'dibekukan'
    renderPage()
    await screen.findByText('Kirana Dewi')
    expect(screen.getByText('LUNAS')).toHaveStyle({ color: '#1f7d52' })
    expect(screen.getByText('DIBEKUKAN')).toHaveStyle({ color: '#4a4c4e' })
  })

  it('Hadir column: NN%, red when below 80%, dark otherwise, "—" for nonaktif/null', async () => {
    login(['members.read', 'members.update'])
    members[0].attendance_pct = 72 // < 80 -> red
    members[1].attendance_pct = 90 // >= 80, but cuti is not nonaktif -> still shown
    renderPage()
    await screen.findByText('Kirana Dewi')
    const low = screen.getByLabelText('Hadir Kirana Dewi: 72%')
    expect(low).toHaveClass('am-col--att-low')
    const ok = screen.getByLabelText('Hadir Laras Wening: 90%')
    expect(ok).not.toHaveClass('am-col--att-low')
  })

  it('Hadir column shows "—" for nonaktif members even with a computed value', async () => {
    login(['members.read', 'members.update'])
    members[0].status = 'nonaktif'
    members[0].attendance_pct = 95
    renderPage()
    await screen.findByText('Kirana Dewi')
    expect(screen.getByLabelText('Hadir: Kirana Dewi —')).toBeInTheDocument()
  })

  it('detail panel shows "Kehadiran" as NN% (3 bulan), red when below 80%', async () => {
    login(['members.read', 'members.update'])
    members[0].attendance_pct = 65
    renderPage()
    await screen.findByText('Kirana Dewi')
    const value = await screen.findByText('65% (3 bulan)')
    expect(value).toHaveClass('am-note--low')
  })

  it('detail panel shows "—" for Kehadiran when nonaktif', async () => {
    login(['members.read', 'members.update'])
    members[0].status = 'nonaktif'
    members[0].attendance_pct = 95
    renderPage()
    await screen.findByText('Kirana Dewi')
    const dt = await screen.findByText('Kehadiran')
    expect(dt.nextElementSibling).toHaveTextContent('—')
  })

  it('opens the detail panel for the first row and shows the history tab', async () => {
    login(['members.read', 'members.update'])
    renderPage()
    await screen.findByText('Kirana Dewi')
    await userEvent.click(await screen.findByRole('tab', { name: 'Riwayat' }))
    expect(await screen.findByText(/Status: — → Aktif/)).toBeInTheDocument()
    expect(screen.getByText('Pesan & riwayat pesan belum tersedia.')).toBeInTheDocument()
  })

  it('requires a reason before ajukan cuti', async () => {
    login(['members.read', 'members.update'])
    renderPage()
    await screen.findByText('Kirana Dewi')
    await userEvent.click(await screen.findByRole('tab', { name: 'Status' }))
    await userEvent.click(screen.getByRole('button', { name: 'Ajukan cuti' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/alasan cuti wajib/i)
  })

  it('reason input gets aria-invalid/describedby and focus on a reason error (FE review M2)', async () => {
    login(['members.read', 'members.update'])
    renderPage()
    await screen.findByText('Kirana Dewi')
    await userEvent.click(await screen.findByRole('tab', { name: 'Status' }))
    const input = screen.getByPlaceholderText('mis. cedera lutut')
    await userEvent.click(screen.getByRole('button', { name: 'Ajukan cuti' }))
    const err = await screen.findByRole('alert')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAttribute('aria-describedby', err.id)
    expect(input).toHaveFocus()
  })

  it('hides mutation controls from a read-only user', async () => {
    login(['members.read'])
    renderPage()
    await screen.findByText('Kirana Dewi')
    await userEvent.click(await screen.findByRole('tab', { name: 'Status' }))
    expect(screen.queryByRole('button', { name: /Ajukan cuti|Nonaktifkan anggota|Aktifkan kembali/ })).toBeNull()
  })

  it('read-only user (members.read only) sees no checkboxes or bulk bar (FE review B1)', async () => {
    login(['members.read'])
    renderPage()
    await screen.findByText('Kirana Dewi')
    expect(screen.queryByRole('checkbox', { name: /Pilih/i })).toBeNull()
    expect(screen.queryByText(/dipilih$/)).toBeNull()
    expect(screen.queryByText('Pindahkan program')).toBeNull()
  })

  it('members.update user sees checkboxes and the bulk bar after picking rows (FE review B1)', async () => {
    login(['members.read', 'members.update'])
    renderPage()
    await screen.findByText('Kirana Dewi')
    const checkbox = screen.getByRole('checkbox', { name: 'Pilih Kirana Dewi' })
    expect(checkbox).toBeInTheDocument()
    await userEvent.click(checkbox)
    expect(await screen.findByText('1 dipilih')).toBeInTheDocument()
    expect(screen.getByText('Pindahkan program')).toBeInTheDocument()
  })

  it('cuti note no longer mentions a time limit (owner decision: no cuti_months)', async () => {
    login(['members.read', 'members.update'])
    renderPage()
    await screen.findByText('Kirana Dewi')
    await userEvent.click(await screen.findByRole('tab', { name: 'Status' }))
    expect(screen.getByText(/cuti tanpa batas waktu/i)).toBeInTheDocument()
    expect(screen.queryByText(/otomatis setelah cuti selesai/i)).toBeNull()
  })

  it('cuti note says the seat is released, not kept (owner decision: cuti releases the seat)', async () => {
    login(['members.read', 'members.update'])
    renderPage()
    await screen.findByText('Kirana Dewi')
    await userEvent.click(await screen.findByRole('tab', { name: 'Status' }))
    expect(screen.getByText(/kursinya di kelas dilepas/i)).toBeInTheDocument()
    expect(screen.getByText(/kembali ke levelnya bila masih ada kursi/i)).toBeInTheDocument()
    // Must not claim the old (now-wrong) behaviour: seat kept during cuti.
    expect(screen.queryByText(/tempat di kelas tetap disimpan/i)).toBeNull()
  })

  it('"Perlu tindakan" combined view (issue=any) shows the union of all 4 issue kinds', async () => {
    login(['members.read', 'members.update'])
    renderPage()
    await screen.findByText('Kirana Dewi')
    await userEvent.click(screen.getByRole('tab', { name: 'Perlu tindakan' }))
    // Combined (no specific kind picked yet): only Laras Wening (cuti) matches.
    expect(await screen.findByText('Laras Wening')).toBeInTheDocument()
    expect(screen.queryByText('Kirana Dewi')).toBeNull()
    expect(screen.getByText(/Semua jenis perlu tindakan \(gabungan\)/i)).toBeInTheDocument()
  })

  it('picking one issue kind uses GET /members?issue=<kind> (ee9847b), not a client filter', async () => {
    login(['members.read', 'members.update'])
    renderPage()
    await screen.findByText('Kirana Dewi')
    await userEvent.click(screen.getByRole('tab', { name: 'Perlu tindakan' }))
    await screen.findByText('Laras Wening')
    const picker = screen.getByRole('group', { name: 'Jenis perlu tindakan' })
    await userEvent.click(within(picker).getByRole('button', { name: /Sedang cuti/ }))
    expect((await screen.findAllByText('Laras Wening')).length).toBeGreaterThan(0)
    expect(screen.queryByText('Kirana Dewi')).toBeNull()
    // Table heading reflects the picked kind, not the combined view.
    expect(screen.queryByText(/Semua jenis perlu tindakan/i)).toBeNull()
  })

  it('over_capacity table heading is member-perspective, not the level-count summary label (c13e588)', async () => {
    login(['members.read', 'members.update'])
    renderPage()
    await screen.findByText('Kirana Dewi')
    await userEvent.click(screen.getByRole('tab', { name: 'Perlu tindakan' }))
    await screen.findByText('Laras Wening')
    const picker = screen.getByRole('group', { name: 'Jenis perlu tindakan' })
    await userEvent.click(within(picker).getByRole('button', { name: /level melebihi kapasitas/i }))
    expect(await screen.findByText(/Anggota di level yang melebihi kapasitas/)).toBeInTheDocument()
  })

  it('status pane resets to the new current status after a successful save', async () => {
    login(['members.read', 'members.update'])
    renderPage()
    await screen.findByText('Kirana Dewi')
    await userEvent.click(await screen.findByRole('tab', { name: 'Status' }))
    await userEvent.type(screen.getByPlaceholderText('mis. cedera lutut'), 'Cedera lutut')
    await userEvent.click(screen.getByRole('button', { name: 'Ajukan cuti' }))

    // Success flash shown.
    expect(await screen.findByRole('status')).toHaveTextContent(/cuti\. iuran tidak ditagih/i)
    // Pane must follow the new current status (cuti), not keep showing the
    // just-applied transition: "Ajukan cuti" disappears, "Aktif" becomes the
    // selected radio and "Aktifkan kembali" the button — not stale state.
    expect(screen.queryByRole('button', { name: 'Ajukan cuti' })).toBeNull()
    expect(await screen.findByRole('button', { name: 'Aktifkan kembali' })).toBeInTheDocument()
    const radio = screen.getByRole('radio', { name: 'Aktif' })
    expect(radio).toHaveAttribute('aria-checked', 'true')
    // The reason field from the previous transition must not linger either.
    expect(screen.queryByDisplayValue('Cedera lutut')).toBeNull()
  })

  it('history renders backend-resolved from_label/to_label, not raw ids (bdceeac)', async () => {
    server.use(
      ...ROOTS.flatMap((root) => [
        http.get(`${root}/members/m1`, () => {
          const m = members.find((x) => x.id === 'm1')!
          return HttpResponse.json({
            data: {
              ...detail(m),
              history: [
                {
                  id: 'e9',
                  kind: 'level',
                  from_value: 'uuid-canopus-1',
                  to_value: 'uuid-sirius',
                  from_label: 'Canopus 1',
                  to_label: 'Sirius',
                  reason: 'hasil asesmen ulang',
                  by_user_name: 'Admin · Rina',
                  at: '2026-12-03T06:42:42Z',
                },
              ],
            },
            message: 'ok',
          })
        }),
      ]),
    )
    login(['members.read', 'members.update'])
    renderPage()
    await screen.findByText('Kirana Dewi')
    await userEvent.click(await screen.findByRole('tab', { name: 'Riwayat' }))
    expect(await screen.findByText(/Level: Canopus 1 → Sirius \(hasil asesmen ulang\)/)).toBeInTheDocument()
    // Must not leak the raw uuid values anywhere.
    expect(screen.queryByText(/uuid-canopus-1|uuid-sirius/)).toBeNull()
  })

  it('"Ekspor Excel" is removed for Tahap 1 (owner round 2: it was a dead button)', async () => {
    login(['members.read', 'members.update'])
    renderPage()
    await screen.findByText('Kirana Dewi')
    expect(screen.queryByRole('button', { name: /Ekspor Excel/i })).toBeNull()
  })

  it('per-level fill colour: exactly full is normal, only strictly over capacity is red', async () => {
    login(['members.read', 'members.update'])
    renderPage()
    await screen.findByText('Kirana Dewi')
    const full = await screen.findByText('2 / 2') // Canopus 1: capacity 2, member_count 2
    const over = await screen.findByText('3 / 2') // Canopus 2: capacity 2, member_count 3
    expect(full).toHaveStyle({ color: '#4a4c4e' })
    expect(over).toHaveStyle({ color: '#c0402a' })
  })
})
