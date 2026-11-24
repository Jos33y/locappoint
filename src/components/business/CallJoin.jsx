import { useEffect, useState } from 'react'
import { Video } from 'lucide-react'
import { Button } from '../ui'
import { callPath, callWindow, clockIn, minutesSince, minutesUntil, phaseOf } from '../../services/calls'

// The owner's way into a booking's room, in the booking sheet.
export const CallJoin = ({ booking, timeZone }) => {
    const [now, setNow] = useState(() => Date.now())
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 30000)
        return () => clearInterval(timer)
    }, [])

    const win = callWindow(booking, timeZone)
    const phase = phaseOf(win, now)
    if (!win) return <span>Online, in a LocAppoint room</span>
    if (booking.status === 'pending') return <span>Online, in a LocAppoint room. It opens 10 min before, once you confirm.</span>
    if (booking.status !== 'confirmed') return <span>Online, in a LocAppoint room</span>
    if (phase === 'ended') return <span>Online. The call has ended.</span>
    if (phase === 'early') return <span>Online, in a LocAppoint room. It opens at {clockIn(win.opensAt, timeZone)}.</span>

    const when = phase === 'soon' ? `Starts in ${minutesUntil(win.startsAt, now)} min` : phase === 'on' ? `Started ${minutesSince(win.startsAt, now)} min ago` : 'Running over'
    return (
        <span className="biz-calljoin">
            <span>{when}. The room is open.</span>
            <Button to={callPath({ appointmentId: booking.id })} icon={Video} size="sm">Join the call</Button>
        </span>
    )
}
