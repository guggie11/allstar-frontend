import { useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ChevronRight, Pencil, Plus, Search, Trash2 } from 'lucide-react'

export interface TableRow {
  id: string
  parentId: string | null
  name: string
  /** Small mono line under the name ("10 subkategori", "belum dipakai"). */
  hint: string
  color: string | null
  col1: ReactNode
  col2: ReactNode
  active: boolean
  canUp: boolean
  canDown: boolean
  /** Rows nested under this one; parents get a fold arrow and "add child". */
  childCount: number
  isParent: boolean
}

interface Props {
  title: string
  description: string
  addLabel: string
  columns: [string, string, string]
  rows: TableRow[]
  childWord?: string
  canCreate: boolean
  canUpdate: boolean
  canDelete: boolean
  busy?: boolean
  onAdd: () => void
  onAddChild?: (row: TableRow) => void
  onEdit: (row: TableRow) => void
  onToggle: (row: TableRow) => void
  onMove: (row: TableRow, direction: -1 | 1) => void
  onDelete: (row: TableRow) => void
}

/**
 * The Master data table (design v3, board 11): parents with folded children,
 * a status switch, and up / down / edit / delete per row. Every tab uses it
 * so the five lists behave the same way.
 */
export function MasterTable(props: Props) {
  const { rows, canUpdate, canDelete, canCreate } = props
  const [query, setQuery] = useState('')
  const [folded, setFolded] = useState<Record<string, boolean>>({})

  const q = query.trim().toLowerCase()
  const byId = new Map(rows.map((r) => [r.id, r]))
  const matches = (r: TableRow) =>
    !q ||
    r.name.toLowerCase().includes(q) ||
    (r.parentId !== null && (byId.get(r.parentId)?.name.toLowerCase().includes(q) ?? false)) ||
    rows.some((c) => c.parentId === r.id && c.name.toLowerCase().includes(q))
  const visible = rows.filter(
    (r) => matches(r) && (r.parentId === null || q !== '' || !folded[r.parentId]),
  )
  const active = rows.filter((r) => r.active).length
  // Flat lists (disciplines, venues, programs) need no fold column.
  const nested = rows.some((r) => r.isParent)

  return (
    <section className="md-panel" aria-label={props.title}>
      <header className="md-panel__head">
        <div>
          <h2 className="md-panel__title">{props.title}</h2>
          <p className="md-panel__desc">{props.description}</p>
        </div>
        <div className="md-panel__tools">
          <label className="md-search">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              placeholder="Cari…"
              aria-label={`Cari ${props.title.toLowerCase()}`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {canCreate && (
            <button className="md-btn md-btn--primary" onClick={props.onAdd}>
              <Plus size={15} /> {props.addLabel}
            </button>
          )}
        </div>
      </header>

      <div className="md-table" role="table" aria-label={props.title}>
        <div className="md-tr md-tr--head" role="row">
          <span role="columnheader">{props.columns[0]}</span>
          <span role="columnheader" className="md-col1">{props.columns[1]}</span>
          <span role="columnheader" className="md-col2">{props.columns[2]}</span>
          <span role="columnheader">STATUS</span>
          <span role="columnheader" className="md-right">AKSI</span>
        </div>

        {visible.map((r) => {
          const isFolded = !!folded[r.id] && q === ''
          return (
            <div
              key={r.id}
              role="row"
              className={`md-tr${r.parentId ? ' md-tr--child' : ''}${r.active ? '' : ' md-tr--off'}`}
            >
              <span role="cell" className="md-name">
                {r.isParent ? (
                  <button
                    className="md-fold"
                    aria-expanded={!isFolded}
                    aria-label={`${isFolded ? 'Buka' : 'Tutup'} ${r.name}`}
                    onClick={() => setFolded((f) => ({ ...f, [r.id]: !f[r.id] }))}
                  >
                    <ChevronRight size={15} style={{ transform: isFolded ? 'none' : 'rotate(90deg)' }} />
                  </button>
                ) : (
                  nested && !r.parentId && <span className="md-fold-gap" />
                )}
                {r.color && <span className="md-dot" style={{ background: r.color }} />}
                <span className="md-name__text">
                  <span className={`md-name__main${r.parentId ? '' : ' md-name__main--top'}`}>
                    {r.name}
                  </span>
                  <span className="md-name__hint">{r.hint}</span>
                  {/* Narrow screens drop the last text column; keep it readable here. */}
                  {r.col2 && (
                    <span className="md-name__extra" aria-hidden="true">
                      {r.col2}
                    </span>
                  )}
                </span>
              </span>
              <span role="cell" className="md-col1">{r.col1}</span>
              <span role="cell" className="md-col2">{r.col2}</span>
              <span role="cell">
                <button
                  role="switch"
                  aria-checked={r.active}
                  aria-label={`${r.name} ${r.active ? 'aktif' : 'nonaktif'}`}
                  className={`md-switch${r.active ? ' md-switch--on' : ''}`}
                  disabled={!canUpdate || props.busy}
                  onClick={() => props.onToggle(r)}
                >
                  <span />
                </button>
              </span>
              <span role="cell" className="md-actions">
                {r.isParent && canCreate && props.onAddChild && (
                  <button
                    className="md-icon"
                    aria-label={`Tambah ${props.childWord ?? ''} di ${r.name}`}
                    title={`Tambah ${props.childWord ?? ''}`}
                    onClick={() => props.onAddChild?.(r)}
                  >
                    <Plus size={14} />
                  </button>
                )}
                {canUpdate && (
                  <>
                    <button
                      className="md-icon"
                      aria-label={`Naikkan ${r.name}`}
                      title="Naikkan"
                      disabled={!r.canUp || props.busy}
                      onClick={() => props.onMove(r, -1)}
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      className="md-icon"
                      aria-label={`Turunkan ${r.name}`}
                      title="Turunkan"
                      disabled={!r.canDown || props.busy}
                      onClick={() => props.onMove(r, 1)}
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      className="md-icon"
                      aria-label={`Ubah ${r.name}`}
                      title="Ubah"
                      onClick={() => props.onEdit(r)}
                    >
                      <Pencil size={14} />
                    </button>
                  </>
                )}
                {canDelete && (
                  <button
                    className="md-icon"
                    aria-label={`Hapus ${r.name}`}
                    title="Hapus"
                    onClick={() => props.onDelete(r)}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </span>
            </div>
          )
        })}
        {visible.length === 0 && (
          <p className="md-empty">{q ? `Tidak ada yang cocok dengan "${query}".` : 'Belum ada data.'}</p>
        )}
      </div>

      <p className="md-foot">
        {rows.length} BARIS · {active} AKTIF · {rows.length - active} NONAKTIF
      </p>
    </section>
  )
}
