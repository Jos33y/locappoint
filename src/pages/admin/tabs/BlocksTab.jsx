// Blocks (adminfix5): every block a business makes, on the list and panel. The list reads who blocked
// whom and why, the client's record with that business, and whether the business blocks a lot; the
// panel holds the decision. Staff keep or lift each one; the owner is told, and lifting needs a note.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Building2, LifeBuoy, RotateCw, TriangleAlert } from 'lucide-react'
import { ago } from '../../../services/admin'
import { REASON_LABEL, loadAdminBlocks, reviewBlock } from '../../../services/clientBlocks'
import { Dot, IconButton, Panel, Pager, Pills, SkeletonRows, useAddress, useListKeys, useMedia, inWords } from '../components/ListKit'
import '../../../styles/admin/lists.css'
import '../../../styles/admin/review.css'

const SIZE = 50
const VIEWS = [['pending', 'To review'], ['kept', 'Kept'], ['lifted', 'Lifted'], ['all', 'All']]
const REVIEW = { pending: ['To review', 'warn'], kept: ['Kept', 'quiet'], lifted: ['Lifted', 'info'] }
const KEYS = ['kview', 'blk']

const BlockPanel = ({ row, onClose, onPrev, onNext, pos, onDone, onGo }) => {
    const [note, setNote] = useState('')
    const [busy, setBusy] = useState('')
    const [error, setError] = useState('')
    const [word, tone] = REVIEW[row.review] || REVIEW.pending
    const who = row.name || row.email || 'A client'
    const c = row.client || {}
    const pending = row.review === 'pending'

    const go = async (decision) => {
        setBusy(decision)
        setError('')
        try {
            await reviewBlock({ id: row.id, decision, note })
            setNote('')
            onDone()
        } catch (err) {
            setError(err?.message && ['22023', 'P0002'].includes(err.code) ? err.message : 'That did not save. Try again.')
        } finally {
            setBusy('')
        }
    }

    return (
        <Panel alert={error ? { tone: 'danger', title: error } : null} onAlertClose={() => setError('')} label={`${row.business_name} blocked ${who}`} onClose={onClose} onPrev={onPrev} onNext={onNext} pos={pos} back={<><ArrowLeft size={16} aria-hidden="true" />Blocks</>}
            head={(
                <span className="al-panel__who">
                    <span>
                        <h2>{who}</h2>
                        <Dot tone={tone}>{word}</Dot>
                        <span className="al-sub">Blocked by {row.business_name}, {inWords(ago(row.created_at))}</span>
                    </span>
                </span>
            )}
            foot={(
                <>
                    {pending && <button type="button" className="ui-btn ui-btn--dense ui-btn--primary" disabled={Boolean(busy)} onClick={() => go('kept')}>{busy === 'kept' ? 'Working' : 'Keep it'}</button>}
                    {pending && <button type="button" className="ui-btn ui-btn--dense ui-btn--secondary" disabled={Boolean(busy)} onClick={() => go('lifted')}>{busy === 'lifted' ? 'Working' : 'Lift the block'}</button>}
                    <span className="rv-foot-gap" />
                    {row.ticket_id && <IconButton icon={LifeBuoy} label="Safety ticket" onClick={() => onGo('support', { ticket: row.ticket_id })} />}
                    <IconButton icon={Building2} label="The business" onClick={() => onGo('businesses', { business: row.business_id })} />
                </>
            )}
        >
            <section className="al-sec">
                <h3>Their reason</h3>
                <p className="rv-quote"><b>{REASON_LABEL[row.reason] || row.reason}</b>{row.note ? <span>{row.note}</span> : null}</p>
            </section>

            <div className="al-kpis">
                <div><span>Bookings</span><b>{c.bookings ?? 0}</b><em>with them</em></div>
                <div><span>No-shows</span><b className={c.no_shows ? 'is-bad' : ''}>{c.no_shows ?? 0}</b><em>{c.late_cancels ?? 0} late {c.late_cancels === 1 ? 'cancel' : 'cancels'}</em></div>
                <div><span>Other blocks</span><b className={c.blocked_elsewhere ? 'is-bad' : ''}>{c.blocked_elsewhere ?? 0}</b><em>elsewhere</em></div>
            </div>

            {row.flag?.flagged && (
                <p className="al-flag"><TriangleAlert size={13} aria-hidden="true" />{row.business_name} blocks a lot: {row.flag.recent} in 30 days, {row.flag.active} active of {row.flag.clients} clients this year.</p>
            )}

            <section className="al-sec">
                <h3>The client</h3>
                <dl className="al-kv">
                    <dt>Account</dt><dd>{row.has_account ? 'Has an account' : 'Booked as a guest'}</dd>
                    <dt>Email</dt><dd>{row.email || 'None given'}</dd>
                    {/* The phone stays the business's: staff see its last four digits only. */}
                    <dt>Phone</dt><dd>{row.phone ? `Ends in ${row.phone.slice(-4)}` : 'None given'}</dd>
                </dl>
            </section>

            {pending ? (
                <section className="al-sec">
                    <h3>Note for the owner</h3>
                    <textarea className="rv-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note for the owner" placeholder="Why we keep it, or why we lift it. Needed to lift." />
                    <p className="al-note">The owner reads this.</p>
                </section>
            ) : row.review_note && (
                <section className="al-sec"><h3>Note sent</h3><p className="al-line">{row.review_note}</p></section>
            )}
        </Panel>
    )
}

