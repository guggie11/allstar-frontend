/**
 * Kerangka bersama sidebar + kartu anak untuk halaman orang tua
 * (Profil anak Tahap 1-3 & Riwayat lomba) — desain v6, agar kedua halaman
 * memakai persis sidebar/pemilih anak yang sama (bukan disalin ulang).
 * Kelas CSS tetap memakai awalan `pf-` (lihat profil-anak.css, dipakai
 * bersama oleh kedua halaman).
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import axios from 'axios'
import { useAuthStore } from '@/features/auth/store'
import { useAuthedBlobUrl } from '@/features/family/blob'
import { initialsOf, kidColorAt } from '@/features/family/model'
import type { ApiErrorBody } from '@/shared/api/types'

/** Pesan error dari server (kontrak: 422/409/404 dsb membalas {error:{code,message}}), atau fallback. */
export function apiMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const body = err.response?.data as ApiErrorBody | undefined
    if (body?.error?.message) return body.error.message
  }
  return fallback
}

export function apiStatus(err: unknown): number | undefined {
  return axios.isAxiosError(err) ? err.response?.status : undefined
}

export function apiCode(err: unknown): string | undefined {
  if (axios.isAxiosError(err)) {
    const body = err.response?.data as ApiErrorBody | undefined
    return body?.error?.code
  }
  return undefined
}

/** Di bawah lebar ini (tablet/ponsel) sidebar jadi laci, seperti AppLayout. */
const DRAWER_QUERY = '(max-width: 1023px)'

export function useIsDrawer(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(DRAWER_QUERY)
      mq.addEventListener('change', cb)
      return () => mq.removeEventListener('change', cb)
    },
    () => window.matchMedia(DRAWER_QUERY).matches,
    () => false,
  )
}

/** Pindahkan fokus ke elemen ini begitu `value` berubah dari kosong ke berisi. */
export function useFocusOnChange<T extends HTMLElement>(value: string) {
  const ref = useRef<T>(null)
  useEffect(() => {
    if (value) ref.current?.focus()
  }, [value])
  return ref
}

export const ICONS: Record<string, string> = {
  home: 'M3 11l9-7 9 7v9h-6v-6H9v6H3z',
  cal: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4',
  chart: 'M4 20V11M10 20V5M16 20v-6M2 20h20',
  book: 'M4 5h7v15H4zM13 5h7v15h-7z',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5v2a3 3 0 0 0 3 3M16 6h3v2a3 3 0 0 1-3 3M12 13v4M8 20h8',
  card: 'M3 6h18v13H3zM3 10h18',
  msg: 'M4 5h16v11H9l-5 4z',
  user: 'M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6',
  scale: 'M4 4h16v16H4zM8 10a4 4 0 0 1 8 0M12 10l2.5-2.5',
  school: 'M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5',
  heart: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z',
  skate: 'M4 14h12l3-3V6M4 14v2h15v-2M6 19a1.5 1.5 0 1 0 0 .1M11 19a1.5 1.5 0 1 0 0 .1M16 19a1.5 1.5 0 1 0 0 .1',
  folder: 'M3 7h6l2 2h10v10H3z',
  photo: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15 9a1.5 1.5 0 1 0 0 .1',
  contacts: 'M6 8a3 3 0 1 0 6 0a3 3 0 1 0-6 0M2 20c.8-3.5 3.5-5 7-5s6.2 1.5 7 5M15 6a3 3 0 1 1 3 5M18 15c2 .6 3.4 2.2 4 5',
  mail: 'M4 6h16v12H4zM4 6l8 7 8-7',
  // dari AtletHome.dc.html (desain v8) — ikon "Data kesehatan" di accordion Beranda.
  shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z',
}

export function Icon({ name, size = 16, stroke = '#1b1c1e', width = 1.8 }: { name: string; size?: number; stroke?: string; width?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      <path d={ICONS[name]} />
    </svg>
  )
}

/**
 * Gambar privat (dokumen/foto) via blob terautentikasi, dengan kerangka
 * (skeleton) selagi memuat dan role=alert + "Coba lagi" bila gagal.
 */
export function AuthedImage({
  path,
  alt,
  style,
}: {
  path: string
  alt: string
  style?: React.CSSProperties
}) {
  const { url, loading, error, retry } = useAuthedBlobUrl(path)
  if (loading) {
    return <div className="pf-skel" style={style} aria-hidden="true" />
  }
  if (error) {
    return (
      <div
        role="alert"
        style={{
          ...style,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          background: '#f4f4f4',
          fontSize: 11,
          color: '#6c6e70',
          textAlign: 'center',
          padding: 6,
          boxSizing: 'border-box',
        }}
      >
        <span>{error}</span>
        <button type="button" className="pf-btn-ghost" style={{ minHeight: 26, padding: '0 8px', fontSize: 11 }} onClick={retry}>
          Coba lagi
        </button>
      </div>
    )
  }
  if (!url) return null
  return <img src={url} alt={alt} style={style} />
}

