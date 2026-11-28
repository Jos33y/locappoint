// WhatsApp agent (adminfix2): the agent's inbox. Its numbers on top (who wrote, what was booked, what
// did not arrive, what it cost), then every conversation with what came of it, worst first in each
// colour: not delivered, left without an answer, booked, an owner's alerts, or talk. A conversation
// opens beside the list as the chat itself, with WhatsApp's own formatting drawn and its bookings
// pinned on top.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, CalendarCheck, MessageCircle, RotateCw, Search } from 'lucide-react'
import { loadAdminWaInbox, loadAdminWaThread } from '../../../services/whatsapp'
import { CopyButton, Dot, IconButton, Panel, Pager, Pills, useAddress, useListKeys, useMedia } from '../components/ListKit'
import '../../../styles/admin/lists.css'
import '../../../styles/admin/whatsapp.css'

const SIZE = 50
const KEYS = ['wq', 'wview', 'wa']
const VIEWS = [['', 'All'], ['booked', 'Booked'], ['failed', 'Not delivered'], ['unanswered', 'No answer'], ['owners', 'Owner alerts'], ['talk', 'Talk only']]
const OUTCOME = {
    booked: ['Booked', 'good'],
    failed: ['Not delivered', 'bad'],
    unanswered: ['No answer', 'warn'],
    owners: ['Owner alerts', 'info'],
    talk: ['Talk only', 'quiet'],
}
const STATUS = { pending: ['Waiting to confirm', 'warn'], confirmed: ['Confirmed', 'good'], cancelled: ['Cancelled', 'quiet'], completed: ['Done', 'info'], no_show: ['No-show', 'bad'] }
const KIND = { buttons: 'with buttons', list: 'with a list', interactive: 'tapped', button: 'tapped' }

const kindLabel = (kind) => (String(kind).startsWith('template:') ? `template, ${kind.slice(9)}` : KIND[kind] || '')
const failed = (kind) => kind === 'failed' || kind === 'undelivered'
const clock = (iso) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
const dayOf = (iso) => new Date(iso).toDateString()
const dayLabel = (iso) => {
    const d = new Date(iso)
    const today = new Date()
    const y = new Date(Date.now() - 86400000)
    if (d.toDateString() === today.toDateString()) return 'Today'
    if (d.toDateString() === y.toDateString()) return 'Yesterday'
    return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}
// In the list: the time today, the weekday this week, the date before that.
const when = (iso) => {
    if (!iso) return ''
    const d = new Date(iso)
    const days = (Date.now() - d.getTime()) / 86400000
    if (d.toDateString() === new Date().toDateString()) return clock(iso)
    if (days < 6) return d.toLocaleDateString('en-GB', { weekday: 'short' })
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}
const money = (n) => `€${Number(n || 0).toFixed(2)}`
const plus = (digits) => `+${digits}`

// A tapped reply carries its button id at the end, such as [yes:abcdef012345]; a failed send carries
// WhatsApp's reason on its last line, such as [WhatsApp 400 131026: undeliverable].
const TAG = /\s*\[[a-z_]+:[A-Za-z0-9_-]+\]\s*$/
const REASON = /\n?\[WhatsApp (\d+) (\d+): ([^\]]+)\]\s*$/
const tidy = (body) => String(body || '').replace(TAG, '').replace(REASON, '')

// WhatsApp's own marks, drawn: *bold*, _italic_, ~struck~, `code` and ```code```. Plain text in, React
// elements out; nothing is read as HTML.
const MARK = /(```[^`]+```|`[^`\n]+`|\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/g
const inline = (line, key) => line.split(MARK).filter(Boolean).map((part, i) => {
    const k = `${key}-${i}`
    if (part.startsWith('```') && part.endsWith('```') && part.length > 6) return <code key={k}>{part.slice(3, -3)}</code>
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) return <code key={k}>{part.slice(1, -1)}</code>
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) return <strong key={k}>{part.slice(1, -1)}</strong>
    if (part.startsWith('_') && part.endsWith('_') && part.length > 2) return <em key={k}>{part.slice(1, -1)}</em>
    if (part.startsWith('~') && part.endsWith('~') && part.length > 2) return <s key={k}>{part.slice(1, -1)}</s>
    return part
})
export const WaText = ({ body }) => {
    const lines = tidy(body).split('\n')
    return lines.map((line, i) => (
        <span key={i} className="wa-line">{line ? inline(line, i) : ' '}</span>
    ))
}
// The preview in the list: the marks taken off, one line.
const plain = (body) => tidy(body).replace(/```|[*_~`]/g, '').replace(/\s+/g, ' ').trim()

