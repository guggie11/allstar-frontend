import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Sidebar } from '@/shared/ui/Sidebar'
import type { MenuTree } from '@/shared/api/types'

const NAV: MenuTree[] = [
  {
    id: 'dashboard', label: 'Dashboard', icon: 'layout-dashboard', path: '/dashboard',
    parent_id: null, order_index: 0, is_active: true, roles: [], children: [],
  },
  // The real backend ships a Profile menu; the sidebar must not render it
  // alongside the user card, which already links there.
  {
    id: 'profile', label: 'Profile', icon: 'user', path: '/profile',
    parent_id: null, order_index: 1, is_active: true, roles: [], children: [],
  },
  {
    id: 'admin', label: 'Administration', icon: 'shield', path: null,
    parent_id: null, order_index: 1, is_active: true, roles: [],
    children: [
      {
        id: 'users', label: 'Users', icon: 'users', path: '/users',
        parent_id: 'admin', order_index: 0, is_active: true, roles: [], children: [],
      },
    ],
  },
]

vi.mock('@/features/menus/queries', () => ({
  useMyMenu: () => ({ data: NAV, isLoading: false }),
}))
vi.mock('@/features/auth/store', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) =>
    sel({ user: { name: 'Ada Lovelace', roles: [{ name: 'Super Admin' }] } }),
}))
const theme = vi.hoisted(() => ({ logoUrl: '' }))
vi.mock('@/shared/config/theme', () => ({
  useThemeStore: () => ({ appName: 'Appbase', appSubtitle: 'App Template', logoUrl: theme.logoUrl }),
}))

function renderSidebar(route = '/dashboard', props: React.ComponentProps<typeof Sidebar> = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[route]}>
        <Sidebar {...props} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  try {
    globalThis.localStorage?.clear()
  } catch { /* jsdom without storage */ }
})

describe('Sidebar collapse control', () => {
  it('exposes an accessible name and expanded state', async () => {
    renderSidebar()
    const toggle = screen.getByRole('button', { name: /collapse sidebar/i })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')

    await userEvent.click(toggle)

    const expand = screen.getByRole('button', { name: /expand sidebar/i })
    expect(expand).toHaveAttribute('aria-expanded', 'false')
  })

  it('labels the navigation landmark', () => {
    renderSidebar()
    expect(screen.getByRole('navigation', { name: /main/i })).toBeInTheDocument()
  })

  it('keeps a single toggle in the DOM across states', async () => {
    renderSidebar()
    await userEvent.click(screen.getByRole('button', { name: /collapse sidebar/i }))
    expect(screen.getAllByRole('button', { name: /sidebar/i })).toHaveLength(1)
  })
})

describe('Collapsed rail alignment', () => {
  it('centres the brand row when collapsed', async () => {
    renderSidebar()
    await userEvent.click(screen.getByRole('button', { name: /collapse sidebar/i }))

    const brand = document.querySelector('[data-testid="sidebar-brand"]') as HTMLElement
    expect(brand).toBeTruthy()
    // Left-aligned content in a 84px rail leaves the logo ~27px off-axis
    // while every nav icon below it sits centred.
    expect(brand.style.justifyContent).toBe('center')
  })

  it('drops the brand row side padding when collapsed', async () => {
    renderSidebar()
    await userEvent.click(screen.getByRole('button', { name: /collapse sidebar/i }))

    const brand = document.querySelector('[data-testid="sidebar-brand"]') as HTMLElement
    // Asymmetric padding shifts the optical centre even when centred.
    expect(brand.style.padding).toBe('6px 0px')
  })

  it('keeps the brand row left-aligned when expanded', async () => {
    renderSidebar()
    const brand = document.querySelector('[data-testid="sidebar-brand"]') as HTMLElement
    expect(brand.style.justifyContent).toBe('space-between')
  })
})

describe('Sidebar Archie v4 spec', () => {
  it('elevates only the active item, never its parent', async () => {
    renderSidebar('/users')

    const parent = screen.getByRole('button', { name: /administration/i })
    // The parent of the active child must stay flat — a raised white card
    // there outranks the item that is actually selected. A quiet tint is
    // allowed so the ancestor is still locatable.
    expect(parent.style.boxShadow).toBe('')
    expect(parent.style.background).not.toBe('#ffffff')
  })

  it('uses Archie elevation on the active top-level card', () => {
    renderSidebar('/dashboard')
    const active = screen.getByRole('link', { name: 'Dashboard' })
    expect(active.style.boxShadow).toBe('0 1px 2px rgba(27,28,30,0.06)')
  })

  it('keeps the active child flat inside its group', () => {
    renderSidebar('/users')
    const child = screen.getByRole('link', { name: 'Users' })
    // Tint only: a second shadow nested in the group reads as double elevation.
    expect(child.style.boxShadow).toBe('')
  })
})

