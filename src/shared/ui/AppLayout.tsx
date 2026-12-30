import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useLocation } from 'react-router-dom'
import { Menu, Search } from 'lucide-react'
import { Sidebar } from './Sidebar'
import { NotificationBell } from './NotificationBell'
import { UserMenu } from './UserMenu'
import { SignOutDialog } from '@/features/auth/SignOut'
import { useThemeStore } from '@/shared/config/theme'
import { ADMIN_TABS, adminTitleFor } from '@/pages/administration/tabs'
import './app-layout.css'

interface AppLayoutProps {
  children: React.ReactNode
}

/** Below this width (phones, iPad portrait) the sidebar becomes a drawer. */
const DRAWER_QUERY = '(max-width: 1023px)'

function useIsDrawer(): boolean {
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

function getPageTitle(pathname: string, search: string): string {
  // The console is one route with four areas, so the tab decides the label.
  if (pathname.startsWith('/administration')) {
    return adminTitleFor(new URLSearchParams(search).get('tab') ?? ADMIN_TABS[0].id)
  }

  const map: Record<string, string> = {
    '/dashboard': 'Dashboard',
    '/users': 'Users',
    '/roles': 'Role & izin',
    '/menus': 'Menu Management',
    '/audit-logs': 'Audit Log',
    '/settings': 'App Settings',
    '/profile': 'Profile',
    '/training': 'Kelola pelatihan',
    '/anggota': 'Anggota',
    '/studio': 'Pelatihan studio',
    '/coaches': 'Coach & pegawai',
    '/master-data': 'Master data',
    '/pendaftaran': 'Proses pendaftaran',
    '/coach': 'Beranda',
    '/sesi-latihan': 'Sesi latihan',
    '/keuangan/tarif': 'Tarif',
    '/keuangan/honor': 'Honor & gaji',
    '/honor-saya': 'Honor & pengajuan',
  }
  for (const [path, title] of Object.entries(map)) {
    if (pathname.startsWith(path)) return title
  }
  return 'ALLSTAR'
}

/** Off-canvas sidebar for phones and tablets: Esc, the backdrop or a nav tap closes it. */
function SidebarDrawer({
  open,
  onClose,
  returnFocusTo,
}: {
  open: boolean
  onClose: () => void
  returnFocusTo: React.RefObject<HTMLButtonElement | null>
}) {
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const opener = returnFocusTo.current
    panelRef.current?.querySelector<HTMLElement>('button, a[href]')?.focus()
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
      // Safari does not focus a tapped button, so return to the menu button explicitly.
      if (opener && document.contains(opener)) opener.focus()
    }
  }, [open, onClose, returnFocusTo])

  return (
    <div className="al-drawer" data-open={open || undefined}>
      <div className="al-drawer__backdrop" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        id="app-drawer"
        className="al-drawer__panel"
        role="dialog"
        aria-modal="true"
        aria-label="Menu navigasi"
        inert={!open}
      >
        <Sidebar variant="drawer" onClose={onClose} />
      </div>
    </div>
  )
}

export function AppLayout({ children }: AppLayoutProps) {
  const location = useLocation()
  const { appName } = useThemeStore()
  const title = getPageTitle(location.pathname, location.search)
  const isDrawer = useIsDrawer()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const closeDrawer = useRef(() => setDrawerOpen(false)).current

  // Navigating (a menu tap) closes the drawer; so does growing to desktop width.
  // Adjusting state during render is React's documented pattern for this.
  const [seenPath, setSeenPath] = useState(location.pathname + location.search)
  const pathKey = location.pathname + location.search
  if (seenPath !== pathKey) {
    setSeenPath(pathKey)
    setDrawerOpen(false)
  }
  if (!isDrawer && drawerOpen) setDrawerOpen(false)

  return (
    <div className="al">
      {isDrawer ? (
        <SidebarDrawer open={drawerOpen} onClose={closeDrawer} returnFocusTo={menuButtonRef} />
      ) : (
        <div className="al-rail">
          <Sidebar />
        </div>
      )}

      {/* Main area */}
      {/* While the drawer is open the page behind it is inert: Tab stays in the menu. */}
      <div className="al-main" inert={drawerOpen}>
        {/* Topbar */}
        <header className="al-top">
          {isDrawer && (
            <button
              ref={menuButtonRef}
              type="button"
              className="al-icon-btn"
              aria-label="Buka menu"
              aria-expanded={drawerOpen}
              aria-controls="app-drawer"
              onClick={() => setDrawerOpen(true)}
            >
              <Menu size={20} aria-hidden />
            </button>
          )}

          {/* Breadcrumb / title */}
          <div className="al-crumb">
            <span className="al-crumb__app">{appName}</span>
            <span className="al-crumb__sep" aria-hidden="true">
              /
            </span>
            <span className="al-crumb__title">{title}</span>
          </div>

          {/* Search bar — centered (hidden on phones) */}
          <div className="al-search-wrap">
            <label className="al-search">
              <Search size={14} aria-hidden style={{ color: '#a3a5a7', flexShrink: 0 }} />
              <span className="al-sr">Cari</span>
              <input placeholder="Search..." />
              <span className="al-search__kbd" aria-hidden="true">
                ⌘K
              </span>
            </label>
          </div>

          {/* Right actions */}
          <div className="al-actions">
            <div className="al-bell">
              <NotificationBell />
            </div>
            <UserMenu />
          </div>
        </header>

        {/* Content */}
        <main className="al-content">
          <div className="al-content__inner">{children}</div>
        </main>
      </div>
      <SignOutDialog />
    </div>
  )
}
