import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { LandingPage } from '@/pages/landing'
import { useThemeStore } from '@/shared/config/theme'

function renderLanding() {
  return render(
    <MemoryRouter>
      <LandingPage />
    </MemoryRouter>,
  )
}

describe('LandingPage', () => {
  it('names the academy in the h1 and has every section the nav points to', () => {
    const { container } = renderLanding()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/ALLSTAR\s*AKADEMI\s*INLINE SKATE\s*TERBAIK/)
    for (const id of ['beranda', 'tentang', 'progres', 'paket', 'kontak']) {
      expect(container.querySelector(`#${id}`), id).not.toBeNull()
    }
    const navTargets = [...container.querySelectorAll('.lp-nav a')].map((a) => a.getAttribute('href'))
    for (const href of navTargets) expect(container.querySelector(href!), href!).not.toBeNull()
  })

  it('leaves no design placeholder such as [HARGA] or [NAMA PELATIH]', () => {
    const { container } = renderLanding()
    expect(container.textContent).not.toMatch(/\[[^\]]*\]/)
  })

  it('switches every plan price between per-month and per-session', async () => {
    renderLanding()
    const user = userEvent.setup()
    const pricing = document.getElementById('paket')!
    const monthly = within(pricing).getByRole('button', { name: 'BULANAN' })
    const session = within(pricing).getByRole('button', { name: 'PER SESI' })
    expect(monthly).toHaveAttribute('aria-pressed', 'true')
    expect(within(pricing).getAllByText('/bulan')).toHaveLength(3)

    await user.click(session)
    expect(session).toHaveAttribute('aria-pressed', 'true')
    expect(monthly).toHaveAttribute('aria-pressed', 'false')
    expect(within(pricing).getAllByText('/sesi')).toHaveLength(3)
    expect(within(pricing).queryByText('/bulan')).toBeNull()
  })

  it('renders no link without a destination', () => {
    const { container } = renderLanding()
    const empty = [...container.querySelectorAll('a')].filter((a) => {
      const href = a.getAttribute('href')
      return href === null || href === '' || href === '#'
    })
    expect(empty).toHaveLength(0)
  })

  it('offers members a way to the login page', () => {
    renderLanding()
    expect(screen.getByRole('link', { name: 'MASUK' })).toHaveAttribute('href', '/login')
  })

  it('traps focus in the menu, locks scrolling, and restores both on Escape', async () => {
    const { container } = renderLanding()
    const user = userEvent.setup()
    const open = screen.getByRole('button', { name: 'Buka menu' })
    const page = container.querySelector('.lp-page')!
    expect(open).toHaveAttribute('aria-expanded', 'false')

    await user.click(open)
    expect(screen.getByRole('dialog', { name: 'Menu' })).toBeInTheDocument()
    expect(open).toHaveAttribute('aria-expanded', 'true')
    expect(page).toHaveAttribute('inert')
    expect(document.body.style.overflow).toBe('hidden')
    expect(screen.getByRole('button', { name: 'Tutup menu' })).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull()
    expect(page).not.toHaveAttribute('inert')
    expect(document.body.style.overflow).toBe('')
    expect(open).toHaveFocus()
  })

  it('opens every external link in a new tab without leaking the opener', () => {
    const { container } = renderLanding()
    const external = [...container.querySelectorAll('a[href^="http"]')]
    expect(external.length).toBeGreaterThan(0)
    for (const a of external) {
      expect(a).toHaveAttribute('target', '_blank')
      expect(a.getAttribute('rel')).toContain('noopener')
    }
  })

  it('keeps the header as a page banner, outside any section', () => {
    renderLanding()
    expect(screen.getByRole('banner')).toContainElement(screen.getByRole('button', { name: 'Buka menu' }))
  })

  it('sets the landing title and hands it back to the app name on leave', () => {
    const { unmount } = renderLanding()
    expect(document.title).toMatch(/^ALLSTAR Akademi Inline Skate/)
    unmount()
    expect(document.title).toBe(useThemeStore.getState().appName)
  })
})

describe('/ route', () => {
  it('serves the landing page instead of redirecting to the dashboard', async () => {
    // The router starts navigating on import; start it on a redirect-only path
    // so it does not lazy-load a page inside jsdom.
    window.history.replaceState({}, '', '/users')
    const { router } = await import('@/app/router')
    const route = router.routes.find((r) => r.path === '/')
    expect(route?.element).toBeUndefined()
    expect(route?.lazy).toBeTypeOf('function')
  })
})
