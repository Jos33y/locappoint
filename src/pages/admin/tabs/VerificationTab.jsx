// Verification (adminfix5): gold badge applications on the list and panel. The list says where each
// one stands and whether Stripe has checked the owner's ID; the panel holds the walk-through video or
// the call request, the facts, and the decision. The video is deleted once we decide.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Building2, Mail, MessageCircle, Phone, RotateCw, Video } from 'lucide-react'
import { ago } from '../../../services/admin'
import { loadAdminVerifications, reviewVerification, setGold, videoUrl } from '../../../services/verification'
import { CopyButton, Dot, IconButton, Panel, Pager, Pills, SkeletonRows, useAddress, useListKeys, useMedia } from '../components/ListKit'
import '../../../styles/admin/lists.css'
import '../../../styles/admin/review.css'

const SIZE = 50
const VIEWS = [['submitted', 'To decide'], ['approved', 'Verified'], ['rejected', 'Not yet'], ['expired', 'Needs a new video'], ['started', 'Started'], ['all', 'All']]
const STATUS = { submitted: ['To decide', 'warn'], approved: ['Verified', 'good'], rejected: ['Not yet', 'quiet'], expired: ['Needs a new video', 'info'], none: ['Started', 'quiet'] }
const ID = { verified: ['ID checked', 'good'], pending: ['ID being checked', 'info'], failed: ['ID failed', 'bad'], none: ['No ID check yet', 'quiet'] }
const ID_SHORT = { verified: 'Checked', pending: 'Being checked', failed: 'Failed', none: 'Not yet' }
const KEYS = ['vview', 'ver']
const USER = ['22023', 'P0002']
const fail = (err) => (err?.message && USER.includes(err.code) ? err.message : 'That did not save. Try again.')
const digits = (p) => String(p || '').replace(/\D/g, '')
const placeWord = (r) => (r.place?.kind === 'call' ? 'Asked for a call' : r.video_path ? 'Video sent' : r.place?.video_at ? 'Video seen' : 'Nothing yet')

// The walk-through, streamed from the private bucket on a link that lasts 15 minutes.
const Clip = ({ path }) => {
    const [url, setUrl] = useState('')
    const [error, setError] = useState('')
    useEffect(() => {
        let gone = false
        videoUrl(path).then((u) => { if (!gone) setUrl(u) }).catch(() => { if (!gone) setError('The video did not load.') })
        return () => { gone = true }
    }, [path])
    if (error) return <p className="al-error" role="alert">{error}</p>
    if (!url) return <span className="al-skel rv-video is-skel" aria-hidden="true" />
    return <video className="rv-video" src={url} controls playsInline preload="metadata" />
}

