import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { CalendarClock, ChevronLeft, PhoneOff, Video } from 'lucide-react'
import { CallLobby } from '../../components/call/CallLobby'
import { Connecting, LobbySkeleton } from '../../components/call/CallLoading'
import { CallBrandBar } from '../../components/call/CallBrand'
import { addCallTime, callStatus, clockIn, hangUpCall, joinCall, minutesUntil } from '../../services/calls'
import '../../styles/app/call.css'

const CallStage = lazy(() => import('../../components/call/CallStage'))

const Notice = ({ icon: Icon = Video, title, text, back, backLabel = 'Back to the booking' }) => (
    <div className="lc-call">
        <CallBrandBar />
        <main className="lc-call__notice">
            <span className="lc-call__notice-icon" aria-hidden="true"><Icon size={28} /></span>
            <h1 className="lc-call__notice-title">{title}</h1>
            {text && <p className="lc-call__notice-text">{text}</p>}
            {back && <Link to={back} className="lc-call__notice-back"><ChevronLeft size={18} aria-hidden="true" />{backLabel}</Link>}
        </main>
    </div>
)

// A booking's call: the room's state, the lobby, then the call. Reached from the manage link
// (/b/:token/call), signed in (/call/:id), or a guest's own link (/join/:token, call1c); the call
// function decides who may come in. A guest goes back to nothing but the home page.
const CallRoom = ({ guest = false }) => {
    const { token, id } = useParams()
    const navigate = useNavigate()
    // ring1: Answer on an incoming call comes here with ?answer=1 and goes straight in, by voice.
    const [params] = useSearchParams()
    const answering = params.get('answer') === '1'
    const answered = useRef(false)
    const [entry, setEntry] = useState(null)
    const [live, setLive] = useState(0)
    const [failure, setFailure] = useState(null)
    const [joined, setJoined] = useState(null)
    const [joining, setJoining] = useState(false)
    const [joinError, setJoinError] = useState('')
    const [now, setNow] = useState(() => Date.now())

    const who = token ? { token } : { appointmentId: id }
    const back = guest
        ? '/'
        : token
        ? `/b/${token}`
        : entry?.role === 'member' ? `/portal/calendar?booking=${id}` : `/client/appointments?booking=${id}`

    const homeLabel = guest ? 'LocAppoint home' : undefined

    const load = useCallback(() => callStatus(who)
        .then((s) => { setEntry(s); setLive(Number(s.live) || 0); setFailure(null) })
        .catch((err) => setFailure({ status: err.status, message: err.message })), [token, id]) // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (joined) return undefined
        load()
        const timer = setInterval(() => { setNow(Date.now()); load() }, 20000)
        return () => clearInterval(timer)
    }, [load, joined])

    // calltime1: the stage asks how the call stands near the end, and the business adds time.
    const refresh = useCallback(() => callStatus(who), [token, id]) // eslint-disable-line react-hooks/exhaustive-deps
    const addTime = useCallback((minutes) => addCallTime(who, minutes), [token, id]) // eslint-disable-line react-hooks/exhaustive-deps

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

    useEffect(() => {
        if (!answering || answered.current || !entry || entry.state !== 'open' || joined || joining) return
        answered.current = true
        const ways = Array.isArray(entry.ways) && entry.ways.length ? entry.ways : ['audio']
        join(ways.includes('audio') ? 'audio' : ways[0], { audio: true, video: false })
    }, [answering, entry, joined, joining]) // eslint-disable-line react-hooks/exhaustive-deps

    // ring1: leaving a visit call nobody answered stops it ringing on the other side.
    const hangUp = useCallback(() => { hangUpCall(who).catch(() => {}) }, [token, id]) // eslint-disable-line react-hooks/exhaustive-deps

    if (failure && !entry) {
        if (failure.status === 401) return <Notice title="Sign in to join" text="This call is for a booking on your account." back={`/auth?next=${encodeURIComponent(`/call/${id}`)}`} backLabel="Sign in" />
        if (failure.status === 403) return <Notice title="This call is for another booking" text="Open it from your own booking or its email." back="/" backLabel="LocAppoint home" />
        if (failure.status === 404) return guest
            ? <Notice title="This invite is not open" text="The call has ended, or the invite was removed. Ask the person who invited you." back="/" backLabel="LocAppoint home" />
            : <Notice title="We could not find this booking" text="Check the link in your email." back="/" backLabel="LocAppoint home" />
        return <Notice title="We could not reach the call" text={failure.message} back={token ? `/b/${token}` : '/'} />
    }
    if (!entry) return <LobbySkeleton />

    if (joined && !joining) {
        return (
            <Suspense fallback={<Connecting name={entry.other_name} />}>
                <CallStage key={joined.authToken} entry={entry} authToken={joined.authToken} way={joined.way} media={joined.media} chatWho={token ? { token } : { appointmentId: id }} onLeft={() => navigate(back, { replace: true })} onSwitch={join} onRefresh={refresh} onAddTime={addTime} onHangUp={hangUp} />
            </Suspense>
        )
    }

    const opensAt = Date.parse(entry.opens_at)
    if (entry.state === 'early') {
        const wait = minutesUntil(opensAt, now)
        return (
            <Notice
                icon={CalendarClock}
                title={entry.kind === 'visit' ? `You can call from ${clockIn(opensAt)}` : `The room opens at ${clockIn(opensAt)}`}
                text={`That is ${entry.kind === 'visit' ? '2 hours before the visit' : '10 minutes before the start'}${wait <= 120 ? `, in ${wait} min` : ''}. This page opens it for you.`}
                back={back}
                backLabel={homeLabel}
            />
        )
    }
    if (entry.state === 'ended') return <Notice icon={PhoneOff} title="This call has ended" text={Number(entry.free_minutes) > 0 ? `Free first calls last up to ${entry.free_minutes} minutes. To keep going, book one of ${entry.business_name}'s services.` : entry.kind === 'visit' ? 'Calling through LocAppoint closes an hour after the visit. The booking chat stays open a day longer.' : 'The call ended at its booked time.'} back={back} backLabel={homeLabel} />
    if (entry.state === 'not_confirmed') return <Notice title="Not confirmed yet" text={`You can join once ${entry.business_name} confirms the booking.`} back={back} backLabel={homeLabel} />
    if (entry.state === 'no_room') return <Notice title="This booking has its own link" text={`${entry.business_name} sends the way in. It is on your booking.`} back={back} backLabel={homeLabel} />

    if (joining) return <Connecting name={entry.other_name} />
    return <CallLobby entry={entry} live={live} back={back} joining={joining} error={joinError} onJoin={join} />
}

export default CallRoom
