import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowDown, ArrowDownRight, ArrowUpRight, Check, Plus, QrCode } from 'lucide-react'
import { useWorkspace } from '../../components/business/WorkspaceContext'
import Agenda from '../../components/business/Agenda'
import StaffFilter from '../../components/business/StaffFilter'
import { DayRing } from '../../components/business/DayRing'
import { WeekRings } from '../../components/business/WeekRings'
import { PageCard, ReviewsCard } from '../../components/business/TodayCards'
import ShareLink from '../../components/business/ShareLink'
import { Button } from '../../components/ui'
import { NextCall, nextCall } from '../../components/business/NextCall'
import { DaySlip, Tomorrow, freeGaps } from '../../components/business/TodayEvening'
import { TodayBand } from '../../components/business/TodayBand'
import PosterSheet from '../../components/business/PosterSheet'
import { useDaylight } from '../../components/business/useDaylight'
import { pageUrl } from '../../services/links'
import { dayFigures, weekFigures, weekKeys } from '../../services/day'
import { moneyFor, loadInsights } from '../../services/insights'
import { loadOwnerReviews } from '../../services/reviews'
import {
    addDays,
    bookingStart,
    friendlyError,
    hasAnyBooking,
    loadBlocks,
    loadBookings,
    minutesToLabel,
    setBookingStatus,
    shortTime,
    windowsFor,
    zonedNow,
} from '../../services/business'
import { parseDateKey } from '../../services/dates'
import '../../styles/business/day.css'
import '../../styles/business/overview.css'

const change = (now, before) => (before > 0 ? Math.round(((now - before) / before) * 100) : null)