/** Avatar bulat anak: foto sampul bila ada, inisial sebagai cadangan instan. */
export function KidAvatarCircle({
  size,
  fontSize,
  color,
  initials,
  path,
  testId,
}: {
  size: number
  fontSize: number
  color: string
  initials: string
  path: string | null
  testId?: string
}) {
  const { url } = useAuthedBlobUrl(path)
  const base: React.CSSProperties = { width: size, height: size, borderRadius: '50%', flex: 'none', display: 'grid', placeItems: 'center' }
  if (path && url) {
    return <img src={url} alt="" data-testid={testId} style={{ ...base, objectFit: 'cover' }} />
  }
  return (
    <span data-testid={testId} style={{ ...base, background: color, color: '#ffffff', fontSize, fontWeight: 600 }}>
      {initials}
    </span>
  )
}

/** Blok abu-abu generik untuk status memuat — ukuran tetap, tidak ada "layout jump". */
export function Skel({ width, height = 14, radius = 6 }: { width: number | string; height?: number; radius?: number }) {
  return <div className="pf-skel" style={{ width, height, borderRadius: radius }} aria-hidden="true" />
}

/** Status gagal generik (pesan server + tombol "Coba lagi" yang memuat ulang). */
export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="pf-card"
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 12, maxWidth: 420 }}
    >
      <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Gagal memuat</h2>
      <p style={{ margin: 0, fontSize: 14, color: '#6c6e70' }}>{message}</p>
      <button type="button" className="pf-btn-dark" onClick={onRetry}>
        Coba lagi
      </button>
    </div>
  )
}

// Item navigasi sidebar — item yang belum dibangun di fase ini tetap
// nonaktif dengan lencana "SEGERA"; "Riwayat lomba" kini aktif (kontrak
// Riwayat lomba §FE: "enable the sidebar item with aria-current").
export const NAV_ITEMS: Array<{ label: string; icon: string; href: string | null }> = [
  { label: 'Beranda', icon: 'home', href: '/beranda' },
  { label: 'Pendaftaran', icon: 'folder', href: '/daftar' },
  { label: 'Jadwal latihan', icon: 'cal', href: '/jadwal-latihan' },
  { label: 'Progres', icon: 'chart', href: null },
  { label: 'Komposisi tubuh', icon: 'scale', href: '/komposisi-tubuh' },
  { label: 'Riwayat lomba', icon: 'trophy', href: '/riwayat-lomba' },
  { label: 'Kelas saya', icon: 'book', href: null },
  { label: 'Pembayaran', icon: 'card', href: '/pembayaran' },
  { label: 'Pesan', icon: 'msg', href: null },
  { label: 'Profil', icon: 'user', href: '/profil-anak' },
]

/** Sidebar atlet (sama persis di semua halaman orang tua) — `active` adalah label item saat ini. */
export function Sidebar({ athletes, active }: { athletes: Array<{ is_self: boolean }>; active: string }) {
  const user = useAuthStore((s) => s.user)
  const allSelf = athletes.length > 0 && athletes.every((a) => a.is_self)
  const subtitle = allSelf ? 'ATLET' : `ORANG TUA · ${athletes.length} ANAK`
  return (
    <aside className="pf-sb">
      <a href="/" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '4px 8px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <span style={{ fontSize: 14, fontWeight: 600, letterSpacing: '0.14em' }}>ALLSTAR</span>
          <span className="pf-mono" style={{ fontSize: 10, color: '#6c6e70' }}>AKADEMI ATLET</span>
        </div>
      </a>
      <nav className="pf-sb-nav" aria-label="Menu atlet">
        {NAV_ITEMS.map((item) => {
          const current = item.label === active
          if (!item.href) {
            return (
              <span key={item.label} className="pf-nav-disabled">
                <Icon name={item.icon} size={19} stroke="#a3a5a7" width={1.6} />
                <span style={{ flex: 1 }}>{item.label}</span>
                <span className="pf-mono" style={{ fontSize: 10, color: '#a3a5a7' }}>SEGERA</span>
              </span>
            )
          }
          return (
            <a
              key={item.label}
              href={item.href}
              aria-current={current ? 'page' : undefined}
              style={{
                background: current ? '#ffffff' : 'transparent',
                boxShadow: current ? '0 1px 2px rgba(27,28,30,0.06)' : 'none',
                fontWeight: current ? 600 : 400,
                color: current ? '#1b1c1e' : '#4a4c4e',
              }}
            >
              <Icon name={item.icon} size={19} stroke="currentColor" width={1.6} />
              <span style={{ flex: 1 }}>{item.label}</span>
            </a>
          )
        })}
      </nav>
      <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ background: '#f4f4f4', border: '1px solid #e2e3e3', borderRadius: 16, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span className="pf-mono" style={{ fontSize: 10, letterSpacing: '0.08em', color: '#6c6e70' }}>AKUN ORANG TUA</span>
          <span style={{ fontSize: 12, lineHeight: 1.5, color: '#4a4c4e' }}>Satu akun untuk semua anak. Pilih anak di atas halaman untuk melihat dan mengubah profilnya.</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 8px' }}>
          <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#1b1c1e', color: '#ffffff', display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 600, flex: 'none' }}>
            {initialsOf(user?.name ?? '')}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 500 }}>{user?.name}</div>
            <div className="pf-mono" style={{ fontSize: 10, color: '#6c6e70' }}>{subtitle}</div>
          </div>
        </div>
      </div>
    </aside>
  )
}

