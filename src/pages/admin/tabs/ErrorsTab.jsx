// App errors (adminfix2): one row per problem, whatever release it came in, with how often it
// happened over the last two weeks, how many people it hit and when it was last seen. An error is
// resolved, not deleted; if it happens again it opens itself and says it came back. The panel reads
// the device and the stack for a person: browser and system in words, our own code picked out from
// the libraries, all of it wrapping instead of scrolling.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Bug, CheckCircle2, Copy, RotateCcw, RotateCw } from 'lucide-react'
import { loadAdminErrors, resolveError } from '../../../services/admin'
import { Dot, IconButton, Panel, Pills, SkeletonRows, lastIn, useAddress, useListKeys, useMedia } from '../components/ListKit'
import '../../../styles/admin/lists.css'
import '../../../styles/admin/errors.css'

const KEYS = ['eview', 'err']
const VIEWS = [['', 'Open'], ['resolved', 'Resolved']]
const day = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const shortDay = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

// adminfix5: a long error breaks after its punctuation (a colon, comma, slash, dot or hyphen), never
// inside a word, so "MethodName:simulateEvent" and "/assets/CountrySwitch-DkRS0wec.css" stay readable.
export const breakable = (text) => String(text || '').split(/(?<=[:,/.\-_?&=])/).map((part, i) => <span key={i}>{i > 0 && <wbr />}{part}</span>)

// A user agent in words: "Safari 17 on iPhone, iOS 17.5", "LocAppoint app on Android 14, SM-A546B".
export const device = (ua) => {
    const s = String(ua || '')
    if (!s) return 'Unknown device'
    const m = (re) => s.match(re)
    const ios = m(/(?:iPhone|CPU) OS (\d+)[_.](\d+)/)
    const android = m(/Android (\d+(?:\.\d+)?)(?:;\s*([^;)]+))?/)
    const model = android?.[2] && !/^(?:wv|K|Linux)$/i.test(android[2].trim()) ? android[2].trim() : ''
    const system = /iPhone/.test(s) ? `iPhone${ios ? `, iOS ${ios[1]}.${ios[2]}` : ''}`
        : /iPad/.test(s) ? `iPad${ios ? `, iPadOS ${ios[1]}.${ios[2]}` : ''}`
        : android ? `Android ${android[1]}${model ? `, ${model}` : ''}`
        : /Windows NT/.test(s) ? 'Windows'
        : /CrOS/.test(s) ? 'ChromeOS'
        : /Mac OS X/.test(s) ? 'Mac'
        : /Linux/.test(s) ? 'Linux' : 'an unknown system'
    const v = (re) => m(re)?.[1]
    const app = /;\s*wv\)/.test(s) || /LocAppoint/i.test(s)
    const browser = app ? 'LocAppoint app'
        : v(/Edg(?:A|iOS)?\/(\d+)/) ? `Edge ${v(/Edg(?:A|iOS)?\/(\d+)/)}`
        : v(/OPR\/(\d+)/) ? `Opera ${v(/OPR\/(\d+)/)}`
        : v(/SamsungBrowser\/(\d+)/) ? `Samsung Internet ${v(/SamsungBrowser\/(\d+)/)}`
        : v(/(?:Firefox|FxiOS)\/(\d+)/) ? `Firefox ${v(/(?:Firefox|FxiOS)\/(\d+)/)}`
        : v(/CriOS\/(\d+)/) ? `Chrome ${v(/CriOS\/(\d+)/)}`
        : v(/Chrome\/(\d+)/) ? `Chrome ${v(/Chrome\/(\d+)/)}`
        : v(/Version\/(\d+).*Safari/) ? `Safari ${v(/Version\/(\d+).*Safari/)}`
        : 'A browser'
    return `${browser} on ${system}`
}

