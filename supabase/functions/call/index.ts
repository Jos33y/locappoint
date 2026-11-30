// Call: the way into a booking's LocAppoint room, on Cloudflare RealtimeKit (doc 37).
// - status: whether the room is open for this person, and how many are in it now.
// - join: makes the room the first time anyone joins inside the window, then a token for this person,
//   on video or audio only. The Cloudflare key stays here; the browser only ever gets its own token.
// - guests, invite, uninvite (call1c): who else is invited by email, two at most; the client and the
//   business side can invite, a guest cannot. The invite email goes through the notification queue.
// The database decides who may join and when (call_entry); this only talks to Cloudflare.
//
// Deploy: npx supabase functions deploy call
// Secrets: CF_ACCOUNT_ID, CF_REALTIME_APP_ID, CF_REALTIME_TOKEN (an API token with Realtime Admin).

import { createClient } from 'npm:@supabase/supabase-js@2'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

const ACCOUNT = Deno.env.get('CF_ACCOUNT_ID') || ''
const APP = Deno.env.get('CF_REALTIME_APP_ID') || ''
const KEY = Deno.env.get('CF_REALTIME_TOKEN') || ''
const API = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/realtime/kit/${APP}`

const MAX_PEOPLE = 4
const PRESET = { video: 'locappoint-video', audio: 'locappoint-audio' } as const
type Way = keyof typeof PRESET

const CORS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const TOKEN = /^[a-f0-9]{32,128}$/i

class CloudflareError extends Error {
    constructor(public status: number, message: string) { super(message) }
}

const rtk = async (method: string, path: string, body?: unknown) => {
    const res = await fetch(`${API}${path}`, {
        method,
        headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || json?.success === false) {
        const message = json?.errors?.[0]?.message || json?.error?.message || json?.message || res.statusText
        throw new CloudflareError(res.status, `RealtimeKit ${method} ${path.split('?')[0]}: ${res.status} ${message}`.slice(0, 400))
    }
    return json?.data
}

// The look of RealtimeKit's own screens, the same as foundation.css. The page applies these again from
// the live tokens; the preset keeps them right before it loads.
const DESIGN = {
    border_radius: 'extra-rounded',
    border_width: 'thin',
    spacing_base: 4,
    theme: 'darkest',
    font_family: 'Inter',
    colors: {
        background: { 600: '#1F2634', 700: '#181E2A', 800: '#151A25', 900: '#10141D', 1000: '#070A10' },
        brand: { 300: '#8DBBFF', 400: '#5BA0FF', 500: '#2D7FF0', 600: '#2571E0', 700: '#1F6AD4' },
        danger: '#B43E33',
        success: '#2B8C5A',
        warning: '#E89A3E',
        text: '#F4F6FB',
        text_on_brand: '#FFFFFF',
        video_bg: '#141A26',
    },
}

// One preset per way in. Never recorded, no livestream, RealtimeKit's own chat off (the booking chat
// is ours), screen sharing on for video.
const presetBody = (way: Way) => ({
    name: PRESET[way],
    config: {
        view_type: way === 'audio' ? 'AUDIO_ROOM' : 'GROUP_CALL',
        max_screenshare_count: way === 'audio' ? 0 : 1,
        max_video_streams: { desktop: way === 'audio' ? 0 : MAX_PEOPLE, mobile: way === 'audio' ? 0 : MAX_PEOPLE },
        media: {
            video: { quality: 'vga', frame_rate: 24 },
            screenshare: { quality: 'hd', frame_rate: 5 },
        },
    },
    permissions: {
        accept_waiting_requests: false,
        can_accept_production_requests: false,
        can_change_participant_permissions: false,
        can_edit_display_name: false,
        can_livestream: false,
        can_record: false,
        can_spotlight: false,
        chat: {
            private: { can_receive: false, can_send: false, files: false, text: false },
            public: { can_send: false, files: false, text: false },
        },
        connected_meetings: { can_alter_connected_meetings: false, can_switch_connected_meetings: false, can_switch_to_parent_meeting: false },
        disable_participant_audio: false,
        disable_participant_screensharing: false,
        disable_participant_video: false,
        hidden_participant: false,
        kick_participant: false,
        media: {
            audio: { can_produce: 'ALLOWED' },
            screenshare: { can_produce: way === 'audio' ? 'NOT_ALLOWED' : 'ALLOWED' },
            video: { can_produce: way === 'audio' ? 'NOT_ALLOWED' : 'ALLOWED' },
        },
        pin_participant: true,
        plugins: { can_close: false, can_edit_config: false, can_start: false, config: {} },
        polls: { can_create: false, can_view: false, can_vote: false },
        recorder_type: 'NONE',
        show_participant_list: true,
        waiting_room_type: 'SKIP',
    },
    ui: { design_tokens: DESIGN },
})

let presetsReady: Promise<void> | null = null
const ensurePresets = () => {
    presetsReady ??= (async () => {
        const list = (await rtk('GET', '/presets?page_no=1&per_page=100')) || []
        const have = new Set((Array.isArray(list) ? list : []).map((p: { name?: string }) => p?.name))
        for (const way of Object.keys(PRESET) as Way[]) {
            if (!have.has(PRESET[way])) await rtk('POST', '/presets', presetBody(way))
        }
    })().catch((err) => { presetsReady = null; throw err })
    return presetsReady
}

// How many are in the room right now. No session yet is nobody.
const liveCount = async (meetingId: string | null) => {
    if (!meetingId) return 0
    try {
        const session = await rtk('GET', `/meetings/${meetingId}/active-session`)
        return Number(session?.live_participants) || 0
    } catch (err) {
        if (err instanceof CloudflareError && (err.status === 404 || err.status === 400)) return 0
        console.error('Live count failed:', err instanceof Error ? err.message : err)
        return null
    }
}

const PUBLIC_KEYS = ['appointment_id', 'role', 'name', 'other_name', 'business_name', 'service_name', 'state', 'opens_at', 'starts_at', 'ends_at', 'closes_at', 'ways', 'free_minutes', 'kind', 'extra_minutes', 'can_add', 'next_at']
const pick = (entry: Record<string, unknown>) => Object.fromEntries(PUBLIC_KEYS.map((k) => [k, entry[k]]))

const join = async (entry: Record<string, any>, way: Way) => {
    await ensurePresets()
    let meetingId = entry.meeting_id as string | null
    if (!meetingId) {
        const title = `${entry.service_name} with ${entry.business_name}`.replace(/\s+/g, ' ').slice(0, 100)
        const made = await rtk('POST', '/meetings', { title, record_on_start: false, live_stream_on_start: false, persist_chat: false, summarize_on_end: false })
        const { data: kept, error } = await db.rpc('call_room_save', { p_appointment: entry.appointment_id, p_meeting: made.id })
        if (error) throw error
        meetingId = kept as string
    }

    const { data: mine } = await db.from('call_people').select('participant_id')
        .eq('appointment_id', entry.appointment_id).eq('person', entry.person).eq('way', way).maybeSingle()
    if (mine?.participant_id) {
        try {
            const fresh = await rtk('POST', `/meetings/${meetingId}/participants/${mine.participant_id}/token`)
            if (fresh?.token) return { token: fresh.token as string }
        } catch (err) {
            if (!(err instanceof CloudflareError) || err.status !== 404) throw err
        }
    }

    const added = await rtk('POST', `/meetings/${meetingId}/participants`, {
        custom_participant_id: `${entry.person}:${way}`,
        preset_name: PRESET[way],
        name: String(entry.name || 'Guest').slice(0, 80),
    })
    const { error } = await db.rpc('call_person_save', { p_appointment: entry.appointment_id, p_person: entry.person, p_way: way, p_participant: added.id })
    if (error) throw error
    return { token: added.token as string }
}

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
    if (req.method !== 'POST') return reply(405, { error: 'Use POST' })

    try {
        const input = await req.json().catch(() => ({}))
        const action = String(input.action || '')
        const token = typeof input.token === 'string' && TOKEN.test(input.token) ? input.token : null
        const id = typeof input.appointment_id === 'string' && UUID.test(input.appointment_id) ? input.appointment_id : null
        if (!token && !id) return reply(400, { error: 'We could not find this booking' })

        let userId: string | null = null
        if (!token) {
            const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '')
            const { data } = jwt ? await db.auth.getUser(jwt).catch(() => ({ data: null as any })) : { data: null as any }
            userId = data?.user?.id || null
            if (!userId) return reply(401, { error: 'Sign in again to join this call' })
        }

        const { data: entry, error } = await db.rpc('call_entry', { p_appointment: id, p_token: token, p_user: userId })
        if (error) throw error
        if (entry?.error === 'not_found') return reply(404, { error: 'We could not find this booking' })
        if (entry?.error === 'not_yours') return reply(403, { error: 'This call belongs to another booking' })

        if (action === 'status') {
            const live = entry.state === 'open' && KEY ? await liveCount(entry.meeting_id) : 0
            return reply(200, { ...pick(entry), live, ready: Boolean(KEY && ACCOUNT && APP) })
        }

        if (action === 'join') {
            // Only the ways the service allows. Asked for one it does not, the person joins the other way.
            const ways: Way[] = Array.isArray(entry.ways) && entry.ways.length ? entry.ways : ['video', 'audio']
            const asked: Way = input.way === 'audio' ? 'audio' : 'video'
            const way: Way = ways.includes(asked) ? asked : ways[0]
            if (!KEY || !ACCOUNT || !APP) return reply(503, { error: 'Calls are not switched on yet. Try again soon.' })
            if (entry.state === 'early') return reply(409, { error: entry.kind === 'visit' ? 'You can call from 2 hours before the visit' : 'The room opens 10 minutes before the start', ...pick(entry) })
            if (entry.state === 'ended') return reply(409, { error: 'This call has ended', ...pick(entry) })
            if (entry.state !== 'open') return reply(409, { error: 'This booking has no call room', ...pick(entry) })
            if (!entry.joined_before && Number(entry.people) >= MAX_PEOPLE) return reply(409, { error: 'This call is full: 4 people at most' })
            // contact2d: a visit call rings the other side when nobody is in it yet: a note in the
            // chat and a push to their phone. A ring that fails never stops the call itself.
            // When the count cannot be read, ring anyway: a missed ring is worse than an extra one.
            const alone = entry.kind === 'visit' && entry.role !== 'guest' ? !(Number(await liveCount(entry.meeting_id)) > 0) : false
            const { token: authToken } = await join(entry, way)
            // ring1: whoever joins answers for their side: the rings on their side stop on every tab.
            const side = entry.role === 'client' ? 'client' : 'business'
            if (entry.kind === 'visit' && entry.role !== 'guest') {
                const { error: stopError } = await db.rpc('call_ring_stop', { p_appointment: entry.appointment_id, p_side: side, p_reason: 'answered' })
                if (stopError) console.error('Ring stop failed:', stopError.message)
            }
            if (alone) {
                const { error: ringError } = await db.rpc('call_ring', { p_appointment: entry.appointment_id, p_from: entry.role === 'client' ? 'client' : 'business' })
                if (ringError) console.error('Ring failed:', ringError.message)
            }
            return reply(200, { ...pick(entry), way, auth_token: authToken })
        }

        // ring1: the caller left before anyone answered: the other side stops ringing and has a missed
        // call. Joining already ended the rings of whoever answered, so only unanswered rings stop here.
        if (action === 'hangup') {
            if (entry.kind !== 'visit' || entry.role === 'guest') return reply(200, { stopped: 0 })
            const other = entry.role === 'client' ? 'business' : 'client'
            const { data: stopped, error: stopError } = await db.rpc('call_ring_stop', { p_appointment: entry.appointment_id, p_side: other, p_reason: 'cancelled' })
            if (stopError) throw stopError
            return reply(200, { stopped: Number(stopped) || 0 })
        }

        // calltime1: the business adds 5 or 10 minutes to a paid call, 10 in all, only what fits before
        // its next booking. call_add_minutes checks it all again; the answer is the call as it now is.
        if (action === 'add_time') {
            if (entry.role !== 'member') return reply(403, { error: 'Only the business can add time' })
            const minutes = Number(input.minutes)
            const { data: added, error: addError } = await db.rpc('call_add_minutes', { p_appointment: entry.appointment_id, p_minutes: minutes })
            if (addError) throw addError
            const problem = {
                bad_minutes: 'Add 5 or 10 minutes',
                no_room: 'This booking has no call room',
                free: 'Free first calls cannot run longer',
                closed: 'This call has ended',
                too_much: 'You can add 10 minutes at most',
                next_booking: 'Your next booking starts too soon for that',
            }[added?.error as string]
            if (problem) return reply(409, { error: problem })
            const { data: after, error: againError } = await db.rpc('call_entry', { p_appointment: id, p_token: token, p_user: userId })
            if (againError) throw againError
            return reply(200, { ...pick(after), added: minutes })
        }

        if (['guests', 'invite', 'uninvite'].includes(action)) {
            if (entry.role === 'guest') return reply(403, { error: 'Only the client and the business can invite people' })
            if (action === 'invite') {
                const email = typeof input.email === 'string' ? input.email.trim().slice(0, 254) : ''
                const { data: added, error: addError } = await db.rpc('call_guest_add', { p_appointment: entry.appointment_id, p_by: entry.person, p_by_name: entry.name, p_email: email })
                if (addError) throw addError
                const problem = {
                    bad_email: 'Check the email address',
                    is_client: 'That is the client\'s own email',
                    already: 'They are already invited',
                    full: 'This call is full: 4 people at most, so 2 guests',
                    closed: 'This call has ended',
                    no_room: 'This booking has no call room',
                }[added?.error as string]
                if (problem) return reply(409, { error: problem })
            }
            if (action === 'uninvite') {
                const guest = typeof input.guest_id === 'string' && UUID.test(input.guest_id) ? input.guest_id : null
                if (!guest) return reply(400, { error: 'We could not find that invite' })
                const { error: removeError } = await db.rpc('call_guest_remove', { p_appointment: entry.appointment_id, p_guest: guest })
                if (removeError) throw removeError
            }
            const { data: guests, error: listError } = await db.rpc('call_guests_of', { p_appointment: entry.appointment_id })
            if (listError) throw listError
            return reply(200, { guests: guests || [], max: 2 })
        }

        return reply(400, { error: 'Unknown action' })
    } catch (err) {
        console.error('call failed:', err instanceof Error ? err.message : err)
        return reply(502, { error: 'We could not open the call. Try again in a moment.' })
    }
})
