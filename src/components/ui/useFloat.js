import { useCallback, useLayoutEffect, useState } from 'react'

// pick1: where a floating list sits. It is drawn on the page itself (in a portal), fixed to the screen
// and measured from its trigger, so no card that clips its edges and no sticky header can hide it.
// It opens below unless there is clearly more room above, never runs off either side, and follows its
// trigger when anything scrolls or the window changes size.
const GAP = 6
const EDGE = 8

export const useFloat = (open, triggerRef, { width, minWidth = 260, prefer = 280, max = 340 } = {}) => {
    const [place, setPlace] = useState(null)

    const measure = useCallback(() => {
        const el = triggerRef.current
        if (!el) return
        const r = el.getBoundingClientRect()
        const vw = document.documentElement.clientWidth
        const vh = window.innerHeight
        const w = Math.min(vw - EDGE * 2, width || Math.max(minWidth, r.width))
        const left = r.left + w > vw - EDGE ? Math.max(EDGE, r.right - w) : Math.max(EDGE, r.left)
        const below = vh - r.bottom - GAP - EDGE
        const over = r.top - GAP - EDGE
        const above = below < prefer && over > below
        setPlace({
            above,
            gone: r.bottom < 0 || r.top > vh,
            style: {
                left,
                width: w,
                maxHeight: Math.max(120, Math.min(max, above ? over : below)),
                ...(above ? { bottom: vh - r.top + GAP } : { top: r.bottom + GAP }),
            },
        })
    }, [triggerRef, width, minWidth, prefer, max])

    useLayoutEffect(() => {
        if (!open) {
            setPlace(null)
            return undefined
        }
        measure()
        window.addEventListener('scroll', measure, true)
        window.addEventListener('resize', measure)
        return () => {
            window.removeEventListener('scroll', measure, true)
            window.removeEventListener('resize', measure)
        }
    }, [open, measure])

    return place
}
