import { useLayoutEffect, useRef } from 'react'
import { CircleAlert, Info, TriangleAlert, X } from 'lucide-react'

// sheetalert1: an error, warning or note that cannot be missed. It rises just above the button the
// person pressed (a sheet's footer, or a page's save bar) and stays until they act on it, fix it or put
// it away. tone: danger (it cannot go ahead), warning (fix or pick again), info (worth knowing).
// action: { label, onClick } or { label, href }. Render it inside a footer that has position: relative.
const ICON = { danger: CircleAlert, warning: TriangleAlert, info: Info }

export const PopAlert = ({ tone = 'warning', title, text = '', action = null, onClose = null }) => {
    // While it is up, the sheet (or page) it covers gets that much more room at the bottom, so nothing
    // under it is out of reach: every field can be scrolled clear of it.
    const box = useRef(null)
    useLayoutEffect(() => {
        const el = box.current
        const host = el?.closest('.ui-sheet__panel') || document.documentElement
        if (!el) return undefined
        const mark = () => host.style.setProperty('--pop-room', `${Math.ceil(el.getBoundingClientRect().height) + 16}px`)
        mark()
        const seen = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(mark) : null
        seen?.observe(el)
        return () => { seen?.disconnect(); host.style.removeProperty('--pop-room') }
    }, [title])
    if (!title) return null
    const Icon = ICON[tone] || TriangleAlert
    return (
        <div ref={box} className={`ui-popalert is-${tone}${onClose ? ' has-close' : ''}`} role={tone === 'info' ? 'status' : 'alert'}>
            <Icon className="ui-popalert__icon" size={18} aria-hidden="true" />
            <div className="ui-popalert__body">
                <p className="ui-popalert__title">{title}</p>
                {text && <p className="ui-popalert__text">{text}</p>}
                {action && (action.href
                    ? <a className="ui-popalert__act" href={action.href}>{action.label}</a>
                    : <button type="button" className="ui-popalert__act" onClick={action.onClick}>{action.label}</button>)}
            </div>
            {onClose && (
                <button type="button" className="ui-popalert__close" aria-label="Hide this message" onClick={onClose}>
                    <X size={18} aria-hidden="true" />
                </button>
            )}
        </div>
    )
}
