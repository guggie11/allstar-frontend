import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Link } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AppLayout } from '@/shared/ui/AppLayout'
import { useAuthStore } from '@/features/auth/store'

vi.mock('@/features/menus/queries', () => ({
  useMyMenu: () => ({
    data: [
      { id: 'dashboard', label: 'Dashboard', icon: 'layout-dashboard', path: '/dashboard', children: [] },
      { id: 'audit', label: 'Audit Log', icon: 'clipboard-list', path: '/audit-logs', children: [] },
    ],
    isLoading: false,
  }),
}))
vi.mock('@/shared/ui/NotificationBell', () => ({ NotificationBell: () => null }))

function setViewport(narrow: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: narrow,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }))
}

function renderLayout() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/dashboard']}>
        <AppLayout>
          <Link to="/profile">Ke profil</Link>
        </AppLayout>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('AppLayout on phones and tablets', () => {
  beforeEach(() => {
    setViewport(true)
    useAuthStore.setState({
      user: { id: '1', name: 'Medina Putri', email: 'm@example.com', status: 'active' } as never,
      isAuthenticated: true,
      isLoading: false,
    })
  })

  it('hides the sidebar behind a menu button', () => {
    const { container } = renderLayout()
    const button = screen.getByRole('button', { name: 'Buka menu' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(container.querySelector('.al-rail')).toBeNull()
    expect(container.querySelector('.al-drawer')).not.toHaveAttribute('data-open')
  })

  it('opens the drawer, keeps the page behind it inert, and closes with Esc', async () => {
    const { container } = renderLayout()
    const user = userEvent.setup()
    const button = screen.getByRole('button', { name: 'Buka menu' })

    await user.click(button)
    const drawer = screen.getByRole('dialog', { name: 'Menu navigasi' })
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(container.querySelector('.al-main')).toHaveAttribute('inert')
    expect(within(drawer).getByRole('button', { name: 'Tutup menu' })).toHaveFocus()
    expect(document.body.style.overflow).toBe('hidden')

    await user.keyboard('{Escape}')
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(container.querySelector('.al-main')).not.toHaveAttribute('inert')
    expect(document.body.style.overflow).toBe('')
    expect(button).toHaveFocus()
  })

  it('closes after choosing a page from the menu', async () => {
    renderLayout()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Buka menu' }))
    const drawer = screen.getByRole('dialog', { name: 'Menu navigasi' })
    await user.click(within(drawer).getByRole('link', { name: 'Audit Log' }))
    expect(screen.getByRole('button', { name: 'Buka menu' })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByText('Audit Log', { selector: '.al-crumb__title' })).toBeInTheDocument()
  })

  it('closes with the close button inside the drawer', async () => {
    renderLayout()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Buka menu' }))
    await user.click(screen.getByRole('button', { name: 'Tutup menu' }))
    expect(screen.getByRole('button', { name: 'Buka menu' })).toHaveAttribute('aria-expanded', 'false')
  })
})

describe('AppLayout on desktop', () => {
  beforeEach(() => setViewport(false))

  it('keeps the sidebar rail and has no menu button', () => {
    const { container } = renderLayout()
    expect(container.querySelector('.al-rail')).not.toBeNull()
    expect(screen.queryByRole('button', { name: 'Buka menu' })).toBeNull()
  })
})
