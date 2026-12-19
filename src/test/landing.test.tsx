import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { LandingPage } from '@/pages/landing'
import { useThemeStore } from '@/shared/config/theme'
import { navLinks } from '@/pages/landing/content'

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
    for (const id of ['beranda', 'tentang', 'progres', 'coach', 'fasilitas', 'paket', 'jadwal', 'kontak']) {
      expect(container.querySelector(`#${id}`), id).not.toBeNull()
    }
    const navTargets = [...container.querySelectorAll('.lp-nav a')].map((a) => a.getAttribute('href'))
    expect(navTargets).toEqual(navLinks.map((l) => l.href))
    for (const href of navTargets) expect(container.querySelector(href!), href!).not.toBeNull()
  })

  it('leaves no design placeholder such as [HARGA] or [NAMA PELATIH]', () => {
    const { container } = renderLanding()
    expect(container.textContent).not.toMatch(/\[[^\]]*\]/)
  })

  it('hides stats, testimonial quotes and plan session counts that have no real data yet', () => {
    const { container } = renderLanding()
    const stats = within(container.querySelector('.lp-stats')!).getAllByRole('term')
    expect(stats.map((dt) => dt.textContent)).toEqual(['5+', '5'])
    expect(screen.queryByText('Murid terlatih')).toBeNull()
    expect(screen.queryByText('Murid naik level')).toBeNull()
    // Hanya satu kartu testimoni (kepuasan murid): dua kartu kutipan disembunyikan.
    expect(container.querySelectorAll('.lp-quote')).toHaveLength(0)
    expect(screen.getByText('93%')).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/sesi per bulan/i)
  })

  it('shows a single static BULANAN price label, not a toggle with one button', () => {
    const { container } = renderLanding()
    const pricing = document.getElementById('paket')!
    expect(within(pricing).queryByRole('button')).toBeNull()
    expect(within(pricing).getByText('BULANAN').tagName).not.toBe('BUTTON')
    expect(within(pricing).getAllByText('/bulan')).toHaveLength(2)
    expect(container.textContent).toMatch(/Rp\.350\.000/)
    expect(container.textContent).toMatch(/Rp\.450\.000/)
    expect(within(pricing).getAllByText('Call us')).toHaveLength(2)
  })

  it('shows each coach as one object with a name matching their own photo', () => {
    renderLanding()
    const coach = document.getElementById('coach')!
    for (const name of ['Sandri', 'Vicky', 'Dani', 'Helmi']) {
      const img = within(coach).getByAltText(new RegExp(`^Coach ${name},`))
      expect(img.getAttribute('src')).toContain(`coach-${name.toLowerCase()}`)
    }
    expect(within(coach).getByText('Kresnadea Saraga')).toBeInTheDocument()
  })

  it('renders no link without a destination', () => {
    const { container } = renderLanding()
    const empty = [...container.querySelectorAll('a')].filter((a) => {
      const href = a.getAttribute('href')
      return href === null || href === '' || href === '#'
    })
    expect(empty).toHaveLength(0)
  })

  it('sends every registration CTA to /daftar and the system CTA to /login', () => {
    renderLanding()
    const daftarLinks = screen.getAllByText(/DAFTAR SEKARANG|DAFTAR KELAS TRIAL/)
    expect(daftarLinks.length).toBeGreaterThanOrEqual(2)
    for (const el of daftarLinks) {
      expect(el.closest('a')).toHaveAttribute('href', '/daftar')
    }
    expect(screen.getByText('MASUK KE SISTEM').closest('a')).toHaveAttribute('href', '/login')
  })

  it('keeps the privacy and terms links as plain static anchors, not router links', () => {
    const { container } = renderLanding()
    const privacy = container.querySelector('a[href="/privacy-policy"]')
    const terms = container.querySelector('a[href="/terms-of-service"]')
    expect(privacy).not.toBeNull()
    expect(terms).not.toBeNull()
    expect(privacy).not.toHaveAttribute('data-discover')
    expect(terms).not.toHaveAttribute('data-discover')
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

  it('traps focus in the mobile menu, locks scrolling, and restores both on Escape', async () => {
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

  it('closes the mobile menu without stealing focus when a section link is clicked', async () => {
    renderLanding()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Buka menu' }))
    const dialog = screen.getByRole('dialog', { name: 'Menu' })
    await user.click(within(dialog).getByText('COACH'))
    expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Buka menu' })).not.toHaveFocus()
  })

  it('mirrors the same 8 nav destinations inside the mobile menu', async () => {
    renderLanding()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Buka menu' }))
    const dialog = screen.getByRole('dialog', { name: 'Menu' })
    const hrefs = [...dialog.querySelectorAll('nav a')].map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual(navLinks.map((l) => l.href))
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

  it('shows the current year in the footer copyright', () => {
    renderLanding()
    const year = new Date().getFullYear()
    expect(screen.getByText(new RegExp(`© ${year} ALLSTAR AKADEMI`))).toBeInTheDocument()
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
