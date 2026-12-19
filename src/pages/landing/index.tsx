import { useCallback, useEffect, useRef, useState } from 'react'
import { useThemeStore } from '@/shared/config/theme'
import '@/shared/styles/brand.css'
import './landing.css'
import { Hero, MobileMenu } from './hero'
import { Footer, Join, Pricing, Schedule } from './pricing'
import { About, Coach, Facilities, Partners, Progress, Testimonials } from './sections'

const TITLE = 'ALLSTAR Akademi Inline Skate · Kelas inline skate anak sampai dewasa'

/** Halaman publik di "/": profil klub, program, paket, dan kontak. */
export function LandingPage() {
  // Tema aplikasi menimpa document.title dengan nama aplikasi saat selesai
  // dimuat; pasang ulang judul landing sesudahnya, kembalikan saat keluar.
  const themeLoaded = useThemeStore((s) => s.isLoaded)
  const appName = useThemeStore((s) => s.appName)
  useEffect(() => {
    document.title = TITLE
    return () => {
      document.title = useThemeStore.getState().appName
    }
  }, [themeLoaded, appName])

  const [menuOpen, setMenuOpen] = useState(false)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const restoreFocus = useRef(false)
  const closeMenu = useCallback((returnFocus: boolean) => {
    restoreFocus.current = returnFocus
    setMenuOpen(false)
  }, [])
  // Fokus dikembalikan sesudah render, saat konten tidak lagi inert. Bila menu
  // ditutup lewat tautan bagian, fokus dibiarkan agar halaman tidak melompat ke atas.
  useEffect(() => {
    if (!menuOpen && restoreFocus.current) {
      restoreFocus.current = false
      menuButtonRef.current?.focus()
    }
  }, [menuOpen])

  return (
    <div className="lp">
      {/* Saat menu terbuka, konten di belakangnya inert: Tab tidak bisa keluar dari menu. */}
      <div className="lp-page" inert={menuOpen}>
        <a className="lp-skip" href="#tentang">
          Lewati ke konten
        </a>
        <Hero menuOpen={menuOpen} onOpenMenu={() => setMenuOpen(true)} menuButtonRef={menuButtonRef} />
        <main style={{ display: 'contents' }}>
          <Partners />
          <About />
          <Progress />
          <Coach />
          <Facilities />
          <Testimonials />
          <Schedule />
          <Pricing />
          <Join />
        </main>
        <Footer />
      </div>
      {menuOpen && <MobileMenu onClose={closeMenu} />}
    </div>
  )
}
