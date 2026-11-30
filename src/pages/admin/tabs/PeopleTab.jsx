// People (adminfix5): everyone with an account, on the same list and panel as Bookings and Businesses.
// Owners, clients, who has the phone app, who is staff; sorted in the database, searched by name,
// email or phone. The panel says who someone is to LocAppoint: how they sign in, what they booked,
// what they own, and anything to watch.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowUpRight, Building2, CalendarCheck, Download, Mail, MessageCircle, Phone, RotateCw, Search, Smartphone, TriangleAlert } from 'lucide-react'
import { loadPeopleList, loadPerson } from '../../../services/admin'
import {
    CopyButton, Dot, IconButton, Panel, Pager, Pills, SkeletonRows, change, downloadCsv, lastIn, useAddress, useListKeys, useMedia,
    inWords,
} from '../components/ListKit'
import '../../../styles/admin/lists.css'
import '../../../styles/admin/review.css'
import { usePageAlert } from '../../../components/ui'

const SIZE = 50
const TYPES = [['', 'Everyone'], ['business', 'Owners'], ['client', 'Clients'], ['app', 'Phone app'], ['admin', 'Staff']]
const SORTS = [['newest', 'Newest'], ['last_in', 'Last in'], ['bookings', 'Most bookings'], ['name', 'Name']]
const PROVIDER = { email: 'Email', google: 'Google', apple: 'Apple' }
const PLATFORM = { android: 'Android', ios: 'iPhone' }
const STAGE = { live: ['Live', 'good'], setup: ['Setting up', 'info'], paused: ['Paused', 'quiet'], demo: ['Demo', 'quiet'] }
const STATUS = { pending: ['Waiting', 'warn'], confirmed: ['Confirmed', 'info'], completed: ['Completed', 'good'], no_show: ['No-show', 'bad'], cancelled: ['Cancelled', 'quiet'], declined: ['Declined', 'quiet'] }
const KEYS = ['pq', 'ptype', 'psort', 'person']

