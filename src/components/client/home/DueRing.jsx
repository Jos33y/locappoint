import { parseDateKey } from '../../../services/dates'

// 11 Dec, as the rest of the card writes dates.
const shortDate = (key) => parseDateKey(String(key).slice(0, 10)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

// again2: when you are due back, as a ring, the client's own cousin of the owner's Day Ring. The ring
// fills from the last visit towards the due day; the middle says how many days are left. Due or past
// it, the ring is full and amber. Read with the line beside it: the due date and how often you come.
const R = 26
const LEN = 2 * Math.PI * R

const daysBetween = (a, b) => Math.round((parseDateKey(b) - parseDateKey(a)) / 86400000)

export const dueState = (rhythm) => {
    if (!rhythm?.due_date || !rhythm.last_date) return null
    const today = rhythm.today
    const left = daysBetween(today, rhythm.due_date)
    const span = Math.max(1, daysBetween(rhythm.last_date, rhythm.due_date))
    const done = Math.min(1, Math.max(0, daysBetween(rhythm.last_date, today) / span))
    return { left, done: left <= 0 ? 1 : done, due: left <= 0 }
}

// How often, in the words people use: every 4 weeks, every 10 days.
export const everyLabel = (gap) => {
    const g = Number(gap)
    if (!g) return ''
    if (g >= 7 && Math.abs(g / 7 - Math.round(g / 7)) <= 0.15) return Math.round(g / 7) === 1 ? 'Every week' : `Every ${Math.round(g / 7)} weeks`
    return `Every ${g} days`
}

export const DueRing = ({ rhythm }) => {
    const s = dueState(rhythm)
    if (!s) return null
    const big = s.due ? (s.left === 0 ? 'Today' : 'Due') : String(s.left)
    const small = s.due ? '' : s.left === 1 ? 'day' : 'days'
    const label = s.due
        ? (s.left === 0 ? 'Due today' : `Due since ${shortDate(rhythm.due_date)}`)
        : `Due in ${s.left} ${small}, on ${shortDate(rhythm.due_date)}`
    return (
        <svg className={`lc-again__ring${s.due ? ' is-due' : ''}`} width="64" height="64" viewBox="0 0 64 64" role="img" aria-label={label}>
            <circle className="lc-again__ringtrack" cx="32" cy="32" r={R} />
            <circle className="lc-again__ringfill" cx="32" cy="32" r={R} strokeDasharray={`${(LEN * s.done).toFixed(1)} ${LEN.toFixed(1)}`} transform="rotate(-90 32 32)" />
            <text className={`lc-again__ringbig${small ? '' : ' is-word'}`} x="32" y={small ? 33 : 37} textAnchor="middle">{big}</text>
            {small && <text className="lc-again__ringsmall" x="32" y="45" textAnchor="middle">{small}</text>}
        </svg>
    )
}

export const dueLine = (rhythm) => {
    const s = dueState(rhythm)
    if (!s) return ''
    const when = s.due ? (s.left === 0 ? 'Due today.' : `Due since ${shortDate(rhythm.due_date)}.`) : `Due ${shortDate(rhythm.due_date)}.`
    const every = rhythm.recent?.length >= 2 ? everyLabel(rhythm.gap_days) : ''
    return every ? `${when} ${every}.` : when
}
