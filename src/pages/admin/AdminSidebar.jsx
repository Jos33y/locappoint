// AdminSidebar (adminfix3): the sections used every day at the top, in groups that fold away and stay
// as they were left; App errors and the archive at the foot, the archive folded. A folded group keeps
// its waiting count on its label and still shows the section you are in. The account is one line with
// two quiet buttons. On phones and tablets it is a drawer; the page opens and closes it.
import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, ChevronRight, LogOut, X } from 'lucide-react'
import LogoIcon from '../../components/LogoIcon'
import { ADMIN_GROUPS } from './adminNav'

const FOLDS = 'locappoint.admin.folds'

// joseey.john@locappoint.com reads as Joseey John.
const nameOf = (email) => String(email || '').split('@')[0].split(/[._-]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')
const initials = (email) => {
    const name = String(email || '').split('@')[0].split(/[._-]+/).filter(Boolean)
    return ((name[0]?.[0] || 'A') + (name[1]?.[0] || '')).toUpperCase()
}

const readFolds = () => {
    const start = Object.fromEntries(ADMIN_GROUPS.filter((g) => g.fold).map((g) => [g.label, Boolean(g.closed)]))
    try { return { ...start, ...JSON.parse(localStorage.getItem(FOLDS) || '{}') } } catch { return start }
}

const Item = ({ item, on, n, onGo }) => {
    const { label, icon: Icon, letter } = item
    return (
        <li>
            <button type="button" className={`admin-sidebar__item${on ? ' is-on' : ''}`} aria-current={on ? 'page' : undefined} onClick={onGo}>
                <Icon size={16} className="admin-sidebar__icon" aria-hidden="true" />
                <span className="admin-sidebar__label">{label}</span>
                {n > 0
                    ? <span className="admin-sidebar__count" aria-label={`${n} waiting`}>{n}</span>
                    : letter && <kbd className="admin-sidebar__key" aria-hidden="true">G {letter}</kbd>}
            </button>
        </li>
    )
}

const Group = ({ group, open, onFold, activeSection, counts, goTo }) => {
    const id = `admin-group-${String(group.label || 'main').toLowerCase()}`
    const waiting = group.items.reduce((s, i) => s + (i.count ? Number(counts[i.count]) || 0 : 0), 0)
    // Folded, a group still shows the section you are in.
    const shown = open ? group.items : group.items.filter((i) => i.key === activeSection)
    return (
        <div className={`admin-sidebar__group${group.fold ? ' is-fold' : ''}${open ? '' : ' is-folded'}`}>
            {group.label && (group.fold ? (
                <button type="button" className="admin-sidebar__group-label" aria-expanded={open} aria-controls={id} onClick={onFold}>
                    {group.icon && <group.icon size={16} className="admin-sidebar__icon" aria-hidden="true" />}
                    <span>{group.label}</span>
                    {!open && waiting > 0 && <span className="admin-sidebar__count is-quiet" aria-label={`${waiting} waiting`}>{waiting}</span>}
                    <ChevronRight size={14} className="admin-sidebar__chev" aria-hidden="true" />
                </button>
            ) : <p className="admin-sidebar__group-label">{group.label}</p>)}
            {shown.length > 0 && (
                <ul className="admin-sidebar__nav" id={id}>
                    {shown.map((item) => (
                        <Item key={item.key} item={item} on={activeSection === item.key} n={item.count ? Number(counts[item.count]) || 0 : 0} onGo={() => goTo(item.key)} />
                    ))}
                </ul>
            )}
        </div>
    )
}

const AdminSidebar = ({ activeSection, setActiveSection, counts = {}, adminEmail = '', onClose, onLogout }) => {
    const [folds, setFolds] = useState(readFolds)
    const fold = (label) => setFolds((f) => {
        const next = { ...f, [label]: !f[label] }
        try { localStorage.setItem(FOLDS, JSON.stringify(next)) } catch { /* kept for this visit only */ }
        return next
    })

    // If a screen is short enough that the list must scroll, a fade at its foot says there is more.
    const body = useRef(null)
    const [more, setMore] = useState(false)
    useEffect(() => {
        const el = body.current
        if (!el) return undefined
        const look = () => setMore(el.scrollHeight - el.scrollTop - el.clientHeight > 4)
        look()
        el.addEventListener('scroll', look, { passive: true })
        window.addEventListener('resize', look)
        return () => { el.removeEventListener('scroll', look); window.removeEventListener('resize', look) }
    }, [folds])

    const goTo = (section) => {
        setActiveSection(section)
        if (onClose) onClose()
    }
    const group = (g) => (
        <Group key={g.label || 'main'} group={g} open={!g.fold || !folds[g.label]} onFold={() => fold(g.label)} activeSection={activeSection} counts={counts} goTo={goTo} />
    )
    const name = nameOf(adminEmail)

    return (
        <aside className="admin-sidebar" aria-label="Admin">
            <div className="admin-sidebar__head">
                <a href="/" className="admin-sidebar__logo" aria-label="LocAppoint home">
                    <LogoIcon size={20} alt="" />
                    <span>Loc<span className="admin-sidebar__logo-b">Appoint</span></span>
                </a>
                <span className="admin-sidebar__tag">Admin</span>
                <button type="button" className="admin-sidebar__close" onClick={onClose} aria-label="Close menu">
                    <X size={18} aria-hidden="true" />
                </button>
            </div>

            <nav className="admin-sidebar__nav-wrap" aria-label="Sections">
                <div className={`admin-sidebar__body${more ? ' is-more' : ''}`} ref={body}>
                    {ADMIN_GROUPS.filter((g) => !g.foot).map(group)}
                </div>
                <div className="admin-sidebar__low">
                    {ADMIN_GROUPS.filter((g) => g.foot).map(group)}
                </div>
            </nav>

            <div className="admin-sidebar__foot">
                <span className="admin-sidebar__avatar" aria-hidden="true">{initials(adminEmail)}</span>
                <span className="admin-sidebar__who" title={adminEmail || undefined}>
                    <span className="admin-sidebar__name">{name || 'Staff'}</span>
                    <span className="admin-sidebar__role">Staff</span>
                </span>
                <a href="/" className="admin-sidebar__act" aria-label="Open locappoint.com" data-tip="Open locappoint.com" data-tip-pos="above">
                    <ArrowUpRight size={16} aria-hidden="true" />
                </a>
                <button type="button" className="admin-sidebar__act is-out" onClick={onLogout} aria-label="Sign out" data-tip="Sign out" data-tip-pos="above">
                    <LogOut size={16} aria-hidden="true" />
                </button>
            </div>
        </aside>
    )
}

export default AdminSidebar
