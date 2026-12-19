import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { LandingPage } from '@/pages/landing'
import { useThemeStore } from '@/shared/config/theme'
import { contact, navLinks } from '@/pages/landing/content'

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

  it('shows all four hero stats, two testimonial quotes and the per-month session count', () => {
    const { container } = renderLanding()
    const stats = within(container.querySelector('.lp-stats')!).getAllByRole('term')
    expect(stats.map((dt) => dt.textContent)).toEqual(['150+', '5+', '5', '85%'])
    expect(screen.getByText('Murid terlatih')).toBeInTheDocument()
    expect(screen.getByText('Murid naik level')).toBeInTheDocument()
    expect(container.querySelectorAll('.lp-quote')).toHaveLength(2)
    expect(screen.getByText('93%')).toBeInTheDocument()
    expect(container.querySelectorAll('.lp-plan')).toHaveLength(3)
    expect([...container.querySelectorAll('.lp-plan li')].filter((li) => /8 sesi per bulan/i.test(li.textContent ?? ''))).toHaveLength(2)
  })

  it('lays out the stats grid in CSS, not an inline fixed-px column template (clips at 390px otherwise)', () => {
    const { container } = renderLanding()
    const stats = container.querySelector('.lp-stats') as HTMLElement
    // The grid must size itself from the stylesheet (auto-fit/minmax), so it
    // can never force a fixed total width wider than its hidden-overflow
    // ancestor (.lp-hero) at narrow viewports. A hardcoded `repeat(N, 160px)`
    // inline style previously clipped the last stat(s) off-screen at 390px.
    expect(stats.getAttribute('style') ?? '').not.toMatch(/grid-template-columns/)
    expect(stats.style.gridTemplateColumns).toBe('')
  })

  it('shows the mitra row as the design mockup (6 placeholder boxes)', () => {
    const { container } = renderLanding()
    expect(container.querySelector('[aria-label="Mitra"]')).not.toBeNull()
    expect(screen.getAllByText('LOGO MITRA')).toHaveLength(6)
  })

  it('renders the video tile like the design but as a non-interactive element', () => {
    const { container } = renderLanding()
    const tile = container.querySelector('#video')!
    expect(tile).not.toBeNull()
    expect(tile.tagName).not.toBe('A')
    expect(tile.tagName).not.toBe('BUTTON')
    expect(tile).not.toHaveAttribute('href')
    expect(tile).not.toHaveAttribute('role', 'button')
    expect(within(tile as HTMLElement).getByText(/Murid Nyata/)).toBeInTheDocument()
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

  it('renders the pricing background photo and shade behind the plan cards', () => {
    const { container } = renderLanding()
    const section = container.querySelector('#paket')!
    const bg = section.querySelector('.lp-pricing__bg') as HTMLImageElement
    expect(bg).not.toBeNull()
    expect(bg.getAttribute('src')).toMatch(/paket-bg-350\.webp$/)
    expect(section.querySelector('.lp-pricing__shade')).not.toBeNull()
  })

  it('sends the private plan "Call us" button to WhatsApp, not the contact anchor', () => {
    const { container } = renderLanding()
    const pricing = document.getElementById('paket')!
    const ctas = within(pricing)
      .getAllByText('Call us')
      .map((el) => el.closest('a'))
      .filter((a): a is HTMLAnchorElement => a !== null)
    const button = ctas.find((a) => a.getAttribute('href') === contact.whatsapp)
    expect(button).toBeDefined()
    expect(button).toHaveAttribute('target', '_blank')
    void container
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

  it('offers a MASUK button in the header (desktop) and at the end of the mobile menu, both to /login', async () => {
    renderLanding()
    const header = screen.getByRole('banner')
    const headerMasuk = within(header).getByText('MASUK')
    expect(headerMasuk.closest('a')).toHaveAttribute('href', '/login')

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Buka menu' }))
    const dialog = screen.getByRole('dialog', { name: 'Menu' })
    const menuMasuk = within(dialog).getByText('MASUK')
    expect(menuMasuk.closest('a')).toHaveAttribute('href', '/login')
  })

  it('points "HUBUNGI KAMI" and the footer phone entry to the real WhatsApp number', () => {
    const { container } = renderLanding()
    const hubungi = screen.getByText('HUBUNGI KAMI').closest('a')
    expect(hubungi).toHaveAttribute('href', contact.whatsapp)
    expect(hubungi).toHaveAttribute('target', '_blank')

    const footer = container.querySelector('.lp-footer')!
    const phone = within(footer).getByText(contact.whatsappDisplay)
    expect(phone.closest('a')).toHaveAttribute('href', contact.whatsapp)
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

  it('labels every section with a visible heading via aria-labelledby pointing to that heading', () => {
    const { container } = renderLanding()
    const sections: [string, string][] = [
      ['tentang', 'MELATIH NYALI'],
      ['progres', 'PROGRES MURID'],
      ['coach', 'JAJARAN COACH'],
      ['fasilitas', 'FASILITAS & SISTEM'],
      ['jadwal', 'JADWAL LATIHAN'],
      ['paket', 'PAKET LATIHAN'],
      ['kontak', 'GABUNG'],
    ]
    for (const [id, text] of sections) {
      const section = container.querySelector(`#${id}`)!
      const labelledby = section.getAttribute('aria-labelledby')
      expect(labelledby, id).toBeTruthy()
      const heading = container.querySelector(`#${labelledby}`)
      expect(heading, `${id} -> #${labelledby}`).not.toBeNull()
      expect(heading!.textContent, id).toContain(text)
    }
    // Testimonials (no static id on the <section>) already wires its own
    // heading; keep it as the reference pattern.
    const testi = document.getElementById('lp-testimoni')!
    expect(testi.closest('section')).toHaveAttribute('aria-labelledby', 'lp-testimoni')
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
