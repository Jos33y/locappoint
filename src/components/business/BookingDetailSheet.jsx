import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Ban, CalendarClock, Check, ChevronRight, Flag, History, House, Lock, Mail, MessageCircle, MessagesSquare, Navigation, Phone, Video } from 'lucide-react'
import { Button, PopAbove, Sheet } from '../ui'
import { useWorkspace } from './WorkspaceContext'
import {
    STATUS_LABEL,
    durationLabel,
    formatDay,
    formatMoney,
    friendlyError,
    getSlots,
    moveBooking,
    setBookingStatus,
    serviceLabel,
    shortTime,
    whatsappLink,
    zonedNow,
} from '../../services/business'
import { toMinutes } from '../../services/dates'
import { loadBookingMoney, paidOnline, payMoney, refundOf, shareLabel } from '../../services/payments'
import { RECEIPT_KIND, loadReceipts, receiptUrl } from '../../services/receipts'
import { TripControl } from './TripControl'
import { CallCard } from '../client/bookings/CallCard'
import { isCallRoom } from '../../services/formats'
import { chatOpen, chatPath, useUnread } from '../../services/chat'
import { callPath, callWindow, visitCallOpen } from '../../services/calls'
import { ReportSheet } from '../support/ReportSheet'
import { ClientBlockSheet } from '../blocks/ClientBlockSheet'
import { bookingBlock } from '../../services/clientBlocks'
import '../../styles/client-blocks.css'
import { canReport } from '../../services/support'
import { shortDay } from '../../services/inbox'
import '../../styles/business/booking-pay.css'
import '../../styles/business/formats.css'
import '../../styles/business/booking-sheet.css'

// Where the booking came from, said the way an owner would.
const SOURCE_LINE = {
    manual: 'Added by you',
    assistant: 'Added by you',
    web: 'Booked online',
    whatsapp: 'Booked on WhatsApp',
    google: 'Booked through Google',
    ai_assistant: 'Booked through an assistant',
}

const ACTIONS = {
    pending: [
        { status: 'confirmed', label: 'Confirm', tone: 'primary', done: 'Booking confirmed' },
        { status: 'cancelled', label: 'Decline', tone: 'danger', done: 'Booking declined' },
    ],
    confirmed: [
        { status: 'completed', label: 'Completed', tone: 'primary', done: 'Marked completed' },
        { status: 'no_show', label: 'No-show', tone: 'secondary', done: 'Marked as no-show' },
        { status: 'cancelled', label: 'Cancel', tone: 'danger', done: 'Booking cancelled' },
    ],
}

