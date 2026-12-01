import { CalendarClock, Flag, Globe2, House, MessagesSquare, Navigation, Phone, Video, X } from 'lucide-react'
import { Button, PopAbove } from '../../ui'
import { BookingTicket } from '../../booking/sheet/BookingTicket'
import { AddToCalendar } from '../../booking/AddToCalendar'
import { parseDateKey, toMinutes } from '../../../services/dates'
import { bookingPrice, canChange, monthShort } from '../../../services/booking'
import { whenLabel } from '../NextBooking'
import { PaidRule, ReceiptLinks } from './PaymentNote'
import { LiveTrip } from './LiveTrip'
import { paidQuote } from '../../../services/payments'
import { isCallRoom, isHomeVisit, isOnlineBooking, joinLink, visitPlace, withPeople, yourTime } from '../../../services/formats'
import { callPath, visitCallOpen } from '../../../services/calls'
import { CallCard } from './CallCard'
import { chatLinkPath, chatOpen, chatPath, useUnread } from '../../../services/chat'
import '../../../styles/client/client-bookings.css'
import '../../../styles/client/formats.css'

const mapsLink = (address, city) =>
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([address, city].filter(Boolean).join(', '))}`

const movedLabel = (value) => {
    const [dateKey, time] = String(value).split(/[T ]/)
    const date = parseDateKey(dateKey)
    if (!date) return null
    return `${date.toLocaleDateString('en-GB', { weekday: 'short' })} ${date.getDate()} ${monthShort(date)} at ${(time || '').slice(0, 5)}`
}

// alert: what a press on this booking's buttons came back with (Change time could not load times),
// shown above them (clean3b).
export const UpcomingBooking = ({ booking, token = null, lead = false, focused = false, onCancel, onMove, onReport, alert = null, onAlertClose = null }) => {
    const business = booking.businesses || {}
    const service = { ...booking.services, service_name: withPeople(booking.services?.service_name || 'Booking', booking.people), duration_minutes: booking.duration_minutes || booking.services?.duration_minutes, price: bookingPrice(booking) }
    const minutes = toMinutes(booking.appointment_time)
    const confirmed = booking.status === 'confirmed'
    const open = canChange(booking)
    const moved = booking.rescheduled_from ? movedLabel(booking.rescheduled_from) : null
    const quote = paidQuote(booking)
    const online = isOnlineBooking(booking)
    const join = joinLink(booking)
    // chat2b: a guest chats from their manage link too.
    const canChat = chatOpen(booking, business.timezone || 'Europe/Lisbon')
    const unread = useUnread(booking.id, canChat, token)
    const room = isCallRoom(booking)
    const home = isHomeVisit(booking)
    const homePlace = home ? visitPlace(booking) : ''
    const theirTime = online ? yourTime({ dateKey: booking.appointment_date, minutes, timeZone: business.timezone || 'Europe/Lisbon' }) : null

    return (
        <article id={`booking-${booking.id}`} className={`lc-cl-bk${lead ? ' is-lead' : ''}${focused ? ' is-focus' : ''}`}>
            <p className="lc-cl-bk__when">
                <b>{whenLabel(booking.appointment_date)}</b>
                {/* page1: a confirmed booking says so once, on the ticket's stamp. */}
                {!confirmed && <span>Waiting for the business to confirm</span>}
            </p>
            <BookingTicket
                business={business}
                service={service}
                dateKey={booking.appointment_date}
                minutes={minutes}
                stamp={confirmed ? 'Confirmed' : 'Pending'}
                stampTone={confirmed ? 'stamp' : 'quiet'}
                quote={quote}
                paid={Boolean(quote)}
                mode={booking.mode}
                travel={booking.travel_fee}
                zone={booking.client_zone}
            />
            {home && (
                <p className="lc-fmt-zone">
                    <House size={15} aria-hidden="true" />
                    <span>
                        {homePlace ? <>{business.business_name} comes to <b>{homePlace}</b>.</> : `${business.business_name} comes to you.`}
                        {booking.client_landmark ? ` ${booking.client_landmark}` : ''}
                    </span>
                </p>
            )}
            {home && confirmed && <LiveTrip booking={booking} token={token} business={business} />}
            {room && <CallCard booking={booking} token={token} timeZone={business.timezone || 'Europe/Lisbon'} />}
            {online && !room && (
                <p className="lc-fmt-zone">
                    {join ? <Video size={15} aria-hidden="true" /> : <Globe2 size={15} aria-hidden="true" />}
                    <span>
                        {join ? 'Join from this booking a few minutes before it starts.' : confirmed ? `${business.business_name} sends the join link before it starts.` : 'The join link arrives once the business confirms.'}
                        {theirTime && <> For you it starts at <b>{theirTime}</b>.</>}
                    </span>
                </p>
            )}
            {room && theirTime && (
                <p className="lc-fmt-zone">
                    <Globe2 size={15} aria-hidden="true" />
                    <span>For you it starts at <b>{theirTime}</b>.</span>
                </p>
            )}
            <PaidRule booking={booking} />
            <ReceiptLinks booking={booking} />
            {moved && <p className="lc-cl-bk__moved">Moved from {moved}</p>}
            {booking.notes?.trim() && <p className="lc-cl-bk__note"><b>Your note:</b> {booking.notes.trim()}</p>}
            <PopAbove alert={alert} onClose={onAlertClose}>
            <div className="lc-cl-bk__actions">
                {visitCallOpen(booking, business.timezone || 'Europe/Lisbon') && (
                    <Button variant="secondary" icon={Phone} to={callPath({ token, appointmentId: booking.id })}>Call</Button>
                )}
                {canChat && (
                    <Button variant="secondary" icon={MessagesSquare} to={token ? chatLinkPath(token) : chatPath(booking.id)} aria-label={unread ? `Chat, ${unread} unread` : undefined}>
                        Chat{unread > 0 && <span className="ui-count lc-cl-bk__count" aria-hidden="true">{unread}</span>}
                    </Button>
                )}
                {join && (
                    <Button icon={Video} href={join} target="_blank" rel="noopener noreferrer">Join online</Button>
                )}
                {!online && !home && business.address?.trim() && (
                    <Button variant="secondary" icon={Navigation} href={mapsLink(business.address, business.city)} target="_blank" rel="noopener noreferrer">Get directions</Button>
                )}
                {open && booking.services?.id && (
                    <Button variant="secondary" icon={CalendarClock} onClick={() => onMove(booking)}>Change time</Button>
                )}
                {/* polish1 (P16): the calendar with the other actions; Cancel stays last, on its own line. */}
                {confirmed && (
                    <AddToCalendar
                        compact
                        booking={{
                            id: booking.id,
                            title: `${booking.services?.service_name || 'Booking'} at ${business.business_name}`,
                            dateKey: booking.appointment_date,
                            minutes,
                            duration: service.duration_minutes,
                            timeZone: business.timezone,
                            location: online ? (room ? `${window.location.origin}${callPath({ token, appointmentId: booking.id })}` : join || 'Online') : home ? homePlace : [business.address, business.city].filter(Boolean).join(', '),
                            details: '',
                        }}
                    />
                )}
                {open ? (
                    <Button variant="quiet" icon={X} className="lc-cl-bk__cancel" onClick={() => onCancel(booking)}>Cancel booking</Button>
                ) : (
                    <p className="lc-cl-bk__late">Too late to change online.{canChat ? ` If your plans change, write to ${business.business_name} in the chat.` : ''}</p>
                )}
                {onReport && (
                    <Button variant="quiet" icon={Flag} className="lc-cl-bk__report" onClick={() => onReport(booking)}>Report a problem</Button>
                )}
            </div>
            </PopAbove>
        </article>
    )
}