const VerificationPanel = ({ row, onClose, onPrev, onNext, pos, onDone, onBusiness }) => {
    const [note, setNote] = useState('')
    const [busy, setBusy] = useState('')
    const [error, setError] = useState('')
    const [removing, setRemoving] = useState(false)
    const [word, tone] = STATUS[row.status] || STATUS.none
    const [idWord, idTone] = ID[row.identity?.status || 'none']
    const deciding = row.status === 'submitted'
    const idOk = row.identity?.status === 'verified'

    const act = async (kind) => {
        setBusy(kind)
        setError('')
        try {
            if (kind === 'approve' || kind === 'reject') await reviewVerification({ businessId: row.business_id, decision: kind, note })
            else await setGold({ businessId: row.business_id, action: kind, note })
            setNote('')
            setRemoving(false)
            onDone()
        } catch (err) {
            setError(fail(err))
        } finally {
            setBusy('')
        }
    }

    return (
        <Panel alert={error ? { tone: 'danger', title: error } : null} onAlertClose={() => setError('')} label={row.business_name} onClose={onClose} onPrev={onPrev} onNext={onNext} pos={pos} back={<><ArrowLeft size={16} aria-hidden="true" />Verification</>}
            head={(
                <span className="al-panel__who">
                    <span>
                        <h2>{row.business_name}</h2>
                        <Dot tone={row.removed ? 'bad' : tone}>{row.removed ? 'Badge removed' : word}{row.city ? `, ${row.city}` : ''}</Dot>
                    </span>
                </span>
            )}
            foot={(
                <>
                    {deciding && <button type="button" className="ui-btn ui-btn--dense ui-btn--primary" disabled={Boolean(busy) || !idOk} onClick={() => act('approve')}>{busy === 'approve' ? 'Working' : 'Approve'}</button>}
                    {deciding && <button type="button" className="ui-btn ui-btn--dense ui-btn--secondary" disabled={Boolean(busy)} onClick={() => act('reject')}>{busy === 'reject' ? 'Working' : 'Not yet'}</button>}
                    {row.status === 'approved' && row.removed && <button type="button" className="ui-btn ui-btn--dense ui-btn--secondary" disabled={Boolean(busy)} onClick={() => act('restore')}>{busy ? 'Working' : 'Restore the badge'}</button>}
                    {row.status === 'approved' && !row.removed && !removing && <button type="button" className="ui-btn ui-btn--dense ui-btn--destructive" onClick={() => setRemoving(true)}>Remove the badge</button>}
                    {removing && <button type="button" className="ui-btn ui-btn--dense ui-btn--destructive" disabled={Boolean(busy)} onClick={() => act('remove')}>{busy ? 'Working' : 'Remove it'}</button>}
                    {removing && <button type="button" className="ui-btn ui-btn--dense ui-btn--quiet" disabled={Boolean(busy)} onClick={() => setRemoving(false)}>Keep it</button>}
                    <span className="rv-foot-gap" />
                    {row.phone && <IconButton icon={MessageCircle} label="WhatsApp the owner" href={`https://wa.me/${digits(row.phone)}`} tone="go" />}
                    {row.owner_email && <IconButton icon={Mail} label="Email the owner" href={`mailto:${row.owner_email}`} />}
                    <IconButton icon={Building2} label="The business" onClick={() => onBusiness(row.business_id)} />
                </>
            )}
        >
            <div className="al-kpis">
                <div><span>ID</span><b className={idOk ? 'is-good' : row.identity?.status === 'failed' ? 'is-bad' : ''}>{ID_SHORT[row.identity?.status || 'none']}</b><em>{row.identity?.attempts ?? 0} of 3 tries</em></div>
                <div><span>Reliability</span><b>{row.score ?? 'New'}</b><em>{row.reliable ? 'blue badge' : 'no blue badge'}</em></div>
                <div><span>{row.status === 'approved' ? 'Verified until' : 'Sent'}</span><b>{row.status === 'approved' ? new Date(row.verified_until).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : row.submitted_at ? ago(row.submitted_at) : 'Not yet'}</b></div>
            </div>

            {row.place?.kind === 'call' && deciding && (
                <section className="al-alert is-info" role="status">
                    <p><b>They asked for a call instead of a video.</b></p>
                    <p>Book 10 minutes on video with them, then approve after the call.</p>
                </section>
            )}
            {deciding && !idOk && <p className="al-flag">Approve opens once Stripe has checked their ID.</p>}

            <section className="al-sec">
                <h3>The place</h3>
                {row.video_path ? <Clip path={row.video_path} /> : <p className="al-note"><Video size={13} aria-hidden="true" /> {placeWord(row)}.</p>}
            </section>

            <section className="al-sec">
                <h3>Details</h3>
                <dl className="al-kv">
                    <dt>Address</dt><dd>{row.place?.address || 'None given'}</dd>
                    <dt>Owner</dt><dd className="al-contact">{row.owner_email ? <><a className="al-plain" href={`mailto:${row.owner_email}`}><Mail size={13} aria-hidden="true" />{row.owner_email}</a><CopyButton value={row.owner_email} label="email" /></> : 'None given'}</dd>
                    <dt>Phone</dt><dd className="al-contact">{row.phone ? <><a className="al-plain" href={`tel:${row.phone}`}><Phone size={13} aria-hidden="true" />{row.phone}</a><CopyButton value={row.phone} label="phone" /></> : 'None given'}</dd>
                    <dt>ID check</dt><dd><Dot tone={idTone}>{idWord}</Dot>{row.identity?.error && <span className="al-sub">Stripe said: {row.identity.error}</span>}</dd>
                    {row.review_note && !deciding && <><dt>Note sent</dt><dd>{row.review_note}</dd></>}
                    {row.removed_note && <><dt>Removed</dt><dd>{row.removed_note}</dd></>}
                </dl>
            </section>

            {(deciding || removing) && (
                <section className="al-sec">
                    <h3>{removing ? 'Why the badge goes' : 'Note for the owner'}</h3>
                    <textarea className="rv-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} aria-label={removing ? 'Why the badge goes' : 'Note for the owner'}
                        placeholder={removing ? 'The shop in the video is not this business.' : 'Needed to say not yet. The street sign is not in the video: film from the door number.'} />
                    <p className="al-note">The owner reads this.</p>
                </section>
            )}
        </Panel>
    )
}

