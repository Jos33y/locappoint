// Reliability (adminfix2): every business's score as a list with a side panel, like Businesses.
// The list shows the score, the badge and where the points went at a glance; the panel shows what
// counted, the badge checks as ticks and crosses, and the one action that fits (remove a badge that
// is held, restore one that was removed).
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowUpRight, Building2, Check, RotateCw, X } from 'lucide-react'
import { CHECKS, PARTS, excuseCancellation, loadAdminReliability, loadAdminReliabilityBusiness, setBadge } from '../../../services/reliability'
import { Dot, IconButton, Panel, Pager, Pills, SkeletonRows, lastIn, since, useAddress, useListKeys, useMedia } from '../components/ListKit'
import '../../../styles/admin/lists.css'
import '../../../styles/admin/reliability.css'
import { PopAbove } from '../../../components/ui'

const SIZE = 50
const VIEWS = [['', 'All'], ['badge', 'Reliable'], ['warned', 'At risk'], ['removed', 'Removed'], ['new', 'Under 10 bookings']]
const KEYS = ['rview', 'rel']
const USER = ['22023', 'P0002']
const fail = (err) => (err?.message && USER.includes(err.code) ? err.message : 'That did not save. Try again.')

// The owner sees "You cancelled"; staff read it about the business.
const ITEM = {
    cancel: 'Cancelled by the business',
    late_cancel: 'Cancelled by the business, under 24 hours before',
    no_show: 'Missed a visit, upheld',
    late_request: 'A request waited over 12 hours',
    report: 'A report upheld',
    safety: 'A safety report upheld',
}
// What takes points off each part, said for staff.
const LOSES = {
    kept: 'Each cancellation by the business. Under 24 hours before costs double.',
    showed: 'Each missed visit a client reported and we upheld.',
    answers: 'Each request left over 12 hours without a yes or a no.',
    clean: 'Each report we upheld. A safety report counts three times.',
}

const fixed = (n) => (Number.isInteger(Number(n)) ? String(n) : Number(n).toFixed(1))

// Where a business stands, in one word and a colour.
const standing = (r) => {
    if (r.removed_at) return ['Removed', 'bad']
    if (r.badge && r.below_since) return ['At risk', 'warn']
    if (r.badge) return ['Reliable', 'good']
    if (!r.shown) return ['New', 'quiet']
    return ['No badge', 'quiet']
}

