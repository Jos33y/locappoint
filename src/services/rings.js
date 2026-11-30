import { supabase } from '../config/supabase'

// ring1: a call through LocAppoint rings in every LocAppoint tab the person called has open. The
// server keeps one row per person rung (call_rings) and ends it when they or someone on their side
// answers, when they press Not now, when the caller hangs up, or after 45 seconds.

const FIELDS = 'id, appointment_id, side, from_side, from_name, service_name, at_time, created_at, expires_at, ended_at, end_reason'
export const RING_SECONDS = 45

// The ring still sounding, if any: newest first.
export const loadLiveRing = async () => {
    const { data, error } = await supabase
        .from('call_rings')
        .select(FIELDS)
        .is('ended_at', null)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false })
        .limit(1)
    if (error) throw error
    return data?.[0] || null
}

// New rings and rings that end or ring on, for this person only. Returns the unsubscribe.
export const subscribeRings = (userId, onChange) => {
    const channel = supabase
        .channel(`rings:${userId}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'call_rings', filter: `recipient_user=eq.${userId}` }, (change) => onChange(change.new))
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'call_rings', filter: `recipient_user=eq.${userId}` }, (change) => onChange(change.new))
        .subscribe()
    return () => supabase.removeChannel(channel)
}

// Answer ends the ring for everyone on this side; Not now ends only this person's.
export const endRing = async (ringId, reason) => {
    const { error } = await supabase.rpc('call_ring_end', { p_ring: ringId, p_reason: reason })
    if (error) throw error
}

// How long a ring has left on this device: its own length from the server, counted from when this
// tab heard of it, so a clock that is a little off on the device does not cut it short.
export const ringLeft = (ring, heardAt, now = Date.now()) => {
    const length = Date.parse(ring.expires_at) - Date.parse(ring.created_at)
    const ms = Number.isFinite(length) && length > 0 ? Math.min(length, RING_SECONDS * 1000) : RING_SECONDS * 1000
    return heardAt + ms - now
}

export const isLive = (ring) => Boolean(ring) && !ring.ended_at

// The call pages: nothing rings over a call.
export const onCallPage = (pathname) => /^\/(call\/[^/]+|b\/[^/]+\/call|join\/[^/]+)\/?$/.test(pathname)
