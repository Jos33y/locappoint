// Calls and chat (admin4): how the call rooms and the booking chat are used, for one period and one
// country against the period before. Counts only: no message, nothing said, no client named. Staff
// see a chat only when the person who reported it shares it, and every read is logged; the count of
// those is here too.
import { useCallback, useEffect, useState } from 'react'
import {
    AlertTriangle, AtSign, Gift, Link2, Mail, MessageSquareWarning, MessagesSquare, Phone, PhoneMissed, RotateCw, ShieldCheck,
    UserRoundX, Users, Video,
} from 'lucide-react'
import PulseChart from '../components/PulseChart'
import { span } from '../components/ListKit'
import { Card, Delta, Seg } from './OverviewTab'
import { loadCallsChat } from '../../../services/admin'
import '../../../styles/admin/pulse.css'
import '../../../styles/admin/calls-chat.css'

const PERIODS = [[1, '24 hours'], [7, '7 days'], [30, '30 days'], [90, '90 days']]
const COUNTRIES = [['', 'Both'], ['NG', 'Nigeria'], ['PT', 'Portugal']]
const num = new Intl.NumberFormat('en-GB')
const pct = (a, b) => (b ? Math.round((a / b) * 100) : null)

// The same period and country as the Overview, read from and kept in the address.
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

// A share as a bar with its words: "3 of 4, 75%".
const Share = ({ part, whole, label, tone = 'good' }) => {
    const p = pct(part, whole)
    return (
        <div className="cc-share">
            <span className="cc-share__bar"><i className={`is-${tone}`} style={{ width: `${p || 0}%` }} /></span>
            <span className="cc-share__text">{whole ? <><b>{num.format(part)}</b> of {num.format(whole)} {label}, {p}%</> : `No ${label} yet`}</span>
        </div>
    )
}

const Skeleton = () => (
    <div className="ap-grid" aria-hidden="true">
        <div className="ap-row ap-row--top"><div className="ap-card ap-skel" style={{ height: 340 }} /><div className="ap-card ap-skel" style={{ height: 340 }} /></div>
        <div className="ap-row ap-row--three">{[0, 1, 2].map((i) => <div key={i} className="ap-card ap-skel" style={{ height: 200 }} />)}</div>
    </div>
)

