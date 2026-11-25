import { useEffect, useState } from 'react'
import { ChevronRight, MessagesSquare, Video } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '../ui'
import { callPath, callStatus, callWindow, clockIn, minutesSince, minutesUntil, peopleInRoom, phaseOf } from '../../services/calls'
import { callWayShort, isCallRoom } from '../../services/formats'
import { serviceLabel, shortTime } from '../../services/business'
import { chatOpen, chatPath, useUnread } from '../../services/chat'
import '../../styles/business/next-call.css'

// How far ahead Today brings a call forward: the hour before it.
const AHEAD = 60 * 60000

// The next room call today, if it starts within the hour or is under way: confirmed, in a
// LocAppoint room, and its room not yet closed.
export const nextCall = (bookings, timeZone, now = Date.now()) => bookings
    .filter((b) => b.status === 'confirmed' && isCallRoom(b))
    .map((b) => ({ booking: b, win: callWindow(b, timeZone) }))
    .filter(({ win }) => win && now <= win.closesAt && win.startsAt - now <= AHEAD)
    .sort((a, b) => a.win.startsAt - b.win.startsAt)[0] || null

const initials = (name) => String(name || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase()

// Today's next call: when it starts, who it is with, whether they are in, and the way in.
export const NextCall = ({ booking, timeZone, onOpen }) => {
    const [now, setNow] = useState(() => Date.now())
    const [live, setLive] = useState(null)
    const win = callWindow(booking, timeZone)
    const phase = phaseOf(win, now)
    const open = ['soon', 'on', 'overtime'].includes(phase)
    const canChat = Boolean(booking.client_id) && chatOpen(booking, timeZone)
    const unread = useUnread(booking.id, canChat)

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 30000)
        return () => clearInterval(timer)
    }, [])

    useEffect(() => {
        if (!open) return undefined
        let cancelled = false
        const check = () => callStatus({ appointmentId: booking.id })
            .then((s) => { if (!cancelled) setLive(Number.isFinite(s.live) ? s.live : null) })
            .catch(() => { if (!cancelled) setLive(null) })
        check()
        const timer = setInterval(check, 30000)
        return () => { cancelled = true; clearInterval(timer) }
    }, [open, booking.id])

    if (!win || phase === 'ended') return null

    const name = booking.client_name || 'Client'
    const first = name.split(/\s+/)[0]
    const head = phase === 'early'
        ? <>Next call in <b>{minutesUntil(win.startsAt, now)}</b> min</>
        : phase === 'soon'
            ? <>Next call in <b>{minutesUntil(win.startsAt, now)}</b> min, room open</>
            : phase === 'on'
                ? <>On now, <b>{minutesSince(win.startsAt, now)}</b> min in</>
                : <>Running over, room closes in <b>{minutesUntil(win.closesAt, now)}</b> min</>
    const people = Number(booking.people) > 1 ? `, ${booking.people} people` : ''
    const who = live > 0 ? peopleInRoom(live) : open ? `${first} is not in the room yet.` : 'The room opens 10 minutes before the start.'

    return (
        <section className={`biz-nextcall is-${phase}`} aria-labelledby={`nextcall-${booking.id}`}>
            <p id={`nextcall-${booking.id}`} className="biz-nextcall__state">
                {open && <span className="biz-nextcall__dot" aria-hidden="true" />}
                <span>{head}</span>
            </p>
            <div className="biz-nextcall__who">
                <span className="biz-nextcall__face" aria-hidden="true">{initials(name)}</span>
                <div className="biz-nextcall__what">
                    <p className="biz-nextcall__name">{name}</p>
                    <p className="biz-nextcall__meta">{serviceLabel(booking)}, {callWayShort(booking)}{people}</p>
                    <p className="biz-nextcall__time"><span className="biz-num">{shortTime(booking.appointment_time)}</span> to <span className="biz-num">{clockIn(win.endsAt, timeZone)}</span></p>
                </div>
            </div>
            <div className="biz-nextcall__foot">
                <p className={`biz-nextcall__in${live > 0 ? ' is-in' : ''}`}>{who}</p>
                <div className="biz-nextcall__do">
                    {canChat ? (
                        <Link to={chatPath(booking.id)} className="biz-nextcall__open" aria-label={unread ? `Chat with ${first}, ${unread} unread` : `Chat with ${first}`}>
                            <MessagesSquare size={16} aria-hidden="true" />Chat
                            {unread > 0 && <span className="ui-count" aria-hidden="true">{unread}</span>}
                        </Link>
                    ) : (
                        <button type="button" className="biz-nextcall__open" onClick={() => onOpen(booking)}>
                            Booking<ChevronRight size={16} aria-hidden="true" />
                        </button>
                    )}
                    {open
                        ? <Button to={callPath({ appointmentId: booking.id })} icon={Video} className="biz-nextcall__join">Join</Button>
                        : <span className="biz-nextcall__opens">Opens <b className="biz-num">{clockIn(win.opensAt, timeZone)}</b></span>}
                </div>
            </div>
        </section>
    )
}
