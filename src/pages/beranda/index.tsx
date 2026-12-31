/**
 * Halaman Beranda atlet/orang tua — Tahap A + Tahap B (kontrak
 * beranda-atlet.md, beranda-tahapB.md), desain v8 (AtletHome.dc.html /
 * BerandaHP.dc.html, 390 px: kerangka sidebar sama dgn Profil anak dkk,
 * lihat features/family/shell.tsx). Tahap B menambahkan sel KPI
 * Pembayaran, "Report sesi" (navigasi ‹›, bintang, tren, catatan coach) dan
 * "Jadwal minggu depan" (grid 7 hari di desktop, daftar vertikal di 390).
 *
 * Hanya bagian yang datanya sudah ada ditampilkan (keputusan owner 30 Des
 * 2026) — lihat daftar penyimpangan di bawah. Shapes diverifikasi
 * field-demi-field terhadap bh-backend commit 10da6c9 (Tahap A) / lihat
 * laporan tugas untuk commit Tahap B (app/schemas/family_home.py).
 *
 * Penyimpangan dari desain (kontrak §Owner decision Tahap A + §Layout
 * Tahap B, dicatat juga di laporan tugas):
 * 1. TIDAK dirender sama sekali (bukan kartu kosong/tautan mati): strip
 *    "Latihan hari ini" + "Check-in latihan", "Kurikulum dicapai",
 *    "Menuju {level}" (donut syarat), "Tugas latihan", kartu POIN di foto,
 *    komposisi latihan (Teknik/Trik). Semua bergantung pada fitur yang
 *    belum dibangun (Progres, Kelas saya) atau data yang belum ada (poin
 *    gamifikasi) — kontrak Tahap B §Layout Row 1: "'Menuju' dan 'Tugas'
 *    tergantung fitur belum dibangun → tidak dirender; row 1 re-balance
 *    photo + Report sesi mengisi lebar". Link ↗ "Progres" di Report sesi
 *    TIDAK dirender (halaman belum ada, kontrak §Report sesi).
 * 2. "Surat sehat" sudah tidak ada di kartu kesehatan v8 — hanya alergi/
 *    kondisi kesehatan/kelengkapan.
 * 3. KPI "Sesi bulan ini"/"Kehadiran" bertaut ke /jadwal-latihan (sejak
 *    f031a63 — /jadwal-latihan ada sekarang); "Lomba diikuti" bertaut ke
 *    /riwayat-lomba (sudah ada).
 * 4. Pil status pembayaran di KPI row (desain: kotak kelima di sebelah 3
 *    KPI) tidak diduplikasi — status pembayaran sudah ada di accordion.
 * 5. Kartu "Komposisi tubuh" TIDAK menampilkan pembagian Otot/Lemak/Tulang
 *    (desain v8 "K.comp.split" + tiles lemak/otot): backend Tahap A
 *    me-reuse CardsOut (kartu "Pengukuran terakhir" di /komposisi-tubuh)
 *    apa adanya, yang hanya berisi tinggi + delta berupa string, BUKAN
 *    nilai mutlak lemak/otot/tulang. Beranda hanya menampilkan berat total
 *    (titik tren terakhir), tinggi, dan tren berat 6 bulan — data yang
 *    benar-benar ada di respons.
 * 6. `AthleteHomeHeaderOut.cover_photo_id` (field BE, review point 3) TIDAK
 *    dipakai di sini — kartu foto besar memakai `detail.cover.id` dari
 *    GET /family/athletes/{id} (useFamilyAthlete), bukan field ini. Field
 *    BE tetap dibiarkan (harmless, bukan dead code di BE: dipakai tempat
 *    lain seperti daftar anak), hanya tidak dikonsumsi lewat respons /home.
 */
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AuthedImage,
  ErrorState,
  Icon,
  KidPicker,
  Sidebar,
  Skel,
  apiMessage,
  useAthleteDrawer,
} from '@/features/family/shell'
import { useBerandaHome, useFamilyAthlete, useFamilyAthletes } from '@/features/family/queries'
import { kidColorAt } from '@/features/family/model'
import {
  buildHealthRow,
  buildHours,
  buildKomposisi,
  buildKomposisiRow,
  buildKpis,
  buildNextWeek,
  buildPaymentRow,
  buildReportCard,
  materialsFooterLabel,
  sinceLabel,
  subtitleDaysLabel,
  todayLabelWIB,
} from '@/features/family/beranda-model'
import type { FamilyAthleteListItem } from '@/features/family/types'
import '../profil-anak/profil-anak.css'
import './beranda.css'

