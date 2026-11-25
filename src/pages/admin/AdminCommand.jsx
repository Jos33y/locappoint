// AdminCommand (admin1): Ctrl K or / opens it. Type to find a section, arrows to move, Enter to go.
// Each section shows its shortcut (G then a letter) and what is waiting there.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, Building2, CalendarCheck, CornerDownLeft, LogOut, Search, UserRound } from 'lucide-react'
import { ADMIN_ITEMS } from './adminNav'
import { adminFind } from '../../services/admin'

// admin3: open one booking or business from anywhere. The address carries it; the list listens.
const openInAddress = (params) => {
    const q = new URLSearchParams(window.location.search)
    Object.entries(params).forEach(([k, v]) => q.set(k, v))
    window.history.replaceState(window.history.state, '', `${window.location.pathname}?${q}${window.location.hash}`)
    window.dispatchEvent(new Event('admin:address'))
}
const dayOf = (d) => (d ? new Date(`${String(d).slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : '')
const STAGE = { live: 'Live', setup: 'Setting up', paused: 'Paused' }

const EXTRA = [
    { key: 'site', label: 'Open locappoint.com', hint: 'The public site, in a new tab', icon: ArrowUpRight, href: '/' },
    { key: 'status', label: 'Open the status page', hint: 'status.locappoint.com, in a new tab', icon: ArrowUpRight, href: 'https://status.locappoint.com' },
    { key: 'logout', label: 'Sign out', hint: 'End this admin session', icon: LogOut, action: 'logout' },
]

const matches = (item, q) => {
    if (!q) return true
    const hay = `${item.label} ${item.hint || ''} ${item.group || ''}`.toLowerCase()
    return q.split(/\s+/).every((w) => hay.includes(w))
}

const AdminCommand = ({ open, onClose, onGo, onLogout, counts = {}, activeSection }) => {
    const [q, setQ] = useState('')
    const [at, setAt] = useState(0)
    const inputRef = useRef(null)
    const listRef = useRef(null)
    const backTo = useRef(null)

    const [found, setFound] = useState({ q: '', items: [], busy: false })
    useEffect(() => {
        const query = q.trim()
        if (query.length < 2) { setFound({ q: '', items: [], busy: false }); return undefined }
        setFound((f) => ({ ...f, busy: true }))
        let gone = false
        const t = setTimeout(() => {
            adminFind(query).then((r) => {
                if (gone) return
                const items = [
                    ...(r?.businesses || []).map((b) => ({ key: `biz-${b.id}`, kind: 'Businesses', label: b.name, hint: [b.city, STAGE[b.stage]].filter(Boolean).join(', '), icon: Building2, open: ['businesses', { business: b.id }] })),
                    ...(r?.bookings || []).map((b) => ({ key: `bk-${b.id}`, kind: 'Bookings', label: `${b.client || 'No name'}, ${b.business}`, hint: `${b.ref}, ${dayOf(b.date)} ${b.time}`, icon: CalendarCheck, open: ['bookings', { booking: b.id }] })),
                    ...(r?.people || []).map((u) => ({ key: `pp-${u.id}`, kind: 'People', label: u.name || u.email, hint: `${u.email}, their bookings`, icon: UserRound, open: ['bookings', { bq: u.email || u.name, booking: '' }] })),
                ]
                setFound({ q: query, items, busy: false })
            }).catch(() => { if (!gone) setFound({ q: query, items: [], busy: false }) })
        }, 200)
        return () => { gone = true; clearTimeout(t) }
    }, [q])

    const items = useMemo(() => {
        const query = q.trim().toLowerCase()
        return [...ADMIN_ITEMS, ...EXTRA].filter((i) => matches(i, query)).concat(found.items)
    }, [q, found.items])

    useEffect(() => {
        if (!open) return undefined
        backTo.current = document.activeElement
        setQ('')
        setAt(Math.max(0, ADMIN_ITEMS.findIndex((i) => i.key === activeSection)))
        return () => {
            if (backTo.current && typeof backTo.current.focus === 'function') backTo.current.focus()
        }
    }, [open, activeSection])

    // Focus before the next key lands, so the first letter typed is never lost.
    useLayoutEffect(() => { if (open) inputRef.current?.focus() }, [open])

    useEffect(() => { setAt((n) => Math.min(n, Math.max(0, items.length - 1))) }, [items.length])

    useEffect(() => {
        listRef.current?.querySelector(`[data-i="${at}"]`)?.scrollIntoView({ block: 'nearest' })
    }, [at])

    if (!open) return null

    const choose = (item) => {
        if (!item) return
        onClose()
        if (item.open) {
            const [section, params] = item.open
            const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== ''))
            const q2 = new URLSearchParams(window.location.search)
            Object.entries(params).forEach(([k, v]) => { if (v === '') q2.delete(k) })
            window.history.replaceState(window.history.state, '', `${window.location.pathname}?${q2}${window.location.hash}`)
            openInAddress(clean)
            onGo(section)
        } else if (item.href) window.open(item.href, '_blank', 'noopener,noreferrer')
        else if (item.action === 'logout') onLogout?.()
        else onGo(item.key)
    }

    const keyDown = (e) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); setAt((n) => (n + 1) % Math.max(1, items.length)) }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((n) => (n - 1 + items.length) % Math.max(1, items.length)) }
        else if (e.key === 'Home') { e.preventDefault(); setAt(0) }
        else if (e.key === 'End') { e.preventDefault(); setAt(Math.max(0, items.length - 1)) }
        else if (e.key === 'Enter') { e.preventDefault(); choose(items[at]) }
        else if (e.key === 'Escape') { e.preventDefault(); onClose() }
        else if (e.key === 'Tab') e.preventDefault()
    }

    let lastGroup
    return (
        <div className="admin-cmd" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
            <div className="admin-cmd__box" role="dialog" aria-modal="true" aria-label="Jump to a section">
                <div className="admin-cmd__field">
                    <Search size={16} aria-hidden="true" />
                    <input
                        ref={inputRef}
                        className="admin-cmd__input"
                        value={q}
                        onChange={(e) => { setQ(e.target.value); setAt(0) }}
                        onKeyDown={keyDown}
                        placeholder="Jump to a section, or find a booking, business or person"
                        role="combobox"
                        aria-expanded="true"
                        aria-controls="admin-cmd-list"
                        aria-activedescendant={items[at] ? `admin-cmd-${items[at].key}` : undefined}
                        aria-autocomplete="list"
                        autoComplete="off"
                        spellCheck="false"
                    />
                    <kbd className="admin-kbd">Esc</kbd>
                </div>
                <ul className="admin-cmd__list" id="admin-cmd-list" role="listbox" aria-label="Sections" ref={listRef}>
                    {items.length === 0 && !found.busy && <li className="admin-cmd__none" role="presentation">Nothing matches. Try a name, a phone number, an email or a reference.</li>}
                    {items.length === 0 && found.busy && <li className="admin-cmd__none" role="presentation">Looking</li>}
                    {items.map((item, i) => {
                        const group = item.kind || (item.href || item.action ? 'More' : (item.group || 'Main'))
                        const head = group !== lastGroup ? group : null
                        lastGroup = group
                        const Icon = item.icon
                        const n = item.count ? Number(counts[item.count]) || 0 : 0
                        return [
                            head && <li key={`h-${head}`} className="admin-cmd__group" role="presentation">{head}</li>,
                            <li
                                key={item.key}
                                id={`admin-cmd-${item.key}`}
                                data-i={i}
                                role="option"
                                aria-selected={i === at}
                                className={`admin-cmd__item${i === at ? ' is-at' : ''}`}
                                onMouseMove={() => { if (i !== at) setAt(i) }}
                                onClick={() => choose(item)}
                            >
                                <Icon size={16} className="admin-cmd__icon" aria-hidden="true" />
                                <span className="admin-cmd__text">
                                    <span className="admin-cmd__label">{item.label}</span>
                                    <span className="admin-cmd__hint">{item.hint}</span>
                                </span>
                                {n > 0 && <span className="admin-cmd__count">{n} waiting</span>}
                                {item.letter && <kbd className="admin-kbd admin-cmd__keys">G {item.letter}</kbd>}
                                {i === at && <CornerDownLeft size={14} className="admin-cmd__enter" aria-hidden="true" />}
                            </li>,
                        ]
                    })}
                </ul>
                <p className="admin-cmd__foot">
                    <span><kbd className="admin-kbd">Up</kbd> <kbd className="admin-kbd">Down</kbd> to move</span>
                    <span><kbd className="admin-kbd">Enter</kbd> to open</span>
                    <span>Anywhere: <kbd className="admin-kbd">G</kbd> then a letter</span>
                </p>
            </div>
        </div>
    )
}

export default AdminCommand
