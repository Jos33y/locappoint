// call1c: "You're invited to a call". Someone on a booking (the client, or the business) invited this
// person by email. Their link opens the room and nothing else; it works from 10 minutes before the
// start and stops when the room closes.

import { layout } from '../layout.ts'
import { slot, where } from '../blocks.ts'
import { SITE, FOOTER_TEXT, esc, longDay, oneLine } from '../format.ts'
import type { Render } from '../types.ts'

const ADDRESS = 'bookings@relay.locappoint.com'
const senderName = (value: string) => `"${value.replace(/["<>\\]/g, '').slice(0, 60)} via LocAppoint" <${ADDRESS}>`

export const CALL: Record<string, Render> = {
    call_invite: (row) => {
        const p = row.payload as Record<string, any>
        const byRaw = oneLine(p.by) || 'Someone'
        const bizRaw = oneLine(p.business_name) || 'the business'
        const clientRaw = oneLine(p.client_name)
        const serviceRaw = oneLine(p.service_name) || 'A call'
        const time = /^\d{2}:\d{2}$/.test(String(p.time || '')) ? String(p.time) : ''
        const date = String(p.date || '').slice(0, 10)
        const minutes = Math.max(1, Math.round(Number(p.minutes) || 0))
        const city = oneLine(p.city)
        const token = String(p.guest_token || '').replace(/[^a-f0-9]/gi, '')
        const link = `${SITE}/join/${token}`
        const ways = Array.isArray(p.ways) && p.ways.length === 1 ? String(p.ways[0]) : 'both'
        const how = ways === 'audio' ? 'Audio call' : ways === 'video' ? 'Video call' : 'Video or audio'
        const withWho = byRaw === bizRaw || !clientRaw ? bizRaw : `${clientRaw} and ${bizRaw}`

        const subject = `${byRaw} invited you to a call${date ? `, ${longDay(date)}` : ''}${time ? ` at ${time}` : ''}`
        return {
            from: senderName(byRaw),
            to: row.recipient_email!,
            subject,
            html: layout({
                title: 'You are invited to a call',
                preheader: `${esc(serviceRaw)} with ${esc(withWho)}. Join from 10 minutes before.`,
                h1: 'You are invited to a call.',
                sub: `${esc(byRaw)} added you to ${esc(serviceRaw)} with ${esc(withWho)}. No account needed: the link below opens the call.`,
                day: date ? esc(longDay(date)) : 'Soon',
                place: esc(bizRaw),
                rows: [
                    slot({
                        state: 'booked',
                        time: time || undefined,
                        flag: how,
                        title: esc(serviceRaw),
                        sub: `${minutes} min${city ? `, ${esc(city)} time` : ''}`,
                        button: { label: 'Join the call', href: link, width: 140 },
                    }),
                    where('Online, in a LocAppoint room. The link works from 10 minutes before the start.'),
                ],
                small: 'Calls on LocAppoint are never recorded or transcribed. This link is only for you; it opens the call and nothing else, and stops when the call ends.',
                fallback: link,
            }),
            text: [
                'You are invited to a call.',
                '',
                `${byRaw} added you to ${serviceRaw} with ${withWho}.`,
                `${date ? longDay(date) : ''}${time ? `, ${time}` : ''}${city ? ` ${city} time` : ''}, ${minutes} min.`.replace(/^, /, ''),
                '',
                `Join the call, from 10 minutes before: ${link}`,
                '',
                'Never recorded or transcribed. This link is only for you and stops when the call ends.',
                '',
                ...FOOTER_TEXT,
            ].join('\n'),
        }
    },
}
