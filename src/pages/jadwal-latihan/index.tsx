/**
 * Halaman Jadwal latihan (orang tua/atlet), kontrak jadwal-latihan.md,
 * desain v6 (JadwalLatihan.dc.html) — dibangun di atas kerangka
 * sidebar/kartu anak yang sama dengan Profil anak / Riwayat lomba / Komposisi
 * tubuh (lihat features/family/shell.tsx).
 *
 * Penyimpangan dari desain (kontrak §Owner decisions & §FE):
 * 1. "Sesi pengganti" TIDAK dibangun — tidak ada bagian, tidak ada tombol mati.
 * 2. "Booking sesi tambahan" TIDAK dibangun — begitu juga tombol sidebar
 *    "+ Booking Sesi Latihan" (tidak dirender).
 * 3. "Event" (uji level, lomba) dihapus dari kalender & legenda (bukan bagian
 *    kontrak jadwal-latihan, hanya contoh di desain).
 * 4. "Konfirmasi hadir" murni informasi buat coach (RSVP) — tidak pernah
 *    mengubah absensi; absensi coach selalu menang (owner decision #4).
 */
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  ErrorState,
  Sidebar,
  Skel,
  apiMessage,
  useAthleteDrawer,
} from '@/features/family/shell'
import { kidColorAt } from '@/features/family/model'
import {
  useAthleteAttendance,
  useCancelConfirm,
  useCancelIzin,
  useConfirmSession,
  useFamilySchedule,
  useSubmitIzin,
} from '@/features/family/jadwal-queries'
import { useFamilyAthletes } from '@/features/family/queries'
import {
  ATTENDANCE_REQ_PCT,
  IZIN_NOTE_MAX,
  IZIN_REASONS,
  STATUS_STYLE,
  attendanceDetailText,
  displayStatusOf,
  dowShort,
  dayNum,
  fullDateShortID,
  fullDateTimeID,
  izinFormError,
  meetsLevelReqLabel,
  mondayOfISO,
  noticeFor,
  shiftDaysISO,
  todayISOWIB,
  weekDates,
  weekRangeLabel,
} from '@/features/family/jadwal-model'
import type { IzinReason, ScheduleSession } from '@/features/family/jadwal-types'
import '../profil-anak/profil-anak.css'
import './jadwal-latihan.css'

function PageSkeleton() {
  return (
    <div className="pf-shell">
      <aside className="pf-sb" aria-hidden="true">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '4px 8px' }}>
          <Skel width={110} height={16} />
        </div>
        <div className="pf-sb-nav">
          {Array.from({ length: 10 }).map((_, i) => (
            <Skel key={i} width="100%" height={44} radius={14} />
          ))}
        </div>
      </aside>
      <main className="pf-main">
        <header style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <Skel width={220} height={11} />
          <Skel width={320} height={40} radius={8} />
          <Skel width={420} height={14} />
        </header>
        <Skel width="100%" height={200} radius={22} />
      </main>
    </div>
  )
}

interface IzinFormState {
  reason: IzinReason | ''
  note: string
  error: string
}

function emptyIzinForm(): IzinFormState {
  return { reason: '', note: '', error: '' }
}

function AttendanceCard({ athleteId, name, color, initials }: { athleteId: string; name: string; color: string; initials: string }) {
  const query = useAthleteAttendance(athleteId)
  if (query.isLoading) {
    return (
      <div className="jl-att-card">
        <Skel width="100%" height={80} />
      </div>
    )
  }
  if (query.isError || !query.data) {
    return (
      <div className="jl-att-card" role="alert">
        <span style={{ fontSize: 12, color: '#6c6e70' }}>{apiMessage(query.error, 'Gagal memuat riwayat kehadiran.')}</span>
      </div>
    )
  }
  const a = query.data
  const req = a.pct === null ? null : meetsLevelReqLabel(a.pct)
  const pctNull = a.pct === null
  return (
    <div className="jl-att-card">
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <span className="jl-avatar" style={{ background: color }}>{initials}</span>
        <span style={{ flex: 1, fontSize: 14, fontWeight: 600 }}>{name}</span>
        <span style={{ fontSize: 20, fontWeight: 600 }}>{pctNull ? '—' : `${a.pct}%`}</span>
      </div>
      {pctNull ? (
        <span style={{ fontSize: 12, color: '#4a4c4e' }}>Belum ada sesi yang dihitung</span>
      ) : (
        <>
          <span style={{ fontSize: 12, color: '#4a4c4e' }}>{attendanceDetailText(a.hadir, a.izin, a.alpa, a.total)}</span>
          <span className="pf-mono" data-testid={`att-req-${athleteId}`} style={{ fontSize: 10, color: req!.color }}>{req!.label}</span>
        </>
      )}
    </div>
  )
}

