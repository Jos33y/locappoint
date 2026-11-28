// Demand (adminfix5): where people want LocAppoint (doc 35), on the list and panel. Four figures on
// top, then four lists to act on: where nobody offers what was asked (a place opens its words and the
// waiting list), what was there but had no time, searches from countries we are not in, and who
// asked to be told.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Check, Copy, ExternalLink, RotateCw } from 'lucide-react'
import CountryDisplay from '../components/CountryDisplay'
import CityPattern from '../../../components/brand/CityPattern'
import { pickWorld } from '../../../components/brand/worlds'
import { PT_MUNICIPALITIES } from '../../../constants/locations'
import { ago, loadDemand, loadDemandPlace } from '../../../services/admin'
import { CopyButton, IconButton, Panel, Pills, SkeletonRows, useAddress, useListKeys, useMedia, inWords } from '../components/ListKit'
import '../../../styles/admin/lists.css'
import '../../../styles/admin/review.css'

const PERIODS = [['7', '7 days'], ['30', '30 days'], ['90', '90 days']]
const CHANNEL = { web: 'Website', app: 'App', whatsapp: 'WhatsApp' }
const CITY = { porto: 'Porto', lisbon: 'Lisbon', lagos: 'Lagos', ng: 'Nigeria', pt: 'Portugal' }
const KEYS = ['dview', 'ddays', 'place']
const cityName = (market) => CITY[market] || market || 'No city'
const placeName = (r) => (r.zone ? `${r.zone}, ${cityName(r.market)}` : cityName(r.market))
const placeKey = (r) => `${r.market}|${r.zone || ''}`
// A place wears its home region's world, else a stable pick by its name (doc 30).
const placeWorld = (r) => pickWorld({ id: `place|${r.zone || r.market}`, city: r.zone || cityName(r.market), market: r.market }, { municipalities: PT_MUNICIPALITIES })
const pct = (n, of) => (of ? Math.round((n / of) * 100) : 0)

