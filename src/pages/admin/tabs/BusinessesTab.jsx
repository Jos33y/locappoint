// Businesses (admin3): every business with what matters for each: where it stands, how much is booked
// against the month before, who is waiting on it, how fast it answers, its photos, and when the owner
// last came in. Sorted in the database, waiting first. The panel tells the story of one business.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowUpRight, CalendarCheck, Check, Circle, Download, Mail, MessageCircle, MessageSquareWarning, Phone, RotateCw, Search, TriangleAlert } from 'lucide-react'
import { loadBusiness, loadBusinessesList } from '../../../services/admin'
import {
    CopyButton, Dot, FilterChip, IconButton, Panel, Pager, Pills, SkeletonRows, change, downloadCsv, lastIn, since, span, useAddress, useListKeys, useMedia,
} from '../components/ListKit'
import '../../../styles/admin/lists.css'
import { usePageAlert } from '../../../components/ui'

const SIZE = 50
const STAGES = [['', 'All'], ['live', 'Live'], ['setup', 'Setting up'], ['paused', 'Paused'], ['demo', 'Demo']]
const STAGE_WORD = { live: ['Live', 'good'], setup: ['Setting up', 'info'], paused: ['Paused', 'quiet'], demo: ['Demo', 'quiet'] }
const COUNTRIES = [['PT', 'Portugal'], ['NG', 'Nigeria']]
const SORTS = [['waiting', 'Bookings waiting'], ['bookings', 'Most booked, 30 days'], ['slowest', 'Slowest to answer'], ['newest', 'Newest'], ['name', 'Name']]
const STEPS = [['services', 'Services'], ['hours', 'Opening hours'], ['description', 'Description'], ['photo', 'Logo or photo'], ['payouts', 'Payout account'], ['shared', 'Page visited']]
const KEYS = ['zq', 'zstage', 'zcountry', 'zsort', 'business']

const stepsDone = (s) => STEPS.filter(([k]) => s?.[k]).length
const day = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '')
const digits = (p) => String(p || '').replace(/\D/g, '')