function JadwalLatihanContent({
  list,
}: {
  list: Array<{ id: string; name: string; first_name: string; initials: string; is_self: boolean }>
}) {
  const { isDrawer, drawerOpen, setDrawerOpen, drawerPanelRef, drawerToggleRef } = useAthleteDrawer()
  const today = todayISOWIB()
  const thisMonday = mondayOfISO(today)
  const [weekOffset, setWeekOffset] = useState(0)
  const [show, setShow] = useState<Record<string, boolean>>(() => Object.fromEntries(list.map((a) => [a.id, true])))
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null)
  const [izinOpenFor, setIzinOpenFor] = useState<string | null>(null)
  const [izinForm, setIzinForm] = useState<IzinFormState>(emptyIzinForm())

  const from = shiftDaysISO(thisMonday, -7)
  const to = shiftDaysISO(thisMonday, 20) // 4 minggu, cukup untuk minggu lalu/ini/depan
  const scheduleQuery = useFamilySchedule(from, to)

  // Mutasi dibuat untuk atlet sesi yang SEDANG dipilih (bukan anak pertama
  // di daftar) — setiap sesi adalah milik anak tertentu, dan endpoint
  // konfirmasi/izin ada di bawah /family/athletes/{athlete_id}/sessions/...
  // Sebelum sesi mana pun diklik, jatuhkan ke sesi "berikutnya" pertama yang
  // tampil (sama seperti default panel detail di bawah) supaya tombol
  // Konfirmasi/Izin tetap memanggil anak yang benar sejak render pertama.
  const allSessions = scheduleQuery.data?.sessions ?? []
  const defaultSession =
    allSessions.find((s) => s.session_id === selectedSessionId) ??
    allSessions
      .filter((s) => s.date > today && s.status !== 'diliburkan' && s.my_status !== 'izin')
      .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))[0] ??
    allSessions.slice().sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))[0]
  const mutationAthleteId = defaultSession?.athlete_id ?? list[0]?.id ?? ''
  const confirmMutation = useConfirmSession(mutationAthleteId)
  const cancelConfirmMutation = useCancelConfirm(mutationAthleteId)
  const izinMutation = useSubmitIzin(mutationAthleteId)
  const cancelIzinMutation = useCancelIzin(mutationAthleteId)

  const monday = shiftDaysISO(thisMonday, weekOffset * 7)
  const days = useMemo(() => weekDates(monday), [monday])

  if (scheduleQuery.isError) {
    return (
      <div className="pf-shell">
        {!isDrawer && <Sidebar athletes={list} active="Jadwal latihan" />}
        <main className="pf-main">
          <ErrorState message={apiMessage(scheduleQuery.error, 'Gagal memuat jadwal latihan.')} onRetry={() => void scheduleQuery.refetch()} />
        </main>
      </div>
    )
  }
  if (scheduleQuery.isLoading || !scheduleQuery.data) {
    return (
      <div className="pf-shell">
        {!isDrawer && <Sidebar athletes={list} active="Jadwal latihan" />}
        <main className="pf-main">
          <Skel width="100%" height={200} radius={22} />
        </main>
      </div>
    )
  }

  const data = scheduleQuery.data
  const visibleIds = list.filter((a) => show[a.id]).map((a) => a.id)
  const allShown = visibleIds.length === list.length
  const visibleSessions = data.sessions.filter((s) => show[s.athlete_id])

  const colorOf = (id: string) => kidColorAt(list.findIndex((a) => a.id === id))
  const athleteName = (id: string) => list.find((a) => a.id === id)?.first_name ?? ''
  const athleteInitials = (id: string) => list.find((a) => a.id === id)?.initials ?? ''

  // Sesi berikutnya per anak tampil (tanggal > hari ini, bukan libur/izin).
  const nextCards = visibleIds
    .map((id) => {
      const next = data.sessions
        .filter((s) => s.athlete_id === id && s.date > today && s.status !== 'diliburkan' && s.my_status !== 'izin')
        .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))[0]
      return next ? { athleteId: id, session: next } : null
    })
    .filter((x): x is { athleteId: string; session: ScheduleSession } => x !== null)

  const selected: ScheduleSession | null =
    data.sessions.find((s) => s.session_id === selectedSessionId) ??
    nextCards[0]?.session ??
    visibleSessions.slice().sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))[0] ??
    null

  function toggleChild(id: string | 'all') {
    if (id === 'all') {
      setShow(Object.fromEntries(list.map((a) => [a.id, true])))
      return
    }
    setShow(Object.fromEntries(list.map((a) => [a.id, a.id === id])))
  }

  function openIzin(session: ScheduleSession) {
    setIzinOpenFor(session.session_id)
    setIzinForm(emptyIzinForm())
  }

  function closeIzin() {
    setIzinOpenFor(null)
  }

  function submitIzin(e: React.FormEvent) {
    e.preventDefault()
    if (!selected) return
    const err = izinFormError(izinForm.reason, izinForm.note)
    if (err) {
      setIzinForm((f) => ({ ...f, error: err }))
      return
    }
    izinMutation.mutate(
      { sessionId: selected.session_id, payload: { reason: izinForm.reason as IzinReason, note: izinForm.note || null } },
      { onSuccess: () => setIzinOpenFor(null), onError: (e2) => setIzinForm((f) => ({ ...f, error: apiMessage(e2, 'Gagal mengirim izin.') })) },
    )
  }

  function toggleConfirm(session: ScheduleSession) {
    if (session.my_status === 'konfirmasi') {
      cancelConfirmMutation.mutate(session.session_id)
    } else {
      confirmMutation.mutate(session.session_id)
    }
  }

  function cancelIzin(session: ScheduleSession) {
    cancelIzinMutation.mutate(session.session_id)
  }

  const legend: Array<{ key: string; label: string }> = [
    { key: 'hadir', label: 'Hadir' },
    { key: 'izin', label: 'Izin' },
    { key: 'konfirmasi', label: 'Konfirmasi' },
    { key: 'libur', label: 'Libur' },
  ]

  return (
    <div className="pf-shell">
      {isDrawer ? (
        <div className="pf-drawer" data-open={drawerOpen || undefined} hidden={!drawerOpen}>
          <div className="pf-drawer__backdrop" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
          <div className="pf-drawer__panel" ref={drawerPanelRef} role="dialog" aria-modal="true" aria-label="Menu navigasi">
            <Sidebar athletes={list} active="Jadwal latihan" />
          </div>
        </div>
      ) : (
        <Sidebar athletes={list} active="Jadwal latihan" />
      )}
      <main className="pf-main">
        {isDrawer && (
          <button type="button" ref={drawerToggleRef} className="pf-drawer-toggle" onClick={() => setDrawerOpen(true)} aria-label="Buka menu">
            ☰ Menu
          </button>
        )}
        <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span className="pf-mono" style={{ fontSize: 11, letterSpacing: '0.1em', color: '#6c6e70' }}>JADWAL · IZIN · KEHADIRAN</span>
            <h1 style={{ margin: 0, fontSize: 40, fontWeight: 600, letterSpacing: '-0.03em', lineHeight: 1.05 }}>Jadwal latihan</h1>
            <span style={{ fontSize: 14, color: '#4a4c4e' }}>Semua jadwal anak dalam satu kalender. Hari ini {fullDateShortID(today)}.</span>
          </div>
          {list.length > 1 && (
            <div role="group" aria-label="Tampilkan anak" className="jl-kidchips">
              <button type="button" aria-pressed={allShown} className="jl-kidchip" data-active={allShown || undefined} onClick={() => toggleChild('all')}>
                Semua anak
              </button>
              {list.map((a, i) => (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={show[a.id] && !allShown}
                  aria-label={a.first_name}
                  className="jl-kidchip"
                  data-active={(show[a.id] && !allShown) || undefined}
                  onClick={() => toggleChild(a.id)}
                >
                  <span className="jl-avatar jl-avatar--sm" style={{ background: kidColorAt(i) }}>{a.initials}</span>
                  {a.first_name}
                </button>
              ))}
            </div>
          )}
        </header>

        {list.every((a) => a.is_self === false) && list.length === 0 && (
          <div className="pf-card" role="alert">Belum ada atlet aktif di akun ini.</div>
        )}

        {nextCards.length === 0 && (
          <div className="pf-card" data-testid="empty-next">Tidak ada sesi berikutnya untuk anak yang ditampilkan.</div>
        )}

        {nextCards.length > 0 && (
          <section aria-label="Sesi berikutnya" className="jl-next-grid">
            {nextCards.map(({ athleteId: id, session }) => {
              const st = displayStatusOf(session)
              const style = STATUS_STYLE[st]
              return (
                <button
                  key={session.session_id}
                  type="button"
                  data-testid={`next-${session.session_id}`}
                  className="jl-next-card"
                  style={{ borderLeftColor: colorOf(id) }}
                  onClick={() => {
                    setSelectedSessionId(session.session_id)
                    setIzinOpenFor(null)
                  }}
                >
                  <span style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center' }}>
                    <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                      <span className="jl-avatar" style={{ background: colorOf(id) }}>{athleteInitials(id)}</span>
                      <span>
                        <span className="pf-mono" style={{ display: 'block', fontSize: 10, letterSpacing: '0.08em', color: '#6c6e70' }}>
                          SESI BERIKUTNYA · {athleteName(id).toUpperCase()}
                        </span>
                        <span style={{ fontSize: 16, fontWeight: 600 }}>{fullDateShortID(session.date)} · {session.start.slice(0, 5)}</span>
                      </span>
                    </span>
                    <span className="pf-mono jl-pill" style={{ background: style.bg, color: style.fg }}>{style.label}</span>
                  </span>
                  <span style={{ fontSize: 13, color: '#4a4c4e' }}>{session.program}{session.level ? ` · ${session.level}` : ''}{session.venue ? ` · ${session.venue}` : ''}</span>
                </button>
              )
            })}
          </section>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
          <section aria-labelledby="cal-h" className="jl-calendar">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <h2 id="cal-h" style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>
                {weekOffset === 0 ? 'Minggu ini · ' : ''}{weekRangeLabel(monday)}
              </h2>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <button type="button" aria-label="Minggu sebelumnya" className="jl-weekbtn" onClick={() => setWeekOffset((w) => Math.max(-1, w - 1))} disabled={weekOffset <= -1}>‹</button>
                <button type="button" className="jl-weekbtn jl-weekbtn--wide" onClick={() => setWeekOffset(0)}>Minggu ini</button>
                <button type="button" aria-label="Minggu berikutnya" className="jl-weekbtn" onClick={() => setWeekOffset((w) => Math.min(1, w + 1))} disabled={weekOffset >= 1}>›</button>
              </div>
            </div>
            <div className="jl-week-grid">
              {days.map((d) => {
                const its = visibleSessions
                  .filter((s) => s.date === d)
                  .sort((a, b) => a.start.localeCompare(b.start))
                return (
                  <div key={d} className="jl-day" data-today={d === today || undefined}>
                    <div className="jl-day-head">
                      <span className="pf-mono jl-day-dow" style={{ fontSize: 10, color: '#6c6e70' }}>{dowShort(d)}</span>
                      <span className="jl-day-num" style={{ fontSize: 16, fontWeight: 600, color: d === today ? '#d8452a' : '#1b1c1e' }}>{dayNum(d)}</span>
                    </div>
                    <div className="jl-day-items">
                      {its.length === 0 ? (
                        <span className="jl-day-empty">Tidak ada sesi</span>
                      ) : (
                        its.map((it) => {
                          const st = displayStatusOf(it)
                          const style = STATUS_STYLE[st]
                          const on = selected?.session_id === it.session_id
                          return (
                            <button
                              key={it.session_id}
                              type="button"
                              aria-pressed={on}
                              aria-label={`${athleteName(it.athlete_id)}, ${it.program}, ${fullDateShortID(it.date)} ${it.start.slice(0, 5)}`}
                              data-testid={`item-${it.session_id}`}
                              className="jl-item"
                              data-active={on || undefined}
                              style={{ borderLeftColor: colorOf(it.athlete_id) }}
                              onClick={() => {
                                setSelectedSessionId(it.session_id)
                                setIzinOpenFor(null)
                              }}
                            >
                              <span className="pf-mono" style={{ fontSize: 9.5, color: '#4a4c4e' }}>{it.start.slice(0, 5)}</span>
                              <span style={{ fontSize: 11.5, fontWeight: 600, lineHeight: 1.25 }}>{it.program.replace(/^Reguler /, '')}</span>
                              <span style={{ fontSize: 10.5, color: '#6c6e70' }}>{athleteName(it.athlete_id)}</span>
                              {st !== 'none' && <span className="pf-mono jl-pill jl-pill--sm" style={{ background: style.bg, color: style.fg }}>{style.label}</span>}
                            </button>
                          )
                        })
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
            <div aria-label="Keterangan" style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 11, color: '#4a4c4e' }}>
              {legend.map((l) => (
                <span key={l.key} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span className="jl-legend-sw" style={{ background: STATUS_STYLE[l.key as keyof typeof STATUS_STYLE].fg }} />
                  {l.label}
                </span>
              ))}
            </div>
          </section>

          <section aria-labelledby="det-h" className="jl-detail">
            {!selected ? (
              <span style={{ fontSize: 13, color: '#6c6e70' }}>Pilih sesi di kalender untuk melihat detail.</span>
            ) : (
              (() => {
                const st = displayStatusOf(selected)
                const style = STATUS_STYLE[st]
                const notice = noticeFor(selected)
                const izinOpen = izinOpenFor === selected.session_id
                const canConfirm = selected.can_act
                const confirmLabel = selected.my_status === 'konfirmasi' ? 'Hadir dikonfirmasi ✓' : 'Konfirmasi hadir'
                return (
                  <>
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                      <span className="jl-avatar jl-avatar--lg" style={{ background: colorOf(selected.athlete_id) }}>{athleteInitials(selected.athlete_id)}</span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <span className="pf-mono" style={{ display: 'block', fontSize: 10, letterSpacing: '0.08em', color: '#6c6e70' }}>
                          {athleteName(selected.athlete_id).toUpperCase()} · {fullDateShortID(selected.date).toUpperCase()}
                        </span>
                        <h2 id="det-h" style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>{selected.program}{selected.level ? ` · ${selected.level}` : ''}</h2>
                      </div>
                      <span className="pf-mono jl-pill" style={{ background: style.bg, color: style.fg }}>{style.label}</span>
                    </div>
                    <dl className="jl-detail-rows">
                      <dt>Waktu</dt><dd>{fullDateTimeID(selected.date, selected.start, selected.end)}</dd>
                      <dt>Tempat</dt><dd>{selected.venue ?? '—'}</dd>
                      <dt>Coach</dt><dd>{selected.coaches.join(' & ') || '—'}</dd>
                      <dt>Materi</dt><dd>{selected.materials_title ?? '—'}</dd>
                    </dl>
                    {notice && (
                      <div className="jl-notice" data-testid="session-notice">{notice}</div>
                    )}
                    {canConfirm && !izinOpen && (
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {selected.my_status !== 'izin' && (
                          <button
                            type="button"
                            className="jl-actionbtn"
                            data-variant={selected.my_status === 'konfirmasi' ? 'done' : 'dark'}
                            disabled={confirmMutation.isPending || cancelConfirmMutation.isPending}
                            onClick={() => toggleConfirm(selected)}
                          >
                            {confirmLabel}
                          </button>
                        )}
                        {selected.my_status === 'izin' ? (
                          <button type="button" className="jl-actionbtn" data-variant="ghost" disabled={cancelIzinMutation.isPending} onClick={() => cancelIzin(selected)}>
                            Batalkan izin
                          </button>
                        ) : (
                          <button type="button" className="jl-actionbtn" data-variant="ghost" onClick={() => openIzin(selected)}>
                            Izin tidak hadir
                          </button>
                        )}
                      </div>
                    )}

                    {izinOpen && (
                      <form onSubmit={submitIzin} className="jl-izin-form">
                        <span style={{ fontSize: 14, fontWeight: 600 }}>Izin untuk {athleteName(selected.athlete_id)}</span>
                        <div role="radiogroup" aria-label="Alasan" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          {IZIN_REASONS.map((r) => (
                            <button
                              key={r.key}
                              type="button"
                              role="radio"
                              aria-checked={izinForm.reason === r.key}
                              className="jl-reason-chip"
                              data-active={izinForm.reason === r.key || undefined}
                              onClick={() => setIzinForm((f) => ({ ...f, reason: r.key, error: '' }))}
                            >
                              {r.label}
                            </button>
                          ))}
                        </div>
                        <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12 }}>
                          Catatan untuk coach (opsional)
                          <input
                            className="pf-fld"
                            value={izinForm.note}
                            maxLength={IZIN_NOTE_MAX}
                            onChange={(e) => setIzinForm((f) => ({ ...f, note: e.target.value }))}
                            placeholder="mis. demam sejak kemarin"
                          />
                        </label>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, alignItems: 'center' }}>
                          {izinForm.error && <span role="alert" style={{ fontSize: 12, color: '#c0402a' }}>{izinForm.error}</span>}
                          <button type="button" className="pf-btn-ghost" onClick={closeIzin}>Batal</button>
                          <button type="submit" className="pf-btn-dark" disabled={izinMutation.isPending} aria-busy={izinMutation.isPending || undefined}>Kirim izin</button>
                        </div>
                      </form>
                    )}
                  </>
                )
              })()
            )}
          </section>
        </div>

        <section aria-labelledby="hd-h" className="pf-card" style={{ borderRadius: 22, padding: 18 }}>
          <h2 id="hd-h" style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Riwayat kehadiran</h2>
          <div className="jl-att-grid">
            {visibleIds.map((id) => (
              <AttendanceCard key={id} athleteId={id} name={athleteName(id)} color={colorOf(id)} initials={athleteInitials(id)} />
            ))}
          </div>
          <span style={{ fontSize: 11, color: '#6c6e70' }}>Dihitung dari 3 bulan kalender terakhir (izin & sesi libur/mendatang tidak dihitung). Syarat naik level: kehadiran ≥{ATTENDANCE_REQ_PCT}%.</span>
        </section>
      </main>
    </div>
  )
}

export function JadwalLatihanPage() {
  const athletesQuery = useFamilyAthletes()
  const list = (athletesQuery.data ?? []).filter((a) => a.status === 'active' || a.status === 'trial')
  const [params] = useSearchParams()
  void params

  if (athletesQuery.isLoading) {
    return (
      <div className="pf">
        <PageSkeleton />
      </div>
    )
  }
  if (athletesQuery.isError) {
    return (
      <div className="pf">
        <div className="pf-shell">
          <main className="pf-main">
            <ErrorState message={apiMessage(athletesQuery.error, 'Gagal memuat data anak.')} onRetry={() => void athletesQuery.refetch()} />
          </main>
        </div>
      </div>
    )
  }
  if (list.length === 0) {
    return (
      <div className="pf">
        <div className="pf-shell">
          <main className="pf-main">
            <div className="pf-card" role="alert" data-testid="empty-no-active">
              Belum ada atlet aktif di akun ini. Jadwal latihan muncul setelah pendaftaran disetujui.
            </div>
          </main>
        </div>
      </div>
    )
  }

  return (
    <div className="pf">
      <JadwalLatihanContent list={list} />
    </div>
  )
}
