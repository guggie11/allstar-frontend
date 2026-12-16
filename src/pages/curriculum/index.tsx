import { KurikulumTab } from '@/pages/master-data/tabs'
import '@/pages/master-data/master-data.css'

/**
 * Kurikulum for coaches. Until the material catalogue (P3) lands it shows
 * the same category table as Master data → Kurikulum; what a reader may do
 * follows their curriculum.* permissions.
 */
export function CurriculumPage() {
  return (
    <div className="md-page">
      <p className="md-eyebrow">KATEGORI → SUBKATEGORI → MATERI</p>
      <h1 className="md-h1">Kurikulum</h1>
      <KurikulumTab />
    </div>
  )
}
