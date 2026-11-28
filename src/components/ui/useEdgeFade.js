import { useEffect } from 'react'

// A sideways strip that holds more than it shows fades at the edge that has more (clean2 V2).
// Sets is-more-start and is-more-end on the element; the fade itself is in ui.css.
export const useEdgeFade = (ref, watch = []) => {
    useEffect(() => {
        const box = ref.current
        if (!box) return undefined
        const mark = () => {
            const max = box.scrollWidth - box.clientWidth
            const at = Math.abs(box.scrollLeft)
            box.classList.toggle('is-more-start', max > 1 && at > 1)
            box.classList.toggle('is-more-end', max > 1 && at < max - 1)
        }
        mark()
        box.addEventListener('scroll', mark, { passive: true })
        let stop = () => {}
        if (typeof ResizeObserver !== 'undefined') {
            const seen = new ResizeObserver(mark)
            seen.observe(box)
            ;[...box.children].forEach((child) => seen.observe(child))
            stop = () => seen.disconnect()
        }
        document.fonts?.ready?.then(mark).catch(() => {})
        return () => { box.removeEventListener('scroll', mark); stop() }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, watch)
}
