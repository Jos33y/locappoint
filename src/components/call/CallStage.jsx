import { useEffect, useRef, useState } from 'react'
import { RealtimeKitProvider, useRealtimeKitClient } from '@cloudflare/realtimekit-react'
import { RtkMeeting, provideRtkDesignSystem } from '@cloudflare/realtimekit-react-ui'
import { Headphones, Video } from 'lucide-react'
import { minutesUntil } from '../../services/calls'
import { rtkTheme } from './rtkTheme'
import { Connecting } from './CallLoading'

// The call itself: RealtimeKit's meeting screens in our look, under our own bar. The room closes
// 15 minutes after the booked end (a free first call at its cap, with none after), so this leaves on
// its own then. When the service allows both ways,
// switching leaves the room and comes back in the other way, with the microphone as it was.
const CallStage = ({ entry, authToken, way, media, onLeft, onSwitch }) => {
    const [meeting, initMeeting] = useRealtimeKitClient()
    const box = useRef(null)
    const [now, setNow] = useState(() => Date.now())
    const endsAt = Date.parse(entry.ends_at)
    const closesAt = Date.parse(entry.closes_at)
    const switching = useRef(null)
    const both = Array.isArray(entry.ways) ? entry.ways.length > 1 : true
    const other = way === 'audio' ? 'video' : 'audio'

    useEffect(() => {
        initMeeting({ authToken, defaults: { audio: media.audio, video: media.video } })
    }, [authToken]) // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (box.current) provideRtkDesignSystem(box.current, rtkTheme())
    }, [])

    useEffect(() => {
        if (!meeting) return undefined
        const left = () => (switching.current ? onSwitch(switching.current.way, switching.current.media) : onLeft())
        meeting.self.on('roomLeft', left)
        const close = setTimeout(() => { meeting.leave().catch(() => onLeft()) }, Math.max(0, closesAt - Date.now()))
        return () => { meeting.self.off('roomLeft', left); clearTimeout(close) }
    }, [meeting, closesAt]) // eslint-disable-line react-hooks/exhaustive-deps

    // contact2c: a free call ends at its cap with no time after, so its last minute counts in seconds.
    const free = Number(entry.free_minutes) > 0
    const lastMinute = free && closesAt - now <= 60000
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), lastMinute ? 1000 : free && closesAt - Date.now() < 90000 ? 5000 : 30000)
        return () => clearInterval(timer)
    }, [lastMinute]) // eslint-disable-line react-hooks/exhaustive-deps

    const switchWay = () => {
        if (!meeting || switching.current) return
        switching.current = { way: other, media: { audio: meeting.self.audioEnabled !== false, video: other === 'video' } }
        meeting.leave().catch(() => onSwitch(switching.current.way, switching.current.media))
    }

    const left = minutesUntil(endsAt, now)
    return (
        <div className="lc-call__stage" ref={box}>
            <header className="lc-call__bar">
                <div className="lc-call__bar-what">
                    <h1 className="lc-call__bar-title">{entry.service_name}</h1>
                    <p className="lc-call__bar-meta">With {entry.other_name}</p>
                </div>
                {both && meeting && (
                    <button type="button" className="lc-call__switch" onClick={switchWay}>
                        {other === 'audio' ? <Headphones size={16} aria-hidden="true" /> : <Video size={16} aria-hidden="true" />}
                        {other === 'audio' ? 'Audio only' : 'Video'}
                    </button>
                )}
                {entry.kind === 'visit' ? (
                    <span className="lc-call__chip">Through LocAppoint, no numbers</span>
                ) : lastMinute ? (
                    <span className="lc-call__chip is-ending" role="status">
                        Free call ends in <b>{Math.max(0, Math.ceil((closesAt - now) / 1000))}</b> s
                    </span>
                ) : (
                    <span className="lc-call__chip">
                        {now < endsAt ? <><b>{left}</b> min left{free ? ', free call' : ''}</> : <>Closes in <b>{minutesUntil(closesAt, now)}</b> min</>}
                    </span>
                )}
            </header>
            <div className="lc-call__meeting">
                <RealtimeKitProvider value={meeting} fallback={<Connecting name={entry.other_name} />}>
                    <RtkMeeting mode="fill" meeting={meeting} showSetupScreen={false} applyDesignSystem={false} />
                </RealtimeKitProvider>
            </div>
        </div>
    )
}

export default CallStage
