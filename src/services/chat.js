import { useEffect, useState } from 'react'
import { supabase } from '../config/supabase'
import { zonedInstant } from './formats'
import { toMinutes } from './dates'

// The booking chat (doc 37). The database decides who can read and write it (chat_side, chat_send);
// the page only asks and listens.

const CLOSES_AFTER = 24 * 60 * 60000
const PAGE = 200

const rpc = async (name, args) => {
    const { data, error } = await supabase.rpc(name, args)
    if (error) throw error
    return data
}

export const chatInfo = (appointmentId) => rpc('chat_info', { p_appointment: appointmentId })
export const sendMessage = (appointmentId, body) => rpc('chat_send', { p_appointment: appointmentId, p_body: body })
// chat1b: the business suggests one of its services as a card in the chat.
export const sendOffer = (appointmentId, serviceId) => rpc('chat_offer', { p_appointment: appointmentId, p_service: serviceId })
export const markChatRead = (appointmentId) => rpc('chat_read', { p_appointment: appointmentId }).catch(() => null)

export const loadMessages = async (appointmentId) => {
    const { data, error } = await supabase
        .from('booking_messages')
        .select('id, appointment_id, side, sender_name, kind, body, payload, created_at')
        .eq('appointment_id', appointmentId)
        .order('created_at', { ascending: true })
        .limit(PAGE)
    if (error) throw error
    return data || []
}

// New messages in this chat, live. Returns the unsubscribe.
export const subscribeChat = (appointmentId, onInsert) => {
    const channel = supabase
        .channel(`chat:${appointmentId}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'booking_messages', filter: `appointment_id=eq.${appointmentId}` }, (change) => onInsert(change.new))
        .subscribe()
    return () => supabase.removeChannel(channel)
}

export const chatPath = (appointmentId) => `/chat/${appointmentId}`
// chat2c: the reporter lets Support read this chat for their report.
export const shareChat = (ticketId) => rpc('chat_share', { p_ticket: ticketId })

// contact2a: the owner shares the business number with this client, in this booking only.
export const shareNumber = (appointmentId) => rpc('chat_share_number', { p_appointment: appointmentId })
// contact2b: a client shares too; a guest from their booking link.
export const shareNumberLink = (token) => rpc('chat_share_number_link', { p_token: token })
export const shareChatLink = (token, ticketId) => rpc('chat_share_link', { p_token: token, p_ticket: ticketId })
// chat2b: a guest's way into the chat is their own manage link.
export const chatLinkPath = (token) => `/b/${token}/chat`

// chat2b: the link path. Guests have no account, so no live updates: the page asks every few seconds.
export const chatInfoLink = (token) => rpc('chat_info_link', { p_token: token })
export const sendMessageLink = (token, body) => rpc('chat_send_link', { p_token: token, p_body: body })
export const markChatReadLink = (token) => rpc('chat_read_link', { p_token: token }).catch(() => null)
// admin1: Send pressed while the chat warns about contact details. Only that it happened is kept
// (booking, side, kind, time), never the words; the server keeps one a minute. Never fails the page.
export const noteContactStop = (appointmentId, kind) => rpc('chat_contact_stop', { p_appointment: appointmentId, p_kind: kind }).catch(() => null)
export const noteContactStopLink = (token, kind) => rpc('chat_contact_stop_link', { p_token: token, p_kind: kind }).catch(() => null)
export const loadMessagesLink = async (token, after = null) => (await rpc('chat_messages_link', { p_token: token, p_after: after })) || []

const POLL_MS = 5000

// One place the page gets its chat from, signed in or by link; the page does not care which.
export const chatSource = ({ id = null, token = null }) => (token ? {
    info: () => chatInfoLink(token),
    messages: () => loadMessagesLink(token),
    send: (body) => sendMessageLink(token, body),
    read: () => markChatReadLink(token),
    listen: (appointmentId, onInsert, lastAt) => {
        let stopped = false
        const tick = async () => {
            if (stopped || document.visibilityState === 'hidden') return
            try { (await loadMessagesLink(token, lastAt())).forEach(onInsert) } catch { /* the next tick tries again */ }
        }
        const timer = setInterval(tick, POLL_MS)
        const wake = () => { if (document.visibilityState === 'visible') tick() }
        document.addEventListener('visibilitychange', wake)
        return () => { stopped = true; clearInterval(timer); document.removeEventListener('visibilitychange', wake) }
    },
    offer: null,
    stop: (kind) => noteContactStopLink(token, kind),
} : {
    info: () => chatInfo(id),
    messages: () => loadMessages(id),
    send: (body) => sendMessage(id, body),
    read: () => markChatRead(id),
    listen: (appointmentId, onInsert) => subscribeChat(appointmentId, onInsert),
    offer: (serviceId) => sendOffer(id, serviceId),
    stop: (kind) => noteContactStop(id, kind),
})

// chat2a: unread messages for the current person, for the ways into a chat. Quietly zero on failure.
export const loadUnread = async (ids) => {
    const list = [...new Set((ids || []).filter(Boolean))]
    if (!list.length) return new Map()
    try {
        const { data, error } = await supabase.rpc('chat_unread', { p_ids: list })
        if (error) throw error
        return new Map((data || []).map((r) => [r.appointment_id, Number(r.unread) || 0]))
    } catch {
        return new Map()
    }
}

// One booking's unread count, refreshed when it is shown. With a token, the guest's own count.
export const useUnread = (id, on = true, token = null) => {
    const [count, setCount] = useState(0)
    useEffect(() => {
        if (!on || (!id && !token)) return undefined
        let cancelled = false
        const ask = token
            ? chatInfoLink(token).then((i) => Number(i?.unread) || 0).catch(() => 0)
            : loadUnread([id]).then((m) => m.get(id) || 0)
        ask.then((n) => { if (!cancelled) setCount(n) })
        return () => { cancelled = true }
    }, [id, on, token])
    return count
}

// Whether a booking's chat is open, from the booking itself, so a card can offer it before asking.
export const chatOpen = (booking, timeZone, now = Date.now()) => {
    if (!['confirmed', 'completed', 'no_show'].includes(booking.status)) return false
    if (!booking.appointment_date || !booking.appointment_time) return false
    const starts = zonedInstant({ dateKey: booking.appointment_date, minutes: toMinutes(String(booking.appointment_time)), timeZone })
    return now < starts + (Number(booking.duration_minutes) || 30) * 60000 + CLOSES_AFTER
}