// One place opened: every word asked there, the busiest day, and the people waiting to be told.
const PlacePanel = ({ row, days, onClose, onPrev, onNext, pos }) => {
    const [data, setData] = useState(null)
    const [copied, setCopied] = useState(false)
    useEffect(() => {
        let gone = false
        setData(null)
        loadDemandPlace({ market: row.market, zone: row.zone, days }).then((d) => { if (!gone) setData(d) }).catch(() => { if (!gone) setData({ queries: [], waiting: [], failed: true }) })
        return () => { gone = true }
    }, [row.market, row.zone, days])
    const contacts = (data?.waiting || []).map((w) => w.email || w.phone).filter(Boolean)
    const top = row.asked?.[0]?.query || data?.queries?.[0]?.query || ''
    const where = row.zone || cityName(row.market)
    const copy = async () => {
        try { await navigator.clipboard.writeText(contacts.join('\n')); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch { setCopied(false) }
    }
    const most = Math.max(1, ...(data?.queries || []).map((q) => q.times))
    return (
        <Panel label={placeName(row)} onClose={onClose} onPrev={onPrev} onNext={onNext} pos={pos} back={<><ArrowLeft size={16} aria-hidden="true" />Demand</>}
            head={(
                <span className="al-panel__who">
                    <span className="rv-tile is-big" aria-hidden="true"><CityPattern world={placeWorld(row)} centred size={14} /></span>
                    <span>
                        <h2>{placeName(row)}</h2>
                        <span className="al-sub">{`${row.searches} ${row.searches === 1 ? 'search' : 'searches'} found nobody, last ${days} days`}</span>
                    </span>
                </span>
            )}
            foot={(
                <>
                    <button type="button" className="ui-btn ui-btn--dense ui-btn--primary" onClick={copy} disabled={!contacts.length}>
                        {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}{copied ? 'Copied' : 'Copy the waiting list'}
                    </button>
                    <span className="rv-foot-gap" />
                    {top && <IconButton icon={ExternalLink} label={`Find ${top} in ${where} on Google Maps`} href={`https://www.google.com/maps/search/${encodeURIComponent(`${top} ${where}`)}`} />}
                </>
            )}
        >
            <div className="al-kpis">
                <div><span>Found nobody</span><b>{row.searches}</b></div>
                <div><span>Waiting</span><b>{row.waiting}</b><em>to be told</em></div>
                <div><span>Busiest day</span><b>{data ? (data.busiest || 'None yet') : ''}</b></div>
            </div>

            <section className="al-sec">
                <h3>What they typed</h3>
                {!data ? <span className="al-skel" style={{ width: '70%' }} /> : data.queries.length ? (
                    <ul className="rv-bars">
                        {data.queries.map((q) => (
                            <li key={q.query}><span>{q.query}</span><span className="rv-bar" aria-hidden="true"><i style={{ width: `${pct(q.times, most)}%` }} /></span><b>{q.times}</b></li>
                        ))}
                    </ul>
                ) : <p className="al-note">{data.failed ? 'The words did not load.' : 'No words kept.'}</p>}
            </section>

            <section className="al-sec">
                <h3>Waiting to be told, {contacts.length}</h3>
                {!data ? <span className="al-skel" style={{ width: '60%' }} /> : contacts.length ? (
                    <ul className="rv-rows">
                        {data.waiting.map((w, i) => (
                            <li key={i}>
                                <span><span className="al-name">{w.email || w.phone}</span>{w.query && <span className="al-sub">asked for {w.query}, {inWords(ago(w.created_at))}</span>}</span>
                                <CopyButton value={w.email || w.phone} label="contact" />
                            </li>
                        ))}
                    </ul>
                ) : <p className="al-note">Nobody asked to be told here yet.</p>}
                <p className="al-note">Tell them yourself for now, once a business there is live.</p>
            </section>
        </Panel>
    )
}

const DemandTab = () => {
    const [view, setView] = useAddress(KEYS)
    const days = Number(view.ddays) || 30
    const shown = view.dview || 'nobody'
    const [data, setData] = useState(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [at, setAt] = useState(view.place || null)
    const beside = useMedia('(min-width: 1200px)')

    const load = useCallback(async () => {
        setBusy(true)
        setError('')
        try {
            setData(await loadDemand(days))
        } catch (err) {
            console.error('Demand failed:', err)
            setError('We could not load demand. If demand.sql and demand2.sql have not been run, run them, then try again.')
        } finally {
            setBusy(false)
        }
    }, [days])
    useEffect(() => { load() }, [load])

    const places = useMemo(() => (data?.places || []).map((r) => ({ ...r, id: placeKey(r) })), [data])
    const openRow = useCallback((id) => { setAt(id); setView({ place: id }) }, [setView])
    const close = useCallback(() => setView({ place: '' }), [setView])
    useListKeys({ rows: shown === 'nobody' ? places : [], at, setAt, onOpen: openRow, onClose: close, open: Boolean(view.place) })
    const i = places.findIndex((r) => r.id === view.place)

    const noTime = data ? [
        ...(data.booked_out || []).map((r) => ({ ...r, why: 'Booked out for 3 weeks', tone: 'bad' })),
        ...(data.not_then_list || []).map((r) => ({ ...r, why: 'Free, but not when asked', tone: 'warn' })),
    ] : []
    const abroad = data?.abroad || []
    const wishes = data?.latest_wishes || []
    const abroadTotal = abroad.reduce((n, r) => n + r.searches, 0)
    const noTimeTotal = (data?.full ?? 0) + (data?.not_then ?? 0)
    const counts = { nobody: data?.misses, notime: noTimeTotal, abroad: abroadTotal, told: data ? (data.waiting ?? data.wishes) : null }
    const views = [['nobody', 'Nobody there'], ['notime', 'No time that fit'], ['abroad', 'From abroad'], ['told', 'Tell me when']]
    const mostPlace = Math.max(1, ...places.map((p) => p.searches))
    const mostAbroad = Math.max(1, ...abroad.map((r) => r.searches))
    const open = shown === 'nobody' && Boolean(view.place) && i >= 0
    const rowProps = (id) => ({
        'data-row': id, tabIndex: 0, 'aria-selected': id === view.place, className: `${id === view.place ? 'is-open' : ''}${id === at ? ' is-at' : ''}`,
        onClick: () => openRow(id), onKeyDown: (e) => { if (e.key === 'Enter') { e.preventDefault(); openRow(id) } }, onFocus: () => setAt(id),
    })

    return (
        <div className={`al${open ? ' has-panel' : ''}${open && beside ? ' is-beside' : ''}`}>
            <div className="al-main">
                <header className="al-head">
                    <div>
                        <h2>Demand</h2>
                        <p>{`What people asked for, last ${days} days`}</p>
                    </div>
                    <div className="al-head__tools">
                        <label className="al-sort"><span>Period</span>
                            <select value={String(days)} onChange={(e) => setView({ ddays: e.target.value === '30' ? '' : e.target.value, place: '' })}>{PERIODS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
                        </label>
                        <IconButton icon={RotateCw} label="Refresh" onClick={load} disabled={busy} />
                    </div>
                </header>

                <div className="al-kpis rv-kpis4">
                    <div><span>Searches</span><b>{data ? data.searches.toLocaleString('en-GB') : ''}</b><em>{data ? (data.by_channel || []).map((c) => `${CHANNEL[c.channel] || c.channel} ${c.searches}`).join(', ') || 'None yet' : ''}</em></div>
                    <div><span>Found something to book</span><b className="is-good">{data ? `${pct(data.found ?? 0, data.searches)}%` : ''}</b><em>{data ? `${data.found ?? 0} searches` : ''}</em></div>
                    <div><span>Found nobody</span><b className={data?.misses ? 'is-bad' : ''}>{data ? data.misses : ''}</b><em>{data ? `${pct(data.misses, data.searches)}% of searches` : ''}</em></div>
                    <div><span>Asked to be told</span><b>{data ? (data.waiting ?? data.wishes) : ''}</b><em>{data?.waiting_places ? `about ${data.waiting_places} ${data.waiting_places === 1 ? 'place' : 'places'}` : data ? 'nobody waiting' : ''}</em></div>
                </div>

                <Pills label="Show" value={shown} options={views} counts={counts} onChange={(v) => setView({ dview: v === 'nobody' ? '' : v, place: '' })} />

                {error && <p className="al-error" role="alert">{error} <button type="button" className="ui-btn ui-btn--dense ui-btn--secondary" onClick={load}>Try again</button></p>}

                <div className={`al-card${busy && data ? ' is-busy' : ''}`}>
                    {shown === 'nobody' && (
                        <table className="al-table al-table--dem">
                            <thead><tr><th scope="col">Place</th><th scope="col">Asked most</th><th scope="col">Found nobody</th><th scope="col" className="r">Waiting</th></tr></thead>
                            {!data && !error ? <SkeletonRows cols={4} rows={4} /> : (
                                <tbody>
                                    {places.map((r) => (
                                        <tr key={r.id} {...rowProps(r.id)}>
                                            <td data-label="Place"><span className="rv-place"><span className="rv-tile" aria-hidden="true"><CityPattern world={placeWorld(r)} centred size={10} /></span><span className="al-name">{placeName(r)}</span></span></td>
                                            <td data-label="Asked most">{r.asked?.[0]?.query || ''}</td>
                                            <td data-label="Found nobody"><span className="rv-barcell"><span className="rv-bar" aria-hidden="true"><i style={{ width: `${pct(r.searches, mostPlace)}%` }} /></span><b>{r.searches}</b></span></td>
                                            <td data-label="Waiting" className={`r al-nowrap${r.waiting ? '' : ' is-quiet'}`}>{r.waiting}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            )}
                        </table>
                    )}
                    {shown === 'notime' && (
                        <table className="al-table al-table--dem is-static">
                            <thead><tr><th scope="col">Asked for</th><th scope="col">Why not</th><th scope="col" className="r">Times</th></tr></thead>
                            <tbody>
                                {noTime.map((r) => (
                                    <tr key={`${r.why}${r.query}${r.market}`}>
                                        <td data-label="Asked for"><span className="al-name">{r.query}</span><span className="al-sub">{cityName(r.market)}</span></td>
                                        <td data-label="Why not"><span className={`al-dot is-${r.tone}`}><i aria-hidden="true" />{r.why}</span></td>
                                        <td data-label="Times" className="r al-nowrap">{r.times}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                    {shown === 'abroad' && (
                        <table className="al-table al-table--dem is-static">
                            <thead><tr><th scope="col">Country</th><th scope="col">Searching for</th><th scope="col">Searches</th></tr></thead>
                            <tbody>
                                {abroad.map((r) => (
                                    <tr key={r.country}>
                                        <td data-label="Country"><CountryDisplay code={r.country} /></td>
                                        <td data-label="Searching for">{r.top_market ? `Mostly ${cityName(r.top_market)}` : 'Anywhere'}</td>
                                        <td data-label="Searches"><span className="rv-barcell"><span className="rv-bar is-quiet" aria-hidden="true"><i style={{ width: `${pct(r.searches, mostAbroad)}%` }} /></span><b>{r.searches}</b></span></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                    {shown === 'told' && (
                        <table className="al-table al-table--dem is-static">
                            <thead><tr><th scope="col">Contact</th><th scope="col">Asked for</th><th scope="col">Where</th><th scope="col">From</th><th scope="col">When</th></tr></thead>
                            <tbody>
                                {wishes.map((w, n) => (
                                    <tr key={n}>
                                        <td data-label="Contact"><span className="al-contact"><span className="al-name">{w.email || w.phone}</span><CopyButton value={w.email || w.phone} label="contact" /></span></td>
                                        <td data-label="Asked for">{w.query || 'LocAppoint in their country'}</td>
                                        <td data-label="Where">{[CITY[w.market] || w.market, w.zone].filter(Boolean).join(', ') || (w.target_country ? <CountryDisplay code={w.target_country} /> : 'Anywhere')}</td>
                                        <td data-label="From">{w.origin_country ? <CountryDisplay code={w.origin_country} /> : <span className="al-sub">Unknown</span>}</td>
                                        <td data-label="When" className="al-nowrap">{ago(w.created_at)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                    {data && (
                        (shown === 'nobody' && !places.length && <p className="al-empty">Someone offered everything asked for in these days.</p>)
                        || (shown === 'notime' && !noTime.length && <p className="al-empty">Always someone free.</p>)
                        || (shown === 'abroad' && !abroad.length && <p className="al-empty">No searches from abroad yet.</p>)
                        || (shown === 'told' && !wishes.length && <p className="al-empty">Nobody has asked yet.</p>)
                    )}
                    {data && shown === 'notime' && noTime.length > 0 && <p className="al-pager">Booked out: more hours or more businesses there. Not when asked: tell them which hours people want.</p>}
                    {data && shown === 'told' && wishes.length > 0 && <p className="al-pager">The latest 50. Tell them yourself for now.</p>}
                </div>
                <p className="al-keys">Open a place for what was typed there and who is waiting. <kbd className="admin-kbd">J</kbd> <kbd className="admin-kbd">K</kbd> move, <kbd className="admin-kbd">Esc</kbd> close.</p>
            </div>
            {open && (
                <PlacePanel
                    key={view.place}
                    row={places[i]}
                    days={days}
                    onClose={close}
                    onPrev={i > 0 ? () => openRow(places[i - 1].id) : null}
                    onNext={i < places.length - 1 ? () => openRow(places[i + 1].id) : null}
                    pos={{ i, n: places.length }}
                />
            )}
        </div>
    )
}

export default DemandTab
