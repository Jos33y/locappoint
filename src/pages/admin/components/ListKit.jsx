// ListKit (admin3): the parts Bookings and Businesses share. Filters and the open item in the address,
// a filter chip with its own small menu, the side panel (beside the list from 1200 px, over it from
// 1024, a page of its own below), J and K to move, Enter to open, Escape to close.
import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, Copy, Check, X } from 'lucide-react'
import { PopAbove } from '../../../components/ui'

// The address holds the view: ?bstatus=pending&booking=... A link opens the same thing.
export const useAddress = (keys) => {
    const read = useCallback(() => {
        const q = new URLSearchParams(window.location.search)
        return Object.fromEntries(keys.map((k) => [k, q.get(k) || '']))
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [keys.join(',')])
    const [values, setValues] = useState(read)
    const set = useCallback((patch) => {
        setValues((prev) => {
            const next = { ...prev, ...patch }
            const q = new URLSearchParams(window.location.search)
            Object.entries(next).forEach(([k, v]) => { if (v === '' || v == null) q.delete(k); else q.set(k, String(v)) })
            const s = q.toString()
            window.history.replaceState(window.history.state, '', `${window.location.pathname}${s ? `?${s}` : ''}${window.location.hash}`)
            return next
        })
    }, [])
    // The command menu opens an item by changing the address and saying so.
    useEffect(() => {
        const again = () => setValues(read())
        window.addEventListener('admin:address', again)
        return () => window.removeEventListener('admin:address', again)
    }, [read])
    return [values, set]
}

export const useMedia = (q) => {
    const get = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(q).matches : true)
    const [on, setOn] = useState(get)
    useEffect(() => {
        if (!window.matchMedia) return undefined
        const m = window.matchMedia(q)
        const f = () => setOn(m.matches)
        m.addEventListener?.('change', f)
        return () => m.removeEventListener?.('change', f)
    }, [q])
    return on
}

const typing = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))

// J and K move, Enter opens, Escape closes. Ignored while typing or while the command menu is open.
export const useListKeys = ({ rows, at, setAt, onOpen, onClose, open }) => {
    useEffect(() => {
        const onKey = (e) => {
            if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || document.querySelector('.admin-cmd') || document.querySelector('.al-menu')) return
            if (e.key === 'Escape' && open) { e.preventDefault(); onClose(); return }
            const k = e.key.toLowerCase()
            if ((k === 'j' || k === 'k') && rows.length) {
                e.preventDefault()
                const i = rows.findIndex((r) => r.id === at)
                const next = rows[i < 0 ? 0 : k === 'j' ? Math.min(rows.length - 1, i + 1) : Math.max(0, i - 1)]
                setAt(next.id)
                if (open) onOpen(next.id)
                document.querySelector(`[data-row="${next.id}"]`)?.focus({ preventScroll: false })
            } else if (e.key === 'Enter' && at && !open && e.target === document.body) {
                e.preventDefault()
                onOpen(at)
            }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [rows, at, setAt, onOpen, onClose, open])
}

// A filter: "+ Country" until chosen, then "Country: Nigeria" with a way to clear it.
export const FilterChip = ({ label, value, options, onChange }) => {
    const [open, setOpen] = useState(false)
    const box = useRef(null)
    const chosen = options.find(([v]) => String(v) === String(value))
    useEffect(() => {
        if (!open) return undefined
        const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false) }
        const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); box.current?.querySelector('button')?.focus() } }
        document.addEventListener('pointerdown', away)
        document.addEventListener('keydown', esc, true)
        setTimeout(() => box.current?.querySelector('[role="menuitemradio"][aria-checked="true"], [role="menuitemradio"]')?.focus(), 0)
        return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc, true) }
    }, [open])
    const move = (e) => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
        e.preventDefault()
        const items = [...box.current.querySelectorAll('[role="menuitemradio"]')]
        const i = items.indexOf(document.activeElement)
        items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
    }
    return (
        <span className={`al-chip${chosen ? ' is-set' : ''}`} ref={box}>
            <button type="button" className="al-chip__btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
                {chosen ? <><span className="al-chip__k">{label}</span>{chosen[1]}</> : <>+ {label}</>}
                {chosen && <ChevronDown size={12} aria-hidden="true" />}
            </button>
            {chosen && <button type="button" className="al-chip__x" aria-label={`Clear ${label.toLowerCase()}`} onClick={() => onChange('')}><X size={12} aria-hidden="true" /></button>}
            {open && (
                <span className="al-menu" role="menu" aria-label={label} onKeyDown={move}>
                    {options.map(([v, text]) => (
                        <button key={String(v)} type="button" role="menuitemradio" aria-checked={String(v) === String(value)} className="al-menu__item" onClick={() => { onChange(v); setOpen(false) }}>
                            <span>{text}</span>{String(v) === String(value) && <Check size={14} aria-hidden="true" />}
                        </button>
                    ))}
                </span>
            )}
        </span>
    )
}

