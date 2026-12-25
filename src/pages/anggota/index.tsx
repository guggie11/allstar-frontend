import { useRef, useState } from 'react'
import { usePermission } from '@/features/auth/usePermission'
import {
  type MemberDetail,
  type MemberIssueKind,
  type MemberListItem,
  type MemberStatus,
  useBulkMoveProgram,
  useChangeMemberStatus,
  useMember,
  useMemberSummary,
  useMembers,
  useMoveMember,
} from '@/features/members/queries'
import { classLevels, programs as programsApi, useCoaches } from '@/features/training/queries'
import { apiMessage } from '@/pages/curriculum/model'
import {
  ISSUE_TABLE_LABEL,
  INVOICE_CHIP,
  STATUS_LABEL,
  STATUS_LOOK,
  currentMonthShort,
  eventLabel,
  fillLabel,
  formatDate,
  initials,
  isOverCapacity,
  rangeText,
  validateCoachInLevel,
  validateLevelMove,
  validateStatusChange,
} from '@/features/members/model'
import './anggota.css'

const AVATAR_COLORS = ['#2f5f85', '#d8452a', '#b53a22', '#7a2a18', '#1b1c1e', '#2e9e6b', '#5b87a8']
const PROG_COLORS = ['#1b1c1e', '#d8452a', '#a3a5a7', '#2e9e6b', '#5b87a8']
const avatarColor = (seed: string) =>
  AVATAR_COLORS[Math.abs([...seed].reduce((a, c) => a + c.charCodeAt(0), 0)) % AVATAR_COLORS.length]

// Backend list filter `status` only knows active/cuti/nonaktif (contract
// §Anggota). "Semua" sends no status. "Perlu tindakan" uses the server-side
// `issue=` filter (ee9847b, c13e588): a single kind, or "any" — the union
// of all four, paginated/sorted exactly like the normal list — when no
// specific kind is picked in the chip row.
type Tab = 'semua' | 'active' | 'cuti' | 'nonaktif' | 'tindakan'
const TABS: Array<[Tab, string]> = [
  ['semua', 'Semua'],
  ['active', 'Aktif'],
  ['cuti', 'Cuti'],
  ['nonaktif', 'Nonaktif'],
  ['tindakan', 'Perlu tindakan'],
]

const PAGE_SIZE = 20

/** Anggota (new page, kontrak §Anggota, design v6 AnggotaManagement.dc.html).
 *  Shapes verified against ka-backend (schemas/members.py,
 *  api/v1/members/{router,service}.py). Tahap 1: Hadir/Iuran/Pesan &
 *  riwayat pesan tidak dibangun — "Belum tersedia" dan tidak ada tombol
 *  mati (kontrak §5). */
