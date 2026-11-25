// Every email the notify function can send: renders, reads right, and passes WCAG AAA at phone and laptop width.
// Adding an email kind without a sample here fails the run.

import path from 'node:path'

const SAMPLE = {
    name: 'Ana & Co',
    business_name: 'Femtos <Barbers>',
    slug: 'femtos',
    address: 'Rua da Rosa 12',
    city: 'Lisbon',
    country: 'PT',
    timezone: 'Europe/Lisbon',
    business_phone: '+351 912 345 678',
    business_whatsapp: '+351 912 345 678',
    auto_confirm: true,
    cancel_cutoff_minutes: 120,
    service_name: 'Skin fade & beard trim with hot towel finish',
    staff_name: 'Rui',
    date: '2026-10-01',
    time: '10:30',
    duration_minutes: 75,
    price: 18.5,
    status: 'confirmed',
    client_name: 'Joe <script>alert(1)</script> Silva',
    client_phone: '+351 911 222 333',
    has_account: false,
    manage_token: 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6',
}

const WEEK = { from: '2026-09-21', to: '2026-09-27', online: { count: 12, value: 286.5 }, added: { count: 4, value: 72 }, fee: 10.71, due: 0, beta: true }

const RECEIPT = {
    kind: 'payment',
    number: 'FEM-00012',
    token: 'a'.repeat(32),
    business: { name: 'Femtos <Barbers>', address: 'Rua da Rosa 12', city: 'Lisbon' },
    booking: { service: 'Skin fade & beard trim', date: '2026-10-01', time: '10:30' },
    lines: [{ label: 'Skin fade & beard trim', amount: 18.5 }, { label: 'Locappoint service fee', amount: 0.49 }],
    total: 18.99,
    currency: 'EUR',
    method: 'card',
}

const tomorrow = () => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)

