import { useState, type ReactNode } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { apiMessage } from '@/pages/curriculum/model'

/** role=switch active/inactive toggle, design v7 board 5.3 style (reuses .md-switch CSS). */
export function ActiveSwitch({
  active,
  label,
  onToggle,
  disabled,
}: {
  active: boolean
  label: string
  onToggle: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={active}
      aria-label={label}
      className={`md-switch${active ? ' md-switch--on' : ''}`}
      disabled={disabled}
      onClick={onToggle}
    >
      <span />
    </button>
  )
}

/** A multi/single-select toggle pill, design "+ Nama" / "✓ Nama" chip. */
export function Chip({ label, on, onToggle, disabled }: { label: string; on: boolean; onToggle: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className={`mdc-chip${on ? ' mdc-chip--on' : ''}`}
      disabled={disabled}
      onClick={onToggle}
    >
      {on ? '✓' : '+'} {label}
    </button>
  )
}

export function IconBtn({ label, onClick, children, disabled }: { label: string; onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" className="md-icon" aria-label={label} title={label} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  )
}

export function EditIconBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <IconBtn label={label} onClick={onClick}>
      <Pencil size={14} />
    </IconBtn>
  )
}

export function DeleteIconBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <IconBtn label={label} onClick={onClick}>
      <Trash2 size={14} />
    </IconBtn>
  )
}

/**
 * Inline delete confirm (design v7 board 5.3): amber "masih dipakai/punya …"
 * block when the row is in use (only Nonaktifkan offered), red "Hapus
 * permanen?" otherwise — rendered in place of the row, not a modal.
 */
export function InlineConfirm({
  okText,
  blockText,
  onConfirm,
  onDeactivate,
  onCancel,
}: {
  okText: string
  blockText: string | null
  onConfirm: () => Promise<unknown>
  onDeactivate: () => Promise<unknown>
  onCancel: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const run = async (action: () => Promise<unknown>) => {
    setError(null)
    setBusy(true)
    try {
      await action()
      onCancel()
    } catch (e) {
      setError(apiMessage(e, 'Gagal. Coba lagi.'))
    } finally {
      setBusy(false)
    }
  }
  const blocked = !!blockText
  return (
    <div role="alert" className={`mdc-confirm${blocked ? ' mdc-confirm--warn' : ' mdc-confirm--danger'}`}>
      <p className="mdc-confirm__text">{blocked ? blockText : okText}</p>
      {error && <p className="md-alert">{error}</p>}
      <div className="mdc-confirm__actions">
        {blocked ? (
          <button type="button" className="md-dlg-btn mdc-btn--danger" disabled={busy} onClick={() => run(onDeactivate)}>
            Nonaktifkan
          </button>
        ) : (
          <button type="button" className="md-dlg-btn mdc-btn--danger" disabled={busy} onClick={() => run(onConfirm)}>
            Ya, hapus
          </button>
        )}
        <button type="button" className="md-dlg-btn mdc-btn--ghost" onClick={onCancel}>
          Tutup
        </button>
      </div>
    </div>
  )
}

/** Simpan / Batal pair at the bottom of an inline edit form. */
export function FormActions({ onCancel, busy, submitLabel }: { onCancel: () => void; busy: boolean; submitLabel: string }) {
  return (
    <div className="mdc-form-actions">
      <button type="submit" className="md-dlg-btn mdc-btn--primary" disabled={busy}>
        {busy ? 'Menyimpan…' : submitLabel}
      </button>
      <button type="button" className="md-dlg-btn mdc-btn--ghost" onClick={onCancel}>
        Batal
      </button>
    </div>
  )
}

/** Card list shell: title, "+ Tambah" button, optional filter row, children (add form + item cards). */
export function CardSection({
  title,
  description,
  addLabel,
  canCreate,
  onAdd,
  filters,
  children,
}: {
  title: string
  description: string
  addLabel: string
  canCreate: boolean
  onAdd: () => void
  filters?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="mdc-panel" aria-label={title}>
      <div className="mdc-panel__head">
        <div>
          <h2 className="mdc-panel__title">{title}</h2>
          <p className="md-panel__desc">{description}</p>
        </div>
        {canCreate && (
          <button type="button" className="md-btn md-btn--primary mdc-add" onClick={onAdd}>
            ＋ {addLabel}
          </button>
        )}
      </div>
      {filters}
      {children}
    </section>
  )
}
