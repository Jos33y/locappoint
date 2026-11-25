import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, Headphones, Lock, Mic, MicOff, Video, VideoOff } from 'lucide-react'
import { Button } from '../ui'
import { minutesSince, minutesUntil, peopleInRoom } from '../../services/calls'

const initials = (name) => String(name || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase()

// Before joining: your camera, your microphone, video or audio only (as the service allows), and who is already in. The
// camera is only switched on here for the preview and handed over when you join.
export const CallLobby = ({ entry, live, back, joining, error, onJoin }) => {
    const ways = Array.isArray(entry.ways) && entry.ways.length ? entry.ways : ['video', 'audio']
    const [way, setWay] = useState(ways[0])
    const [mic, setMic] = useState(true)
    const [cam, setCam] = useState(true)
    const [blocked, setBlocked] = useState(false)
    const [now, setNow] = useState(() => Date.now())
    const preview = useRef(null)
    const stream = useRef(null)
    const startsAt = Date.parse(entry.starts_at)
    const showCamera = way === 'video' && cam

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 30000)
        return () => clearInterval(timer)
    }, [])

    useEffect(() => {
        if (!showCamera || !navigator.mediaDevices?.getUserMedia) return undefined
        let cancelled = false
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false })
            .then((s) => {
                if (cancelled) { s.getTracks().forEach((t) => t.stop()); return }
                stream.current = s
                setBlocked(false)
                if (preview.current) preview.current.srcObject = s
            })
            .catch(() => { if (!cancelled) setBlocked(true) })
        return () => {
            cancelled = true
            stream.current?.getTracks().forEach((t) => t.stop())
            stream.current = null
        }
    }, [showCamera])

    const join = () => {
        stream.current?.getTracks().forEach((t) => t.stop())
        stream.current = null
        onJoin(way, { audio: mic, video: way === 'video' && cam && !blocked })
    }

    const timer = now < startsAt ? `${minutesUntil(startsAt, now)} min` : `On ${minutesSince(startsAt, now)} min`
    const who = String(entry.other_name || 'They').split(/\s+/)[0]

    return (
        <div className="lc-call">
            <header className="lc-call__top">
                <Link to={back} className="lc-call__back" aria-label="Back to the booking"><ChevronLeft size={20} aria-hidden="true" /></Link>
                <div className="lc-call__top-what">
                    <h1 className="lc-call__top-title">{entry.service_name}</h1>
                    <p className="lc-call__top-meta">With {entry.other_name}</p>
                </div>
                <span className="lc-call__chip"><b>{timer}</b></span>
            </header>

            <main className="lc-call__lobby">
                <div className="lc-call__preview">
                    {showCamera && !blocked
                        ? <video ref={preview} className="lc-call__video" autoPlay muted playsInline aria-label="Your camera" />
                        : <span className="lc-call__me" aria-hidden="true">{initials(entry.name) || 'You'}</span>}
                    <span className="lc-call__tag">You</span>
                    <div className="lc-call__toggles">
                        <button type="button" className="lc-call__toggle" aria-pressed={mic} aria-label={mic ? 'Turn microphone off' : 'Turn microphone on'} onClick={() => setMic((v) => !v)}>
                            {mic ? <Mic size={20} aria-hidden="true" /> : <MicOff size={20} aria-hidden="true" />}
                        </button>
                        {way === 'video' && (
                            <button type="button" className="lc-call__toggle" aria-pressed={cam} aria-label={cam ? 'Turn camera off' : 'Turn camera on'} onClick={() => setCam((v) => !v)}>
                                {cam ? <Video size={20} aria-hidden="true" /> : <VideoOff size={20} aria-hidden="true" />}
                            </button>
                        )}
                    </div>
                </div>
                <div className="lc-call__side">
                    {blocked && way === 'video' && cam && (
                        <p className="lc-call__warn">Your camera is blocked. Allow it in your browser settings, or join with audio only.</p>
                    )}

                    {ways.length > 1 ? (
                        <>
                            <div className="lc-call__ways" role="radiogroup" aria-label="How you join">
                                <button type="button" role="radio" aria-checked={way === 'video'} className="lc-call__way" onClick={() => setWay('video')}>
                                    <Video size={16} aria-hidden="true" />Video
                                </button>
                                <button type="button" role="radio" aria-checked={way === 'audio'} className="lc-call__way" onClick={() => setWay('audio')}>
                                    <Headphones size={16} aria-hidden="true" />Audio only
                                </button>
                            </div>
                            <p className="lc-call__hint">Audio only uses far less data. You can switch during the call.</p>
                        </>
                    ) : way === 'audio' && (
                        <p className="lc-call__only"><Headphones size={16} aria-hidden="true" />An audio call. It uses far less data.</p>
                    )}

                    <p className={`lc-call__who${live > 0 ? ' is-in' : ''}`}>
                        <span className="lc-call__avatar" aria-hidden="true">{initials(entry.other_name)}</span>
                        <span>{live > 0 ? peopleInRoom(live) : entry.kind === 'visit' ? `With the LocAppoint app, ${who}'s phone rings when you call. The chat shows you called.` : `${who} has not joined yet`}</span>
                    </p>

                    <div className="lc-call__go">
                        {error && <p className="lc-call__error" role="alert">{error}</p>}
                        <Button size="lg" full loading={joining} onClick={join}>{entry.kind === 'visit' && live === 0 ? `Call ${String(who).split(' ')[0]}` : 'Join now'}</Button>
                        <p className="lc-call__private"><Lock size={13} aria-hidden="true" />{entry.kind === 'visit' ? 'No numbers shared. Never recorded or transcribed' : 'Never recorded or transcribed'}</p>
                    </div>
                </div>
            </main>
        </div>
    )
}