const BusinessPanel = ({ id, onClose, onPrev, onNext, pos, onBookings }) => {
    const [d, setD] = useState(null)
    const [error, setError] = useState('')
    useEffect(() => {
        let gone = false
        setD(null)
        setError('')
        loadBusiness(id).then((x) => { if (!gone) setD(x) }).catch((err) => { if (!gone) setError(err?.code === 'P0002' ? err.message : 'We could not load this business.') })
        return () => { gone = true }
    }, [id])

    const n = d?.numbers || {}
    const ch = d ? change(n.bookings_30d, n.bookings_prev) : null
    const noShow = n.done_90d ? (n.no_shows_90d / n.done_90d) * 100 : null
    const [word, tone] = STAGE_WORD[d?.stage] || ['', 'quiet']
    const phone = d?.owner?.phone

    return (
        <Panel label={d ? d.name : 'Business'} onClose={onClose} onPrev={onPrev} onNext={onNext} pos={pos} back={<><ArrowLeft size={16} aria-hidden="true" />Businesses</>}
            head={d ? (
                <span className="al-panel__who">
                    {d.logo_url ? <img src={d.logo_url} alt="" className="al-logo" /> : <span className="al-logo is-blank" aria-hidden="true">{String(d.name || '?').trim()[0]?.toUpperCase()}</span>}
                    <span>
                        <h2>{d.name}</h2>
                        <Dot tone={tone}>{d.stage === 'live' ? `Live since ${day(d.launched_at)}` : d.stage === 'setup' ? `Setting up since ${day(d.created_at)}` : d.suspended_at ? `Paused by us since ${day(d.suspended_at)}` : word}{d.city ? `, ${d.city}` : ''}</Dot>
                    </span>
                </span>
            ) : <span className="al-skel" style={{ width: 180, height: 18 }} />}
            foot={d && (
                <>
                    {phone && <IconButton icon={MessageCircle} label="WhatsApp the owner" href={`https://wa.me/${digits(phone)}`} tone="go" />}
                    {phone && <IconButton icon={Phone} label="Call the owner" href={`tel:${phone}`} />}
                    {d.owner?.email && <IconButton icon={Mail} label="Email the owner" href={`mailto:${d.owner.email}`} />}
                    <IconButton icon={CalendarCheck} label="Their bookings" onClick={() => onBookings(d.name)} />
                    {d.slug && <IconButton icon={ArrowUpRight} label="Public page" href={`/${d.slug}`} />}
                </>
            )}
        >
            {error && <p className="al-error" role="alert">{error}</p>}
            {!d && !error && <div className="al-panel__skel" aria-hidden="true"><span className="al-skel" style={{ width: '70%', height: 20 }} /><span className="al-skel" style={{ width: '40%' }} /><span className="al-skel" style={{ width: '90%', height: 56 }} /><span className="al-skel" style={{ width: '80%' }} /></div>}
            {d && (
                <>
                    <div className="al-kpis">
                        <div><span>Bookings, 30 days</span><b>{n.bookings_30d}</b>{ch && <em className={ch[1]}>{ch[0]}</em>}</div>
                        <div><span>Answers in</span><b>{n.median_min == null ? 'None yet' : span(n.median_min)}</b>{n.median_min > 120 && <em className="is-bad">slow</em>}</div>
                        <div><span>No-shows, 90 days</span><b>{noShow == null ? 'None yet' : `${noShow.toFixed(1)}%`}</b></div>
                    </div>

                    {d.waiting.count > 0 && (
                        <section className="al-alert" role="status">
                            <p><b>{d.waiting.count} {d.waiting.count === 1 ? 'booking' : 'bookings'} waiting, the oldest {since(d.waiting.oldest)}.</b></p>
                            <p>{d.waiting.alerts} {d.waiting.alerts === 1 ? 'alert' : 'alerts'} went out for {d.waiting.count === 1 ? 'it' : 'them'}. The owner last came in {lastIn(d.owner?.last_in).toLowerCase()}{d.owner?.app ? `, ${d.owner.app}` : ''}.</p>
                        </section>
                    )}
                    {d.suspended_reason && <section className="al-alert is-quiet"><p><b>Paused by us.</b> {d.suspended_reason}</p></section>}

                    <section className="al-sec">
                        <h3>Owner</h3>
                        <dl className="al-kv">
                            <dt>Name</dt><dd>{d.owner?.name || 'No name given'}</dd>
                            <dt>Phone</dt><dd className="al-contact">{phone ? <><a href={`tel:${phone}`} className="al-plain"><Phone size={13} aria-hidden="true" />{phone}</a><CopyButton value={phone} label="phone" /></> : 'None given'}</dd>
                            <dt>Email</dt><dd className="al-contact">{d.owner?.email ? <><a href={`mailto:${d.owner.email}`} className="al-plain"><Mail size={13} aria-hidden="true" />{d.owner.email}</a><CopyButton value={d.owner.email} label="email" /></> : 'None given'}</dd>
                            <dt>Last in</dt><dd>{lastIn(d.owner?.last_in)}{d.owner?.app && <span className="al-sub">{d.owner.app}</span>}</dd>
                            <dt>Team</dt><dd>{d.team} {d.team === 1 ? 'person' : 'people'}, {d.services} {d.services === 1 ? 'service' : 'services'}</dd>
                        </dl>
                    </section>

                    <section className="al-sec">
                        <h3>Page, {stepsDone(d.steps)} of {STEPS.length}</h3>
                        <ul className="al-steps">
                            {STEPS.map(([k, label]) => (
                                <li key={k} className={d.steps?.[k] ? 'is-done' : ''}>{d.steps?.[k] ? <Check size={14} aria-hidden="true" /> : <Circle size={14} aria-hidden="true" />}<span>{label}</span><span className="sr-only">{d.steps?.[k] ? ', done' : ', not yet'}</span></li>
                            ))}
                        </ul>
                    </section>

                    <section className="al-sec">
                        <h3>Trust</h3>
                        {(d.trust.reports_90d > 1 || d.trust.warnings > 0) && <p className="al-flag"><TriangleAlert size={13} aria-hidden="true" />{d.trust.reports_90d} {d.trust.reports_90d === 1 ? 'report' : 'reports'} from clients in 90 days, {d.trust.upheld} upheld in all, {d.trust.warnings} {d.trust.warnings === 1 ? 'warning' : 'warnings'}.</p>}
                        <dl className="al-kv">
                            <dt>Reports</dt><dd>{d.trust.reports_90d} in 90 days{d.trust.upheld ? `, ${d.trust.upheld} upheld in all` : ''}</dd>
                            <dt>Reviews</dt><dd>{d.trust.reviews ? `${Number(d.trust.rating).toFixed(1)} from ${d.trust.reviews} ${d.trust.reviews === 1 ? 'review' : 'reviews'}` : 'None yet'}</dd>
                            <dt>Verified</dt><dd>{d.trust.verified ? 'Yes, gold badge' : 'Not yet'}</dd>
                            <dt>Gallery</dt><dd>{d.trust.photos_live} live{d.trust.photos_review ? `, ${d.trust.photos_review} in review` : ''}</dd>
                            <dt>Chat</dt><dd>{d.trust.stops_30d ? <span className="al-warnline"><MessageSquareWarning size={13} aria-hidden="true" />{d.trust.stops_30d} {d.trust.stops_30d === 1 ? 'send' : 'sends'} of contact details held back, 30 days</span> : 'Nothing held back, 30 days'}</dd>
                        </dl>
                    </section>
                </>
            )}
        </Panel>
    )
}

