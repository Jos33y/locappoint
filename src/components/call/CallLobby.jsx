import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, Clock, Headphones, Lock, Mic, MicOff, Video, VideoOff } from 'lucide-react'
import { Button, PopAbove } from '../ui'
import { minutesSince, minutesUntil, peopleInRoom } from '../../services/calls'
import { CallBrandBar } from './CallBrand'

const initials = (name) => String(name || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase()
// Device names can carry a hardware code, such as (04f2:b6ab); it is left off.
const cleanLabel = (label) => String(label || '').replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, '') || 'Unnamed device'

// callfix1: when the call starts, said as words: "Starts in 3 min", "Starts now", "Started 2 min ago".
export const startLine = (startsAt, now) => {
    if (now < startsAt) {
        const m = minutesUntil(startsAt, now)
        return m >= 60 ? `Starts in ${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ''}`.trim() : `Starts in ${m} min`
    }
    const m = minutesSince(startsAt, now)
    return m < 1 ? 'Starts now' : `Started ${m} min ago`
}

// How loud the microphone hears you, 0 to 1, read a few times a second.
const useMicLevel = (on, deviceId) => {
    const [level, setLevel] = useState(0)
    useEffect(() => {
        if (!on || !navigator.mediaDevices?.getUserMedia || typeof window.AudioContext === 'undefined') { setLevel(0); return undefined }
        let gone = false
        let stream = null
        let ctx = null
        let timer = null
        navigator.mediaDevices.getUserMedia({ audio: deviceId ? { deviceId: { exact: deviceId } } : true, video: false })
            .then((s) => {
                if (gone) { s.getTracks().forEach((t) => t.stop()); return }
                stream = s
                ctx = new window.AudioContext()
                const meter = ctx.createAnalyser()
                meter.fftSize = 512
                ctx.createMediaStreamSource(s).connect(meter)
                const data = new Uint8Array(meter.fftSize)
                timer = setInterval(() => {
                    meter.getByteTimeDomainData(data)
                    let peak = 0
                    for (let i = 0; i < data.length; i += 1) peak = Math.max(peak, Math.abs(data[i] - 128))
                    setLevel(Math.min(1, peak / 64))
                }, 100)
            })
            .catch(() => {})
        return () => {
            gone = true
            clearInterval(timer)
            stream?.getTracks().forEach((t) => t.stop())
            ctx?.close().catch(() => {})
            setLevel(0)
        }
    }, [on, deviceId])
    return level
}

