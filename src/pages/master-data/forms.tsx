import { useState } from 'react'
import { ModalShell, primaryButton, secondaryButton } from '@/pages/categories/components/ModalShell'
import { apiMessage } from '@/pages/curriculum/model'

// ── Delete / switch off ────────────────────────────────────────────────────
// Only DeleteDialog remains here: the KurikulumTab (./tabs.tsx) still uses
// it for curriculum categories. Level/Program/Kategori/Tempat moved to the
// design's inline delete confirm, see ./card-ui.tsx InlineConfirm.

interface DeleteProps {
  name: string
  /** Why it cannot be deleted; null when nothing points at it. */
  blocked: string | null
  active: boolean
  onDelete: () => Promise<unknown>
  onDeactivate: () => Promise<unknown>
  onClose: () => void
}

/** Design v3 rule: data in use is switched off, never deleted. */
export function DeleteDialog({ name, blocked, active, onDelete, onDeactivate, onClose }: DeleteProps) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const run = async (action: () => Promise<unknown>) => {
    setError(null)
    setBusy(true)
    try {
      await action()
      onClose()
    } catch (err) {
      setError(apiMessage(err, 'Gagal. Coba lagi.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <ModalShell title={`Hapus ${name}?`} onClose={onClose} maxWidth={460}>
      <p className={`md-note${blocked ? ' md-note--warn' : ' md-note--danger'}`} role="status">
        {blocked ?? `Hapus ${name} permanen? Data ini belum dipakai di mana pun.`}
      </p>
      {error && (
        <p role="alert" className="md-alert">
          {error}
        </p>
      )}
      <div className="md-form-actions">
        <button type="button" className="md-dlg-btn" style={secondaryButton} onClick={onClose}>
          Batal
        </button>
        {blocked ? (
          active && (
            <button
              type="button"
              className="md-dlg-btn"
              style={primaryButton}
              disabled={busy}
              onClick={() => run(onDeactivate)}
            >
              Nonaktifkan
            </button>
          )
        ) : (
          <button
            type="button"
            className="md-dlg-btn"
            style={primaryButton}
            disabled={busy}
            onClick={() => run(onDelete)}
          >
            Hapus permanen
          </button>
        )}
      </div>
    </ModalShell>
  )
}
