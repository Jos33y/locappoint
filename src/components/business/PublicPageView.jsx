import { useEffect, useRef, useState } from 'react'
import { MessageCircle, Navigation } from 'lucide-react'
import { Button } from '../ui'
import { Mark, Wordmark } from './Brand'
import { BusinessCover, BusinessMark } from '../brand/BusinessFace'
import CityPattern from '../brand/CityPattern'
import { LIGHT_WORLDS, patternOf, worldOf } from '../brand/world'
import { useNow } from './ShopClock'
import { BookBar, DoorSign } from './public/DoorSign'
import { TicketPreview } from './public/TicketPreview'
import PinMark from '../common/PinMark'
import { PublicMenu } from './public/PublicMenu'
import { FirstOffer, firstService } from './public/FirstOffer'
import { PublicHours } from './public/PublicHours'
import { PublicFind } from './public/PublicFind'
import { PublicGallery } from './public/PublicGallery'
import { PublicReviews, RatingLine } from '../reviews/PublicReviews'
import { zonedNow } from '../../services/business'
import { parseDateKey } from '../../services/dates'
import { categoryLabel } from '../../constants/categories'
import { TrustLine } from '../trust/Trust'
import { areaName } from './public/area'
import { WEEK, clock } from '../../services/hours'
import '../../styles/public-page.css'
import { countryLabel, currencyOf } from '../../constants/countries'

export const openStatus = (week, timeZone) => {
    if (!week || !week.some((day) => day.length > 0)) return null
    const { dateKey, minutes } = zonedNow(timeZone || 'Europe/Lisbon')
    const today = parseDateKey(dateKey).getDay()
    const current = week[today].find((w) => minutes >= w.start && minutes < w.end)
    if (current) return { open: true, text: `Until ${clock(current.end)}` }
    const later = week[today].find((w) => w.start > minutes)
    if (later) return { open: false, text: `Opens today at ${clock(later.start)}` }
    for (let i = 1; i <= 7; i++) {
        const dow = (today + i) % 7
        if (week[dow].length > 0) {
            const day = i === 1 ? 'tomorrow' : WEEK.find((d) => d.dow === dow).long
            return { open: false, text: `Opens ${day} at ${clock(week[dow][0].start)}` }
        }
    }
    return null
}

