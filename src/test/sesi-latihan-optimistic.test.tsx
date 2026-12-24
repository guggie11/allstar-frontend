import { describe, it, expect, vi, afterEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { apiClient } from '@/shared/api/client'
import { useCheckIn, useScoreUpsert, type SessionDetail } from '@/features/sessions/queries'

// FE review (B1): check-in/undo/izin/score upsert must update the cached
// session detail optimistically in onMutate (so the UI changes before the
// server responds), and roll back to the pre-mutation snapshot on error.

function baseDetail(): SessionDetail {
  return {
    id: 's1',
    date: '2026-12-19',
    start_time: '10:00:00',
    end_time: '12:00:00',
    venue_name: 'Lucky Square Lt. 5',
    program_name: 'Reguler Weekend',
    class_level_name: 'Swift',
    class_level_id: 'swift',
    program_id: 'p1',
    status: 'berlangsung',
    has_materials: true,
    note: '',
    incident: false,
    incident_note: '',
    sent_at: null,
    sent_by_name: null,
    editable_until: null,
    is_locked: false,
    can_send: false,
    missing: [],
    cancel_reason: null,
    is_assigned: true,
    can_manage: false,
    my_coach_checked_in: false,
    summary: { belum: 1, hadir: 0, telat: 0, izin: 0, alpa: 0 },
    materials: [{ material_id: 'tstop', name: 'T-stop', minutes: 10, position: 0 }],
    coaches: [],
    athletes: [
      { athlete_id: 'a1', name: 'Kirana Dewi', status: 'belum', checked_in_at: null, checked_in_by_name: null, izin_reason: null, scores: [], scores_complete: false },
    ],
  }
}

function makeWrapper(initialDetail: SessionDetail) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  qc.setQueryData(['sessions', 'detail', 's1'], initialDetail)
  function wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  }
  return { wrapper, qc }
}

/** A promise the test controls the resolution/rejection of, like a deferred mock server response. */
function deferred<T>() {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function cachedAthlete(qc: QueryClient, athleteId: string) {
  return qc.getQueryData<SessionDetail>(['sessions', 'detail', 's1'])?.athletes.find((a) => a.athlete_id === athleteId)
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useCheckIn — B1 optimistic update', () => {
  it('flips the athlete to hadir before the server responds (deferred mock)', async () => {
    const def = deferred<{ data: { data: SessionDetail; message: string } }>()
    vi.spyOn(apiClient, 'post').mockReturnValue(def.promise as never)
    const { wrapper, qc } = makeWrapper(baseDetail())

    const { result } = renderHook(() => useCheckIn('s1'), { wrapper })
    result.current.mutate({ athlete_id: 'a1', status: 'hadir' })

    // Still pending (server hasn't answered) but the cache already shows hadir.
    await waitFor(() => expect(cachedAthlete(qc, 'a1')?.status).toBe('hadir'))
    expect(result.current.isPending).toBe(true)

    const server = baseDetail()
    server.athletes[0] = { ...server.athletes[0], status: 'hadir', checked_in_at: '2026-12-19T10:05:00', checked_in_by_name: 'Coach Dani' }
    def.resolve({ data: { data: server, message: 'OK' } })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(cachedAthlete(qc, 'a1')?.checked_in_by_name).toBe('Coach Dani')
  })

  it('sabotage: rolls back to "belum" on a 409 (SESSION_LOCKED-style conflict)', async () => {
    const def = deferred<never>()
    vi.spyOn(apiClient, 'post').mockReturnValue(def.promise as never)
    const { wrapper, qc } = makeWrapper(baseDetail())

    const { result } = renderHook(() => useCheckIn('s1'), { wrapper })
    result.current.mutate({ athlete_id: 'a1', status: 'hadir' })
    await waitFor(() => expect(cachedAthlete(qc, 'a1')?.status).toBe('hadir')) // optimistic

    def.reject({
      isAxiosError: true,
      response: { status: 409, data: { error: { code: 'SESSION_LOCKED', message: 'Sesi sudah dikunci.', details: [], request_id: 'r1' } } },
    })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(cachedAthlete(qc, 'a1')?.status).toBe('belum') // rolled back
  })

  it('sabotage: rolls back on a 500 too', async () => {
    const def = deferred<never>()
    vi.spyOn(apiClient, 'post').mockReturnValue(def.promise as never)
    const { wrapper, qc } = makeWrapper(baseDetail())

    const { result } = renderHook(() => useCheckIn('s1'), { wrapper })
    result.current.mutate({ athlete_id: 'a1', status: 'hadir' })
    await waitFor(() => expect(cachedAthlete(qc, 'a1')?.status).toBe('hadir'))

    def.reject({ isAxiosError: true, response: { status: 500, data: { error: { code: 'INTERNAL', message: 'Server error.', details: [], request_id: 'r2' } } } })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(cachedAthlete(qc, 'a1')?.status).toBe('belum')
  })
})

describe('useScoreUpsert — B1 optimistic update', () => {
  it('shows the new score before the server responds, rolls back on error', async () => {
    const def = deferred<never>()
    vi.spyOn(apiClient, 'post').mockReturnValue(def.promise as never)
    const detail = baseDetail()
    detail.athletes[0] = { ...detail.athletes[0], status: 'hadir' }
    const { wrapper, qc } = makeWrapper(detail)

    const { result } = renderHook(() => useScoreUpsert('s1'), { wrapper })
    result.current.mutate({ athlete_id: 'a1', material_id: 'tstop', score: 4 })
    await waitFor(() => {
      const a = cachedAthlete(qc, 'a1')
      expect(a?.scores.find((s) => s.material_id === 'tstop')?.score).toBe(4)
    })

    def.reject({ isAxiosError: true, response: { status: 409, data: { error: { code: 'CONFLICT', message: 'x', details: [], request_id: 'r3' } } } })
    await waitFor(() => expect(result.current.isError).toBe(true))
    const a = cachedAthlete(qc, 'a1')
    expect(a?.scores.find((s) => s.material_id === 'tstop')?.score ?? null).toBeNull()
  })
})
