// chat2a: the WhatsApp nudge about a chat message (doc 37). For people without the app, ten minutes
// after a message they have not read. It never carries the message itself, only who wrote and a
// link back into the chat. Outside the 24 hour window it is the lc_chat_message template; inside
// it, the same words as a plain message.

import { oneLine, relativeDay } from '../notify/format.ts'
import { template, text, type Outgoing } from './wa.ts'

const SITE = ((typeof Deno !== 'undefined' && Deno.env.get('SITE_URL')) || 'https://locappoint.com').replace(/\/$/, '')

// Submit to Meta exactly as written: category Utility, language English. It opens and closes with
// words, because Meta rejects a template that starts or ends with a variable.
export const CHAT_TEMPLATE = {
    lc_chat_message: {
        body: 'You have a new message from {{1}} about your booking on {{2}}. Open it here: {{3}} to read and reply.',
        sample: ['Femtos Barbearia', 'Friday 28 November at 11:00', 'https://locappoint.com/chat/0c1d2e3f-4a5b-4c6d-8e7f-8091a2b3c4d5'],
    },
} as const

export type ChatNudge = {
    from_name?: string
    service_name?: string
    date?: string
    time?: string
    timezone?: string
    chat?: string
    link_token?: string
    lang?: string
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// A guest has no account: their way in is their own manage link (chat2b). Everyone else signs in.
export const chatLink = (v: ChatNudge) => (/^[a-f0-9]{32,64}$/i.test(String(v.link_token || ''))
    ? `${SITE}/b/${v.link_token}/chat`
    : UUID.test(String(v.chat || '')) ? `${SITE}/chat/${v.chat}` : `${SITE}/`)

// "Friday 28 November at 11:00", "tomorrow at 10:30"
const whenOf = (v: ChatNudge) => {
    const day = v.date ? relativeDay(String(v.date).slice(0, 10), v.timezone || 'Europe/Lisbon').replace(/^on /, '') : ''
    const at = /^\d{2}:\d{2}/.test(String(v.time || '')) ? `at ${String(v.time).slice(0, 5)}` : ''
    return [day, at].filter(Boolean).join(' ') || 'its day'
}

export const chatNudge = (v: ChatNudge, inWindow: boolean): Outgoing => {
    const from = oneLine(v.from_name) || 'Someone'
    const link = chatLink(v)
    const when = whenOf(v)
    if (!inWindow) {
        const values = [from, when, link]
        const shown = CHAT_TEMPLATE.lc_chat_message.body.replace(/\{\{(\d)\}\}/g, (_, i) => values[Number(i) - 1])
        return template('lc_chat_message', 'en', values, [], shown)
    }
    if (v.lang === 'pt') return text(`Tem uma nova mensagem de *${from}* sobre a marcação de ${when}.\nAbra aqui para ler e responder: ${link}`)
    return text(`You have a new message from *${from}* about your booking on ${when}.\nOpen it here to read and reply: ${link}`)
}
