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
import {
  type ClassLevel,
  type Discipline,
  type Program,
  type Tier,
  type Venue,
  classLevels,
  disciplines,
  programs,
  tiers,
  useCoaches,
  venues,
} from '@/features/training/queries'
import { CurriculumCategoryModal } from '@/pages/curriculum/components/CurriculumCategoryModal'
import { apiMessage, measurementLabel } from '@/pages/curriculum/model'
import { MasterTable, type TableRow } from './MasterTable'
import { ClassLevelModal, ColoredModal, DeleteDialog, ProgramModal, VenueModal } from './forms'
import { KIND_LABELS, reordered, scheduleSummary } from './model'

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

function flat<T extends { id: string; is_active: boolean }>(
  items: T[],
  build: (item: T) => Pick<TableRow, 'name' | 'hint' | 'color' | 'col1' | 'col2'>,
): TableRow[] {
  return items.map((item, i) => ({
    id: item.id,
    parentId: null,
    active: item.is_active,
    canUp: i > 0,
    canDown: i < items.length - 1,
    childCount: 0,
    isParent: false,
    ...build(item),
  }))
}

const usedHint = (used: number, word: string) => (used ? `${used} ${word}` : 'belum dipakai')

// ── 1. Kurikulum ───────────────────────────────────────────────────────────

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

// ── 2. Program ─────────────────────────────────────────────────────────────

