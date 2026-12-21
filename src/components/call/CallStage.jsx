import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import { RealtimeKitProvider, useRealtimeKitClient } from '@cloudflare/realtimekit-react'
import { RtkDebugger, RtkParticipantsAudio, provideRtkDesignSystem } from '@cloudflare/realtimekit-react-ui'
import {
    ChevronLeft, Clock, Columns2, Ellipsis, Expand, FileText, Headphones, Lock, MessageSquare, Mic, MicOff, MonitorUp, PhoneOff, PictureInPicture2, Settings, Stethoscope, Video, VideoOff, SignalLow, X,
} from 'lucide-react'
import { clockIn, minutesUntil } from '../../services/calls'
import { isNative } from '../../services/native'
import { rtkTheme } from './rtkTheme'
import { Connecting } from './CallLoading'
import { Button } from '../ui/Button'
import { useRoom } from './useRoom'
import '../../styles/app/call-room.css'
import { CallBrand, CallBrandBar } from './CallBrand'
import { CallFiles } from './CallFiles'
import '../../styles/app/chat.css'

// call2: the booking chat, inside the call, loaded with the call.
const ChatRoom = lazy(() => import('../../pages/app/ChatRoom'))

// callfix1: the call, drawn by us on RealtimeKit's engine. The person you came to see fills the stage
// and you sit small in the corner; one line on top says what this is and how long is left. Colour
// carries the state: a red control is off, an azure one is on and active, Leave is the widest and
// always last. Who is speaking gets a thin azure ring. Settings and RealtimeKit's own troubleshooting
// sit under More, for whoever needs them. The room still closes on its own at the booked time.