// Pills with counts, for the one filter you change most.
export const Pills = ({ label, value, options, counts = {}, onChange }) => (
    <div className="al-pills" role="group" aria-label={label}>
        {options.map(([v, text]) => (
            <button key={v || 'all'} type="button" aria-pressed={value === v} className={value === v ? 'is-on' : ''} onClick={() => onChange(v)}>
                {text}{counts[v || 'all'] != null && <span className="al-pills__n">{Number(counts[v || 'all']).toLocaleString('en-GB')}</span>}
            </button>
        ))}
    </div>
)

export const Dot = ({ tone = 'quiet', children }) => <span className={`al-dot is-${tone}`}><i aria-hidden="true" />{children}</span>

// Copy a phone or an email, and say so for a moment.
export const CopyButton = ({ value, label }) => {
    const [done, setDone] = useState(false)
    if (!value) return null
    return (
        <button
            type="button"
            className="al-copy"
            aria-label={done ? 'Copied' : `Copy ${label}`}
            onClick={async () => { try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1500) } catch { /* the text stays selectable */ } }}
        >
            {done ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
        </button>
    )
}

// adminfix1: an icon button. The label shows on hover and focus, and is the button's name for
// screen readers. Use it for frequent, undoable actions; keep words on rare ones with consequences.
export const IconButton = ({ icon: Icon, label, onClick, href, tone = '', tip = 'above', disabled = false, size = 15, ...rest }) => {
    const cls = `al-ib${tone ? ` is-${tone}` : ''}`
    const inner = <Icon size={size} aria-hidden="true" />
    return href ? (
        <a className={cls} href={href} target="_blank" rel="noopener noreferrer" aria-label={label} data-tip={label} data-tip-pos={tip} {...rest}>{inner}</a>
    ) : (
        <button type="button" className={cls} onClick={onClick} disabled={disabled} aria-label={label} data-tip={label} data-tip-pos={tip} {...rest}>{inner}</button>
    )
}

// The side panel. A raised header band holds who or what this is and one grouped set of controls
// (previous, next, close) with a marker for where you are in the list; the body scrolls under it.
// Focus goes in when it opens and back to the row when it closes.
// adminalert1: alert pops up just above the foot's buttons (the ones pressed), like Sheet's alert.
export const Panel = ({ label, onClose, onPrev, onNext, pos, head, children, foot, back, alert = null, onAlertClose = null }) => {
    const ref = useRef(null)
    const from = useRef(null)
    useEffect(() => {
        from.current = document.activeElement
        // adminalert1: a panel that opens late (a slow load) never takes focus from an open dialog, such
        // as the command menu someone is already typing into.
        if (!document.activeElement?.closest?.('[role="dialog"]')) ref.current?.focus({ preventScroll: true })
        return () => { if (from.current && document.contains(from.current)) from.current.focus({ preventScroll: true }) }
    }, [])
    return (
        <aside className="al-panel" aria-label={label} tabIndex={-1} ref={ref}>
            <header className="al-panel__band">
                <button type="button" className="al-panel__back" onClick={onClose}>{back}</button>
                <div className="al-panel__title">{head}</div>
                <div className="al-panel__ctl">
                    {/* adminfix5: where you are in the list, said in numbers. */}
                    {pos && pos.n > 1 && <span className="al-pos">{(pos.i + 1).toLocaleString('en-GB')} of {pos.n.toLocaleString('en-GB')}</span>}
                    <span className="al-ctl" role="group" aria-label="Move through the list">
                        <IconButton icon={ChevronUp} label="Previous (K)" onClick={onPrev} disabled={!onPrev} tip="below" />
                        <IconButton icon={ChevronDown} label="Next (J)" onClick={onNext} disabled={!onNext} tip="below" />
                        <span className="al-ctl__line" aria-hidden="true" />
                        <IconButton icon={X} label="Close (Esc)" onClick={onClose} tip="below" />
                    </span>
                </div>
            </header>
            <div className="al-panel__body">{children}</div>
            {foot ? (
                <PopAbove alert={alert} onClose={onAlertClose} className="al-panel__pop">
                    <div className="al-panel__foot">{foot}</div>
                </PopAbove>
            ) : alert?.title ? <PopAbove alert={alert} onClose={onAlertClose} className="al-panel__pop is-bare" /> : null}
        </aside>
    )
}

