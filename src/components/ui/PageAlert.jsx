import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { PopAlert } from './PopAlert'

// clean3b D1: pages that save as you go have no button to rise above, so their pop-up sits at the
// bottom centre: above the phone tab bar, centred on the content column on a laptop, 480px at most.
// Any part of a page says what it needs with usePageAlert(id, alert); the host shows one at a time,
// the most serious first (danger, then warning, then info), the newest of those. A sheet over the page
// hides it (D4): the sheet's footer speaks for the sheet.
const items = new Map()
const seen = new Set()
let version = 0
let order = 0
const emit = () => { version += 1; seen.forEach((fn) => fn()) }
const subscribe = (fn) => { seen.add(fn); return () => seen.delete(fn) }
const snapshot = () => version

const set = (id, alert) => {
    if (!alert) {
        if (items.delete(id)) emit()
        return
    }
    const before = items.get(id)
    if (!before || before.key !== alert.key) order += 1
    items.set(id, { ...alert, at: before && before.key === alert.key ? before.at : order })
    emit()
}

const keyOf = (alert) => (alert?.title ? `${alert.tone || 'warning'}|${alert.title}` : '')

export const usePageAlert = (id, alert) => {
    const latest = useRef(alert)
    latest.current = alert
    const key = keyOf(alert)
    useEffect(() => {
        if (!key) { set(id, null); return }
        const a = latest.current
        set(id, {
            key,
            tone: a.tone || 'warning',
            title: a.title,
            text: a.text || '',
            // The action runs the newest handler, so a pop-up never calls a stale save.
            action: a.action ? { label: a.action.label, href: a.action.href, onClick: a.action.href ? undefined : () => latest.current?.action?.onClick?.() } : null,
            closable: a.closable !== false,
        })
    }, [id, key])
    useEffect(() => () => set(id, null), [id])
}

const RANK = { danger: 3, warning: 2, info: 1 }

export const PageAlertHost = () => {
    useSyncExternalStore(subscribe, snapshot, snapshot)
    const [closed, setClosed] = useState(() => new Set())
    const [place, setPlace] = useState(null)
    const list = [...items.values()].filter((a) => !closed.has(a.key))
    const top = list.sort((a, b) => (RANK[b.tone] || 0) - (RANK[a.tone] || 0) || b.at - a.at)[0] || null

    useLayoutEffect(() => {
        if (!top) return undefined
        const measure = () => {
            const column = document.querySelector('.biz-content, .admin__content')
            const bar = document.querySelector('.biz-tabbar')
            const r = column?.getBoundingClientRect()
            // craft1: the bar can float (client), lie flat at the bottom (owner) or stand as a rail (tablet).
            const box = bar && bar.getClientRects().length && getComputedStyle(bar).display !== 'none' ? bar.getBoundingClientRect() : null
            const barUp = box && box.width > box.height ? Math.max(0, innerHeight - box.top) : 0
            setPlace({ left: r ? r.left : 0, right: r ? Math.max(0, innerWidth - r.right) : 0, bottom: barUp })
        }
        measure()
        addEventListener('resize', measure)
        return () => removeEventListener('resize', measure)
    }, [top?.key])

    // An alert that goes away and comes back with the same words is shown again.
    useEffect(() => {
        setClosed((c) => {
            const live = new Set([...items.values()].map((a) => a.key))
            const next = new Set([...c].filter((k) => live.has(k)))
            return next.size === c.size ? c : next
        })
    })

    if (!top || typeof document === 'undefined') return null
    return createPortal(
        <div className="ui-pagealert" style={place ? { left: place.left, right: place.right, bottom: place.bottom } : undefined}>
            <div className="ui-pagealert__slot">
                <PopAlert
                    tone={top.tone}
                    title={top.title}
                    text={top.text}
                    action={top.action}
                    onClose={top.closable ? () => setClosed((c) => new Set(c).add(top.key)) : null}
                />
            </div>
        </div>,
        document.body,
    )
}
