import { Suspense, lazy, useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { CalendarClock, ChevronLeft, PhoneOff, Video } from 'lucide-react'
import { CallLobby } from '../../components/call/CallLobby'
import { Connecting, LobbySkeleton } from '../../components/call/CallLoading'
import { callStatus, clockIn, joinCall, minutesUntil } from '../../services/calls'
import '../../styles/app/call.css'

const CallStage = lazy(() => import('../../components/call/CallStage'))

const Notice = ({ icon: Icon = Video, title, text, back, backLabel = 'Back to the booking' }) => (
    <div className="lc-call">
        <main className="lc-call__notice">
            <span className="lc-call__notice-icon" aria-hidden="true"><Icon size={28} /></span>
            <h1 className="lc-call__notice-title">{title}</h1>
            {text && <p className="lc-call__notice-text">{text}</p>}
            {back && <Link to={back} className="lc-call__notice-back"><ChevronLeft size={18} aria-hidden="true" />{backLabel}</Link>}
        </main>
    </div>
)

// A booking's call: the room's state, the lobby, then the call. Reached from the manage link
// (/b/:token/call) or signed in (/call/:id); the call function decides who may come in.
const CallRoom = () => {
    const { token, id } = useParams()
    const navigate = useNavigate()
    const [entry, setEntry] = useState(null)
    const [live, setLive] = useState(0)
    const [failure, setFailure] = useState(null)
    const [joined, setJoined] = useState(null)
    const [joining, setJoining] = useState(false)
    const [joinError, setJoinError] = useState('')
    const [now, setNow] = useState(() => Date.now())

    const who = token ? { token } : { appointmentId: id }
    const back = token
        ? `/b/${token}`
        : entry?.role === 'member' ? `/portal/calendar?booking=${id}` : `/client/appointments?booking=${id}`

    const load = useCallback(() => callStatus(who)
        .then((s) => { setEntry(s); setLive(Number(s.live) || 0); setFailure(null) })
        .catch((err) => setFailure({ status: err.status, message: err.message })), [token, id]) // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (joined) return undefined
        load()
        const timer = setInterval(() => { setNow(Date.now()); load() }, 20000)
        return () => clearInterval(timer)
    }, [load, joined])

    const join = async (way, media) => {
        setJoining(true)
        setJoinError('')
        try {
            const res = await joinCall(who, way)
            setJoined({ authToken: res.auth_token, way, media })
        } catch (err) {
            setJoined(null)
            setJoinError(err.message)
            if (err.entry?.state) setEntry((e) => ({ ...e, ...err.entry }))
        } finally {
            setJoining(false)
        }
    }

    if (failure && !entry) {
        if (failure.status === 401) return <Notice title="Sign in to join" text="This call is for a booking on your account." back={`/auth?next=${encodeURIComponent(`/call/${id}`)}`} backLabel="Sign in" />
        if (failure.status === 403) return <Notice title="This call is for another booking" text="Open it from your own booking or its email." back="/" backLabel="LocAppoint home" />
        if (failure.status === 404) return <Notice title="We could not find this booking" text="Check the link in your email." back="/" backLabel="LocAppoint home" />
        return <Notice title="We could not reach the call" text={failure.message} back={token ? `/b/${token}` : '/'} />
    }
    if (!entry) return <LobbySkeleton />

    if (joined && !joining) {
        return (
            <Suspense fallback={<Connecting name={entry.other_name} />}>
                <CallStage key={joined.authToken} entry={entry} authToken={joined.authToken} way={joined.way} media={joined.media} onLeft={() => navigate(back, { replace: true })} onSwitch={join} />
            </Suspense>
        )
    }

    const opensAt = Date.parse(entry.opens_at)
    if (entry.state === 'early') {
        const wait = minutesUntil(opensAt, now)
        return (
            <Notice
                icon={CalendarClock}
                title={`The room opens at ${clockIn(opensAt)}`}
                text={`That is 10 minutes before the start${wait <= 120 ? `, in ${wait} min` : ''}. This page opens it for you.`}
                back={back}
            />
        )
    }
    if (entry.state === 'ended') return <Notice icon={PhoneOff} title="This call has ended" text="The room closes 15 minutes after the booked time." back={back} />
    if (entry.state === 'not_confirmed') return <Notice title="Not confirmed yet" text={`You can join once ${entry.business_name} confirms the booking.`} back={back} />
    if (entry.state === 'no_room') return <Notice title="This booking has its own link" text={`${entry.business_name} sends the way in. It is on your booking.`} back={back} />

    if (joining) return <Connecting name={entry.other_name} />
    return <CallLobby entry={entry} live={live} back={back} joining={joining} error={joinError} onJoin={join} />
}

export default CallRoom