export function AnggotaPage() {
  const canUpdate = usePermission('members.update')
  const [tab, setTab] = useState<Tab>('semua')
  const [issueFilter, setIssueFilter] = useState<MemberIssueKind | null>(null)
  const [levelF, setLevelF] = useState('')
  const [progF, setProgF] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [picked, setPicked] = useState<Record<string, boolean>>({})
  const [selected, setSelected] = useState<string | null>(null)
  const [bulkProgram, setBulkProgram] = useState('')
  const [flash, setFlash] = useState<string | null>(null)

  const { data: levelList = [] } = classLevels.useList()
  const { data: programList = [] } = programsApi.useList()
  const { data: coachList = [] } = useCoaches()
  const { data: summary } = useMemberSummary()

  const serverStatus: MemberStatus | undefined =
    tab === 'active' || tab === 'cuti' || tab === 'nonaktif' ? tab : undefined
  const {
    data: listResp,
    isLoading: listLoading,
    isError: listErr,
    refetch: refetchList,
  } = useMembers({
    status: tab === 'tindakan' ? undefined : serverStatus,
    issue: tab === 'tindakan' ? (issueFilter ?? 'any') : undefined,
    level_id: levelF || undefined,
    program_id: progF || undefined,
    search: search || undefined,
    page,
    page_size: PAGE_SIZE,
  })
  const rows = listResp?.items ?? []
  const total = listResp?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  const reset = (
    patch: Partial<{ tab: Tab; levelF: string; progF: string; search: string; issueFilter: MemberIssueKind | null }>,
  ) => {
    if (patch.tab !== undefined) {
      setTab(patch.tab)
      setIssueFilter(patch.issueFilter !== undefined ? patch.issueFilter : null)
    } else if (patch.issueFilter !== undefined) {
      setIssueFilter(patch.issueFilter)
    }
    if (patch.levelF !== undefined) setLevelF(patch.levelF)
    if (patch.progF !== undefined) setProgF(patch.progF)
    if (patch.search !== undefined) setSearch(patch.search)
    setPage(1)
    setPicked({})
  }

  const pickedIds = Object.keys(picked).filter((k) => picked[k])
  const allChecked = rows.length > 0 && rows.every((r) => picked[r.id])
  const toggleAll = () => {
    const next = { ...picked }
    rows.forEach((r) => {
      next[r.id] = !allChecked
    })
    setPicked(next)
  }

  const bulkMove = useBulkMoveProgram()
  const doBulkMove = async () => {
    if (!bulkProgram || pickedIds.length === 0) return
    const progName = programList.find((p) => p.id === bulkProgram)?.name ?? ''
    const res = await bulkMove.mutateAsync({ athlete_ids: pickedIds, program_id: bulkProgram })
    setFlash(
      res.skipped.length
        ? `${res.moved} anggota dipindah ke ${progName}; ${res.skipped.length} dilewati.`
        : `${res.moved} anggota dipindah ke ${progName}.`,
    )
    setPicked({})
  }

  return (
    <div className="am-page">
      <header className="am-head">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span className="am-eyebrow">ANGGOTA · DATA ATLET &amp; ORANG TUA</span>
          <h1 className="am-h1">Anggota</h1>
        </div>
        {/* "Ekspor Excel" removed for Tahap 1 (owner integration round 2):
            it only flashed "Ekspor disiapkan..." and exported nothing — a
            dead button is not allowed. Real export is a later-phase
            deviation; "Tambah anggota lama" is a separate Tahap 1
            deviation, not built yet either. */}
      </header>

      {flash && (
        <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', borderRadius: 14, background: '#e8f4ed', border: '1px solid #bfe0cc', color: '#1f5f3f', fontSize: 13 }}>
          <span style={{ flex: 1 }}>{flash}</span>
          <button type="button" aria-label="Tutup pesan" onClick={() => setFlash(null)} style={{ border: 0, background: 'none', cursor: 'pointer', fontSize: 16, color: '#1f5f3f' }}>
            ×
          </button>
        </div>
      )}

      <section aria-label="Ringkasan anggota" className="am-kpi">
        <Kpi label="Anggota aktif" value={summary?.active ?? '—'} sub={summary ? `dari ${summary.total}` : ''} onClick={() => reset({ tab: 'active' })} />
        <Kpi label="Cuti" value={summary?.cuti ?? '—'} sub="iuran dibekukan" fg="#96731a" onClick={() => reset({ tab: 'cuti' })} />
        <Kpi label="Nonaktif" value={summary?.nonaktif ?? '—'} sub="tidak berlatih" fg="#4a4c4e" onClick={() => reset({ tab: 'nonaktif' })} />
        <Kpi label="Baru bulan ini" value={summary?.new_this_month ?? '—'} sub="dari pendaftaran" fg="#1f7d52" />
        <Kpi
          label="Perlu tindakan"
          value={summary?.needs_action_members ?? '—'}
          sub="anggota"
          fg="#c0402a"
          warn
          onClick={() => reset({ tab: 'tindakan' })}
        />
      </section>

      <section className="am-mini">
        <div className="am-mini__card">
          <div className="am-mini__head">
            <h2 className="am-mini__title">Per level · terisi / kuota</h2>
          </div>
          {!summary && <div className="am-skel" />}
          {summary?.per_level.map((l) => {
            const capacity = l.capacity
            const pct = capacity ? `${Math.min(100, Math.round((l.member_count / capacity) * 100))}%` : '0%'
            const on = levelF === l.id
            // Strictly over capacity, not exactly full (owner decision
            // round 2 + backend over_capacity filter — both now use `>`).
            const over = isOverCapacity(l.member_count, capacity)
            return (
              <button
                key={l.id}
                type="button"
                className={`am-level-row${on ? ' am-level-row--on' : ''}`}
                aria-pressed={on}
                onClick={() => reset({ levelF: on ? '' : l.id })}
              >
                <span className="am-level-row__name">{l.alias ? `${l.name} (${l.alias})` : l.name}</span>
                <span className="am-level-row__bar">
                  <span style={{ width: pct, background: over ? '#c0402a' : '#d8452a' }} />
                </span>
                <span className="am-level-row__count" style={{ color: over ? '#c0402a' : '#4a4c4e' }}>
                  {fillLabel(l.member_count, capacity)}
                </span>
              </button>
            )
          })}
          <span className="am-hint">Hanya menghitung anggota aktif. Klik level untuk menyaring tabel.</span>
        </div>

        <div className="am-mini__card">
          <h2 className="am-mini__title">Program latihan</h2>
          {summary && <DonutPrograms programs={summary.per_program} />}
        </div>

        <div className="am-mini__card">
          <h2 className="am-mini__title" style={{ marginBottom: 4 }}>
            Perlu tindakan
          </h2>
          {summary?.issues.map((i) => (
            <button
              key={i.kind}
              type="button"
              className="am-issue"
              onClick={() => reset({ tab: 'tindakan', issueFilter: i.kind })}
            >
              <span className="am-issue__dot" style={{ background: i.count ? '#c0402a' : '#a3a5a7' }} />
              <span style={{ flex: 1 }}>{i.label}</span>
              {/* over_capacity's label already embeds the count ("N level
                  melebihi kapasitas", c13e588) — a second badge would
                  duplicate the number. */}
              {i.kind !== 'over_capacity' && <span className="am-issue__count">{i.count}</span>}
            </button>
          ))}
        </div>
      </section>

      <div className="am-split">
        <section aria-label="Daftar anggota" className="am-list">
          <div className="am-toolbar">
            <div role="tablist" aria-label="Status anggota" className="am-tabs">
              {TABS.map(([key, label]) => (
                <button
                  key={key}
                  role="tab"
                  type="button"
                  aria-selected={tab === key}
                  className={`am-tab${tab === key ? ' am-tab--on' : ''}`}
                  onClick={() => reset({ tab: key })}
                >
                  {label}
                </button>
              ))}
            </div>
            <select aria-label="Filter level" className="am-fld" value={levelF} onChange={(e) => reset({ levelF: e.target.value })}>
              <option value="">Semua level</option>
              {levelList.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
            <select aria-label="Filter program" className="am-fld" value={progF} onChange={(e) => reset({ progF: e.target.value })}>
              <option value="">Semua program</option>
              {programList.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <label className="am-search">
              <span className="al-sr" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden' }}>
                Cari anggota
              </span>
              <input
                type="search"
                aria-label="Cari anggota"
                value={search}
                onChange={(e) => reset({ search: e.target.value })}
                placeholder="Nama atau no. pendaftaran"
              />
            </label>
          </div>

          {tab === 'tindakan' && summary && (
            <div role="group" aria-label="Jenis perlu tindakan" className="am-tabs">
              <button
                type="button"
                className={`am-tab${issueFilter === null ? ' am-tab--on' : ''}`}
                onClick={() => reset({ issueFilter: null })}
              >
                Semua jenis<span className="am-tab__count">{summary.needs_action_members}</span>
              </button>
              {summary.issues.map((i) => (
                <button
                  key={i.kind}
                  type="button"
                  className={`am-tab${issueFilter === i.kind ? ' am-tab--on' : ''}`}
                  onClick={() => reset({ issueFilter: i.kind })}
                >
                  {i.label}
                  {/* over_capacity's label already embeds the count. */}
                  {i.kind !== 'over_capacity' && <span className="am-tab__count">{i.count}</span>}
                </button>
              ))}
            </div>
          )}

          {canUpdate && pickedIds.length > 0 && (
            <div className="am-bulkbar">
              <span style={{ fontSize: 13, fontWeight: 600 }}>{pickedIds.length} dipilih</span>
              <select
                aria-label="Pindahkan ke program"
                value={bulkProgram}
                onChange={(e) => setBulkProgram(e.target.value)}
                style={{ minHeight: 34, borderRadius: 9, border: 0, padding: '0 8px', fontFamily: 'inherit', fontSize: 12 }}
              >
                <option value="">Pilih program</option>
                {programList.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button type="button" className="am-bulkbar__btn" disabled={!bulkProgram || bulkMove.isPending} onClick={doBulkMove}>
                Pindahkan program
              </button>
              <button
                type="button"
                style={{ marginLeft: 'auto', minHeight: 34, padding: '0 10px', border: 0, background: 'transparent', color: '#c9cacb', fontFamily: 'inherit', fontSize: 12, cursor: 'pointer' }}
                onClick={() => setPicked({})}
              >
                Batalkan pilihan
              </button>
            </div>
          )}

          {listErr && (
            <p role="alert" className="am-alert">
              Gagal memuat daftar anggota.{' '}
              <button type="button" className="am-btn" style={{ minHeight: 28, padding: '0 8px' }} onClick={() => refetchList()}>
                Coba lagi
              </button>
            </p>
          )}

          {tab === 'tindakan' && (
            <p className="am-hint" style={{ margin: 0 }}>
              Tabel: {issueFilter ? ISSUE_TABLE_LABEL[issueFilter] : 'Semua jenis perlu tindakan (gabungan)'}
            </p>
          )}

          <div className="am-table-wrap">
            <div className="am-tbl am-table" role="table" aria-label="Anggota">
              <div role="row" className={`am-row-head${canUpdate ? '' : ' am-row-head--nocheck'}`}>
                {canUpdate && <input type="checkbox" aria-label="Pilih semua di halaman ini" checked={allChecked} onChange={toggleAll} />}
                <span role="columnheader">ANGGOTA · ORANG TUA</span>
                <span role="columnheader">LEVEL · PROGRAM</span>
                <span role="columnheader" className="am-col--right">HADIR</span>
                <span role="columnheader">{`IURAN ${currentMonthShort()}`}</span>
                <span role="columnheader">ASESMEN</span>
                <span role="columnheader">STATUS</span>
              </div>
              {listLoading &&
                Array.from({ length: 4 }).map((_, i) => <div key={i} className="am-skel" style={{ margin: '4px 10px' }} />)}
              {!listLoading &&
                rows.map((r) => (
                  <MemberRow
                    key={r.id}
                    item={r}
                    selected={selected === r.id}
                    checked={!!picked[r.id]}
                    canUpdate={canUpdate}
                    onSelect={() => setSelected(r.id)}
                    onCheck={() => setPicked((p) => ({ ...p, [r.id]: !p[r.id] }))}
                  />
                ))}
              {!listLoading && rows.length === 0 && <p className="am-empty">Tidak ada anggota yang cocok dengan filter ini.</p>}
            </div>
          </div>
          <div className="am-foot">
            <span>{rangeText(page, PAGE_SIZE, rows.length, total)}</span>
            <span className="am-foot__btns">
              <button type="button" className="am-btn" style={{ minHeight: 34 }} disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                ‹ Sebelumnya
              </button>
              <button type="button" className="am-btn" style={{ minHeight: 34 }} disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
                Berikutnya ›
              </button>
            </span>
          </div>
        </section>

        <DetailPanel
          memberId={selected ?? rows[0]?.id ?? null}
          canUpdate={canUpdate}
          levels={levelList}
          programs={programList}
          coaches={coachList}
          onFlash={setFlash}
        />
      </div>
    </div>
  )
}

function Kpi(props: { label: string; value: number | string; sub: string; fg?: string; warn?: boolean; onClick?: () => void }) {
  return (
    <button
      type="button"
      className={`am-kpi__card${props.warn ? ' am-kpi__card--warn' : ''}`}
      onClick={props.onClick}
      disabled={!props.onClick}
    >
      <span className="am-kpi__label">{props.label}</span>
      <span className="am-kpi__row">
        <span className="am-kpi__value" style={{ color: props.fg ?? '#1b1c1e' }}>
          {props.value}
        </span>
        <span className="am-kpi__sub">{props.sub}</span>
      </span>
    </button>
  )
}

function DonutPrograms({ programs }: { programs: { id: string; name: string; member_count: number }[] }) {
  const total = programs.reduce((n, p) => n + p.member_count, 0)
  let acc = 0
  const stops = programs.map((p, i) => {
    const start = acc
    acc += total ? (p.member_count / total) * 360 : 0
    return `${PROG_COLORS[i % PROG_COLORS.length]} ${start}deg ${acc}deg`
  })
  const ariaLabel = `Anggota aktif per program: ${programs.map((p) => `${p.name} ${p.member_count}`).join(', ')}`
  return (
    <div className="am-donut-row">
      <div role="img" aria-label={ariaLabel} className="am-donut" style={{ background: total ? `conic-gradient(${stops.join(', ')})` : '#e2e3e3' }}>
        <div className="am-donut__hole">
          <span className="am-donut__total">{total}</span>
          <span className="am-donut__label">AKTIF</span>
        </div>
      </div>
      <div className="am-prog-legend">
        {programs.map((p, i) => (
          <div key={p.id} className="am-prog-row">
            <span className="am-prog-dot" style={{ background: PROG_COLORS[i % PROG_COLORS.length] }} />
            <span style={{ minWidth: 0 }}>{p.name}</span>
            <span style={{ fontFamily: 'Geist Mono, monospace', fontWeight: 600 }}>{p.member_count}</span>
            <span className="am-prog-meta">{total ? `${Math.round((p.member_count / total) * 100)}%` : '0%'}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/** HADIR column + detail "Kehadiran" fact (kontrak anggota-hadir.md):
 *  "—" for nonaktif members and for members with no recorded session yet
 *  (attendance_pct null); otherwise NN%, red when below 80%. The backend
 *  computes attendance_pct for nonaktif members too — this is the only
 *  place that decides to hide it for them. */
function hadirDisplay(status: MemberStatus, pct: number | null): { text: string; low: boolean } {
  if (status === 'nonaktif' || pct == null) return { text: '—', low: false }
  return { text: `${pct}%`, low: pct < 80 }
}

function renderHadirCell(item: Pick<MemberListItem, 'status' | 'attendance_pct' | 'name'>) {
  const { text, low } = hadirDisplay(item.status, item.attendance_pct)
  if (text === '—') {
    return (
      <span className="am-col--right am-col--muted" title="Belum ada sesi tercatat" aria-label={`Hadir: ${item.name} —`}>
        —
      </span>
    )
  }
  return (
    <span className={`am-col--att${low ? ' am-col--att-low' : ''}`} aria-label={`Hadir ${item.name}: ${text}`}>
      {text}
    </span>
  )
}

function renderIuranCell(item: Pick<MemberListItem, 'invoice_status' | 'name'>) {
  const chip = INVOICE_CHIP[item.invoice_status]
  if (!chip) {
    return (
      <span className="am-col--muted" title="Tidak ada tagihan" aria-label={`Iuran ${item.name}: —`}>
        —
      </span>
    )
  }
  return (
    <span aria-label={`Iuran ${item.name}: ${chip.label}`}>
      <span className="am-pill" style={{ background: chip.bg, color: chip.fg }}>
        {chip.label}
      </span>
    </span>
  )
}

function MemberRow({
  item,
  selected,
  checked,
  canUpdate,
  onSelect,
  onCheck,
}: {
  item: MemberListItem
  selected: boolean
  checked: boolean
  canUpdate: boolean
  onSelect: () => void
  onCheck: () => void
}) {
  const [bg, fg] = STATUS_LOOK[item.status]
  return (
    <div
      role="row"
      aria-selected={selected}
      className={`am-row${selected ? ' am-row--on' : ''}${canUpdate ? '' : ' am-row--nocheck'}`}
      onClick={onSelect}
    >
      {canUpdate && (
        <input
          type="checkbox"
          aria-label={`Pilih ${item.name}`}
          checked={checked}
          onClick={(e) => e.stopPropagation()}
          onChange={onCheck}
        />
      )}
      <span className="am-who">
        <span aria-hidden="true" className="am-avatar" style={{ background: avatarColor(item.level?.name ?? item.name) }}>
          {initials(item.name)}
        </span>
        <span className="am-who__text">
          <span className="am-who__name">{item.name}</span>
          <span className="am-who__meta">
            <span style={{ fontFamily: 'Geist Mono, monospace', fontSize: 10 }}>
              {item.reg_no ?? '—'} · {item.age} TH
            </span>{' '}
            · {item.is_self ? 'Atlet dewasa' : (item.parent_name ?? '—')}
          </span>
        </span>
      </span>
      <span className="am-lvl">
        <span className="am-lvl__name">{item.level?.name ?? '—'}</span>
        <span className="am-lvl__meta">
          {item.program?.name ?? '—'} · {item.coach?.name ?? '—'}
        </span>
      </span>
      {renderHadirCell(item)}
      {renderIuranCell(item)}
      <span className="am-col--muted" title="Belum tersedia" aria-label="Asesmen ulang: belum tersedia">
        —
      </span>
      <span>
        <span className="am-pill" style={{ background: bg, color: fg }}>
          {STATUS_LABEL[item.status]}
        </span>
      </span>
    </div>
  )
}

type Mode = 'kelas' | 'status' | 'riwayat'

function DetailPanel({
  memberId,
  canUpdate,
  levels,
  programs: programList,
  coaches,
  onFlash,
}: {
  memberId: string | null
  canUpdate: boolean
  levels: { id: string; name: string }[]
  programs: { id: string; name: string }[]
  coaches: { id: string; name: string }[]
  onFlash: (s: string) => void
}) {
  const { data: m } = useMember(memberId)
  const [mode, setMode] = useState<Mode>('kelas')

  if (!m) {
    return (
      <aside aria-label="Detail anggota" className="am-detail">
        <div className="am-skel" style={{ height: 160 }} />
      </aside>
    )
  }

  const owner = m.family_accounts.find((f) => f.is_owner)

  return (
    <aside aria-label="Detail anggota" className="am-detail">
      <div className="am-detail__head">
        <span aria-hidden="true" className="am-avatar am-avatar--lg" style={{ background: avatarColor(m.level?.name ?? m.name) }}>
          {initials(m.name)}
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 className="am-detail__name">{m.name}</h2>
          <div className="am-detail__no">
            {m.reg_no ?? '—'} · {m.age} TAHUN
          </div>
        </div>
        <span className="am-pill" style={{ background: STATUS_LOOK[m.status][0], color: STATUS_LOOK[m.status][1] }}>
          {STATUS_LABEL[m.status]}
        </span>
      </div>

      <dl className="am-facts">
        <dt>Level</dt>
        <dd>{m.level?.name ?? '—'}</dd>
        <dt>Program</dt>
        <dd>{m.program?.name ?? '—'}</dd>
        <dt>Coach</dt>
        <dd>{m.coach?.name ?? '—'}</dd>
        <dt>Berlatih sejak</dt>
        <dd>{formatDate(m.since)}</dd>
        <dt>{m.is_self ? 'Kontak' : 'Orang tua'}</dt>
        <dd>
          {m.is_self
            ? (m.phone ?? '—')
            : `${m.parent_name ?? owner?.name ?? '—'}${owner?.phone ? ` · ${owner.phone}` : ''}`}
        </dd>
        <dt>Akun keluarga</dt>
        <dd>
          {m.family_accounts.length
            ? `${m.family_accounts.length} akun (${m.family_accounts.map((f) => f.relation ?? f.name).join(', ')})`
            : '—'}
        </dd>
        {m.status === 'cuti' && m.cuti_note && (
          <>
            <dt>Alasan cuti</dt>
            <dd>{m.cuti_note}</dd>
          </>
        )}
        {m.status === 'nonaktif' && m.nonaktif_reason && (
          <>
            <dt>Alasan nonaktif</dt>
            <dd>{m.nonaktif_reason}</dd>
          </>
        )}
        <dt>Kehadiran</dt>
        <dd className={m.status !== 'nonaktif' && m.attendance_pct != null && m.attendance_pct < 80 ? 'am-note am-note--low' : 'am-note'}>
          {m.status === 'nonaktif' || m.attendance_pct == null ? '—' : `${m.attendance_pct}% (3 bulan)`}
        </dd>
        <dt>Iuran</dt>
        <dd>
          {(() => {
            const chip = INVOICE_CHIP[m.invoice_status]
            if (!chip) return <span className="am-note am-note--muted">Tidak ada tagihan</span>
            return (
              <span className="am-pill" style={{ background: chip.bg, color: chip.fg }}>
                {chip.label}
              </span>
            )
          })()}
        </dd>
      </dl>

      <div role="tablist" aria-label="Kelola anggota" className="am-modes">
        {(
          [
            ['kelas', 'Kelas & level'],
            ['status', 'Status'],
            ['riwayat', 'Riwayat'],
          ] as Array<[Mode, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            role="tab"
            type="button"
            aria-selected={mode === key}
            className={`am-mode${mode === key ? ' am-mode--on' : ''}`}
            onClick={() => setMode(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === 'kelas' && (
        <KelasPane member={m} canUpdate={canUpdate} levels={levels} programs={programList} coaches={coaches} onFlash={onFlash} />
      )}
      {mode === 'status' && <StatusPane member={m} canUpdate={canUpdate} onFlash={onFlash} />}
      {mode === 'riwayat' && (
        <div className="am-pane">
          <p className="am-note am-note--muted">Pesan & riwayat pesan belum tersedia.</p>
          <span style={{ fontFamily: 'Geist Mono, monospace', fontSize: 10, letterSpacing: '0.08em', color: '#6c6e70', marginTop: 4 }}>
            RIWAYAT PERUBAHAN
          </span>
          <ol className="am-events">
            {m.history.length === 0 && <li className="am-note">Belum ada riwayat.</li>}
            {m.history.map((ev) => (
              <li key={ev.id} className="am-event">
                <span className="am-event__when">{formatDate(ev.at)}</span>
                <span>
                  {eventLabel(ev)}
                  <span className="am-event__who">{ev.by_user_name ?? 'Sistem'}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="am-foot-actions">
        <a className="am-btn" href="/profil-anak">
          Profil
        </a>
      </div>
    </aside>
  )
}

function KelasPane({
  member,
  canUpdate,
  levels,
  programs: programList,
  coaches,
  onFlash,
}: {
  member: MemberDetail
  canUpdate: boolean
  levels: { id: string; name: string; coaches?: { id: string; name: string }[] }[]
  programs: { id: string; name: string }[]
  coaches: { id: string; name: string }[]
  onFlash: (s: string) => void
}) {
  const move = useMoveMember()
  const [program, setProgram] = useState(member.program?.id ?? '')
  const [level, setLevel] = useState(member.level?.id ?? '')
  const [coach, setCoach] = useState(member.coach?.id ?? '')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const reasonRef = useRef<HTMLInputElement>(null)
  // All reason-validation messages mention "alasan" (Indonesian for
  // reason) -- used to target aria-invalid/describedby/focus at the
  // reason field specifically, not the coach-mismatch error (FE review M2).
  const reasonInvalid = Boolean(error?.toLowerCase().includes('alasan'))

  const currentLevel = levels.find((l) => l.id === level)
  // Sabotage check: coach pilihan harus salah satu coach level ini.
  const levelCoachIds =
    currentLevel?.coaches?.map((c) => c.id) ?? member.coach_options.map((c) => c.id) ?? coaches.map((c) => c.id)
  const coachOptions = currentLevel?.coaches ?? member.coach_options
  const levelChanged = level !== (member.level?.id ?? '')
  const changed = program !== (member.program?.id ?? '') || coach !== (member.coach?.id ?? '') || levelChanged

  const save = async () => {
    setError(null)
    const err = validateLevelMove(levelChanged, reason)
    if (err) {
      setError(err)
      reasonRef.current?.focus()
      return
    }
    if (!validateCoachInLevel(coach, levelCoachIds)) {
      setError('Coach yang dipilih tidak mengajar di level ini.')
      return
    }
    try {
      await move.mutateAsync({
        id: member.id,
        level_id: level || null,
        program_id: program || null,
        coach_profile_id: coach || null,
        reason: levelChanged ? reason.trim() : undefined,
      })
      onFlash(`${member.name}: perubahan kelas/level tersimpan di riwayat.`)
      setReason('')
    } catch (e) {
      setError(apiMessage(e, 'Gagal menyimpan perubahan.'))
    }
  }

  return (
    <div className="am-pane">
      <label className="am-lbl">
        Program
        <select className="am-fld" value={program} disabled={!canUpdate} onChange={(e) => setProgram(e.target.value)}>
          <option value="">—</option>
          {programList.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label className="am-lbl">
        Level
        <select
          className="am-fld"
          value={level}
          disabled={!canUpdate}
          onChange={(e) => {
            setLevel(e.target.value)
            setCoach('')
          }}
        >
          <option value="">—</option>
          {levels.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      </label>
      <label className="am-lbl">
        Coach
        <select className="am-fld" value={coach} disabled={!canUpdate} onChange={(e) => setCoach(e.target.value)}>
          <option value="">— belum ditentukan —</option>
          {coachOptions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      {levelChanged && (
        <label className="am-lbl">
          Alasan ubah level (wajib, tanpa uji level)
          <input
            ref={reasonRef}
            className="am-fld"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="mis. hasil asesmen ulang 12 Des"
            aria-invalid={reasonInvalid}
            aria-describedby={reasonInvalid ? 'ka-level-reason-error' : undefined}
          />
        </label>
      )}
      {error && (
        <p role="alert" id="ka-level-reason-error" className="am-alert">
          {error}
        </p>
      )}
      {canUpdate && (
        <button type="button" className="am-btn am-btn--dark" disabled={!changed || move.isPending} onClick={save}>
          Simpan perubahan
        </button>
      )}
    </div>
  )
}

const STATUS_CHOICES: Array<[MemberStatus, string]> = [
  ['active', 'Aktif'],
  ['cuti', 'Cuti'],
  ['nonaktif', 'Nonaktif'],
]

function StatusPane({ member, canUpdate, onFlash }: { member: MemberDetail; canUpdate: boolean; onFlash: (s: string) => void }) {
  const change = useChangeMemberStatus()
  const choices = STATUS_CHOICES.filter(([k]) => k !== member.status)
  const [next, setNext] = useState<MemberStatus>(choices[0][0])
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const reasonRef = useRef<HTMLInputElement>(null)
  // Same "alasan" heuristic as KelasPane (FE review M2): distinguishes the
  // reason-required message from the unrelated "status harus berbeda" one.
  const reasonInvalid = Boolean(error?.toLowerCase().includes('alasan'))

  // After a successful save, `member.status` changes (query invalidated,
  // detail refetched) but local `next`/`reason` used to stay stale — the
  // radio and button label kept showing the just-applied transition
  // instead of resetting to the new current status. Re-derive whenever the
  // member's actual status changes.
  const [lastStatus, setLastStatus] = useState(member.status)
  if (lastStatus !== member.status) {
    setLastStatus(member.status)
    const freshChoices = STATUS_CHOICES.filter(([k]) => k !== member.status)
    setNext(freshChoices[0][0])
    setReason('')
    setError(null)
  }

  const save = async () => {
    setError(null)
    const err = validateStatusChange(member.status, next, reason)
    if (err) {
      setError(err)
      if (err.toLowerCase().includes('alasan')) reasonRef.current?.focus()
      return
    }
    try {
      await change.mutateAsync({ id: member.id, status: next, reason: reason.trim() || undefined })
      onFlash(
        next === 'cuti'
          ? `${member.name} cuti. Iuran tidak ditagih selama cuti.`
          : next === 'nonaktif'
            ? `${member.name} dinonaktifkan.`
            : `${member.name} aktif kembali.`,
      )
      setReason('')
    } catch (e) {
      setError(apiMessage(e, 'Gagal mengubah status.'))
    }
  }

  const btnLabel = { active: 'Aktifkan kembali', cuti: 'Ajukan cuti', nonaktif: 'Nonaktifkan anggota' }[next]

  return (
    <div className="am-pane">
      <div role="radiogroup" aria-label="Status baru" className="am-radiogroup">
        {choices.map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={next === k}
            className={`am-radio${next === k ? ' am-radio--on' : ''}`}
            onClick={() => setNext(k)}
          >
            {label}
          </button>
        ))}
      </div>
      {next === 'cuti' && (
        <>
          <label className="am-lbl">
            Alasan cuti
            <input
              ref={reasonRef}
              className="am-fld"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="mis. cedera lutut"
              aria-invalid={reasonInvalid}
              aria-describedby={reasonInvalid ? 'ka-status-reason-error' : undefined}
            />
          </label>
          <p className="am-note">
            Cuti tanpa batas waktu — kursinya di kelas dilepas dan iuran tidak ditagih sampai admin mengaktifkan
            kembali. Saat aktif lagi, anak kembali ke levelnya bila masih ada kursi.
          </p>
        </>
      )}
      {next === 'nonaktif' && (
        <>
          <label className="am-lbl">
            Alasan berhenti
            <input
              ref={reasonRef}
              className="am-fld"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="mis. pindah kota"
              aria-invalid={reasonInvalid}
              aria-describedby={reasonInvalid ? 'ka-status-reason-error' : undefined}
            />
          </label>
          <p className="am-note" style={{ color: '#c0402a' }}>
            Akun orang tua tetap ada, tapi atlet keluar dari kelas dan tagihan berikutnya dibatalkan.
          </p>
        </>
      )}
      {error && (
        <p role="alert" id="ka-status-reason-error" className="am-alert">
          {error}
        </p>
      )}
      {canUpdate && (
        <button type="button" className="am-btn am-btn--dark" disabled={change.isPending} onClick={save}>
          {btnLabel}
        </button>
      )}
    </div>
  )
}
