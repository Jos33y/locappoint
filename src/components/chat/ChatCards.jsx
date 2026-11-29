import { useEffect, useMemo, useState } from 'react'
import { CalendarClock, CalendarPlus, Check, CircleX, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button, PopAbove } from '../ui'
import { bookingDays, canChange, cancelMyBooking, hasTimeLeft, loadSlots, loadWeek, rescheduleMyBooking } from '../../services/booking'
import { cancelRefund, cutoffLabel, shareLabel } from '../../services/payments'
import { formatMoney, shownPrice, zonedNow } from '../../services/business'
import { clock } from '../../services/hours'
import { shortDay } from '../../services/inbox'
import { useFirstSlots } from '../business/public/nextFree'
import { supabase } from '../../config/supabase'

const firstWord = (name) => String(name || '').split(/\s+/)[0]

// Move: the real free times, a few open days ahead, from the same function the server books with.
// Only the person asking sees this card; the chat is told once the booking actually moves.
export const MoveCard = ({ info, booking, mover = rescheduleMyBooking, onClose }) => {
    const [week, setWeek] = useState(null)
    const [day, setDay] = useState(null)
    const [slots, setSlots] = useState(null)
    const [pick, setPick] = useState(null)
    const [all, setAll] = useState(false)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [done, setDone] = useState(null)
    const tz = info.timezone
    const minutes = Number(info.minutes) || 30
    const who = firstWord(info.staff_name || info.business_name)

    useEffect(() => { loadWeek(info.business_id).then(setWeek).catch(() => setWeek([])) }, [info.business_id])

    const days = useMemo(() => {
        if (!week) return []
        const { minutes: nowMinutes } = zonedNow(tz)
        return bookingDays(tz, week, 21).filter((d) => d.windows.length && (!d.today || hasTimeLeft(d, minutes, nowMinutes))).slice(0, 7)
    }, [week, tz, minutes])

    useEffect(() => { if (days.length && !day) setDay(days[0].key) }, [days, day])

    useEffect(() => {
        if (!day) return undefined
        let cancelled = false
        setSlots(null)
        setPick(null)
        setAll(false)
        const { dateKey, minutes: nowMinutes } = zonedNow(tz)
        loadSlots({ businessId: info.business_id, serviceId: info.service_id, dateKey: day, staffId: info.staff_id, ignore: info.appointment_id, people: info.people, mode: info.mode })
            // On the half hour, as the booking page shows them: a choice, not a wall.
            .then((free) => { if (!cancelled) setSlots(free.filter((m) => (day !== dateKey || m > nowMinutes) && m % 30 === 0)) })
            .catch(() => { if (!cancelled) setSlots([]) })
        return () => { cancelled = true }
    }, [day, info, tz])

    if (booking && !canChange(booking)) {
        return (
            <article className="lc-card is-move" aria-label="Move this booking">
                <p className="lc-card__head"><CalendarClock size={14} aria-hidden="true" />Move to another time</p>
                <p className="lc-card__text">It is too close to the start to move online. Ask {who} here instead.</p>
                <button type="button" className="lc-card__quiet" onClick={onClose}>Close</button>
            </article>
        )
    }

    const move = async () => {
        setBusy(true)
        setError('')
        try {
            await mover({ id: info.appointment_id, dateKey: day, minutes: pick })
            setDone({ day, time: clock(pick) })
        } catch (err) {
            setError(err?.message || 'We could not move it. Try another time.')
        } finally {
            setBusy(false)
        }
    }

    if (done) {
        return (
            <article className="lc-card is-move" aria-label="Moved">
                <p className="lc-card__ok"><Check size={14} aria-hidden="true" />Moved to {shortDay(done.day)}, <span className="lc-card__num">{done.time}</span>. {who} was told.</p>
            </article>
        )
    }

    return (
        <article className="lc-card is-move" aria-label="Move this booking">
            <p className="lc-card__head"><CalendarClock size={14} aria-hidden="true" />Move to another time</p>
            {week && days.length === 0 && <p className="lc-card__text">No free days in the next three weeks. Ask here instead.</p>}
            {days.length > 0 && (
                <div className="lc-card__days" role="radiogroup" aria-label="Day">
                    {days.map((d) => (
                        <button key={d.key} type="button" role="radio" aria-checked={day === d.key} className="lc-card__day" onClick={() => setDay(d.key)}>
                            <span>{d.today ? 'Today' : d.date.toLocaleDateString('en-GB', { weekday: 'short' })}</span>
                            <b className="lc-card__num">{d.date.getDate()}</b>
                        </button>
                    ))}
                </div>
            )}
            {day && slots === null && <div className="lc-card__times is-loading" aria-hidden="true"><span /><span /><span /><span /></div>}
            {slots?.length === 0 && <p className="lc-card__text">Nothing free that day for {minutes} min{info.staff_name ? ` with ${firstWord(info.staff_name)}` : ''}. Try another day.</p>}
            {slots?.length > 0 && (
                <div className="lc-card__times" role="radiogroup" aria-label="Free times">
                    {(all ? slots : slots.slice(0, 8)).map((m) => (
                        <button key={m} type="button" role="radio" aria-checked={pick === m} className="lc-card__time" onClick={() => setPick(m)}>{clock(m)}</button>
                    ))}
                </div>
            )}
            {slots?.length > 8 && !all && (
                <button type="button" className="lc-card__link" onClick={() => setAll(true)}>Show all {slots.length} times</button>
            )}
            {/* clean3b: a move or cancel that failed rises above the card's buttons. */}
            <PopAbove alert={error ? { tone: 'danger', title: error } : null} onClose={() => setError('')}>
            <div className="lc-card__do">
                <button type="button" className="lc-card__quiet" onClick={onClose}>Keep it</button>
                <Button size="sm" disabled={pick === null} loading={busy} onClick={move}>{pick === null ? 'Pick a time' : `Move to ${clock(pick)}`}</Button>
            </div>
            </PopAbove>
            <p className="lc-card__note">Only you see this card.</p>
        </article>
    )
}