describe('Sidebar navigation semantics', () => {
  it('opens Profile from the user card at the bottom', async () => {
    renderSidebar('/dashboard')

    const card = screen.getByTestId('sidebar-user')
    const link = within(card).getByRole('link', { name: /profile/i })
    expect(link).toHaveAttribute('href', '/profile')
  })

  it('marks the user card as current while on Profile', () => {
    renderSidebar('/profile')
    const card = screen.getByTestId('sidebar-user')
    expect(within(card).getByRole('link', { name: /profile/i })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('does not offer Profile twice', () => {
    renderSidebar('/dashboard')
    const toProfile = screen
      .getAllByRole('link')
      .filter((a) => a.getAttribute('href') === '/profile')
    expect(toProfile, 'Profile should only be reachable from the user card').toHaveLength(1)
  })

  it('marks the active route for assistive tech', () => {
    renderSidebar('/dashboard')
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')
  })

  it('exposes submenu expansion state', async () => {
    renderSidebar()
    const group = screen.getByRole('button', { name: /administration/i })
    expect(group).toHaveAttribute('aria-expanded', 'false')

    await userEvent.click(group)
    expect(group).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('link', { name: 'Users' })).toBeInTheDocument()
  })

  it('auto-opens the group containing the active route', () => {
    renderSidebar('/users')
    expect(screen.getByRole('button', { name: /administration/i })).toHaveAttribute('aria-expanded', 'true')
  })

  it('keeps child links reachable when collapsed', async () => {
    renderSidebar('/dashboard')
    await userEvent.click(screen.getByRole('button', { name: /collapse sidebar/i }))

    // A collapsed rail must still allow reaching children — via a flyout.
    await userEvent.click(screen.getByRole('button', { name: /administration/i }))
    expect(screen.getByRole('link', { name: 'Users' })).toBeInTheDocument()
  })
})

describe('Sidebar primary action', () => {
  it('does not render a dead button when no handler is wired', () => {
    renderSidebar()
    // The old build shipped a "New Feature" button with no onClick.
    expect(screen.queryByRole('button', { name: /new feature/i })).not.toBeInTheDocument()
  })

  it('renders the user identity region', () => {
    renderSidebar()
    const region = screen.getByTestId('sidebar-user')
    expect(within(region).getByText('Ada Lovelace')).toBeInTheDocument()
  })
})

describe('Sidebar as a drawer (phones and tablets)', () => {
  it('is always expanded and offers a close button instead of collapse', async () => {
    // The desktop rail was left collapsed; the drawer must still open expanded.
    vi.stubGlobal('localStorage', { getItem: () => 'true', setItem: vi.fn(), clear: vi.fn() })
    const onClose = vi.fn()
    renderSidebar('/dashboard', { variant: 'drawer', onClose })
    expect(screen.queryByRole('button', { name: /collapse sidebar/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /expand sidebar/i })).toBeNull()
    expect(screen.getByText('Navigation')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Tutup menu' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
  })

  it('ignores Ctrl+B, which only toggles the desktop rail', async () => {
    renderSidebar('/dashboard', { variant: 'drawer', onClose: vi.fn() })
    await userEvent.keyboard('{Control>}b{/Control}')
    expect(screen.getByText('Navigation')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /expand sidebar/i })).toBeNull()
  })

  it('gives every menu link a 44px touch target', () => {
    renderSidebar('/dashboard', { variant: 'drawer', onClose: vi.fn() })
    for (const link of screen.getAllByRole('link').filter((a) => a.closest('nav'))) {
      expect(link.style.minHeight).toBe('44px')
    }
  })
})

describe('Sidebar brand logo', () => {
  it('shows the Allstar logo when no logo was uploaded', () => {
    renderSidebar()
    const brand = screen.getByTestId('sidebar-brand')
    const logo = within(brand).getByRole('img', { name: 'Appbase' })
    expect(logo).toHaveAttribute('src', '/landing/logo-160.webp')
    // Wide badge, not squashed into a circle.
    expect(logo.style.borderRadius).toBe('')
  })

  it('uses a logo uploaded under Appearance as is', () => {
    theme.logoUrl = '/static/uploads/club-logo.png'
    try {
      renderSidebar()
      const logo = within(screen.getByTestId('sidebar-brand')).getByRole('img', { name: 'Appbase' })
      expect(logo).toHaveAttribute('src', '/static/uploads/club-logo.png')
      expect(logo).not.toHaveAttribute('srcset')
      expect(logo.style.borderRadius).toBe('')
    } finally {
      theme.logoUrl = ''
    }
  })
})
