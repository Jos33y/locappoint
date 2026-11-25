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

// Whether a booking's chat is open, from the booking itself, so a card can offer it before asking.
export const chatOpen = (booking, timeZone, now = Date.now()) => {
    if (!['confirmed', 'completed', 'no_show'].includes(booking.status)) return false
    if (!booking.appointment_date || !booking.appointment_time) return false
    const starts = zonedInstant({ dateKey: booking.appointment_date, minutes: toMinutes(String(booking.appointment_time)), timeZone })
    return now < starts + (Number(booking.duration_minutes) || 30) * 60000 + CLOSES_AFTER
}
