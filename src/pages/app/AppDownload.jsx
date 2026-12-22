import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { ArrowDown, Bell, CalendarCheck, Download, Gift, Link2, RefreshCw, ShieldCheck, Smartphone, UserRound } from 'lucide-react'
import AppHeader from '../../components/common/AppHeader'
import AppFooter from '../../components/common/Appfooter'
import { Button, QrCode } from '../../components/ui'
import CityPattern from '../../components/brand/CityPattern'
import BusinessTile from '../../components/brand/BusinessTile'
import { useCity } from '../../hooks/useCity'
import { isNative, WEB_ORIGIN } from '../../services/native'
import { loadRelease, releaseFile } from '../../services/release'
import { AppStage, citySample } from './AppShots'
import { Alert, Ring, daylightOf } from './home/Drawings'
import '../../styles/app/download.css'

const PAGE = `${WEB_ORIGIN}/app`
const PLAY = 'https://play.google.com/store/apps/details?id=com.locappoint.app'

const size = (bytes) => (bytes ? `${(bytes / 1048576).toFixed(1)} MB` : '')

// Which phone is reading, so the right button leads. window.__locaDevice lets tests pick one.
const device = () => {
    if (typeof window === 'undefined') return 'desktop'
    if (window.__locaDevice) return window.__locaDevice
    const ua = navigator.userAgent || ''
    if (/android/i.test(ua)) return 'android'
    if (/iphone|ipad|ipod/i.test(ua)) return 'ios'
    return 'desktop'
}

const FAQ = [
    ['Is it safe to install from this page?', 'Yes. Every Android build is signed with LocAppoint\'s own key, and your phone only accepts updates signed the same way. In Nigeria it is on Google Play, and everything lives in your account, so nothing is lost when you move.'],
    ['When is the iPhone app coming?', 'Soon, on the App Store. Until then, locappoint.com in Safari does everything the app does, and you can add it to your Home Screen.'],
    ['Does it cost anything?', 'The app is free to download. Clients book for free, and LocAppoint is free for businesses during the beta.'],
    ['Do I need a new account?', 'No. Sign in with the email or Google account you already use on locappoint.com. Your bookings, clients and settings are already there.'],
    ['How do updates work?', 'The app tells you when a new version is ready, and one tap gets it.'],
    ['Which phones does it run on?', 'Android 7.0 and newer. iPhone follows with the App Store.'],
]

