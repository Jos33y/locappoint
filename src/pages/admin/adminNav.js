// admin1: every admin section in one list. adminfix5: the archive is gone.
// The sidebar, the command menu, the keyboard shortcuts
// (G then the letter) and the page title all read from here, so they never disagree.
import {
    BadgeCheck, Ban, Bug, Building2, CalendarCheck, Gauge, Images,
    LifeBuoy, MessagesSquare, PhoneCall, Radar, ShieldCheck, TrendingUp, UserCog,
} from 'lucide-react'

export const ADMIN_GROUPS = [
    { label: null, items: [
        { key: 'overview', label: 'Overview', icon: Gauge, letter: 'O', hint: 'Bookings, answers, demand, what needs a person' },
        { key: 'bookings', label: 'Bookings', icon: CalendarCheck, letter: 'B', hint: 'Every booking, with client contacts' },
        { key: 'businesses', label: 'Businesses', icon: Building2, letter: 'U', hint: 'Stage, page readiness, owners' },
        { key: 'people', label: 'People', icon: UserCog, letter: 'P', hint: 'Owners and clients' },
    ] },
    { label: 'Operations', items: [
        { key: 'support', label: 'Support', icon: LifeBuoy, letter: 'S', count: 'support', hint: 'Tickets, shared chats, actions' },
        { key: 'gallery', label: 'Gallery review', icon: Images, letter: 'G', count: 'gallery', hint: 'First photos and reported photos' },
        { key: 'reliability', label: 'Reliability', icon: ShieldCheck, letter: 'R', hint: 'Blue badge and businesses at risk' },
        { key: 'verification', label: 'Verification', icon: BadgeCheck, letter: 'V', count: 'verification', hint: 'Gold badge requests' },
        { key: 'blocks', label: 'Blocks', icon: Ban, letter: 'K', count: 'blocks', hint: 'Clients blocked by businesses' },
        { key: 'errors', label: 'App errors', icon: Bug, letter: 'E', hint: 'Crashes in the apps and the site' },
    ] },
    { label: 'Growth', items: [
        { key: 'traffic', label: 'Traffic', icon: TrendingUp, letter: 'T', hint: 'Visits to the site, where they come from, what they book' },
        { key: 'demand', label: 'Demand', icon: Radar, letter: 'D', hint: 'What people search for, and where' },
        { key: 'whatsapp', label: 'WhatsApp agent', icon: MessagesSquare, letter: 'W', hint: 'Conversations with the booking assistant' },
        { key: 'calls', label: 'Calls and chat', icon: PhoneCall, letter: 'C', hint: 'Calls held, calls missed, chat answers, contact held back' },
    ] },
]

export const ADMIN_ITEMS = ADMIN_GROUPS.flatMap((g) => g.items.map((i) => ({ ...i, group: g.label })))
export const ADMIN_SECTIONS = ADMIN_ITEMS.map((i) => i.key)
export const ADMIN_LABELS = Object.fromEntries(ADMIN_ITEMS.map((i) => [i.key, i.label]))
export const BY_LETTER = Object.fromEntries(ADMIN_ITEMS.filter((i) => i.letter).map((i) => [i.letter.toLowerCase(), i.key]))
