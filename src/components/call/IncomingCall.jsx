import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Phone } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { Button } from '../ui'
import { endRing, isLive, loadLiveRing, onCallPage, ringLeft, subscribeRings } from '../../services/rings'
import { listenForUnlock, startRingtone } from '../../services/ringtone'
import '../../styles/app/incoming-call.css'

const initials = (name) => String(name || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase()

// ring1: "Ana is calling" on any page of any open LocAppoint tab, with Answer and Not now and a soft
// ring. It goes on every tab and device at once when the call is answered, put off, hung up, or after
// 45 seconds. Never over a call page.
const IncomingCall = () => {
    const { user } = useAuth()
    const { pathname } = useLocation()
    const navigate = useNavigate()
    const [ring, setRing] = useState(null)
    const userId = user?.id || null

    // A ring heard again (the caller tried once more) rings 45 seconds from now.
    const take = useCallback((row) => {
        if (!row?.id) return
        setRing((cur) => {
            if (!isLive(row)) return cur && cur.id === row.id ? null : cur
            return { ...row, heardAt: Date.now() }
        })
    }, [])

    useEffect(() => listenForUnlock(), [])

    useEffect(() => {
        if (!userId) { setRing(null); return undefined }
        let gone = false
        loadLiveRing().then((row) => { if (!gone && row) take(row) }).catch(() => {})
        const off = subscribeRings(userId, take)
        return () => { gone = true; off() }
    }, [userId, take])

    // Quiet after 45 seconds; the server makes it a missed call in the bell.
    useEffect(() => {
        if (!ring) return undefined
        const timer = setTimeout(() => setRing((cur) => (cur && cur.id === ring.id && cur.heardAt === ring.heardAt ? null : cur)), Math.max(0, ringLeft(ring, ring.heardAt)))
        return () => clearTimeout(timer)
    }, [ring])

    const shown = Boolean(ring) && !onCallPage(pathname)
    const who = ring ? String(ring.from_name || 'Someone').trim() : ''
    const calling = `${who} is calling`

    // The ring, and the tab's title taking turns with the page's own, while it shows.
    useEffect(() => {
        if (!shown) return undefined
        const stop = startRingtone()
        let page = document.title
        let on = true
        document.title = calling
        const timer = setInterval(() => {
            if (document.title !== calling) page = document.title
            on = !on
            document.title = on ? calling : page
        }, 1500)
        return () => {
            stop()
            clearInterval(timer)
            if (document.title === calling) document.title = page
        }
    }, [shown, ring?.id, ring?.heardAt, calling]) // eslint-disable-line react-hooks/exhaustive-deps

    const notNow = useCallback(() => {
        if (!ring) return
        endRing(ring.id, 'declined').catch(() => {})
        setRing(null)
    }, [ring])

    const answer = () => {
        if (!ring) return
        endRing(ring.id, 'answered').catch(() => {})
        const id = ring.appointment_id
        setRing(null)
        navigate(`/call/${id}?answer=1`)
    }

    useEffect(() => {
        if (!shown) return undefined
        const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); notNow() } }
        document.addEventListener('keydown', esc, true)
        return () => document.removeEventListener('keydown', esc, true)
    }, [shown, notNow])

    if (!shown) return null
    const about = `About ${ring.service_name || 'your booking'}${ring.at_time ? ` at ${String(ring.at_time).slice(0, 5)}` : ''}. Through LocAppoint, no numbers.`
    return (
        <div className="lc-ring" role="alertdialog" aria-labelledby="lc-ring-title" aria-describedby="lc-ring-line">
            <span className="lc-ring__face" aria-hidden="true">{initials(who) || <Phone size={18} />}</span>
            <div className="lc-ring__text">
                <p id="lc-ring-title" className="lc-ring__title">{calling}</p>
                <p id="lc-ring-line" className="lc-ring__line">{about}</p>
            </div>
            <div className="lc-ring__actions">
                <Button variant="secondary" size="sm" onClick={notNow}>Not now</Button>
                <Button size="sm" icon={Phone} onClick={answer}>Answer</Button>
            </div>
        </div>
    )
}

export default IncomingCall