const AppDownload = () => {
    const [release, setRelease] = useState(undefined)
    const [on] = useState(device)
    // The phones and examples follow the country picked in the header; anyone, anywhere, sees one of ours.
    const [city] = useCity()
    const sample = citySample(city.sample)
    const [daylight] = useState(() => daylightOf())

    useEffect(() => {
        let cancelled = false
        loadRelease().then((r) => { if (!cancelled) setRelease(r) })
        return () => { cancelled = true }
    }, [])

    if (isNative()) return <Navigate to="/me" replace />

    const apk = release ? releaseFile(release) : null
    // Live on Google Play in Nigeria only; everywhere else the signed APK from this page.
    const onPlay = city.iso === 'NG'
    // The version and size belong to the APK; Play shows its own.
    const meta = ['Free', !onPlay && release && `Version ${release.version}`, !onPlay && release?.size && size(release.size)].filter(Boolean)

    const androidCta = onPlay
        ? <Button size="lg" icon={Download} href={PLAY} variant={on === 'ios' ? 'secondary' : 'primary'} className="lc-dl-hero__cta">Get it on Google Play</Button>
        : apk
        ? <Button size="lg" icon={Download} href={apk} variant={on === 'ios' ? 'secondary' : 'primary'} className="lc-dl-hero__cta">Download for Android</Button>
        : <Button size="lg" icon={ArrowDown} href="#get" variant="secondary" className="lc-dl-hero__cta">{release === null ? 'Android now, iPhone soon' : 'Get the app'}</Button>
    const iosCta = (primary) => (
        <Button size="lg" icon={Smartphone} href="#lc-dl-ios" variant={primary ? 'primary' : 'secondary'} className="lc-dl-hero__cta">
            {primary ? 'Add to your Home Screen' : 'iPhone, coming soon'}
        </Button>
    )

    return (
        <div className="lc-dl">
            <AppHeader />
            <main className="lc-dl__main">
                <section className="lc-dl-hero" aria-labelledby="lc-dl-title">
                    <div className="lc-dl-hero__copy">
                        <img className="lc-dl-hero__icon" src="/brand/loca-app-icon-azure.svg" alt="" width="96" height="96" />
                        <p className="lc-dl-hero__kicker">The LocAppoint app</p>
                        <h1 id="lc-dl-title" className="lc-dl-hero__title">Every booking.<br />In your pocket.</h1>
                        <p className="lc-dl-hero__lede">Run your day as a business, or book your next appointment as a client. One app, on the same account as the website.</p>

                        <div className="lc-dl-hero__ctas">
                            {on === 'ios' ? <>{iosCta(true)}{androidCta}</> : <>{androidCta}{iosCta(false)}</>}
                        </div>
                        <p className="lc-dl-hero__meta">{meta.map((m) => <span key={m}>{m}</span>)}</p>

                        <aside className="lc-dl__scan" aria-label="Open this page on your phone">
                            <QrCode value={`${PAGE}?src=qr`} label={`QR code for ${PAGE}`} size={96} />
                            <p><strong>On a computer?</strong> Point your phone&apos;s camera here to open this page there.</p>
                        </aside>
                    </div>

                    <AppStage city={city.sample} world={city.world} light={city.light} />
                </section>

                <section className="lc-dl-section" aria-labelledby="lc-dl-made">
                    <header className="lc-dl-section__head">
                        <p className="lc-dl-section__kicker">Made for the phone</p>
                        <h2 id="lc-dl-made" className="lc-dl-section__title">Everything the website does, one tap away.</h2>
                    </header>
                    <div className="lc-dl-bento">
                        <article className="lc-dl-tile is-wide">
                            <div>
                                <p className="lc-dl-tile__label"><CalendarCheck size={16} aria-hidden="true" />For businesses</p>
                                <h3 className="lc-dl-tile__title">Your day, the moment you open it.</h3>
                                <p className="lc-dl-tile__text">Who is coming, what they booked, and the gaps still open. Move, confirm or cancel in a tap.</p>
                            </div>
                            <div className="lc-dl-tile__art lc-dl-tile__art--ring" aria-hidden="true">
                                <Ring size={150} now={daylight.clock} />
                            </div>
                        </article>

                        <article className="lc-dl-tile">
                            <p className="lc-dl-tile__label"><Smartphone size={16} aria-hidden="true" />For clients</p>
                            <h3 className="lc-dl-tile__title">Book in a few taps.</h3>
                            <p className="lc-dl-tile__text">Pick a service, pick a time, done.</p>
                            <div className="lc-dl-tile__slots" aria-hidden="true">
                                <span>10:00</span><span className="is-on">10:30</span><span className="is-gone">11:00</span><span>11:30</span>
                            </div>
                        </article>

                        <article className="lc-dl-tile">
                            <p className="lc-dl-tile__label"><Bell size={16} aria-hidden="true" />Reminders</p>
                            <h3 className="lc-dl-tile__title">Fewer gaps in your day.</h3>
                            <p className="lc-dl-tile__text">Clients are reminded the day before and two hours before. You do nothing.</p>
                            <div className="lc-dl-tile__push" aria-hidden="true">
                                <Alert title="Reminder" line={`Today 15:30 at ${sample.business}`} sub={sample.service} when="13:30" />
                            </div>
                        </article>

                        <article className="lc-dl-tile">
                            <p className="lc-dl-tile__label"><Link2 size={16} aria-hidden="true" />Your link</p>
                            <h3 className="lc-dl-tile__title">Share it anywhere.</h3>
                            <p className="lc-dl-tile__text">Send your booking page to WhatsApp, or save your QR poster straight to the phone.</p>
                            <span className="lc-dl-tile__link" aria-hidden="true">
                                <BusinessTile name={sample.business} city={city.world} className="lc-dl-tile__tile" />
                                <span>locappoint.com/<b>your-name</b></span>
                            </span>
                        </article>

                        <article className="lc-dl-tile">
                            <p className="lc-dl-tile__label"><RefreshCw size={16} aria-hidden="true" />Updates</p>
                            <h3 className="lc-dl-tile__title">It tells you when it is new.</h3>
                            <p className="lc-dl-tile__text">A new version shows up as one quiet line. Tap Update, carry on.</p>
                            <div className="lc-dl-tile__update" aria-hidden="true"><span>A new version is ready</span><b>Update</b></div>
                        </article>
                    </div>
                </section>

                <section id="get" className="lc-dl-section" aria-labelledby="lc-dl-get">
                    <header className="lc-dl-section__head">
                        <p className="lc-dl-section__kicker">Get it</p>
                        <h2 id="lc-dl-get" className="lc-dl-section__title">Two minutes to install.</h2>
                    </header>
                    <div className="lc-dl__grid">
                        <article className={`lc-dl-card${on === 'ios' ? '' : ' is-lead'}`} aria-labelledby="lc-dl-android">
                            <header className="lc-dl-card__head">
                                <h3 id="lc-dl-android" className="lc-dl-card__title">Android</h3>
                                {release && !onPlay && <span className="lc-dl-card__meta">{`Version ${release.version}${release.size ? `, ${size(release.size)}` : ''}`}</span>}
                            </header>
                            {onPlay && (
                                <>
                                    <p className="lc-dl-card__text">Get it on Google Play. Updates come through Play.</p>
                                    <Button size="lg" icon={Download} href={PLAY} className="lc-dl-card__cta">Get it on Google Play</Button>
                                </>
                            )}
                            {!onPlay && release === undefined && <p className="lc-dl-card__text">Checking the latest version.</p>}
                            {!onPlay && release === null && <p className="lc-dl-card__text">The Android app is live. If the download does not show, refresh this page.</p>}
                            {!onPlay && release && (
                                <>
                                    <p className="lc-dl-card__text">Install it straight from here. Google Play follows in Portugal.</p>
                                    <Button size="lg" icon={Download} href={apk} className="lc-dl-card__cta">Download for Android</Button>
                                    <ol className="lc-dl-card__steps">
                                        <li><b>Download</b><span>Tap the button, then open the file when it finishes.</span></li>
                                        <li><b>Allow</b><span>If your phone asks, allow installs from your browser, for this one app.</span></li>
                                        <li><b>Sign in</b><span>Open LocAppoint and use your usual account.</span></li>
                                    </ol>
                                </>
                            )}
                        </article>

                        <article className={`lc-dl-card${on === 'ios' ? ' is-lead' : ''}`} aria-labelledby="lc-dl-ios">
                            <header className="lc-dl-card__head">
                                <h3 id="lc-dl-ios" className="lc-dl-card__title">iPhone</h3>
                                <span className="lc-dl-card__meta">Coming soon</span>
                            </header>
                            <p className="lc-dl-card__text">The iPhone app is coming soon to the App Store. Until then, locappoint.com in Safari does everything the app does.</p>
                            <ol className="lc-dl-card__steps">
                                <li><b>Open</b><span>Go to locappoint.com in Safari and sign in.</span></li>
                                <li><b>Share</b><span>Tap the Share button at the bottom of the screen.</span></li>
                                <li><b>Add</b><span>Tap Add to Home Screen. LocAppoint opens like an app.</span></li>
                            </ol>
                        </article>
                    </div>
                </section>

                <section className="lc-dl-trust" aria-label="Good to know">
                    <div>
                        <ShieldCheck size={22} aria-hidden="true" />
                        <h3>Signed by LocAppoint</h3>
                        <p>Every build carries our key. Only install it from Google Play or this page.</p>
                    </div>
                    <div>
                        <UserRound size={22} aria-hidden="true" />
                        <h3>One account</h3>
                        <p>The app and locappoint.com share everything. Nothing to move.</p>
                    </div>
                    <div>
                        <Gift size={22} aria-hidden="true" />
                        <h3>Free to download</h3>
                        <p>Clients book free. Businesses are free during the beta.</p>
                    </div>
                </section>

                <section className="lc-dl-section" aria-labelledby="lc-dl-faq">
                    <header className="lc-dl-section__head">
                        <p className="lc-dl-section__kicker">Questions</p>
                        <h2 id="lc-dl-faq" className="lc-dl-section__title">Before you install.</h2>
                    </header>
                    <div className="lc-dl-faq">
                        {FAQ.map(([q, a]) => (
                            <details key={q} className="lc-dl-faq__item">
                                <summary>{q}</summary>
                                <p>{a}</p>
                            </details>
                        ))}
                    </div>
                </section>

                <section className={`lc-dl-end is-${city.code}${city.light ? ' is-light' : ''}`} aria-labelledby="lc-dl-end">
                    <span className="lc-dl-end__band" aria-hidden="true"><CityPattern world={city.world} centred /></span>
                    <img className="lc-dl-end__icon" src="/brand/loca-app-icon-azure.svg" alt="" width="64" height="64" />
                    <h2 id="lc-dl-end" className="lc-dl-end__title">Your day, on your phone.</h2>
                    <div className="lc-dl-hero__ctas">
                        {on === 'ios' ? <>{iosCta(true)}{androidCta}</> : <>{androidCta}{iosCta(false)}</>}
                    </div>
                </section>
            </main>
            <AppFooter />
        </div>
    )
}

export default AppDownload
