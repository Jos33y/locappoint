import { Headphones, House, Store, Video } from 'lucide-react'
import { BusinessMark } from '../../brand/BusinessFace'
import { durationLabel, shownPrice } from '../../../services/business'
import { useFirstSlots } from './nextFree'
import '../../../styles/public-page.css'

const isOnline = (service) => (service.modes || []).includes('online')
const priced = (service) => Number(String(service.price ?? 0).replace(',', '.')) > 0

// How the first call or visit happens, in the client's words.
const howLine = (service, name) => {
    const modes = service.modes || ['at_business']
    if (isOnline(service)) {
        if (service.call_via === 'link') return 'Online'
        const ways = service.call_ways?.length ? service.call_ways : ['video', 'audio']
        return ways.length > 1 ? 'Video or audio' : ways[0] === 'audio' ? 'Audio call' : 'Video call'
    }
    if (modes.includes('at_client') && modes.includes('at_business')) return `At ${name} or your place`
    if (modes.includes('at_client')) return 'At your place'
    return `At ${name}`
}

export const firstService = (services) => (services || []).find((s) => s.is_first && !s.is_addon && s.is_active !== false) || null

// "Book a free call first": the service the business offers before the real one, at the top of its
// page, with its next free times. A time books in a tap; More times opens the booking.
export const FirstOffer = ({ business, service, name, week, currency, onBook, onBookAt, preview = false }) => {
    const slots = useFirstSlots({ businessId: business.id, service, week, timeZone: business.timezone || 'Europe/Lisbon', skip: preview || business.is_demo })
    const online = isOnline(service)
    const what = online ? 'call' : 'visit'
    const title = priced(service) ? `Book a ${what} first` : `Book a free ${what} first`
    const sub = service.description?.trim() || `${service.service_name} with ${name}`
    // All on one day: say the day once, then just the times.
    const oneDay = Boolean(slots?.length) && slots.every((s) => s.dateKey === slots[0].dateKey)
    const Badge = online ? (service.call_ways?.length === 1 && service.call_ways[0] === 'audio' ? Headphones : Video) : (service.modes || []).includes('at_client') ? House : Store

    return (
        <section className="lc-pub__offer" aria-labelledby="lc-pub-offer">
            <div className="lc-pub__offer-head">
                <span className="lc-pub__offer-face">
                    <BusinessMark business={business} />
                    <span className="lc-pub__offer-badge" aria-hidden="true"><Badge size={11} /></span>
                </span>
                <div className="lc-pub__offer-what">
                    <h2 id="lc-pub-offer" className="lc-pub__offer-title">{title}</h2>
                    <p className="lc-pub__offer-sub">{sub}</p>
                </div>
            </div>
            <p className="lc-pub__offer-meta">
                <span className="lc-pub__offer-len">{durationLabel(Number(service.duration_minutes) || 0)}</span>
                <span>{howLine(service, name)}</span>
                <span className={priced(service) ? 'is-price' : 'is-free'}>{priced(service) ? shownPrice(service.price, currency) : 'Free, no payment'}</span>
            </p>
            {slots === null && !preview && (
                <div className="lc-pub__offer-times is-loading" aria-hidden="true"><span /><span /><span /></div>
            )}
            {slots?.length > 0 && (
                <div className="lc-pub__offer-slots">
                    {oneDay && <p className="lc-pub__offer-day">{slots[0].day}</p>}
                    <div className="lc-pub__offer-times" role="list" aria-label={oneDay ? `Free times ${slots[0].day.toLowerCase()}` : 'Next free times'}>
                        {slots.map((s) => (
                            <button key={`${s.dateKey}-${s.minutes}`} type="button" role="listitem" className={`lc-pub__offer-time${oneDay ? ' is-time' : ''}`} onClick={() => onBookAt(service, s)} disabled={preview} aria-label={`${s.day} at ${s.time}`}>
                                {!oneDay && <span>{s.day}</span>}
                                <b>{s.time}</b>
                            </button>
                        ))}
                    </div>
                </div>
            )}
            <button type="button" className="lc-pub__offer-more" onClick={() => onBook(service)} disabled={preview}>
                {slots?.length === 0 ? 'See free times' : 'More times'}
            </button>
        </section>
    )
}