export interface KidPickerItem {
  id: string
  first_name: string
  initials: string
  cover_photo_id?: string | null
}

/** Pemilih anak (chip group) di header — sama di semua halaman orang tua, hanya tampil bila >1 anak. */
export function KidPicker({
  list,
  activeId,
  onSelect,
}: {
  list: KidPickerItem[]
  activeId: string
  onSelect: (id: string) => void
}) {
  if (list.length <= 1) return null
  return (
    <div role="group" aria-label="Pilih anak" style={{ display: 'flex', gap: 4, padding: 4, background: '#ffffff', border: '1px solid #e2e3e3', borderRadius: 16 }}>
      {list.map((k, i) => {
        const on = k.id === activeId
        return (
          <button
            key={k.id}
            type="button"
            aria-pressed={on}
            onClick={() => onSelect(k.id)}
            style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 40, padding: '0 14px 0 6px', borderRadius: 12, border: 0, background: on ? '#1b1c1e' : 'transparent', color: on ? '#ffffff' : '#1b1c1e', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 600 }}
          >
            <KidAvatarCircle
              size={28}
              fontSize={11}
              color={kidColorAt(i)}
              initials={k.initials}
              path={k.cover_photo_id ? `/family/athletes/${k.id}/photos/${k.cover_photo_id}/file?size=thumb` : null}
              testId={`kid-avatar-chip-${k.id}`}
            />
            {k.first_name}
          </button>
        )
      })}
    </div>
  )
}

export interface DrawerControls {
  isDrawer: boolean
  drawerOpen: boolean
  setDrawerOpen: (v: boolean) => void
  drawerPanelRef: React.RefObject<HTMLDivElement | null>
  drawerToggleRef: React.RefObject<HTMLButtonElement | null>
}

/**
 * Laci navigasi (<=1023px), pola dialog modal APG: pindahkan fokus ke
 * elemen terfokus pertama saat dibuka, jebak Tab/Shift+Tab, Escape
 * menutup, kunci gulir latar belakang, kembalikan fokus ke "☰ Menu".
 */
export function useAthleteDrawer(): DrawerControls {
  const isDrawer = useIsDrawer()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const drawerPanelRef = useRef<HTMLDivElement | null>(null)
  const drawerToggleRef = useRef<HTMLButtonElement | null>(null)
  const drawerWasOpenRef = useRef(false)

  function drawerFocusables(panel: HTMLElement): HTMLElement[] {
    return Array.from(
      panel.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    )
  }

  useEffect(() => {
    if (!isDrawer || !drawerOpen) return
    const panel = drawerPanelRef.current
    if (!panel) return
    const items = drawerFocusables(panel)
    items[0]?.focus()

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        setDrawerOpen(false)
        return
      }
      if (e.key !== 'Tab' || !panel) return
      const items = drawerFocusables(panel)
      if (items.length === 0) return
      const first = items[0]
      const last = items[items.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [isDrawer, drawerOpen])

  useEffect(() => {
    if (drawerWasOpenRef.current && !drawerOpen) {
      drawerToggleRef.current?.focus()
    }
    drawerWasOpenRef.current = drawerOpen
  }, [drawerOpen])

  return { isDrawer, drawerOpen, setDrawerOpen, drawerPanelRef, drawerToggleRef }
}
