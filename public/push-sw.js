// ring1 part 2: LocAppoint's background script for browser notifications. It only handles pushes and
// taps on them: no caching and no fetch handling, so the site loads exactly as without it.
// Firebase Cloud Messaging delivers a Web Push whose data is { notification: { title, body }, data: { link, kind } }.

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

const visibleWindow = async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    return all.some((c) => c.visibilityState === 'visible')
}

self.addEventListener('push', (event) => {
    let payload = {}
    try { payload = event.data ? event.data.json() : {} } catch { payload = {} }
    const note = payload.notification || {}
    const data = payload.data || {}
    const title = String(note.title || data.title || 'LocAppoint')
    const body = String(note.body || data.body || '')
    const link = typeof data.link === 'string' && data.link.startsWith('/') && !data.link.startsWith('//') ? data.link : '/'
    const call = data.kind === 'visit_call'
    event.waitUntil((async () => {
        // With LocAppoint open and in view, the page says it itself (the bell, or the incoming call card).
        if (await visibleWindow()) return
        await self.registration.showNotification(title, {
            body,
            icon: '/apple-touch-icon.png',
            tag: String(data.tag || link),
            renotify: call,
            requireInteraction: call,
            data: { link },
        })
    })())
})

self.addEventListener('notificationclick', (event) => {
    event.notification.close()
    const link = event.notification.data?.link || '/'
    event.waitUntil((async () => {
        const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
        const mine = all.find((c) => new URL(c.url).origin === self.location.origin)
        if (mine) {
            await mine.focus()
            mine.postMessage({ type: 'locappoint:open', link })
            return
        }
        await self.clients.openWindow(new URL(link, self.location.origin).href)
    })())
})
