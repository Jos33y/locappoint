import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { BellRing } from 'lucide-react'
import { Button, PopAbove, Sheet } from '../ui'
import { useAuth } from '../../hooks/useAuth'
import { isNative } from '../../services/native'
import { deviceInfo, openAppSettings, stopsInBackground } from '../../services/device'
import { askPush, markAsked, needsHomeScreen, onPushOpen, pastFirstDay, pushAvailable, pushOnWeb, pushPermission, setPushEnabled, startPush, wasAsked } from '../../services/push'
import '../../styles/system.css'

const COPY = {
    business: 'New bookings, requests, moves and cancellations reach your phone the moment they happen, even with the app closed.',
    client: 'Your confirmations, any change from the business, and a reminder the day before and two hours before.',
}
// ring1 part 2: in a browser.
const WEB_COPY = {
    business: 'New bookings, requests, moves and cancellations reach you the moment they happen, even with LocAppoint closed.',
    client: COPY.client,
}

// Mounted in the portal and client shells: connects this phone, opens tapped notifications,
// and asks once, in our words first, before the phone's own prompt.
const PushSetup = ({ audience, hold = false }) => {
    const navigate = useNavigate()
    const { pathname } = useLocation()
    const { userProfile } = useAuth()
    const [asking, setAsking] = useState(false)
    const [busy, setBusy] = useState(false)
    const userId = userProfile?.id
    const off = userProfile?.push_enabled === false
    const settingUp = pathname.startsWith('/portal/setup')

    useEffect(() => onPushOpen((link) => navigate(link)), [navigate])

    useEffect(() => {
        if (!userId || !pushAvailable()) return undefined
        let cancelled = false
        let timer
        pushPermission().then((state) => {
            if (cancelled) return
            if (state === 'granted') startPush().catch((err) => console.warn('Notifications could not start:', err))
            else if (String(state).startsWith('prompt') && !wasAsked() && !off && !hold && !settingUp
                && (!pushOnWeb() || pastFirstDay(userProfile?.created_at))) timer = setTimeout(() => setAsking(true), 1500)
        })
        return () => { cancelled = true; clearTimeout(timer) }
    }, [userId, off, hold, settingUp]) // eslint-disable-line react-hooks/exhaustive-deps

    const later = () => {
        markAsked()
        setAsking(false)
    }

    const turnOn = async () => {
        setBusy(true)
        try {
            await askPush()
        } catch (err) {
            console.warn('Notifications could not start:', err)
        }
        setBusy(false)
        setAsking(false)
    }

    return (
        <Sheet
            open={asking}
            onClose={later}
            title="Turn on notifications"
            footer={(
                <div className="lc-sys-push__acts">
                    <Button variant="quiet" onClick={later}>Not now</Button>
                    <Button icon={BellRing} loading={busy} onClick={turnOn}>Turn on</Button>
                </div>
            )}
        >
            <div className="lc-sys-push">
                <span className="lc-sys-push__icon" aria-hidden="true"><BellRing size={26} /></span>
                <p className="lc-sys-push__text">{(pushOnWeb() ? WEB_COPY : COPY)[audience] || COPY.client}</p>
                <p className="lc-sys-push__note">Change it any time in <Link to={audience === 'business' ? '/portal/settings' : '/client/profile'} onClick={later}>Settings</Link>.</p>
            </div>
        </Sheet>
    )
}

export default PushSetup

// The Settings row: a switch in the Android app, a pointer to the app on the website.
// 1.0.8: Tecno, Infinix and itel phones stop apps in the background to save battery, and with them the
// notifications. On those phones only, under the switch: how to let LocAppoint run, and a way there.
export const BatteryRow = ({ Row, rule = null }) => {
    const [show, setShow] = useState(false)
    useEffect(() => {
        let cancelled = false
        deviceInfo().then((info) => { if (!cancelled) setShow(stopsInBackground(info)) })
        return () => { cancelled = true }
    }, [])
    if (!show) return null
    return (
        <>
            {rule}
            <Row title="Keep notifications coming" detail="This phone can stop LocAppoint in the background to save battery. Open the app's settings, tap Battery, and choose No restrictions.">
                <Button variant="secondary" size="sm" onClick={() => openAppSettings()}>Open settings</Button>
            </Row>
        </>
    )
}