const CASES = [
    ['welcome_client', {}],
    ['welcome_business', {}],
    ['business_live', {}],
    ['business_live', { auto_confirm: false, name: null }],
    ['booking_confirmed', { audience: 'client' }],
    ['booking_confirmed', { audience: 'client', has_account: true, manage_token: null }],
    ['booking_confirmed', { audience: 'client', country: 'NG', timezone: 'Africa/Lagos', price: 15000, staff_name: null, address: null, city: null, business_whatsapp: null, business_phone: null }],
    ['booking_confirmed', { audience: 'client', price: 0 }],
    ['booking_requested', { audience: 'client', status: 'pending' }],
    ['booking_declined', { audience: 'client', status: 'cancelled' }],
    ['booking_cancelled', { audience: 'client', status: 'cancelled', cancelled_by: 'business' }],
    ['booking_cancelled', { audience: 'business', status: 'cancelled', cancelled_by: 'client' }],
    ['booking_moved', { audience: 'client', moved_from: '2026-09-30T11:00' }],
    ['booking_moved', { audience: 'business', moved_from: '2026-09-30T11:00' }],
    ['booking_reminder', { audience: 'client', date: tomorrow() }],
    ['booking_new', { audience: 'business', price: 0 }],
    ['visit_followup', { audience: 'client', date: '2026-09-28', suggested_date: '2026-10-26', gap_days: 28, visits: 3 }],
    ['visit_followup', { audience: 'client', suggested_date: null, gap_days: null, visits: 1, staff_name: null, manage_token: null, has_account: true }],
    ['visit_followup', { audience: 'client', date: '2026-09-28', suggested_date: '2026-10-26', gap_days: 28, ask_review: false }],
    ['visit_followup', { audience: 'client', date: '2026-09-28', booked_again: true }],
    ['review_new', { audience: 'business', rating: 4, review_id: '0f6c2b8e-4d1a-4c8e-9b7a-2f1e3d4c5b6a', body: 'Great <b>fade</b>, and on time.\nWould book again.' }],
    ['review_new', { audience: 'business', rating: 1, body: null }],
    ['review_reply', { audience: 'client', rating: 5, body: 'Best cut in Lisbon & worth it.', reply: 'Thank you <Ana>, see you next month.' }],
    ['review_reply', { audience: 'client', rating: 3, body: null, reply: 'Thanks for coming.', manage_token: null }],
    ['booking_request', { audience: 'business', status: 'pending' }],
    ['booking_request', { audience: 'business', status: 'pending', moved_from: '2026-09-30T11:00' }],
    ['weekly_statement', { audience: 'business', ...WEEK }],
    ['weekly_statement', { audience: 'business', ...WEEK, online: { count: 0, value: 0 }, fee: 0, name: null }],
    ['weekly_statement', { audience: 'business', ...WEEK, from: '2026-09-28', to: '2026-10-04', country: 'NG', fee: null, online: { count: 1, value: 15000 }, added: { count: 0, value: 0 } }],
    ['weekly_statement', { audience: 'business', ...WEEK, reliability: { shown: true, score: 96, badge: true, kept_pct: 98 } }],
    ['booking_confirmed', { audience: 'client', mode: 'online', meeting_url: 'https://meet.example.com/femtos-rui' }],
    ['booking_requested', { audience: 'client', mode: 'online', status: 'pending', meeting_url: 'https://meet.example.com/femtos-rui' }],
    ['booking_confirmed', { audience: 'client', mode: 'online', call_room: true }],
    ['booking_requested', { audience: 'client', mode: 'online', status: 'pending', call_room: true }],
    ['booking_new', { audience: 'business', mode: 'online', call_room: true }],
    ['booking_confirmed', { audience: 'client', mode: 'at_client', client_zone: 'Matosinhos', client_address: 'Rua das Flores 12, 2 Esq', client_landmark: 'Blue door', travel_fee: 5 }],
    ['booking_new', { audience: 'business', mode: 'at_client', client_zone: 'Matosinhos', client_address: 'Rua das Flores 12, 2 Esq', client_landmark: 'Blue door', travel_fee: 5 }],
    ['booking_request', { audience: 'business', mode: 'at_client', status: 'pending', client_zone: 'Matosinhos', travel_fee: 5 }],
    ['receipt', { audience: 'client', ...RECEIPT }],
    ['receipt', { audience: 'client', ...RECEIPT, kind: 'refund', number: 'FEM-00013', refund_of: 'FEM-00012', lines: [{ label: 'Cancelled after free cancellation closed', amount: 9.25 }], total: 9.25 }],
    ['receipt', { audience: 'client', ...RECEIPT, kind: 'visit', number: 'FEM-00014', method: 'at_visit', lines: [{ label: 'Skin fade', amount: 18.5 }], total: 18.5, client_name: null }],
    ['trip_on_way', { audience: 'client', mode: 'at_client', client_zone: 'Matosinhos', client_address: 'Rua das Flores 12, 2 Esq', minutes: 14, eta: '10:16', by: 'Rui' }],
    ['trip_on_way', { audience: 'client', mode: 'at_client', client_zone: 'Matosinhos', client_address: 'Rua das Flores 12, 2 Esq', minutes: 0, eta: null, by: null, manage_token: null, client_name: null }],
    ['chat_message', { audience: 'client', from_name: 'Lawrence <b>Philip</b>', business_name: 'Femtos Barbearia', service_name: 'Haircut', time: '11:00', link_token: 'd'.repeat(64), preview: 'SECRET words' }],
    ['call_invite', { audience: 'guest', guest_token: 'c'.repeat(64), by: 'Ana <b>Silva</b>', client_name: 'Ana Silva', service_name: 'Hairlook Call', time: '11:00', minutes: 30, ways: ['video', 'audio'], city: 'Lisbon' }],
    ['call_invite', { audience: 'guest', guest_token: 'c'.repeat(64), by: 'Femtos Barbearia', client_name: 'Ana Silva', service_name: 'Hairlook Call', time: '11:00', minutes: 15, ways: ['audio'], city: null }],
    ['support_reply', { audience: 'client', ticket_id: 'aaaa-bbbb', number: 1042, subject: 'Skin fade <b>at</b> Femtos, 1 Oct', status: 'waiting', body: 'We checked.\nOne charge, one hold that drops in 3 days. <b>bold</b>', guest: false, manage_token: null }],
    ['support_reply', { audience: 'client', ticket_id: 'aaaa-bbbb', number: 1042, subject: 'Skin fade at Femtos, 1 Oct', status: 'resolved', body: 'Refund sent. It shows in 5 to 10 days.', guest: true, name: null }],
    ['support_reply', { audience: 'business', ticket_id: 'cccc-dddd', number: 7, subject: 'Calendar shows Saturday closed', status: 'waiting', body: 'Which week is it?', guest: false, manage_token: null }],
    ['support_warning', { audience: 'business', ticket_id: 'cccc-dddd', number: 7, body: 'Please do not charge clients outside Locappoint for bookings made here.' }],
    ['support_warning', { audience: 'client', ticket_id: 'cccc-dddd', number: 7, body: 'Three missed visits this month. Please cancel in time.', guest: true }],
    ['support_team', { event: 'new', ticket_id: 'aaaa-bbbb', number: 1042, subject: 'Charged twice <x>', category: 'payment', priority: 1, side: 'client', who: 'Joe <script>', body: 'I was charged twice' }],
    ['block_review', { audience: 'business', decision: 'kept', client_name: 'Joe <b>Silva</b>', reason: 'no_shows', note: 'Three no-shows since August.', business_name: 'Femtos <Barbers>' }],
    ['reliability', { audience: 'business', event: 'won', score: 96, kept_pct: 98, counts: { cancels: 1, late_cancels: 0 }, business_name: 'Femtos <Barbers>' }],
    ['reliability', { audience: 'business', event: 'warning', score: 82, kept_pct: 91, counts: { cancels: 2, late_cancels: 1, late_requests: 1, no_shows: 0 }, business_name: 'Femtos' }],
    ['reliability', { audience: 'business', event: 'lost', score: 80, kept_pct: 90, counts: { cancels: 3, late_cancels: 1 }, business_name: 'Femtos' }],
    ['reliability', { audience: 'business', event: 'removed', score: 95, kept_pct: 99, note: 'Charging clients <b>outside</b> Locappoint.\nSee ticket 1050.', business_name: 'Femtos' }],
    ['verification', { audience: 'business', event: 'approved', verified_until: '2027-10-07T10:00:00Z', business_name: 'Femtos <Barbers>' }],
    ['verification', { audience: 'business', event: 'rejected', note: 'The street sign is <b>not</b> in the video.', business_name: 'Femtos' }],
    ['verification', { audience: 'business', event: 'expired', reason: 'address', business_name: 'Femtos' }],
    ['verification', { audience: 'business', event: 'removed', note: 'The shop in the video is not this business.', business_name: 'Femtos' }],
    ['block_review', { audience: 'business', decision: 'lifted', client_name: 'Ana', reason: 'other', note: 'One missed visit is not enough to block.', business_name: 'Femtos' }],
    ['support_team', { event: 'reply', ticket_id: 'aaaa-bbbb', number: 1043, subject: 'Email change', category: 'account', priority: 3, side: 'business', who: 'Ana', body: 'Still not working' }],
]

