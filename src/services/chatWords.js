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