const Today = () => {
    const { business, bookableMembers, activeServices, hours, me, isOwner, bookingsVersion, refreshBookings, openNewBooking, openBooking, notify } = useWorkspace()
    const [now, setNow] = useState(() => zonedNow(business.timezone))
    const [staffFilter, setStaffFilter] = useState(isOwner ? 'all' : me?.id)
    const [bookings, setBookings] = useState([])
    const [blocks, setBlocks] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [reviews, setReviews] = useState(null)
    const [pageStats, setPageStats] = useState(null)
    const [ever, setEver] = useState(null)
    const [poster, setPoster] = useState(false)
    const daylight = useDaylight(business)
    const navigate = useNavigate()
    const money = useMemo(() => moneyFor(business.country), [business.country])

    useEffect(() => {
        const timer = setInterval(() => setNow(zonedNow(business.timezone)), 60000)
        return () => clearInterval(timer)
    }, [business.timezone])

    useEffect(() => {
        let cancelled = false
        const keys = weekKeys(now.dateKey)
        // A week past today as well: the next open day may be days away, and on a Sunday the week ahead shows.
        const until = addDays(now.dateKey, 8) > keys[6] ? addDays(now.dateKey, 8) : keys[6]
        Promise.all([loadBookings(business.id, addDays(keys[0], -7), until), loadBlocks(business.id, now.dateKey, now.dateKey)])
            .then(async ([rows, blockRows]) => {
                // Nothing in these two weeks: look once for any booking at all, so a new business
                // starts on its first-booking state instead of a page of zeros.
                const any = rows.length > 0 || (await hasAnyBooking(business.id).catch(() => true))
                if (cancelled) return
                setBookings(rows)
                setBlocks(blockRows)
                setEver(any)
                setError('')
            })
            .catch(() => { if (!cancelled) setError('Could not load today. Check your connection and reload.') })
            .finally(() => { if (!cancelled) setLoading(false) })
        return () => { cancelled = true }
    }, [business.id, now.dateKey, bookingsVersion])

    // Owner-only extras. The overview still works without them.
    useEffect(() => {
        if (!isOwner) return undefined
        let cancelled = false
        loadOwnerReviews(business.id).then((r) => { if (!cancelled) setReviews(r) }).catch(() => {})
        loadInsights(business.id, 7)
            .then((i) => { if (!cancelled && i) setPageStats({ views: i.current?.views || 0, booked: i.current?.booked_online || 0 }) })
            .catch(() => {})
        return () => { cancelled = true }
    }, [isOwner, business.id, bookingsVersion])

    const staff = staffFilter === 'all' ? null : bookableMembers.find((m) => m.id === staffFilter) || null
    const scoped = useMemo(
        () => (staff ? bookings.filter((b) => b.staff_id === staff.id) : bookings),
        [bookings, staff]
    )
    const visible = useMemo(() => scoped.filter((b) => b.appointment_date === now.dateKey), [scoped, now.dateKey])
    const members = staff ? [staff] : bookableMembers
    const day = dayFigures({ bookings: scoped, hours, members, dateKey: now.dateKey, now })
    const thisWeek = weekFigures({ bookings: scoped, hours, members, now })

    const counted = visible.filter((b) => b.status !== 'cancelled')
    const pending = visible.filter((b) => b.status === 'pending')
    const next = counted
        .filter((b) => ['pending', 'confirmed'].includes(b.status) && bookingStart(b) >= now.minutes)
        .sort((a, b) => bookingStart(a) - bookingStart(b))[0]

    const hasService = activeServices.length > 0
    const hasHours = hours.some((h) => !h.staff_id)
    // Paused is said on the cover with its own action, so it is not a setup step.
    const setupDone = hasService && hasHours

    const todayWindows = windowsFor(hours, staff?.id, parseDateKey(now.dateKey).getDay())
    const closedNow = todayWindows.length === 0 || now.minutes >= todayWindows[todayWindows.length - 1][1]
    const opensAt = todayWindows.length ? minutesToLabel(todayWindows[0][0]) : null

    const closesAt = todayWindows.length ? minutesToLabel(todayWindows[todayWindows.length - 1][1]) : null
    const fresh = !loading && ever === false

    // The evening: once the doors close the day goes on paper, and the next open day comes forward
    // (tomorrow, or the first day after it with hours).
    const tomorrowKey = [1, 2, 3, 4, 5, 6, 7].map((n) => addDays(now.dateKey, n))
        .find((k) => windowsFor(hours, staff?.id, parseDateKey(k).getDay()).length > 0) || addDays(now.dateKey, 1)
    const nextName = tomorrowKey === addDays(now.dateKey, 1) ? 'Tomorrow' : parseDateKey(tomorrowKey).toLocaleDateString('en-GB', { weekday: 'long' })
    const tomorrowWindows = windowsFor(hours, staff?.id, parseDateKey(tomorrowKey).getDay())
    const tomorrowRows = scoped
        .filter((b) => b.appointment_date === tomorrowKey && ['pending', 'confirmed'].includes(b.status))
        .sort((a, b) => bookingStart(a) - bookingStart(b))
    const tomorrow = dayFigures({ bookings: scoped, hours, members, dateKey: tomorrowKey, now })
    // Sunday once the doors are shut: the week that matters is the one starting tomorrow.
    const weekAhead = parseDateKey(now.dateKey).getDay() === 0 && closedNow
    const week = weekAhead ? weekFigures({ bookings: scoped, hours, members, now, anchor: addDays(now.dateKey, 1) }) : thisWeek
    const weekChange = change(week.earned, week.before)
    const weekCount = week.days.reduce((s, d) => s + d.count, 0)
    const shortest = Math.min(...activeServices.map((x) => Number(x.duration_minutes) || 30), 120)
    const tomorrowFree = freeGaps(tomorrowWindows, tomorrowRows, shortest)
    const evening = !loading && !fresh && todayWindows.length > 0 && closedNow && counted.length > 0
    // craft1 C5: hours are known before the bookings, so a closed day shows its own layout from the
    // first frame instead of swapping panels when the bookings land.
    const showTomorrow = !fresh && closedNow
    const visits = visible.filter((b) => b.status === 'completed' || b.status === 'confirmed').length
    const online = counted.filter((b) => b.source === 'online').length
    // A room call within the hour, or under way, comes to the top of the day.
    const call = loading ? null : nextCall(visible, business.timezone)

    const date = parseDateKey(now.dateKey)
    const weekday = date.toLocaleDateString('en-GB', { weekday: 'long' })
    const dayMonth = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })
    const firstName = String(me?.display_name || '').trim().split(/\s+/)[0]
    const firstWord = (name) => String(name || '').trim().split(/\s+/)[0]
    const booked = (n) => (n === 1 ? '1 booking' : `${n} bookings`)
    const nextOpen = tomorrowWindows.length ? minutesToLabel(tomorrowWindows[0][0]) : null
    const nextDay = nextName === 'Tomorrow' ? 'tomorrow' : `on ${nextName}`
    const nextShort = nextName === 'Tomorrow' ? 'tomorrow' : parseDateKey(tomorrowKey).toLocaleDateString('en-GB', { weekday: 'short' })
    const ahead = ['pending', 'confirmed']
    const firstToday = counted.filter((b) => ahead.includes(b.status)).sort((a, b) => bookingStart(a) - bookingStart(b))[0]
    const later = next ? counted.filter((b) => ahead.includes(b.status) && bookingStart(b) > bookingStart(next)).length : 0
    const missed = visible.filter((b) => b.status === 'no_show').length
    // Free time left today, from the next quarter hour, long enough for the shortest service.
    const floor = Math.ceil(now.minutes / 15) * 15
    const freeToday = freeGaps(todayWindows, visible, shortest).filter(([a, b]) => b - Math.max(a, floor) >= shortest)
    const opened = todayWindows.length > 0 && now.minutes >= todayWindows[0][0]
    const full = !loading && !fresh && opened && !closedNow && counted.length > 0 && freeToday.length === 0
    // The next free time on a later day, for a full day. Bookings are loaded a week ahead.
    const nextFree = full ? [1, 2, 3, 4, 5, 6, 7].map((n) => {
        const key = addDays(now.dateKey, n)
        const gaps = freeGaps(windowsFor(hours, staff?.id, parseDateKey(key).getDay()), scoped.filter((b) => b.appointment_date === key), shortest)
        return gaps.length ? { key, at: gaps[0][0] } : null
    }).find(Boolean) : null
    const dayWord = (key) => (key === addDays(now.dateKey, 1) ? 'tomorrow' : parseDateKey(key).toLocaleDateString('en-GB', { weekday: 'long' }))
    const openNext = nextOpen
        ? <>You open {nextDay} at <b className="biz-num">{nextOpen}</b>{tomorrowRows.length ? <> with {booked(tomorrowRows.length)}</> : null}.</>
        : <>No opening hours set for the week ahead.</>
    // Once closed, the next open day has its own panel right below, so the cover says the day and stops.
    const openNextShort = nextOpen ? null : openNext

    // The cover says the day once: one status, one line, the door sign, and a button only when the
    // owner has to act. Order: no hours, paused, never booked, then the hour of the day. The line waits
    // for the bookings, so nothing is said that the next second takes back.
    let cover
    if (!hasHours) {
        cover = {
            sign: { word: 'Hours?', sub: 'not set' },
            status: <>Your sign is up. It needs hours.</>,
            line: <>Your page is live, but nobody can pick a time until you say when you are open.</>,
            action: isOwner ? { label: 'Set your hours', to: '/portal/hours' } : null,
        }
    } else if (!business.is_active) {
        cover = {
            sign: { word: 'Back soon', sub: 'paused' },
            status: <>Bookings are paused.</>,
            line: <>Your page says you are taking a break. Nobody can book until you switch it back on.</>,
            action: isOwner ? { label: 'Turn bookings back on', to: '/portal/page' } : null,
        }
    } else if (todayWindows.length === 0) {
        cover = {
            sign: { word: 'Closed', sub: nextOpen ? `back ${nextShort}` : null },
            status: <>Closed today.</>,
            line: loading ? null : fresh ? <>Ready for your first booking. Send your link to people who already come to you.</> : <>Enjoy the day off.{openNextShort ? <> {openNextShort}</> : null}</>,
        }
    } else if (!opened) {
        cover = {
            sign: { word: 'Opens', sub: opensAt },
            status: fresh ? <>Ready for your first booking.</> : <>You open at <span className="biz-num">{opensAt}</span>.</>,
            line: loading ? null : fresh
                ? <>Send your link to three people who already come to you. The first one lands right here.</>
                : firstToday
                    ? <>{booked(counted.length)} today. The first is {firstWord(firstToday.client_name)} at <b className="biz-num">{shortTime(firstToday.appointment_time)}</b>{firstToday.services?.service_name ? `, ${firstToday.services.service_name}` : ''}.</>
                    : <>Nothing booked yet. Every free hour is on your page.</>,
        }
    } else if (closedNow) {
        cover = {
            sign: { word: 'Closed', sub: nextOpen ? (nextName === 'Tomorrow' ? `open ${nextOpen}` : `open ${nextShort}`) : null },
            status: <>Closed for the day.</>,
            line: loading ? null : visits > 0
                ? <>{visits === 1 ? '1 visit' : `${visits} visits`} done, {missed ? `${missed} missed` : 'none missed'}.{openNextShort ? <> {openNextShort}</> : null}</>
                : fresh ? openNext : openNextShort || <>Rest well.</>,
        }
    } else if (fresh) {
        cover = {
            sign: { word: 'Open', sub: `till ${closesAt}` },
            status: <>Ready for your first booking.</>,
            line: <>Send your link to three people who already come to you. The first one lands right here.</>,
        }
    } else if (full) {
        cover = {
            sign: { word: 'Full', sub: 'today' },
            status: <>Fully booked today.</>,
            line: <>Every hour until <b className="biz-num">{closesAt}</b> is taken. {nextFree
                ? <>Next free time is {dayWord(nextFree.key)} at <b className="biz-num">{minutesToLabel(nextFree.at)}</b>.</>
                : <>Nothing is free in the week ahead.</>}</>,
        }
    } else {
        cover = {
            sign: { word: 'Open', sub: `till ${closesAt}` },
            status: <>Open until <span className="biz-num">{closesAt}</span>.</>,
            line: loading ? null : next && call?.booking?.id === next.id
                ? <>Your next booking is the call below.{later ? ` ${later} more after it.` : ''}</>
                : next
                ? <>Next at <b className="biz-num">{shortTime(next.appointment_time)}</b> with {next.client_name}.{later ? ` ${later} more after.` : ''}</>
                : counted.length
                    ? <>Nothing else booked today. Every free hour is on your page.</>
                    : <>The day is still yours to fill. Every free hour is on your page.</>,
        }
    }
    const fmt = (key, opts) => parseDateKey(key).toLocaleDateString('en-GB', opts)
    const weekRange = `${fmt(week.keys[0], { day: 'numeric' })} to ${fmt(week.keys[6], { day: 'numeric', month: 'short' })}`

    const confirm = async (booking) => {
        try {
            await setBookingStatus(booking.id, 'confirmed')
            refreshBookings()
            notify(`${booking.client_name} confirmed`)
        } catch (err) {
            notify(friendlyError(err))
        }
    }

    // Bookings waiting on the owner today. The card is the heads-up; Confirm lives on the booking in
    // the timeline, so a row takes the owner there (clean2). Without the row on screen, it opens.
    const goTo = (b) => {
        const row = document.getElementById(`lc-agenda-${b.id}`)
        if (!row) return openBooking(b)
        const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        row.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' })
        row.classList.remove('is-spot')
        void row.offsetWidth
        row.classList.add('is-spot')
        ;(row.querySelector('.biz-agenda__confirm') || row.querySelector('.biz-agenda__open'))?.focus({ preventScroll: true })
    }
    const needs = pending.length > 0 ? (
        <div className="biz-ov__needs">
            <h2 className="biz-ov__h2">{pending.length === 1 ? '1 booking waits for you' : `${pending.length} bookings wait for you`}</h2>
            <ul className="biz-pending">
                {pending.map((b) => (
                    <li key={b.id}>
                        <button type="button" className="biz-pending__open" onClick={() => goTo(b)}>
                            <span className="biz-num">{b.appointment_time.slice(0, 5)}</span>
                            <span className="biz-pending__who">{b.client_name}</span>
                            <ArrowDown className="biz-pending__go" size={16} aria-hidden="true" />
                        </button>
                    </li>
                ))}
            </ul>
        </div>
    ) : null
    // After closing: the next open day leads, full width; the week follows as a strip. With nothing
    // booked today there is no schedule to show, so the staff filter moves above and reviews and the
    // page card share a row.
    const closedView = showTomorrow && hasHours
    const quiet = closedView && counted.length === 0

    const book = (minutes, staffId) => openNewBooking({ staffId, date: now.dateKey, time: minutesToLabel(minutes) })

    return (
        <div className="biz-page biz-today">
            <TodayBand
                business={business}
                daylight={daylight}
                hello={firstName ? `${daylight.greeting}, ${firstName}` : daylight.greeting}
                date={`${weekday} ${dayMonth}`}
                status={cover.status}
                line={cover.line}
                sign={cover.sign}
                action={cover.action}
                shut={closedView}
            />

            {!setupDone && (
                <section className="biz-setup" aria-labelledby="setup-title">
                    <h2 id="setup-title" className="biz-subhead">Finish setting up to take bookings</h2>
                    <ol className="biz-setup__list">
                        <li className="is-done"><Check size={16} aria-hidden="true" /> Business page created</li>
                        <li className={hasService ? 'is-done' : ''}>
                            {hasService ? <Check size={16} aria-hidden="true" /> : <span className="biz-setup__dot" />}
                            {hasService ? 'Services added' : <Link to="/portal/services">Add your first service</Link>}
                        </li>
                        <li className={hasHours ? 'is-done' : ''}>
                            {hasHours ? <Check size={16} aria-hidden="true" /> : <span className="biz-setup__dot" />}
                            {hasHours ? 'Opening hours set' : <Link to="/portal/hours">Set your opening hours</Link>}
                        </li>
                    </ol>
                </section>
            )}

            {call && <NextCall key={call.booking.id} booking={call.booking} timeZone={business.timezone} onOpen={openBooking} />}

            {quiet && <StaffFilter members={isOwner ? bookableMembers : []} value={staffFilter} onChange={setStaffFilter} />}

            {/* craft1 C5: the day's panels wait for the day's bookings. Drawn before them, the waiting card
                and the timeline land late and push everything around; a plain placeholder in their place
                means the first real frame is the final one. */}
            {loading ? (
                <div className="biz-ov__wait" aria-busy="true">
                    <span className="lc-skel" />
                    <span className="lc-skel" />
                </div>
            ) : (
            <div className={`biz-ov__grid${fresh ? ' is-fresh' : ''}${closedView ? ' is-closed' : ''}${closedView && evening ? ' is-evening' : ''}${quiet ? ' is-quiet' : ''}`}>
                {closedView ? (
                    <>
                        {evening && (
                            <div className="biz-ov__day is-evening">
                                <DaySlip dateKey={now.dateKey} bookings={visible} hours={hours} staff={staff} figures={day} money={money} country={business.country} visits={visits} online={online} />
                            </div>
                        )}
                        <Tomorrow
                            business={business}
                            dateKey={tomorrowKey}
                            rows={tomorrowRows}
                            windows={tomorrowWindows}
                            free={tomorrowFree}
                            title={nextName}
                            aside={needs}
                            ring={
                                <DayRing
                                    dateKey={tomorrowKey}
                                    bookings={tomorrowRows}
                                    hours={hours}
                                    staff={staff}
                                    figures={tomorrow}
                                    money={money}
                                    country={business.country}
                                    centre="ahead"
                                    dayName={nextName}
                                    size={168}
                                />
                            }
                        />
                    </>
                ) : hasHours && <section className="biz-ovpanel biz-ov__day" aria-label="How today is going">
                    <DayRing
                        dateKey={now.dateKey}
                        bookings={visible}
                        hours={hours}
                        staff={staff}
                        figures={day}
                        nowMinutes={now.minutes}
                        money={money}
                        country={business.country}
                        centre={loading ? 'hours' : fresh ? 'fresh' : 'figures'}
                        onBook={(minutes) => book(minutes, staff?.id || bookableMembers[0]?.id)}
                    />
                    <div className="biz-ov__dayside">
                        {fresh ? (
                            <div className="biz-first">
                                <ShareLink business={business} />
                                <div className="biz-first__more">
                                    <Button variant="secondary" icon={QrCode} onClick={() => setPoster(true)}>
                                        QR poster for your counter
                                    </Button>
                                    <Button variant="quiet" icon={Plus} onClick={() => openNewBooking({ date: now.dateKey })}>
                                        Took one by phone? Add it
                                    </Button>
                                </div>
                            </div>
                        ) : needs || (counted.length ? <p className="biz-ov__calm">Nothing needs you right now.</p> : null)}
                        {day.lost > 0 && <p className="biz-ov__lost">{money(day.lost)} lost to no-shows today</p>}
                    </div>
                </section>}

                {!fresh && hasHours && <section className={`biz-ovpanel biz-ov__week${closedView && !evening ? ' is-strip' : ''}`} aria-labelledby="week-title">
                    <header className="biz-ov__weekhead">
                        <div className="biz-ov__weektitle">
                            <h2 id="week-title" className="biz-ov__h2">{weekAhead ? 'The week ahead' : 'This week'}</h2>
                            <span className="biz-ov__weekrange">{weekRange}</span>
                        </div>
                        {weekAhead ? (
                            <p className="biz-ov__weekfigs">
                                <span><b className="biz-num">{weekCount}</b> booked</span>
                                {week.ahead > 0 && <span><b className="biz-num">{money(week.ahead)}</b> expected</span>}
                            </p>
                        ) : (
                        <p className="biz-ov__weekfigs">
                            {week.earned > 0 && <span><b className="biz-num">{money(week.earned)}</b> earned</span>}
                            {weekChange !== null && (
                                <span className={`biz-ov__delta ${weekChange >= 0 ? 'is-good' : 'is-bad'}`}>
                                    {weekChange >= 0 ? <ArrowUpRight size={14} aria-hidden="true" /> : <ArrowDownRight size={14} aria-hidden="true" />}
                                    <b className="biz-num">{Math.abs(weekChange)}%</b> against last week so far
                                </span>
                            )}
                            {week.ahead > 0 && <span><b className="biz-num">{money(week.ahead)}</b> booked ahead</span>}
                            {!week.earned && !week.ahead && <span>Nothing booked this week yet</span>}
                            {week.lost > 0 && <span className="is-bad"><b className="biz-num">{money(week.lost)}</b> lost to no-shows</span>}
                        </p>
                        )}
                    </header>
                    <WeekRings week={week} todayKey={now.dateKey} money={money} onPick={(key) => navigate(`/portal/calendar?date=${key}`)} />
                    {weekAhead && (
                        <p className="biz-ov__weekdone">
                            This week, in full: <b className="biz-num">{money(thisWeek.earned)}</b> earned
                            {thisWeek.lost > 0 ? <>, <b className="biz-num">{money(thisWeek.lost)}</b> lost to no-shows</> : ', no no-shows'}.
                        </p>
                    )}
                </section>}

                {hasHours && !quiet && <section className="biz-ov__timeline" aria-label="Today's schedule">
                    <StaffFilter members={isOwner ? bookableMembers : []} value={staffFilter} onChange={setStaffFilter} />
                    {error && <p className="biz-error" role="alert">{error}</p>}
                    {loading ? (
                        <div className="biz-agenda-skel" aria-hidden="true">
                            {[0, 1, 2].map((i) => <span key={i} className="lc-skel" style={{ height: 76 }} />)}
                        </div>
                    ) : (
                        <>
                            {!(closedNow && counted.length === 0) && (
                                <Agenda
                                    dateKey={now.dateKey}
                                    bookings={visible}
                                    blocks={blocks}
                                    hours={hours}
                                    staff={staff}
                                    members={bookableMembers}
                                    nowMinutes={now.minutes}
                                    onBook={book}
                                    onOpen={openBooking}
                                    onConfirm={confirm}
                                />
                            )}
                        </>
                    )}
                </section>}

                <aside className="biz-ov__side">
                    {isOwner && !fresh && <ReviewsCard reviews={reviews} />}
                    {(isOwner || !fresh) && <PageCard business={business} stats={isOwner ? pageStats : null} share={!fresh} onPoster={() => setPoster(true)} />}
                </aside>
            </div>
            )}

            <PosterSheet open={poster} onClose={() => setPoster(false)} business={business} link={pageUrl(business.slug)} qrLink={pageUrl(business.slug, 'qr')} notify={notify} />
        </div>
    )
}

export default Today
