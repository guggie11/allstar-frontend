import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { LandingPage } from '@/pages/landing'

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

  it('opens the full-screen menu and closes it with Escape', async () => {
    renderLanding()
    const user = userEvent.setup()
    const open = screen.getByRole('button', { name: 'Buka menu' })
    expect(open).toHaveAttribute('aria-expanded', 'false')
    await user.click(open)
    expect(screen.getByRole('dialog', { name: 'Menu' })).toBeInTheDocument()
    expect(open).toHaveAttribute('aria-expanded', 'true')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull()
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