const BlocksTab = ({ onCount, onGo }) => {
    const [view, setView] = useAddress(KEYS)
    const shown = view.kview || 'pending'
    const [page, setPage] = useState(0)
    const [data, setData] = useState(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [at, setAt] = useState(view.blk || null)
    const beside = useMedia('(min-width: 1200px)')

    const load = useCallback(async () => {
        setBusy(true)
        setError('')
        try {
            const d = await loadAdminBlocks({ review: shown, offset: page * SIZE, limit: SIZE })
            setData(d)
            if (d?.counts) onCount?.(d.counts.pending)
        } catch (err) {
            console.error('Blocks failed:', err)
            setError('We could not load blocks. If client-blocks.sql has not been run yet, run it, then try again.')
        } finally {
            setBusy(false)
        }
    }, [shown, page, onCount])
    useEffect(() => { load() }, [load])

    const rows = useMemo(() => data?.rows || [], [data])
    const openRow = useCallback((id) => { setAt(id); setView({ blk: id }) }, [setView])
    const close = useCallback(() => setView({ blk: '' }), [setView])
    useListKeys({ rows, at, setAt, onOpen: openRow, onClose: close, open: Boolean(view.blk) })
    const i = rows.findIndex((r) => r.id === view.blk)
    const go = (section, params) => {
        const q = new URLSearchParams(window.location.search)
        Object.entries(params).forEach(([k, v]) => q.set(k, v))
        window.history.replaceState(window.history.state, '', `${window.location.pathname}?${q}${window.location.hash}`)
        onGo?.(section)
    }

    const counts = data?.counts || {}
    const open = Boolean(view.blk) && i >= 0
    return (
        <div className={`al${open ? ' has-panel' : ''}${open && beside ? ' is-beside' : ''}`}>
            <div className="al-main">
                <header className="al-head">
                    <div>
                        <h2>Blocks</h2>
                        <p>{data ? `${counts.pending || 0} to review, ${counts.kept || 0} kept, ${counts.lifted || 0} lifted` : 'Clients blocked by businesses'}</p>
                    </div>
                    <div className="al-head__tools">
                        <IconButton icon={RotateCw} label="Refresh" onClick={load} disabled={busy} />
                    </div>
                </header>

                <Pills label="Show" value={shown} options={VIEWS} counts={counts} onChange={(v) => { setView({ kview: v === 'pending' ? '' : v, blk: '' }); setPage(0) }} />

                {error && <p className="al-error" role="alert">{error} <button type="button" className="ui-btn ui-btn--dense ui-btn--secondary" onClick={load}>Try again</button></p>}

                <div className={`al-card${busy && data ? ' is-busy' : ''}`}>
                    <table className="al-table al-table--blk">
                        <thead><tr><th scope="col">Client</th><th scope="col">Blocked by</th><th scope="col">Reason</th><th scope="col" className="r">No-shows</th><th scope="col">Review</th><th scope="col">When</th></tr></thead>
                        {!data && !error ? <SkeletonRows cols={6} rows={4} /> : (
                            <tbody>
                                {rows.map((r) => {
                                    const [w, t] = REVIEW[r.review] || REVIEW.pending
                                    return (
                                        <tr key={r.id} data-row={r.id} tabIndex={0} aria-selected={r.id === view.blk} className={`${r.id === view.blk ? 'is-open' : ''}${r.id === at ? ' is-at' : ''}`}
                                            onClick={() => openRow(r.id)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); openRow(r.id) } }} onFocus={() => setAt(r.id)}>
                                            <td data-label="Client"><span className="al-name">{r.name || r.email || 'A client'}</span><span className="al-sub">{r.has_account ? 'Has an account' : 'Guest'}</span></td>
                                            <td data-label="Blocked by"><span className="al-name is-plain">{r.business_name}</span>{r.flag?.flagged && <span className="al-sub is-warn">blocks a lot</span>}</td>
                                            <td data-label="Reason">{REASON_LABEL[r.reason] || r.reason}</td>
                                            <td data-label="No-shows" className={`r al-nowrap${r.client?.no_shows ? '' : ' is-quiet'}`}>{r.client?.no_shows ?? 0} of {r.client?.bookings ?? 0}</td>
                                            <td data-label="Review"><Dot tone={t}>{w}</Dot></td>
                                            <td data-label="When" className="al-nowrap">{ago(r.created_at)}</td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        )}
                    </table>
                    {data && rows.length === 0 && !error && <p className="al-empty">{shown === 'pending' ? 'Nothing to review.' : 'No blocks here.'}</p>}
                    {data && <Pager page={page} pages={Math.max(1, Math.ceil((data.total || 0) / SIZE))} total={data.total} size={SIZE} count={rows.length} onPage={setPage} />}
                </div>
                <p className="al-keys">No-shows are with the business that blocked. <kbd className="admin-kbd">J</kbd> <kbd className="admin-kbd">K</kbd> move, <kbd className="admin-kbd">Enter</kbd> open, <kbd className="admin-kbd">Esc</kbd> close.</p>
            </div>
            {open && (
                <BlockPanel
                    key={view.blk}
                    row={rows[i]}
                    onClose={close}
                    onPrev={i > 0 ? () => openRow(rows[i - 1].id) : null}
                    onNext={i < rows.length - 1 ? () => openRow(rows[i + 1].id) : null}
                    pos={{ i: page * SIZE + i, n: data?.total || rows.length }}
                    onDone={load}
                    onGo={go}
                />
            )}
        </div>
    )
}

export default BlocksTab
