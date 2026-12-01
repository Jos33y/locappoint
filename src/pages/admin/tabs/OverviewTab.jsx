// Overview (admin1): one period and one country, every figure beside the same period before.
// What needs a person sits next to the bookings; then how fast owners answer, who is slow,
// where people search against what is live, money, contact kept in the chat, and the platform.
// The period and country live in the address, so a link opens the same view.
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
    AlertTriangle, ArrowUpRight, AtSign, Ban, BadgeCheck, Bug, CalendarClock, ChevronRight, CircleCheck, Images,
    LifeBuoy, Link2, Mail, MessageSquareWarning, Phone, RotateCw, ShieldCheck,
} from 'lucide-react'
import PulseChart from '../components/PulseChart'
import { SOURCE_LABELS, loadPulse, money } from '../../../services/admin'
import '../../../styles/admin/pulse.css'

const PERIODS = [[1, '24 hours'], [7, '7 days'], [30, '30 days'], [90, '90 days']]
const COUNTRIES = [['', 'Both'], ['PT', 'Portugal'], ['NG', 'Nigeria']]
const SOURCE = { ...SOURCE_LABELS, web: 'Page and app', manual: 'Added by businesses', unknown: 'Other' }
const num = new Intl.NumberFormat('en-GB')

const readView = () => {
    const q = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search)
    const days = Number(q.get('period'))
    const country = q.get('country')
    return { days: [1, 7, 30, 90].includes(days) ? days : 30, country: ['NG', 'PT'].includes(country) ? country : '' }
}

const writeView = ({ days, country }) => {
    const q = new URLSearchParams(window.location.search)
    if (days === 30) q.delete('period'); else q.set('period', String(days))
    if (!country) q.delete('country'); else q.set('country', country)
    const s = q.toString()
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${s ? `?${s}` : ''}${window.location.hash}`)
}

// "6 h 40 min", "45 min", "2 days 3 h"
const span = (min) => {
    const m = Math.max(0, Math.round(Number(min) || 0))
    if (m < 60) return `${m} min`
    if (m < 24 * 60) return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 60)} h`
    const d = Math.floor(m / 1440)
    const h = Math.floor((m % 1440) / 60)
    return `${d} ${d === 1 ? 'day' : 'days'}${h ? ` ${h} h` : ''}`
}
const since = (iso) => (iso ? span((Date.now() - new Date(iso).getTime()) / 60000) : '')
const rate = (a, b) => (b ? (a / b) * 100 : null)
const pctText = (v) => (v == null ? 'None yet' : `${v < 10 ? v.toFixed(1) : Math.round(v)}%`)

// One change chip (Calls and chat uses these too). better: 'up' (more is good), 'down' (less is good) or 'none' (just a change).
export const Delta = ({ cur, prev, kind = 'count', better = 'up' }) => {
    if (cur == null || prev == null) return null
    let text
    let diff
    if (kind === 'count') {
        if (!prev && !cur) return null
        if (!prev) return <span className={`ap-delta ${better === 'up' ? 'is-good' : better === 'down' ? 'is-bad' : 'is-flat'}`}>New</span>
        diff = cur - prev
        const p = Math.round((diff / prev) * 100)
        text = `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p)}%`
        if (p === 0) return <span className="ap-delta is-flat">Same</span>
    } else if (kind === 'pt') {
        diff = Math.round((cur - prev) * 10) / 10
        if (!diff) return <span className="ap-delta is-flat">Same</span>
        text = `${diff > 0 ? '+' : '−'}${Math.abs(diff)} pt`
    } else {
        diff = Math.round(cur - prev)
        if (!diff) return <span className="ap-delta is-flat">Same</span>
        text = `${diff > 0 ? '+' : '−'}${span(Math.abs(diff))}`
    }
    const good = better === 'none' ? null : better === 'up' ? diff > 0 : diff < 0
    return <span className={`ap-delta ${good == null ? 'is-flat' : good ? 'is-good' : 'is-bad'}`}>{text}</span>
}

