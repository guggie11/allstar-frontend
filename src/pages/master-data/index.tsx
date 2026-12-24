import { useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { usePermission } from '@/features/auth/usePermission'
import { useCurriculumCategories } from '@/features/curriculum/queries'
import { classLevels, disciplines, programs, venues } from '@/features/training/queries'
import { CurriculumPanel } from '@/pages/training/curriculum/CurriculumPanel'
import { KategoriCardTab, LevelCardTab, ProgramCardTab, TempatCardTab } from './card-tabs'
import './master-data.css'

interface Tab {
  id: string
  label: string
  /** The single count design board 5.3 shows next to the label (active rows). */
  n: number
  allowed: boolean
}

/** Standalone /master-data route — just the shared tab group below. */
export function MasterDataPage() {
  return (
    <div className="md-page">
      <MasterDataTabs />
    </div>
  )
}

/**
 * "Kelola master data" — design board 5.3 line 167-170: a small segmented
 * control (white box, 1px border, radius 12, buttons min-height 40, active
 * = dark bg/white text), NOT big numbered cards. Design order: Level,
 * Program, Kategori, Tempat, Kurikulum last. Shared by /training (bottom
 * section) and the standalone /master-data page.
 */
export function MasterDataTabs() {
  const [params, setParams] = useSearchParams()
  const canCurriculum = usePermission('curriculum.read')
  const canTraining = usePermission('training.read')

  const cat = useCurriculumCategories()
  const prog = programs.useList(canTraining)
  const lvl = classLevels.useList(canTraining)
  const disc = disciplines.useList(canTraining)
  const ven = venues.useList(canTraining)

  const active = (items: { is_active: boolean }[] | undefined) => (items ?? []).filter((x) => x.is_active).length
  const tabs: Tab[] = [
    { id: 'level', label: 'Level', allowed: canTraining, n: active(lvl.data) },
    { id: 'program', label: 'Program', allowed: canTraining, n: active(prog.data) },
    { id: 'disiplin', label: 'Kategori', allowed: canTraining, n: active(disc.data) },
    { id: 'tempat', label: 'Tempat', allowed: canTraining, n: active(ven.data) },
    // Last, as in design board 5.3: the curriculum panel of board 07/08.
    { id: 'kurikulum', label: 'Kurikulum', allowed: canCurriculum, n: cat.data?.length ?? 0 },
  ].filter((t) => t.allowed)

  const requested = params.get('tab')
  const current = tabs.find((t) => t.id === requested) ?? tabs[0]
  const activeTab = useRef<HTMLButtonElement>(null)
  // On phones the tab row scrolls sideways; keep the open one in view.
  useEffect(() => {
    activeTab.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [current?.id])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="mdc-head">
        <h2 className="mdc-head__title">Kelola master data</h2>
        <span className="mdc-head__sub">Tambah, ubah, dan hapus level, program, kategori, tempat, dan kurikulum.</span>
      </div>

      <div className="mdc-maintabs" role="group" aria-label="Data master">
        {tabs.map((t) => {
          const on = t.id === current?.id
          return (
            <button
              key={t.id}
              ref={on ? activeTab : undefined}
              aria-pressed={on}
              className={`mdc-maintabs__item${on ? ' mdc-maintabs__item--on' : ''}`}
              onClick={() => setParams({ tab: t.id }, { replace: true })}
            >
              {t.label}
              <span className="mdc-maintabs__n">{t.n}</span>
            </button>
          )
        })}
      </div>

      <div id="md-tabpanel">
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
    </div>
  )
}
