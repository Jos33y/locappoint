// Bookings (admin3): every booking, filtered, sorted and paged in the database. A dense list with the
// client's contacts (staff only), the wait for an answer, and a panel with the whole story of one
// booking. Looking only: changes happen in the business's calendar or through a support ticket.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowUpRight, Building2, Download, Mail, MessageSquareWarning, Phone, RotateCw, Search } from 'lucide-react'
import { SOURCE_LABELS, loadBooking, loadBookingsList, money } from '../../../services/admin'
import {
    CopyButton, Dot, FilterChip, IconButton, Panel, Pager, Pills, SkeletonRows, downloadCsv, since, span, stamp, useAddress, useListKeys, useMedia,
} from '../components/ListKit'
import '../../../styles/admin/lists.css'
import { usePageAlert } from '../../../components/ui'

const SIZE = 50
const STATUS = [['', 'All'], ['pending', 'Waiting'], ['confirmed', 'Confirmed'], ['completed', 'Done'], ['no_show', 'No-show'], ['cancelled', 'Cancelled']]
const STATUS_WORD = { pending: ['Waiting', 'warn'], confirmed: ['Confirmed', 'good'], completed: ['Done', 'quiet'], no_show: ['No-show', 'bad'], cancelled: ['Cancelled', 'quiet'] }
const SOURCE = { ...SOURCE_LABELS, web: 'Page or app', manual: 'Added by the business', unknown: 'Other' }
const SOURCES = [['web', 'Page or app'], ['whatsapp', 'WhatsApp'], ['manual', 'Added by the business'], ['google', 'Google'], ['assistant', 'Assistant']]
const COUNTRIES = [['PT', 'Portugal'], ['NG', 'Nigeria']]
const DAYS = [['1', 'Last 24 hours'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days']]
const SORTS = [['made', 'Newest made'], ['when', 'Soonest visit'], ['waiting', 'Longest wait']]
const KEYS = ['bq', 'bstatus', 'bsource', 'bcountry', 'bdays', 'bsort', 'booking']
const ALERT = {
    booking_request: 'Asked the business to confirm', booking_requested: 'Told the client the request is in', booking_new: 'Told the business about the booking',
    booking_confirmed: 'Told the client it is confirmed', booking_declined: 'Told the client it was declined', booking_cancelled: 'Told about the cancellation',
    booking_moved: 'Told about the move', booking_reminder: 'Reminder sent',
}
const CHANNEL = { email: 'email', whatsapp: 'WhatsApp', push: 'push', in_app: 'the bell' }
const MODE = { at_business: 'At the business', at_client: 'At the client', online: 'Online' }

const price = (b) => (b.price == null ? '' : Number(b.price) === 0 ? 'Free' : money(b.price, b.currency))
const when = (b) => `${new Date(`${String(b.date).slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })}, ${b.time}`

const answered = (b) => {
    if (b.status === 'pending' && b.requested_at) {
        const m = (Date.now() - new Date(b.requested_at).getTime()) / 60000
        return [`Waiting ${span(m)}`, m > 240 ? 'is-bad' : m > 60 ? 'is-warn' : '']
    }
    if (b.answered_at && b.requested_at) return [span((new Date(b.answered_at) - new Date(b.requested_at)) / 60000), '']
    if (b.source === 'manual' || b.source === 'assistant') return ['Added by them', 'is-quiet']
    return ['', 'is-quiet']
}

const BookingPanel = ({ id, onClose, onPrev, onNext, pos, onBusiness }) => {
    const [d, setD] = useState(null)
    const [error, setError] = useState('')
    useEffect(() => {
        let gone = false
        setD(null)
        setError('')
        loadBooking(id).then((x) => { if (!gone) setD(x) }).catch((err) => { if (!gone) setError(err?.code === 'P0002' ? err.message : 'We could not load this booking.') })
        return () => { gone = true }
    }, [id])

    const events = useMemo(() => {
        if (!d) return []
        const e = [{ at: d.created_at, text: `Booked, ${String(SOURCE[d.source] || d.source || 'unknown source').toLowerCase()}`, tone: 'info' }]
        d.alerts.forEach((a) => e.push({ at: a.at, text: `${ALERT[a.kind] || a.kind.replace(/_/g, ' ')}, by ${CHANNEL[a.channel] || a.channel}${a.status === 'failed' ? ', failed' : a.status === 'pending' ? ', queued' : ''}`, tone: a.status === 'failed' ? 'bad' : 'quiet' }))
        if (d.answered_at) e.push({ at: d.answered_at, text: d.status === 'cancelled' && d.cancelled_by === 'business' ? 'The business declined' : 'The business answered', tone: 'good' })
        if (d.cancelled_at) e.push({ at: d.cancelled_at, text: `Cancelled by the ${d.cancelled_by || 'unknown side'}`, tone: 'quiet' })
        e.sort((a, b) => new Date(a.at) - new Date(b.at))
        if (d.status === 'pending' && d.requested_at) e.push({ at: null, text: `Still waiting, ${since(d.requested_at)}`, tone: 'bad' })
        return e
    }, [d])

    const tz = d?.timezone
    const end = d ? (() => { const [h, m] = String(d.time).split(':').map(Number); const t = h * 60 + m + (Number(d.minutes) || 0); return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` })() : ''

    return (
        <Panel label={d ? `Booking ${d.ref}` : 'Booking'} onClose={onClose} onPrev={onPrev} onNext={onNext} pos={pos} back={<><ArrowLeft size={16} aria-hidden="true" />Bookings</>}
            head={d ? (
                <>
                    <span className="al-ref">{d.ref}</span>
                    <h2>{d.client.name || 'No name given'}</h2>
                    <Dot tone={(STATUS_WORD[d.status] || [])[1] || 'quiet'}>{d.status === 'pending' ? `Waiting for the business, ${since(d.requested_at)}` : (STATUS_WORD[d.status] || [d.status])[0]}{d.status === 'cancelled' && d.cancelled_by ? `, by the ${d.cancelled_by}` : ''}</Dot>
                </>
            ) : <span className="al-skel" style={{ width: 160, height: 18 }} />}
            foot={d && (
                <>
                    <IconButton icon={Building2} label={`Open ${d.business.name}`} onClick={() => onBusiness(d.business.id)} />
                    {d.client.phone && <IconButton icon={Phone} label="Call the client" href={`tel:${d.client.phone}`} />}
                    {d.client.email && <IconButton icon={Mail} label="Email the client" href={`mailto:${d.client.email}`} />}
                    {d.business.slug && <IconButton icon={ArrowUpRight} label="Public page" href={`/${d.business.slug}`} />}
                </>
            )}
        >
            {error && <p className="al-error" role="alert">{error}</p>}
            {!d && !error && <div className="al-panel__skel" aria-hidden="true"><span className="al-skel" style={{ width: '40%' }} /><span className="al-skel" style={{ width: '70%', height: 20 }} /><span className="al-skel" style={{ width: '90%' }} /><span className="al-skel" style={{ width: '80%' }} /></div>}
            {d && (
                <>
                    <section className="al-sec">
                        <h3>Booking</h3>
                        <dl className="al-kv">
                            <dt>Business</dt><dd><button type="button" className="al-link" onClick={() => onBusiness(d.business.id)}>{d.business.name}</button>{d.business.city && <span className="al-sub">{d.business.city}</span>}</dd>
                            <dt>Service</dt><dd>{d.service || 'Removed service'}{Number(d.people) > 1 ? `, ${d.people} people` : ''}<span className="al-sub">{span(d.minutes)}{d.staff ? `, with ${d.staff}` : ''}</span></dd>
                            <dt>When</dt><dd>{new Date(`${String(d.date).slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })}, {d.time} to {end}<span className="al-sub">{tz === 'Africa/Lagos' ? 'Lagos time' : 'Lisbon time'}</span></dd>
                            <dt>Where</dt><dd>{MODE[d.mode] || d.mode}</dd>
                            <dt>Price</dt><dd>{d.price == null ? 'None' : Number(d.price) === 0 ? 'Free' : money(d.price, d.currency)}{d.payment ? <span className="al-sub">Paid {money(d.payment.amount, d.payment.currency)} by {d.payment.method || 'card'}, {d.payment.status.replace('_', ' ')}{Number(d.payment.refunded) > 0 ? `, ${money(d.payment.refunded, d.payment.currency)} refunded` : ''}</span> : d.price ? <span className="al-sub">Pay at the visit</span> : null}</dd>
                            <dt>Came from</dt><dd>{SOURCE[d.source] || d.source || 'Not known'}</dd>
                        </dl>
                    </section>

                    <section className="al-sec">
                        <h3>Client</h3>
                        <dl className="al-kv">
                            <dt>Phone</dt><dd className="al-contact">{d.client.phone ? <><a href={`tel:${d.client.phone}`} className="al-plain"><Phone size={13} aria-hidden="true" />{d.client.phone}</a><CopyButton value={d.client.phone} label="phone" /></> : 'None given'}</dd>
                            <dt>Email</dt><dd className="al-contact">{d.client.email ? <><a href={`mailto:${d.client.email}`} className="al-plain"><Mail size={13} aria-hidden="true" />{d.client.email}</a><CopyButton value={d.client.email} label="email" /></> : 'None given'}</dd>
                            <dt>Account</dt><dd>{d.client.has_account ? `Yes, since ${new Date(d.client.since).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Guest'}<span className="al-sub">{d.client.bookings_here} {d.client.bookings_here === 1 ? 'booking' : 'bookings'} here, {d.client.bookings_all} in all</span></dd>
                        </dl>
                        <p className="al-note">Staff only. The business sees these only if the client shares them or the business added the booking itself.</p>
                    </section>

                    <section className="al-sec">
                        <h3>What happened</h3>
                        <ol className="al-time">
                            {events.map((e, i) => (
                                <li key={i} className={`is-${e.tone}`}><span>{e.text}</span>{e.at && <time dateTime={e.at}>{stamp(e.at, tz)}</time>}</li>
                            ))}
                        </ol>
                    </section>

                    <section className="al-sec">
                        <h3>Chat</h3>
                        <p className="al-line">{d.chat.messages ? `${d.chat.messages} ${d.chat.messages === 1 ? 'message' : 'messages'}, the last ${stamp(d.chat.last_at, tz)}.` : 'No messages.'} The chat is private; staff read it only when someone shares it in a report.</p>
                        {d.chat.stops > 0 && (
                            <p className="al-flag"><MessageSquareWarning size={13} aria-hidden="true" />The chat held back {d.chat.stops} {d.chat.stops === 1 ? 'send' : 'sends'}: {Object.entries(d.chat.stops_by_kind).map(([k, n]) => `${n} ${{ phone: 'number', email: 'email', handle: 'handle', link: 'link' }[k] || k}${n === 1 ? '' : 's'}`).join(', ')}.</p>
                        )}
                    </section>

                    {d.tickets.length > 0 && (
                        <section className="al-sec">
                            <h3>Reports</h3>
                            <ul className="al-links">
                                {d.tickets.map((t) => <li key={t.id}><a className="al-link" href={`?ticket=${t.id}#support`}>#{t.number} {t.subject}</a><span className="al-sub">{t.side}, {t.status}</span></li>)}
                            </ul>
                        </section>
                    )}
                </>
            )}
        </Panel>
    )
}

const BookingsTab = ({ onGo }) => {
    const [view, setView] = useAddress(KEYS)
    const [query, setQuery] = useState(view.bq)
    const [page, setPage] = useState(0)
    const [data, setData] = useState(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [at, setAt] = useState(view.booking || null)
    const [exporting, setExporting] = useState(false)
    // adminalert1: a failed export answers the press at the bottom centre; it is not the list failing to load.
    const [exportError, setExportError] = useState('')
    usePageAlert('bookings-export', exportError ? { tone: 'danger', title: exportError, action: { label: 'Try again', onClick: () => { setExportError(''); exportAll() } } } : null)
    const beside = useMedia('(min-width: 1200px)')

    const args = useMemo(() => ({ search: view.bq, status: view.bstatus, source: view.bsource, country: view.bcountry, days: view.bdays ? Number(view.bdays) : null, sort: view.bsort || 'made' }), [view.bq, view.bstatus, view.bsource, view.bcountry, view.bdays, view.bsort])

    useEffect(() => { const t = setTimeout(() => { if (query.trim() !== view.bq) { setView({ bq: query.trim() }); setPage(0) } }, 300); return () => clearTimeout(t) }, [query, view.bq, setView])

    const load = useCallback(async () => {
        setBusy(true)
        setError('')
        try {
            setData(await loadBookingsList({ ...args, offset: page * SIZE, limit: SIZE }))
        } catch (err) {
            console.error('Bookings failed:', err)
            setError('We could not load bookings. If admin3.sql has not been run yet, run it, then try again.')
        } finally {
            setBusy(false)
        }
    }, [args, page])
    useEffect(() => { load() }, [load])

    const rows = useMemo(() => data?.rows || [], [data])
    const pick = (patch) => { setView(patch); setPage(0) }
    const openRow = useCallback((id) => { setAt(id); setView({ booking: id }) }, [setView])
    const close = useCallback(() => setView({ booking: '' }), [setView])
    useListKeys({ rows, at, setAt, onOpen: openRow, onClose: close, open: Boolean(view.booking) })
    const i = rows.findIndex((r) => r.id === view.booking)
    const goBusiness = (id) => { const q = new URLSearchParams(window.location.search); q.set('business', id); window.history.replaceState(window.history.state, '', `${window.location.pathname}?${q}${window.location.hash}`); onGo?.('businesses') }

    const exportAll = async () => {
        setExporting(true)
        setExportError('')
        try {
            const all = []
            for (let off = 0; off < 5000; off += 200) {
                const part = await loadBookingsList({ ...args, offset: off, limit: 200 })
                all.push(...part.rows)
                if (part.rows.length < 200) break
            }
            downloadCsv('locappoint-bookings', ['Reference', 'Visit', 'Status', 'Client', 'Phone', 'Email', 'Service', 'Business', 'City', 'Price', 'Currency', 'Came from', 'Made'],
                all.map((b) => [b.ref, `${b.date} ${b.time}`, STATUS_WORD[b.status]?.[0] || b.status, b.client_name, b.client_phone, b.client_email, b.service, b.business, b.city, b.price, b.currency, SOURCE[b.source] || b.source, b.created_at]))
        } catch (err) {
            setExportError('The export did not finish. Try again.')
        } finally {
            setExporting(false)
        }
    }

    const counts = data?.counts || {}
    const open = Boolean(view.booking)
    return (
        <div className={`al${open ? ' has-panel' : ''}${open && beside ? ' is-beside' : ''}`}>
            <div className="al-main">
                <header className="al-head">
                    <div>
                        <h2>Bookings</h2>
                        <p>{data ? `${Number(counts.all || 0).toLocaleString('en-GB')} match, ${Number(counts.coming || 0).toLocaleString('en-GB')} coming up. Looking only: changes happen in the business's calendar or a support ticket.` : 'Every booking on LocAppoint'}</p>
                    </div>
                    <div className="al-head__tools">
                        <IconButton icon={RotateCw} label="Refresh" onClick={load} disabled={busy} />
                        <IconButton icon={Download} label={exporting ? 'Exporting' : 'Export every match as a spreadsheet'} onClick={exportAll} disabled={exporting || !rows.length} />
                    </div>
                </header>

                <Pills label="Status" value={view.bstatus} options={STATUS} counts={counts} onChange={(v) => pick({ bstatus: v })} />
                <div className="al-bar">
                    <label className="al-search">
                        <Search size={14} aria-hidden="true" />
                        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, phone, email or reference" aria-label="Search bookings" />
                    </label>
                    <FilterChip label="Came from" value={view.bsource} options={SOURCES} onChange={(v) => pick({ bsource: v })} />
                    <FilterChip label="Country" value={view.bcountry} options={COUNTRIES} onChange={(v) => pick({ bcountry: v })} />
                    <FilterChip label="Made" value={view.bdays} options={DAYS} onChange={(v) => pick({ bdays: v })} />
                    {(view.bsource || view.bcountry || view.bdays || view.bq) && <button type="button" className="ui-btn ui-btn--dense ui-btn--quiet" onClick={() => { setQuery(''); pick({ bsource: '', bcountry: '', bdays: '', bq: '' }) }}>Clear</button>}
                    <label className="al-sort"><span>Sort</span>
                        <select value={view.bsort || 'made'} onChange={(e) => pick({ bsort: e.target.value === 'made' ? '' : e.target.value })}>{SORTS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
                    </label>
                </div>

                {error && <p className="al-error" role="alert">{error} <button type="button" className="ui-btn ui-btn--dense ui-btn--secondary" onClick={load}>Try again</button></p>}

                <div className={`al-card${busy && data ? ' is-busy' : ''}`}>
                    <table className="al-table">
                        <thead><tr><th scope="col">Client</th><th scope="col">Booking</th><th scope="col">When</th><th scope="col">Status</th><th scope="col" className="r">Answered in</th><th scope="col" className="r">Amount</th></tr></thead>
                        {!data && !error ? <SkeletonRows cols={6} /> : (
                            <tbody>
                                {rows.map((b) => {
                                    const [w, tone] = STATUS_WORD[b.status] || [b.status, 'quiet']
                                    const [ans, ansTone] = answered(b)
                                    return (
                                        <tr key={b.id} data-row={b.id} tabIndex={0} aria-selected={b.id === view.booking} className={`${b.id === view.booking ? 'is-open' : ''}${b.id === at ? ' is-at' : ''}`}
                                            onClick={() => openRow(b.id)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); openRow(b.id) } }} onFocus={() => setAt(b.id)}>
                                            <td data-label="Client"><span className="al-name">{b.client_name || 'No name'}</span><span className="al-sub">{b.client_phone || b.client_email || (b.has_account ? 'Has an account' : 'No contact given')}</span></td>
                                            <td data-label="Booking"><span className="al-name is-plain">{b.service || 'Removed service'}</span><span className="al-sub">{b.business}{b.is_demo ? ', demo' : ''}{b.city ? `, ${b.city}` : ''}</span></td>
                                            <td data-label="When" className="al-nowrap">{when(b)}</td>
                                            <td data-label="Status"><Dot tone={tone}>{w}</Dot>{b.status === 'cancelled' && b.cancelled_by && <span className="al-sub">by the {b.cancelled_by}</span>}</td>
                                            <td data-label="Answered" className={`r al-nowrap ${ansTone}`}>{ans}</td>
                                            <td data-label="Amount" className="r al-nowrap al-amount">{price(b)}</td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        )}
                    </table>
                    {data && rows.length === 0 && !error && <p className="al-empty">No bookings match. {view.bq || view.bsource || view.bcountry || view.bdays || view.bstatus ? 'Try fewer filters.' : 'Bookings appear here as soon as one is made.'}</p>}
                    {data && <Pager page={page} pages={Math.max(1, Math.ceil((data.total || 0) / SIZE))} total={data.total} size={SIZE} count={rows.length} onPage={setPage} />}
                </div>
                <p className="al-keys"><kbd className="admin-kbd">J</kbd> <kbd className="admin-kbd">K</kbd> move, <kbd className="admin-kbd">Enter</kbd> open, <kbd className="admin-kbd">Esc</kbd> close. Filters and the open booking are in the address, so a view can be shared.</p>
            </div>
            {open && (
                <BookingPanel
                    key={view.booking}
                    id={view.booking}
                    onClose={close}
                    onPrev={i > 0 ? () => openRow(rows[i - 1].id) : null}
                    onNext={i >= 0 && i < rows.length - 1 ? () => openRow(rows[i + 1].id) : null}
                    pos={i >= 0 ? { i: page * SIZE + i, n: data?.total || rows.length } : null}
                    onBusiness={goBusiness}
                />
            )}
        </div>
    )
}

export default BookingsTab
