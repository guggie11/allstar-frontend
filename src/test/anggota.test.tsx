import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { useAuthStore } from '@/features/auth/store'
import { AnggotaPage } from '@/pages/anggota'
import type { MemberDetail, MemberListItem, MemberSummary } from '@/features/members/queries'

const ROOTS = ['http://localhost:8000/api/v1', 'http://localhost/api/v1']

const member = (over: Partial<MemberListItem> = {}): MemberListItem => ({
  id: 'm1',
  member_no: 'AS-26001',
  name: 'Kirana Dewi',
  age: 9,
  parent_name: 'Budi Dewi',
  level: { id: 'swift', name: 'Swift' },
  program: { id: 'we', name: 'Reguler Weekend' },
  coach: { id: 'c1', name: 'Coach Dani' },
  status: 'active',
  since: 'Jul 2026',
  ...over,
})

const members: MemberListItem[] = [
  member(),
  member({ id: 'm2', name: 'Laras Wening', status: 'cuti', coach: null }),
]

const detail = (m: MemberListItem): MemberDetail => ({
  ...m,
  phone: '0812-xxxx-1200',
  family: { parent_name: m.parent_name, phone: '0812-xxxx-1200', siblings: [], accounts_note: 'Ayah & ibu, 2 akun aktif' },
  events: [{ id: 'e1', kind: 'status', from_value: null, to_value: 'active', reason: null, by_user_name: 'Admin · Rina', at: '3 Des' }],
})

const summary: MemberSummary = {
  total: 2,
  active: 1,
  cuti: 1,
  nonaktif: 0,
  new_this_month: 0,
  assessment_done: 1,
  assessment_total: 2,
  by_level: [{ level_id: 'swift', level_name: 'Swift', capacity: 20, active: 1, cuti: 1 }],
  by_program: [{ program_id: 'we', program_name: 'Reguler Weekend', active: 1 }],
  issues: { no_level: 0, no_program: 0, over_capacity: 0, cuti: 1 },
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
  server.use(
    ...ROOTS.flatMap((root) => [
      http.get(`${root}/training/class-levels`, () => HttpResponse.json({ data: [], message: 'ok' })),
      http.get(`${root}/training/programs`, () => HttpResponse.json({ data: [], message: 'ok' })),
      http.get(`${root}/training/coaches`, () => HttpResponse.json({ data: [], message: 'ok' })),
      http.get(`${root}/members/summary`, () => HttpResponse.json({ data: summary, message: 'ok' })),
      http.get(`${root}/members`, () =>
        HttpResponse.json({ data: { items: members, total: members.length, page: 1, page_size: 12 }, message: 'ok' }),
      ),
      http.get(`${root}/members/:id`, ({ params }) => {
        const m = members.find((x) => x.id === params.id) ?? members[0]
        return HttpResponse.json({ data: detail(m), message: 'ok' })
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

  it('opens the detail panel for the first row and shows the history tab', async () => {
    login(['members.read', 'members.update'])
    renderPage()
    await screen.findByText('Kirana Dewi')
    await userEvent.click(await screen.findByRole('tab', { name: 'Riwayat' }))
    expect(await screen.findByText(/status: — → active/)).toBeInTheDocument()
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

  it('hides mutation controls from a read-only user', async () => {
    login(['members.read'])
    renderPage()
    await screen.findByText('Kirana Dewi')
    await userEvent.click(await screen.findByRole('tab', { name: 'Status' }))
    expect(screen.queryByRole('button', { name: /Ajukan cuti|Nonaktifkan anggota|Aktifkan kembali/ })).toBeNull()
  })
})