const audit = () => {
    const lum = (c) => {
        const v = c.match(/[\d.]+/g).map(Number).slice(0, 3).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 })
        return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]
    }
    const bg = (el) => {
        for (; el; el = el.parentElement) {
            const c = getComputedStyle(el).backgroundColor
            if (c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c)) return c
        }
        return 'rgb(255, 255, 255)'
    }
    const fails = []
    let smallest = 99
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
        const node = walker.currentNode
        const el = node.parentElement
        if (!node.textContent.trim() || el.closest('[style*="display:none"]')) continue
        const cs = getComputedStyle(el)
        const size = parseFloat(cs.fontSize)
        smallest = Math.min(smallest, size)
        const a = lum(cs.color)
        const b = lum(bg(el))
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
        const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700)
        if (ratio < (large ? 4.5 : 7)) fails.push(`"${node.textContent.trim().slice(0, 24)}" ${ratio.toFixed(2)}:1`)
    }
    return { fails, smallest, overflow: document.documentElement.scrollWidth > window.innerWidth }
}

export default async ({ browser, check, server, root }) => {
    const { RENDER } = await server.ssrLoadModule(path.join(root, 'supabase', 'functions', 'notify', 'emails', 'index.ts'))

    const covered = new Set(CASES.map(([kind]) => kind))
    for (const kind of Object.keys(RENDER)) check(covered.has(kind), `${kind} has a sample in tests/suites/emails.mjs`)

    for (const [kind, extra] of CASES) {
        const label = `${kind}${extra.audience ? ` (${extra.audience})` : ''}`
        const row = { id: 'n1', kind, channel: 'email', recipient_email: 'client@example.com', appointment_id: 'appt-1', attempts: 1, payload: { ...SAMPLE, ...extra } }
        let msg = null
        try { msg = RENDER[kind](row) } catch (e) { check(false, `${label} renders: ${e.message}`); continue }
        check(Boolean(msg?.subject) && !/[\r\n]/.test(msg.subject) && msg.subject.length <= 120, `${label} has a one-line subject`)
        check(/^(?:"[^"]+" )?(?:LocAppoint )?<(accounts|bookings)@relay\.locappoint\.com>$/.test(msg.from), `${label} sends from the relay domain: ${msg.from}`)
        const all = `${msg.subject}\n${msg.html}\n${msg.text}`
        check(!/undefined|NaN|\[object |\bnull\b/.test(all), `${label} has no undefined, null or NaN`)
        check(!/[\u2013\u2014]/.test(all), `${label} has no long dashes`)
        check(!msg.html.includes('<script>'), `${label} escapes names`)
        check(/hello@locappoint\.com/.test(msg.html) && /hello@locappoint\.com/.test(msg.text) && !/support@/.test(all), `${label} gives hello@ as the contact, never support@`)
        check(/41\.1579&deg;N/.test(msg.html), `${label} is stamped with Porto`)
        check(![...msg.html.matchAll(/href="([^"]+)"/g)].some(([, href]) => !/^(https:\/\/|mailto:)/.test(href)), `${label} links are https`)
        check(!/<\/?(p|span|td|tr|table|a|br|strong)\b|&[a-z]+;|&#\d+;/i.test(msg.text), `${label} plain text has no markup or entities`)
        // contact1: the business's number never reaches a client, not in the email nor in the invite.
        if (extra.audience !== 'business') {
            const ics0 = msg.attachments?.[0] ? Buffer.from(msg.attachments[0].content, 'base64').toString('utf8') : ''
            check(!/912 345 678|912345678/.test(all + ics0), `${label} carries no business number`)
        }
        if (['booking_confirmed', 'booking_moved'].includes(kind) && extra.audience === 'client') {
            const ics = msg.attachments?.[0] ? Buffer.from(msg.attachments[0].content, 'base64').toString('utf8') : ''
            check(/BEGIN:VEVENT/.test(ics) && /DTSTART:20261001T0930\d{2}Z/.test(ics), `${label} carries a calendar invite at the right UTC time`)
            check(/calendar\.google\.com\/calendar\/render\?action=TEMPLATE/.test(msg.html), `${label} offers Google Calendar`)
        }
        if (kind === 'visit_followup') {
            const linked = Boolean(extra.manage_token !== null)
            const ask = extra.ask_review !== false
            const offer = extra.booked_again !== true
            check(!linked || !offer || /\/b\/[a-f0-9]{32,}\?again=1/.test(msg.html), `${label} books again through the manage link`)
            check(!linked || /\/b\/[a-f0-9]{32,}\?stop=1/.test(msg.html), `${label} stops emails through the manage link`)
            check(ask === ([1, 2, 3, 4, 5].every((n) => msg.html.includes(`rate=${n}"`)) || (!linked && /rate=appt-1/.test(msg.html))), `${label} asks for stars only when there is no review yet`)
            check(offer === /Book again/.test(msg.html), `${label} offers Book again only when nothing is booked`)
            check(ask ? /^How was/.test(msg.subject) : /^Book your next/.test(msg.subject), `${label} subject leads with the ask: ${msg.subject}`)
            check(/Stop follow-up emails/.test(msg.html) && /Stop follow-up emails/.test(msg.text), `${label} always offers a way to stop`)
            check(!extra.gap_days || !offer || /every 4 weeks/.test(msg.html), `${label} explains the suggested day`)
            check(!msg.attachments, `${label} carries no calendar invite`)
        }
        if (extra.mode === 'online') {
            const confirmed = extra.status !== 'pending'
            const toBusiness = extra.audience === 'business'
            // A LocAppoint room: the client's manage link, the business's own booking; else the owner's link.
            const link = extra.call_room ? (toBusiness ? /\/call\/appt-1/ : /\/b\/[a-f0-9]{32,}\/call/) : /meet\.example\.com\/femtos-rui/
            check(!msg.html.includes('Rua da Rosa') && /Online/.test(msg.html), `${label} online: no address, says it is online`)
            check(link.test(msg.html) === confirmed && (toBusiness || link.test(msg.text) === confirmed), `${label} online: the ${extra.call_room ? 'room' : 'join'} link ${confirmed ? 'is there once confirmed' : 'waits for the confirmation'}`)
            check(!extra.call_room || !msg.html.includes('meet.example.com'), `${label} online: a room never shows the owner's own link`)
            if (confirmed && !toBusiness) {
                const ics = msg.attachments?.[0] ? Buffer.from(msg.attachments[0].content, 'base64').toString('utf8').replace(/\r?\n[ \t]/g, '') : ''
                const where = extra.call_room ? /LOCATION:https:\/\/[^\r\n]*\/b\/[a-f0-9]{32,}\/call/ : /LOCATION:https:\/\/meet\.example\.com\/femtos-rui/
                check(where.test(ics), `${label} online: the calendar invite opens the ${extra.call_room ? 'room' : 'meeting'}`)
            }
        }
        if (extra.mode === 'at_client') {
            check(!msg.html.includes('Rua da Rosa') && /Matosinhos/.test(msg.html), `${label} home visit: the client's area, never the business address`)
            check(msg.html.includes('Rua das Flores') === Boolean(extra.client_address), `${label} home visit: the address ${extra.client_address ? 'once confirmed' : 'waits for the confirmation'}`)
        }
        if (kind === 'receipt') {
            check(/not a tax invoice/.test(msg.html) && /not a tax invoice/.test(msg.text), `${label} says it is proof of payment, not a tax invoice`)
            check(msg.html.includes(`/r/${'a'.repeat(32)}`) && msg.text.includes(`/r/${'a'.repeat(32)}`), `${label} links to the receipt page`)
            check(msg.subject.includes(extra.number), `${label} has its number in the subject: ${msg.subject}`)
            check(!msg.html.includes('<Barbers>'), `${label} escapes the business name`)
            if (extra.kind === 'refund') check(/Refunded/.test(msg.html) && /FEM-00012/.test(msg.html), `${label} says what it refunds`)
        }
        if (kind === 'trip_on_way') {
            const linked = extra.manage_token !== null
            check(/is on the way, about \d+ min$/.test(msg.subject), `${label} subject says how long: ${msg.subject}`)
            check(linked ? /\/b\/[a-f0-9]{32,}/.test(msg.html) && /\/b\/[a-f0-9]{32,}/.test(msg.text) : /\/client\/appointments\?booking=appt-1/.test(msg.html), `${label} follows live on the booking`)
            check(/never where they are/.test(msg.html) && /never where they are/.test(msg.text), `${label} says only minutes are shared`)
            check(!extra.eta || (msg.html.includes(extra.eta) && msg.text.includes(extra.eta)), `${label} gives the arrival time`)
            check(!msg.attachments, `${label} carries no calendar invite`)
        }
        if (kind === 'chat_message') {
            const link = `/b/${'d'.repeat(64)}/chat`
            check(msg.html.includes(link) && msg.text.includes(link), `${label} opens the guest's own chat`)
            check(!msg.html.includes('SECRET') && !msg.text.includes('SECRET'), `${label} never carries the message itself`)
            check(!msg.html.includes('<b>Philip</b>'), `${label} escapes who wrote`)
            check(/tab=signup&amp;email=|tab=signup&email=/.test(msg.html) && /tab=signup&email=/.test(msg.text), `${label} offers the account that keeps the chat`)
            check(/sent you a message about your booking/.test(msg.subject), `${label} subject: ${msg.subject}`)
        }
        if (kind === 'call_invite') {
            const link = `/join/${'c'.repeat(64)}`
            check(msg.html.includes(link) && msg.text.includes(link), `${label} gives the guest their own link`)
            check(/invited you to a call/.test(msg.subject), `${label} subject says who invited: ${msg.subject}`)
            check(!msg.html.includes('<b>Silva</b>'), `${label} escapes the inviter's name`)
            check(/never recorded/i.test(msg.html) && /Never recorded/.test(msg.text), `${label} says calls are never recorded`)
            check(!/\/b\/[a-f0-9]{32,}/.test(msg.html) && !msg.html.includes('+351'), `${label} carries no manage link and no phone number`)
            check(extra.ways.length === 1 ? /Audio call/.test(msg.html) : /Video or audio/.test(msg.html), `${label} says how the call happens`)
            check(!msg.attachments, `${label} carries no calendar invite`)
        }
        if (kind === 'support_reply') {
            const where = extra.audience === 'business' ? /\/portal\/support\?t=cccc-dddd/ : extra.guest ? /\/b\/[a-f0-9]{32,}#support/ : /\/client\/support\?t=aaaa-bbbb/
            check(where.test(msg.html) && where.test(msg.text), `${label} links back to the conversation`)
            check(msg.subject.startsWith('#') && /(we replied|resolved)$/.test(msg.subject), `${label} subject has the number and the state: ${msg.subject}`)
            check(!msg.html.includes('<b>bold</b>') && !msg.html.includes('<b>at</b>') && msg.html.includes('We checked.<br>One') === extra.body.includes('\n'), `${label} escapes our words and keeps line breaks`)
            check(/not to this email/.test(msg.html) && /not to this email/.test(msg.text), `${label} says to reply in Locappoint`)
            check(!msg.attachments, `${label} carries no calendar invite`)
        }
        if (kind === 'support_warning') {
            check(/warning/i.test(msg.subject) && /kept on record/.test(msg.html) && /kept on record/.test(msg.text), `${label} says it is a warning and is kept`)
            check(extra.audience === 'business' ? /\/portal\/support/.test(msg.html) : !/\/client\/support/.test(msg.html), `${label} offers a reply where they can make one`)
        }
        if (kind === 'support_team') {
            check(/\/admin\?ticket=aaaa-bbbb#support/.test(msg.html) && /\/admin\?ticket=aaaa-bbbb#support/.test(msg.text), `${label} opens the ticket in admin`)
            check((extra.priority === 1) === msg.subject.startsWith('[Priority]'), `${label} flags priority in the subject: ${msg.subject}`)
            check(!msg.html.includes('<script>') && !msg.html.includes('<x>'), `${label} escapes what people wrote`)
        }
        if (kind === 'weekly_statement') {
            const online = extra.online.count > 0
            const priced = extra.fee !== null
            check(/You pay/.test(msg.html) && /Free during the beta/.test(msg.html) && /statement, not a bill/.test(msg.text), `${label} says there is nothing to pay and that it is not a bill`)
            check((online && priced) === /line-through;[^>]*>\s*LocAppoint fee/.test(msg.html), `${label} strikes the fee only when there is one`)
            check(extra.added.count > 0 === /Never a fee/.test(msg.html), `${label} lists walk-ins as never carrying a fee`)
            check(new RegExp(`/portal/insights\\?statement=${extra.from}`).test(msg.html), `${label} opens the statement in Insights`)
            check(/to pay$/.test(msg.subject) && (extra.country === 'NG' ? /NGN|\u20A6/.test(msg.subject) : /\u20AC0 to pay/.test(msg.subject)), `${label} subject ends on what is owed: ${msg.subject}`)
            check(!msg.attachments, `${label} carries no calendar invite`)
        }
        if (kind === 'weekly_statement') {
            check(Boolean(extra.reliability) === /Reliability 96 of 100\. You hold the Reliable badge\./.test(msg.html + msg.text), `${label} carries the reliability line only once there is a score`)
        }
        if (kind === 'verification') {
            check(extra.event === 'removed' ? /\/portal\/support/.test(msg.html) : /\/portal\/verified/.test(msg.html) && /\/portal\/verified/.test(msg.text), `${label} opens the right page`)
            check(!msg.html.includes('<b>not</b>') && !msg.html.includes('<Barbers>'), `${label} escapes names and notes`)
            check(!extra.note || (msg.html.includes('in the video') || msg.html.includes('this business')) && /Our note:/.test(msg.text), `${label} carries our note`)
            check(extra.event !== 'expired' || /address changed/.test(msg.html), `${label} says why a new video is needed`)
            check(/Stripe keeps the ID photos/.test(msg.text) && /accounts@relay\.locappoint\.com/.test(msg.from), `${label} says who keeps the ID and comes from accounts@`)
        }
        if (kind === 'reliability') {
            check(/\/portal\/insights\?reliability=1/.test(msg.html) && /\/portal\/insights\?reliability=1/.test(msg.text), `${label} opens the score in Insights`)
            check(!msg.html.includes('<b>outside</b>') && !msg.html.includes('<Barbers>'), `${label} escapes names and notes`)
            check(extra.event !== 'removed' || (/Charging clients/.test(msg.html) && /Our reason: Charging/.test(msg.text)), `${label} gives our reason when we removed it`)
            check(extra.event !== 'warning' || (/under 24 hours before/.test(msg.html) && /answered after 12 hours/.test(msg.text) && /7 days/.test(msg.html)), `${label} says what cost points and when the badge goes`)
            check(/never what clients do/.test(msg.text) && /accounts@relay\.locappoint\.com/.test(msg.from), `${label} explains the score and comes from accounts@`)
            check(!msg.attachments, `${label} carries no calendar invite`)
        }
        if (kind === 'review_new') {
            check(/\/portal\/reviews/.test(msg.html) && !msg.html.includes('<b>fade</b>'), `${label} links to Reviews and escapes the review`)
            check(msg.subject.includes(`${extra.rating} out of 5`), `${label} subject has the rating`)
        }
        if (kind === 'review_reply') {
            check(!msg.html.includes('<Ana>') && /Stop follow-up emails/.test(msg.html), `${label} escapes the reply and offers a way to stop`)
        }
        if (['booking_confirmed', 'booking_requested', 'booking_moved', 'booking_reminder'].includes(kind) && extra.audience === 'client') {
            const priced = extra.price !== 0
            check(priced === /Nothing is charged online/.test(msg.html), `${label} says the visit is paid there, and only for a priced service`)
            check(priced === /Pay at your visit\. Nothing is charged online\./.test(msg.text), `${label} plain text says how the visit is paid`)
        }
        if (extra.audience === 'business') check(!/Nothing is charged online/.test(msg.html), `${label} does not tell the owner how clients pay`)
        if (kind === 'booking_confirmed' && extra.audience === 'client') {
            const guest = extra.has_account !== true
            check(guest === /\/b\/[a-f0-9]{32,}/.test(msg.html), `${label} links to the manage page when it has a link`)
            check(guest === /Create a free account/.test(msg.html), `${label} invites guests to make an account, and only guests`)
        }

        for (const width of [375, 620]) {
            const page = await browser.newPage()
            await page.setViewport({ width, height: 900 })
            await page.setContent(msg.html)
            const r = await page.evaluate(audit)
            await page.close()
            check(r.fails.length === 0, `${label} at ${width}px passes AAA contrast ${r.fails.join(', ')}`)
            check(r.smallest >= 12, `${label} at ${width}px has no text under 12px (smallest ${r.smallest}px)`)
            check(!r.overflow, `${label} at ${width}px does not scroll sideways`)
        }
    }
}