const mapsLink = (address, city) =>
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([address, city].filter(Boolean).join(', '))}`

const CITY_NAME = { porto: 'Porto', lagos: 'Lagos', lisbon: 'Lisbon' }
// setup2: before a town is picked, the page names the country, never a city it is not in.
const placeOf = (business, world) => business.city || countryLabel(business.country) || CITY_NAME[world]

// A business that only meets clients by video call: every bookable service is online only, or the
// owner wrote Online as the address. It has no door to find and no neighbourhood to name.
const onlineOnly = (business, services) => {
    if (business.address?.trim().toLowerCase() === 'online') return true
    const real = services.filter((s) => !s.is_addon && s.is_active !== false)
    return real.length > 0 && real.every((s) => (s.modes || []).length > 0 && s.modes.every((m) => m === 'online'))
}

// The page closes where it opened: in the business's city, with its tile.
const CityFoot = ({ business, name }) => {
    const world = worldOf(business)
    const pattern = patternOf(business)
    return (
        <footer className={`lc-pub__city is-${pattern}${LIGHT_WORLDS.has(pattern) ? ' is-light' : ''}`}>
            <span className="lc-pub__cityband" aria-hidden="true"><CityPattern world={pattern} centred /></span>
            <span className="lc-pub__citymark" aria-hidden="true"><BusinessMark business={business} /></span>
            <p className="lc-pub__citytext">
                <b>{name} takes bookings on LocAppoint in {placeOf(business, world)}.</b>
                <span>Reminders before your visit, and a link to move or cancel.</span>
            </p>
        </footer>
    )
}

// bookOnWhatsApp: the link that opens the LocAppoint WhatsApp with the business named, once WhatsApp is live.
// nextFree: the next real free time (useNextFree); onBookNext opens the booking at that time.
// onBookAt(service, slot) opens the booking for the service offered first, at one of its free times.
export const PublicPageView = ({ business, services, week, preview = false, onBook, reviews, photos = null, onMoreReviews, trust = null, bookOnWhatsApp = null, nextFree = null, onBookNext, onBookAt, bookBar = true }) => {
    const name = business.business_name?.trim() || 'Your business'
    const timeZone = business.timezone || 'Europe/Lisbon'
    const now = useNow(timeZone)
    const online = onlineOnly(business, services)
    // onboard1: a business that only goes to clients (or online) keeps its street private: no address, no Directions.
    const door = services.filter((s) => !s.is_addon && s.is_active !== false).some((s) => !(s.modes || []).length || s.modes.includes('at_business'))
    const address = online || !door ? null : business.address?.trim()
    const maps = address ? mapsLink(address, business.city) : null
    const hasHours = Boolean(week && week.some((day) => day.length > 0))
    const trade = categoryLabel(business.category, business.category_detail)
    const where = online
        ? [trade, business.city && `online from ${business.city}`].filter(Boolean).join(', ')
        : [trade, [areaName(business.neighbourhood), business.city].filter(Boolean).join(', ')].filter(Boolean).join(' in ')
    const bookable = !preview && !business.is_demo && Boolean(onBook) && services.some((s) => !s.is_addon)
    const toMenu = () => document.getElementById('lc-pub-menu')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    const world = worldOf(business)
    const currency = business.currency || currencyOf(business.country)
    const firstTicket = bookable && nextFree && reviews && reviews.count === 0
    const first = firstService(services)
    // The phone bar takes over once the door sign has scrolled up out of view.
    const pageRef = useRef(null)
    const [doorGone, setDoorGone] = useState(false)
    useEffect(() => {
        const door = pageRef.current?.querySelector('.lc-door')
        if (!door || !bookable || typeof IntersectionObserver === 'undefined') return undefined
        const watch = new IntersectionObserver(([seen]) => setDoorGone(!seen.isIntersecting && seen.boundingClientRect.top < 0))
        watch.observe(door)
        return () => watch.disconnect()
    }, [bookable])

    return (
        <article ref={pageRef} className={`lc-pub${preview ? ' lc-pub--preview' : ''}${bookable ? ' has-bookbar' : ''}`} inert={preview || undefined}>
            <div className={`lc-pub__cover${business.banner_url ? '' : ' is-city'}`}>
                <BusinessCover business={business} />
                <span className="lc-pub__badge" aria-hidden="true"><PinMark /></span>
            </div>

            <div className="lc-pub__body">
                <header className="lc-pub__head">
                    <span className={`lc-pub__logo${business.logo_url ? '' : ' is-tile'}`}>
                        <BusinessMark business={business} />
                    </span>
                    <div className="lc-pub__id">
                        <h1 className="lc-pub__name">{name}</h1>
                        {where && <p className="lc-pub__where">{where}</p>}
                        <RatingLine reviews={reviews} />
                        <TrustLine trust={trust} className="lc-pub__trust" />
                    </div>
                </header>

                {(hasHours && now) || bookable ? (
                    <aside className="lc-pub__aside">
                        <DoorSign
                            world={patternOf(business)}
                            week={hasHours ? week : null}
                            now={now}
                            timeZone={timeZone}
                            city={business.city || String(timeZone).split('/').pop().replace(/_/g, ' ')}
                            nextFree={nextFree}
                            onBookNext={onBookNext}
                            onPickService={toMenu}
                            bookable={bookable}
                        />
                        {bookOnWhatsApp && !business.is_demo && !preview && (
                            <div className="lc-pub__wabook">
                                <Button variant="secondary" icon={MessageCircle} full href={bookOnWhatsApp} target="_blank" rel="noopener noreferrer">Book on WhatsApp</Button>
                                <p>Say what you need and when. Our assistant books it with {name}.</p>
                            </div>
                        )}
                    </aside>
                ) : null}

                {/* contact1: no phone or WhatsApp to the business here. Clients book, and then write to the
                    business in the booking's chat; questions before booking go to Book on WhatsApp. */}
                {maps && (
                    <div className="lc-pub__actions">
                        <Button variant="secondary" size="sm" icon={Navigation} href={maps} target="_blank" rel="noopener noreferrer">Get directions</Button>
                    </div>
                )}

                <div className="lc-pub__main">
                    {business.is_demo && !preview && (
                        <p className="lc-pub__demo" role="note">This is a demo business that shows how LocAppoint works. Please do not book it for a real visit.</p>
                    )}
                    {business.description?.trim() && <p className="lc-pub__about">{business.description.trim()}</p>}
                    {first && (onBookAt || preview) && (
                        <FirstOffer business={business} service={first} name={name} week={week} currency={currency} onBook={onBook || (() => {})} onBookAt={onBookAt || (() => {})} preview={preview || business.is_demo} />
                    )}
                    <PublicMenu services={services} preview={preview} onBook={onBook} currency={currency} />
                    {photos?.length > 0 && <PublicGallery photos={photos} services={services} currency={currency} onBook={bookable ? onBook : null} preview={preview} />}
                    {firstTicket && <TicketPreview business={business} name={name} nextFree={nextFree} currency={currency} />}
                    {(hasHours || address || online) && (
                        <div className="lc-pub__visit">
                            {hasHours && <PublicHours week={week} todayDow={now?.dow} />}
                            {(address || online) && <PublicFind business={business} href={maps} online={online} />}
                        </div>
                    )}
                    <PublicReviews reviews={reviews} name={name} onMore={onMoreReviews} />
                </div>
            </div>

            {!preview && <CityFoot business={business} name={name} />}

            {preview && (
                <footer className="lc-pub__foot">
                    <Mark size={18} />
                    <span>Bookings by <Wordmark /></span>
                </footer>
            )}

            {bookable && bookBar && <BookBar shown={doorGone} nextFree={nextFree} onBookNext={onBookNext} onPickService={toMenu} />}
        </article>
    )
}
