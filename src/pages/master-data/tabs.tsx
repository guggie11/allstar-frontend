import { useState } from 'react'
import { usePermission } from '@/features/auth/usePermission'
import {
  type CurriculumCategory,
  type CurriculumCategoryNode,
  useCurriculumCategories,
  useDeleteCurriculumCategory,
  useReorderCurriculum,
  useUpdateCurriculumCategory,
} from '@/features/curriculum/queries'
import { CurriculumCategoryModal } from '@/pages/curriculum/components/CurriculumCategoryModal'
import { apiMessage, measurementLabel } from '@/pages/curriculum/model'
import { MasterTable, type TableRow } from './MasterTable'
import { DeleteDialog } from './forms'
import { reordered } from './model'

/** Errors from inline actions (switch, arrows) shown above the table. */
function useInlineError() {
  const [error, setError] = useState<string | null>(null)
  const run = async (action: () => Promise<unknown>, fallback: string) => {
    setError(null)
    try {
      await action()
    } catch (e) {
      setError(`${apiMessage(e, fallback)} Daftar dimuat ulang dari server.`)
    }
  }
  const banner = error ? (
    <p role="alert" className="md-alert">
      {error}
    </p>
  ) : null
  return { run, banner }
}

function usePerms(prefix: 'training' | 'curriculum') {
  return {
    canCreate: usePermission(`${prefix}.create`),
    canUpdate: usePermission(`${prefix}.update`),
    canDelete: usePermission(`${prefix}.delete`),
  }
}

// ── Kurikulum (unchanged — design v3 board 07/08, kept as the existing
// panel per the kelola-pelatihan-v7 contract; Level/Program/Kategori/Tempat
// moved to the design's card lists with inline edit, see ./card-tabs.tsx) ──

export function KurikulumTab() {
  const { data: tree = [] } = useCurriculumCategories()
  const p = usePerms('curriculum')
  const update = useUpdateCurriculumCategory()
  const reorder = useReorderCurriculum()
  const remove = useDeleteCurriculumCategory()
  const { run, banner } = useInlineError()
  const [form, setForm] = useState<{ edit: CurriculumCategory | null; parent: CurriculumCategoryNode | null } | null>(null)
  const [deleting, setDeleting] = useState<TableRow | null>(null)

  const byId = new Map<string, CurriculumCategory>()
  const rows: TableRow[] = []
  tree.forEach((cat, i) => {
    byId.set(cat.id, cat)
    rows.push({
      id: cat.id,
      parentId: null,
      name: cat.name,
      hint: `${cat.children.length} subkategori`,
      color: cat.color,
      col1: measurementLabel(cat.default_measurement),
      col2: cat.default_required ? 'Ya' : 'Tidak',
      active: cat.is_active,
      canUp: i > 0,
      canDown: i < tree.length - 1,
      childCount: cat.children.length,
      isParent: true,
    })
    cat.children.forEach((sub, j) => {
      byId.set(sub.id, sub)
      rows.push({
        id: sub.id,
        parentId: cat.id,
        name: sub.name,
        hint: 'subkategori',
        color: sub.color ?? cat.color,
        // Same as the category: read as inherited, like the design shows.
        col1:
          sub.default_measurement === cat.default_measurement
            ? 'Ikuti kategori'
            : measurementLabel(sub.default_measurement),
        col2: sub.default_required ? 'Ya' : 'Tidak',
        active: sub.is_active,
        canUp: j > 0,
        canDown: j < cat.children.length - 1,
        childCount: 0,
        isParent: false,
      })
    })
  })

  const siblings = (row: TableRow): CurriculumCategory[] =>
    row.parentId ? tree.find((c) => c.id === row.parentId)?.children ?? [] : tree

  return (
    <>
      {banner}
      <MasterTable
        title="Kurikulum"
        description="Kategori dan subkategori materi latihan (PRD F-13a). Materinya dikelola di halaman Kurikulum."
        addLabel="Kategori"
        childWord="subkategori"
        columns={['KATEGORI / SUBKATEGORI', 'CARA UKUR', 'WAJIB NAIK LEVEL']}
        rows={rows}
        {...p}
        busy={reorder.isPending || update.isPending}
        onAdd={() => setForm({ edit: null, parent: null })}
        onAddChild={(r) => setForm({ edit: null, parent: tree.find((c) => c.id === r.id) ?? null })}
        onEdit={(r) => setForm({ edit: byId.get(r.id) ?? null, parent: null })}
        onToggle={(r) =>
          run(() => update.mutateAsync({ id: r.id, is_active: !r.active }), 'Gagal mengubah status.')
        }
        onMove={(r, d) => {
          const list = siblings(r)
          const next = reordered(list, list.findIndex((x) => x.id === r.id), d)
          if (next) run(() => reorder.mutateAsync(next), 'Gagal mengubah urutan.')
        }}
        onDelete={setDeleting}
      />
      {form && (
        <CurriculumCategoryModal
          edit={form.edit}
          parent={form.parent}
          childCount={form.edit ? rows.filter((r) => r.parentId === form.edit!.id).length : 0}
          categories={tree}
          onClose={() => setForm(null)}
        />
      )}
      {deleting && (
        <DeleteDialog
          name={deleting.name}
          active={deleting.active}
          blocked={
            deleting.childCount
              ? `${deleting.name} masih punya ${deleting.childCount} subkategori. Hapus atau pindahkan dulu isinya, atau nonaktifkan kategori ini.`
              : null
          }
          onDelete={() => remove.mutateAsync(deleting.id)}
          onDeactivate={() => update.mutateAsync({ id: deleting.id, is_active: false })}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  )
}