export const PushRow = ({ Row }) => {
    const { userProfile, refreshProfile } = useAuth()
    const [permission, setPermission] = useState(null)
    const [on, setOn] = useState(userProfile?.push_enabled !== false)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const available = pushAvailable()

    useEffect(() => { setOn(userProfile?.push_enabled !== false) }, [userProfile?.push_enabled])
    useEffect(() => {
        if (available) pushPermission().then(setPermission)
    }, [available])

    // profile1: say what this phone can do. An iPhone has no LocAppoint app yet, so it is not sent to
    // the Android one; a computer is told the app is for the phone.
    if (!available) {
        // ring1 part 2: Apple lets a website notify only from the Home Screen.
        if (needsHomeScreen()) {
            return <Row title="Notifications on this browser" detail="On iPhone, add LocAppoint to your Home Screen first: tap Share, then Add to Home Screen. Then turn notifications on here." />
        }
        const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
        const android = /Android/.test(navigator.userAgent)
        if (iphone || isNative()) {
            return <Row title="Phone notifications" detail="They come with the LocAppoint app for iPhone, when it is on the App Store. Until then, every email and the bell carry the same news." />
        }
        return (
            <Row title="Phone notifications" detail={android
                ? 'In the LocAppoint app for Android, the same news arrives as notifications, even with the app closed.'
                : 'On an Android phone, the LocAppoint app brings the same news as notifications, even with the app closed.'}>
                <Link to="/app" className="lc-sys-push__get">{android ? 'Get the app' : 'See the app'}</Link>
            </Row>
        )
    }

    const blocked = permission === 'denied'
    const showing = on && permission === 'granted'

    const toggle = async () => {
        setBusy(true)
        setError('')
        try {
            if (!showing) {
                const state = permission === 'granted' ? 'granted' : await askPush()
                setPermission(state)
                if (state !== 'granted') {
                    setBusy(false)
                    return
                }
                await setPushEnabled(true)
                setOn(true)
            } else {
                await setPushEnabled(false)
                setOn(false)
            }
            refreshProfile?.()
        } catch (err) {
            console.error('Notification switch failed:', err)
            setError('That did not save. Check your connection and try again.')
        }
        setBusy(false)
    }

    const browser = pushOnWeb()
    const title = browser ? 'Notifications on this browser' : 'Phone notifications'
    const detail = browser
        ? blocked
            ? 'Blocked in this browser. Click the lock next to the address, then allow notifications.'
            : 'New bookings, changes and calls reach this browser, even with LocAppoint closed.'
        : blocked
            ? 'Blocked on this phone. Open your phone\'s Settings, then Apps, LocAppoint, Notifications, and allow them.'
            : 'Bookings and changes on this phone, the moment they happen.'
    // On an Android browser the app is still the better way, so it stays offered beside the switch.
    const androidBrowser = browser && /Android/.test(navigator.userAgent)

    return (
        <Row title={title} detail={detail}>
            {androidBrowser && <Link to="/app" className="lc-sys-push__get">Get the app</Link>}
            {/* clean3b: a switch that did not save says so above itself. */}
            <PopAbove end alert={error ? { tone: 'danger', title: error } : null} onClose={() => setError('')}>
            <button
                type="button"
                role="switch"
                aria-checked={showing}
                aria-label={title}
                disabled={busy || blocked}
                className={`ui-switch${showing ? ' is-on' : ''}`}
                onClick={toggle}
            >
                <span className="ui-switch__thumb" />
            </button>
            </PopAbove>
        </Row>
    )
}
