import { supabase } from '../config/supabase'
import { zonedInstant } from './formats'
import { toMinutes } from './dates'

// A booking's call room. The call function decides who may join and when; the page only asks.

const OPENS_BEFORE = 10 * 60000
// calltime1: a call ends at its booked end; the business may add up to 10 minutes, so a way back in
// stays shown that long. The call function decides the real end.
const CLOSES_AFTER = 10 * 60000

const readError = async (error) => {
    try {
        const body = await error?.context?.json?.()
        if (body?.error) return body
    } catch { /* not JSON */ }
    return { error: 'We could not reach the call. Check your connection and try again.' }
}

const ask = async (action, { token = null, appointmentId = null, way = null, ...extra }) => {
    const { data, error } = await supabase.functions.invoke('call', {
        body: { action, ...(token ? { token } : { appointment_id: appointmentId }), ...(way ? { way } : {}), ...extra },
    })
    if (error) {
        const body = await readError(error)
        const err = new Error(body.error)
        err.status = error?.context?.status || 0
        err.entry = body
        throw err
    }
    return data || {}
}

export const callStatus = (who) => ask('status', who)
export const joinCall = (who, way) => ask('join', { ...who, way })
// calltime1: the business adds 5 or 10 minutes; the answer is the call as it now is.
export const addCallTime = (who, minutes) => ask('add_time', { ...who, minutes })
// ring1: the caller leaves before anyone answered; the other side stops ringing and has a missed call.
export const hangUpCall = (who) => ask('hangup', who)

// call1c: guests by email, two at most. Each answer is the list as it now stands.
export const callGuests = (who) => ask('guests', who)
export const inviteGuest = (who, email) => ask('invite', { ...who, email })
export const removeGuest = (who, guestId) => ask('uninvite', { ...who, guest_id: guestId })

export const callPath = ({ token = null, appointmentId }) => (token ? `/b/${token}/call` : `/call/${appointmentId}`)
// A guest's own way in: their link opens the room and nothing else.
export const guestCallPath = (token) => `/join/${token}`

// The room's window from the booking itself, for the ticket, before anyone asks the server.
export const callWindow = (booking, timeZone) => {
    if (!booking.appointment_date || !booking.appointment_time) return null
    const minutes = toMinutes(String(booking.appointment_time))
    const startsAt = zonedInstant({ dateKey: booking.appointment_date, minutes, timeZone })
    const endsAt = startsAt + (Number(booking.duration_minutes) || 30) * 60000
    return { opensAt: startsAt - OPENS_BEFORE, startsAt, endsAt, closesAt: endsAt + CLOSES_AFTER }
}

// contact2d: a visit (at the business or the client's place) has an audio call through LocAppoint,
// so neither needs the other's number: from 2 hours before until 1 hour after. call_entry decides.
const VISIT_OPENS_BEFORE = 2 * 3600000
const VISIT_CLOSES_AFTER = 3600000
export const isVisit = (booking) => ['at_business', 'at_client'].includes(booking?.mode || 'at_business')
export const visitCallOpen = (booking, timeZone, now = Date.now()) => {
    if (!isVisit(booking) || booking.status !== 'confirmed') return false
    const win = callWindow(booking, timeZone)
    return Boolean(win) && now >= win.startsAt - VISIT_OPENS_BEFORE && now <= win.endsAt + VISIT_CLOSES_AFTER
}

export const windowFrom = (entry) => entry && {
    opensAt: Date.parse(entry.opens_at),
    startsAt: Date.parse(entry.starts_at),
    endsAt: Date.parse(entry.ends_at),
    closesAt: Date.parse(entry.closes_at),
}

export const phaseOf = (win, now = Date.now()) => {
    if (!win) return 'unknown'
    if (now < win.opensAt) return 'early'
    if (now > win.closesAt) return 'ended'
    if (now < win.startsAt) return 'soon'
    if (now <= win.endsAt) return 'on'
    return 'overtime'
}

export const minutesUntil = (at, now = Date.now()) => Math.max(0, Math.ceil((at - now) / 60000))
export const minutesSince = (at, now = Date.now()) => Math.max(0, Math.floor((now - at) / 60000))

export const clockIn = (at, timeZone) =>
    new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(at))

export const peopleInRoom = (live) => (live === 1 ? '1 person is in the room' : `${live} people are in the room`)