// When the booking ends, on the business's clock.
const endClock = (time, minutes) => {
    if (!time || !minutes) return ''
    const total = toMinutes(String(time)) + minutes
    return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

// Completed and no-show only mean something once the visit has started; the database refuses them before.
const hasStarted = (booking, timeZone) => {
    const { dateKey, minutes } = zonedNow(timeZone || 'Europe/Lisbon')
    if (booking.appointment_date !== dateKey) return booking.appointment_date < dateKey
    return toMinutes(booking.appointment_time) <= minutes
}

const BookingDetailSheet = ({ booking, onClose }) => {
    const { business, bookableMembers, isOwner, refreshBookings, notify } = useWorkspace()
    const [moving, setMoving] = useState(false)
    const [move, setMove] = useState(null)
    const [slots, setSlots] = useState([])
    const [otherTime, setOtherTime] = useState(false)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [money, setMoney] = useState(null)
    const [receipts, setReceipts] = useState([])
    const [reporting, setReporting] = useState(false)
    const [blocking, setBlocking] = useState(false)
    const [blocked, setBlocked] = useState(null)

    useEffect(() => {
        setMoving(false)
        setReporting(false)
        setBlocking(false)
        setError('')
        if (booking) {
            setMove({ date: booking.appointment_date, time: '', staffId: booking.staff_id })
            setOtherTime(!booking.service_id)
        }
    }, [booking])

    // Receipts issued for this booking: paid online, refunded, or a visit paid at the place.
    useEffect(() => {
        setReceipts([])
        if (!booking?.id) return undefined
        let cancelled = false
        loadReceipts(booking.id)
            .then((rows) => { if (!cancelled) setReceipts(rows) })
            .catch((err) => console.error('Receipts failed:', err))
        return () => { cancelled = true }
    }, [booking?.id, booking?.status])

    // Whether this client is blocked from booking online (owners only).
    useEffect(() => {
        setBlocked(null)
        if (!booking?.id || !isOwner) return undefined
        let cancelled = false
        bookingBlock(booking.id)
            .then((row) => { if (!cancelled) setBlocked(row || null) })
            .catch(() => { if (!cancelled) setBlocked(null) })
        return () => { cancelled = true }
    }, [booking?.id, isOwner, blocking])

    // Paid online: what was refunded and the rule, so the buttons can say what they give back.
    useEffect(() => {
        setMoney(null)
        if (!paidOnline(booking)) return undefined
        let cancelled = false
        loadBookingMoney([booking.id])
            .then((rows) => { if (!cancelled) setMoney(rows.get(booking.id) || null) })
            .catch((err) => console.error('Booking money failed:', err))
        return () => { cancelled = true }
    }, [booking])

    useEffect(() => {
        if (!moving || !booking?.service_id || !move?.date) return undefined
        let cancelled = false
        getSlots({ businessId: business.id, serviceId: booking.service_id, date: move.date, staffId: move.staffId })
            .then((rows) => { if (!cancelled) setSlots(rows) })
            .catch(() => { if (!cancelled) setSlots([]) })
        return () => { cancelled = true }
    }, [moving, business.id, booking?.service_id, move?.date, move?.staffId])

    // chat2a: the chat, while it is open, and what is unread in it. fix1: guests write in it from
    // their booking link since chat2b, so the owner has it for them too: any booking the client
    // made, or one the business added with the client's email.
    const reachable = Boolean(booking?.client_id || booking?.source !== 'manual' || booking?.client_email)
    const canChat = Boolean(booking) && reachable && chatOpen(booking, business.timezone)
    const unread = useUnread(booking?.id, canChat)

    if (!booking) return null

    // Reporting swaps this sheet for the report, so only one dialog is ever open.
    if (reporting) {
        return (
            <ReportSheet
                booking={booking}
                side="business"
                businessId={business.id}
                title={`${booking.client_name}, ${booking.services?.service_name || 'booking'}, ${shortDay(booking.appointment_date)} at ${shortTime(booking.appointment_time)}`}
                onClose={() => setReporting(false)}
            />
        )
    }

    if (blocking) {
        return <ClientBlockSheet booking={booking} onClose={() => setBlocking(false)} />
    }

    const staff = bookableMembers.find((m) => m.id === booking.staff_id)
    const started = hasStarted(booking, business.timezone)
    const room = isCallRoom(booking)
    const upcoming = booking.status === 'confirmed' && !started
    // callfix1: while a room call runs, the sheet is about joining it; how it went is asked once it ends.
    const roomEnd = room && booking.status === 'confirmed' ? callWindow(booking, business.timezone)?.endsAt : null
    const inCall = Boolean(roomEnd) && started && Date.now() < roomEnd
    // polish1: while the room is open (10 minutes before the start until it closes, added minutes and
    // all) people may be in the call, so the booking is not moved from here.
    const roomWin = room && booking.status === 'confirmed' ? callWindow(booking, business.timezone) : null
    const callLive = Boolean(roomWin) && Date.now() >= roomWin.opensAt && Date.now() < roomWin.closesAt
    const canMove = started && booking.status === 'confirmed' && !callLive
    const actions = (ACTIONS[booking.status] || []).filter((a) => started || !['completed', 'no_show'].includes(a.status))
    const whatsapp = whatsappLink(booking.client_phone)
    const paid = paidOnline(booking)
    const refund = paid ? refundOf({ ...booking, refund: money?.refund }) : null
    const currency = booking.currency || business.currency || 'EUR'
    const price = Number(booking.price ?? booking.services?.price) || 0
    const statusText = booking.status === 'cancelled' && booking.cancelled_by
        ? (booking.cancelled_by === 'client' ? 'Cancelled by the client' : 'Cancelled by you')
        : STATUS_LABEL[booking.status]
    let payHint = ''
    if (paid && booking.status === 'pending') payHint = 'Declining gives the client all they paid back.'
    if (paid && booking.status === 'confirmed') {
        const noShow = money?.policy ? ` A no-show keeps ${shareLabel(money.policy.no_show_keep_pct ?? 50)} for you.` : ''
        payHint = `Cancelling gives the client all they paid back.${noShow}`
    }

    const act = async (action) => {
        setBusy(true)
        setError('')
        try {
            await setBookingStatus(booking.id, action.status)
            refreshBookings()
            notify(action.done)
            onClose()
        } catch (err) {
            setError(friendlyError(err))
        } finally {
            setBusy(false)
        }
    }

    const saveMove = async (event) => {
        event.preventDefault()
        if (!move.time) {
            setError('Pick a new time.')
            return
        }
        setBusy(true)
        setError('')
        try {
            await moveBooking({
                id: booking.id,
                date: move.date,
                time: move.time.length === 5 ? `${move.time}:00` : move.time,
                staffId: move.staffId !== booking.staff_id ? move.staffId : null,
            })
            refreshBookings()
            notify('Booking moved')
            onClose()
        } catch (err) {
            setError(friendlyError(err))
        } finally {
            setBusy(false)
        }
    }

    const name = booking.client_name || 'Client'
    const face = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase()
    const minutesLong = Number(booking.duration_minutes) || 0
    const ends = endClock(booking.appointment_time, minutesLong)
    const where = booking.mode === 'online' ? 'online' : booking.mode === 'at_client' ? 'at the client\'s place' : ''
    const meta = [durationLabel(minutesLong), where, staff && bookableMembers.length > 1 ? `with ${staff.display_name}` : ''].filter(Boolean).join(', ')
    const payLine = paid ? (refund ? (refund.full ? 'Refunded' : 'Part refunded') : 'Paid online') : price > 0 ? 'At the visit' : ''
    const primary = actions.find((a) => a.tone === 'primary')
    const others = actions.filter((a) => a !== primary)
    const reach = [
        whatsapp && { key: 'wa', label: 'WhatsApp', icon: MessageCircle, href: whatsapp, external: true },
        // contact2d: with no number to dial (private) a visit is called through LocAppoint instead.
        booking.client_phone
            ? { key: 'call', label: 'Call', icon: Phone, href: `tel:${booking.client_phone}` }
            : visitCallOpen(booking, business.timezone) && { key: 'call', label: 'Call', icon: Phone, to: callPath({ appointmentId: booking.id }) },
        // chat1a: the booking chat while it is open; otherwise email, for a client the business added.
        canChat
            ? { key: 'chat', label: 'Chat', icon: MessagesSquare, to: chatPath(booking.id), count: unread }
            : booking.client_email && { key: 'mail', label: 'Email', icon: Mail, href: `mailto:${booking.client_email}` },
        booking.client_ref && { key: 'history', label: 'History', icon: History, to: `/portal/clients?client=${encodeURIComponent(booking.client_ref)}` },
    ].filter(Boolean)
    const hasFacts = (booking.mode === 'online' && !room) || booking.mode === 'at_client' || (paid && refund) || receipts.length > 0 || booking.notes

    return (
        <Sheet
            open={Boolean(booking)}
            onClose={onClose}
            title={name}
            subtitle={SOURCE_LINE[booking.source] || 'Booked online'}
            lead={<span className="biz-bks__face" aria-hidden="true">{face}</span>}
        >
            <section className={`biz-bks__card is-${booking.status}`} aria-label="The booking">
                <div className="biz-bks__top">
                    <p className="biz-bks__when">
                        <b className="biz-bks__time">{shortTime(booking.appointment_time)}</b>
                        <span className="biz-bks__day">
                            {formatDay(booking.appointment_date, { weekday: 'short', day: 'numeric', month: 'short' })}{ends ? <>, to <span className="biz-num">{ends}</span></> : ''}
                        </span>
                    </p>
                    <span className={`biz-bks__status is-${booking.status}`}><span className="biz-bks__dot" aria-hidden="true" />{statusText}</span>
                </div>
                <div className="biz-bks__what">
                    <p className="biz-bks__svc">
                        <span className="biz-bks__svc-name">{serviceLabel(booking, 'Service removed')}{Number(booking.people) > 1 ? `, for ${booking.people} people` : ''}</span>
                        {meta && <span className="biz-bks__svc-meta">{meta}</span>}
                    </p>
                    {(price > 0 || paid) && (
                        <p className="biz-bks__price">
                            <b className="biz-num">{formatMoney(price, currency)}</b>
                            {payLine && <span>{payLine}</span>}
                        </p>
                    )}
                    {price === 0 && !paid && <p className="biz-bks__price"><b>Free</b></p>}
                </div>

                {hasFacts && (
                    <dl className="biz-bks__facts">
                        {booking.mode === 'online' && !room && (
                            <div>
                                <dt>Where</dt>
                                <dd className="biz-where">
                                    <Video size={15} aria-hidden="true" />
                                    {booking.meeting_url
                                        ? <a href={booking.meeting_url} target="_blank" rel="noopener noreferrer">Online, open the meeting</a>
                                        : 'Online. Add your meeting link in Services, or send it to the client.'}
                                </dd>
                            </div>
                        )}
                        {booking.mode === 'at_client' && (
                            <div>
                                <dt>Where</dt>
                                <dd className="biz-where biz-where--home">
                                    <span><House size={15} aria-hidden="true" />At the client's place{booking.client_zone ? `, ${booking.client_zone}` : ''}</span>
                                    {['confirmed', 'completed'].includes(booking.status) && booking.client_address ? (
                                        <>
                                            <span className="biz-where__addr">{booking.client_address}</span>
                                            {booking.client_landmark && <span className="biz-where__note">{booking.client_landmark}</span>}
                                            <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([booking.client_address, booking.client_zone].filter(Boolean).join(', '))}`} target="_blank" rel="noopener noreferrer"><Navigation size={14} aria-hidden="true" /> Get directions</a>
                                        </>
                                    ) : booking.status === 'pending' && <span className="biz-where__note">The full address shows once you confirm.</span>}
                                    {Number(booking.travel_fee) > 0 && <span className="biz-where__note">Travel fee {formatMoney(booking.travel_fee, currency)}</span>}
                                    {booking.status === 'confirmed' && <TripControl booking={booking} timeZone={business.timezone} />}
                                </dd>
                            </div>
                        )}
                        {paid && refund && (
                            <div>
                                <dt>Refund</dt>
                                <dd className="biz-paydetail">
                                    {payMoney(refund.amount, currency, true)} back to the client{refund.full ? '' : `, you keep ${payMoney(Math.max(price - refund.amount, 0), currency, true)}`}
                                </dd>
                            </div>
                        )}
                        {receipts.length > 0 && (
                            <div>
                                <dt>Receipts</dt>
                                <dd className="biz-receipts">
                                    {receipts.map((r) => {
                                        const url = receiptUrl(r.token)
                                        const send = whatsappLink(booking.client_phone, `Your ${RECEIPT_KIND[r.kind].toLowerCase()} from ${business.business_name}: ${url}`)
                                        return (
                                            <span key={r.token} className="biz-receipts__row">
                                                <a href={url} target="_blank" rel="noopener noreferrer">{RECEIPT_KIND[r.kind]} {r.number}</a>
                                                {send && <a className="biz-receipts__send" href={send} target="_blank" rel="noopener noreferrer">Send on WhatsApp</a>}
                                            </span>
                                        )
                                    })}
                                </dd>
                            </div>
                        )}
                        {booking.notes && (
                            <div>
                                <dt>Notes</dt>
                                <dd>{booking.notes}</dd>
                            </div>
                        )}
                    </dl>
                )}
            </section>

            {room && <CallCard booking={booking} timeZone={business.timezone} forBusiness />}

            {!moving && (
                <nav className={`biz-bks__reach is-${reach.length}`} aria-label={`Reach ${name}`}>
                    {reach.map(({ key, label, icon: Icon, href, to, external, count }) => (to ? (
                        <Link key={key} className="biz-bks__tile" to={to} onClick={onClose} aria-label={count ? `${label}, ${count} unread` : undefined}>
                            <Icon size={18} aria-hidden="true" />{label}
                            {count > 0 && <span className="ui-count biz-bks__count" aria-hidden="true">{count}</span>}
                        </Link>
                    ) : (
                        <a key={key} className="biz-bks__tile" href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}><Icon size={18} aria-hidden="true" />{label}</a>
                    )))}
                </nav>
            )}
            {!moving && booking.contact_private && (
                <p className="biz-bks__private"><Lock size={14} aria-hidden="true" />{String(name).split(' ')[0]}&apos;s phone and email stay private: they booked through LocAppoint. {canChat ? 'Write to them in the chat; they can share their number there.' : 'They can share their number with you in the booking chat, if they choose.'}</p>
            )}

            {!moving && actions.length > 0 && !inCall && (
                <PopAbove alert={error ? { tone: 'danger', title: error } : null} onClose={() => setError('')}>
                <div className="biz-bks__do">
                    {started && booking.status === 'confirmed' && (
                        <p className="biz-bks__ask">It started at <span className="biz-num">{shortTime(booking.appointment_time)}</span>. How did it go?</p>
                    )}
                    {primary && (
                        <Button size="lg" full loading={busy} onClick={() => act(primary)} icon={primary.status === 'completed' ? Check : undefined}>{primary.label}</Button>
                    )}
                    <div className="biz-bks__pair">
                        {upcoming && !callLive && <button type="button" className="biz-bks__quiet" disabled={busy} onClick={() => setMoving(true)}>Move</button>}
                        {booking.status === 'pending' && <button type="button" className="biz-bks__quiet" disabled={busy} onClick={() => setMoving(true)}>Move</button>}
                        {others.map((action) => (
                            <button key={action.status} type="button" className={`biz-bks__quiet${action.tone === 'danger' ? ' is-danger' : ''}`} disabled={busy} onClick={() => act(action)}>
                                {action.label}
                            </button>
                        ))}
                    </div>
                    {(upcoming || payHint) && (
                        <p className="biz-bks__hint">
                            {upcoming && roomEnd ? <>Completed and no-show open once the call ends at <span className="biz-num">{endClock(booking.appointment_time, booking.duration_minutes)}</span>. </> : ''}
                            {upcoming && !roomEnd ? <>Completed and no-show open once it starts at <span className="biz-num">{shortTime(booking.appointment_time)}</span>. </> : ''}
                            {payHint}
                        </p>
                    )}
                </div>
                </PopAbove>
            )}

            {moving && move && (
                <form className="biz-bks__move" onSubmit={saveMove}>
                    <h3 className="biz-bks__move-title">Move to</h3>
                    <label className="biz-field">
                        <span className="biz-field__label">Date</span>
                        <input
                            className="biz-input"
                            type="date"
                            value={move.date}
                            onChange={(event) => setMove((current) => ({ ...current, date: event.target.value, time: '' }))}
                            required
                        />
                    </label>

                    {isOwner && bookableMembers.length > 1 && (
                        <label className="biz-field">
                            <span className="biz-field__label">With</span>
                            <select
                                className="biz-input"
                                value={move.staffId}
                                onChange={(event) => setMove((current) => ({ ...current, staffId: event.target.value, time: '' }))}
                            >
                                {bookableMembers.map((member) => (
                                    <option key={member.id} value={member.id}>{member.display_name}</option>
                                ))}
                            </select>
                        </label>
                    )}

                    <fieldset className="biz-field">
                        <legend className="biz-field__label">Time</legend>
                        {otherTime ? (
                            <input
                                className="biz-input"
                                type="time"
                                step="300"
                                value={move.time.slice(0, 5)}
                                onChange={(event) => setMove((current) => ({ ...current, time: event.target.value }))}
                                required
                            />
                        ) : slots.length === 0 ? (
                            <p className="biz-bks__hint">No free times in opening hours that day.</p>
                        ) : (
                            <div className="biz-bks__slots" role="radiogroup" aria-label="Free times">
                                {slots.map((slot) => (
                                    <button
                                        key={slot.slot_time}
                                        type="button"
                                        role="radio"
                                        aria-checked={move.time === slot.slot_time}
                                        className="biz-bks__slot"
                                        onClick={() => setMove((current) => ({ ...current, time: slot.slot_time }))}
                                    >
                                        {shortTime(slot.slot_time)}
                                    </button>
                                ))}
                            </div>
                        )}
                        {booking.service_id && (
                            <button
                                type="button"
                                className="biz-bks__link"
                                onClick={() => {
                                    setOtherTime((value) => !value)
                                    setMove((current) => ({ ...current, time: '' }))
                                }}
                            >
                                {otherTime ? 'Show free times' : 'Another time, outside opening hours'}
                            </button>
                        )}
                    </fieldset>

                    {/* clean3b: no time picked is amber, a move that failed red, above Move booking. */}
                    <PopAbove alert={error ? { tone: move.time ? 'danger' : 'warning', title: error } : null} onClose={() => setError('')}>
                    <div className="biz-bks__do">
                        <Button type="submit" size="lg" full loading={busy}>Move booking</Button>
                        <button type="button" className="biz-bks__link biz-bks__link--center" disabled={busy} onClick={() => setMoving(false)}>Keep as is</button>
                    </div>
                    </PopAbove>
                </form>
            )}

            {!moving && blocked && (
                <p className="lc-cbk-note"><Ban size={14} aria-hidden="true" />Blocked from booking you online. Manage it in Clients.</p>
            )}
            {!moving && (canReport(booking) || (isOwner && !blocked && (booking.client_email || booking.client_phone || booking.client_id || booking.contact_private)) || canMove) && (
                <ul className="biz-bks__more">
                    {canMove && (
                        <li><button type="button" className="biz-bks__row" onClick={() => setMoving(true)}><CalendarClock size={16} aria-hidden="true" /><span>Move to another time</span><ChevronRight size={16} aria-hidden="true" /></button></li>
                    )}
                    {canReport(booking) && (
                        <li><button type="button" className="biz-bks__row" onClick={() => setReporting(true)}><Flag size={16} aria-hidden="true" /><span>Report a problem</span><ChevronRight size={16} aria-hidden="true" /></button></li>
                    )}
                    {isOwner && !blocked && (booking.client_email || booking.client_phone || booking.client_id || booking.contact_private) && (
                        <li><button type="button" className="biz-bks__row" onClick={() => setBlocking(true)}><Ban size={16} aria-hidden="true" /><span>Block from booking online</span><ChevronRight size={16} aria-hidden="true" /></button></li>
                    )}
                </ul>
            )}
        </Sheet>
    )
}

export default BookingDetailSheet
