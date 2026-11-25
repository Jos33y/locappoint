// AdminSidebar (admin1): the sections in their groups, with what is waiting beside each, and who is
// signed in. On phones and tablets it is a drawer; the page opens and closes it.
import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, LogOut, X } from 'lucide-react'
import LogoIcon from '../../components/LogoIcon'
import { ADMIN_GROUPS } from './adminNav'

const initials = (email) => {
    const name = String(email || '').split('@')[0].split(/[._-]+/).filter(Boolean)
    return ((name[0]?.[0] || 'A') + (name[1]?.[0] || '')).toUpperCase()
}

const AdminSidebar = ({ activeSection, setActiveSection, counts = {}, adminEmail = '', onClose, onLogout }) => {
    // On short screens the list scrolls; a fade at the foot says there is more below.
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

            <nav className={`admin-sidebar__body${more ? ' is-more' : ''}`} aria-label="Sections" ref={body}>
                {ADMIN_GROUPS.map((group) => (
                    <div className="admin-sidebar__group" key={group.label || 'main'}>
                        {group.label && <p className="admin-sidebar__group-label">{group.label}</p>}
                        <ul className="admin-sidebar__nav">
                            {group.items.map(({ key, label, icon: Icon, count, letter }) => {
                                const n = count ? Number(counts[count]) || 0 : 0
                                const on = activeSection === key
                                return (
                                    <li key={key}>
                                        <button
                                            type="button"
                                            className={`admin-sidebar__item${on ? ' is-on' : ''}`}
                                            aria-current={on ? 'page' : undefined}
                                            onClick={() => goTo(key)}
                                            title={letter ? `${label}  (G then ${letter})` : label}
                                        >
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

            <div className="admin-sidebar__foot">
                <div className="admin-sidebar__me">
                    <span className="admin-sidebar__avatar" aria-hidden="true">{initials(adminEmail)}</span>
                    <span className="admin-sidebar__who">
                        <span className="admin-sidebar__role">Signed in as staff</span>
                        <span className="admin-sidebar__email">{adminEmail ? <>{adminEmail.split('@')[0]}@<wbr />{adminEmail.split('@').slice(1).join('@')}</> : 'Staff account'}</span>
                    </span>
                    <button type="button" className="admin-sidebar__out" onClick={onLogout} aria-label="Sign out" title="Sign out">
                        <LogOut size={16} aria-hidden="true" />
                    </button>
                </div>
                <a href="/" className="admin-sidebar__site">
                    <span>Open locappoint.com</span>
                    <ArrowUpRight size={14} aria-hidden="true" />
                </a>
            </div>
        </aside>
    )
}

export default AdminSidebar