const VerificationTab = ({ onCount, onGo }) => {
    const [view, setView] = useAddress(KEYS)
    const shown = view.vview || 'submitted'
    const [page, setPage] = useState(0)
    const [data, setData] = useState(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [at, setAt] = useState(view.ver || null)
    const beside = useMedia('(min-width: 1200px)')

    const load = useCallback(async () => {
        setBusy(true)
        setError('')
        try {
            const d = await loadAdminVerifications({ view: shown, offset: page * SIZE, limit: SIZE })
            setData(d)
            if (d?.counts) onCount?.(d.counts.submitted)
        } catch (err) {
            console.error('Verification failed:', err)
            setError('We could not load applications. If verified.sql has not been run yet, run it, then try again.')
        } finally {
            setBusy(false)
        }
    }, [shown, page, onCount])
    useEffect(() => { load() }, [load])

    const rows = useMemo(() => (data?.rows || []).map((r) => ({ ...r, id: r.business_id })), [data])
    const openRow = useCallback((id) => { setAt(id); setView({ ver: id }) }, [setView])
    const close = useCallback(() => setView({ ver: '' }), [setView])
    useListKeys({ rows, at, setAt, onOpen: openRow, onClose: close, open: Boolean(view.ver) })
    const i = rows.findIndex((r) => r.id === view.ver)
    const toBusiness = (id) => { const q = new URLSearchParams(window.location.search); q.set('business', id); window.history.replaceState(window.history.state, '', `${window.location.pathname}?${q}${window.location.hash}`); onGo?.('businesses') }

    const counts = data?.counts || {}
    const open = Boolean(view.ver) && i >= 0
    return (
        <div className={`al${open ? ' has-panel' : ''}${open && beside ? ' is-beside' : ''}`}>
            <div className="al-main">
                <header className="al-head">
                    <div>
                        <h2>Verification</h2>
                        <p>{data ? `${counts.submitted || 0} to decide, ${counts.approved || 0} verified` : 'Gold badge applications'}</p>
                    </div>
                    <div className="al-head__tools">
                        <IconButton icon={RotateCw} label="Refresh" onClick={load} disabled={busy} />
                    </div>
                </header>

                <Pills label="Show" value={shown} options={VIEWS} counts={counts} onChange={(v) => { setView({ vview: v === 'submitted' ? '' : v, ver: '' }); setPage(0) }} />

                {error && <p className="al-error" role="alert">{error} <button type="button" className="ui-btn ui-btn--dense ui-btn--secondary" onClick={load}>Try again</button></p>}

                <div className={`al-card${busy && data ? ' is-busy' : ''}`}>
                    <table className="al-table al-table--ver">
                        <thead><tr><th scope="col">Business</th><th scope="col">Where it stands</th><th scope="col">ID</th><th scope="col">The place</th><th scope="col" className="r">Reliability</th><th scope="col">Sent</th></tr></thead>
                        {!data && !error ? <SkeletonRows cols={6} rows={4} /> : (
                            <tbody>
                                {rows.map((r) => {
                                    const [w, t] = STATUS[r.status] || STATUS.none
                                    const [iw, it] = ID[r.identity?.status || 'none']
                                    return (
                                        <tr key={r.id} data-row={r.id} tabIndex={0} aria-selected={r.id === view.ver} className={`${r.id === view.ver ? 'is-open' : ''}${r.id === at ? ' is-at' : ''}`}
                                            onClick={() => openRow(r.id)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); openRow(r.id) } }} onFocus={() => setAt(r.id)}>
                                            <td data-label="Business"><span className="al-name">{r.business_name}</span><span className="al-sub">{[r.city, r.owner_email].filter(Boolean).join(', ')}</span></td>
                                            <td data-label="Where it stands"><Dot tone={r.removed ? 'bad' : t}>{r.removed ? 'Badge removed' : w}</Dot></td>
                                            <td data-label="ID"><Dot tone={it}>{iw}</Dot></td>
                                            <td data-label="The place" className="al-nowrap">{placeWord(r)}</td>
                                            <td data-label="Reliability" className="r al-nowrap">{r.score ?? 'New'}</td>
                                            <td data-label="Sent" className="al-nowrap">{r.submitted_at ? ago(r.submitted_at) : 'Not yet'}</td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        )}
                    </table>
                    {data && rows.length === 0 && !error && <p className="al-empty">{shown === 'submitted' ? 'Nothing to decide.' : 'No businesses here.'}</p>}
                    {data && <Pager page={page} pages={Math.max(1, Math.ceil((data.total || 0) / SIZE))} total={data.total} size={SIZE} count={rows.length} onPage={setPage} />}
                </div>
                <p className="al-keys">Approve needs Stripe's ID check. <kbd className="admin-kbd">J</kbd> <kbd className="admin-kbd">K</kbd> move, <kbd className="admin-kbd">Enter</kbd> open, <kbd className="admin-kbd">Esc</kbd> close.</p>
            </div>
            {open && (
                <VerificationPanel
                    key={view.ver}
                    row={rows[i]}
                    onClose={close}
                    onPrev={i > 0 ? () => openRow(rows[i - 1].id) : null}
                    onNext={i < rows.length - 1 ? () => openRow(rows[i + 1].id) : null}
                    pos={{ i: page * SIZE + i, n: data?.total || rows.length }}
                    onDone={load}
                    onBusiness={toBusiness}
                />
            )}
        </div>
    )
}

export default VerificationTab
