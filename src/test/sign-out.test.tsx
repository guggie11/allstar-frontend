import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { Sidebar } from '@/shared/ui/Sidebar'
import { UserMenu } from '@/shared/ui/UserMenu'
import { useAuthStore } from '@/features/auth/store'
import { SignOutDialog } from '@/features/auth/SignOut'
import { useSignOutDialog } from '@/features/auth/signOutStore'

// The sidebar's menu comes from the API; a fixed menu keeps this test offline.
const toastSuccess = vi.fn()
vi.mock('sonner', () => ({ toast: { success: (...a: unknown[]) => toastSuccess(...a), error: vi.fn() } }))

vi.mock('@/features/menus/queries', () => ({
  useMyMenu: () => ({ data: [], isLoading: false }),
}))

const LOGOUT_URL = 'http://localhost:8000/api/v1/auth/logout'

function renderWith(ui: React.ReactNode, qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  return {
    qc,
    ...render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route
              path="/dashboard"
              element={
                <>
                  {ui}
                  <SignOutDialog />
                </>
              }
            />
            <Route path="/login" element={<h1>Halaman login</h1>} />
            <Route path="/profile" element={<h1>Halaman profil</h1>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  }
}

describe('sign out', () => {
  let logoutCalls = 0

  beforeEach(() => {
    logoutCalls = 0
    toastSuccess.mockClear()
    useSignOutDialog.setState({ open: false })
    useAuthStore.setState({
      user: { id: '1', name: 'Medina Putri', email: 'medina@example.com', status: 'active' } as never,
      accessToken: 'token',
      isAuthenticated: true,
      isLoading: false,
    })
    server.use(
      http.post(LOGOUT_URL, () => {
        logoutCalls += 1
        return HttpResponse.json({ data: null, message: 'ok' })
      }),
    )
  })

  it('asks for confirmation before signing out from the sidebar', async () => {
    renderWith(<Sidebar />)
    const user = userEvent.setup()
    await user.click(within(screen.getByTestId('sidebar-user')).getByRole('button', { name: 'Keluar' }))

    const dialog = screen.getByRole('alertdialog', { name: 'Keluar dari ALLSTAR?' })
    expect(within(dialog).getByRole('button', { name: 'Keluar' })).toHaveFocus()
    expect(logoutCalls).toBe(0)
    expect(useAuthStore.getState().isAuthenticated).toBe(true)
  })

  it('cancels with Esc or Batal and returns focus to the trigger', async () => {
    renderWith(<Sidebar />)
    const user = userEvent.setup()
    const trigger = within(screen.getByTestId('sidebar-user')).getByRole('button', { name: 'Keluar' })

    await user.click(trigger)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(trigger).toHaveFocus()

    await user.click(trigger)
    await user.click(screen.getByRole('button', { name: 'Batal' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(logoutCalls).toBe(0)
  })

  it('keeps Tab inside the dialog', async () => {
    renderWith(<Sidebar />)
    const user = userEvent.setup()
    await user.click(within(screen.getByTestId('sidebar-user')).getByRole('button', { name: 'Keluar' }))
    const dialog = screen.getByRole('alertdialog')
    for (let i = 0; i < 4; i++) {
      await user.tab()
      expect(dialog).toContainElement(document.activeElement as HTMLElement)
    }
  })

  it('signs out, clears cached data and lands on the login page', async () => {
    const { qc } = renderWith(<Sidebar />)
    qc.setQueryData(['private'], { secret: true })
    const user = userEvent.setup()
    await user.click(within(screen.getByTestId('sidebar-user')).getByRole('button', { name: 'Keluar' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Keluar' }))

    expect(await screen.findByRole('heading', { name: 'Halaman login' })).toBeInTheDocument()
    expect(logoutCalls).toBe(1)
    expect(useAuthStore.getState().isAuthenticated).toBe(false)
    expect(useAuthStore.getState().accessToken).toBeNull()
    expect(qc.getQueryData(['private'])).toBeUndefined()
  })

  it('still signs out of this browser when the server call fails', async () => {
    server.use(http.post(LOGOUT_URL, () => HttpResponse.json({ error: { code: 'X', message: 'down' } }, { status: 500 })))
    renderWith(<Sidebar />)
    const user = userEvent.setup()
    await user.click(within(screen.getByTestId('sidebar-user')).getByRole('button', { name: 'Keluar' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Keluar' }))

    expect(await screen.findByRole('heading', { name: 'Halaman login' })).toBeInTheDocument()
    await waitFor(() => expect(useAuthStore.getState().isAuthenticated).toBe(false))
  })

  it('signs out without trying to refresh an expired session', async () => {
    let refreshCalls = 0
    server.use(
      http.post(LOGOUT_URL, () => HttpResponse.json({ error: { code: 'UNAUTHORIZED', message: 'expired' } }, { status: 401 })),
      http.post('http://localhost:8000/api/v1/auth/refresh', () => {
        refreshCalls += 1
        return HttpResponse.json({ error: { code: 'UNAUTHORIZED', message: 'expired' } }, { status: 401 })
      }),
    )
    renderWith(<Sidebar />)
    const user = userEvent.setup()
    await user.click(within(screen.getByTestId('sidebar-user')).getByRole('button', { name: 'Keluar' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Keluar' }))

    expect(await screen.findByRole('heading', { name: 'Halaman login' })).toBeInTheDocument()
    expect(refreshCalls).toBe(0)
    expect(useAuthStore.getState().isAuthenticated).toBe(false)
  })

  it('tells the user when only this device was signed out', async () => {
    server.use(http.post(LOGOUT_URL, () => HttpResponse.json({ error: { code: 'X', message: 'down' } }, { status: 500 })))
    renderWith(<Sidebar />)
    const user = userEvent.setup()
    await user.click(within(screen.getByTestId('sidebar-user')).getByRole('button', { name: 'Keluar' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Keluar' }))
    await screen.findByRole('heading', { name: 'Halaman login' })
    expect(toastSuccess).toHaveBeenCalledWith(expect.stringMatching(/perangkat ini/))
  })

  it('locks page scrolling while the confirmation is open', async () => {
    renderWith(<Sidebar />)
    const user = userEvent.setup()
    await user.click(within(screen.getByTestId('sidebar-user')).getByRole('button', { name: 'Keluar' }))
    expect(document.body.style.overflow).toBe('hidden')
    await user.keyboard('{Escape}')
    expect(document.body.style.overflow).toBe('')
  })

  it('offers Profile and sign out from the avatar menu', async () => {
    renderWith(<UserMenu />)
    const user = userEvent.setup()
    const avatar = screen.getByRole('button', { name: /menu akun/i })
    expect(avatar).toHaveAttribute('aria-expanded', 'false')

    await user.click(avatar)
    const menu = screen.getByRole('menu')
    expect(within(menu).getByText('medina@example.com')).toBeInTheDocument()
    expect(within(menu).getByRole('menuitem', { name: 'Profil saya' })).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(within(menu).getByRole('menuitem', { name: 'Keluar' })).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(avatar).toHaveFocus()

    await user.click(avatar)
    await user.click(screen.getByRole('menuitem', { name: 'Keluar' }))
    expect(screen.getByRole('alertdialog', { name: 'Keluar dari ALLSTAR?' })).toBeInTheDocument()
  })
})