// Small counts change in steps, not percentages: 1 to 2 is not "+100%".
export const change = (cur, prev) => {
    const c = Number(cur) || 0
    const p = Number(prev) || 0
    if (!p && !c) return null
    if (!p && c >= 10) return ['New', 'is-good']
    if (Math.max(c, p) < 10) return c === p ? ['Same as before', ''] : [`was ${p}`, c > p ? 'is-good' : 'is-bad']
    const pct = Math.round(((c - p) / p) * 100)
    if (!pct) return ['Same', '']
    return [`${pct > 0 ? '+' : '\u2212'}${Math.abs(pct)}%`, pct > 0 ? 'is-good' : 'is-bad']
}

export const Pager = ({ page, pages, total, size, count, onPage }) => (
    <div className="al-pager">
        <span>{total ? `${(page * size + 1).toLocaleString('en-GB')} to ${(page * size + count).toLocaleString('en-GB')} of ${Number(total).toLocaleString('en-GB')}` : 'None'}</span>
        {pages > 1 && (
            <span className="al-pager__btns">
                <button type="button" className="ui-btn ui-btn--dense ui-btn--secondary" disabled={page === 0} onClick={() => onPage(page - 1)}>Previous</button>
                <button type="button" className="ui-btn ui-btn--dense ui-btn--secondary" disabled={page + 1 >= pages} onClick={() => onPage(page + 1)}>Next</button>
            </span>
        )}
    </div>
)

// Skeleton rows in the shape of the table.
export const SkeletonRows = ({ cols, rows = 8 }) => (
    <tbody aria-hidden="true">
        {Array.from({ length: rows }, (_, i) => (
            <tr key={i} className="al-skel-row">{Array.from({ length: cols }, (__, j) => <td key={j}><span className="al-skel" style={{ width: `${j === 0 ? 70 : 40 + ((i + j) % 4) * 12}%` }} /></td>)}</tr>
        ))}
    </tbody>
)

export const span = (min) => {
    const m = Math.max(0, Math.round(Number(min) || 0))
    if (m < 60) return `${m} min`
    if (m < 24 * 60) return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 60)} h`
    const d = Math.floor(m / 1440)
    const h = Math.floor((m % 1440) / 60)
    return `${d} ${d === 1 ? 'day' : 'days'}${h ? ` ${h} h` : ''}`
}
// "Today", "3 days ago" or "4 Oct 2026", to sit inside a sentence: "seen 3 days ago", "on 4 Oct 2026".
export const inWords = (said) => (/^\d{1,2} [A-Z][a-z]+/.test(String(said || '')) ? `on ${said}` : String(said || '').replace(/^[A-Z]/, (c) => c.toLowerCase()))
export const since = (iso) => (iso ? span((Date.now() - new Date(iso).getTime()) / 60000) : '')
export const stamp = (iso, timeZone) => (iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', ...(timeZone ? { timeZone } : {}) }) : '')
export const lastIn = (iso) => {
    if (!iso) return 'Never'
    const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)
    const clock = new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    if (d <= 0 && new Date(iso).toDateString() === new Date().toDateString()) return `Today ${clock}`
    if (d <= 1) return 'Yesterday'
    if (d < 31) return `${d} days ago`
    return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

// A CSV of everything the filters match, fetched page by page, staff only.
export const downloadCsv = (name, header, rows) => {
    const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const text = [header.map(cell).join(','), ...rows.map((r) => r.map(cell).join(','))].join('\n')
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
}