const ACCENT = '#d8452a'

const STATUS_CARD: Record<string, { pill: string; body: string }> = {
  pending: {
    pill: 'Menunggu konfirmasi',
    body: 'Pendaftaran sudah terkirim dan sedang ditinjau admin. Beranda terbuka penuh setelah latihan pertama dimulai.',
  },
  trial: {
    pill: 'Sesi coba dijadwalkan',
    body: 'Sesi coba sudah dijadwalkan — detail waktu dan tempat ada di halaman Pendaftaran. Beranda terbuka penuh setelah latihan pertama dimulai.',
  },
}

function PageSkeleton() {
  return (
    <div className="pf-shell">
      <aside className="pf-sb" aria-hidden="true">
        <Skel width={110} height={16} />
        <div className="pf-sb-nav">
          {Array.from({ length: 10 }).map((_, i) => (
            <Skel key={i} width="100%" height={44} radius={14} />
          ))}
        </div>
      </aside>
      <main className="pf-main">
        <Skel width={220} height={11} />
        <Skel width={320} height={40} radius={8} />
        <div className="bh-grid">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skel key={i} width="100%" height={260} radius={20} />
          ))}
        </div>
      </main>
    </div>
  )
}

function BerandaContent({ list, athleteId }: { list: FamilyAthleteListItem[]; athleteId: string }) {
  const [, setParams] = useSearchParams()
  const athleteQuery = useFamilyAthlete(athleteId)
  const homeQuery = useBerandaHome(athleteId)
  const { isDrawer, drawerOpen, setDrawerOpen, drawerPanelRef, drawerToggleRef } = useAthleteDrawer()
  const [reportIdx, setReportIdx] = useState<number | null>(null)
  // Accordion (Tahap B kontrak §Layout, desain v8 AtletHome.dc.html): satu
  // panel terbuka sekaligus, Pembayaran ('bayar') terbuka secara default
  // (match this.state.open = 'bayar' di desain).
  const [openAccordion, setOpenAccordion] = useState<string | null>('bayar')

  useEffect(() => {
    setReportIdx(null)
    setOpenAccordion('bayar')
  }, [athleteId])

  function selectAthlete(id: string) {
    setParams((p) => {
      const next = new URLSearchParams(p)
      next.set('anak', id)
      return next
    })
  }

  if (athleteQuery.isError || homeQuery.isError) {
    return (
      <div className="pf-shell">
        {!isDrawer && <Sidebar athletes={list} active="Beranda" />}
        <main className="pf-main">
          <ErrorState
            message={apiMessage(athleteQuery.error ?? homeQuery.error, 'Gagal memuat Beranda.')}
            onRetry={() => {
              void athleteQuery.refetch()
              void homeQuery.refetch()
            }}
          />
        </main>
      </div>
    )
  }

  if (athleteQuery.isLoading || homeQuery.isLoading || !athleteQuery.data || !homeQuery.data) {
    return (
      <div className="pf-shell">
        {!isDrawer && <Sidebar athletes={list} active="Beranda" />}
        <main className="pf-main">
          <div className="bh-grid">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skel key={i} width="100%" height={260} radius={20} />
            ))}
          </div>
        </main>
      </div>
    )
  }

  const detail = athleteQuery.data
  const home = homeQuery.data
  const idx = list.findIndex((a) => a.id === athleteId)
  const color = kidColorAt(idx < 0 ? 0 : idx)
  const first = detail.first_name

  const header = (
    <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
      <KidPicker list={list} activeId={athleteId} onSelect={selectAthlete} />
      <span className="pf-mono" style={{ fontSize: 11, letterSpacing: '0.1em', color: '#6c6e70' }}>{todayLabelWIB()}</span>
    </header>
  )

  if (home.gated) {
    const card = STATUS_CARD[home.athlete.status] ?? STATUS_CARD.pending
    return (
      <div className="pf-shell">
        {isDrawer ? (
          <div className="pf-drawer" data-open={drawerOpen || undefined} hidden={!drawerOpen}>
            <div className="pf-drawer__backdrop" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
            <div className="pf-drawer__panel" ref={drawerPanelRef} role="dialog" aria-modal="true" aria-label="Menu navigasi">
              <Sidebar athletes={list} active="Beranda" />
            </div>
          </div>
        ) : (
          <Sidebar athletes={list} active="Beranda" />
        )}
        <main className="pf-main">
          {isDrawer && (
            <button type="button" ref={drawerToggleRef} className="pf-drawer-toggle" onClick={() => setDrawerOpen(true)} aria-label="Buka menu">
              ☰ Menu
            </button>
          )}
          {header}
          <div>
            <h1 style={{ margin: 0, fontSize: 40, fontWeight: 600, letterSpacing: '-0.03em', lineHeight: 1.05 }}>{detail.name}</h1>
            <span style={{ display: 'block', marginTop: 6, fontSize: 14, color: '#6c6e70' }}>
              {detail.age} tahun{detail.program.name ? ` · ${detail.program.name}` : ''}
            </span>
          </div>
          <div className="bh-status-card">
            <span style={{ fontSize: 13, fontWeight: 600, padding: '6px 10px', borderRadius: 999, background: '#fff3df', color: '#8a5a00', alignSelf: 'flex-start' }}>
              {card.pill}
            </span>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: '#1b1c1e' }}>{card.body}</p>
            <a href="/daftar" className="pf-btn-dark" style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', minHeight: 40, padding: '0 16px', borderRadius: 12, color: '#ffffff' }}>
              Lihat status pendaftaran
            </a>
          </div>
        </main>
      </div>
    )
  }

  const kpis = buildKpis(home)
  const hours = buildHours(home, ACCENT)
  const komposisi = buildKomposisi(home.measurement, ACCENT)
  const accordion = [
    buildPaymentRow(home.payment),
    buildKomposisiRow(home.measurement, first),
    buildHealthRow(home.health),
  ]
  const reportSessions = home.report_sessions ?? []
  const effectiveReportIdx = reportIdx ?? reportSessions.length - 1
  const reportCard = buildReportCard(reportSessions, effectiveReportIdx)
  const materialsFooter = materialsFooterLabel(home.materials_scored, home.materials_total)
  const nextWeek = buildNextWeek(home.next_week)
  const subtitleDays = home.subtitle_days && home.subtitle_days.length ? ` (${subtitleDaysLabel(home.subtitle_days)})` : ''

  return (
    <div className="pf-shell">
      {isDrawer ? (
        <div className="pf-drawer" data-open={drawerOpen || undefined} hidden={!drawerOpen}>
          <div className="pf-drawer__backdrop" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
          <div className="pf-drawer__panel" ref={drawerPanelRef} role="dialog" aria-modal="true" aria-label="Menu navigasi">
            <Sidebar athletes={list} active="Beranda" />
          </div>
        </div>
      ) : (
        <Sidebar athletes={list} active="Beranda" />
      )}
      <main className="pf-main">
        {isDrawer && (
          <button type="button" ref={drawerToggleRef} className="pf-drawer-toggle" onClick={() => setDrawerOpen(true)} aria-label="Buka menu">
            ☰ Menu
          </button>
        )}
        {header}

        <section style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: '20px 40px' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 40, fontWeight: 600, letterSpacing: '-0.03em', lineHeight: 1.05 }}>{detail.name}</h1>
            <span style={{ display: 'block', marginTop: 6, fontSize: 14, color: '#6c6e70' }}>
              {detail.age} tahun{home.athlete.level ? ` · ${home.athlete.level.name}` : ''} · {detail.program.name}{subtitleDays}
            </span>
          </div>
          <div className="bh-kpis" role="group" aria-label="Ringkasan">
            {kpis.map((k) => {
              const style = k.filledBg
                ? { padding: '8px 16px', margin: '-8px 0', borderRadius: 14, background: k.filledBg, borderRight: '1px solid transparent' }
                : undefined
              return k.href ? (
                <a key={k.key} href={k.href} className="bh-kpi" style={style}>
                  <div style={{ fontSize: 13, color: '#6c6e70' }}>{k.label}</div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 6 }}>
                    <span className="bh-kpi-value" style={k.filledFg ? { color: k.filledFg } : undefined}>{k.value}</span>
                    <span style={{ fontSize: 13, fontWeight: 600, color: k.subColor }}>{k.sub}</span>
                  </div>
                </a>
              ) : (
                <div key={k.key} className="bh-kpi" style={style}>
                  <div style={{ fontSize: 13, color: '#6c6e70' }}>{k.label}</div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 6 }}>
                    <span className="bh-kpi-value" style={k.filledFg ? { color: k.filledFg } : undefined}>{k.value}</span>
                    <span style={{ fontSize: 13, fontWeight: 600, color: k.subColor }}>{k.sub}</span>
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        <div className="bh-row1">
          <a href="/profil-anak" className="bh-photo" style={{ background: color }}>
            {detail.cover ? (
              <AuthedImage path={`/family/athletes/${detail.id}/photos/${detail.cover.id}/file?size=full`} alt={`Foto ${first}`} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 28%' }} />
            ) : (
              <span aria-hidden="true" className="bh-photo-initial">{detail.initials}</span>
            )}
            <div className="bh-photo-caption">
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 16, fontWeight: 600 }}>{detail.name}</div>
                <div style={{ fontSize: 12, color: '#6c6e70' }}>
                  {detail.program.name}{home.athlete.member_since ? ` · ${sinceLabel(home.athlete.member_since)}` : ''}
                </div>
              </div>
              {home.athlete.level && (
                <span className="pf-mono" style={{ flex: 'none', padding: '6px 10px', borderRadius: 999, border: '1px solid #dcdddd', fontSize: 12, color: '#1b1c1e' }}>
                  {home.athlete.level.name.toUpperCase()}
                </span>
              )}
            </div>
          </a>

          <div className="bh-report-card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, letterSpacing: '-0.01em' }}>Report sesi</h2>
              {reportSessions.length > 0 && (
                <div style={{ display: 'flex', gap: 6, flex: 'none' }}>
                  <button
                    type="button"
                    aria-label="Sesi sebelumnya"
                    className="bh-report-navbtn"
                    disabled={effectiveReportIdx <= 0}
                    onClick={() => setReportIdx(Math.max(0, effectiveReportIdx - 1))}
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    aria-label="Sesi berikutnya"
                    className="bh-report-navbtn"
                    disabled={effectiveReportIdx >= reportSessions.length - 1}
                    onClick={() => setReportIdx(Math.min(reportSessions.length - 1, effectiveReportIdx + 1))}
                  >
                    ›
                  </button>
                </div>
              )}
            </div>

            {!reportCard ? (
              <div style={{ flex: 1, display: 'flex', alignItems: 'center' }}>
                <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: '#4a4c4e' }}>Belum ada laporan sesi. Laporan muncul setelah coach mengirim sesi.</p>
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className="pf-mono" style={{ fontSize: 10, letterSpacing: '0.06em', padding: '4px 8px', borderRadius: 6, background: '#ffffff', color: '#4a4c4e' }}>{reportCard.posLabel}</span>
                  <span className="pf-mono" style={{ fontSize: 10, color: '#6c6e70' }}>{reportCard.meta}</span>
                </div>
                <ul aria-live="polite" style={{ flex: 1, listStyle: 'none', margin: 0, background: '#ffffff', borderRadius: 16, padding: '4px 14px', display: 'flex', flexDirection: 'column' }}>
                  {reportCard.items.map((it) => (
                    <li key={it.materialId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '9px 0', borderBottom: '1px solid #f2f2f2', minWidth: 0 }}>
                      <span style={{ minWidth: 0, fontSize: 13, lineHeight: '17px' }}>{it.name}</span>
                      <span style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span role="img" aria-label={it.starsAria} className="pf-mono" style={{ fontSize: 13, letterSpacing: '0.02em' }}>{it.stars}</span>
                        <span className="pf-mono" style={{ fontSize: 10, minWidth: 26, textAlign: 'right', color: it.trendColor }}>{it.trendLabel}</span>
                      </span>
                    </li>
                  ))}
                </ul>
                {reportCard.note && (
                  <div style={{ background: '#ffffff', borderRadius: 16, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span className="pf-mono" style={{ fontSize: 10, letterSpacing: '0.06em', color: '#6c6e70' }}>{reportCard.noteLabel}</span>
                    <p style={{ margin: 0, fontSize: 12, lineHeight: 1.5, color: '#1b1c1e' }}>&ldquo;{reportCard.note}&rdquo;</p>
                  </div>
                )}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, color: '#6c6e70' }}>
                  <span>Nilai coach 1–5</span>
                  {materialsFooter && <span className="pf-mono" style={{ marginLeft: 'auto', fontSize: 10, letterSpacing: '0.06em' }}>{materialsFooter}</span>}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="bh-row2">
          <div className="bh-accordion-card">
            {accordion.map((a) => (
              <AccordionRow
                key={a.key}
                row={a}
                open={openAccordion === a.key}
                onToggle={() => setOpenAccordion((cur) => (cur === a.key ? null : a.key))}
              />
            ))}
          </div>

          {nextWeek && (
            <section aria-labelledby="nw-h" className="bh-nextweek-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div style={{ minWidth: 0 }}>
                  <h2 id="nw-h" style={{ margin: 0, fontSize: 18, fontWeight: 600, letterSpacing: '-0.01em' }}>Jadwal minggu depan</h2>
                  <div className="pf-mono" style={{ marginTop: 4, fontSize: 11, color: '#6c6e70' }}>{nextWeek.rangeLabel} · {nextWeek.sessionCountLabel}</div>
                </div>
                <a href="/jadwal-latihan" className="pf-mono bh-nw-semua">SEMUA ›</a>
              </div>

              <div className="bh-nw-grid" style={{ gridTemplateRows: `62px repeat(${Math.max(1, nextWeek.timeRows.length)}, 56px)` }}>
                {nextWeek.days.map((d, i) => (
                  <div key={`bg-${d.dateISO}`} aria-hidden="true" style={{ gridColumn: i + 2, gridRow: `1 / span ${nextWeek.timeRows.length + 1}`, borderLeft: '1px solid #f0f0f0', background: d.isHoliday ? '#f6f6f6' : 'transparent' }} />
                ))}
                {nextWeek.timeRows.map((t, i) => (
                  <div key={t} className="pf-mono" style={{ gridColumn: '1 / -1', gridRow: i + 2, borderTop: '1px dashed #e6e7e7', fontSize: 10, color: '#6c6e70', paddingTop: 5 }}>{t}</div>
                ))}
                {nextWeek.days.map((d, i) => (
                  <div key={d.dateISO} style={{ gridColumn: i + 2, gridRow: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, paddingTop: 2 }}>
                    <span style={{ fontSize: 11, color: '#6c6e70' }}>{d.label}</span>
                    <span
                      className="pf-mono"
                      style={{
                        width: 30, height: 30, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 12,
                        fontWeight: d.hasSession ? 600 : 500,
                        background: d.hasSession ? ACCENT : 'transparent',
                        color: d.hasSession ? '#ffffff' : d.isHoliday ? '#6c6e70' : '#1b1c1e',
                      }}
                    >
                      {d.dateNum}
                    </span>
                  </div>
                ))}
                {nextWeek.blocks.map((b, i) => (
                  <div
                    key={i}
                    className="bh-nw-block"
                    data-kind={b.kind}
                    style={{ gridColumn: b.dayIndex + 2, gridRow: b.rowIndex + 2 }}
                  >
                    <div style={{ fontSize: 11, lineHeight: '16px', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.title}</div>
                    {b.sub && <div className="pf-mono" style={{ fontSize: 10, lineHeight: '14px', opacity: 0.8, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.sub}</div>}
                  </div>
                ))}
              </div>

              <div className="bh-nw-list" aria-hidden="true">
                {nextWeek.byDay.map((d) => (
                  <div key={d.label + d.dateNum} className="bh-nw-list-day" data-holiday={d.isHoliday || undefined}>
                    <div className="bh-nw-list-head">
                      <span style={{ fontSize: 11, color: '#6c6e70' }}>{d.label}</span>
                      <span className="pf-mono" style={{ fontSize: 12, fontWeight: d.hasSession ? 600 : 500, color: d.hasSession ? ACCENT : '#1b1c1e' }}>{d.dateNum}</span>
                    </div>
                    <div className="bh-nw-list-items">
                      {d.sessions.length === 0 ? (
                        <span className="bh-nw-list-empty">Tidak ada sesi</span>
                      ) : (
                        d.sessions.map((s, i) => (
                          <div key={i} className="bh-nw-block bh-nw-block--list" data-kind={s.kind}>
                            <div style={{ fontSize: 12, fontWeight: 600 }}>{s.title}</div>
                            {s.sub && <div className="pf-mono" style={{ fontSize: 10, opacity: 0.8 }}>{s.sub}</div>}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {(hours || komposisi) && (
          <div className="bh-row3">
            {hours && (
              <div className="bh-hours-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, letterSpacing: '-0.01em' }}>Jam latihan</h2>
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                  <span style={{ fontSize: 32, fontWeight: 600, letterSpacing: '-0.02em' }}>{hours.totalLabel}</span>
                  <span style={{ fontSize: 12, lineHeight: '16px', color: '#6c6e70' }}>minggu ini<br />{hours.rangeLabel}</span>
                </div>
                <div role="img" aria-label={hours.aria} className="bh-hours-bars">
                  {hours.bars.map((b, i) => (
                    <div key={i} className="bh-hours-bar-col">
                      <span className="pf-mono" style={{ fontSize: 10, padding: '3px 6px', borderRadius: 6, background: '#fdece8', color: '#c0402a', visibility: b.tipVisible ? 'visible' : 'hidden' }}>
                        {b.tip}
                      </span>
                      <div className="bh-hours-bar" style={{ height: b.heightPx, background: b.color }} />
                      <span className="pf-mono" style={{ fontSize: 10, color: '#6c6e70' }}>{b.day}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {komposisi && (
              <a href="/komposisi-tubuh" className="bh-komposisi-card">
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px 12px' }}>
                  <div style={{ minWidth: 0 }}>
                    <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, letterSpacing: '-0.01em' }}>Komposisi tubuh</h2>
                    <div className="pf-mono" style={{ marginTop: 4, fontSize: 11, color: '#6c6e70' }}>
                      PENGUKURAN {komposisi.dateLabel}{komposisi.byLabel ? ` · ${komposisi.byLabel}` : ''}
                    </div>
                  </div>
                  <span className="pf-mono" style={{ padding: '6px 12px', borderRadius: 999, background: '#ffffff', border: '1px solid #e2e3e3', fontSize: 11, color: '#4a4c4e' }}>DETAIL ›</span>
                </div>
                <div className="bh-comp-row">
                  <div className="bh-comp-left">
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
                      <span className="pf-mono" style={{ fontSize: 10, letterSpacing: '0.06em', color: '#6c6e70' }}>BERAT BADAN</span>
                      <span>
                        <span style={{ fontSize: 24, fontWeight: 600, letterSpacing: '-0.02em' }}>{komposisi.totalKg}</span> <span style={{ fontSize: 12, color: '#6c6e70' }}>kg</span>
                        {komposisi.weightDelta && <span className="pf-mono" style={{ marginLeft: 8, fontSize: 11, color: '#4a4c4e' }}>{komposisi.weightDelta}</span>}
                      </span>
                    </div>
                    {komposisi.hasTrend && (
                      <div style={{ borderTop: '1px dashed #e2e3e3', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <span className="pf-mono" style={{ fontSize: 10, letterSpacing: '0.06em', color: '#6c6e70' }}>BERAT 6 BULAN (KG)</span>
                        <div role="img" aria-label={komposisi.trendAria} className="bh-trend-row">
                          {komposisi.trend.map((b, i) => (
                            <div key={i} className="bh-trend-col">
                              <span className="pf-mono" style={{ fontSize: 10, color: b.color === ACCENT ? '#c0402a' : '#6c6e70' }}>{b.value}</span>
                              <div className="bh-trend-bar" style={{ height: b.heightPx, background: b.color }} />
                              <span className="pf-mono" style={{ fontSize: 10, color: '#6c6e70' }}>{b.month}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="bh-comp-tiles">
                    <div className="bh-comp-tile" style={komposisi.heightCm == null ? { background: '#fffaf8', border: '1px solid #f0c4b8' } : undefined}>
                      <span style={{ fontSize: 12, color: '#6c6e70' }}>Tinggi badan</span>
                      <span>
                        {komposisi.heightCm != null ? (
                          <><span style={{ fontSize: 24, fontWeight: 600, letterSpacing: '-0.02em' }}>{komposisi.heightCm.toFixed(1).replace('.', ',')}</span> <span style={{ fontSize: 12, color: '#6c6e70' }}>cm</span></>
                        ) : (
                          <span style={{ fontSize: 17, fontWeight: 600, color: '#b53a22' }}>Belum tercatat</span>
                        )}
                      </span>
                      {komposisi.heightMissingNote && (
                        <span className="pf-mono" style={{ fontSize: 10, lineHeight: '14px', color: '#4a4c4e' }}>{komposisi.heightMissingNote}</span>
                      )}
                    </div>
                  </div>
                </div>
              </a>
            )}
          </div>
        )}
      </main>
    </div>
  )
}

function AccordionRow({
  row,
  open,
  onToggle,
}: {
  row: ReturnType<typeof buildPaymentRow>
  open: boolean
  onToggle: () => void
}) {
  const headerId = `bh-acc-header-${row.key}`
  const panelId = `bh-acc-panel-${row.key}`
  return (
    <div className="bh-accordion-row">
      <button
        type="button"
        id={headerId}
        className="bh-accordion-btn"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
      >
        <span>{row.title}</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="pf-mono" style={{ fontSize: 10, padding: '4px 8px', borderRadius: 6, background: row.pillBg, color: row.pillFg }}>{row.pill}</span>
          <svg
            aria-hidden="true"
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#4a4c4e"
            strokeWidth={2}
            strokeLinecap="round"
            style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s ease' }}
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </span>
      </button>
      {open && (
        <a href={row.href} id={panelId} aria-labelledby={headerId} className="bh-accordion-panel">
          <span aria-hidden="true" className="bh-accordion-icon">
            <Icon name={row.icon} size={18} stroke="#1b1c1e" width={1.6} />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, lineHeight: '18px', fontWeight: 600 }}>{row.line1}</div>
            {row.line2 && <div style={{ fontSize: 12, lineHeight: '16px', color: '#6c6e70' }}>{row.line2}</div>}
          </div>
          <span aria-hidden="true" style={{ color: '#6c6e70' }}>↗</span>
        </a>
      )}
    </div>
  )
}

export function BerandaPage() {
  const athletesQuery = useFamilyAthletes()
  const list = athletesQuery.data ?? []
  const [params] = useSearchParams()
  const requestedId = params.get('anak')
  // Tanpa ?anak=, buka anak yang sudah aktif lebih dulu (login keluarga
  // dengan anak aktif diarahkan ke sini), baru anak pertama.
  const defaultId = (list.find((a) => a.status === 'active') ?? list[0])?.id
  const activeId = (requestedId && list.some((a) => a.id === requestedId) ? requestedId : defaultId) ?? null

  if (athletesQuery.isLoading) {
    return (
      <div className="pf">
        <PageSkeleton />
      </div>
    )
  }
  // Keluarga tanpa anak terdaftar sama sekali (belum pernah kirim
  // pendaftaran) — kontrak §Status gates: tidak ada yang bisa ditampilkan
  // di Beranda, arahkan ke Pendaftaran (bukan kartu kosong). Ini bukan
  // galat: jangan pakai ErrorState ("Gagal memuat" + "Coba lagi").
  if (athletesQuery.isError) {
    return (
      <div className="pf">
        <div className="pf-shell">
          <main className="pf-main">
            <ErrorState message="Gagal memuat Beranda." onRetry={() => void athletesQuery.refetch()} />
          </main>
        </div>
      </div>
    )
  }
  if (!activeId) {
    return (
      <div className="pf">
        <div className="pf-shell">
          <main className="pf-main">
            <div className="pf-card" data-testid="empty-no-athlete" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Belum ada pendaftaran</h2>
              <p style={{ margin: 0, color: '#4a4c4e' }}>Daftarkan anak terlebih dahulu. Beranda tampil setelah ada anak di akun ini.</p>
              <a href="/daftar" className="pf-btn-dark" style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '0 16px', borderRadius: 12, color: '#ffffff' }}>
                Buka Pendaftaran
              </a>
            </div>
          </main>
        </div>
      </div>
    )
  }

  return (
    <div className="pf">
      <BerandaContent list={list} athleteId={activeId} />
    </div>
  )
}