const initial = (r) => String(r.linked_name || r.profile_name || '?').trim()[0]?.toUpperCase() || '?'

// One conversation as a chat: its bookings pinned, then every message by day.
const Chat = ({ phone }) => {
    const [d, setD] = useState(null)
    const [error, setError] = useState('')
    useEffect(() => {
        let gone = false
        setD(null)
        setError('')
        loadAdminWaThread(phone)
            .then((x) => { if (!gone) setD(x) })
            .catch(() => { if (!gone) setError('We could not load this conversation.') })
        return () => { gone = true }
    }, [phone])
    if (error) return <p className="al-error" role="alert">{error}</p>
    if (!d) return <div className="al-panel__skel" aria-hidden="true"><span className="al-skel" style={{ width: '60%', height: 40 }} /><span className="al-skel" style={{ width: '70%', height: 40, alignSelf: 'flex-end' }} /><span className="al-skel" style={{ width: '50%', height: 40 }} /></div>
    return (
        <div className="wa-chat">
            {d.bookings.length > 0 && (
                <ul className="wa-books" aria-label="Booked from this conversation">
                    {d.bookings.map((b) => {
                        const [label, tone] = STATUS[b.status] || [b.status, 'quiet']
                        return (
                            <li key={b.id}>
                                <CalendarCheck size={16} aria-hidden="true" />
                                <span className="wa-books__main">
                                    <b>{b.business_name}</b>
                                    <span>{[b.service_name, b.date && new Date(`${b.date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }), b.time && String(b.time).slice(0, 5)].filter(Boolean).join(', ')}</span>
                                </span>
                                <span className="wa-books__side">
                                    <Dot tone={tone}>{label}</Dot>
                                    {b.payment_status === 'paid' && <span className="al-sub">Paid online</span>}
                                </span>
                            </li>
                        )
                    })}
                </ul>
            )}
            <ol className="wa-msgs">
                {d.messages.map((m, i) => {
                    const out = m.direction === 'out'
                    const bad = failed(m.kind)
                    const why = bad ? String(m.body || '').match(REASON) : null
                    const tapped = m.kind === 'interactive' || m.kind === 'button'
                    const kind = kindLabel(m.kind)
                    return (
                        <li key={i} className="wa-msgs__item">
                            {(i === 0 || dayOf(m.at) !== dayOf(d.messages[i - 1].at)) && <p className="wa-day"><span>{dayLabel(m.at)}</span></p>}
                            <div className={`wa-bubble${out ? ' is-out' : ' is-in'}${bad ? ' is-failed' : ''}${tapped ? ' is-tap' : ''}`}>
                                {tapped && <span className="wa-bubble__kind">Tapped</span>}
                                <p className="wa-bubble__text">{m.body ? <WaText body={m.body} /> : <span className="al-sub">No text</span>}</p>
                                {bad && <p className="wa-bubble__why">Not delivered{why ? `: ${why[3]}, error ${why[2]}` : ''}</p>}
                                <p className="wa-bubble__meta">{!tapped && kind ? `${kind}, ` : ''}{clock(m.at)}</p>
                            </div>
                        </li>
                    )
                })}
            </ol>
        </div>
    )
}

const WaPanel = ({ row, onClose, onPrev, onNext, pos, onBookings }) => {
    const [word, tone] = OUTCOME[row.outcome] || ['', 'quiet']
    const name = row.linked_name || row.profile_name || 'No name'
    return (
        <Panel label={name} onClose={onClose} onPrev={onPrev} onNext={onNext} pos={pos} back={<><ArrowLeft size={16} aria-hidden="true" />WhatsApp agent</>}
            head={(
                <span className="al-panel__who">
                    <span className={`wa-av is-${tone}`} aria-hidden="true">{initial(row)}</span>
                    <span>
                        <h2>{name}</h2>
                        <span className="wa-head__line">
                            <Dot tone={tone}>{word}</Dot>
                            <span className="al-ref">{plus(row.phone)}</span>
                            <CopyButton value={plus(row.phone)} label="number" />
                        </span>
                        {row.linked_name && <span className="al-sub">Owner on booking alerts, WhatsApp name {row.profile_name || 'not given'}</span>}
                    </span>
                </span>
            )}
            foot={(
                <>
                    <IconButton icon={MessageCircle} label="Open in WhatsApp" href={`https://wa.me/${row.phone}`} tone="go" />
                    {row.bookings > 0 && <IconButton icon={CalendarCheck} label="Their bookings" onClick={() => onBookings(row.phone)} />}
                    <span className="wa-foot__note">{row.messages} {row.messages === 1 ? 'message' : 'messages'}, kept 90 days</span>
                </>
            )}
        >
            <Chat phone={row.phone} />
        </Panel>
    )
}

const WhatsAppTab = ({ onGo }) => {
    const [view, setView] = useAddress(KEYS)
    const [query, setQuery] = useState(view.wq)
    const [page, setPage] = useState(0)
    const [data, setData] = useState(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [at, setAt] = useState(view.wa || null)
    const beside = useMedia('(min-width: 1200px)')

    useEffect(() => { const t = setTimeout(() => { if (query.trim() !== view.wq) { setView({ wq: query.trim() }); setPage(0) } }, 300); return () => clearTimeout(t) }, [query, view.wq, setView])

    const load = useCallback(async () => {
        setBusy(true)
        setError('')
        try {
            setData(await loadAdminWaInbox({ search: view.wq, view: view.wview, offset: page * SIZE, limit: SIZE }))
        } catch (err) {
            console.error('WhatsApp inbox failed:', err)
            setError('We could not load the conversations. If adminfix2.sql has not been run yet, run it, then try again.')
        } finally {
            setBusy(false)
        }
    }, [view.wq, view.wview, page])
    useEffect(() => { load() }, [load])

    const rows = useMemo(() => (data?.rows || []).map((r) => ({ ...r, id: r.phone })), [data])
    const openRow = useCallback((id) => { setAt(id); setView({ wa: id }) }, [setView])
    const close = useCallback(() => setView({ wa: '' }), [setView])
    useListKeys({ rows, at, setAt, onOpen: openRow, onClose: close, open: Boolean(view.wa) })
    const i = rows.findIndex((r) => r.id === view.wa)
    const toBookings = (phone) => {
        const q = new URLSearchParams(window.location.search)
        q.set('bq', phone.slice(-9))
        q.delete('booking')
        q.delete('wa')
        window.history.replaceState(window.history.state, '', `${window.location.pathname}?${q}${window.location.hash}`)
        onGo?.('bookings')
    }

    const n = data?.numbers || {}
    const counts = data?.counts || {}
    const rate = n.people_30d ? Math.round((n.booked_people_30d / n.people_30d) * 100) : null
    const capLeft = n.cap_eur ? Math.max(0, Math.min(100, (Number(n.today_eur || 0) / Number(n.cap_eur)) * 100)) : 0
    const open = Boolean(view.wa) && i >= 0
    return (
        <div className={`al al--chat${open ? ' has-panel' : ''}${open && beside ? ' is-beside' : ''}`}>
            <div className="al-main">
                <header className="al-head">
                    <div>
                        <h2>WhatsApp agent</h2>
                        <p className="wa-state">
                            {data ? (
                                <>
                                    <Dot tone={n.agent_on ? 'good' : 'bad'}>{n.agent_on ? 'Agent on' : 'Agent off'}</Dot>
                                    <span>{n.live ? 'Live number' : 'Test number'}</span>
                                    <span>Conversations kept 90 days</span>
                                </>
                            ) : 'Every conversation with the agent and the owners it alerts'}
                        </p>
                    </div>
                    <div className="al-head__tools">
                        <IconButton icon={RotateCw} label="Refresh" onClick={load} disabled={busy} />
                    </div>
                </header>

                {data && (
                    <div className="wa-kpis">
                        <div><span>People who wrote, 7 days</span><b>{n.people_7d}</b><em>{n.people_30d} in 30 days</em></div>
                        <div><span>Booked on WhatsApp, 30 days</span><b>{n.booked_30d}</b><em>{rate == null ? 'Nobody wrote yet' : `${rate}% of people who wrote`}</em></div>
                        <div className={n.failed_7d ? 'is-bad' : ''}><span>Not delivered, 7 days</span><b>{n.failed_7d}</b><em>{n.failed_7d ? 'Open Not delivered to see why' : 'Every message arrived'}</em></div>
                        <div>
                            <span>Agent cost, 30 days</span><b>{money(n.cost_30d)}</b>
                            <em>{n.calls_30d} replies. Today {money(n.today_eur)} of the {money(n.cap_eur)} cap</em>
                            <span className="wa-cap" role="img" aria-label={`Today ${Math.round(capLeft)}% of the daily cap used`}><i style={{ width: `${capLeft}%` }} className={capLeft > 80 ? 'is-warn' : ''} /></span>
                        </div>
                    </div>
                )}

                <Pills label="Show" value={view.wview} options={VIEWS} counts={counts} onChange={(v) => { setView({ wview: v }); setPage(0) }} />
                <div className="al-bar">
                    <label className="al-search">
                        <Search size={14} aria-hidden="true" />
                        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Number or name" aria-label="Search conversations" />
                    </label>
                    {view.wq && <button type="button" className="ui-btn ui-btn--dense ui-btn--quiet" onClick={() => { setQuery(''); setView({ wq: '' }) }}>Clear</button>}
                </div>

                {error && <p className="al-error" role="alert">{error} <button type="button" className="ui-btn ui-btn--dense ui-btn--secondary" onClick={load}>Try again</button></p>}

                <div className={`al-card${busy && data ? ' is-busy' : ''}`}>
                    {!data && !error && <div className="wa-skel" aria-hidden="true">{[0, 1, 2, 3].map((k) => <span key={k} className="al-skel" style={{ height: 44 }} />)}</div>}
                    {rows.length > 0 && (
                        <ul className="wa-list" aria-label="Conversations">
                            {rows.map((r) => {
                                const [word, tone] = OUTCOME[r.outcome] || ['', 'quiet']
                                return (
                                    <li key={r.id}>
                                        <button type="button" data-row={r.id} aria-current={r.id === view.wa || undefined}
                                            className={`wa-row${r.id === view.wa ? ' is-open' : ''}${r.id === at ? ' is-at' : ''}`}
                                            onClick={() => openRow(r.id)} onFocus={() => setAt(r.id)}>
                                            <span className={`wa-av is-${tone}`} aria-hidden="true">{initial(r)}</span>
                                            <span className="wa-row__main">
                                                <span className="wa-row__top">
                                                    <b>{r.linked_name || r.profile_name || plus(r.phone)}</b>
                                                    <time dateTime={r.last_at}>{when(r.last_at)}</time>
                                                </span>
                                                <span className="wa-row__prev">
                                                    {r.last_direction === 'out' && <span className="wa-row__who">{failed(r.last_kind) ? 'Not sent: ' : 'Agent: '}</span>}
                                                    {plain(r.last_body) || 'No text'}
                                                </span>
                                                <span className="wa-row__foot">
                                                    <Dot tone={tone}>{word}</Dot>
                                                    {r.bookings > 1 && <span className="al-sub">{r.bookings} bookings</span>}
                                                    <span className="al-sub">{r.messages} {r.messages === 1 ? 'message' : 'messages'}</span>
                                                </span>
                                            </span>
                                        </button>
                                    </li>
                                )
                            })}
                        </ul>
                    )}
                    {data && rows.length === 0 && !error && <p className="al-empty">{view.wq || view.wview ? 'No conversations match.' : 'No conversations yet. They show here as soon as someone writes to the number.'}</p>}
                    {data && <Pager page={page} pages={Math.max(1, Math.ceil((data.total || 0) / SIZE))} total={data.total} size={SIZE} count={rows.length} onPage={setPage} />}
                </div>
                <p className="al-keys"><kbd className="admin-kbd">J</kbd> <kbd className="admin-kbd">K</kbd> move, <kbd className="admin-kbd">Enter</kbd> open, <kbd className="admin-kbd">Esc</kbd> close. The view and the open conversation are in the address.</p>
            </div>
            {open && (
                <WaPanel
                    key={view.wa}
                    row={rows[i]}
                    onClose={close}
                    onPrev={i > 0 ? () => openRow(rows[i - 1].id) : null}
                    onNext={i < rows.length - 1 ? () => openRow(rows[i + 1].id) : null}
                    pos={{ i: page * SIZE + i, n: data?.total || rows.length }}
                    onBookings={toBookings}
                />
            )}
        </div>
    )
}

export default WhatsAppTab
