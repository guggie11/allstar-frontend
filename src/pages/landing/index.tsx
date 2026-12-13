import { useEffect } from 'react'
import { useThemeStore } from '@/shared/config/theme'
import './landing.css'
import { Hero } from './hero'
import { Footer, Join, Pricing } from './pricing'
import { About, Partners, Progress, Testimonials } from './sections'

const TITLE = 'ALLSTAR Akademi Inline Skate · Kelas inline skate anak sampai dewasa'

/** Halaman publik di "/": profil klub, program, paket, dan kontak. */
export function LandingPage() {
  // Tema aplikasi menimpa document.title dengan nama aplikasi saat selesai
  // dimuat; pasang ulang judul landing sesudahnya, kembalikan saat keluar.
  const themeLoaded = useThemeStore((s) => s.isLoaded)
  useEffect(() => {
    document.title = TITLE
    return () => {
      document.title = useThemeStore.getState().appName
    }
  }, [themeLoaded])

  return (
    <div className="lp">
      <a className="lp-skip" href="#tentang">
        Lewati ke konten
      </a>
      <div className="lp-page">
        <Hero />
        <main style={{ display: 'contents' }}>
          <Partners />
          <About />
          <Progress />
          <Testimonials />
          <Pricing />
          <Join />
        </main>
        <Footer />
      </div>
    </div>
  )
}