const CallsChatTab = ({ onGo }) => {
    const [view, setView] = useState(readView)
    const [data, setData] = useState(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')

    const load = useCallback(async (v) => {
        setBusy(true)
        setError('')
        try {
            setData(await loadCallsChat({ days: v.days, country: v.country || null }))
        } catch (err) {
            console.error('Calls and chat failed:', err)
            setError('We could not load calls and chat. If admin4.sql has not been run yet, run it, then try again.')
        } finally {
            setBusy(false)
        }
    }, [])
    useEffect(() => { load(view) }, [load, view])
    const change = (patch) => { const next = { ...view, ...patch }; writeView(next); setView(next) }
    const openBusiness = (id) => {
        const q = new URLSearchParams(window.location.search)
        q.set('business', id)
        window.history.replaceState(window.history.state, '', `${window.location.pathname}?${q}${window.location.hash}`)
        onGo?.('businesses')
    }

    const periodName = PERIODS.find(([d]) => d === view.days)[1]
    const where = view.country === 'NG' ? 'Nigeria' : view.country === 'PT' ? 'Portugal' : 'Nigeria and Portugal'
    const c = data?.calls || {}
    const t = data?.chat || {}
    const missed = (c.client_waited || 0) + (c.team_waited || 0) + (c.nobody || 0)
    const timezone = view.country === 'NG' ? 'Africa/Lagos' : 'Europe/Lisbon'

    return (
        <div className="ap cc" aria-busy={busy}>
            <header className="ap-head">
                <div className="ap-head__text">
                    <h2>Calls and chat</h2>
                    <p>{where}, demo business left out. Counts only: nothing anyone said is read here.</p>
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
                    <button type="button" className="ap-btn" onClick={() => load(view)}>Try again</button>
                </div>
            )}

            {!data && !error && <Skeleton />}

            {data && (
                <div className={`ap-grid${busy ? ' is-busy' : ''}`}>
                    <div className="ap-row ap-row--top">
                        <section className="ap-card ap-bookings" aria-labelledby="cc-h-calls">
                            <div className="ap-bookings__head">
                                <div>
                                    <h3 id="cc-h-calls">Calls held</h3>
                                    <p className="ap-big">
                                        <b>{num.format(c.held)}</b>
                                        <Delta cur={c.held} prev={c.held_prev} />
                                        <span className="ap-from">from {num.format(c.held_prev)}</span>
                                    </p>
                                </div>
                                <p className="ap-legend" aria-hidden="true">
                                    <span><i className="ap-key ap-key--cur" />This period</span>
                                    <span><i className="ap-key ap-key--prev" />Before</span>
                                </p>
                            </div>
                            <PulseChart series={c.series || []} hourly={data.days === 1} timezone={timezone} label="Calls held" />
                            <dl className="ap-sources">
                                <div><dt>With video</dt><dd><b>{num.format(c.video)}</b><span className="ap-sub">{c.held ? `${pct(c.video, c.held)}%` : ''}</span></dd></div>
                                <div><dt>Voice only</dt><dd><b>{num.format((c.held || 0) - (c.video || 0))}</b></dd></div>
                                <div><dt>Booked in a call room</dt><dd><b>{num.format(c.booked)}</b></dd></div>
                                <div><dt>Guests invited</dt><dd><b>{num.format(c.guests)}</b></dd></div>
                            </dl>
                        </section>

                        <Card id="cc-h-missed" title="Did not connect" meta={missed ? `${num.format(missed)} once the time was over` : null} className="cc-missed">
                            {missed === 0 ? (
                                <p className="ap-clear"><Video size={18} aria-hidden="true" /><span><b>Every call connected.</b> {c.held ? 'Both sides came in each time.' : 'No call was booked in this period.'}</span></p>
                            ) : (
                                <ul className="ap-list">
                                    {[
                                        ['client', UserRoundX, 'bad', 'The client waited', 'The business never came in', c.client_waited],
                                        ['team', PhoneMissed, 'warn', 'The business waited', 'The client never came in', c.team_waited],
                                        ['nobody', Users, 'quiet', 'Nobody came', 'Neither side came in', c.nobody],
                                    ].map(([key, Icon, tone, title, sub, n]) => (
                                        <li key={key}>
                                            <span className="ap-list__row">
                                                <span className={`ap-list__icon is-${tone}`}><Icon size={15} aria-hidden="true" /></span>
                                                <span className="ap-list__text"><span className="ap-list__title">{title}</span><span className="ap-list__sub">{sub}</span></span>
                                                <b className="ap-list__n">{num.format(n || 0)}</b>
                                                <span className="ap-list__go" />
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                            <p className="ap-note cc-pad">Before: {num.format(c.missed_prev || 0)}. A call counts here once its time is over; who waited is from who came into the room.</p>
                        </Card>
                    </div>

                    <div className="ap-row ap-row--three">
                        <Card id="cc-h-free" title="Free first calls" meta={<Delta cur={c.free} prev={c.free_prev} />}>
                            <p className="ap-big ap-big--sm"><Gift size={16} aria-hidden="true" className="cc-ico" /><b>{num.format(c.free)}</b><span className="ap-from">held, from {num.format(c.free_prev)}</span></p>
                            <Share part={c.free_booked} whole={c.free} label="booked something paid after" />
                            <p className="ap-note">The same client, at the same business, any paid booking made after the call.</p>
                        </Card>

                        <Card id="cc-h-chat" title="Chats" meta={<Delta cur={t.chats} prev={t.chats_prev} />}>
                            <p className="ap-big ap-big--sm"><MessagesSquare size={16} aria-hidden="true" className="cc-ico" /><b>{num.format(t.chats)}</b><span className="ap-from">with a message, from {num.format(t.chats_prev)}</span></p>
                            <dl className="ap-facts">
                                <div><dt>From clients</dt><dd><b>{num.format(t.from_client)}</b></dd></div>
                                <div><dt>From businesses</dt><dd><b>{num.format(t.from_business)}</b></dd></div>
                                <div><dt>Services suggested</dt><dd><b>{num.format(t.offers)}</b></dd></div>
                            </dl>
                        </Card>

                        <Card id="cc-h-answer" title="Businesses answering" meta={t.median_min != null ? <Delta cur={t.median_min} prev={t.median_prev} kind="time" better="down" /> : null}>
                            <p className="ap-big ap-big--sm"><b>{t.median_min == null ? 'None yet' : span(t.median_min)}</b><span className="ap-from">usual first answer{t.median_prev != null ? `, was ${span(t.median_prev)}` : ''}</span></p>
                            <Share part={t.answered} whole={t.asked} label="clients who wrote got an answer" tone={pct(t.answered, t.asked) < 80 ? 'warn' : 'good'} />
                            <p className="ap-note">{t.asked_prev ? `Before: ${num.format(t.answered_prev)} of ${num.format(t.asked_prev)}, ${pct(t.answered_prev, t.asked_prev)}%.` : 'Nobody wrote in the period before.'} Counted from the client's first message to the business's first answer.</p>
                        </Card>
                    </div>

                    <div className="ap-row ap-row--two">
                        <Card id="cc-h-stops" title="Contact kept in the booking" meta={<Delta cur={t.stops} prev={t.stops_prev} better="down" />}>
                            <p className="ap-big ap-big--sm cc-pad"><MessageSquareWarning size={16} aria-hidden="true" className="cc-ico" /><b>{num.format(t.stops)}</b><span className="ap-from">sends held back, from {num.format(t.stops_prev)}</span></p>
                            <ul className="ap-kinds cc-pad">
                                <li><Phone size={14} aria-hidden="true" />Phone numbers<b>{num.format(t.stops_by_kind?.phone || 0)}</b></li>
                                <li><Mail size={14} aria-hidden="true" />Emails<b>{num.format(t.stops_by_kind?.email || 0)}</b></li>
                                <li><AtSign size={14} aria-hidden="true" />Social handles<b>{num.format(t.stops_by_kind?.handle || 0)}</b></li>
                                <li><Link2 size={14} aria-hidden="true" />Links<b>{num.format(t.stops_by_kind?.link || 0)}</b></li>
                            </ul>
                            <p className="ap-note cc-pad">From clients {num.format(t.stops_by_side?.client || 0)}, from businesses {num.format(t.stops_by_side?.business || 0)}. The send was held back and the sender was told why; nothing was stored.</p>
                        </Card>

                        <Card id="cc-h-private" title="Privacy" className="cc-private">
                            <dl className="ap-facts cc-pad">
                                <div><dt>Chats shared with us in a report</dt><dd><b>{num.format(t.shared)}</b></dd></div>
                                <div><dt>Times staff read a shared chat</dt><dd><b>{num.format(t.reads)}</b></dd></div>
                            </dl>
                            <p className="ap-note cc-pad"><ShieldCheck size={14} aria-hidden="true" />Staff see a chat only when the person who reported it shares it, and every read is logged with who read it.</p>
                        </Card>
                    </div>

                    <section className="ap-card" aria-labelledby="cc-h-biz">
                        <header className="ap-card__head">
                            <h3 id="cc-h-biz">By business</h3>
                            <span className="ap-card__meta">{data.businesses.length ? 'Most activity first, open one for its page' : null}</span>
                        </header>
                        {data.businesses.length === 0 ? <p className="ap-empty">No calls or chats in this period.</p> : (
                            <div className="cc-table-wrap">
                                <table className="ap-table cc-table">
                                    <thead><tr><th scope="col">Business</th><th scope="col" className="r">Calls held</th><th scope="col" className="r">Did not connect</th><th scope="col" className="r">Chats</th><th scope="col">Answered</th><th scope="col" className="r">Usual answer</th><th scope="col" className="r">Held back</th></tr></thead>
                                    <tbody>
                                        {data.businesses.map((b) => (
                                            <tr key={b.id} tabIndex={0} onClick={() => openBusiness(b.id)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); openBusiness(b.id) } }}>
                                                <td data-label="Business"><span className="ap-name">{b.name}</span>{b.city && <span className="ap-sub">{b.city}</span>}</td>
                                                <td data-label="Calls held" className="r">{num.format(b.calls)}</td>
                                                <td data-label="Did not connect" className={`r${b.client_waited ? ' is-bad' : ''}`}>{num.format(b.missed)}{b.client_waited ? <span className="ap-sub">{b.client_waited} left waiting</span> : null}</td>
                                                <td data-label="Chats" className="r">{num.format(b.chats)}</td>
                                                <td data-label="Answered">{b.asked ? <Share part={b.answered} whole={b.asked} label="answered" tone={pct(b.answered, b.asked) < 80 ? 'warn' : 'good'} /> : <span className="ap-sub">Nobody wrote</span>}</td>
                                                <td data-label="Usual answer" className={`r${b.median_min > 120 ? ' is-warn' : ''}`}>{b.median_min == null ? 'None yet' : span(b.median_min)}</td>
                                                <td data-label="Held back" className={`r${b.stops > 2 ? ' is-warn' : ''}`}>{num.format(b.stops)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                </div>
            )}
        </div>
    )
}

export default CallsChatTab
