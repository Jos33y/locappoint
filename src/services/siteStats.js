import { supabase } from '../config/supabase'
import { isNative } from './native'
import { visitorCountry } from './demand'

// traffic1: visits to the public site, counted without cookies. Each page shown adds one to a daily
// total by page, where the visit came from, phone or computer, and country. A visit is one open of
// the site in a tab: its landing page and source live in memory here, never on the device, so a
// later business page or booking is credited to the page that brought the visit. Private screens
// (portal, admin, a booking's own pages) and the phone apps are not counted.

const PRIVATE = /^\/(portal|client|admin|b|me|join|team|chat|call|r|pay|payouts|forgot-password|reset-password|auth\/confirm)(\/|$)/

// Where the visit came from: a tag we put on our own links first, then the site that sent it.
const TAGS = { wa: 'whatsapp', ig: 'instagram', fb: 'facebook', g: 'google', qr: 'qr', email: 'email', tt: 'tiktok', li: 'linkedin' }
const HOSTS = [
    [/(^|\.)gemini\.google\.com$/, 'gemini'],
    [/(^|\.)(chatgpt\.com|chat\.openai\.com|openai\.com)$/, 'chatgpt'],
    [/(^|\.)perplexity\.ai$/, 'perplexity'],
    [/(^|\.)claude\.ai$/, 'claude'],
    [/(^|\.)copilot\.microsoft\.com$/, 'copilot'],
    [/(^|\.)google\.[a-z.]+$/, 'google'],
    [/(^|\.)bing\.com$/, 'bing'],
    [/(^|\.)duckduckgo\.com$/, 'duckduckgo'],
    [/(^|\.)yahoo\.[a-z.]+$/, 'yahoo'],
    [/(^|\.)ecosia\.org$/, 'ecosia'],
    [/(^|\.)(wa\.me|whatsapp\.com)$/, 'whatsapp'],
    [/(^|\.)instagram\.com$/, 'instagram'],
    [/(^|\.)(facebook\.com|fb\.me|messenger\.com)$/, 'facebook'],
    [/(^|\.)tiktok\.com$/, 'tiktok'],
    [/(^|\.)(t\.co|x\.com|twitter\.com)$/, 'x'],
    [/(^|\.)(linkedin\.com|lnkd\.in)$/, 'linkedin'],
    [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
    [/(^|\.)(mail\.google\.com|outlook\.(live|office)\.com|mail\.yahoo\.com)$/, 'email'],
]
const fromHost = (host) => HOSTS.find(([re]) => re.test(host))?.[1]

export const siteSource = (search = '', referrer = '') => {
    const q = new URLSearchParams(search)
    const tag = q.get('src')
    if (tag && TAGS[tag]) return TAGS[tag]
    const utm = (q.get('utm_source') || '').toLowerCase().replace(/^www\./, '')
    if (utm) return TAGS[utm] || fromHost(utm) || (/mail|newsletter/.test(`${utm} ${q.get('utm_medium') || ''}`) ? 'email' : 'other')
    let host = ''
    try { host = referrer ? new URL(referrer).hostname.toLowerCase() : '' } catch { host = '' }
    if (!host || host === window.location.hostname) return 'direct'
    return fromHost(host) || 'other'
}

export const deviceType = () => (window.matchMedia?.('(pointer: coarse)').matches || /Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'mobile' : 'desktop')

let visit = null
const sent = new Set()

const count = async (kind, path) => {
    try {
        const country = await visitorCountry()
        await supabase.rpc('site_count', {
            p_kind: kind,
            p_path: path,
            p_source: visit.source,
            p_device: deviceType(),
            p_country: country,
            p_agent: navigator.userAgent.slice(0, 300),
        })
    } catch { /* counting must never get in the way */ }
}

const off = () => typeof window === 'undefined' || isNative() || (navigator.webdriver && !window.__countSite) || /^status\./.test(window.location.hostname)

// A page shown. The first one in the tab opens the visit.
export const countView = (pathname) => {
    if (off() || PRIVATE.test(pathname)) return
    if (!visit) {
        visit = { landing: pathname, source: siteSource(window.location.search, document.referrer) }
        count('visit', pathname)
    }
    count('view', pathname)
}

// The visit reached a business page, or made a booking. Once each per visit, credited to where it landed.
const once = (kind) => {
    if (off() || !visit || sent.has(kind)) return
    sent.add(kind)
    count(kind, visit.landing)
}
export const countBusiness = () => once('business')
export const countBooked = () => once('booked')
