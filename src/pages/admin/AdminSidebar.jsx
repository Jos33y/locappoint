// AdminSidebar (adminfix4): three calm groups on one grid, and you at the foot. Every row is 36 px on
// every screen; a short screen scrolls instead of squeezing, and the section you are in is kept in
// view. The archive is not here: it is in the command menu. The account row opens a small menu with
// the email, the site and Sign out. On phones and tablets the whole sidebar is a drawer.
import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Ellipsis, LogOut, X } from 'lucide-react'
import LogoIcon from '../../components/LogoIcon'
import { ADMIN_GROUPS } from './adminNav'

const initialsOf = (name, email) => {
    const words = String(name || '').trim().split(/\s+/).filter(Boolean)
    if (words.length) return ((words[0][0] || '') + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase()
    const parts = String(email || '').split('@')[0].split(/[._-]+/).filter(Boolean)
    return ((parts[0]?.[0] || 'A') + (parts[1]?.[0] || '')).toUpperCase()
}

// The account: who you are, and a menu above it with your email, the site and Sign out.
const Account = ({ name, email, onLogout }) => {
    const [open, setOpen] = useState(false)
    const box = useRef(null)
    const btn = useRef(null)
    useEffect(() => {
        if (!open) return undefined
        const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false) }
        const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); btn.current?.focus() } }
        document.addEventListener('pointerdown', away)
        document.addEventListener('keydown', esc, true)
        setTimeout(() => box.current?.querySelector('[role="menuitem"]')?.focus(), 0)
        return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc, true) }
    }, [open])
    const move = (e) => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
        e.preventDefault()
        const items = [...box.current.querySelectorAll('[role="menuitem"]')]
        const i = items.indexOf(document.activeElement)
        items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
    }
    // A name reads whole; an email, if there is no name, breaks only after the @.
    const shown = name || (email ? <>{email.split('@')[0]}@<wbr />{email.split('@').slice(1).join('@')}</> : 'Staff')
    return (
        <div className="admin-sidebar__foot" ref={box}>
            <button type="button" ref={btn} className="admin-sidebar__me" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
                <span className="admin-sidebar__avatar" aria-hidden="true">{initialsOf(name, email)}</span>
                <span className="admin-sidebar__name">{shown}</span>
                <Ellipsis size={16} className="admin-sidebar__more" aria-hidden="true" />
            </button>
            {open && (
                <div className="admin-sidebar__menu" role="menu" aria-label="Account" onKeyDown={move}>
                    <p className="admin-sidebar__menu-who">
                        <span>Signed in as staff</span>
                        {email && <span className="admin-sidebar__menu-email">{email.split('@')[0]}@<wbr />{email.split('@').slice(1).join('@')}</span>}
                    </p>
                    <a href="/" role="menuitem" className="admin-sidebar__menu-item"><ArrowUpRight size={16} aria-hidden="true" />Open locappoint.com</a>
                    <button type="button" role="menuitem" className="admin-sidebar__menu-item is-out" onClick={onLogout}><LogOut size={16} aria-hidden="true" />Sign out</button>
                </div>
            )}
        </div>
    )
}

const AdminSidebar = ({ activeSection, setActiveSection, counts = {}, adminEmail = '', adminName = '', onClose, onLogout }) => {
    // The section you are in stays in view when the list is taller than the screen.
    const body = useRef(null)
    useEffect(() => {
        body.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' })
    }, [activeSection])
    // A soft edge only on a side the list continues past, so a scrolling list says so.
    const [edges, setEdges] = useState('')
    useEffect(() => {
        const el = body.current
        if (!el) return undefined
        const look = () => {
            const up = el.scrollTop > 2
            const down = el.scrollHeight - el.scrollTop - el.clientHeight > 2
            setEdges(`${up ? ' is-up' : ''}${down ? ' is-down' : ''}`)
        }
        look()
        el.addEventListener('scroll', look, { passive: true })
        window.addEventListener('resize', look)
        return () => { el.removeEventListener('scroll', look); window.removeEventListener('resize', look) }
    }, [])

    const goTo = (section) => {
        setActiveSection(section)
        if (onClose) onClose()
    }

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

            <nav className={`admin-sidebar__body${edges}`} aria-label="Sections" ref={body}>
                {ADMIN_GROUPS.filter((g) => !g.hidden).map((group) => (
                    <div className="admin-sidebar__group" key={group.label || 'main'}>
                        {group.label && <p className="admin-sidebar__group-label">{group.label}</p>}
                        <ul className="admin-sidebar__nav">
                            {group.items.map(({ key, label, icon: Icon, count }) => {
                                const n = count ? Number(counts[count]) || 0 : 0
                                const on = activeSection === key
                                return (
                                    <li key={key}>
                                        <button type="button" className={`admin-sidebar__item${on ? ' is-on' : ''}`} aria-current={on ? 'page' : undefined} onClick={() => goTo(key)}>
                                            <Icon size={16} className="admin-sidebar__icon" aria-hidden="true" />
                                            <span className="admin-sidebar__label">{label}</span>
                                            {n > 0 && <span className="admin-sidebar__count" aria-label={`${n} waiting`}>{n}</span>}
                                        </button>
                                    </li>
                                )
                            })}
                        </ul>
                    </div>
                ))}
            </nav>

            <Account name={adminName} email={adminEmail} onLogout={onLogout} />
        </aside>
    )
}

export default AdminSidebar
