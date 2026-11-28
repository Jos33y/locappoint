// Traffic (traffic1): visits to the public site, counted without cookies, for one period and one
// visitor country against the period before. Where visits come from, which pages they land on, and
// whether a visit reached a business page and booked, so a page (a blog post, a city page) is judged
// by the bookings it brings. Staff, bots and private screens are not counted.
import { useCallback, useEffect, useState } from 'react'
import {
    AlertTriangle, AtSign, Bot, Globe2, Link2, MessageCircle, MousePointerClick, QrCode, RotateCw, Search, Smartphone,
} from 'lucide-react'
import PulseChart from '../components/PulseChart'
import CountryDisplay from '../components/CountryDisplay'
import { Pills } from '../components/ListKit'
import { Card, Delta, Seg, Share } from './OverviewTab'
import { loadTraffic } from '../../../services/admin'
import '../../../styles/admin/pulse.css'
import '../../../styles/admin/calls-chat.css'
import '../../../styles/admin/traffic.css'

const PERIODS = [[7, '7 days'], [30, '30 days'], [90, '90 days']]
const COUNTRIES = [['', 'All'], ['PT', 'Portugal'], ['NG', 'Nigeria']]
const num = new Intl.NumberFormat('en-GB')

// Sources as people think of them. Each kind keeps its sites, so the panel can say which.
const KINDS = [
    ['search', 'Search engines', Search, ['google', 'bing', 'duckduckgo', 'yahoo', 'ecosia']],
    ['ai', 'AI assistants', Bot, ['chatgpt', 'perplexity', 'claude', 'gemini', 'copilot']],
    ['whatsapp', 'WhatsApp', MessageCircle, ['whatsapp']],
    ['social', 'Social', AtSign, ['instagram', 'facebook', 'tiktok', 'x', 'linkedin', 'youtube']],
    ['email', 'Email and QR', QrCode, ['email', 'qr']],
    ['direct', 'Typed or saved', MousePointerClick, ['direct', 'app']],
    ['other', 'Other sites', Link2, ['other']],
]
const SITE = { google: 'Google', bing: 'Bing', duckduckgo: 'DuckDuckGo', yahoo: 'Yahoo', ecosia: 'Ecosia', chatgpt: 'ChatGPT', perplexity: 'Perplexity', claude: 'Claude', gemini: 'Gemini', copilot: 'Copilot', whatsapp: 'WhatsApp', instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', x: 'X', linkedin: 'LinkedIn', youtube: 'YouTube', email: 'Email', qr: 'QR code', direct: 'Typed or saved', app: 'From the app', other: 'Other sites' }
const SECTION = { home: 'Home', business: 'Business pages', explore: 'Explore', businesses: 'Explore (old address)', for_business: 'For business', pricing: 'Pricing', places: 'City pages', help: 'Help', blog: 'Blog', guides: 'Guides', app: 'App download', auth: 'Sign up and sign in', legal: 'Legal', contact: 'Contact', other: 'Other' }

const readView = () => {
    const q = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search)
    const days = Number(q.get('tdays'))
    const country = q.get('tcountry')
    return { days: [7, 30, 90].includes(days) ? days : 30, country: ['NG', 'PT'].includes(country) ? country : '', list: ['landing', 'sections'].includes(q.get('tlist')) ? q.get('tlist') : '' }
}
const writeView = ({ days, country, list }) => {
    const q = new URLSearchParams(window.location.search)
    if (days === 30) q.delete('tdays'); else q.set('tdays', String(days))
    if (!country) q.delete('tcountry'); else q.set('tcountry', country)
    if (!list) q.delete('tlist'); else q.set('tlist', list)
    const s = q.toString()
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${s ? `?${s}` : ''}${window.location.hash}`)
}

const Skeleton = () => (
    <div className="ap-grid" aria-hidden="true">
        <div className="ap-row ap-row--top"><div className="ap-card ap-skel" style={{ height: 340 }} /><div className="ap-card ap-skel" style={{ height: 340 }} /></div>
        <div className="ap-row ap-row--three">{[0, 1, 2].map((i) => <div key={i} className="ap-card ap-skel" style={{ height: 220 }} />)}</div>
    </div>
)

// A row of a short ranked list: what, a bar against the largest, and the figure.
const Ranked = ({ rows }) => {
    const most = Math.max(1, ...rows.map((r) => r.n))
    return (
        <ul className="tr-ranked">
            {rows.map((r) => (
                <li key={r.key}>
                    <span className="tr-ranked__what">{r.icon && <r.icon size={14} aria-hidden="true" />}<span>{r.label}{r.sub && <span className="tr-ranked__sub">{r.sub}</span>}</span></span>
                    <span className="tr-ranked__bar" aria-hidden="true"><i style={{ width: `${Math.round((r.n / most) * 100)}%` }} /></span>
                    <b>{num.format(r.n)}</b>
                    <span className="tr-ranked__d">{r.delta}</span>
                </li>
            ))}
        </ul>
    )
}

const TrafficTab = () => {
    const [view, setView] = useState(readView)
    const [data, setData] = useState(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')

    const load = useCallback(async (v) => {
        setBusy(true)
        setError('')
        try {
            setData(await loadTraffic({ days: v.days, country: v.country || null }))
        } catch (err) {
            console.error('Traffic failed:', err)
            setError('We could not load traffic. If traffic1.sql has not been run yet, run it, then try again.')
        } finally {
            setBusy(false)
        }
    }, [])
    useEffect(() => { load(view) }, [load, view.days, view.country]) // eslint-disable-line react-hooks/exhaustive-deps
    const change = (patch) => { const next = { ...view, ...patch }; writeView(next); setView(next) }

    const periodName = PERIODS.find(([d]) => d === view.days)[1]
    const where = view.country === 'NG' ? 'Visitors in Nigeria' : view.country === 'PT' ? 'Visitors in Portugal' : 'Visitors from every country'
    const t = data?.totals || {}
    const sources = data?.sources || []
    const kinds = KINDS.map(([key, label, icon, sites]) => {
        const rows = sources.filter((s) => sites.includes(s.source))
        const sum = (k) => rows.reduce((a, r) => a + Number(r[k] || 0), 0)
        return { key, label, icon, n: sum('visits'), prev: sum('visits_prev'), booked: sum('booked'), sites: rows.filter((r) => r.visits).map((r) => SITE[r.source] || r.source) }
    }).filter((k) => k.n || k.prev)
    const ai = kinds.find((k) => k.key === 'ai')
    const groups = data?.groups || []
    const phones = data?.devices ? data.devices.mobile : 0
    const devices = data?.devices ? data.devices.mobile + data.devices.desktop : 0
    const perVisit = t.visits ? (t.views / t.visits).toFixed(1) : null
    const pages = data?.pages || []
    const landing = [...pages].filter((p) => p.visits).sort((a, b) => b.visits - a.visits || b.booked - a.booked)

    return (
        <div className="ap cc tr" aria-busy={busy}>
            <header className="ap-head">
                <div className="ap-head__text">
                    <h2>Traffic</h2>
                    <p>{where}. Counted without cookies; staff, bots and private screens are left out.</p>
                </div>
                <div className="ap-head__tools">
                    <Seg label="Period" value={view.days} options={PERIODS} onChange={(days) => change({ days })} />
                    <Seg label="Visitor country" value={view.country} options={COUNTRIES} onChange={(country) => change({ country })} />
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

            {data && (
                <div className={`ap-grid${busy ? ' is-busy' : ''}`}>
                    <div className="ap-row ap-row--top">
                        <section className="ap-card ap-bookings" aria-labelledby="tr-h-visits">
                            <div className="ap-bookings__head">
                                <div>
                                    <h3 id="tr-h-visits">Visits</h3>
                                    <p className="ap-big">
                                        <b>{num.format(t.visits)}</b>
                                        <Delta cur={t.visits} prev={t.visits_prev} />
                                        <span className="ap-from">from {num.format(t.visits_prev)}</span>
                                    </p>
                                </div>
                                <p className="ap-legend" aria-hidden="true">
                                    <span><i className="ap-key ap-key--cur" />This period</span>
                                    <span><i className="ap-key ap-key--prev" />Before</span>
                                </p>
                            </div>
                            <PulseChart series={data.series || []} label="Visits" />
                            <dl className="ap-sources">
                                <div><dt>Pages seen</dt><dd><b>{num.format(t.views)}</b><Delta cur={t.views} prev={t.views_prev} /></dd></div>
                                <div><dt>Pages a visit</dt><dd><b>{perVisit ?? 'None yet'}</b></dd></div>
                                <div><dt>Visitors, counted daily</dt><dd><b>{num.format(t.visitors)}</b><Delta cur={t.visitors} prev={t.visitors_prev} /></dd></div>
                                <div><dt>On a phone</dt><dd><b>{devices ? `${Math.round((phones / devices) * 100)}%` : 'None yet'}</b></dd></div>
                            </dl>
                        </section>

                        <Card id="tr-h-funnel" title="From visit to booking" meta={<Delta cur={t.booked} prev={t.booked_prev} />}>
                            <div className="tr-funnel">
                                <p className="ap-big ap-big--sm"><b>{num.format(t.booked)}</b><span className="ap-from">{t.booked === 1 ? 'booking' : 'bookings'} from visits, from {num.format(t.booked_prev)}</span></p>
                                <Share part={t.business} whole={t.visits} label="visits opened a business page" tone="info" />
                                <Share part={t.booked} whole={t.business} label="of those booked" />
                                <p className="ap-note">A visit counts once for each step, whatever page it came in on. Bookings made in the phone apps are not visits and are not here.</p>
                            </div>
                        </Card>
                    </div>

                    <div className="ap-row ap-row--three">
                        <Card id="tr-h-from" title="Where visits come from" meta={ai?.n ? `${num.format(ai.n)} from AI assistants` : null}>
                            {kinds.length === 0 ? <p className="ap-empty">No visits in this period.</p> : (
                                <Ranked rows={kinds.map((k) => ({ ...k, sub: ['search', 'ai', 'social', 'email'].includes(k.key) ? k.sites.join(', ') : '', delta: <Delta cur={k.n} prev={k.prev} /> }))} />
                            )}
                        </Card>

                        <Card id="tr-h-sections" title="Sections" meta="Pages seen">
                            {groups.length === 0 ? <p className="ap-empty">No pages seen in this period.</p> : (
                                <Ranked rows={groups.map((g) => ({ key: g.group, label: SECTION[g.group] || g.group, n: g.views, delta: <Delta cur={g.views} prev={g.views_prev} /> }))} />
                            )}
                        </Card>

                        <Card id="tr-h-countries" title="Countries" meta="Visits">
                            {(data.countries || []).length === 0 ? <p className="ap-empty">No visits in this period.</p> : (
                                <Ranked rows={data.countries.slice(0, 8).map((c) => ({ key: c.country || 'none', label: c.country ? <CountryDisplay code={c.country} /> : <span className="tr-quiet"><Globe2 size={14} aria-hidden="true" />Unknown</span>, n: c.visits, delta: <Delta cur={c.visits} prev={c.visits_prev} /> }))} />
                            )}
                        </Card>
                    </div>

                    <section className="ap-card" aria-labelledby="tr-h-pages">
                        <header className="ap-card__head tr-pages-head">
                            <h3 id="tr-h-pages">Pages</h3>
                            <Pills label="Show" value={view.list} options={[['', 'Most seen'], ['landing', 'Where visits start']]} onChange={(list) => change({ list })} />
                        </header>
                        {pages.length === 0 ? <p className="ap-empty">No pages seen in this period.</p> : (
                            <div className="cc-table-wrap">
                                <table className="ap-table tr-table">
                                    <thead><tr><th scope="col">Page</th><th scope="col" className="r">Seen</th><th scope="col" className="r">Visits started</th><th scope="col">Opened a business page</th><th scope="col" className="r">Booked</th></tr></thead>
                                    <tbody>
                                        {(view.list === 'landing' ? landing : pages).slice(0, 30).map((p) => (
                                            <tr key={p.path}>
                                                <td data-label="Page"><span className="ap-name tr-path">{p.path}</span><span className="ap-sub">{SECTION[p.group] || p.group}</span></td>
                                                <td data-label="Seen" className="r">{num.format(p.views)}<Delta cur={p.views} prev={p.views_prev} /></td>
                                                <td data-label="Visits started" className={`r${p.visits ? '' : ' is-quiet'}`}>{num.format(p.visits)}</td>
                                                <td data-label="Opened a business page">{p.visits ? <Share part={p.business} whole={p.visits} label="visits" tone="info" /> : <span className="ap-sub">No visits start here</span>}</td>
                                                <td data-label="Booked" className={`r${p.booked ? ' is-good' : ' is-quiet'}`}>{num.format(p.booked)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                        <p className="ap-note tr-pad"><Smartphone size={14} aria-hidden="true" />Each page shown is counted once in the visit that showed it. Visits, visitors and bookings are counted without cookies: a visit lasts as long as the tab is open, and visitors are counted day by day.</p>
                    </section>
                </div>
            )}
        </div>
    )
}

export default TrafficTab