// A ring out of 100 with the badge line at 90.
const ScoreRing = ({ score, size = 28, stroke = 3, tone = 'info' }) => {
    const r = (size - stroke) / 2
    const c = 2 * Math.PI * r
    const v = Math.max(0, Math.min(100, Number(score) || 0))
    const mark = (90 / 100) * 360 - 90
    const mx = size / 2 + r * Math.cos((mark * Math.PI) / 180)
    const my = size / 2 + r * Math.sin((mark * Math.PI) / 180)
    return (
        <svg className={`rl-ring is-${tone}`} width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
            <circle className="rl-ring__base" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} />
            {v > 0 && <circle className="rl-ring__val" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} strokeDasharray={`${(v / 100) * c} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />}
            <circle className="rl-ring__mark" cx={mx} cy={my} r={stroke * 0.6} />
        </svg>
    )
}

// The four parts side by side, each as wide as the points it is worth, filled by what is left.
const PartsBar = ({ parts }) => (
    <span className="rl-parts" role="img" aria-label={PARTS.map((p) => `${p.label} ${fixed(parts?.[p.key] ?? p.max)} of ${p.max}`).join(', ')}>
        {PARTS.map((p) => {
            const v = Number(parts?.[p.key] ?? p.max)
            return <i key={p.key} style={{ flexGrow: p.max }} className={v < p.max ? 'is-lost' : ''}><b style={{ width: `${(v / p.max) * 100}%` }} /></i>
        })}
    </span>
)

// A note, then the action: excuse a cancellation, or remove the badge.
const NoteAction = ({ label, hint, button, danger = false, onDo }) => {
    const [open, setOpen] = useState(false)
    const [note, setNote] = useState('')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    if (!open) return <button type="button" className={`ui-btn ui-btn--dense ${danger ? 'ui-btn--destructive' : 'ui-btn--secondary'}`} onClick={() => setOpen(true)}>{button}</button>
    const go = async () => {
        setBusy(true)
        setError('')
        try {
            await onDo(note)
            setOpen(false)
            setNote('')
        } catch (err) {
            setError(fail(err))
        } finally {
            setBusy(false)
        }
    }
    return (
        <div className="rl-form">
            <label>
                <span>{label}</span>
                <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={hint} />
            </label>
            <PopAbove alert={error ? { tone: 'danger', title: error } : null} onClose={() => setError('')} end>
            <div className="rl-form__actions">
                <button type="button" className="ui-btn ui-btn--dense ui-btn--quiet" disabled={busy} onClick={() => setOpen(false)}>Cancel</button>
                <button type="button" className={`ui-btn ui-btn--dense ${danger ? 'ui-btn--destructive' : 'ui-btn--primary'}`} disabled={busy || !note.trim()} onClick={go}>{busy ? 'Working' : button}</button>
            </div>
            </PopAbove>
        </div>
    )
}

const RelPanel = ({ row, onClose, onPrev, onNext, pos, onChanged, onBusiness }) => {
    const [d, setD] = useState(null)
    const [error, setError] = useState('')
    const [restoring, setRestoring] = useState(false)
    const [restoreError, setRestoreError] = useState('')
    useEffect(() => {
        let gone = false
        setD(null)
        setError('')
        loadAdminReliabilityBusiness(row.business_id)
            .then((x) => { if (!gone) setD(x) })
            .catch(() => { if (!gone) setError('We could not load this business. If reliability.sql has not been run yet, run it.') })
        return () => { gone = true }
    }, [row.business_id])

    const after = (x) => { setD(x); onChanged() }
    const restore = async () => {
        setRestoring(true)
        setRestoreError('')
        try { after(await setBadge({ businessId: row.business_id, action: 'restore' })) } catch (err) { setRestoreError(fail(err)) } finally { setRestoring(false) }
    }

    const [word, tone] = standing({ ...row, ...(d || {}) })
    const items = d?.items || []
    const passed = CHECKS.filter((c) => d?.checks?.[c.key]).length
    return (
        <Panel label={row.business_name} onClose={onClose} onPrev={onPrev} onNext={onNext} pos={pos} back={<><ArrowLeft size={16} aria-hidden="true" />Reliability</>}
            head={(
                <span className="al-panel__who">
                    <span>
                        <h2>{row.business_name}</h2>
                        <Dot tone={tone}>{word}{row.badge && row.below_since ? `, under 85 for ${since(row.below_since)}` : ''}{row.city ? `, ${row.city}` : ''}</Dot>
                    </span>
                </span>
            )}
            foot={(
                <>
                    <IconButton icon={Building2} label="Open in Businesses" onClick={() => onBusiness(row.business_id)} />
                    {row.slug && <IconButton icon={ArrowUpRight} label="Public page" href={`/${row.slug}`} />}
                </>
            )}
        >
            {error && <p className="al-error" role="alert">{error}</p>}
            {!d && !error && <div className="al-panel__skel" aria-hidden="true"><span className="al-skel" style={{ width: '60%', height: 56 }} /><span className="al-skel" style={{ width: '90%' }} /><span className="al-skel" style={{ width: '80%' }} /></div>}
            {d && (
                <>
                    <section className="rl-score">
                        <span className="rl-score__ring">
                            <ScoreRing score={d.shown ? d.score : 0} size={84} stroke={7} tone={tone} />
                            <span className="rl-score__n">{d.shown ? fixed(d.score) : 'New'}</span>
                        </span>
                        <div>
                            {d.shown ? (
                                <>
                                    <p className="rl-score__line"><b>{fixed(d.score)} of 100.</b> The badge comes at 90 and stays down to 85.</p>
                                    <p className="al-note">Keeps {d.kept_pct ?? 100}% of bookings, {d.completed} of {d.bookings} completed in 90 days. Updated {String(lastIn(row.computed_at)).toLowerCase()}.</p>
                                </>
                            ) : (
                                <>
                                    <p className="rl-score__line"><b>Under 10 bookings.</b> No score is shown yet.</p>
                                    <p className="al-note">{d.bookings} of 10 bookings so far. Clients see a score from the tenth.</p>
                                </>
                            )}
                        </div>
                    </section>

                    <section className="al-sec">
                        <h3>Where the points are</h3>
                        <p className="al-note">Every business starts with all 100: full points in each part. Points come off only for what went wrong in the last 90 days, so a new business with nothing against it reads 100.</p>
                        <ul className="rl-partlist">
                            {PARTS.map((p) => {
                                const v = Number(d.parts?.[p.key] ?? p.max)
                                return (
                                    <li key={p.key}>
                                        <span className="rl-partlist__top"><span>{p.label}</span><b className={v < p.max ? 'is-lost' : ''}>{fixed(v)} of {p.max}</b></span>
                                        <span className="rl-bar"><i style={{ width: `${(v / p.max) * 100}%` }} className={v < p.max ? 'is-lost' : ''} /></span>
                                        <span className="al-sub">{LOSES[p.key]}</span>
                                    </li>
                                )
                            })}
                        </ul>
                    </section>

                    <section className="al-sec">
                        <h3>What counted, 90 days</h3>
                        {items.length === 0 ? <p className="al-note">Nothing against it.</p> : (
                            <ul className="rl-items">
                                {items.map((it, i) => (
                                    <li key={`${it.kind}-${it.appointment_id || it.ticket_number || i}`}>
                                        <span className="rl-items__pts">&minus;{fixed(it.points)}</span>
                                        <span className="rl-items__what">
                                            <b>{ITEM[it.kind] || it.kind}</b>
                                            <span className="al-sub">{[it.client_name, it.date && new Date(`${it.date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), it.time, it.ticket_number ? `ticket ${it.ticket_number}` : '', it.waited_hours ? `waited ${it.waited_hours} h` : ''].filter(Boolean).join(', ')}</span>
                                            {(it.kind === 'cancel' || it.kind === 'late_cancel') && it.appointment_id && (
                                                <NoteAction label="Why it is excused. The owner does not see this." hint="Hospital stay, letter seen in ticket 1042." button="Excuse it"
                                                    onDo={async (note) => after(await excuseCancellation({ appointmentId: it.appointment_id, note }))} />
                                            )}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {(d.excused || []).length > 0 && (
                            <ul className="rl-items is-excused" aria-label="Excused">
                                {d.excused.map((e) => (
                                    <li key={e.appointment_id}>
                                        <span className="rl-items__pts">0</span>
                                        <span className="rl-items__what"><b>Excused</b><span className="al-sub">{[e.client_name, e.date && new Date(`${e.date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })].filter(Boolean).join(', ')}: {e.note}</span></span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>

                    <section className="al-sec">
                        <h3>Badge checks, {passed} of {CHECKS.length}</h3>
                        <ul className="rl-checks">
                            {CHECKS.map((c) => {
                                const ok = Boolean(d.checks?.[c.key])
                                return (
                                    <li key={c.key} className={ok ? 'is-ok' : 'is-no'}>
                                        {ok ? <Check size={14} aria-hidden="true" /> : <X size={14} aria-hidden="true" />}
                                        <span>{c.label}</span>
                                        <span className="sr-only">{ok ? ', passes' : ', does not pass'}</span>
                                    </li>
                                )
                            })}
                        </ul>
                    </section>

                    <section className="al-sec rl-badge">
                        <h3>The badge</h3>
                        {d.removed_at ? (
                            <>
                                <section className="al-alert"><p><b>Removed by us {since(d.removed_at)} ago.</b></p><p>{d.removed_note}</p></section>
                                <PopAbove alert={restoreError ? { tone: 'danger', title: restoreError } : null} onClose={() => setRestoreError('')}><button type="button" className="ui-btn ui-btn--dense ui-btn--secondary" disabled={restoring} onClick={restore}>{restoring ? 'Working' : 'Restore the badge'}</button></PopAbove>
                            </>
                        ) : d.badge ? (
                            <>
                                <p className="al-note">Held since {new Date(d.badge_since || row.badge_since || Date.now()).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}. Removing it hides it at once and tells the owner why.</p>
                                <NoteAction label="Why. The owner reads this." hint="Charging clients outside LocAppoint, see ticket 1050." button="Remove the badge" danger
                                    onDo={async (note) => after(await setBadge({ businessId: row.business_id, action: 'remove', note }))} />
                            </>
                        ) : (
                            <p className="al-note">Not held. It comes on its own the night every check passes, so there is nothing to give by hand.</p>
                        )}
                    </section>
                </>
            )}
        </Panel>
    )
}

const ReliabilityTab = ({ onGo }) => {
    const [view, setView] = useAddress(KEYS)
    const [page, setPage] = useState(0)
    const [data, setData] = useState(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [at, setAt] = useState(view.rel || null)
    const beside = useMedia('(min-width: 1200px)')

    const load = useCallback(async () => {
        setBusy(true)
        setError('')
        try {
            setData(await loadAdminReliability({ view: view.rview || 'all', offset: page * SIZE, limit: SIZE }))
        } catch (err) {
            console.error('Reliability failed:', err)
            setError('We could not load reliability. If reliability.sql has not been run yet, run it, then try again.')
        } finally {
            setBusy(false)
        }
    }, [view.rview, page])
    useEffect(() => { load() }, [load])

    const rows = useMemo(() => (data?.rows || []).map((r) => ({ ...r, id: r.business_id })), [data])
    const openRow = useCallback((id) => { setAt(id); setView({ rel: id }) }, [setView])
    const close = useCallback(() => setView({ rel: '' }), [setView])
    useListKeys({ rows, at, setAt, onOpen: openRow, onClose: close, open: Boolean(view.rel) })
    const i = rows.findIndex((r) => r.id === view.rel)
    const openRowData = rows[i] || null
    const toBusiness = (id) => {
        const q = new URLSearchParams(window.location.search)
        q.set('business', id)
        q.delete('rel')
        window.history.replaceState(window.history.state, '', `${window.location.pathname}?${q}${window.location.hash}`)
        onGo?.('businesses')
    }

    const counts = data?.counts || {}
    const open = Boolean(view.rel) && Boolean(openRowData)
    return (
        <div className={`al${open ? ' has-panel' : ''}${open && beside ? ' is-beside' : ''}`}>
            <div className="al-main">
                <header className="al-head">
                    <div>
                        <h2>Reliability</h2>
                        <p>{data ? `${counts.badge || 0} Reliable, ${counts.warned || 0} at risk, ${counts.removed || 0} removed` : 'Every business, scored each night from the last 90 days'}</p>
                    </div>
                    <div className="al-head__tools">
                        <IconButton icon={RotateCw} label="Refresh" onClick={load} disabled={busy} />
                    </div>
                </header>

                <Pills label="Show" value={view.rview} options={VIEWS} counts={counts} onChange={(v) => { setView({ rview: v }); setPage(0) }} />

                {error && <p className="al-error" role="alert">{error} <button type="button" className="ui-btn ui-btn--dense ui-btn--secondary" onClick={load}>Try again</button></p>}

                <div className={`al-card${busy && data ? ' is-busy' : ''}`}>
                    <table className="al-table al-table--rel">
                        <thead><tr><th scope="col">Business</th><th scope="col">Score</th><th scope="col">Badge</th><th scope="col">Where the points went</th><th scope="col" className="r">Keeps</th><th scope="col">Updated</th></tr></thead>
                        {!data && !error ? <SkeletonRows cols={6} /> : (
                            <tbody>
                                {rows.map((r) => {
                                    const [word, tone] = standing(r)
                                    return (
                                        <tr key={r.id} data-row={r.id} tabIndex={0} aria-selected={r.id === view.rel} className={`${r.id === view.rel ? 'is-open' : ''}${r.id === at ? ' is-at' : ''}`}
                                            onClick={() => openRow(r.id)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); openRow(r.id) } }} onFocus={() => setAt(r.id)}>
                                            <td data-label="Business"><span className="al-name">{r.business_name}</span><span className="al-sub">{[r.city, `${r.bookings} bookings in 90 days`].filter(Boolean).join(', ')}</span></td>
                                            <td data-label="Score" className="al-nowrap">
                                                {r.shown
                                                    ? <span className="rl-cell-score"><ScoreRing score={r.score} tone={tone} /><b>{fixed(r.score)}</b></span>
                                                    : <span className="rl-cell-score is-new"><ScoreRing score={0} tone="quiet" /><span>{r.bookings} of 10</span></span>}
                                            </td>
                                            <td data-label="Badge"><Dot tone={tone}>{word}</Dot>{r.badge && r.below_since && <span className="al-sub is-warn">under 85, {since(r.below_since)}</span>}</td>
                                            <td data-label="Points"><PartsBar parts={r.parts} /></td>
                                            <td data-label="Keeps" className="r al-nowrap">{r.kept_pct == null ? <span className="al-sub">None yet</span> : `${r.kept_pct}%`}</td>
                                            <td data-label="Updated" className="al-nowrap">{lastIn(r.computed_at)}</td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        )}
                    </table>
                    {data && rows.length === 0 && !error && <p className="al-empty">No businesses here.</p>}
                    {data && <Pager page={page} pages={Math.max(1, Math.ceil((data.total || 0) / SIZE))} total={data.total} size={SIZE} count={rows.length} onPage={setPage} />}
                </div>
                <p className="al-keys">The bar is the four parts side by side, each as wide as its points; the dim part is what was lost. <kbd className="admin-kbd">J</kbd> <kbd className="admin-kbd">K</kbd> move, <kbd className="admin-kbd">Enter</kbd> open, <kbd className="admin-kbd">Esc</kbd> close.</p>
            </div>
            {open && (
                <RelPanel
                    key={view.rel}
                    row={openRowData}
                    onClose={close}
                    onPrev={i > 0 ? () => openRow(rows[i - 1].id) : null}
                    onNext={i >= 0 && i < rows.length - 1 ? () => openRow(rows[i + 1].id) : null}
                    pos={i >= 0 ? { i: page * SIZE + i, n: data?.total || rows.length } : null}
                    onChanged={load}
                    onBusiness={toBusiness}
                />
            )}
        </div>
    )
}

export default ReliabilityTab