const day = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
const digits = (p) => String(p || '').replace(/\D/g, '')
const initials = (name, email) => (String(name || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('') || String(email || '?')[0]).toUpperCase()
const appWord = (app) => (app ? `${PLATFORM[app.platform] || 'App'} ${app.version || ''}`.trim() : '')
const signIn = (providers) => (providers || []).map((x) => PROVIDER[x] || x).join(', ') || 'Email'
const when = (d, t) => `${new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}${t ? `, ${t}` : ''}`

const PersonPanel = ({ id, onClose, onPrev, onNext, pos, onBookings, onBusiness }) => {
    const [d, setD] = useState(null)
    const [error, setError] = useState('')
    useEffect(() => {
        let gone = false
        setD(null)
        setError('')
        loadPerson(id).then((x) => { if (!gone) setD(x) }).catch((err) => { if (!gone) setError(err?.code === 'P0002' ? err.message : 'We could not load this person.') })
        return () => { gone = true }
    }, [id])

    const b = d?.bookings || {}
    const owner = d?.type === 'business'
    return (
        <Panel label={d ? (d.name || d.email) : 'Person'} onClose={onClose} onPrev={onPrev} onNext={onNext} pos={pos} back={<><ArrowLeft size={16} aria-hidden="true" />People</>}
            head={d ? (
                <span className="al-panel__who">
                    <span className="al-logo is-blank is-round" aria-hidden="true">{initials(d.name, d.email)}</span>
                    <span>
                        <h2>{d.name || 'No name given'}</h2>
                        <Dot tone={d.is_admin ? 'info' : owner ? 'good' : 'quiet'}>{d.is_admin ? 'Staff' : owner ? 'Owner' : 'Client'}, joined {day(d.joined_at)}</Dot>
                    </span>
                </span>
            ) : <span className="al-skel" style={{ width: 180, height: 18 }} />}
            foot={d && (
                <>
                    {d.phone && <IconButton icon={MessageCircle} label="WhatsApp them" href={`https://wa.me/${digits(d.phone)}`} tone="go" />}
                    {d.phone && <IconButton icon={Phone} label="Call them" href={`tel:${d.phone}`} />}
                    {d.email && <IconButton icon={Mail} label="Email them" href={`mailto:${d.email}`} />}
                    {b.all > 0 && <IconButton icon={CalendarCheck} label="Their bookings" onClick={() => onBookings(d.email || d.name)} />}
                    {d.businesses?.[0] && <IconButton icon={Building2} label="Their business" onClick={() => onBusiness(d.businesses[0].id)} />}
                </>
            )}
        >
            {error && <p className="al-error" role="alert">{error}</p>}
            {!d && !error && <div className="al-panel__skel" aria-hidden="true"><span className="al-skel" style={{ width: '70%', height: 20 }} /><span className="al-skel" style={{ width: '40%' }} /><span className="al-skel" style={{ width: '90%', height: 56 }} /><span className="al-skel" style={{ width: '80%' }} /></div>}
            {d && (
                <>
                    <div className="al-kpis">
                        <div><span>Bookings</span><b>{b.all || 0}</b><em>{b.places ? `at ${b.places} ${b.places === 1 ? 'place' : 'places'}` : 'none yet'}</em></div>
                        <div><span>Coming up</span><b>{b.coming || 0}</b></div>
                        <div><span>No-shows</span><b className={b.no_shows ? 'is-bad' : ''}>{b.no_shows || 0}</b><em>{b.completed || 0} completed</em></div>
                    </div>

                    {(d.trust?.blocked_by > 0) && (
                        <section className="al-alert" role="status">
                            <p><b>Blocked by {d.trust.blocked_by} {d.trust.blocked_by === 1 ? 'business' : 'businesses'}.</b></p>
                            <p>Blocks has the reasons and the review.</p>
                        </section>
                    )}

                    <section className="al-sec">
                        <h3>Contact</h3>
                        <dl className="al-kv">
                            <dt>Email</dt><dd className="al-contact">{d.email ? <><a href={`mailto:${d.email}`} className="al-plain"><Mail size={13} aria-hidden="true" />{d.email}</a><CopyButton value={d.email} label="email" /></> : 'None given'}</dd>
                            <dt>Phone</dt><dd className="al-contact">{d.phone ? <><a href={`tel:${d.phone}`} className="al-plain"><Phone size={13} aria-hidden="true" />{d.phone}</a><CopyButton value={d.phone} label="phone" /></> : 'None given'}</dd>
                        </dl>
                    </section>

                    <section className="al-sec">
                        <h3>Account</h3>
                        <dl className="al-kv">
                            <dt>Signs in with</dt><dd>{signIn(d.sign_in?.providers)}{d.sign_in && !d.sign_in.confirmed && <span className="al-sub is-warn">Email not confirmed</span>}</dd>
                            <dt>Last in</dt><dd>{lastIn(d.sign_in?.last_in)}</dd>
                            <dt>Phone app</dt><dd>{d.app ? <span className="al-plain"><Smartphone size={13} aria-hidden="true" />{appWord(d.app)}</span> : 'Website only'}{d.app?.seen_at && <span className="al-sub">seen {inWords(lastIn(d.app.seen_at))}</span>}</dd>
                            <dt>Notifications</dt><dd>{d.push_phones ? `On, ${d.push_phones} ${d.push_phones === 1 ? 'phone' : 'phones'}` : 'Off'}{d.push_enabled === false && <span className="al-sub">turned off in settings</span>}</dd>
                        </dl>
                    </section>

                    {d.businesses?.length > 0 && (
                        <section className="al-sec">
                            <h3>{d.businesses.length === 1 ? 'Business' : 'Businesses'}</h3>
                            <ul className="al-links">
                                {d.businesses.map((x) => {
                                    const [word, tone] = STAGE[x.stage] || ['', 'quiet']
                                    return (
                                        <li key={x.id} className="rv-line">
                                            <button type="button" className="al-link" onClick={() => onBusiness(x.id)}>{x.name}</button>
                                            <Dot tone={tone}>{word}</Dot>
                                            {x.slug && <a className="al-plain rv-line__end" href={`/${x.slug}`} target="_blank" rel="noopener noreferrer" aria-label={`${x.name}, public page`}><ArrowUpRight size={14} aria-hidden="true" /></a>}
                                        </li>
                                    )
                                })}
                            </ul>
                        </section>
                    )}

                    <section className="al-sec">
                        <h3>Latest bookings</h3>
                        {d.recent?.length ? (
                            <ul className="rv-rows">
                                {d.recent.map((r) => {
                                    const [word, tone] = STATUS[r.status] || [r.status, 'quiet']
                                    return (
                                        <li key={r.id}>
                                            <span><span className="al-name">{r.business}</span><span className="al-sub">{[r.service, when(r.date, r.time)].filter(Boolean).join(', ')}</span></span>
                                            <Dot tone={tone}>{word}</Dot>
                                        </li>
                                    )
                                })}
                            </ul>
                        ) : <p className="al-note">No bookings yet.</p>}
                    </section>

                    <section className="al-sec">
                        <h3>Trust</h3>
                        <dl className="al-kv">
                            <dt>Cancelled</dt><dd>{b.cancelled || 0}</dd>
                            <dt>Reviews</dt><dd>{d.trust?.reviews || 0} written</dd>
                            <dt>Support</dt><dd>{d.trust?.tickets ? `${d.trust.tickets} ${d.trust.tickets === 1 ? 'ticket' : 'tickets'}` : 'No tickets'}</dd>
                            <dt>Blocks</dt><dd>{d.trust?.blocked_by ? <span className="al-warnline"><TriangleAlert size={13} aria-hidden="true" />Blocked by {d.trust.blocked_by}</span> : 'None'}</dd>
                        </dl>
                    </section>
                </>
            )}
        </Panel>
    )
}

const PeopleTab = ({ onGo }) => {
    const [view, setView] = useAddress(KEYS)
    const [query, setQuery] = useState(view.pq)
    const [page, setPage] = useState(0)
    const [data, setData] = useState(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [at, setAt] = useState(view.person || null)
    const beside = useMedia('(min-width: 1200px)')

    const args = useMemo(() => ({ search: view.pq, type: view.ptype, sort: view.psort || 'newest' }), [view.pq, view.ptype, view.psort])
    useEffect(() => { const t = setTimeout(() => { if (query.trim() !== view.pq) { setView({ pq: query.trim() }); setPage(0) } }, 300); return () => clearTimeout(t) }, [query, view.pq, setView])

    const load = useCallback(async () => {
        setBusy(true)
        setError('')
        try {
            setData(await loadPeopleList({ ...args, offset: page * SIZE, limit: SIZE }))
        } catch (err) {
            console.error('People failed:', err)
            setError('We could not load people. If adminfix5.sql has not been run yet, run it, then try again.')
        } finally {
            setBusy(false)
        }
    }, [args, page])
    useEffect(() => { load() }, [load])

    const rows = useMemo(() => data?.rows || [], [data])
    const pick = (patch) => { setView(patch); setPage(0) }
    const openRow = useCallback((id) => { setAt(id); setView({ person: id }) }, [setView])
    const close = useCallback(() => setView({ person: '' }), [setView])
    useListKeys({ rows, at, setAt, onOpen: openRow, onClose: close, open: Boolean(view.person) })
    const i = rows.findIndex((r) => r.id === view.person)

    // Another section opens on what was picked, through the address it reads.
    const go = (section, params) => {
        const q = new URLSearchParams(window.location.search)
        Object.entries(params).forEach(([k, v]) => (v ? q.set(k, v) : q.delete(k)))
        window.history.replaceState(window.history.state, '', `${window.location.pathname}?${q}${window.location.hash}`)
        onGo?.(section)
    }

    const [exporting, setExporting] = useState(false)
    // adminalert1: a failed export answers the press at the bottom centre; it is not the list failing to load.
    const [exportError, setExportError] = useState('')
    usePageAlert('people-export', exportError ? { tone: 'danger', title: exportError, action: { label: 'Try again', onClick: () => { setExportError(''); exportAll() } } } : null)
    const exportAll = async () => {
        setExporting(true)
        setExportError('')
        try {
            const all = []
            for (let off = 0; off < 10000; off += 200) {
                const part = await loadPeopleList({ ...args, offset: off, limit: 200 })
                all.push(...part.rows)
                if (part.rows.length < 200) break
            }
            downloadCsv('locappoint-people', ['Name', 'Email', 'Phone', 'Type', 'Business', 'Bookings', 'Signs in with', 'Phone app', 'Joined', 'Last in'],
                all.map((p) => [p.name, p.email, p.phone, p.is_admin ? 'Staff' : p.type === 'business' ? 'Owner' : 'Client', p.business?.name, p.bookings, signIn(p.providers), appWord(p.app) || 'Website only', p.joined_at, p.last_in]))
        } catch {
            setExportError('The export did not finish. Try again.')
        } finally {
            setExporting(false)
        }
    }

    const counts = data?.counts || {}
    const fresh = change(counts.new_30d, counts.new_prev)
    const open = Boolean(view.person)
    return (
        <div className={`al${open ? ' has-panel' : ''}${open && beside ? ' is-beside' : ''}`}>
            <div className="al-main">
                <header className="al-head">
                    <div>
                        <h2>People</h2>
                        <p>{data ? <>{`${(counts.all || 0).toLocaleString('en-GB')} accounts, ${counts.new_30d || 0} new in 30 days`}{fresh && <em className={`al-change ${fresh[1]}`}>{fresh[0]}</em>}</> : 'Everyone with an account'}</p>
                    </div>
                    <div className="al-head__tools">
                        <IconButton icon={RotateCw} label="Refresh" onClick={load} disabled={busy} />
                        <IconButton icon={Download} label={exporting ? 'Exporting' : 'Export every match as a spreadsheet'} onClick={exportAll} disabled={exporting || !rows.length} />
                    </div>
                </header>

                <Pills label="Who" value={view.ptype} options={TYPES} counts={counts} onChange={(v) => pick({ ptype: v })} />
                <div className="al-bar">
                    <label className="al-search">
                        <Search size={14} aria-hidden="true" />
                        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, email or phone" aria-label="Search people" />
                    </label>
                    {view.pq && <button type="button" className="ui-btn ui-btn--dense ui-btn--quiet" onClick={() => { setQuery(''); pick({ pq: '' }) }}>Clear</button>}
                    <label className="al-sort"><span>Sort</span>
                        <select value={view.psort || 'newest'} onChange={(e) => pick({ psort: e.target.value === 'newest' ? '' : e.target.value })}>{SORTS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
                    </label>
                </div>

                {error && <p className="al-error" role="alert">{error} <button type="button" className="ui-btn ui-btn--dense ui-btn--secondary" onClick={load}>Try again</button></p>}

                <div className={`al-card${busy && data ? ' is-busy' : ''}`}>
                    <table className="al-table al-table--people">
                        <thead><tr><th scope="col">Person</th><th scope="col">Type</th><th scope="col" className="r">Bookings</th><th scope="col">Signs in with</th><th scope="col">Phone app</th><th scope="col">Joined</th><th scope="col">Last in</th></tr></thead>
                        {!data && !error ? <SkeletonRows cols={7} /> : (
                            <tbody>
                                {rows.map((p) => (
                                    <tr key={p.id} data-row={p.id} tabIndex={0} aria-selected={p.id === view.person} className={`${p.id === view.person ? 'is-open' : ''}${p.id === at ? ' is-at' : ''}`}
                                        onClick={() => openRow(p.id)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); openRow(p.id) } }} onFocus={() => setAt(p.id)}>
                                        <td data-label="Person"><span className="al-name">{p.name || 'No name given'}</span><span className="al-sub">{p.email}</span></td>
                                        <td data-label="Type">
                                            <Dot tone={p.is_admin ? 'info' : p.type === 'business' ? 'good' : 'quiet'}>{p.is_admin ? 'Staff' : p.type === 'business' ? 'Owner' : 'Client'}</Dot>
                                            {p.business?.name && <span className="al-sub">{p.business.name}</span>}
                                        </td>
                                        <td data-label="Bookings" className={`r al-nowrap${p.bookings ? '' : ' is-quiet'}`}>{p.bookings}</td>
                                        <td data-label="Signs in with" className="al-nowrap">{signIn(p.providers)}</td>
                                        <td data-label="Phone app" className={`al-nowrap${p.app ? '' : ' is-quiet'}`}>{appWord(p.app) || 'Website only'}{p.push_phones > 0 && <span className="al-sub">notifications on</span>}</td>
                                        <td data-label="Joined" className="al-nowrap">{day(p.joined_at)}</td>
                                        <td data-label="Last in" className="al-nowrap">{lastIn(p.last_in)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        )}
                    </table>
                    {data && rows.length === 0 && !error && <p className="al-empty">Nobody matches. Try fewer filters.</p>}
                    {data && <Pager page={page} pages={Math.max(1, Math.ceil((data.total || 0) / SIZE))} total={data.total} size={SIZE} count={rows.length} onPage={setPage} />}
                </div>
                <p className="al-keys">Search finds a phone by its last nine digits. <kbd className="admin-kbd">J</kbd> <kbd className="admin-kbd">K</kbd> move, <kbd className="admin-kbd">Enter</kbd> open, <kbd className="admin-kbd">Esc</kbd> close.</p>
            </div>
            {open && (
                <PersonPanel
                    key={view.person}
                    id={view.person}
                    onClose={close}
                    onPrev={i > 0 ? () => openRow(rows[i - 1].id) : null}
                    onNext={i >= 0 && i < rows.length - 1 ? () => openRow(rows[i + 1].id) : null}
                    pos={i >= 0 ? { i: page * SIZE + i, n: data?.total || rows.length } : null}
                    onBookings={(q) => go('bookings', { bq: q, booking: '' })}
                    onBusiness={(id) => go('businesses', { business: id })}
                />
            )}
        </div>
    )
}

export default PeopleTab