// Cancel: the booking's own policy, in money, before anything happens.
export const CancelCard = ({ info, booking, canceller = cancelMyBooking, onClose }) => {
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [done, setDone] = useState(false)
    const who = firstWord(info.staff_name || info.business_name)

    if (!booking) return <article className="lc-card is-cancel" aria-busy="true"><div className="lc-card__times is-loading" aria-hidden="true"><span /><span /></div></article>
    if (done) return <article className="lc-card is-cancel"><p className="lc-card__ok"><Check size={14} aria-hidden="true" />Cancelled. {who} was told.</p></article>

    if (!canChange(booking)) {
        return (
            <article className="lc-card is-cancel" aria-label="Cancel this booking">
                <p className="lc-card__head"><CircleX size={14} aria-hidden="true" />Cancel this booking</p>
                <p className="lc-card__text">It is too close to the start to cancel online. Tell {who} here, so the time is not held for you.</p>
                <button type="button" className="lc-card__quiet" onClick={onClose}>Close</button>
            </article>
        )
    }

    const { dateKey: nowKey, minutes: nowMinutes } = zonedNow(info.timezone)
    const refund = cancelRefund(booking, { nowKey, nowMinutes })
    const cancel = async () => {
        setBusy(true)
        setError('')
        try {
            await canceller(info.appointment_id)
            setDone(true)
        } catch (err) {
            setError(err?.message || 'We could not cancel it. Try again.')
        } finally {
            setBusy(false)
        }
    }

    return (
        <article className="lc-card is-cancel" aria-label="Cancel this booking">
            <p className="lc-card__head"><CircleX size={14} aria-hidden="true" />Cancel this booking</p>
            <p className="lc-card__text">
                {!refund ? 'Nothing was paid online, so there is nothing to refund.'
                    : refund.free ? 'You are inside the free cancellation window, so everything comes back.'
                        : `Free cancellation ended ${cutoffLabel(refund.cutoff)}, so ${info.business_name} keeps ${shareLabel(refund.keepPct)}.`}
            </p>
            {refund && (
                <dl className="lc-card__money">
                    <dt>Paid</dt><dd className="lc-card__num">{formatMoney(refund.total, refund.currency)}</dd>
                    <dt>Back to you</dt><dd className="lc-card__num is-strong">{formatMoney(refund.amount, refund.currency)}</dd>
                </dl>
            )}
            <PopAbove alert={error ? { tone: 'danger', title: error } : null} onClose={() => setError('')}>
            <div className="lc-card__do is-pair">
                <button type="button" className="lc-card__keep" onClick={onClose}>Keep it</button>
                <button type="button" className="lc-card__danger" disabled={busy} onClick={cancel}>{busy ? 'Cancelling' : 'Cancel booking'}</button>
            </div>
            </PopAbove>
            <p className="lc-card__note">Only you see this card. {who} sees your message.</p>
        </article>
    )
}

