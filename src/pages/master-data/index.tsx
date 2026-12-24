import { useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Calendar, Layers, ListOrdered, MapPin, Tag, type LucideIcon } from 'lucide-react'
import { usePermission } from '@/features/auth/usePermission'
import { useCurriculumCategories } from '@/features/curriculum/queries'
import { classLevels, disciplines, programs, tiers, venues } from '@/features/training/queries'
import { CurriculumPanel } from '@/pages/training/curriculum/CurriculumPanel'
import { KategoriCardTab, LevelCardTab, ProgramCardTab, TempatCardTab } from './card-tabs'
import './master-data.css'

interface Tab {
  id: string
  label: string
  icon: LucideIcon
  sub: string
  allowed: boolean
}

function count(items: { is_active: boolean }[] | undefined) {
  const list = items ?? []
  return `${list.length} DATA · ${list.filter((x) => x.is_active).length} AKTIF`
}

/** Pengaturan · Data acuan (design v3, board 11). */
export function MasterDataPage() {
  return (
    <div className="md-page">
      <p className="md-eyebrow">PENGATURAN · DATA ACUAN</p>
      <h1 className="md-h1">Master data</h1>
      <MasterDataTabs />
    </div>
  )
}

/** The five tab cards and the open table; also the bottom of Kelola pelatihan. */
export function MasterDataTabs() {
  const [params, setParams] = useSearchParams()
  const canCurriculum = usePermission('curriculum.read')
  const canTraining = usePermission('training.read')

  const cat = useCurriculumCategories()
  const prog = programs.useList(canTraining)
  const tier = tiers.useList(canTraining)
  const lvl = classLevels.useList(canTraining)
  const disc = disciplines.useList(canTraining)
  const ven = venues.useList(canTraining)

  const subCount = (cat.data ?? []).reduce((n, c) => n + c.children.length, 0)
  const tabs: Tab[] = [
    { id: 'program', label: 'Program', icon: Calendar, allowed: canTraining, sub: count(prog.data) },
    { id: 'level', label: 'Level', icon: ListOrdered, allowed: canTraining,
      sub: `${tier.data?.length ?? 0} TINGKAT · ${lvl.data?.length ?? 0} KELAS` },
    { id: 'disiplin', label: 'Kategori', icon: Tag, allowed: canTraining, sub: count(disc.data) },
    { id: 'tempat', label: 'Tempat', icon: MapPin, allowed: canTraining, sub: count(ven.data) },
    // Last, as in design v3 board 09: the curriculum panel of board 07/08.
    { id: 'kurikulum', label: 'Kurikulum', icon: Layers, allowed: canCurriculum,
      sub: `${cat.data?.length ?? 0} KATEGORI · ${subCount} SUBKATEGORI` },
  ].filter((t) => t.allowed)

  const requested = params.get('tab')
  const current = tabs.find((t) => t.id === requested) ?? tabs[0]
  const activeTab = useRef<HTMLButtonElement>(null)
  // On phones the tab cards scroll sideways; keep the open one in view.
  useEffect(() => {
    activeTab.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [current?.id])

  return (
    <>
      <div className="md-tabs" role="tablist" aria-label="Jenis data acuan">
        {tabs.map((t, i) => {
          const on = t.id === current?.id
          const Icon = t.icon
          return (
            <button
              key={t.id}
              ref={on ? activeTab : undefined}
              role="tab"
              id={`md-tab-${t.id}`}
              aria-selected={on}
              aria-controls="md-tabpanel"
              className={`md-tab${on ? ' md-tab--on' : ''}`}
              onClick={() => setParams({ tab: t.id }, { replace: true })}
            >
              <span className="md-tab__icon">
                <Icon size={16} />
              </span>
              <span>
                <span className="md-tab__label">
                  {i + 1}. {t.label}
                </span>
                <span className="md-tab__sub">{t.sub}</span>
              </span>
            </button>
          )
        })}
      </div>

      <div id="md-tabpanel" role="tabpanel" aria-labelledby={current ? `md-tab-${current.id}` : undefined}>
        {current?.id === 'program' && <ProgramCardTab />}
        {current?.id === 'level' && <LevelCardTab />}
        {current?.id === 'disiplin' && <KategoriCardTab />}
        {current?.id === 'tempat' && <TempatCardTab />}
        {current?.id === 'kurikulum' && (
          <section className="tp-kurikulum">
            <CurriculumPanel />
          </section>
        )}
      </div>
    </>
  )
}
