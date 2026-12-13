import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { create } from 'zustand'
import { Loader2, LogOut } from 'lucide-react'
import { toast } from 'sonner'
import { useLogout } from './queries'

const FONT = "'Geist', Helvetica, Arial, sans-serif"

/** One confirmation for the whole app; any "Keluar" button opens it. */
export const useSignOutDialog = create<{ open: boolean; show: () => void; hide: () => void }>()((set) => ({
  open: false,
  show: () => set({ open: true }),
  hide: () => set({ open: false }),
}))

/**
 * Confirmation before signing out. Small and quick: Enter confirms (focus
 * starts on "Keluar"), Esc / Batal / a click outside cancels, and focus goes
 * back to the button that opened it.
 */
export function SignOutDialog() {
  const open = useSignOutDialog((s) => s.open)
  const onClose = useSignOutDialog((s) => s.hide)
  const navigate = useNavigate()
  const logout = useLogout()
  const confirmRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const pending = logout.isPending
  // Read inside the key handler without re-running the effect: re-running it
  // would bounce focus to the opener while the request is in flight.
  const pendingRef = useRef(false)
  pendingRef.current = pending

  useEffect(() => {
    if (!open) return
    const opener = document.activeElement as HTMLElement | null
    confirmRef.current?.focus()
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !pendingRef.current) {
        e.preventDefault()
        onClose()
      }
      // Keep Tab inside the two buttons while the dialog is open.
      if (e.key === 'Tab' && dialogRef.current) {
        const buttons = [
          ...dialogRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), [tabindex]:not([tabindex="-1"])'),
        ]
        if (buttons.length === 0) return
        const first = buttons[0]
        const last = buttons[buttons.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
      if (opener && document.contains(opener)) opener.focus()
    }
  }, [open, onClose])

  if (!open) return null

  async function confirm() {
    let serverOk = true
    try {
      await logout.mutateAsync()
    } catch {
      // Server unreachable or session already expired: useLogout still clears
      // the browser session in onSettled, so carry on to the login page.
      serverOk = false
    }
    onClose()
    void navigate('/login', { replace: true })
    toast.success(
      serverOk
        ? 'Kamu sudah keluar. Sampai jumpa di latihan berikutnya!'
        : 'Kamu sudah keluar dari perangkat ini.',
    )
  }

  return (
    <div
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !pending) onClose()
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        background: 'rgba(27,28,30,0.32)',
        display: 'grid',
        placeItems: 'center',
        padding: 16,
        animation: 'signout-fade 140ms ease-out',
      }}
    >
      <style>{`@keyframes signout-fade{from{opacity:0}to{opacity:1}}@keyframes signout-rise{from{opacity:0;transform:translateY(8px) scale(.98)}to{opacity:1;transform:none}}@media (prefers-reduced-motion: reduce){[data-signout]{animation:none!important}}`}</style>
      <div
        ref={dialogRef}
        data-signout
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="signout-title"
        aria-describedby="signout-desc"
        style={{
          width: '100%',
          maxWidth: 380,
          boxSizing: 'border-box',
          background: '#ffffff',
          border: '1px solid #e2e3e3',
          borderRadius: 20,
          padding: 24,
          boxShadow: '0 24px 48px -12px rgba(27,28,30,0.25)',
          fontFamily: FONT,
          color: '#1b1c1e',
          animation: 'signout-rise 180ms cubic-bezier(.2,.7,.2,1)',
        }}
      >
        <div
          aria-hidden="true"
          style={{ width: 44, height: 44, borderRadius: 14, background: '#fdece8', color: '#c0402a', display: 'grid', placeItems: 'center', marginBottom: 16 }}
        >
          <LogOut size={20} />
        </div>
        <h2 id="signout-title" style={{ margin: 0, fontSize: 18, fontWeight: 600, letterSpacing: '-0.01em' }}>
          Keluar dari ALLSTAR?
        </h2>
        <p id="signout-desc" style={{ margin: '8px 0 24px', fontSize: 14, lineHeight: '20px', color: '#6c6e70' }}>
          Kamu perlu masuk lagi untuk melihat jadwal dan progres latihan.
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            style={{
              minHeight: 44,
              padding: '0 18px',
              borderRadius: 12,
              border: '1px solid #dcdddd',
              background: '#ffffff',
              color: '#1b1c1e',
              fontFamily: FONT,
              fontSize: 14,
              fontWeight: 500,
              cursor: pending ? 'not-allowed' : 'pointer',
            }}
          >
            Batal
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={() => void confirm()}
            disabled={pending}
            aria-busy={pending || undefined}
            style={{
              minHeight: 44,
              minWidth: 112,
              padding: '0 18px',
              borderRadius: 12,
              border: 0,
              background: 'var(--color-primary, #d8452a)',
              color: '#ffffff',
              fontFamily: FONT,
              fontSize: 14,
              fontWeight: 600,
              cursor: pending ? 'progress' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
            }}
          >
            {pending && <Loader2 size={16} className="animate-spin" aria-hidden />}
            {pending ? 'Keluar…' : 'Keluar'}
          </button>
        </div>
      </div>
    </div>
  )
}