// Two thin bars: this period against the one before, on the same scale.
const Versus = ({ cur, prev, show = (v) => num.format(v) }) => {
    if (cur == null && prev == null) return null
    if (!cur && !prev) return null
    const top = Math.max(cur || 0, prev || 0, 1)
    return (
        <div className="ap-vs" aria-hidden="true">
            <span className="ap-vs__row"><span className="ap-vs__bar"><i className="ap-vs__fill" style={{ width: `${((cur || 0) / top) * 100}%` }} /></span><span className="ap-vs__val">{cur == null ? 'None' : show(cur)}</span></span>
            <span className="ap-vs__row is-prev"><span className="ap-vs__bar"><i className="ap-vs__fill" style={{ width: `${((prev || 0) / top) * 100}%` }} /></span><span className="ap-vs__val">{prev == null ? 'None' : show(prev)}</span></span>
        </div>
    )
}

export const Card = ({ id, title, meta, action, className = '', children }) => (
    <section className={`ap-card ${className}`} aria-labelledby={id}>
        <header className="ap-card__head">
            <h3 id={id}>{title}</h3>
            {meta && <span className="ap-card__meta">{meta}</span>}
            {action}
        </header>
        {children}
    </section>
)

// A share as a bar with its words: "3 of 4, 75%" (moved here from Calls and chat for Traffic).
const shareNum = new Intl.NumberFormat('en-GB')
export const Share = ({ part, whole, label, tone = 'good' }) => {
    const p = whole ? Math.round((part / whole) * 100) : null
    return (
        <div className="ap-share">
            <span className="ap-share__bar"><i className={`is-${tone}`} style={{ width: `${p || 0}%` }} /></span>
            <span className="ap-share__text">{whole ? <><b>{shareNum.format(part)}</b> of {shareNum.format(whole)} {label}, {p}%</> : `No ${label} yet`}</span>
        </div>
    )
}

export const Seg = ({ label, value, options, onChange }) => (
    <div className="ap-seg" role="group" aria-label={label}>
        {options.map(([v, text]) => (
            <button key={text} type="button" aria-pressed={value === v} className={value === v ? 'is-on' : ''} onClick={() => onChange(v)}>{text}</button>
        ))}
    </div>
)

const Skeleton = () => (
    <div className="ap-grid" aria-hidden="true">
        <div className="ap-row ap-row--top">
            <div className="ap-card ap-skel" style={{ height: 360 }} />
            <div className="ap-card ap-skel" style={{ height: 360 }} />
        </div>
        <div className="ap-card ap-skel" style={{ height: 132 }} />
        <div className="ap-row ap-row--two">
            <div className="ap-card ap-skel" style={{ height: 240 }} />
            <div className="ap-card ap-skel" style={{ height: 240 }} />
        </div>
    </div>
)