const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}${String(m % 60).padStart(2, '0')}`

// "Book the real service": sent by the business; the client sees its next free times and books.
export const OfferCard = ({ m, info, mine }) => {
    const p = m.payload || {}
    const [week, setWeek] = useState(null)
    useEffect(() => { if (!mine && p.business_id) loadWeek(p.business_id).then(setWeek).catch(() => setWeek([])) }, [mine, p.business_id])
    const service = useMemo(() => (p.service_id ? { id: p.service_id } : null), [p.service_id])
    const slots = useFirstSlots({ businessId: p.business_id, service, week, timeZone: p.timezone || info.timezone, skip: mine })
    const where = (p.modes || []).includes('online') ? 'online' : (p.modes || []).includes('at_client') ? 'at your place' : `at ${info.business_name}`

    return (
        <article className="lc-card is-offer" aria-label={`${m.sender_name || info.business_name} suggests ${p.service_name}`}>
            <p className="lc-card__head"><Sparkles size={14} aria-hidden="true" />{mine ? 'You suggested' : `${firstWord(m.sender_name || info.business_name)} suggests`}</p>
            <h3 className="lc-card__title">{p.service_name}</h3>
            <p className="lc-card__meta">
                <span><span className="lc-card__num">{p.duration_minutes}</span> min, {where}</span>
                <b className="lc-card__price">{shownPrice(p.price, p.currency || 'EUR')}</b>
            </p>
            {mine ? (
                <p className="lc-card__note">{firstWord(info.client_name)} sees its free times here and books in a tap.</p>
            ) : (
                <>
                    {slots === null && <div className="lc-card__times is-loading" aria-hidden="true"><span /><span /><span /></div>}
                    {slots?.length > 0 && (
                        <div className="lc-card__times is-three" role="list" aria-label="Next free times">
                            {slots.map((s) => (
                                <Link key={`${s.dateKey}-${s.minutes}`} role="listitem" className="lc-card__time is-stack" to={`/${p.slug}?book=${p.service_id}.${s.dateKey}.${hhmm(s.minutes)}`}>
                                    <span>{s.day}</span>{s.time}
                                </Link>
                            ))}
                        </div>
                    )}
                    <Link className="lc-card__link" to={`/${p.slug}`}>
                        <CalendarPlus size={14} aria-hidden="true" />{slots?.length === 0 ? 'See free times' : 'Another day'}
                    </Link>
                </>
            )}
        </article>
    )
}

// The business picks which service to suggest.
export const OfferPicker = ({ info, onSend, onClose }) => {
    const [services, setServices] = useState(null)
    const [busy, setBusy] = useState(null)
    const [error, setError] = useState('')

    useEffect(() => {
        let cancelled = false
        supabase.from('services').select('id, service_name, price, duration_minutes, is_addon, sort_order')
            .eq('business_id', info.business_id).eq('is_active', true).order('sort_order')
            .then(({ data }) => { if (!cancelled) setServices((data || []).filter((s) => !s.is_addon)) })
        return () => { cancelled = true }
    }, [info.business_id])

    const send = async (s) => {
        setBusy(s.id)
        setError('')
        try { await onSend(s.id) } catch (err) { setError(err?.message || 'We could not send it.') } finally { setBusy(null) }
    }

    return (
        <article className="lc-card is-offer" aria-label="Suggest a service">
            <p className="lc-card__head"><Sparkles size={14} aria-hidden="true" />Suggest the real service</p>
            <p className="lc-card__text">{firstWord(info.client_name)} gets it here with your free times, and books in a tap.</p>
            {services === null && <div className="lc-card__times is-loading" aria-hidden="true"><span /><span /></div>}
            {services?.length > 0 && (
                <ul className="lc-card__list">
                    {services.map((s) => (
                        <li key={s.id}>
                            <button type="button" className="lc-card__row" disabled={Boolean(busy)} onClick={() => send(s)}>
                                <span className="lc-card__row-name">{s.service_name}</span>
                                <span className="lc-card__row-meta"><span className="lc-card__num">{s.duration_minutes}</span> min</span>
                                <b className="lc-card__row-price">{busy === s.id ? 'Sending' : shownPrice(s.price, info.currency || 'EUR')}</b>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            {error && <p className="lc-card__error" role="alert">{error}</p>}
            <button type="button" className="lc-card__quiet" onClick={onClose}>Close</button>
        </article>
    )
}
