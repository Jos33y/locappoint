// AdminShell (admin1): the frame around every admin section. Sidebar (a drawer below 1024 px), top bar,
// the command menu, and the keyboard: Ctrl K or / opens the menu, G then a letter goes to a section.
import { useCallback, useEffect, useRef, useState } from 'react'
import AdminSidebar from './AdminSidebar'
import AdminTopbar from './AdminTopbar'
import AdminCommand from './AdminCommand'
import { ADMIN_LABELS, ARCHIVE_SECTIONS, BY_LETTER } from './adminNav'
import '../../styles/admin/admin.css'

const typing = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))

const AdminShell = ({ activeSection, setActiveSection, counts, adminEmail, adminName = '', onLogout, onRefresh, refreshing, children }) => {
    const [drawer, setDrawer] = useState(false)
    const [menu, setMenu] = useState(false)
    const chord = useRef(0)

    const closeDrawer = useCallback(() => setDrawer(false), [])

    useEffect(() => {
        const onKey = (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setMenu((m) => !m); return }
            if (e.key === 'Escape' && drawer) { setDrawer(false); return }
            if (menu || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return
            if (e.key === '/' || e.key === '?') { e.preventDefault(); setMenu(true); return }
            const k = e.key.toLowerCase()
            if (Date.now() - chord.current < 1200 && BY_LETTER[k]) {
                chord.current = 0
                e.preventDefault()
                setActiveSection(BY_LETTER[k])
                return
            }
            chord.current = k === 'g' ? Date.now() : 0
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [drawer, menu, setActiveSection])

    // A new section starts at its top.
    useEffect(() => { window.scrollTo?.(0, 0) }, [activeSection])

    // The drawer holds the page still while it is open, and gives focus back to the menu button after.
    useEffect(() => {
        if (!drawer) return undefined
        document.body.style.overflow = 'hidden'
        const t = setTimeout(() => document.querySelector('.admin-sidebar__close')?.focus(), 0)
        return () => {
            clearTimeout(t)
            document.body.style.overflow = ''
            document.querySelector('.admin-topbar__menu')?.focus()
        }
    }, [drawer])

    return (
        <div className={`admin${drawer ? ' admin--sidebar-open' : ''}`}>
            <div className="admin__backdrop" onClick={closeDrawer} aria-hidden="true" />
            <AdminSidebar
                activeSection={activeSection}
                setActiveSection={setActiveSection}
                counts={counts}
                adminEmail={adminEmail}
                adminName={adminName}
                onClose={closeDrawer}
                onLogout={onLogout}
            />
            <div className="admin__main">
                <AdminTopbar
                    sectionLabel={ADMIN_LABELS[activeSection] || 'Overview'}
                    onMenuToggle={() => setDrawer(true)}
                    onSearch={() => setMenu(true)}
                    onRefresh={ARCHIVE_SECTIONS.includes(activeSection) ? onRefresh : null}
                    refreshing={refreshing}
                />
                <main className="admin__content" id="admin-main">
                    {children}
                </main>
            </div>
            <AdminCommand
                open={menu}
                onClose={() => setMenu(false)}
                onGo={setActiveSection}
                onLogout={onLogout}
                counts={counts}
                activeSection={activeSection}
            />
        </div>
    )
}

export default AdminShell