const attentionList = (a = {}) => {
    const rows = []
    const add = (on, row) => { if (on) rows.push(row) }
    add(a.waiting?.count > 0, { key: 'waiting', icon: CalendarClock, tone: 'bad', go: 'bookings', n: a.waiting.count, oldest: a.waiting.oldest,
        title: 'Bookings waiting over 2 hours', sub: `${a.waiting.businesses} ${a.waiting.businesses === 1 ? 'business' : 'businesses'}, oldest ${since(a.waiting.oldest)}` })
    add(a.tickets?.count > 0, { key: 'tickets', icon: LifeBuoy, tone: a.tickets?.urgent > 0 ? 'bad' : 'warn', go: 'support', n: a.tickets?.count, oldest: a.tickets?.oldest,
        title: 'Support tickets open', sub: `${a.tickets?.urgent ? `${a.tickets.urgent} money or safety, ` : ''}oldest ${since(a.tickets?.oldest)}` })
    add(a.photos?.count > 0, { key: 'photos', icon: Images, tone: 'warn', go: 'gallery', n: a.photos?.count, oldest: a.photos?.oldest,
        title: 'Photos to review', sub: `${a.photos?.businesses} ${a.photos?.businesses === 1 ? 'business' : 'businesses'}, oldest ${since(a.photos?.oldest)}` })
    add(a.verifications?.count > 0, { key: 'verifications', icon: BadgeCheck, tone: 'warn', go: 'verification', n: a.verifications?.count, oldest: a.verifications?.oldest,
        title: 'Verification requests', sub: `Oldest ${since(a.verifications?.oldest)}` })
    add(a.blocks?.count > 0, { key: 'blocks', icon: Ban, tone: 'warn', go: 'blocks', n: a.blocks?.count, oldest: a.blocks?.oldest,
        title: 'Blocks to review', sub: `Oldest ${since(a.blocks?.oldest)}` })
    add(a.messages?.count > 0, { key: 'messages', icon: AlertTriangle, tone: 'warn', go: a.messages?.whatsapp ? 'whatsapp' : null, n: a.messages?.count, oldest: a.messages?.oldest,
        title: 'Messages that failed, 7 days', sub: [['WhatsApp', a.messages?.whatsapp], ['email', a.messages?.email], ['push', a.messages?.push]].filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(', ') })
    add(a.errors?.count > 0, { key: 'errors', icon: Bug, tone: 'quiet', go: 'errors', n: a.errors?.count, oldest: null,
        title: 'App errors, 7 days', sub: `${num.format(a.errors?.times || 0)} times in all` })
    // Money, safety and clients kept waiting first; then the rest; each by how long it has waited.
    const rank = { bad: 0, warn: 1, quiet: 2 }
    const age = (r) => (r.oldest ? new Date(r.oldest).getTime() : Infinity)
    return rows.sort((x, y) => rank[x.tone] - rank[y.tone] || age(x) - age(y))
}

