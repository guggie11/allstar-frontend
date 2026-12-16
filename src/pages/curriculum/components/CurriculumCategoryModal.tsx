import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  type CurriculumCategory,
  type CurriculumCategoryNode,
  type Measurement,
  useCreateCurriculumCategory,
  useDeleteCurriculumCategory,
  useUpdateCurriculumCategory,
} from '@/features/curriculum/queries'
import { usePermission } from '@/features/auth/usePermission'
import {
  ModalShell,
  errorStyle,
  inputStyle,
  labelStyle,
  primaryButton,
  secondaryButton,
} from '@/pages/categories/components/ModalShell'
import { CATEGORY_ICONS, DEFAULT_COLOR, MEASUREMENTS, apiMessage } from '../model'
import '../curriculum.css'

const schema = z.object({
  name: z.string().trim().min(1, 'Nama wajib diisi').max(100, 'Maksimal 100 karakter'),
  parent_id: z.string(),
  description: z.string().max(300, 'Maksimal 300 karakter'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Warna tidak valid'),
  icon: z.string(),
  default_measurement: z.enum([
    'rubric',
    'rubric_time',
    'rubric_count',
    'numeric',
    'scale',
    'none',
  ]),
  default_required: z.boolean(),
  is_active: z.boolean(),
})

type FormValues = z.infer<typeof schema>

interface Props {
  /** Editing this row; null when creating. */
  edit: CurriculumCategory | null
  /** Creating a subcategory under this category; null = a new category. */
  parent: CurriculumCategoryNode | null
  /** Subcategories under `edit`; a category that has any cannot be deleted. */
  childCount: number
  categories: CurriculumCategoryNode[]
  onClose: () => void
}

export function CurriculumCategoryModal({ edit, parent, childCount, categories, onClose }: Props) {
  const create = useCreateCurriculumCategory()
  const update = useUpdateCurriculumCategory()
  const remove = useDeleteCurriculumCategory()
  const canDelete = usePermission('curriculum.delete')
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const isSub = edit ? edit.parent_id !== null : parent !== null
  // A new subcategory starts from its category's defaults, as the API does.
  const base = edit ?? parent
  // A subcategory without its own colour shows its category's; the form must
  // start from that same colour, or saving would quietly overwrite it.
  const owner = edit?.parent_id
    ? categories.find((c) => c.id === edit.parent_id) ?? null
    : parent
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: edit?.name ?? '',
      parent_id: edit?.parent_id ?? parent?.id ?? '',
      description: edit?.description ?? '',
      color: base?.color ?? owner?.color ?? DEFAULT_COLOR,
      icon: base?.icon ?? CATEGORY_ICONS[0],
      default_measurement: (base?.default_measurement ?? 'rubric') as Measurement,
      default_required: base?.default_required ?? true,
      is_active: edit?.is_active ?? true,
    },
  })

  const submit = async (values: FormValues) => {
    const payload = {
      name: values.name.trim(),
      description: values.description.trim() || null,
      color: values.color,
      // Subcategories have no icon field on screen; sending one would
      // overwrite theirs with whatever the hidden default happened to be.
      ...(isSub ? {} : { icon: values.icon || null }),
      default_measurement: values.default_measurement,
      default_required: values.default_required,
      ...(edit ? { is_active: values.is_active } : {}),
      ...(isSub ? { parent_id: values.parent_id } : {}),
    }
    setFormError(null)
    try {
      if (edit) await update.mutateAsync({ id: edit.id, ...payload })
      else await create.mutateAsync(payload)
      onClose()
    } catch (e) {
      // Shown above the form: the server may be refusing any field, not the name.
      setFormError(apiMessage(e, 'Gagal menyimpan. Coba lagi.'))
    }
  }

  const confirmDelete = async () => {
    if (!edit) return
    setDeleteError(null)
    try {
      await remove.mutateAsync(edit.id)
      onClose()
    } catch (e) {
      setDeleteError(apiMessage(e, 'Gagal menghapus.'))
    }
  }

  const title = edit
    ? isSub
      ? 'Ubah subkategori'
      : 'Ubah kategori'
    : isSub
      ? `Subkategori baru di ${parent?.name}`
      : 'Kategori baru'

  return (
    <ModalShell
      title={title}
      subtitle={
        isSub
          ? 'Materi latihan nanti dimasukkan ke subkategori.'
          : 'Kategori utama berisi beberapa subkategori.'
      }
      onClose={onClose}
    >
      <form onSubmit={handleSubmit(submit)} noValidate>
        {formError && (
          <p role="alert" className="cc-row-error" style={{ margin: '0 0 16px' }}>
            {formError}
          </p>
        )}
        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle} htmlFor="cc-name">
            Nama
          </label>
          <input id="cc-name" autoFocus style={inputStyle} {...register('name')} />
          {errors.name && (
            <p role="alert" style={errorStyle}>
              {errors.name.message}
            </p>
          )}
        </div>

        {isSub && (
          <div style={{ marginBottom: 16 }}>
            <label style={labelStyle} htmlFor="cc-parent">
              Kategori
            </label>
            <select id="cc-parent" style={inputStyle} {...register('parent_id')}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle} htmlFor="cc-description">
            Deskripsi <span style={{ color: 'var(--color-text-meta)' }}>(opsional)</span>
          </label>
          <input id="cc-description" style={inputStyle} {...register('description')} />
          {errors.description && <p style={errorStyle}>{errors.description.message}</p>}
        </div>

        <div className="cc-form-grid">
          <div>
            <label style={labelStyle} htmlFor="cc-measurement">
              Cara ukur bawaan
            </label>
            <select id="cc-measurement" style={inputStyle} {...register('default_measurement')}>
              {MEASUREMENTS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label} — {m.hint}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label style={labelStyle} htmlFor="cc-color">
              Warna
            </label>
            <input
              id="cc-color"
              type="color"
              style={{ ...inputStyle, height: 38, padding: 4, cursor: 'pointer' }}
              {...register('color')}
            />
          </div>
        </div>

        {!isSub && (
          <div style={{ marginBottom: 16 }}>
            <label style={labelStyle} htmlFor="cc-icon">
              Ikon
            </label>
            <select id="cc-icon" style={inputStyle} {...register('icon')}>
              {CATEGORY_ICONS.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        )}

        <label htmlFor="cc-required" className="cc-check" style={{ marginBottom: 12 }}>
          <input id="cc-required" type="checkbox" {...register('default_required')} />
          <span>
            <span className="cc-check__title">Wajib untuk naik level</span>
            <span className="cc-check__hint">
              Nilai bawaan untuk materi baru; tiap materi tetap bisa diatur sendiri.
            </span>
          </span>
        </label>

        {edit && (
          <label htmlFor="cc-active" className="cc-check" style={{ marginBottom: 22 }}>
            <input id="cc-active" type="checkbox" {...register('is_active')} />
            <span>
              <span className="cc-check__title">Aktif</span>
              <span className="cc-check__hint">
                Matikan untuk menyembunyikannya dari pilihan materi tanpa menghapus datanya.
              </span>
            </span>
          </label>
        )}

        {edit && canDelete && (
          <div className="cc-danger">
            {childCount > 0 ? (
              <p className="cc-danger__note">
                Tidak bisa dihapus selama masih berisi {childCount} subkategori. Nonaktifkan saja.
              </p>
            ) : confirmingDelete ? (
              <>
                <p className="cc-danger__note" role="status">
                  Hapus "{edit.name}" secara permanen? Kalau hanya ingin menyembunyikannya, matikan
                  pilihan Aktif.
                </p>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="cc-danger__btn cc-dlg-btn"
                    onClick={confirmDelete}
                    disabled={remove.isPending}
                  >
                    {remove.isPending ? 'Menghapus…' : 'Ya, hapus'}
                  </button>
                  <button
                    type="button"
                    className="cc-dlg-btn"
                    style={secondaryButton}
                    onClick={() => setConfirmingDelete(false)}
                  >
                    Batal
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                className="cc-danger__link cc-dlg-btn"
                onClick={() => setConfirmingDelete(true)}
              >
                Hapus {isSub ? 'subkategori' : 'kategori'} ini
              </button>
            )}
            {deleteError && (
              <p role="alert" className="cc-row-error">
                {deleteError}
              </p>
            )}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="cc-dlg-btn" onClick={onClose} style={secondaryButton}>
            Batal
          </button>
          <button
            type="submit"
            className="cc-dlg-btn"
            disabled={isSubmitting}
            style={primaryButton}
          >
            {isSubmitting ? 'Menyimpan…' : edit ? 'Simpan' : 'Tambah'}
          </button>
        </div>
      </form>
    </ModalShell>
  )
}