const initials = (name) => String(name || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase()
const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || ''
// 1.0.8: not in the phone apps, whose web view cannot share the screen yet.
const canShare = () => typeof navigator !== 'undefined' && !isNative() && Boolean(navigator.mediaDevices?.getDisplayMedia) && !/iPhone|iPad|iPod/.test(navigator.userAgent)

// A camera: RealtimeKit draws into our own video element. Its shape follows the picture.
const Camera = ({ who, mirror = false, onShape }) => {
    const el = useRef(null)
    useEffect(() => {
        const v = el.current
        if (!v || !who?.registerVideoElement) return undefined
        who.registerVideoElement(v)
        return () => { try { who.deregisterVideoElement?.(v) } catch { /* already gone */ } }
    }, [who])
    return (
        <video
            ref={el}
            className={`lc-room__video${mirror ? ' is-mirror' : ''}`}
            autoPlay
            muted
            playsInline
            onLoadedMetadata={(e) => onShape?.(e.currentTarget.videoWidth / Math.max(1, e.currentTarget.videoHeight))}
        />
    )
}

// A shared screen, from its own track.
const Screen = ({ track }) => {
    const el = useRef(null)
    useEffect(() => {
        if (el.current && track) el.current.srcObject = new MediaStream([track])
    }, [track])
    return <video ref={el} className="lc-room__screen" autoPlay muted playsInline aria-label="Shared screen" />
}

// What sits on a tile's lower edge: the name, a red slashed mic when muted, and a dot for the line.
const Label = ({ name, audio, line, you = false }) => (
    <span className="lc-room__label">
        <span className={`lc-room__dot is-${line}`} aria-label={line === 'good' ? 'Good connection' : line === 'fair' ? 'Fair connection' : 'Weak connection'} />
        <span className="lc-room__name">{you ? 'You' : name}</span>
        {!audio && <MicOff size={14} className="lc-room__muted" aria-label="Microphone off" />}
    </span>
)

// The big picture, at the shape of the picture: the person you are with, or you when you swap.
// call2: who = the participant to draw (meeting.self for you), mirrored when it is you.
const Main = ({ person, who, you = false, speaking, className = '', children }) => {
    const [shape, setShape] = useState(16 / 9)
    return (
        <div className={`lc-room__tile is-main${speaking ? ' is-speaking' : ''}${person.video ? '' : ' is-face'}${className ? ` ${className}` : ''}`} style={{ '--ar': person.video ? shape : 16 / 9 }}>
            {person.video
                ? <Camera key={`v-${you ? 'self' : person.id}`} who={who || person.participant} mirror={you} onShape={setShape} />
                : <span className="lc-room__face is-large" aria-hidden="true">{initials(person.name) || 'You'}</span>}
            <Label name={person.name} audio={person.audio} line={person.quality} you={you} />
            {children}
        </div>
    )
}

// The small picture in the corner: you, or the other person when you swap. call2: tapping it swaps.
const Me = ({ person, who, you = true, speaking, onSwap }) => {
    const [shape, setShape] = useState(16 / 9)
    const Tag = onSwap ? 'button' : 'div'
    return (
        <Tag
            {...(onSwap ? { type: 'button', onClick: onSwap, 'aria-label': you ? 'Show yourself big' : `Show ${person.name} big` } : {})}
            className={`lc-room__me${speaking ? ' is-speaking' : ''}${onSwap ? ' is-tap' : ''}`}
            style={{ '--ar': person.video ? shape : 4 / 3 }}
        >
            {person.video
                ? <Camera key={`c-${you ? 'self' : person.id}`} who={who} mirror={you} onShape={setShape} />
                : <span className="lc-room__face" aria-hidden="true">{initials(person.name) || 'You'}</span>}
            <Label name={person.name} audio={person.audio} line={person.quality} you={you} />
        </Tag>
    )
}

// A small tile beside a shared screen.
const Thumb = ({ person, speaking, mirror, who }) => (
    <div className={`lc-room__thumb${speaking ? ' is-speaking' : ''}`}>
        {person.video
            ? <Camera key={`t-${person.id}`} who={who} mirror={mirror} />
            : <span className="lc-room__face" aria-hidden="true">{initials(person.name) || 'You'}</span>}
        <Label name={person.name} audio={person.audio} line={person.quality} you={mirror} />
    </div>
)

// Nobody else in yet: who you are waiting for, said once, calmly.
const Waiting = ({ entry }) => (
    <div className="lc-room__waiting" role="status">
        <span className="lc-room__face is-large is-waiting" aria-hidden="true">{initials(entry.other_name)}</span>
        <p className="lc-room__waiting-title">{entry.kind === 'visit' ? `Calling ${firstName(entry.other_name)}` : `Waiting for ${firstName(entry.other_name)}`}</p>
        <p className="lc-room__waiting-text">{entry.kind === 'visit' ? 'It rings wherever they have LocAppoint open, and on their phone with the app. Stay here; they appear as soon as they answer.' : 'Stay here. They appear the moment they join.'}</p>
    </div>
)

// A round control. tone: on (ready), off (red), active (azure), leave (red, widest).
const Control = ({ icon: Icon, label, tone = 'on', onClick, pressed, wide = false, className = '', ...rest }) => (
    <button type="button" className={`lc-room__ctl is-${tone}${wide ? ' is-wide' : ''}${className ? ` ${className}` : ''}`} onClick={onClick} aria-label={label} aria-pressed={pressed} data-tip={label} {...rest}>
        <Icon size={22} strokeWidth={1.75} aria-hidden="true" />
    </button>
)

// A dialog over the call: settings, or RealtimeKit's own troubleshooting.
const Sheet = ({ title, onClose, children, wide = false }) => {
    const box = useRef(null)
    useEffect(() => {
        const from = document.activeElement
        box.current?.querySelector('button, select')?.focus()
        const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
        document.addEventListener('keydown', esc, true)
        return () => { document.removeEventListener('keydown', esc, true); from?.focus?.() }
    }, [onClose])
    return (
        <div className="lc-room__veil" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
            <section className={`lc-room__sheet${wide ? ' is-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={box}>
                <header className="lc-room__sheet-head">
                    <h2>{title}</h2>
                    <button type="button" className="lc-room__x" onClick={onClose} aria-label="Close"><X size={20} aria-hidden="true" /></button>
                </header>
                {children}
            </section>
        </div>
    )
}

// Camera, microphone and speaker, from what RealtimeKit can see.
const Devices = ({ meeting, audioOnly }) => {
    const [lists, setLists] = useState(null)
    const [current, setCurrent] = useState({})
    useEffect(() => {
        let gone = false
        const s = meeting.self
        Promise.all([s.getAudioDevices(), audioOnly ? [] : s.getVideoDevices(), s.getSpeakerDevices?.() || []])
            .then(([audio, video, speaker]) => {
                if (gone) return
                setLists({ audio, video, speaker })
                const now = s.getCurrentDevices?.() || {}
                setCurrent({ audio: now.audio?.deviceId, video: now.video?.deviceId, speaker: now.speaker?.deviceId })
            })
            .catch(() => { if (!gone) setLists({ audio: [], video: [], speaker: [] }) })
        return () => { gone = true }
    }, [meeting, audioOnly])
    const pick = (kind, id) => {
        const device = lists[kind].find((d) => d.deviceId === id)
        if (!device) return
        setCurrent((c) => ({ ...c, [kind]: id }))
        meeting.self.setDevice(device).catch(() => {})
    }
    // Device names can carry a hardware code, such as (04f2:b6ab); it is left off.
    const clean = (label) => String(label || '').replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, '') || 'Unnamed device'
    if (!lists) return <p className="lc-room__sheet-note">Looking for your devices</p>
    const rows = [['video', 'Camera', Video], ['audio', 'Microphone', Mic], ['speaker', 'Speaker', Headphones]].filter(([k]) => lists[k]?.length)
    return (
        <div className="lc-room__devices">
            {rows.map(([kind, label, Icon]) => (
                <label key={kind} className="lc-room__device">
                    <span className="lc-room__device-label"><Icon size={16} aria-hidden="true" />{label}</span>
                    <select value={current[kind] || ''} onChange={(e) => pick(kind, e.target.value)}>
                        {lists[kind].map((d) => <option key={d.deviceId} value={d.deviceId}>{clean(d.label)}</option>)}
                    </select>
                </label>
            ))}
            {rows.length === 0 && <p className="lc-room__sheet-note">Your browser has not shared a list of devices.</p>}
        </div>
    )
}

// After leaving by hand: back in with one tap, or back to the booking.
const Left = ({ entry, onRejoin, onBack }) => (
    <div className="lc-room lc-room--left">
        <CallBrandBar />
        <main className="lc-room__left">
            <span className="lc-room__face is-large" aria-hidden="true">{initials(entry.other_name)}</span>
            <h1 className="lc-room__left-title">You left the call</h1>
            <p className="lc-room__left-text">{`${firstName(entry.other_name)} can stay in the room. You can go back in until it closes.`}</p>
            <div className="lc-room__left-go">
                <button type="button" className="lc-room__rejoin" onClick={onRejoin}>Rejoin</button>
                <button type="button" className="lc-room__back" onClick={onBack}><ChevronLeft size={18} aria-hidden="true" />Back to the booking</button>
            </div>
        </main>
    </div>
)

// calltime1: the room closed at its time. Said plainly, for both sides, instead of dropping back to
// the booking without a word.
const Ended = ({ entry, closedAt, onBack }) => (
    <div className="lc-room lc-room--left">
        <CallBrandBar />
        <main className="lc-room__left" role="alert">
            <span className="lc-room__face is-large" aria-hidden="true">{initials(entry.other_name)}</span>
            <h1 className="lc-room__left-title">The call has ended</h1>
            <p className="lc-room__left-text">
                {Number(entry.free_minutes) > 0
                    ? `Free first calls last up to ${entry.free_minutes} minutes. To keep going, book one of ${entry.business_name}'s services.`
                    : `The booked time ran out at ${clockIn(closedAt)}.`}
            </p>
            <div className="lc-room__left-go">
                <button type="button" className="lc-room__back" onClick={onBack}><ChevronLeft size={18} aria-hidden="true" />Back to the booking</button>
            </div>
        </main>
    </div>
)

// calltime1: the end is said where both people are looking, at 5 minutes, 2 minutes and 30 seconds,
// not only in the small clock. On a paid call the business can add 5 or 10 minutes from here.
const STEPS = [300000, 120000, 30000]
const stepOf = (left) => STEPS.filter((s) => left <= s).length
const Ending = ({ entry, left, closesAt, onAdd, adding, addError, onClose }) => {
    const last = left <= 30000
    const free = Number(entry.free_minutes) > 0
    const can = Number(entry.can_add) || 0
    const options = [5, 10].filter((m) => m <= can)
    const words = last ? `The call ends in ${Math.max(0, Math.ceil(left / 1000))} s` : `${Math.ceil(left / 60000)} minutes left in this call`
    let note = ''
    if (free) note = `Free first calls end at ${entry.free_minutes} minutes.`
    else if (entry.role === 'member' && !options.length) {
        note = Number(entry.extra_minutes) >= 10 ? 'This call already has the 10 extra minutes a call can have.'
            : entry.next_at ? `Your next booking starts at ${clockIn(entry.next_at)}, so there is no time to add.` : ''
    } else if (entry.role !== 'member') note = `${entry.business_name} can add a few minutes if you need them.`
    return (
        <div className={`lc-room__alert${last ? ' is-last' : ''}`} role="alert">
            <p className="lc-room__alert-text"><Clock size={18} aria-hidden="true" /><b>{words}</b>{note && <span>{note}</span>}</p>
            {entry.role === 'member' && options.length > 0 && (
                <div className="lc-room__alert-do">
                    {options.map((m) => (
                        <button key={m} type="button" className="lc-room__alert-add" disabled={adding} onClick={() => onAdd(m)}>{`Add ${m} min`}</button>
                    ))}
                </div>
            )}
            {addError && <p className="lc-room__alert-error">{addError}</p>}
            {!last && <button type="button" className="lc-room__alert-close" aria-label="Hide until the next warning" onClick={onClose}><X size={18} aria-hidden="true" /></button>}
            <span className="sr-only">{`Ends at ${clockIn(closesAt)}`}</span>
        </div>
    )
}

// How long is left, as words that change colour: amber at 3 minutes, red at the last one.
const TimeLeft = ({ entry, now }) => {
    const endsAt = Date.parse(entry.ends_at)
    const closesAt = Date.parse(entry.closes_at)
    const free = Number(entry.free_minutes) > 0
    if (entry.kind === 'visit') return <p className="lc-room__time is-quiet"><Lock size={15} aria-hidden="true" /><span>Through LocAppoint, no numbers</span></p>
    if (free && closesAt - now <= 60000) {
        return <p className="lc-room__time is-red" role="status"><Clock size={15} aria-hidden="true" /><span>Free call ends in <b>{Math.max(0, Math.ceil((closesAt - now) / 1000))}</b> s</span></p>
    }
    if (now >= endsAt) return <p className={`lc-room__time${closesAt - now <= 60000 ? ' is-red' : ' is-amber'}`}><Clock size={15} aria-hidden="true" /><span><b>{minutesUntil(closesAt, now)}</b> min of added time left</span></p>
    // calltime1: counted to when the call really ends, added minutes included.
    const left = minutesUntil(closesAt, now)
    return (
        <p className={`lc-room__time${left <= 1 ? ' is-red' : left <= 3 ? ' is-amber' : ''}`}>
            <Clock size={15} aria-hidden="true" /><span><b>{left}</b> min left{free ? ', free call' : ''}</span>
        </p>
    )
}

const CallStage = ({ entry: first, authToken, way, media, chatWho = null, onLeft, onSwitch, onRefresh, onAddTime, onHangUp }) => {
    // calltime1: the call as it now is; added minutes move the end for both sides.
    const [entry, setEntry] = useState(first)
    const [meeting, initMeeting] = useRealtimeKitClient()
    const room = useRoom(meeting)
    const box = useRef(null)
    const [now, setNow] = useState(() => Date.now())
    const [menu, setMenu] = useState(false)
    const [sheet, setSheet] = useState(null)
    const [left, setLeft] = useState(false)
    // call2: which picture is big, one big or both side by side, and the chat (or a guest's files).
    const [swap, setSwap] = useState(false)
    const [sideBySide, setSideBySide] = useState(false)
    const [panel, setPanel] = useState(false)
    const [unread, setUnread] = useState(0)
    const guestOfCall = first.role === 'guest'
    const togglePanel = () => { setPanel((p) => !p); setUnread(0) }
    const panelRef = useRef(false)
    panelRef.current = panel
    const [busy, setBusy] = useState('')
    const closesAt = Date.parse(entry.closes_at)
    const [ended, setEnded] = useState(null)
    const [hidden, setHidden] = useState(0)
    const [added, setAdded] = useState(null)
    const [adding, setAdding] = useState(false)
    const [addError, setAddError] = useState('')
    const switching = useRef(null)
    const closing = useRef(false)
    // callfix2: init only gets the room ready; nobody is in it until meeting.join(). Without this both
    // sides saw "Waiting for" for ever. joining, in, or failed (said on screen, with Try again).
    const [entered, setEntered] = useState('joining')
    const joinedFor = useRef(null)
    const enter = useCallback((m) => {
        setEntered('joining')
        Promise.resolve().then(() => m.join()).then(() => setEntered('in')).catch(() => setEntered('failed'))
    }, [])
    useEffect(() => {
        if (!meeting || joinedFor.current === meeting) return
        joinedFor.current = meeting
        if (meeting.self?.roomJoined) setEntered('in')
        else enter(meeting)
    }, [meeting, enter])
    const both = Array.isArray(entry.ways) ? entry.ways.length > 1 : true
    const audioOnly = way === 'audio'

    useEffect(() => {
        initMeeting({ authToken, defaults: { audio: media.audio, video: media.video } })
    }, [authToken]) // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (box.current) provideRtkDesignSystem(box.current, rtkTheme())
    }, [left])

    // Devices picked in the lobby are put in place once the room is open.
    useEffect(() => {
        if (!meeting) return
        const s = meeting.self
        const use = (id, kind) => id && s.getDeviceById?.(id, kind).then((d) => d && s.setDevice(d)).catch(() => {})
        use(media.audioDevice, 'audio')
        if (!audioOnly) use(media.videoDevice, 'video')
    }, [meeting]) // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!meeting) return undefined
        const gone = () => {
            if (switching.current) onSwitch(switching.current.way, switching.current.media)
            else if (closing.current) setEnded(Date.now())
            else setLeft(true)
        }
        meeting.self.on('roomLeft', gone)
        const close = setTimeout(() => { closing.current = true; meeting.leave().catch(() => onLeft()) }, Math.max(0, closesAt - Date.now()))
        return () => { meeting.self.off('roomLeft', gone); clearTimeout(close) }
    }, [meeting, closesAt]) // eslint-disable-line react-hooks/exhaustive-deps

    // contact2c and calltime1: in the last 6 minutes the clock ticks every second, so the warnings and
    // the last 30 seconds are on time.
    const timed = entry.kind !== 'visit'
    const nearEnd = timed && closesAt - now <= 360000
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), nearEnd ? 1000 : 15000)
        return () => clearInterval(timer)
    }, [nearEnd])

    // calltime1: near the end, ask how the call stands every 10 seconds, so minutes the business adds
    // reach the client too. When the end moves later, both are told.
    const take = useCallback((next) => {
        if (!next?.closes_at) return
        setEntry((was) => {
            const gain = Math.round((Date.parse(next.closes_at) - Date.parse(was.closes_at)) / 60000)
            if (gain > 0) { setAdded({ minutes: gain, until: next.closes_at, at: Date.now() }); setHidden(0) }
            return { ...was, ...next }
        })
    }, [])
    useEffect(() => {
        if (!nearEnd || entered !== 'in' || !onRefresh) return undefined
        const timer = setInterval(() => { onRefresh().then(take).catch(() => {}) }, 10000)
        return () => clearInterval(timer)
    }, [nearEnd, entered, onRefresh, take])
    useEffect(() => {
        if (!added) return undefined
        const timer = setTimeout(() => setAdded(null), 8000)
        return () => clearTimeout(timer)
    }, [added])
    const addTime = async (minutes) => {
        if (!onAddTime || adding) return
        setAdding(true)
        setAddError('')
        try {
            take(await onAddTime(minutes))
        } catch (err) {
            setAddError(err.message || 'We could not add time. Try again.')
        } finally {
            setAdding(false)
        }
    }

    const switchWay = () => {
        if (!meeting || switching.current) return
        const other = audioOnly ? 'video' : 'audio'
        switching.current = { way: other, media: { audio: meeting.self.audioEnabled !== false, video: other === 'video' } }
        meeting.leave().catch(() => onSwitch(switching.current.way, switching.current.media))
    }
    const toggle = useCallback(async (kind) => {
        if (!meeting || busy) return
        const s = meeting.self
        setBusy(kind)
        try {
            if (kind === 'audio') await (s.audioEnabled ? s.disableAudio() : s.enableAudio())
            if (kind === 'video') await (s.videoEnabled ? s.disableVideo() : s.enableVideo())
            if (kind === 'share') await (s.screenShareEnabled ? s.disableScreenShare() : s.enableScreenShare())
        } catch { /* the browser said no; the control shows how things are */ } finally {
            setBusy('')
        }
    }, [meeting, busy])
    const leave = () => { setMenu(false); if (entered !== 'in') { hangUp(); closing.current = true; meeting?.leave().catch(() => {}); onLeft(); return } meeting?.leave().catch(() => setLeft(true)) }
    const fullScreen = () => {
        setMenu(false)
        if (document.fullscreenElement) document.exitFullscreen?.()
        else document.documentElement.requestFullscreen?.().catch(() => {})
    }

    // The More menu closes on a tap outside it or on Escape.
    const menuBox = useRef(null)
    useEffect(() => {
        if (!menu) return undefined
        const away = (e) => { if (!menuBox.current?.contains(e.target)) setMenu(false) }
        const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setMenu(false) } }
        document.addEventListener('pointerdown', away)
        document.addEventListener('keydown', esc, true)
        setTimeout(() => menuBox.current?.querySelector('[role="menuitem"]')?.focus(), 0)
        return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc, true) }
    }, [menu])

    // ring1: a visit call that ends before anyone else came in was hung up: the other side stops
    // ringing and has a missed call. Said once, when leaving or when the page closes the call.
    const met = useRef(false)
    const hung = useRef(false)
    const hangUpRef = useRef(null)
    if (room?.others.length) met.current = true
    hangUpRef.current = () => {
        if (hung.current || met.current || switching.current || entry.kind !== 'visit' || !onHangUp) return
        hung.current = true
        onHangUp()
    }
    const hangUp = () => hangUpRef.current?.()
    useEffect(() => { if (left || ended) hangUpRef.current?.() }, [left, ended])
    useEffect(() => () => hangUpRef.current?.(), [])

    if (ended) return <Ended entry={entry} closedAt={ended} onBack={onLeft} />
    if (left) {
        return <Left entry={entry} onRejoin={() => onSwitch(way, { audio: room?.self.audio !== false, video: !audioOnly && room?.self.video !== false })} onBack={onLeft} />
    }

    const person = room?.others[0]

    const presenter = room?.others.find((p) => p.sharing)
    const speaking = (id) => room?.speaker === id
    const weakThem = person && person.quality === 'poor'
    const weakMe = room && room.self.quality === 'poor'

    return (
        <div className={`lc-room${panel && entered === 'in' && chatWho ? ' has-panel' : ''}`} ref={box}>
            <header className="lc-room__head">
                <CallBrand />
                <div className="lc-room__what">
                    <h1 className="lc-room__title">{entry.service_name}</h1>
                    <p className="lc-room__with">with {entry.other_name}</p>
                </div>
                <TimeLeft entry={entry} now={now} />
            </header>

            {entered === 'in' && added && (
                <div className="lc-room__alert is-added" role="status">
                    <p className="lc-room__alert-text"><Clock size={18} aria-hidden="true" /><b>{`${added.minutes} more minutes added`}</b><span>{`The call now ends at ${clockIn(added.until)}.`}</span></p>
                </div>
            )}
            {entered === 'in' && !added && timed && closesAt - now <= 300000 && stepOf(closesAt - now) > hidden && (
                <Ending entry={entry} left={closesAt - now} closesAt={closesAt} onAdd={addTime} adding={adding} addError={addError} onClose={() => setHidden(stepOf(closesAt - now))} />
            )}

            {room && (weakMe || weakThem || room.self.sharing) && (
                <p className={`lc-room__note${room.self.sharing && !weakMe && !weakThem ? ' is-share' : ''}`} role="status">
                    {weakMe ? (
                        <><SignalLow size={16} aria-hidden="true" /><span>Your connection is weak.</span>{!audioOnly && both && <button type="button" className="lc-room__note-act" onClick={switchWay}>Switch to audio only</button>}</>
                    ) : weakThem ? (
                        <><SignalLow size={16} aria-hidden="true" /><span>{`${firstName(person.name)}'s connection is weak`}</span></>
                    ) : (
                        <><MonitorUp size={16} aria-hidden="true" /><span>You are sharing your screen.</span><button type="button" className="lc-room__note-act" onClick={() => toggle('share')}>Stop sharing</button></>
                    )}
                </p>
            )}

            <RealtimeKitProvider value={meeting} fallback={<Connecting name={entry.other_name} />}>
                {entered === 'joining' && <Connecting name={entry.other_name} />}
                {entered === 'failed' && (
                    <main className="lc-room__stage is-alone">
                        <div className="lc-room__waiting lc-room__failed" role="alert">
                            <p className="lc-room__waiting-title">We could not connect you to the call</p>
                            <p className="lc-room__waiting-text">Check your internet connection, then try again. If it keeps happening, leave and join again from your booking.</p>
                            <div className="lc-room__failed-do">
                                <Button onClick={() => enter(meeting)}>Try again</Button>
                                <Button variant="secondary" onClick={leave}>Leave</Button>
                            </div>
                        </div>
                    </main>
                )}
                {room && entered === 'in' && (
                    <main className={`lc-room__stage${presenter ? ' is-sharing' : ''}${person ? '' : ' is-alone'}`}>
                        {presenter ? (
                            <>
                                <div className="lc-room__shared"><Screen track={presenter.participant.screenShareTracks?.video} /></div>
                                <div className="lc-room__rail">
                                    {room.others.map((p) => <Thumb key={p.id} person={p} who={p.participant} speaking={speaking(p.id)} />)}
                                    <Thumb person={{ ...room.self, name: room.self.name }} who={meeting.self} mirror speaking={speaking(room.self.id)} />
                                </div>
                            </>
                        ) : person && sideBySide ? (
                            <div className="lc-room__duo">
                                <div className="lc-room__fill"><Main person={person} speaking={speaking(person.id)} /></div>
                                <div className="lc-room__fill"><Main person={room.self} who={meeting.self} you speaking={speaking(room.self.id)} /></div>
                            </div>
                        ) : person ? (
                            <div className="lc-room__fill">
                                {swap ? (
                                    <Main person={room.self} who={meeting.self} you speaking={speaking(room.self.id)}>
                                        <Me person={person} who={person.participant} you={false} speaking={speaking(person.id)} onSwap={() => setSwap(false)} />
                                    </Main>
                                ) : (
                                    <Main person={person} speaking={speaking(person.id)}>
                                        <Me person={room.self} who={meeting.self} speaking={speaking(room.self.id)} onSwap={() => setSwap(true)} />
                                    </Main>
                                )}
                            </div>
                        ) : (
                            <>
                                <Waiting entry={entry} />
                                <Me person={room.self} who={meeting.self} speaking={false} />
                            </>
                        )}
                    </main>
                )}
                <RtkParticipantsAudio meeting={meeting} />
            </RealtimeKitProvider>

            {room && entered === 'in' && (
                <nav className="lc-room__controls" aria-label="Call controls">
                    <Control icon={room.self.audio ? Mic : MicOff} label={room.self.audio ? 'Turn microphone off' : 'Turn microphone on'} tone={room.self.audio ? 'on' : 'off'} pressed={!room.self.audio} onClick={() => toggle('audio')} />
                    {!audioOnly && <Control icon={room.self.video ? Video : VideoOff} label={room.self.video ? 'Turn camera off' : 'Turn camera on'} tone={room.self.video ? 'on' : 'off'} pressed={!room.self.video} onClick={() => toggle('video')} />}
                    {canShare() && <Control icon={MonitorUp} label={room.self.sharing ? 'Stop sharing your screen' : 'Share your screen'} tone={room.self.sharing ? 'active' : 'on'} pressed={room.self.sharing} onClick={() => toggle('share')} className="lc-room__ctl-share" />}
                    {both && <Control icon={Headphones} label={audioOnly ? 'Audio only is on. Switch to video' : 'Switch to audio only, uses far less data'} tone={audioOnly ? 'active' : 'on'} pressed={audioOnly} onClick={switchWay} />}
                    {chatWho && (guestOfCall
                        ? <Control icon={FileText} label={panel ? 'Hide the files' : 'Files in this booking'} tone={panel ? 'active' : 'on'} pressed={panel} onClick={togglePanel} />
                        : (
                            <span className="lc-room__ctlwrap">
                                <Control icon={MessageSquare} label={panel ? 'Hide the chat' : unread ? `Chat, ${unread} new` : 'Chat'} tone={panel ? 'active' : 'on'} pressed={panel} onClick={togglePanel} />
                                {unread > 0 && !panel && <span className="lc-room__badge" aria-hidden="true">{unread > 9 ? '9+' : unread}</span>}
                            </span>
                        ))}
                    <div className="lc-room__more" ref={menuBox}>
                        <Control icon={Ellipsis} label="More" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)} />
                        {menu && (
                            <div className="lc-room__menu" role="menu" aria-label="More">
                                {person && !presenter && (
                                    <button type="button" role="menuitem" className="lc-room__menu-item" onClick={() => { setMenu(false); setSideBySide((v) => !v) }}>
                                        {sideBySide ? <PictureInPicture2 size={18} aria-hidden="true" /> : <Columns2 size={18} aria-hidden="true" />}{sideBySide ? 'One big, one small' : 'Side by side'}
                                    </button>
                                )}
                                <button type="button" role="menuitem" className="lc-room__menu-item" onClick={() => { setMenu(false); setSheet('settings') }}><Settings size={18} aria-hidden="true" />Settings</button>
                                <button type="button" role="menuitem" className="lc-room__menu-item" onClick={() => { setMenu(false); setSheet('trouble') }}><Stethoscope size={18} aria-hidden="true" />Troubleshooting</button>
                                {document.documentElement.requestFullscreen && <button type="button" role="menuitem" className="lc-room__menu-item lc-room__menu-full" onClick={fullScreen}><Expand size={18} aria-hidden="true" />Full screen</button>}
                            </div>
                        )}
                    </div>
                    <span className="lc-room__gap" aria-hidden="true" />
                    <Control icon={PhoneOff} label="Leave the call" tone="leave" wide onClick={leave} />
                </nav>
            )}

            {/* call2: the chat stays loaded while hidden, so new messages are counted on the Chat button. */}
            {chatWho && !guestOfCall && entered === 'in' && (
                <aside className="lc-room__panel" hidden={!panel} aria-label="Chat">
                    <Suspense fallback={null}>
                        <ChatRoom embedded appointmentId={chatWho.appointmentId} linkToken={chatWho.token} onClose={() => setPanel(false)} onTheirs={() => { if (!panelRef.current) setUnread((n) => n + 1) }} />
                    </Suspense>
                </aside>
            )}
            {chatWho && guestOfCall && entered === 'in' && panel && (
                <aside className="lc-room__panel" aria-label="Files">
                    <CallFiles who={chatWho} onClose={() => setPanel(false)} />
                </aside>
            )}

            {sheet === 'settings' && meeting && (
                <Sheet title="Settings" onClose={() => setSheet(null)}>
                    <Devices meeting={meeting} audioOnly={audioOnly} />
                </Sheet>
            )}
            {sheet === 'trouble' && meeting && (
                <Sheet title="Troubleshooting" onClose={() => setSheet(null)} wide>
                    <p className="lc-room__sheet-note">How your microphone, camera and connection are doing, measured live.</p>
                    <div className="lc-room__debug"><RtkDebugger meeting={meeting} /></div>
                </Sheet>
            )}
        </div>
    )
}

export default CallStage
