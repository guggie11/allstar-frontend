import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { pageMeta } from '@/shared/api/pagination'
import { UsersPage } from '@/pages/users'

// The backend's PaginatedResponse (schemas/common.py) is FLAT:
// { data, total, page, per_page } — there is no `meta`. The Users page used
// to read `data.meta.total_pages`, so with 17 users only the first 10 were
// ever reachable and no pager was rendered.
const mkUser = (i: number) => ({
  id: `u${i}`, name: `User ${i}`, email: `u${i}@example.com`, status: 'active',
  roles: [], last_login_at: null, created_at: '2026-12-20T00:00:00Z', avatar_url: null,
})

const calls: Array<{ page?: number; per_page?: number }> = []
vi.mock('@/features/users/queries', () => ({
  useUsers: (f: { page?: number; per_page?: number }) => {
    calls.push(f)
    const page = f.page ?? 1
    const all = Array.from({ length: 17 }, (_, i) => mkUser(i + 1))
    const slice = all.slice((page - 1) * 10, page * 10)
    return { data: { data: slice, total: 17, page, per_page: 10, message: 'OK' }, isLoading: false }
  },
  useDeleteUser: () => ({ mutate: vi.fn(), isPending: false }),
  useCreateUser: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
  useUpdateUser: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
  useAssignRoles: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
  useRolesForSelect: () => ({ data: [], isLoading: false }),
  useUpdateUserStatus: () => ({ mutate: vi.fn(), isPending: false }),
  useBulkRoles: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useBulkStatus: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useImportUsers: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))
vi.mock('@/features/roles/queries', () => ({ useRoles: () => ({ data: { data: [], total: 0, page: 1, per_page: 100 } }) }))

beforeEach(() => { calls.length = 0 })

describe('pageMeta', () => {
  it('reads the flat backend shape', () => {
    expect(pageMeta({ data: [], total: 17, page: 1, per_page: 10 })).toEqual({ page: 1, per_page: 10, total: 17, total_pages: 2 })
  })
  it('still reads a legacy meta shape', () => {
    expect(pageMeta({ data: [], meta: { page: 2, per_page: 10, total: 25, total_pages: 3 } })).toEqual({ page: 2, per_page: 10, total: 25, total_pages: 3 })
  })
  it('returns undefined without data', () => {
    expect(pageMeta(undefined)).toBeUndefined()
  })
})

describe('Users page pagination', () => {
  it('shows a pager for 17 users and reaches page 2', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter><UsersPage /></MemoryRouter>
      </QueryClientProvider>,
    )
    expect(screen.getByText('User 1')).toBeInTheDocument()
    expect(screen.queryByText('User 11')).not.toBeInTheDocument()
    expect(screen.getByText(/Page 1 of 2/)).toBeInTheDocument()
    expect(screen.getByText(/17 total/)).toBeInTheDocument()

    const buttons = screen.getAllByRole('button')
    const next = buttons.find((b) => b.querySelector('svg.lucide-chevron-right'))!
    await userEvent.click(next)
    expect(calls.at(-1)?.page).toBe(2)
    expect(await screen.findByText('User 17')).toBeInTheDocument()
    expect(screen.getByText(/Page 2 of 2/)).toBeInTheDocument()
  })
})