const OverviewTab = ({ onGo }) => {
    const [view, setView] = useState(readView)
    const [data, setData] = useState(null)
    const [busy, setBusy] = useState(true)
    const [error, setError] = useState('')

    const load = useCallback(async (v) => {
        setBusy(true)
        setError('')
        try {
            setData(await loadPulse({ days: v.days, country: v.country || null }))
        } catch (err) {
            console.error('Overview failed:', err)
            setError('We could not load the overview. If admin1.sql has not been run yet, run it, then try again.')
        } finally {
            setBusy(false)
        }
    }, [])

    useEffect(() => { load(view) }, [view, load])
    const change = (next) => { const v = { ...view, ...next }; writeView(v); setView(v) }

    const derived = useMemo(() => {
        if (!data) return null
        const c = data.conversion || {}
        const ns = data.no_shows || {}
        return {
            conv: rate(c.booked, c.views), convPrev: rate(c.booked_prev, c.views_prev),
            noShow: rate(ns.cur, ns.cur_of), noShowPrev: rate(ns.prev, ns.prev_of),
            attention: attentionList(data.attention),
            sources: (data.bookings?.sources || []).slice(0, 4),
        }
    }, [data])

    const periodName = PERIODS.find(([d]) => d === view.days)[1]
    const where = view.country === 'NG' ? 'Nigeria' : view.country === 'PT' ? 'Portugal' : 'Portugal and Nigeria'
    const clock = data ? new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: data.timezone }).format(new Date(data.updated_at)) : ''
    const town = data?.timezone === 'Africa/Lagos' ? 'Lagos' : 'Lisbon'

    return (
        <div className="ap" aria-busy={busy}>
            <header className="ap-head">
                <div className="ap-head__text">
                    <h2>Overview</h2>
                    <p>{where}, demo business left out{data ? `, updated ${clock} ${town} time` : ''}</p>
                </div>
                <div className="ap-head__tools">
                    <Seg label="Period" value={view.days} options={PERIODS} onChange={(days) => change({ days })} />
                    <Seg label="Country" value={view.country} options={COUNTRIES} onChange={(country) => change({ country })} />
                    <button type="button" className="ap-icon" onClick={() => load(view)} disabled={busy} aria-label="Refresh" data-tip="Refresh" data-tip-pos="below">
                        <RotateCw size={15} className={busy ? 'loading-spinner' : ''} aria-hidden="true" />
                    </button>
                </div>
                <p className="ap-head__vs">Each figure is set against the {periodName} before.</p>
            </header>

            {error && (
                <div className="ap-error" role="alert">
                    <AlertTriangle size={16} aria-hidden="true" />
                    <span>{error}</span>
                    <button type="button" className="ui-btn ui-btn--dense ui-btn--secondary" onClick={() => load(view)}>Try again</button>
                </div>
            )}

            {!data && !error && <Skeleton />}

            {data && derived && (
                <div className={`ap-grid${busy ? ' is-busy' : ''}`}>
                    <div className="ap-row ap-row--top">
                        <section className="ap-card ap-bookings" aria-labelledby="ap-h-bookings">
                            <div className="ap-bookings__head">
                                <div>
                                    <h3 id="ap-h-bookings">Bookings made</h3>
                                    <p className="ap-big">
                                        <b>{num.format(data.bookings.cur)}</b>
                                        <Delta cur={data.bookings.cur} prev={data.bookings.prev} />
                                        <span className="ap-from">from {num.format(data.bookings.prev)}</span>
                                    </p>
                                </div>
                                <p className="ap-legend" aria-hidden="true">
                                    <span><i className="ap-key ap-key--cur" />This period</span>
                                    <span><i className="ap-key ap-key--prev" />Before</span>
                                </p>
                            </div>
                            <PulseChart series={data.bookings.series || []} hourly={data.days === 1} timezone={data.timezone} />
                            <dl className="ap-sources">
                                {derived.sources.length === 0 && <div><dt>Where they came from</dt><dd>No bookings yet</dd></div>}
                                {derived.sources.map((s) => (
                                    <div key={s.source}>
                                        <dt>{SOURCE[s.source] || s.source}</dt>
                                        <dd><b>{num.format(s.cur)}</b><Delta cur={s.cur} prev={s.prev} /></dd>
                                    </div>
                                ))}
                            </dl>
                        </section>

                        <Card id="ap-h-attention" title="Needs a person" meta={derived.attention.length ? `${derived.attention.length}, most urgent first` : null} className="ap-attention">
                            {derived.attention.length === 0 ? (
                                <p className="ap-clear"><CircleCheck size={18} aria-hidden="true" /><span><b>All clear.</b> Nothing is waiting on us.</span></p>
                            ) : (
                                <ul className="ap-list">
                                    {derived.attention.map((r) => {
                                        const Icon = r.icon
                                        const inner = (
                                            <>
                                                <span className={`ap-list__icon is-${r.tone}`}><Icon size={15} aria-hidden="true" /></span>
                                                <span className="ap-list__text"><span className="ap-list__title">{r.title}</span><span className="ap-list__sub">{r.sub}</span></span>
                                                <b className="ap-list__n">{num.format(r.n)}</b>
                                                {r.go ? <ChevronRight size={15} className="ap-list__go" aria-hidden="true" /> : <span className="ap-list__go" />}
                                            </>
                                        )
                                        return (
                                            <li key={r.key}>
                                                {r.go && onGo
                                                    ? <button type="button" className="ap-list__row" onClick={() => onGo(r.go)}>{inner}</button>
                                                    : <span className="ap-list__row">{inner}</span>}
                                            </li>
                                        )
                                    })}
                                </ul>
                            )}
                        </Card>
                    </div>

                    <section className="ap-card ap-metrics" aria-label="How the platform is working">
                        <div className="ap-metric">
                            <h3>Visit to booking</h3>
                            <p className="ap-metric__val"><b>{pctText(derived.conv)}</b>{derived.conv != null && derived.convPrev != null && <Delta cur={derived.conv} prev={derived.convPrev} kind="pt" />}</p>
                            <Versus cur={derived.conv} prev={derived.convPrev} show={pctText} />
                            <p className="ap-metric__note">{num.format(data.conversion.booked)} booked from {num.format(data.conversion.views)} page visits</p>
                        </div>
                        <div className="ap-metric">
                            <h3>Owners answer in</h3>
                            <p className="ap-metric__val"><b>{data.answer.cur_min == null ? 'None yet' : span(data.answer.cur_min)}</b>{data.answer.cur_min != null && data.answer.prev_min != null && <Delta cur={Number(data.answer.cur_min)} prev={Number(data.answer.prev_min)} kind="min" better="down" />}</p>
                            <Versus cur={data.answer.cur_min == null ? null : Number(data.answer.cur_min)} prev={data.answer.prev_min == null ? null : Number(data.answer.prev_min)} show={span} />
                            <p className="ap-metric__note">Half answer faster, over {num.format(data.answer.answered)} {data.answer.answered === 1 ? 'request' : 'requests'}</p>
                        </div>
                        <div className="ap-metric">
                            <h3>No-shows</h3>
                            <p className="ap-metric__val"><b>{pctText(derived.noShow)}</b>{derived.noShow != null && derived.noShowPrev != null && <Delta cur={derived.noShow} prev={derived.noShowPrev} kind="pt" better="down" />}</p>
                            <Versus cur={derived.noShow} prev={derived.noShowPrev} show={pctText} />
                            <p className="ap-metric__note">{num.format(data.no_shows.cur)} of {num.format(data.no_shows.cur_of)} visits that were due</p>
                        </div>
                        <div className="ap-metric">
                            <h3>Calls held</h3>
                            <p className="ap-metric__val"><b>{num.format(data.calls.cur)}</b><Delta cur={data.calls.cur} prev={data.calls.prev} /></p>
                            <Versus cur={data.calls.cur} prev={data.calls.prev} />
                            <p className="ap-metric__note">{num.format(data.calls.free_first)} free first, {num.format(data.calls.video)} on video. Nothing recorded.</p>
                        </div>
                    </section>

                    <div className="ap-row ap-row--two">
                        <Card id="ap-h-slow" title="Slow to answer" meta="Waiting now, longest first" action={onGo && <button type="button" className="ap-link" onClick={() => onGo('bookings')}>Bookings<ChevronRight size={14} aria-hidden="true" /></button>}>
                            {data.slow.length === 0 ? (
                                <p className="ap-empty">No business is keeping anyone waiting.</p>
                            ) : (
                                <table className="ap-table">
                                    <thead><tr><th scope="col">Business</th><th scope="col" className="r">Waiting</th><th scope="col" className="r">Oldest</th><th scope="col" className="r">Usual, 30 days</th></tr></thead>
                                    <tbody>
                                        {data.slow.map((b) => {
                                            const mins = (Date.now() - new Date(b.oldest).getTime()) / 60000
                                            return (
                                                <tr key={b.id}>
                                                    <th scope="row">
                                                        {b.slug ? <a href={`/${b.slug}`} target="_blank" rel="noopener noreferrer" className="ap-name">{b.name}<ArrowUpRight size={12} aria-hidden="true" /></a> : <span className="ap-name">{b.name}</span>}
                                                        {b.city && <span className="ap-sub">{b.city}</span>}
                                                    </th>
                                                    <td className="r" data-label="Waiting">{b.waiting}</td>
                                                    <td className={`r ${mins > 240 ? 'is-bad' : mins > 120 ? 'is-warn' : ''}`} data-label="Oldest">{since(b.oldest)}</td>
                                                    <td className="r" data-label="Usual">{b.median_min == null ? 'No answers yet' : span(b.median_min)}</td>
                                                </tr>
                                            )
                                        })}
                                    </tbody>
                                </table>
                            )}
                        </Card>

                        <Card id="ap-h-demand" title="Demand and supply" meta={`Searches, ${periodName}`} action={onGo && <button type="button" className="ap-link" onClick={() => onGo('demand')}>Demand<ChevronRight size={14} aria-hidden="true" /></button>}>
                            {data.demand.length === 0 ? (
                                <p className="ap-empty">No searches in this period.</p>
                            ) : (
                                <table className="ap-table">
                                    <thead><tr><th scope="col">Where</th><th scope="col" className="r">Searches</th><th scope="col" className="r">Live</th><th scope="col" className="r">Found nothing</th></tr></thead>
                                    <tbody>
                                        {data.demand.map((m) => {
                                            const none = rate(m.empty, m.searches)
                                            return (
                                                <tr key={m.code}>
                                                    <th scope="row"><span className="ap-name">{m.name}</span><span className="ap-sub">{m.country === 'NG' ? 'Nigeria' : 'Portugal'}</span></th>
                                                    <td className="r" data-label="Searches">{num.format(m.searches)} <Delta cur={m.searches} prev={m.searches_prev} better="none" /></td>
                                                    <td className={`r ${m.live === 0 ? 'is-bad' : ''}`} data-label="Live">{m.live}</td>
                                                    <td className={`r ${none == null ? '' : none >= 50 ? 'is-bad' : none >= 20 ? 'is-warn' : ''}`} data-label="Found nothing">{none == null ? 'No searches' : `${Math.round(none)}%`}</td>
                                                </tr>
                                            )
                                        })}
                                    </tbody>
                                </table>
                            )}
                        </Card>
                    </div>

                    <div className="ap-row ap-row--three">
                        <Card id="ap-h-value" title="Booked value" meta="Bookings made, not cancelled">
                            {data.bookings.value.length === 0 ? <p className="ap-empty">No priced bookings yet.</p> : (
                                <dl className="ap-facts">
                                    {data.bookings.value.map((v) => (
                                        <div key={v.currency}>
                                            <dt>{v.currency === 'NGN' ? 'Nigeria, naira' : v.currency === 'EUR' ? 'Portugal, euros' : v.currency}</dt>
                                            <dd><b>{money(v.cur, v.currency)}</b><Delta cur={Number(v.cur)} prev={Number(v.prev)} /></dd>
                                        </div>
                                    ))}
                                </dl>
                            )}
                        </Card>

                        <Card id="ap-h-stops" title="Contact kept in the chat" meta="Sends the chat held back">
                            {data.stops.cur === 0 && data.stops.prev === 0 ? (
                                <p className="ap-clear is-quiet"><ShieldCheck size={18} aria-hidden="true" /><span>Nobody tried to send a number, email or handle.</span></p>
                            ) : (
                                <>
                                    <p className="ap-big ap-big--sm"><b>{num.format(data.stops.cur)}</b><Delta cur={data.stops.cur} prev={data.stops.prev} better="down" /><span className="ap-from">on {num.format(data.stops.bookings)} {data.stops.bookings === 1 ? 'booking' : 'bookings'}</span></p>
                                    <ul className="ap-kinds">
                                        {[['phone', Phone, 'Numbers'], ['email', Mail, 'Emails'], ['handle', AtSign, 'Handles'], ['link', Link2, 'Links']].map(([k, Icon, label]) => (
                                            <li key={k}><Icon size={14} aria-hidden="true" /><span>{label}</span><b>{num.format(data.stops.by_kind[k] || 0)}</b></li>
                                        ))}
                                    </ul>
                                    <p className="ap-note"><MessageSquareWarning size={13} aria-hidden="true" />{num.format(data.stops.by_side.client)} from clients, {num.format(data.stops.by_side.business)} from businesses. We keep the kind, never the words.</p>
                                </>
                            )}
                        </Card>

                        <Card id="ap-h-platform" title="Businesses and people" meta={where}>
                            <dl className="ap-facts">
                                <div><dt>Live businesses</dt><dd><b>{num.format(data.platform.live)}</b>{data.platform.went_live > 0 && <span className="ap-delta is-good">+{data.platform.went_live} went live</span>}</dd></div>
                                <div><dt>Setting up</dt><dd><b>{num.format(data.platform.setup)}</b>{data.platform.paused > 0 && <span className="ap-sub">{data.platform.paused} paused</span>}</dd></div>
                                <div><dt>New people</dt><dd><b>{num.format(data.platform.people)}</b><Delta cur={data.platform.people} prev={data.platform.people_prev} /></dd></div>
                                <div><dt>Phones with notifications</dt><dd><b>{num.format(data.platform.push_phones)}</b></dd></div>
                            </dl>
                        </Card>
                    </div>
                </div>
            )}
        </div>
    )
}

export default OverviewTab
