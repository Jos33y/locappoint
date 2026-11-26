import { supabase } from '../config/supabase'
import { deviceType, siteSource } from './siteStats'

// Counts for the business's Insights: page opened, booking started, time picked.
// Nothing is stored on the visitor's device and nothing identifies them: the database
// only adds one to a daily count per source and device type.

// clean: one reading of where a visit came from, shared with the site's own counts (siteStats).
// Business pages keep their smaller set of sources: anything else is counted as other.
const KEPT = ['direct', 'whatsapp', 'instagram', 'facebook', 'google', 'qr', 'email']

export const visitSource = ({ search = '', cameFromApp = false } = {}) => {
    const tagged = Boolean(new URLSearchParams(search).get('src'))
    let host = ''
    try { host = document.referrer ? new URL(document.referrer).hostname : '' } catch { host = '' }
    if (!tagged && (cameFromApp || (host && host === window.location.hostname))) return 'locappoint'
    const from = siteSource(search, document.referrer)
    return KEPT.includes(from) ? from : 'other'
}

// One count per event per business per page load.
const counted = new Set()
const visits = new Map()

export const trackPage = (businessId, event, source) => {
    if (!businessId || navigator.webdriver) return
    const key = `${businessId}:${event}`
    if (counted.has(key)) return
    counted.add(key)
    if (source) visits.set(businessId, source)
    const from = visits.get(businessId) || 'direct'
    supabase
        .rpc('track_page_event', { p_business_id: businessId, p_event: event, p_source: from, p_device: deviceType() })
        .then(({ error }) => { if (error) console.error('Page count failed:', error.message) })
}
