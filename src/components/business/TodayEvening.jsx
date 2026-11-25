import { Link } from 'react-router-dom'
import { CalendarDays, MessageCircle } from 'lucide-react'
import { DayRing } from './DayRing'
import { RollMoney } from './Rolling'
import { bookingStart, minutesToLabel } from '../../services/business'
import { pageUrl } from '../../services/links'
import { parseDateKey } from '../../services/dates'

// Free stretches in a day, each long enough for the shortest service.
export const freeGaps = (windows, bookings, length = 30) => {
    const busy = bookings
        .filter((b) => ['pending', 'confirmed'].includes(b.status))
        .map((b) => [bookingStart(b), bookingStart(b) + (Number(b.duration_minutes) || 0)])
        .sort((a, b) => a[0] - b[0])
    const starts = []
    windows.forEach(([a, b]) => {
        let cursor = a
        busy.forEach(([from, to]) => {
            if (to <= cursor || from >= b) return
            if (from - cursor >= length) starts.push([cursor, from])
            cursor = Math.max(cursor, to)
        })
        if (b - cursor >= length) starts.push([cursor, b])
    })
    return starts
}

// Free time as a few words: "9 hours free", "90 min free". Short, so the card head never breaks.
export const freeWords = (free) => {
    const total = free.reduce((s, [a, b]) => s + (b - a), 0)
    if (total <= 0) return 'fully booked'
    if (total < 120) return `${total} min free`
    return `${Math.round(total / 60)} hours free`
}

// After closing: the day on paper. What it made, how full it was, what went wrong.
export const DaySlip = ({ dateKey, bookings, hours, staff, figures, money, country, visits, online }) => (
    <section className="biz-slip" aria-label="Today in full">
        <div className="biz-slip__top">
            <DayRing dateKey={dateKey} bookings={bookings} hours={hours} staff={staff} figures={figures} money={money} country={country} centre="pct" paper size={112} />
            <div className="biz-slip__figure">
                <span className="biz-slip__label">Today, in full</span>
                <b className="biz-slip__money biz-num"><RollMoney value={figures.earned} country={country} /></b>
                <span className="biz-slip__label">{visits === 1 ? 'earned from 1 visit' : `earned from ${visits} visits`}</span>
            </div>
        </div>
        <dl className="biz-slip__rows">
            <div><dt>Booked online</dt><dd className="biz-num">{online}</dd></div>
            <div><dt>No-shows</dt><dd className="biz-num">{figures.lost > 0 ? money(figures.lost) : 'None'}</dd></div>
            {figures.toCome > 0 && <div><dt>Still to confirm or mark</dt><dd className="biz-num">{money(figures.toCome)}</dd></div>}
        </dl>
    </section>
)

// The next open day (tomorrow, or a later day named in title) brought forward after closing: one wide
// panel with its ring, the day's facts, its free times and the two things worth doing tonight. Anything
// waiting on the owner (aside) sits at its end.
export const Tomorrow = ({ business, dateKey, rows, windows, free, title = 'Tomorrow', ring = null, aside = null }) => {
    const first = rows[0]
    const shown = free.slice(0, 2).map(([a, b]) => `${minutesToLabel(a)} to ${minutesToLabel(b)}`)
    const day = title === 'Tomorrow' ? 'tomorrow' : `on ${title}`
    const text = `Free ${day} at ${business.business_name}: ${shown.join(' and ')}. Book here: ${pageUrl(business.slug, 'wa')}`
    // The weekday is said once: in the title when the next open day is a later one, in the date for tomorrow.
    const date = parseDateKey(dateKey).toLocaleDateString('en-GB', title === 'Tomorrow' ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long' })
    const open = windows.length > 0
    return (
        <section className="biz-ovpanel biz-ahead" aria-labelledby="tomorrow-title">
            {ring && open && <div className="biz-ahead__ring">{ring}</div>}
            <div className="biz-tomorrow">
                <header className="biz-tomorrow__head">
                    <h2 id="tomorrow-title" className="biz-ov__h2">{title}</h2>
                    <span className="biz-tomorrow__date">
                        {date}{open && <>, open <b className="biz-num">{minutesToLabel(windows[0][0])}</b> to <b className="biz-num">{minutesToLabel(windows[windows.length - 1][1])}</b></>}
                    </span>
                </header>
                {!open ? (
                    <p className="biz-tomorrow__text">No opening hours in the week ahead. Clients cannot book until you set them.</p>
                ) : (
                    <p className="biz-tomorrow__text">
                        {first
                            ? <>First at <b className="biz-num">{first.appointment_time.slice(0, 5)}</b> with {first.client_name}{first.services?.service_name ? `, ${first.services.service_name}` : ''}.</>
                            : <>Nothing booked yet.</>}
                        {free.length === 0 && ' Every time is taken.'}
                    </p>
                )}
                {open && free.length > 0 && (
                    <div className="biz-tomorrow__free">
                        <span className="biz-tomorrow__fill">{freeWords(free)}</span>
                        <ul className="biz-tomorrow__chips" aria-label="Free times">
                            {free.slice(0, 3).map(([a, b]) => (
                                <li key={a}><b className="biz-num">{minutesToLabel(a)}</b> to <b className="biz-num">{minutesToLabel(b)}</b></li>
                            ))}
                            {free.length > 3 && <li className="is-more">{free.length - 3} more</li>}
                        </ul>
                    </div>
                )}
                <div className="biz-tomorrow__actions">
                    {open && shown.length > 0 && (
                        <a className="btn btn--primary" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">
                            <MessageCircle size={16} aria-hidden="true" /> <span>Share free times</span>
                        </a>
                    )}
                    <Link className="btn btn--secondary" to={`/portal/calendar?date=${dateKey}`}>
                        <CalendarDays size={16} aria-hidden="true" /> <span>View in calendar</span>
                    </Link>
                </div>
            </div>
            {aside && <div className="biz-ahead__aside">{aside}</div>}
        </section>
    )
}
