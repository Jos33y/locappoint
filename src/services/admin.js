import { supabase } from '../config/supabase'

// Read-only views for LocAppoint staff. Every function checks users.is_admin on the server (admin.sql).
const call = async (name, args) => {
    const { data, error } = await supabase.rpc(name, args)
    if (error) throw error
    return data
}

export const loadOverview = () => call('admin_overview')
// admin1: the Overview, one period and one country, every figure beside the same period before.
export const loadPulse = ({ days = 30, country = null } = {}) => call('admin_pulse', { p_days: days, p_country: country })
// admin3: Bookings and Businesses, filtered and paged in the database, one in full, and search for Ctrl K.
export const loadBookingsList = ({ search = '', status = '', source = '', country = '', days = null, sort = 'made', offset = 0, limit = 50 } = {}) =>
    call('admin_bookings_list', { p_search: search || null, p_status: status || null, p_source: source || null, p_country: country || null, p_days: days || null, p_sort: sort || 'made', p_limit: limit, p_offset: offset })
export const loadBooking = (id) => call('admin_booking', { p_id: id })
export const loadBusinessesList = ({ search = '', stage = '', country = '', sort = 'waiting', offset = 0, limit = 50 } = {}) =>
    call('admin_businesses_list', { p_search: search || null, p_stage: stage || null, p_country: country || null, p_sort: sort || 'waiting', p_limit: limit, p_offset: offset })
export const loadBusiness = (id) => call('admin_business', { p_id: id })
export const adminFind = (q) => call('admin_find', { p_q: q })
// adminfix5: People as a list with a panel.
export const loadPeopleList = ({ search = '', type = '', sort = 'newest', offset = 0, limit = 50 } = {}) =>
    call('admin_people_list', { p_search: search || null, p_type: type || null, p_sort: sort || 'newest', p_offset: offset, p_limit: limit })
export const loadPerson = (id) => call('admin_person', { p_id: id })
// adminfix2: app errors grouped across releases, open or resolved; resolve one, or open it again.
// admin4: calls and chat, counts only, one period and one country against the period before.
// traffic1: visits to the public site, one period and one visitor country against the period before.
export const loadTraffic = ({ days = 30, country = null } = {}) => call('admin_traffic', { p_days: days, p_country: country })
export const loadCallsChat = ({ days = 30, country = null } = {}) => call('admin_calls_chat', { p_days: days, p_country: country })
export const loadAdminErrors = (view = 'open') => call('admin_errors', { p_view: view })
export const resolveError = (key, resolved = true) => call('admin_error_resolve', { p_key: key, p_resolved: resolved })
export const loadDemand = (days = 30) => call('admin_demand', { p_days: days })
export const loadAdminBusinesses = () => call('admin_businesses')
export const loadAdminBookings = ({ search = '', status = '', offset = 0, limit = 50 } = {}) =>
    call('admin_bookings', { p_search: search || null, p_status: status || null, p_limit: limit, p_offset: offset })
export const loadAdminPeople = ({ search = '', type = '', offset = 0, limit = 50 } = {}) =>
    call('admin_people', { p_search: search || null, p_type: type || null, p_limit: limit, p_offset: offset })

export const money = (value, currency = 'EUR') => {
    const n = Number(value)
    if (!Number.isFinite(n)) return ''
    return new Intl.NumberFormat(currency === 'NGN' ? 'en-NG' : 'en-IE', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n)
}

// "3 days ago", "today", or a date for anything older than a month.
export const ago = (iso) => {
    if (!iso) return ''
    const then = new Date(iso)
    const days = Math.floor((Date.now() - then.getTime()) / 86_400_000)
    if (days <= 0) return 'Today'
    if (days === 1) return 'Yesterday'
    if (days < 31) return `${days} days ago`
    return then.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export const shortDate = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }) : '')

export const SOURCE_LABELS = { web: 'Booking page or app', manual: 'Added by the business', assistant: 'Assistant', ai_assistant: 'Assistant', whatsapp: 'WhatsApp', google: 'Google' }
export const BOOKING_STATUS = {
    pending: ['Waiting', 'warning'],
    confirmed: ['Confirmed', 'info'],
    completed: ['Done', 'success'],
    no_show: ['No-show', 'danger'],
    cancelled: ['Cancelled', 'muted'],
}

// Support queue (support-desk.sql). Every action is checked against users.is_admin on the server and logged.
export const loadAdminTickets = ({ status = 'open', search = '', offset = 0, limit = 50 } = {}) =>
    call('admin_tickets', { p_status: status || 'all', p_search: search || null, p_limit: limit, p_offset: offset })
export const loadAdminTicket = (id) => call('admin_ticket', { p_id: id })
// chat2c: the booking chat, only when the reporter shared it. Every call is logged on the server.
export const loadTicketChat = (id) => call('admin_ticket_chat', { p_ticket: id })
// admin2: whether the chat was shared and who has read it, without reading it. Not logged, no messages.
export const loadTicketChatState = (id) => call('admin_ticket_chat_state', { p_ticket: id })
export const adminReply = ({ id, body, note = false, status = null }) => call('admin_reply', { p_id: id, p_body: body, p_note: note, p_status: status })
export const adminUpdateTicket = ({ id, status = null, priority = null, outcome = null }) =>
    call('admin_update_ticket', { p_id: id, p_status: status, p_priority: priority, p_outcome: outcome })
export const adminRefund = ({ id, amount, detail = '' }) => call('admin_refund', { p_ticket: id, p_amount: amount, p_detail: detail || null })
export const adminSetVisit = ({ id, status, detail = '' }) => call('admin_set_visit', { p_ticket: id, p_status: status, p_detail: detail || null })
export const adminWarn = ({ id, target, message }) => call('admin_warn', { p_ticket: id, p_target: target, p_message: message })
export const adminSuspend = ({ id, reason }) => call('admin_suspend', { p_ticket: id, p_reason: reason })
export const adminUnsuspend = ({ id, detail = '' }) => call('admin_unsuspend', { p_ticket: id, p_detail: detail || null })
export const adminAskOther = ({ id, message }) => call('admin_ask_other', { p_ticket: id, p_message: message })
// A payout account under another name, sent by the owner for a check (payout-review.sql).
export const loadPayoutReview = (id) => call('admin_payout_review', { p_ticket: id })
export const adminPayoutDecide = ({ id, approve, detail = '' }) => call('admin_payout_decide', { p_ticket: id, p_approve: approve, p_detail: detail || null })

export const TICKET_PRIORITY = { 1: ['Money or safety', 'danger'], 2: ['Visit or bill', 'warning'], 3: ['General', 'muted'] }
export const TICKET_STATE = { open: ['Open', 'info'], waiting: ['Waiting on them', 'warning'], resolved: ['Resolved', 'muted'] }

// Demand, one place opened: the words asked there and who waits to be told (demand2.sql).
export const loadDemandPlace = ({ market, zone = null, days = 30 }) => call('admin_demand_place', { p_market: market, p_zone: zone || null, p_days: days })
