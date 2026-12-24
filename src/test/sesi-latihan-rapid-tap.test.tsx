import { describe, it, expect, beforeEach } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { useAuthStore } from '@/features/auth/store'
import { SesiLatihanPage } from '@/pages/sesi-latihan'
import type { SessionDetail, SessionWeekItem } from '@/features/sessions/queries'

// Review item 2 (B2): the pending-guard must be synchronous. A plain
// useState<Set> read-then-write is stale across two clicks that both land
// before React re-renders — only a ref-backed check-and-mark is atomic.
// These tests use raw `fireEvent` inside a single `act()` so both clicks
// run before any state update/re-render settles, which is exactly the race
// the review caught (userEvent.click awaits between clicks and would hide it).

const ROOTS = ['http://localhost:8000/api/v1', 'http://localhost/api/v1']

function login() {
  useAuthStore.setState({
    user: { id: 'coach-1', name: 'Coach Dani', email: 'dani@x', status: 'active', roles: [{ slug: 'coach', name: 'Pelatih' }], permissions: ['sessions.read', 'sessions.update'] } as never,
    isAuthenticated: true,
  })
}

function weekItem(): SessionWeekItem {
  return {
    id: 'sab19', date: '2026-12-19', start_time: '10:00:00', end_time: '12:00:00', status: 'berlangsung',
    class_level_name: 'Swift', program_name: 'Reguler Weekend', venue_name: 'Lucky Square', is_mine: true, has_materials: true,
  }
}

function makeDetail(status: SessionDetail['athletes'][number]['status'] = 'belum'): SessionDetail {
  return {
    id: 'sab19', date: '2026-12-19', start_time: '10:00:00', end_time: '12:00:00', venue_name: 'Lucky Square',
    program_name: 'Reguler Weekend', class_level_name: 'Swift', class_level_id: 'swift', program_id: 'p1',
    status: 'berlangsung', has_materials: true, note: '', incident: false, incident_note: '',
    sent_at: null, sent_by_name: null, editable_until: null, is_locked: false, can_send: false, missing: [],
    cancel_reason: null, is_assigned: true, can_manage: false, my_coach_checked_in: true,
    summary: { belum: 1, hadir: 0, telat: 0, izin: 0, alpa: 0 },
    materials: [{ material_id: 'tstop', name: 'T-stop', minutes: 10, position: 0 }],
    coaches: [{ coach_profile_id: 'p1', name: 'Coach Dani', masuk_at: '2026-12-19T03:00:00Z', pulang_at: null, is_me: true }],
    athletes: [{ athlete_id: 'at2', name: 'Raka Pratama', status, checked_in_at: null, checked_in_by_name: null, izin_reason: null, scores: [], scores_complete: false }],
  }
}

let hits = 0
let failNext = false

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/sesi-latihan?sesi=sab19']}>
        <SesiLatihanPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  hits = 0
  failNext = false
  login()
  const ok = (data: unknown) => HttpResponse.json({ data, message: 'ok' })
  server.use(
    ...ROOTS.flatMap((root) => [
      http.get(`${root}/sessions`, () => ok({ week_start: '2026-12-14', items: [weekItem()] })),
      http.get(`${root}/sessions/sab19`, () => ok(makeDetail())),
      http.post(`${root}/sessions/sab19/athletes/at2/checkin`, async () => {
        hits += 1
        await new Promise((r) => setTimeout(r, 30))
        if (failNext) return HttpResponse.json({ error: { code: 'SESSION_LOCKED', message: 'Sesi sudah dikunci.', details: [], request_id: 'r1' } }, { status: 409 })
        return ok(makeDetail('hadir'))
      }),
    ]),
  )
})

describe('B2 — rapid-tap safety (ref-backed guard)', () => {
  it('two fireEvent.click inside one act() send exactly one check-in request', async () => {
    renderPage()
    const row = await screen.findByText('Raka Pratama')
    const rowEl = row.closest('.sl-row') as HTMLElement
    fireEvent.click(within(rowEl).getByRole('button', { name: 'Check-in manual' }))
    const hadirBtn = await screen.findByRole('button', { name: 'Hadir' })

    // Both clicks fire inside the SAME act() — no await/re-render in between,
    // reproducing the exact race the reviewer caught.
    await act(async () => {
      fireEvent.click(hadirBtn)
      fireEvent.click(hadirBtn)
    })

    // Wait for the (single) request to fully round-trip before asserting,
    // so no pending mock-response timer outlives the test.
    await screen.findByText(/^HADIR/)
    expect(hits).toBe(1)
  })

  it('after an error, the row is usable again (guard releases in finally)', async () => {
    failNext = true
    renderPage()
    const row = await screen.findByText('Raka Pratama')
    const rowEl = row.closest('.sl-row') as HTMLElement
    fireEvent.click(within(rowEl).getByRole('button', { name: 'Check-in manual' }))
    const hadirBtn = await screen.findByRole('button', { name: 'Hadir' })
    await act(async () => {
      fireEvent.click(hadirBtn)
    })
    await screen.findByRole('alert')
    expect(hits).toBe(1)

    // Guard released: a second, later attempt is not swallowed.
    failNext = false
    fireEvent.click(within(rowEl).getByRole('button', { name: 'Check-in manual' }))
    const hadirBtn2 = await screen.findByRole('button', { name: 'Hadir' })
    expect(hadirBtn2).not.toBeDisabled()
    await act(async () => {
      fireEvent.click(hadirBtn2)
    })
    await screen.findByText(/^HADIR/)
    expect(hits).toBe(2)
  })
})
