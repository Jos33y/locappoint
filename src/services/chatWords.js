// chat1b: spotting a wish to move or cancel in a chat message, so the chat can offer the card at
// once. Plain words in English, Portuguese and Nigerian Pidgin; the AI understanding comes later.
// It only ever offers a card: nothing moves or cancels until the person taps.

const CANCEL = [
    /\bcancel+(ed|ing|led|ling|lation)?\b/i,
    /\bcan'?t make it\b/i, /\bcannot make it\b/i, /\bwon'?t (be able to )?make it\b/i, /\bnot (be )?able to come\b/i,
    /\bcancelar\b/i, /\bdesmarcar\b/i, /\bn[aã]o (vou )?(posso|consigo) ir\b/i,
    /\bi no (fit|go fit) come\b/i, /\bi no go (fit )?make am\b/i, /\bmake we cancel\b/i,
]
const MOVE = [
    /\b(re)?schedul(e|ing)\b/i, /\bmove (it|the booking|my booking|the appointment|to)\b/i, /\bchange (the )?(time|day|date)\b/i,
    /\banother (time|day)\b/i, /\b(later|earlier) (time|slot)\b/i, /\bpush (it )?(back|forward)\b/i, /\bpostpone\b/i,
    /\bremarcar\b/i, /\bmudar (a )?(hora|data|dia)\b/i, /\boutro dia\b/i, /\badiar\b/i,
    /\bshift am\b/i, /\bmake we shift\b/i, /\bchange am\b/i,
]

export const spotIntent = (text) => {
    const t = String(text || '')
    if (MOVE.some((r) => r.test(t))) return 'move'
    if (CANCEL.some((r) => r.test(t))) return 'cancel'
    return null
}

// contact2a: phone numbers, emails, handles and links to other apps are not sent in the booking chat,
// so a booking found on LocAppoint stays on it. The same rules run on the server (chat_has_contact),
// which has the last word; this copy warns while typing, before anything is sent.
const NUMBER_WORDS = /\b(zero|oh|nought|one|two|three|four|five|six|seven|eight|nine|um|uma|dois|duas|tres|três|quatro|cinco|seis|sete|oito|nove|double|triple)\b/g
const WORD_DIGITS = [
    [/\b(zero|oh|nought)\b/g, '0'], [/\b(one|um|uma)\b/g, '1'], [/\b(two|dois|duas)\b/g, '2'], [/\b(three|tres|três)\b/g, '3'],
    [/\b(four|quatro)\b/g, '4'], [/\b(five|cinco)\b/g, '5'], [/\b(six|seis)\b/g, '6'], [/\b(seven|sete)\b/g, '7'],
    [/\b(eight|oito)\b/g, '8'], [/\b(nine|nove)\b/g, '9'],
]

export const findContact = (text) => {
    let v = String(text || '').toLowerCase()
    if (/[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}/.test(v)) return 'email'
    if (/(wa\.me|whatsapp\.com|chat\.whatsapp|t\.me\/|telegram\.(me|org)|instagram\.com|instagr\.am|facebook\.com|fb\.com|fb\.me|m\.me\/|tiktok\.com|snapchat\.com|twitter\.com|x\.com\/)/.test(v)) return 'link'
    if (/(^|[^a-z0-9._])@[a-z_][a-z0-9_.]{2,}/.test(v)) return 'handle'
    if (/\b(ig|insta|instagram|snap|snapchat|telegram|tiktok|twitter)\b\s*:\s*@?[a-z0-9_.]{3,}/.test(v)) return 'handle'
    if ((v.match(NUMBER_WORDS) || []).length >= 7) return 'phone'
    v = v.replace(/\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/g, ' ').replace(/\b\d{1,2}[:h.]\d{2}\b/g, ' ')
    for (const [re, d] of WORD_DIGITS) v = v.replace(re, d)
    v = v.replace(/\btriple\s*(\d)/g, '$1$1$1').replace(/\bdouble\s*(\d)/g, '$1$1')
    v = v.replace(/(\d)[\s.()_-]+(?=[\d+])/g, '$1')
    return /\d{9,}/.test(v) || /\+\d{7,}/.test(v) ? 'phone' : null
}

export const CONTACT_NOTE = "Phone numbers, emails and links to other apps can't be sent here. It keeps both of you safe, and nothing leaves LocAppoint."
