import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'

// A link to a section (/for-business#commission) lands on it, from this page or any other, and again
// on a second click. Arriving from another page it jumps straight there; on this page it scrolls.
// ScrollToTop runs first on a page change, so the jump waits a frame.
export const useHashScroll = () => {
    const { hash, key } = useLocation()
    const arrived = useRef(false)
    useEffect(() => {
        const behavior = arrived.current ? 'smooth' : 'instant'
        arrived.current = true
        if (!hash) return undefined
        const frame = requestAnimationFrame(() => {
            document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start', behavior })
        })
        return () => cancelAnimationFrame(frame)
    }, [hash, key])
}
