// AdminCommand (admin1): Ctrl K or / opens it. Type to find a section, arrows to move, Enter to go.
// Each section shows its shortcut (G then a letter) and what is waiting there.
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, CornerDownLeft, LogOut, Search } from 'lucide-react'
import { ADMIN_ITEMS } from './adminNav'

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

    const items = useMemo(() => {
        const query = q.trim().toLowerCase()
        return [...ADMIN_ITEMS, ...EXTRA].filter((i) => matches(i, query))
    }, [q])

    useEffect(() => {
        if (!open) return undefined
        backTo.current = document.activeElement
        setQ('')
        setAt(Math.max(0, ADMIN_ITEMS.findIndex((i) => i.key === activeSection)))
        const t = setTimeout(() => inputRef.current?.focus(), 0)
        return () => {
            clearTimeout(t)
            if (backTo.current && typeof backTo.current.focus === 'function') backTo.current.focus()
        }
    }, [open, activeSection])

    useEffect(() => { setAt((n) => Math.min(n, Math.max(0, items.length - 1))) }, [items.length])

    useEffect(() => {
        listRef.current?.querySelector(`[data-i="${at}"]`)?.scrollIntoView({ block: 'nearest' })
    }, [at])

    if (!open) return null

    const choose = (item) => {
        if (!item) return
        onClose()
        if (item.href) window.open(item.href, '_blank', 'noopener,noreferrer')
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
                        placeholder="Jump to a section"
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
                    {items.length === 0 && <li className="admin-cmd__none" role="presentation">Nothing called that. Try bookings, photos or errors.</li>}
                    {items.map((item, i) => {
                        const group = item.href || item.action ? 'More' : (item.group || 'Main')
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