export function ProgramTab() {
  const { data: items = [] } = programs.useList()
  const { data: venueList = [] } = venues.useList()
  const { data: levelList = [] } = classLevels.useList()
  const p = usePerms('training')
  const create = programs.useCreate()
  const update = programs.useUpdate()
  const reorder = programs.useReorder()
  const remove = programs.useRemove()
  const { run, banner } = useInlineError()
  const [form, setForm] = useState<{ edit: Program | null } | null>(null)
  const [deleting, setDeleting] = useState<TableRow | null>(null)

  const rows = flat(items, (x) => ({
    name: x.name,
    hint: x.slots.length ? `${x.slots.length} slot jadwal` : 'tanpa jadwal tetap',
    color: null,
    col1: KIND_LABELS[x.kind] ?? x.kind,
    col2: scheduleSummary(x.slots, venueList, levelList),
  }))

  return (
    <>
      {banner}
      <MasterTable
        title="Program"
        description="Paket latihan yang bisa diikuti atlet, beserta jadwal mingguannya. Iuran menyusul di modul Keuangan."
        addLabel="Program"
        columns={['PROGRAM', 'JENIS', 'JADWAL']}
        rows={rows}
        {...p}
        busy={reorder.isPending || update.isPending}
        onAdd={() => setForm({ edit: null })}
        onEdit={(r) => setForm({ edit: items.find((x) => x.id === r.id) ?? null })}
        onToggle={(r) => run(() => update.mutateAsync({ id: r.id, is_active: !r.active }), 'Gagal mengubah status.')}
        onMove={(r, d) => {
          const next = reordered(items, items.findIndex((x) => x.id === r.id), d)
          if (next) run(() => reorder.mutateAsync(next), 'Gagal mengubah urutan.')
        }}
        onDelete={setDeleting}
      />
      {form && (
        <ProgramModal
          edit={form.edit}
          venues={venueList}
          levels={levelList}
          onSave={(body) =>
            form.edit ? update.mutateAsync({ id: form.edit.id, ...body }) : create.mutateAsync(body)
          }
          onClose={() => setForm(null)}
        />
      )}
      {deleting && (
        <DeleteDialog
          name={deleting.name}
          active={deleting.active}
          blocked={null}
          onDelete={() => remove.mutateAsync(deleting.id)}
          onDeactivate={() => update.mutateAsync({ id: deleting.id, is_active: false })}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  )
}

// ── 3. Level (tiers with their class levels) ───────────────────────────────

export function LevelTab() {
  const { data: tierList = [] } = tiers.useList()
  const { data: levelList = [] } = classLevels.useList()
  const { data: discList = [] } = disciplines.useList()
  const p = usePerms('training')
  const { data: coaches = [] } = useCoaches(p.canCreate || p.canUpdate)
  const tierApi = { create: tiers.useCreate(), update: tiers.useUpdate(), reorder: tiers.useReorder(), remove: tiers.useRemove() }
  const levelApi = {
    create: classLevels.useCreate(),
    update: classLevels.useUpdate(),
    reorder: classLevels.useReorder(),
    remove: classLevels.useRemove(),
  }
  const { run, banner } = useInlineError()
  const [tierForm, setTierForm] = useState<{ edit: Tier | null } | null>(null)
  const [levelForm, setLevelForm] = useState<{ edit: ClassLevel | null; tierId: string | null } | null>(null)
  const [deleting, setDeleting] = useState<TableRow | null>(null)

  const discName = new Map(discList.map((d) => [d.id, d.name]))
  const kids = (tierId: string) => levelList.filter((l) => l.tier_id === tierId)
  const rows: TableRow[] = []
  let position = 0
  tierList.forEach((t, i) => {
    const children = kids(t.id)
    rows.push({
      id: t.id,
      parentId: null,
      name: t.name,
      hint: `${children.length} level kelas`,
      color: t.color,
      col1: '',
      col2: t.description ?? '',
      active: t.is_active,
      canUp: i > 0,
      canDown: i < tierList.length - 1,
      childCount: children.length,
      isParent: true,
    })
    children.forEach((l, j) => {
      position += 1
      const ds = l.discipline_ids.map((id) => discName.get(id)).filter(Boolean).join(', ')
      rows.push({
        id: l.id,
        parentId: t.id,
        name: l.alias ? `${l.name} (${l.alias})` : l.name,
        hint: `L${position}${ds ? ` · ${ds}` : ''}`,
        color: t.color,
        col1: `${l.member_count}${l.capacity ? ` / ${l.capacity}` : ''}`,
        col2: l.coaches.length ? l.coaches.map((c) => c.name).join(', ') : 'Coach belum ditentukan',
        active: l.is_active,
        canUp: j > 0,
        canDown: j < children.length - 1,
        childCount: 0,
        isParent: false,
      })
    })
  })
  const isTier = (r: TableRow) => r.parentId === null
  const tierOf = (id: string) => tierList.find((t) => t.id === id) ?? null
  const levelOf = (id: string) => levelList.find((l) => l.id === id) ?? null

  return (
    <>
      {banner}
      <MasterTable
        title="Level"
        description="Tingkat kurikulum dan level kelas di bawahnya. Urutan baris menentukan jenjang naik level."
        addLabel="Tingkat"
        childWord="level kelas"
        columns={['TINGKAT / LEVEL KELAS', 'KAPASITAS', 'COACH / KETERANGAN']}
        rows={rows}
        {...p}
        busy={tierApi.reorder.isPending || levelApi.reorder.isPending}
        onAdd={() => setTierForm({ edit: null })}
        onAddChild={(r) => setLevelForm({ edit: null, tierId: r.id })}
        onEdit={(r) =>
          isTier(r) ? setTierForm({ edit: tierOf(r.id) }) : setLevelForm({ edit: levelOf(r.id), tierId: null })
        }
        onToggle={(r) =>
          run(
            () => (isTier(r) ? tierApi.update : levelApi.update).mutateAsync({ id: r.id, is_active: !r.active }),
            'Gagal mengubah status.',
          )
        }
        onMove={(r, d) => {
          const list = isTier(r) ? tierList : kids(r.parentId!)
          const next = reordered<typeof list[number]>(list, list.findIndex((x) => x.id === r.id), d)
          if (next) run(() => (isTier(r) ? tierApi : levelApi).reorder.mutateAsync(next), 'Gagal mengubah urutan.')
        }}
        onDelete={setDeleting}
      />
      {tierForm && (
        <ColoredModal
          noun="Tingkat"
          edit={tierForm.edit}
          onSave={(body) =>
            tierForm.edit ? tierApi.update.mutateAsync({ id: tierForm.edit.id, ...body }) : tierApi.create.mutateAsync(body)
          }
          onClose={() => setTierForm(null)}
        />
      )}
      {levelForm && (
        <ClassLevelModal
          edit={levelForm.edit}
          tierId={levelForm.tierId}
          tiers={tierList}
          disciplines={discList}
          coaches={coaches}
          onSave={(body) =>
            levelForm.edit
              ? levelApi.update.mutateAsync({ id: levelForm.edit.id, ...body })
              : levelApi.create.mutateAsync(body)
          }
          onClose={() => setLevelForm(null)}
        />
      )}
      {deleting && (
        <DeleteDialog
          name={deleting.name}
          active={deleting.active}
          blocked={
            isTier(deleting)
              ? deleting.childCount
                ? `${deleting.name} masih punya ${deleting.childCount} level kelas. Pindahkan atau hapus dulu, atau nonaktifkan tingkat ini.`
                : null
              : (levelOf(deleting.id)?.used ?? 0) > 0
                ? `${deleting.name} masih dipakai ${levelOf(deleting.id)!.used} slot jadwal program. Data yang dipakai tidak bisa dihapus, tapi bisa dinonaktifkan.`
                : null
          }
          onDelete={() => (isTier(deleting) ? tierApi : levelApi).remove.mutateAsync(deleting.id)}
          onDeactivate={() =>
            (isTier(deleting) ? tierApi : levelApi).update.mutateAsync({ id: deleting.id, is_active: false })
          }
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  )
}

// ── 4. Disiplin & 5. Tempat (flat lists) ───────────────────────────────────

export function DisiplinTab() {
  const { data: items = [] } = disciplines.useList()
  const p = usePerms('training')
  const api = {
    create: disciplines.useCreate(),
    update: disciplines.useUpdate(),
    reorder: disciplines.useReorder(),
    remove: disciplines.useRemove(),
  }
  const { run, banner } = useInlineError()
  const [form, setForm] = useState<{ edit: Discipline | null } | null>(null)
  const [deleting, setDeleting] = useState<Discipline | null>(null)
  const rows = flat(items, (x) => ({
    name: x.name,
    hint: usedHint(x.used, 'level kelas'),
    color: x.color,
    col1: `${x.used} level`,
    col2: x.description ?? '',
  }))
  return (
    <>
      {banner}
      <MasterTable
        title="Disiplin"
        description="Disiplin yang dipelajari dan dilombakan atlet. Dipakai level kelas dan, nanti, materi kurikulum."
        addLabel="Disiplin"
        columns={['DISIPLIN', 'DIPAKAI', 'KETERANGAN']}
        rows={rows}
        {...p}
        busy={api.reorder.isPending}
        onAdd={() => setForm({ edit: null })}
        onEdit={(r) => setForm({ edit: items.find((x) => x.id === r.id) ?? null })}
        onToggle={(r) => run(() => api.update.mutateAsync({ id: r.id, is_active: !r.active }), 'Gagal mengubah status.')}
        onMove={(r, d) => {
          const next = reordered(items, items.findIndex((x) => x.id === r.id), d)
          if (next) run(() => api.reorder.mutateAsync(next), 'Gagal mengubah urutan.')
        }}
        onDelete={(r) => setDeleting(items.find((x) => x.id === r.id) ?? null)}
      />
      {form && (
        <ColoredModal
          noun="Disiplin"
          edit={form.edit}
          onSave={(body) => (form.edit ? api.update.mutateAsync({ id: form.edit.id, ...body }) : api.create.mutateAsync(body))}
          onClose={() => setForm(null)}
        />
      )}
      {deleting && (
        <DeleteDialog
          name={deleting.name}
          active={deleting.is_active}
          blocked={
            deleting.used
              ? `${deleting.name} masih dipakai ${deleting.used} level kelas. Data yang dipakai tidak bisa dihapus, tapi bisa dinonaktifkan supaya tidak muncul di pilihan baru.`
              : null
          }
          onDelete={() => api.remove.mutateAsync(deleting.id)}
          onDeactivate={() => api.update.mutateAsync({ id: deleting.id, is_active: false })}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  )
}

export function TempatTab() {
  const { data: items = [] } = venues.useList()
  const p = usePerms('training')
  const api = { create: venues.useCreate(), update: venues.useUpdate(), reorder: venues.useReorder(), remove: venues.useRemove() }
  const { run, banner } = useInlineError()
  const [form, setForm] = useState<{ edit: Venue | null } | null>(null)
  const [deleting, setDeleting] = useState<Venue | null>(null)
  const rows = flat(items, (x) => ({
    name: x.name,
    hint: usedHint(x.used, 'slot jadwal'),
    color: null,
    col1: x.address ?? '—',
    col2: x.description ?? '',
  }))
  return (
    <>
      {banner}
      <MasterTable
        title="Tempat"
        description="Lokasi latihan yang dipakai slot jadwal program."
        addLabel="Tempat"
        columns={['TEMPAT', 'ALAMAT', 'CATATAN']}
        rows={rows}
        {...p}
        busy={api.reorder.isPending}
        onAdd={() => setForm({ edit: null })}
        onEdit={(r) => setForm({ edit: items.find((x) => x.id === r.id) ?? null })}
        onToggle={(r) => run(() => api.update.mutateAsync({ id: r.id, is_active: !r.active }), 'Gagal mengubah status.')}
        onMove={(r, d) => {
          const next = reordered(items, items.findIndex((x) => x.id === r.id), d)
          if (next) run(() => api.reorder.mutateAsync(next), 'Gagal mengubah urutan.')
        }}
        onDelete={(r) => setDeleting(items.find((x) => x.id === r.id) ?? null)}
      />
      {form && (
        <VenueModal
          edit={form.edit}
          onSave={(body) => (form.edit ? api.update.mutateAsync({ id: form.edit.id, ...body }) : api.create.mutateAsync(body))}
          onClose={() => setForm(null)}
        />
      )}
      {deleting && (
        <DeleteDialog
          name={deleting.name}
          active={deleting.is_active}
          blocked={
            deleting.used
              ? `${deleting.name} masih dipakai ${deleting.used} slot jadwal. Nonaktifkan saja supaya riwayat tetap utuh.`
              : null
          }
          onDelete={() => api.remove.mutateAsync(deleting.id)}
          onDeactivate={() => api.update.mutateAsync({ id: deleting.id, is_active: false })}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  )
}
