import { useState } from 'react'
import * as Lucide from 'lucide-react'
import {
  ArrowDown,
  ArrowUp,
  Check,
  FolderTree,
  ListOrdered,
  Pencil,
  Plus,
  type LucideIcon,
} from 'lucide-react'
import {
  type CurriculumCategory,
  type CurriculumCategoryNode,
  useCurriculumCategories,
  useReorderCurriculum,
} from '@/features/curriculum/queries'
import { usePermission } from '@/features/auth/usePermission'
import { primaryButton, secondaryButton } from '@/pages/categories/components/ModalShell'
import { CurriculumCategoryModal } from './components/CurriculumCategoryModal'
import { DEFAULT_COLOR, apiMessage, measurementLabel, moved } from './model'
import './curriculum.css'

type FormState = {
  edit: CurriculumCategory | null
  parent: CurriculumCategoryNode | null
  childCount: number
}

function iconFor(name: string | null): LucideIcon {
  const icon = name ? (Lucide as unknown as Record<string, LucideIcon>)[name] : undefined
  return icon ?? FolderTree
}

export function CurriculumCategoriesPage() {
  const { data: categories = [], isLoading, isError } = useCurriculumCategories()
  const canCreate = usePermission('curriculum.create')
  const canUpdate = usePermission('curriculum.update')

  const reorder = useReorderCurriculum()
  const [form, setForm] = useState<FormState | null>(null)
  // Reordering is a mode, not a pair of arrows on every row: most visits only
  // read the list, and a row of five buttons buries the names.
  const [ordering, setOrdering] = useState(false)
  const [orderError, setOrderError] = useState<string | null>(null)

  const subCount = categories.reduce((n, c) => n + c.children.length, 0)

  const move = async (list: CurriculumCategory[], index: number, direction: -1 | 1) => {
    const next = moved(list, index, direction)
    if (!next || reorder.isPending) return
    setOrderError(null)
    try {
      await reorder.mutateAsync(next)
    } catch (e) {
      // The list is refetched either way, so the screen shows what was saved.
      setOrderError(
        `${apiMessage(e, 'Koneksi bermasalah.')} Urutan belum tersimpan semua; ` +
          'daftar di bawah menampilkan urutan yang tersimpan di server.',
      )
    }
  }

  const rowControl = (
    row: CurriculumCategory,
    list: CurriculumCategory[],
    index: number,
    edit: FormState,
  ) => {
    // Checked first: the arrows write too, so they need the same right.
    if (!canUpdate) return null
    if (ordering) {
      return (
        <div className="cc-actions">
          <button
            className="cc-icon-btn"
            onClick={() => move(list, index, -1)}
            disabled={index === 0 || reorder.isPending}
            aria-label={`Naikkan ${row.name}`}
            title="Naikkan"
          >
            <ArrowUp size={14} />
          </button>
          <button
            className="cc-icon-btn"
            onClick={() => move(list, index, 1)}
            disabled={index === list.length - 1 || reorder.isPending}
            aria-label={`Turunkan ${row.name}`}
            title="Turunkan"
          >
            <ArrowDown size={14} />
          </button>
        </div>
      )
    }
    return (
      <div className="cc-actions">
        <button
          className="cc-icon-btn"
          onClick={() => setForm(edit)}
          aria-label={`Ubah ${row.name}`}
          title="Ubah"
        >
          <Pencil size={14} />
        </button>
      </div>
    )
  }

  return (
    <div className="cc-page">
      <header className="cc-header">
        <div>
          <p className="cc-eyebrow">KURIKULUM</p>
          <h1 className="cc-title">Kategori kurikulum</h1>
          <p className="cc-subtitle">
            {categories.length} kategori · {subCount} subkategori. Setiap materi latihan masuk
            ke satu subkategori.
          </p>
        </div>
        <div className="cc-header__actions">
          {canUpdate && categories.length > 0 && (
            <button
              style={{
                ...secondaryButton,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                ...(ordering ? { color: 'var(--color-text)', borderColor: 'var(--color-text)' } : {}),
              }}
              aria-pressed={ordering}
              onClick={() => {
                setOrdering((v) => !v)
                setOrderError(null)
              }}
            >
              {ordering ? <Check size={15} /> : <ListOrdered size={15} />}
              {ordering ? 'Selesai' : 'Atur urutan'}
            </button>
          )}
          {canCreate && !ordering && (
            <button
              style={{ ...primaryButton, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              onClick={() => setForm({ edit: null, parent: null, childCount: 0 })}
            >
              <Plus size={15} /> Kategori
            </button>
          )}
        </div>
      </header>

      {orderError && (
        <p role="alert" className="cc-row-error" style={{ marginBottom: 16 }}>
          {orderError}
        </p>
      )}
      {isLoading && <p className="cc-empty">Memuat…</p>}
      {isError && (
        <p role="alert" className="cc-empty">
          Kategori gagal dimuat. Muat ulang halaman.
        </p>
      )}

      <div className="cc-list">
        {categories.map((cat, index) => {
          const Icon = iconFor(cat.icon)
          const color = cat.color ?? DEFAULT_COLOR
          return (
            <section
              key={cat.id}
              className={`cc-card${cat.is_active ? '' : ' cc-card--off'}`}
              aria-label={cat.name}
            >
              <div className="cc-card__head">
                <span className="cc-card__icon" style={{ background: `${color}14`, color }}>
                  <Icon size={17} />
                </span>
                <div className="cc-card__title">
                  <h2>
                    {cat.name}
                    {!cat.is_active && <span className="cc-pill cc-pill--off">NONAKTIF</span>}
                  </h2>
                  <p>
                    {cat.children.length} subkategori · {measurementLabel(cat.default_measurement)}
                    {cat.default_required ? ' · wajib naik level' : ''}
                  </p>
                </div>
                {rowControl(cat, categories, index, {
                  edit: cat,
                  parent: null,
                  childCount: cat.children.length,
                })}
              </div>

              <ul className="cc-subs">
                {cat.children.map((sub, i) => (
                  <li key={sub.id} className={`cc-sub${sub.is_active ? '' : ' cc-sub--off'}`}>
                    <span className="cc-sub__dot" style={{ background: sub.color ?? color }} />
                    <div className="cc-sub__main">
                      <span className="cc-sub__name">{sub.name}</span>
                      <span className="cc-sub__meta">
                        <span className="cc-pill">{measurementLabel(sub.default_measurement)}</span>
                        <span className={`cc-pill${sub.default_required ? ' cc-pill--req' : ''}`}>
                          {sub.default_required ? 'Wajib' : 'Tidak wajib'}
                        </span>
                        {!sub.is_active && <span className="cc-pill cc-pill--off">NONAKTIF</span>}
                      </span>
                    </div>
                    {rowControl(sub, cat.children, i, { edit: sub, parent: null, childCount: 0 })}
                  </li>
                ))}
                {cat.children.length === 0 && (
                  <li className="cc-sub cc-sub--empty">Belum ada subkategori</li>
                )}
              </ul>

              {canCreate && !ordering && (
                <button
                  className="cc-add-sub"
                  onClick={() => setForm({ edit: null, parent: cat, childCount: 0 })}
                >
                  <Plus size={14} /> Subkategori
                </button>
              )}
            </section>
          )
        })}
      </div>

      {form && (
        <CurriculumCategoryModal
          edit={form.edit}
          parent={form.parent}
          childCount={form.childCount}
          categories={categories}
          onClose={() => setForm(null)}
        />
      )}
    </div>
  )
}
