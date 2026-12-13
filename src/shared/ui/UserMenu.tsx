import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { LogOut, User } from 'lucide-react'
import { useAuthStore } from '@/features/auth/store'
import { SignOutDialog } from '@/features/auth/SignOut'
import type { UserDetail } from '@/shared/api/types'

const FONT = "'Geist', Helvetica, Arial, sans-serif"

/** Avatar in the top bar: opens a small menu with Profile and sign out. */
export function UserMenu() {
  const user = useAuthStore((s) => s.user)
  const userDetail = user as unknown as UserDetail | null
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [signOutOpen, setSignOutOpen] = useState(false)
  const closeSignOut = useCallback(() => setSignOutOpen(false), [])
  const wrapRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const itemsRef = useRef<HTMLButtonElement[]>([])

  const initials = user?.name
    ? user.name.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 2)
    : '?'

  useEffect(() => {
    if (!open) return
    itemsRef.current[0]?.focus()
    function onDown(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  function onMenuKey(e: React.KeyboardEvent) {
    const items = itemsRef.current.filter(Boolean)
    const i = items.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const next = e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length
      items[next]?.focus()
    } else if (e.key === 'Tab') {
      setOpen(false)
    }
  }

  const itemStyle: React.CSSProperties = {
    width: '100%',
    minHeight: 40,
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '0 12px',
    border: 0,
    borderRadius: 10,
    background: 'transparent',
    fontFamily: FONT,
    fontSize: 14,
    color: '#1b1c1e',
    textAlign: 'left',
    cursor: 'pointer',
  }

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <button
        ref={buttonRef}
        type="button"
        aria-label={user ? `Menu akun — ${user.name}` : 'Menu akun'}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls="user-menu"
        onClick={() => setOpen((o) => !o)}
        style={{
          width: 38,
          height: 38,
          padding: 0,
          borderRadius: '50%',
          border: 0,
          background: '#dcdddd',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#4a4c4e',
          fontFamily: FONT,
          fontSize: 13,
          fontWeight: 600,
          cursor: 'pointer',
          overflow: 'hidden',
          flexShrink: 0,
          boxShadow: open ? '0 0 0 2px #ffffff, 0 0 0 4px var(--color-primary)' : 'none',
        }}
      >
        {userDetail?.avatar
          ? <img src={userDetail.avatar} style={{ width: 38, height: 38, objectFit: 'cover', borderRadius: '50%' }} alt="" />
          : initials}
      </button>

      {open && (
        <div
          id="user-menu"
          role="menu"
          aria-label="Menu akun"
          onKeyDown={onMenuKey}
          style={{
            position: 'absolute',
            right: 0,
            top: 'calc(100% + 8px)',
            zIndex: 50,
            width: 240,
            boxSizing: 'border-box',
            background: '#ffffff',
            border: '1px solid #e2e3e3',
            borderRadius: 16,
            padding: 6,
            boxShadow: '0 16px 32px -12px rgba(27,28,30,0.22)',
            fontFamily: FONT,
          }}
        >
          {user && (
            <div style={{ padding: '8px 12px 10px', borderBottom: '1px solid #f2f2f2', marginBottom: 4 }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: '#1b1c1e', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user.name}
              </div>
              <div style={{ fontSize: 12, color: '#6c6e70', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user.email}</div>
            </div>
          )}
          <button
            ref={(el) => {
              if (el) itemsRef.current[0] = el
            }}
            type="button"
            role="menuitem"
            style={itemStyle}
            onMouseEnter={(e) => (e.currentTarget.style.background = '#f4f4f4')}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
            onClick={() => {
              setOpen(false)
              void navigate('/profile')
            }}
          >
            <User size={16} aria-hidden style={{ color: '#6c6e70' }} />
            Profil saya
          </button>
          <button
            ref={(el) => {
              if (el) itemsRef.current[1] = el
            }}
            type="button"
            role="menuitem"
            aria-haspopup="dialog"
            style={{ ...itemStyle, color: '#c0402a' }}
            onMouseEnter={(e) => (e.currentTarget.style.background = '#fdece8')}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
            onClick={() => {
              setOpen(false)
              buttonRef.current?.focus()
              setSignOutOpen(true)
            }}
          >
            <LogOut size={16} aria-hidden />
            Keluar
          </button>
        </div>
      )}

      <SignOutDialog open={signOutOpen} onClose={closeSignOut} />
    </div>
  )
}
