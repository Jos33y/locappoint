import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { BookOpen, ChevronDown, LifeBuoy, Newspaper } from 'lucide-react'

// content3: Guides, Help and the blog from every page. On a wide screen a menu under "Learn"; in the
// phone menu the three links sit under a small "Learn" label, always open.
export const LEARN = [
    { to: '/guides', label: 'Guides', line: 'Step by step, with the real screens', icon: BookOpen },
    { to: '/help', label: 'Help', line: 'Short answers, and a person when you need one', icon: LifeBuoy },
    { to: '/blog', label: 'Blog', line: 'Prices, no-shows and getting clients', icon: Newspaper },
]

const LearnMenu = ({ onPick }) => {
    const [open, setOpen] = useState(false)
    const box = useRef(null)
    const panel = useId()
    const { pathname } = useLocation()

    useEffect(() => { setOpen(false) }, [pathname])
    useEffect(() => {
        if (!open) return undefined
        const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false) }
        const esc = (e) => { if (e.key === 'Escape') { setOpen(false); box.current?.querySelector('button')?.focus() } }
        document.addEventListener('pointerdown', away)
        document.addEventListener('keydown', esc)
        return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc) }
    }, [open])

    const here = LEARN.some((l) => pathname === l.to || pathname.startsWith(`${l.to}/`))
    const pick = () => { setOpen(false); onPick?.() }

    return (
        <div className={`loca-app-header__learn${open ? ' is-open' : ''}`} ref={box}>
            <button type="button" className={`loca-app-header__learnbtn${here ? ' is-here' : ''}`} aria-expanded={open} aria-controls={panel} onClick={() => setOpen((o) => !o)}>
                Learn<ChevronDown size={16} strokeWidth={2} aria-hidden="true" />
            </button>
            <p className="loca-app-header__learnlabel">Learn</p>
            <div className="loca-app-header__learnpanel" id={panel}>
                {LEARN.map(({ to, label, line, icon: Icon }) => (
                    <Link key={to} to={to} className="loca-app-header__learnlink" onClick={pick}>
                        <span className="loca-app-header__learnicon" aria-hidden="true"><Icon size={18} strokeWidth={2} /></span>
                        <span>
                            <b>{label}</b>
                            <span>{line}</span>
                        </span>
                    </Link>
                ))}
            </div>
        </div>
    )
}

export default LearnMenu
