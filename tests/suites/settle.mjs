// speed1: wait for a screen to be done instead of waiting a fixed time. Done means no placeholder on
// screen and no change to the page for `quiet` ms (data landed, sheets opened, toasts shown). Capped at
// `most` ms, so a page that keeps ticking (a clock, a live ring) still moves on.
export const settle = (page, quiet = 250, most = 4000) => page.evaluate((quiet, most) => new Promise((done) => {
    const started = performance.now()
    let last = performance.now()
    const watch = new MutationObserver(() => { last = performance.now() })
    watch.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true })
    const busy = () => [...document.querySelectorAll('.lc-skel, [aria-busy="true"]')].some((e) => e.getClientRects().length)
    const tick = () => {
        const now = performance.now()
        if (now - started > most || (now - last >= quiet && !busy())) { watch.disconnect(); done() }
        else setTimeout(tick, 50)
    }
    tick()
}), quiet, most)
