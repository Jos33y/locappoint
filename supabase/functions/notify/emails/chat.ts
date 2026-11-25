// chat2b: "You have a new message". For a guest with no account who has not read a message from the
// business for 10 minutes; at most once in six hours. Like the WhatsApp nudge it never carries the
// message itself: who wrote, the booking, and their own link back into the chat.

import { layout } from '../layout.ts'
import { slot } from '../blocks.ts'
import { SITE, FOOTER_TEXT, esc, longDay, oneLine } from '../format.ts'
import type { Render } from '../types.ts'

const ADDRESS = 'bookings@relay.locappoint.com'
const senderName = (value: string) => `"${value.replace(/["<>\\]/g, '').slice(0, 60)} via LocAppoint" <${ADDRESS}>`

export const CHAT: Record<string, Render> = {
    chat_message: (row) => {
        const p = row.payload as Record<string, any>
        const fromRaw = oneLine(p.from_name) || oneLine(p.business_name) || 'The business'
        const bizRaw = oneLine(p.business_name) || fromRaw
        const serviceRaw = oneLine(p.service_name) || 'your booking'
        const date = String(p.date || '').slice(0, 10)
        const time = /^\d{2}:\d{2}$/.test(String(p.time || '')) ? String(p.time) : ''
        const token = String(p.link_token || '').replace(/[^a-f0-9]/gi, '')
        const link = token.length >= 32 ? `${SITE}/b/${token}/chat` : `${SITE}/`
        const signup = `${SITE}/auth?tab=signup&email=${encodeURIComponent(row.recipient_email || '')}`
        return {
            from: senderName(bizRaw),
            to: row.recipient_email!,
            subject: `${fromRaw} sent you a message about your booking`,
            html: layout({
                title: 'You have a new message',
                preheader: `About ${esc(serviceRaw)}${date ? `, ${esc(longDay(date))}` : ''}. Open the chat to read and reply.`,
                h1: 'You have a new message.',
                sub: `${esc(fromRaw)} wrote to you about your booking. Open the chat to read it and reply; it stays open until 24 hours after your visit.`,
                day: date ? esc(longDay(date)) : 'Your booking',
                place: esc(bizRaw),
                rows: [
                    slot({
                        state: 'booked',
                        time: time || undefined,
                        title: esc(serviceRaw),
                        sub: esc(bizRaw),
                        button: { label: 'Open the chat', href: link, width: 140 },
                    }),
                ],
                small: `Want these in the app instead? <a href="${signup}">Create a free account</a> with this email and your chats come with you.`,
                fallback: link,
            }),
            text: [
                'You have a new message.',
                '',
                `${fromRaw} wrote to you about ${serviceRaw}${date ? `, ${longDay(date)}` : ''}${time ? ` at ${time}` : ''}.`,
                '',
                `Open the chat to read and reply: ${link}`,
                '',
                `Want these in the app instead? Create a free account with this email: ${signup}`,
                '',
                ...FOOTER_TEXT,
            ].join('\n'),
        }
    },
}