// Before joining: your camera, your microphone, video or audio only (as the service allows), and who is already in. The
// camera is only switched on here for the preview and handed over when you join.
export const CallLobby = ({ entry, live, back, joining, error, onJoin }) => {
    const ways = Array.isArray(entry.ways) && entry.ways.length ? entry.ways : ['video', 'audio']
    const [way, setWay] = useState(ways[0])
    const [mic, setMic] = useState(true)
    const [cam, setCam] = useState(true)
    const [blocked, setBlocked] = useState(false)
    const [now, setNow] = useState(() => Date.now())
    const [devices, setDevices] = useState({ audio: [], video: [] })
    const [camId, setCamId] = useState('')
    const [micId, setMicId] = useState('')
    const level = useMicLevel(mic, micId)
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
        navigator.mediaDevices.getUserMedia({ video: camId ? { deviceId: { exact: camId } } : { facingMode: 'user' }, audio: false })
            .then((s) => {
                if (cancelled) { s.getTracks().forEach((t) => t.stop()); return }
                stream.current = s
                setBlocked(false)
                if (preview.current) preview.current.srcObject = s
                listDevices()
            })
            .catch(() => { if (!cancelled) setBlocked(true) })
        return () => {
            cancelled = true
            stream.current?.getTracks().forEach((t) => t.stop())
            stream.current = null
        }
    }, [showCamera, camId]) // eslint-disable-line react-hooks/exhaustive-deps

    // Once the browser has allowed the camera or microphone, it names the devices; then they can be picked.
    const listDevices = () => navigator.mediaDevices?.enumerateDevices?.()
        .then((all) => {
            const named = all.filter((d) => d.label)
            setDevices({ audio: named.filter((d) => d.kind === 'audioinput'), video: named.filter((d) => d.kind === 'videoinput') })
        })
        .catch(() => {})
    useEffect(() => { if (mic) setTimeout(listDevices, 600) }, [mic]) // eslint-disable-line react-hooks/exhaustive-deps

    const join = () => {
        stream.current?.getTracks().forEach((t) => t.stop())
        stream.current = null
        onJoin(way, { audio: mic, video: way === 'video' && cam && !blocked, audioDevice: micId || undefined, videoDevice: camId || undefined })
    }

    const soon = now < startsAt && minutesUntil(startsAt, now) <= 3
    const pickers = [
        way === 'video' && cam && devices.video.length > 1 && ['video', 'Camera', Video, devices.video, camId, setCamId],
        mic && devices.audio.length > 1 && ['audio', 'Microphone', Mic, devices.audio, micId, setMicId],
    ].filter(Boolean)
    const who = String(entry.other_name || 'They').split(/\s+/)[0]

    return (
        <div className="lc-call">
            <CallBrandBar />
            <header className="lc-call__top">
                <Link to={back} className="lc-call__back" aria-label="Back to the booking"><ChevronLeft size={20} aria-hidden="true" /></Link>
                <div className="lc-call__top-what">
                    <h1 className="lc-call__top-title">{entry.service_name}</h1>
                    <p className="lc-call__top-meta">With {entry.other_name}</p>
                </div>
                <p className={`lc-call__when${soon || now >= startsAt ? ' is-now' : ''}`}><Clock size={15} aria-hidden="true" />{startLine(startsAt, now)}</p>
            </header>

            <main className="lc-call__lobby">
                <div className="lc-call__preview">
                    {showCamera && !blocked
                        ? <video ref={preview} className="lc-call__video" autoPlay muted playsInline aria-label="Your camera" />
                        : <span className="lc-call__me" aria-hidden="true">{initials(entry.name) || 'You'}</span>}
                    <span className="lc-call__you">You</span>
                    <div className="lc-call__toggles">
                        <button type="button" className="lc-call__toggle" aria-pressed={mic} aria-label={mic ? 'Turn microphone off' : 'Turn microphone on'} onClick={() => setMic((v) => !v)} style={{ '--level': mic ? level.toFixed(2) : 0 }}>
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

                    {pickers.length > 0 && (
                        <div className="lc-call__devices">
                            {pickers.map(([kind, label, Icon, list, value, set]) => (
                                <label key={kind} className="lc-call__device">
                                    <Icon size={16} aria-hidden="true" />
                                    <span className="lc-call__sr">{label}</span>
                                    <select value={value || list[0]?.deviceId || ''} onChange={(e) => set(e.target.value)} aria-label={label}>
                                        {list.map((d) => <option key={d.deviceId} value={d.deviceId}>{cleanLabel(d.label)}</option>)}
                                    </select>
                                </label>
                            ))}
                        </div>
                    )}

                    <p className={`lc-call__who${live > 0 ? ' is-in' : ''}`}>
                        <span className="lc-call__avatar" aria-hidden="true">{initials(entry.other_name)}</span>
                        <span>{live > 0 ? peopleInRoom(live) : entry.kind === 'visit' ? `It rings wherever ${who} has LocAppoint open, and on their phone with the app. The chat shows you called.` : `${who} has not joined yet`}</span>
                    </p>

                    <div className="lc-call__go">
                        <PopAbove alert={error ? { tone: 'danger', title: error, action: { label: 'Try again', onClick: join } } : null}>
                            <Button size="lg" full loading={joining} onClick={join}>{entry.kind === 'visit' && live === 0 ? `Call ${String(who).split(' ')[0]}` : 'Join now'}</Button>
                        </PopAbove>
                        <p className="lc-call__private"><Lock size={13} aria-hidden="true" />{entry.kind === 'visit' ? 'No numbers shared. Never recorded or transcribed' : 'Never recorded or transcribed'}</p>
                    </div>
                </div>
            </main>
        </div>
    )
}
