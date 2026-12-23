import { describe, it, expect, vi, afterEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { apiClient } from '@/shared/api/client'
import { useBulkMoveProgram, useChangeMemberStatus, useMoveMember } from '@/features/members/queries'

// FE review M1: moving/changing status/bulk-moving a member changes a
// level's isi kelas (member_count), shown on Kelola pelatihan (['training']
// query key) -- mutations must invalidate that too, not just ['members']
// (same pattern as features/coaches/queries.ts useInvalidate).

function makeWrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const spy = vi.spyOn(qc, 'invalidateQueries')
  function wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  }
  return { wrapper, spy }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('member mutations invalidate both members and training', () => {
  it('useMoveMember invalidates ["members"] and ["training"]', async () => {
    vi.spyOn(apiClient, 'patch').mockResolvedValue({ data: { data: {}, message: 'OK' } } as never)
    const { wrapper, spy } = makeWrapper()
    const { result } = renderHook(() => useMoveMember(), { wrapper })
    result.current.mutate({ id: 'm1', level_id: 'swift' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    const keys = spy.mock.calls.map((c) => (c[0] as { queryKey: unknown[] }).queryKey)
    expect(keys).toContainEqual(['members'])
    expect(keys).toContainEqual(['training'])
  })

  it('useChangeMemberStatus invalidates ["members"] and ["training"]', async () => {
    vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { data: {}, message: 'OK' } } as never)
    const { wrapper, spy } = makeWrapper()
    const { result } = renderHook(() => useChangeMemberStatus(), { wrapper })
    result.current.mutate({ id: 'm1', status: 'cuti', reason: 'Cedera lutut' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    const keys = spy.mock.calls.map((c) => (c[0] as { queryKey: unknown[] }).queryKey)
    expect(keys).toContainEqual(['members'])
    expect(keys).toContainEqual(['training'])
  })

  it('useBulkMoveProgram invalidates ["members"] and ["training"]', async () => {
    vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { data: { moved: 1, skipped: [] }, message: 'OK' } } as never)
    const { wrapper, spy } = makeWrapper()
    const { result } = renderHook(() => useBulkMoveProgram(), { wrapper })
    result.current.mutate({ athlete_ids: ['m1'], program_id: 'weekday' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    const keys = spy.mock.calls.map((c) => (c[0] as { queryKey: unknown[] }).queryKey)
    expect(keys).toContainEqual(['members'])
    expect(keys).toContainEqual(['training'])
  })
})