// A stack as frames: the function, the file and line, and whether it is our code or a library's.
// Chrome writes "at fn (url:line:col)", Safari and Firefox "fn@url:line:col".
export const frames = (stack) => String(stack || '').split('\n').slice(1).map((line) => {
    const t = line.trim()
    if (!t) return null
    const chrome = t.match(/^at (?:(.+?) \()?(.+?):(\d+):(\d+)\)?$/)
    const other = t.match(/^(.*?)@(.+?):(\d+):(\d+)$/)
    const hit = chrome || other
    if (!hit) return { fn: t, file: '', line: '', ours: false }
    const url = hit[2]
    const file = url.split(/[?#]/)[0].split('/').pop() || url
    const lib = /node_modules|vendor|react-dom|chunk-|scheduler|^\[native/i.test(url)
    return { fn: hit[1] || 'anonymous', file, line: hit[3], ours: !lib }
}).filter(Boolean)

const firstOurs = (stack) => frames(stack).find((f) => f.ours && f.file)

// Two weeks as small bars, today on the right.
// polish1: the list's chart is drawn like the panel's: thin bars on one quiet base line, nothing on a
// day without errors, so the two read as the same chart at two sizes.
const Spark = ({ days = [], w = 98, h = 22, labels = false }) => {
    const max = Math.max(1, ...days)
    const bw = w / Math.max(1, days.length)
    // adminfix5: bars stay thin, centred in their day, however wide the chart is.
    const bar = Math.min(Math.max(1, bw - 2), labels ? 6 : 3)
    return (
        <span className={`er-spark${labels ? ' is-big' : ''}`}>
            <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Last 14 days: ${days.join(', ')}`}>
                <line x1="0" x2={w} y1={h - 0.5} y2={h - 0.5} className="er-spark__base" />
                {days.map((n, i) => {
                    const bh = n ? Math.max(2, (n / max) * (h - 2)) : 1
                    return <rect key={i} x={i * bw + (bw - bar) / 2} y={h - bh} width={bar} height={bh} rx="1" className={n ? (i === days.length - 1 ? 'is-today' : '') : 'is-zero'} />
                })}
            </svg>
            {labels && <span className="er-spark__ends"><span>14 days ago</span><span>Today</span></span>}
        </span>
    )
}

const stateOf = (r) => (r.resolved ? ['Resolved', 'good'] : r.came_back_at ? ['Came back', 'bad'] : ['Open', 'warn'])

const ErrorPanel = ({ row, onClose, onPrev, onNext, pos, onResolve, busy }) => {
    const [word, tone] = stateOf(row)
    const list = frames(row.stack)
    const [copied, setCopied] = useState(false)
    const copy = async () => { try { await navigator.clipboard.writeText(`${row.message}\n${row.stack || ''}`); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch { /* stays selectable */ } }
    const agents = (row.user_agents?.length ? row.user_agents : [row.user_agent]).filter(Boolean)
    const devices = [...new Set(agents.map(device))]
    return (
        <Panel label={row.message} onClose={onClose} onPrev={onPrev} onNext={onNext} pos={pos} back={<><ArrowLeft size={16} aria-hidden="true" />App errors</>}
            head={(
                <span className="al-panel__who">
                    <span>
                        <h2 className="er-title">{breakable(row.message)}</h2>
                        <Dot tone={tone}>{word}{row.resolved && row.resolved_at ? ` ${day(row.resolved_at)}` : row.came_back_at ? ` ${day(row.came_back_at)}, after it was resolved` : ''}</Dot>
                    </span>
                </span>
            )}
            foot={(
                <>
                    {row.resolved
                        ? <button type="button" className="ui-btn ui-btn--dense ui-btn--secondary" disabled={busy} onClick={() => onResolve(row, false)}><RotateCcw size={14} aria-hidden="true" />Open again</button>
                        : <button type="button" className="ui-btn ui-btn--dense ui-btn--primary" disabled={busy} onClick={() => onResolve(row, true)}><CheckCircle2 size={14} aria-hidden="true" />Resolve</button>}
                    <IconButton icon={Copy} label={copied ? 'Copied' : 'Copy the error and stack'} onClick={copy} />
                </>
            )}
        >
            <div className="al-kpis">
                <div><span>Times</span><b>{Number(row.times).toLocaleString('en-GB')}</b></div>
                <div><span>People</span><b>{Number(row.people).toLocaleString('en-GB')}</b><em>{row.signed_in ? 'some signed in' : 'none signed in'}</em></div>
                <div><span>Last seen</span><b>{shortDay(row.last_seen)}</b><em>{lastIn(row.last_seen)}</em></div>
            </div>

            <section className="al-sec">
                <h3>Last 14 days</h3>
                <Spark days={row.days} w={348} h={40} labels />
            </section>

            <section className="al-sec">
                <h3>Where</h3>
                <dl className="al-kv">
                    <dt>First seen</dt><dd>{day(row.first_seen)}</dd>
                    <dt>Pages</dt><dd>{(row.paths?.length ? row.paths : [row.path]).filter(Boolean).map((p) => <span key={p} className="er-path">{p}</span>)}</dd>
                    <dt>Devices</dt><dd>{devices.map((d) => <span key={d} className="er-dev">{d}</span>)}</dd>
                    <dt>Releases</dt><dd className="er-chips">{(row.releases?.length ? row.releases : [row.release]).filter(Boolean).map((r) => <span key={r} className="er-chip">{r}</span>)}</dd>
                    {row.app && row.app !== 'app' && <><dt>Part</dt><dd>{row.app}</dd></>}
                </dl>
            </section>

            <section className="al-sec">
                <h3>Stack</h3>
                {list.length === 0 ? <p className="al-note">No stack was sent with this error.</p> : (
                    <ol className="er-stack">
                        {list.map((f, i) => (
                            <li key={i} className={f.ours ? 'is-ours' : 'is-lib'}>
                                <span className="er-stack__fn">{f.fn}</span>
                                {f.file && <span className="er-stack__at">{f.file}{f.line ? `, line ${f.line}` : ''}</span>}
                            </li>
                        ))}
                    </ol>
                )}
                {list.some((f) => !f.ours) && <p className="al-note">Our own code is bright; library code is dimmed.</p>}
            </section>
        </Panel>
    )
}

const ErrorsTab = () => {
    const [view, setView] = useAddress(KEYS)
    const [data, setData] = useState(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [at, setAt] = useState(view.err || null)
    const beside = useMedia('(min-width: 1200px)')

    const load = useCallback(async () => {
        setBusy(true)
        setError('')
        try {
            setData(await loadAdminErrors(view.eview === 'resolved' ? 'resolved' : 'open'))
        } catch (err) {
            console.error('Errors failed:', err)
            setError('We could not load app errors. If adminfix2.sql has not been run yet, run it, then try again.')
        } finally {
            setBusy(false)
        }
    }, [view.eview])
    useEffect(() => { load() }, [load])

    const rows = useMemo(() => (data?.rows || []).map((r) => ({ ...r, id: r.key })), [data])
    const openRow = useCallback((id) => { setAt(id); setView({ err: id }) }, [setView])
    const close = useCallback(() => setView({ err: '' }), [setView])
    useListKeys({ rows, at, setAt, onOpen: openRow, onClose: close, open: Boolean(view.err) })
    const i = rows.findIndex((r) => r.id === view.err)

    const resolve = async (row, yes) => {
        setBusy(true)
        try {
            await resolveError(row.key, yes)
            // The resolved error leaves this view; the panel moves to the next one, if any.
            const next = rows[i + 1] || rows[i - 1]
            setView({ err: next ? next.id : '' })
            await load()
        } catch (err) {
            setError(err?.code === 'P0002' ? err.message : 'That did not save. Try again.')
            setBusy(false)
        }
    }

    const counts = data?.counts || {}
    const total = rows.reduce((s, r) => s + Number(r.times || 0), 0)
    const open = Boolean(view.err) && i >= 0
    return (
        <div className={`al${open ? ' has-panel' : ''}${open && beside ? ' is-beside' : ''}`}>
            <div className="al-main">
                <header className="al-head">
                    <div>
                        <h2>App errors</h2>
                        <p>{data ? `${counts.open || 0} open, ${counts.resolved || 0} resolved. Kept 60 days.` : 'What failed on people’s devices'}</p>
                    </div>
                    <div className="al-head__tools">
                        <IconButton icon={RotateCw} label="Refresh" onClick={load} disabled={busy} />
                    </div>
                </header>

                <Pills label="Show" value={view.eview} options={VIEWS} counts={{ all: counts.open, resolved: counts.resolved }} onChange={(v) => setView({ eview: v, err: '' })} />

                {error && <p className="al-error" role="alert">{error} <button type="button" className="ui-btn ui-btn--dense ui-btn--secondary" onClick={load}>Try again</button></p>}

                <div className={`al-card${busy && data ? ' is-busy' : ''}`}>
                    <table className="al-table al-table--err">
                        <thead><tr><th scope="col">Error</th><th scope="col">Last 14 days</th><th scope="col" className="r">Times</th><th scope="col" className="r">People</th><th scope="col">Last seen</th></tr></thead>
                        {!data && !error ? <SkeletonRows cols={5} rows={4} /> : (
                            <tbody>
                                {rows.map((r) => {
                                    const f = firstOurs(r.stack)
                                    return (
                                        <tr key={r.id} data-row={r.id} tabIndex={0} aria-selected={r.id === view.err} className={`${r.id === view.err ? 'is-open' : ''}${r.id === at ? ' is-at' : ''}`}
                                            onClick={() => openRow(r.id)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); openRow(r.id) } }} onFocus={() => setAt(r.id)}>
                                            <td data-label="Error">
                                                <span className="al-name er-msg">{breakable(r.message)}</span>
                                                <span className="al-sub">{[f ? `${f.fn} in ${f.file}` : null, r.path].filter(Boolean).join(', ')}</span>
                                                {r.came_back_at && !r.resolved && <span className="er-back">Came back {day(r.came_back_at)}</span>}
                                            </td>
                                            <td data-label="Last 14 days"><Spark days={r.days} /></td>
                                            <td data-label="Times" className="r al-nowrap">{Number(r.times).toLocaleString('en-GB')}</td>
                                            <td data-label="People" className="r al-nowrap">{Number(r.people).toLocaleString('en-GB')}</td>
                                            <td data-label="Last seen" className="al-nowrap">{lastIn(r.last_seen)}</td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        )}
                    </table>
                    {data && rows.length === 0 && !error && (
                        <div className="er-empty">
                            <Bug size={22} aria-hidden="true" />
                            <p>{view.eview === 'resolved' ? 'Nothing resolved in the last 60 days.' : 'No open errors. When the app fails on someone’s device, it shows here.'}</p>
                        </div>
                    )}
                    {data && rows.length > 0 && <div className="al-pager"><span>{rows.length} {rows.length === 1 ? 'error' : 'errors'}, {total.toLocaleString('en-GB')} times in all</span></div>}
                </div>
                <p className="al-keys">Resolve an error once it is fixed and shipped. If it happens again it opens itself. <kbd className="admin-kbd">J</kbd> <kbd className="admin-kbd">K</kbd> move, <kbd className="admin-kbd">Esc</kbd> close.</p>
            </div>
            {open && (
                <ErrorPanel
                    key={view.err}
                    row={rows[i]}
                    onClose={close}
                    onPrev={i > 0 ? () => openRow(rows[i - 1].id) : null}
                    onNext={i < rows.length - 1 ? () => openRow(rows[i + 1].id) : null}
                    pos={{ i, n: rows.length }}
                    onResolve={resolve}
                    busy={busy}
                />
            )}
        </div>
    )
}

export default ErrorsTab