const BusinessesTab = ({ onGo }) => {
    const [view, setView] = useAddress(KEYS)
    const [query, setQuery] = useState(view.zq)
    const [page, setPage] = useState(0)
    const [data, setData] = useState(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [at, setAt] = useState(view.business || null)
    const beside = useMedia('(min-width: 1200px)')

    const args = useMemo(() => ({ search: view.zq, stage: view.zstage, country: view.zcountry, sort: view.zsort || 'waiting' }), [view.zq, view.zstage, view.zcountry, view.zsort])
    useEffect(() => { const t = setTimeout(() => { if (query.trim() !== view.zq) { setView({ zq: query.trim() }); setPage(0) } }, 300); return () => clearTimeout(t) }, [query, view.zq, setView])

    const load = useCallback(async () => {
        setBusy(true)
        setError('')
        try {
            setData(await loadBusinessesList({ ...args, offset: page * SIZE, limit: SIZE }))
        } catch (err) {
            console.error('Businesses failed:', err)
            setError('We could not load businesses. If admin3.sql has not been run yet, run it, then try again.')
        } finally {
            setBusy(false)
        }
    }, [args, page])
    useEffect(() => { load() }, [load])

    const rows = useMemo(() => data?.rows || [], [data])
    const pick = (patch) => { setView(patch); setPage(0) }
    const openRow = useCallback((id) => { setAt(id); setView({ business: id }) }, [setView])
    const close = useCallback(() => setView({ business: '' }), [setView])
    useListKeys({ rows, at, setAt, onOpen: openRow, onClose: close, open: Boolean(view.business) })
    const i = rows.findIndex((r) => r.id === view.business)
    const toBookings = (name) => { const q = new URLSearchParams(window.location.search); q.set('bq', name); q.delete('booking'); window.history.replaceState(window.history.state, '', `${window.location.pathname}?${q}${window.location.hash}`); onGo?.('bookings') }

    const [exporting, setExporting] = useState(false)
    // adminalert1: a failed export answers the press at the bottom centre; it is not the list failing to load.
    const [exportError, setExportError] = useState('')
    usePageAlert('businesses-export', exportError ? { tone: 'danger', title: exportError, action: { label: 'Try again', onClick: () => { setExportError(''); exportAll() } } } : null)
    const exportAll = async () => {
        setExporting(true)
        setExportError('')
        try {
            const all = []
            for (let off = 0; off < 5000; off += 200) {
                const part = await loadBusinessesList({ ...args, offset: off, limit: 200 })
                all.push(...part.rows)
                if (part.rows.length < 200) break
            }
            downloadCsv('locappoint-businesses', ['Business', 'City', 'Stage', 'Page steps', 'Bookings 30 days', 'Waiting', 'Median answer, minutes', 'Owner', 'Owner email', 'Owner last in'],
                all.map((b) => [b.name, b.city, STAGE_WORD[b.stage]?.[0], `${stepsDone(b.steps)}/6`, b.bookings_30d, b.waiting, b.median_min, b.owner_name, b.owner_email, b.owner_last_in]))
        } catch {
            setExportError('The export did not finish. Try again.')
        } finally {
            setExporting(false)
        }
    }

    const counts = data?.counts || {}
    const open = Boolean(view.business)
    return (
        <div className={`al${open ? ' has-panel' : ''}${open && beside ? ' is-beside' : ''}`}>
            <div className="al-main">
                <header className="al-head">
                    <div>
                        <h2>Businesses</h2>
                        <p>{data ? `${counts.live || 0} live, ${counts.setup || 0} setting up, ${counts.paused || 0} paused` : 'Every business on LocAppoint'}</p>
                    </div>
                    <div className="al-head__tools">
                        <IconButton icon={RotateCw} label="Refresh" onClick={load} disabled={busy} />
                        <IconButton icon={Download} label={exporting ? 'Exporting' : 'Export every match as a spreadsheet'} onClick={exportAll} disabled={exporting || !rows.length} />
                    </div>
                </header>

                <Pills label="Stage" value={view.zstage} options={STAGES} counts={counts} onChange={(v) => pick({ zstage: v })} />
                <div className="al-bar">
                    <label className="al-search">
                        <Search size={14} aria-hidden="true" />
                        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, city or owner" aria-label="Search businesses" />
                    </label>
                    <FilterChip label="Country" value={view.zcountry} options={COUNTRIES} onChange={(v) => pick({ zcountry: v })} />
                    {(view.zcountry || view.zq) && <button type="button" className="ui-btn ui-btn--dense ui-btn--quiet" onClick={() => { setQuery(''); pick({ zcountry: '', zq: '' }) }}>Clear</button>}
                    <label className="al-sort"><span>Sort</span>
                        <select value={view.zsort || 'waiting'} onChange={(e) => pick({ zsort: e.target.value === 'waiting' ? '' : e.target.value })}>{SORTS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
                    </label>
                </div>

                {error && <p className="al-error" role="alert">{error} <button type="button" className="ui-btn ui-btn--dense ui-btn--secondary" onClick={load}>Try again</button></p>}

                <div className={`al-card${busy && data ? ' is-busy' : ''}`}>
                    <table className="al-table al-table--biz">
                        <thead><tr><th scope="col">Business</th><th scope="col">Stage</th><th scope="col" className="r">Page</th><th scope="col" className="r">Bookings, 30 days</th><th scope="col" className="r">Waiting</th><th scope="col" className="r">Usual answer</th><th scope="col">Gallery</th><th scope="col">Owner last in</th></tr></thead>
                        {!data && !error ? <SkeletonRows cols={8} /> : (
                            <tbody>
                                {rows.map((b) => {
                                    const [w, tone] = STAGE_WORD[b.stage] || [b.stage, 'quiet']
                                    const done = stepsDone(b.steps)
                                    const c = change(b.bookings_30d, b.bookings_prev)
                                    const wait = b.oldest ? (Date.now() - new Date(b.oldest).getTime()) / 60000 : 0
                                    return (
                                        <tr key={b.id} data-row={b.id} tabIndex={0} aria-selected={b.id === view.business} className={`${b.id === view.business ? 'is-open' : ''}${b.id === at ? ' is-at' : ''}`}
                                            onClick={() => openRow(b.id)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); openRow(b.id) } }} onFocus={() => setAt(b.id)}>
                                            <td data-label="Business"><span className="al-name">{b.name}</span><span className="al-sub">{[b.city, b.stage === 'live' && b.launched_at ? `since ${day(b.launched_at)}` : b.stage === 'setup' ? `joined ${day(b.created_at)}` : null].filter(Boolean).join(', ')}</span></td>
                                            <td data-label="Stage"><Dot tone={tone}>{b.suspended ? 'Paused by us' : w}</Dot></td>
                                            <td data-label="Page" className="r"><span className={`al-meter${done === 6 ? ' is-full' : ''}`} title={STEPS.map(([k, l]) => `${l}: ${b.steps?.[k] ? 'done' : 'not yet'}`).join(', ')}><i style={{ width: `${(done / 6) * 100}%` }} /></span>{done}/6</td>
                                            <td data-label="Bookings, 30 days" className="r al-nowrap">{b.bookings_30d}{c && <em className={`al-change ${c[1]}`}>{c[0]}</em>}</td>
                                            <td data-label="Waiting" className={`r al-nowrap ${b.waiting ? (wait > 240 ? 'is-bad' : wait > 60 ? 'is-warn' : '') : 'is-quiet'}`}>{b.waiting ? `${b.waiting}, ${since(b.oldest)}` : '0'}</td>
                                            <td data-label="Usual answer" className={`r al-nowrap ${b.median_min > 120 ? 'is-warn' : ''}`}>{b.median_min == null ? 'None yet' : span(b.median_min)}</td>
                                            <td data-label="Gallery" className="al-nowrap">{b.photos_live ? `${b.photos_live} live` : 'None'}{b.photos_review ? <span className="al-sub is-warn">{b.photos_review} in review</span> : null}</td>
                                            <td data-label="Owner last in" className="al-nowrap">{lastIn(b.owner_last_in)}</td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        )}
                    </table>
                    {data && rows.length === 0 && !error && <p className="al-empty">No businesses match. Try fewer filters.</p>}
                    {data && <Pager page={page} pages={Math.max(1, Math.ceil((data.total || 0) / SIZE))} total={data.total} size={SIZE} count={rows.length} onPage={setPage} />}
                </div>
                <p className="al-keys">Page is the six things a page needs. <kbd className="admin-kbd">J</kbd> <kbd className="admin-kbd">K</kbd> move, <kbd className="admin-kbd">Enter</kbd> open, <kbd className="admin-kbd">Esc</kbd> close. The sort, filters and the open business are in the address.</p>
            </div>
            {open && (
                <BusinessPanel
                    key={view.business}
                    id={view.business}
                    onClose={close}
                    onPrev={i > 0 ? () => openRow(rows[i - 1].id) : null}
                    onNext={i >= 0 && i < rows.length - 1 ? () => openRow(rows[i + 1].id) : null}
                    pos={i >= 0 ? { i: page * SIZE + i, n: data?.total || rows.length } : null}
                    onBookings={toBookings}
                />
            )}
        </div>
    )
}

export default BusinessesTab
