import { supabase } from '../config/supabase'
import { FIREBASE_WEB, PUSH_WORKER, WEB_PUSH_KEY } from '../config/webPush'
import { isNative, platform } from './native'

// Push notifications in the phone apps. Android only until the Apple account and its push key exist;
// add 'ios' here once the APNs key is in Firebase.
const PLATFORMS = ['android']
const ASKED = 'locappoint_push_asked'

let listening = false
let token = null
let opener = null
let pendingLink = null

// window.__locaPush lets tests stand in for the phone. Wrapped in an object because awaiting a Capacitor
// plugin directly calls its "then", which the plugin does not have on the web.
const load = async () => ({ P: (typeof window !== 'undefined' && window.__locaPush)
    || (await import('@capacitor/push-notifications')).PushNotifications })

const appVersion = async () => {
    if (typeof window !== 'undefined' && window.__locaAppVersion) return window.__locaAppVersion
    try {
        const { App } = await import('@capacitor/app')
        return (await App.getInfo()).version
    } catch {
        return null
    }
}

// ring1 part 2: a browser gets the same news through Firebase Cloud Messaging and the background
// script public/push-sw.js. window.__locaWebPush lets tests stand in for the browser.
const realWeb = {
    get supported() {
        return typeof window !== 'undefined' && window.isSecureContext !== false && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
    },
    get permission() { return typeof Notification !== 'undefined' ? Notification.permission : 'denied' },
    request: () => Notification.requestPermission(),
    token: async () => {
        const registration = await navigator.serviceWorker.register(PUSH_WORKER, { scope: '/' })
        const [{ getApps, initializeApp }, { getMessaging, getToken, isSupported }] = await Promise.all([import('firebase/app'), import('firebase/messaging')])
        if (!(await isSupported())) return null
        const app = getApps()[0] || initializeApp(FIREBASE_WEB)
        return getToken(getMessaging(app), { vapidKey: WEB_PUSH_KEY, serviceWorkerRegistration: registration })
    },
    // A tapped notification with LocAppoint already open: the background script hands the link over.
    listen: (fn) => navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.type === 'locappoint:open') fn(e.data.link) }),
}
const web = () => (typeof window !== 'undefined' && window.__locaWebPush) || realWeb
const onWeb = () => !isNative()

// An iPhone or iPad browser gets notifications only once LocAppoint is on its Home Screen (Apple's rule).
export const needsHomeScreen = () => {
    if (!onWeb() || web().supported) return false
    if (typeof window !== 'undefined' && window.__locaWebPush) return Boolean(window.__locaWebPush.ios)
    return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

export const pushOnWeb = () => onWeb() && web().supported

export const pushAvailable = () => (isNative() && PLATFORMS.includes(platform())) || pushOnWeb()

export const wasAsked = () => {
    try { return localStorage.getItem(ASKED) === '1' } catch { return false }
}

// ring1 part 2: a browser is asked from the person's second day with LocAppoint, never on the first
// visit. Someone who signed up before today is past their first day already.
const FIRST_SEEN = 'locappoint_first_seen'
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const pastFirstDay = (createdAt, now = new Date()) => {
    const today = dayKey(now)
    const joined = createdAt ? new Date(createdAt) : null
    if (joined && !Number.isNaN(joined.getTime()) && dayKey(joined) < today) return true
    try {
        const seen = localStorage.getItem(FIRST_SEEN)
        if (!seen) { localStorage.setItem(FIRST_SEEN, today); return false }
        return seen < today
    } catch {
        return false
    }
}

export const markAsked = () => {
    try { localStorage.setItem(ASKED, '1') } catch { /* private mode: asks again next time */ }
}

// 'granted', 'denied', 'prompt' (or 'prompt-with-rationale'), or 'unavailable' on the website.
export const pushPermission = async () => {
    if (!pushAvailable()) return 'unavailable'
    if (onWeb()) {
        const state = web().permission
        return state === 'default' ? 'prompt' : state
    }
    try {
        const { P } = await load()
        return (await P.checkPermissions()).receive
    } catch {
        return 'unavailable'
    }
}

const listen = async (P) => {
    if (listening) return
    listening = true
    await P.addListener('registration', async ({ value }) => {
        token = value
        const { error } = await supabase.rpc('register_push_token', { p_token: value, p_platform: platform(), p_app_version: await appVersion() })
        if (error) console.warn('Could not save this phone for notifications:', error.message)
    })
    await P.addListener('registrationError', (err) => console.warn('Notifications could not start:', err?.error || err))
    // A tapped notification opens the booking it is about. Taps that come before the screens are ready wait.
    await P.addListener('pushNotificationActionPerformed', ({ notification }) => {
        const link = notification?.data?.link
        if (typeof link !== 'string' || !link.startsWith('/') || link.startsWith('//')) return
        if (opener) opener(link)
        else pendingLink = link
    })
}

// Permission already given: (re)connect this phone. Safe to call on every start; the token is refreshed.
let webListening = false
const openLink = (link) => {
    if (typeof link !== 'string' || !link.startsWith('/') || link.startsWith('//')) return
    if (opener) opener(link)
    else pendingLink = link
}

export const startPush = async () => {
    if (!pushAvailable()) return
    if (onWeb()) {
        if (!webListening) { webListening = true; web().listen?.(openLink) }
        const value = await web().token()
        if (!value) return
        token = value
        const { error } = await supabase.rpc('register_push_token', { p_token: value, p_platform: 'web', p_app_version: null })
        if (error) console.warn('Could not save this browser for notifications:', error.message)
        return
    }
    const { P } = await load()
    await listen(P)
    await P.createChannel?.({ id: 'bookings', name: 'Bookings', description: 'New bookings, changes and reminders', importance: 4, visibility: 1 }).catch(() => {})
    // 1.0.8: calls ring, at the top of the screen, with our own ring (android/app/src/main/res/raw/ring.wav).
    await P.createChannel?.({ id: 'calls', name: 'Calls', description: 'A client or business calling you through a booking', importance: 5, visibility: 1, sound: 'ring', vibration: true }).catch(() => {})
    await P.register()
}

// The phone's own permission prompt. Returns what the person chose.
export const askPush = async () => {
    if (!pushAvailable()) return 'unavailable'
    markAsked()
    if (onWeb()) {
        const answer = await web().request()
        const state = answer === 'default' ? 'prompt' : answer
        if (state === 'granted') await startPush()
        return state
    }
    const { P } = await load()
    await listen(P)
    const { receive } = await P.requestPermissions()
    if (receive === 'granted') await startPush()
    return receive
}

export const setPushEnabled = async (on) => {
    const { error } = await supabase.rpc('set_push_enabled', { p_on: on })
    if (error) throw error
}

// Signing out: this phone stops getting the account's news. Everywhere: every phone does.
export const forgetPush = async ({ everywhere = false } = {}) => {
    if (!everywhere && !token) return
    try {
        await supabase.rpc('forget_push_token', { p_token: everywhere ? null : token })
    } catch {
        /* signing out still goes ahead */
    }
    if (!everywhere) token = null
}

export const onPushOpen = (fn) => {
    opener = fn
    if (pendingLink) {
        const link = pendingLink
        pendingLink = null
        fn(link)
    }
    return () => { if (opener === fn) opener = null }
}
