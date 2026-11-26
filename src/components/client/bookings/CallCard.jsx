import { useEffect, useState } from 'react'
import { Lock, Video } from 'lucide-react'
import { Button } from '../../ui'
import { callPath, callStatus, callWindow, clockIn, minutesSince, minutesUntil, peopleInRoom, phaseOf } from '../../../services/calls'
import { callWaysLabel } from '../../../services/formats'
import { CallGuests } from '../../call/CallGuests'
import '../../../styles/client/call-card.css'

const RING = 2 * Math.PI * 27

// The room on the ticket: when it opens, a countdown once it is open, who is already in, and the
// way in. The window comes from the booking; who is in comes from the call function while it is open.
export const CallCard = ({ booking, token = null, timeZone, forBusiness = false }) => {
    const win = callWindow(booking, timeZone)
    const [now, setNow] = useState(() => Date.now())
    const [live, setLive] = useState(null)
    const phase = phaseOf(win, now)
    const open = ['soon', 'on', 'overtime'].includes(phase)
    const confirmed = booking.status === 'confirmed'

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 30000)
        return () => clearInterval(timer)
    }, [])

    useEffect(() => {
        if (!open || !confirmed) return undefined
        let cancelled = false
        const who = token ? { token } : { appointmentId: booking.id }
        const check = () => callStatus(who)
            .then((s) => { if (!cancelled) setLive(Number.isFinite(s.live) ? s.live : null) })
            .catch(() => { if (!cancelled) setLive(null) })
        check()
        const timer = setInterval(check, 30000)
        return () => { cancelled = true; clearInterval(timer) }
    }, [open, confirmed, token, booking.id])

    if (!win || phase === 'ended') return null

    const left = minutesUntil(win.startsAt, now)
    const title = !confirmed
        ? 'Video call'
        : phase === 'early'
            ? `Room opens at ${clockIn(win.opensAt, timeZone)}`
            : phase === 'soon'
                ? `Starts in ${left} min`
                : phase === 'on'
                    ? minutesSince(win.startsAt, now) < 1 ? 'Starting now' : `Started ${minutesSince(win.startsAt, now)} min ago`
                    : 'Running over'
    const fill = Math.min(1, left / 10)
    // callfix1: for the business, one person in the room is the client waiting, so they are named.
    const first = String(booking.client_name || '').trim().split(/\s+/)[0]
    const waiting = forBusiness && live === 1 && first ? `${first} is in the room` : ''

    return (
        <section className={`lc-callcard${open && confirmed ? ' is-open' : ''}`} aria-labelledby={`call-${booking.id}`}>
            <div className="lc-callcard__head">
                {phase === 'soon' ? (
                    <svg className="lc-callcard__ring" viewBox="0 0 64 64" role="img" aria-label={`${left} minutes to the start`}>
                        <circle cx="32" cy="32" r="27" className="lc-callcard__track" />
                        <circle cx="32" cy="32" r="27" className="lc-callcard__fill" strokeDasharray={`${(fill * RING).toFixed(1)} ${RING.toFixed(1)}`} transform="rotate(-90 32 32)" />
                        <text x="32" y="31" textAnchor="middle" className="lc-callcard__num">{left}</text>
                        <text x="32" y="45" textAnchor="middle" className="lc-callcard__unit">min</text>
                    </svg>
                ) : (
                    <span className="lc-callcard__icon" aria-hidden="true"><Video size={24} /></span>
                )}
                <div className="lc-callcard__what">
                    <h3 id={`call-${booking.id}`} className="lc-callcard__title">{title}</h3>
                    <p className="lc-callcard__meta">
                        <span>{callWaysLabel(booking)}, on LocAppoint</span>
                        {open && confirmed && <span className="lc-callcard__live"><span className="lc-callcard__dot" aria-hidden="true" />Room open</span>}
                    </p>
                </div>
            </div>

            {open && confirmed && live > 0 && (
                <p className="lc-callcard__in"><span className="lc-callcard__dot" aria-hidden="true" />{waiting || peopleInRoom(live)}</p>
            )}

            {!confirmed ? (
                <p className="lc-callcard__note">{forBusiness ? 'It opens 10 minutes before the start, once you confirm.' : `You can join once ${booking.businesses?.business_name || 'the business'} confirms.`}</p>
            ) : open ? (
                forBusiness ? (
                    <div className="lc-callcard__go is-lead">
                        <Button to={callPath({ token, appointmentId: booking.id })} icon={Video} size="lg" full>{waiting ? `Join ${first}` : 'Join'}</Button>
                        <p className="lc-callcard__note">You check your camera and microphone first, then go in.</p>
                    </div>
                ) : (
                    <div className="lc-callcard__go">
                        <p className="lc-callcard__note">You check your camera and microphone first, then go in.</p>
                        <Button to={callPath({ token, appointmentId: booking.id })} icon={Video}>Join</Button>
                    </div>
                )
            ) : (
                <p className="lc-callcard__note">The way in shows here 10 minutes before the start.</p>
            )}

            {['pending', 'confirmed'].includes(booking.status) && <CallGuests who={token ? { token } : { appointmentId: booking.id }} />}

            <p className="lc-callcard__private"><Lock size={13} aria-hidden="true" />Never recorded or transcribed</p>
        </section>
    )
}
