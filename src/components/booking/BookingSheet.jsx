import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, CalendarClock, Clock, CreditCard, Globe2 } from 'lucide-react'
import { Button, Chip, ChipGroup, PopAlert, Sheet } from '../ui'
import { useNow } from '../business/ShopClock'
import { useAuth } from '../../hooks/useAuth'
import { durationLabel, menuPrice, zonedNow } from '../../services/business'
import { trackPage } from '../../services/pageStats'
import { USER_ERRORS, bookingDays, clearPending, firstOnOrAfter, hasTimeLeft, loadExtras, loadSlots, monthShort, requestBooking, rescheduleMyBooking, savePending, windowsFor } from '../../services/booking'
import { parsePhone } from '../ui/PhoneField'
import { clock } from '../../services/hours'
import { parseDateKey, toMinutes } from '../../services/dates'
import { abandonPayment, loadQuote, paidQuote, payMoney, paymentState, policyLine, providerName, startCheckout } from '../../services/payments'
import { onAppReturn, openPayoutLink } from '../../services/payouts'
import { appOrigin } from '../../services/native'
import { groupMax, groupMinutes, groupPrice, serviceModes, withPeople, yourTime } from '../../services/formats'
import { kmBetween, placesOn, takesHomeVisits, travelsByDistance } from '../../services/places'
import { enginePlace } from '../../services/engine'
import { optInWhatsApp, webOptInOn } from '../../services/whatsapp'
import { DayStrip } from './sheet/DayStrip'
import { TimeGrid } from './sheet/TimeGrid'
import { BookingTicket } from './sheet/BookingTicket'
import { AddToCalendar } from './AddToCalendar'
import { BookingDetails } from './sheet/BookingDetails'
import { VisitAddress, needsAreaPick, visitAddressLine, visitCovered } from './sheet/VisitAddress'
import { OwnerNote } from './sheet/OwnerNote'
import { RebookNote } from './sheet/RebookNote'
import { SheetHead } from './sheet/SheetHead'
import { HowLine, HowPick } from './sheet/HowPick'
import '../../styles/client/booking-sheet.css'
import { currencyOf } from '../../constants/countries'

const TITLES = { time: 'Pick a time', review: 'Check and confirm', paying: 'Finish paying', done: 'Booking requested' }
const AGAIN_TITLES = { ...TITLES, time: 'Book again' }
const MOVE_TITLES = { time: 'Pick a new time', review: 'Check the new time', done: 'Booking moved' }
const TAKEN = ['23P01']

const hasPrice = (price) => String(price ?? '').trim() !== '' && !Number.isNaN(Number(String(price).replace(',', '.')))
const dayLabel = (day) => day.date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
const dayShort = (day) => `${day.date.toLocaleDateString('en-GB', { weekday: 'short' })} ${day.date.getDate()} ${monthShort(day.date)}`

const firstBookable = (days, duration, nowMinutes) =>
    days.find((d) => d.windows.length > 0 && hasTimeLeft(d, duration, nowMinutes))

export const BookingSheet = ({ business, service: baseService, extras: givenExtras, week, resume, owner = false, move = null, rebook = null, mover, onMoved, onClose }) => {
    const navigate = useNavigate()
    const { user, userProfile } = useAuth()
    const timeZone = business.timezone || 'Europe/Lisbon'
    const currency = business.currency || currencyOf(business.country)
    const now = useNow(timeZone)
    const nowMinutes = now?.minutes ?? 0
    // Extras come with the page; every other way in (Book again, bookings, the manage link) loads them here.
    const [loadedExtras, setLoadedExtras] = useState([])
    const offerExtras = !move && !owner
    useEffect(() => {
        if (givenExtras || !offerExtras) return undefined
        let cancelled = false
        loadExtras(business.id)
            .then((rows) => { if (!cancelled) setLoadedExtras(rows) })
            .catch((err) => console.error('Extras failed:', err))
        return () => { cancelled = true }
    }, [givenExtras, offerExtras, business.id])
    const extras = useMemo(() => (givenExtras || loadedExtras).filter((e) => e.id !== baseService.id), [givenExtras, loadedExtras, baseService.id])
    const [chosen, setAddonIds] = useState(() => resume?.addonIds || rebook?.addonIds || [])
    // A group: one booking for several people, one after another. Extras stay one-person.
    const maxPeople = !move && !owner ? groupMax(baseService) : 1
    const [people, setPeople] = useState(() => Math.min(Math.max(1, Number(resume?.people) || 1), maxPeople))
    // In person or online: the client picks when the service offers both.
    // A visit at the client's place needs areas the business covers or a distance it travels; without
    // either it is not offered.
    const zones = business.service_zones || []
    const radius = travelsByDistance(business) ? Number(business.service_radius_km) : null
    const offered = serviceModes(baseService).filter((m) => m !== 'at_client' || takesHomeVisits(business))
    const modes = offered.length ? offered : serviceModes(baseService)
    // The address picked in "What do you need?" comes along, checked against this business's areas and distance.
    const [visit, setVisit] = useState(() => {
        const blank = { zone: '', address: '', landmark: '', unit: '', place: null }
        const saved = !move && !owner ? enginePlace() : null
        if (!saved?.lat || !saved?.address) return blank
        const km = radius !== null ? Math.round(kmBetween({ lat: Number(business.lat), lng: Number(business.lng) }, saved) * 10) / 10 : null
        const inZone = Boolean(saved.zone && zones.includes(saved.zone))
        return { ...blank, zone: inZone ? saved.zone : '', place: { id: saved.id, address: saved.address, lat: saved.lat, lng: saved.lng, zone: saved.zone || null, km, in_zone: inZone, in_reach: km !== null && km <= radius } }
    })
    // Google's address search, when it is on: checked once the client chooses a visit at their place.
    const [search, setSearch] = useState('checking')
    const pickMode = !move && !owner && modes.length > 1
    // how1: with more than one way on offer, nothing is chosen until the client chooses it.
    const [mode, setMode] = useState(() => {
        if (move?.mode) return move.mode
        const wanted = resume?.mode || rebook?.mode
        if (wanted && modes.includes(wanted)) return wanted
        return pickMode ? null : modes[0]
    })
    const askAddress = mode === 'at_client' && !move && !owner
    useEffect(() => {
        if (!askAddress) return undefined
        let cancelled = false
        placesOn().then((on) => { if (!cancelled) setSearch((s) => (s === 'checking' ? (on ? 'on' : 'off') : s)) })
        return () => { cancelled = true }
    }, [askAddress])
    // geo5: by road from the shop, when the address came from Google: the quote's fee (when the
    // business charges by distance) and the drive each way, which free times leave room for.
    const road = mode === 'at_client' && !move && !owner ? visit.place?.travel || null : null
    const travel = mode === 'at_client' ? Number(move ? move.travel_fee : road?.fee ?? baseService.travel_fee) || 0 : 0
    const tripMinutes = road ? Number(road.minutes) || 0 : 0
    const travelQuote = road?.quote_id || null
    // Free times depend on where it happens: a visit needs time to get there and back. A booking
    // being moved keeps its own place, so the database reads it from the booking.
    const visitZone = mode === 'at_client' ? ((visit.place && (visit.place.zone || visit.zone)) || (visit.place ? null : visit.zone) || null) : null
    const slotMode = move || owner ? null : mode
    const slotZone = move || owner ? null : visitZone
    const addonIds = useMemo(() => (people > 1 ? [] : chosen.filter((id) => extras.some((e) => e.id === id))), [chosen, extras, people])
    const addonKey = addonIds.join(',')
    const picked = extras.filter((e) => addonIds.includes(e.id))
    // One booking, one slot: the extras' time and price sit on top of the service's.
    const service = people > 1 ? {
        ...baseService,
        service_name: withPeople(baseService.service_name.trim(), people),
        duration_minutes: groupMinutes(baseService, people),
        price: hasPrice(baseService.price) ? groupPrice(baseService, people) : baseService.price,
    } : picked.length ? {
        ...baseService,
        service_name: [baseService.service_name.trim(), ...picked.map((e) => e.service_name.trim())].join(' + '),
        duration_minutes: Number(baseService.duration_minutes) + picked.reduce((s, e) => s + Number(e.duration_minutes), 0),
        price: hasPrice(baseService.price) ? Number(baseService.price) + picked.reduce((s, e) => s + (Number(e.price) || 0), 0) : baseService.price,
    } : baseService
    const duration = Number(move?.duration_minutes) || Number(service.duration_minutes) || 30
    const days = useMemo(() => bookingDays(timeZone, week), [timeZone, week])
    const held = resume && days.some((d) => d.key === resume.dateKey && d.windows.length > 0) ? resume : null
    const was = move ? { dateKey: move.appointment_date, minutes: toMinutes(move.appointment_time) } : null
    const auto = business.auto_confirm === true
    const [staffId, setStaffId] = useState(rebook?.staffId || null)
    const usual = rebook?.suggested ? firstOnOrAfter(days, rebook.suggested)?.key || null : null

    const [step, setStep] = useState(held ? 'review' : 'time')
    const [dayKey, setDayKey] = useState(() => held?.dateKey
        || (was && days.some((d) => d.key === was.dateKey) ? was.dateKey : null)
        || (usual && days.find((d) => d.key === usual && hasTimeLeft(d, duration, nowMinutes))?.key)
        || firstBookable(days, duration, nowMinutes)?.key || days[0].key)
    const [minutes, setMinutes] = useState(held?.minutes ?? null)
    const [busy, setBusy] = useState({})
    const [notice, setNotice] = useState('')
    // sheetalert1: how a notice reads: danger (it cannot go ahead), warning (fix or pick again), info.
    const [noticeTone, setNoticeTone] = useState('warning')
    const [hiddenAlert, setHiddenAlert] = useState('')
    const say = (text, tone = 'warning') => { setNoticeTone(tone); setNotice(text) }
    // Set when the business is not taking online bookings from this person: the notice offers a way to tell us.
    const [contest, setContest] = useState(false)
    const [sending, setSending] = useState(false)
    const [errors, setErrors] = useState({})
    // Paid online once the business has payouts on. The database decides and prices it; the sheet shows it.
    const [quote, setQuote] = useState({ state: 'idle', data: null, key: '' })
    const [quoteTry, setQuoteTry] = useState(0)
    const [heldId, setHeldId] = useState(null)
    const [payRef, setPayRef] = useState(null)
    const [paid, setPaid] = useState(false)
    const [reopening, setReopening] = useState(false)
    const [details, setDetails] = useState(() => {
        const last = rebook?.client || {}
        const phone = parsePhone(userProfile?.phone || last.phone || '', business.country || 'PT')
        return { name: userProfile?.full_name || last.name || '', email: last.email || '', phone: phone.e164, phoneValid: phone.valid, country: phone.country || business.country || 'PT', notes: '' }
    })

    const day = days.find((d) => d.key === dayKey) || days[0]
    const entry = busy[dayKey]

    const counts = !move && !owner
    // waweb1: the client may ask for the same news on WhatsApp, once Meta has approved those messages.
    const [waOffer, setWaOffer] = useState(false)
    useEffect(() => {
        if (move || owner) return undefined
        let gone = false
        webOptInOn().then((on) => { if (!gone) setWaOffer(on) })
        return () => { gone = true }
    }, [move, owner])
    const waAsked = waOffer && Boolean(details.wa)
    useEffect(() => {
        if (counts) trackPage(business.id, 'start')
    }, [counts, business.id])
    useEffect(() => {
        if (counts && step === 'review') trackPage(business.id, 'time')
    }, [counts, step, business.id])

    const quoting = !move && !owner && step === 'review'
    const quoteKey = `${business.id}:${baseService.id}:${addonKey}:${mode}:${people}:${travelQuote || ''}:${quoteTry}`
    useEffect(() => {
        if (!quoting) return undefined
        let cancelled = false
        setQuote((q) => (q.key === quoteKey && q.state === 'ready' ? q : { state: 'loading', data: null, key: quoteKey }))
        loadQuote({ businessId: business.id, serviceId: baseService.id, addonIds, mode, people, travelQuote })
            .then((data) => { if (!cancelled) setQuote({ state: 'ready', data, key: quoteKey }) })
            .catch((err) => {
                console.error('Quote failed:', err)
                if (!cancelled) setQuote({ state: 'error', data: null, key: quoteKey })
            })
        return () => { cancelled = true }
    }, [quoting, quoteKey])
    const online = quote.state === 'ready' && quote.data?.online === true
    // Moving a booking already paid online keeps the payment; the ticket keeps saying so.
    const movedPaid = paidQuote(move)

    const fetchDay = useCallback(async (key) => {
        setBusy((b) => ({ ...b, [key]: { state: 'loading' } }))
        try {
            const free = await loadSlots({ businessId: business.id, serviceId: service.id, dateKey: key, staffId, ignore: move?.id || null, addonIds, people: people > 1 ? people : null, mode: slotMode, zone: slotZone, travelMinutes: tripMinutes })
            setBusy((b) => ({ ...b, [key]: { state: 'ready', free } }))
        } catch (err) {
            console.error('Busy times failed:', err)
            setBusy((b) => ({ ...b, [key]: { state: 'error' } }))
        }
    }, [business.id, service.id, staffId, move?.id, addonIds, people, slotMode, slotZone, tripMinutes])

    useEffect(() => {
        if (!busy[dayKey]) fetchDay(dayKey)
    }, [dayKey, busy, fetchDay])

    // Extras picked last time arrive after the sheet opens; the times must fit the whole booking.
    useEffect(() => { setBusy({}) }, [addonKey, people, slotMode, slotZone, tripMinutes])

    // Picking "At your place" or the area after the time: the time is checked again with the travel,
    // and the client is told before they confirm if it no longer works.
    const dayFree = busy[dayKey]
    const clash = step === 'review' && !move && !owner && minutes !== null && dayFree?.state === 'ready' && !dayFree.free.includes(minutes)

    const pickHow = (m) => {
        setNotice('')
        setMode(m)
    }
    const pickPeople = (n) => {
        setPeople(n)
        setMinutes(null)
    }

    const pickStaff = (id) => {
        setStaffId(id)
        setMinutes(null)
        setBusy({})
    }

    const toggleExtra = (id) => {
        setAddonIds(addonIds.includes(id) ? addonIds.filter((x) => x !== id) : [...addonIds, id].slice(0, 3))
        setMinutes(null)
        setBusy({})
    }

    const windows = useMemo(() => (entry?.state === 'ready'
        ? windowsFor({ windows: day.windows, free: entry.free, after: day.today ? nowMinutes : -1 })
        : []), [entry, day, nowMinutes])

    const next = useMemo(() => {
        const rest = days.slice(days.indexOf(day) + 1)
        const found = firstBookable(rest, duration, nowMinutes)
        return found ? { key: found.key, label: dayLabel(found), short: dayShort(found) } : null
    }, [days, day, duration, nowMinutes])

    const pickDay = (key) => {
        setDayKey(key)
        setMinutes(null)
        setNotice('')
    }

    const toAuth = (tab) => {
        savePending({ slug: business.slug, serviceId: service.id, dateKey: dayKey, minutes, addonIds, mode, people })
        const back = `/${business.slug}?book=${encodeURIComponent(`${service.id}.${dayKey}.${clock(minutes).replace(':', '')}`)}`
        navigate('/auth', {
            state: {
                tab,
                userType: 'client',
                returnTo: back,
                booking: { business: business.business_name, service: service.service_name.trim(), when: `${dayLabel(day)} at ${clock(minutes)}` },
            },
        })
    }

    const accountEmail = userProfile?.email || user?.email || ''
    // sheetalert1: the first field to fix, brought into view with the cursor in it.
    const showFirstProblem = () => {
        const field = document.querySelector('.ui-sheet [aria-invalid="true"]')
        if (!field) return
        const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        field.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' })
        field.focus({ preventScroll: true })
    }
    const confirm = async () => {
        const problems = {}
        const email = accountEmail || details.email.trim().toLowerCase()
        if (!details.name.trim()) problems.name = 'Add the name the business should expect'
        if (!accountEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) problems.email = 'Enter the email for your confirmation'
        if (!details.phoneValid) problems.phone = 'Enter a phone number the business can call'
        if (clash) return
        if (mode === 'at_client') {
            if (search === 'on') {
                if (!visit.place) problems.address = 'Pick your address from the list'
                else if (needsAreaPick(visit, zones) && !visit.zone) problems.zone = 'Pick your area'
                else if (!visitCovered(visit, zones)) problems.address = 'They do not go to this address. Pick another one, or another way to book.'
            } else if (search === 'off' && zones.length > 0) {
                if (!visit.zone) problems.zone = 'Pick your area'
                if (visit.address.trim().length < 5) problems.address = 'Enter the address where the visit happens'
            } else {
                problems.address = 'Address search is not ready. Try again in a minute.'
            }
        }
        setErrors(problems)
        if (Object.keys(problems).length) {
            setHiddenAlert('')
            requestAnimationFrame(showFirstProblem)
            return
        }
        setSending(true)
        setNotice('')
        try {
            const id = await requestBooking({
                businessId: business.id,
                serviceId: service.id,
                staffId,
                dateKey: dayKey,
                minutes,
                name: details.name.trim(),
                email,
                phone: details.phone,
                notes: details.notes.trim(),
                addonIds,
                mode,
                people,
                ...(mode === 'at_client' ? {
                    clientAddress: visitAddressLine(visit),
                    clientLandmark: visit.landmark.trim(),
                    clientZone: (visit.place && (visit.place.zone || visit.zone)) || (visit.place ? null : visit.zone),
                    ...(visit.place ? { clientLat: visit.place.lat, clientLng: visit.place.lng, clientPlaceId: visit.place.id } : {}),
                    travelQuote,
                } : {}),
            })
            clearPending()
            // Their yes to WhatsApp, on the booking just made. A failure here never undoes the booking.
            if (waAsked) await optInWhatsApp(id).catch((err) => console.warn('WhatsApp opt-in failed:', err))
            if (online) {
                await pay(id)
                return
            }
            setStep('done')
        } catch (err) {
            failed(err, 'We could not send the booking. Try again.')
        } finally {
            setSending(false)
        }
    }

    // The time is held; the payment page opens. In a browser it takes over this page and the client
    // comes back to /pay/return. In the app it opens on top, and this sheet waits for it.
    const pay = async (id) => {
        setHeldId(id)
        try {
            const { url, ref } = await startCheckout(id)
            setPayRef(ref)
            setStep('paying')
            await openPayoutLink(url)
        } catch (err) {
            await abandonPayment(id).catch(() => {})
            setHeldId(null)
            say(err.message || 'The payment page could not open. Try again.')
        }
    }

    const reopen = async () => {
        setReopening(true)
        setNotice('')
        try {
            const { url, ref } = await startCheckout(heldId)
            setPayRef(ref)
            await openPayoutLink(url)
        } catch (err) {
            say(err.message || 'The payment page could not open. Try again.')
        } finally {
            setReopening(false)
        }
    }

    const letGo = async () => {
        if (payRef || heldId) await abandonPayment(payRef || heldId).catch(() => {})
        setPayRef(null)
        setHeldId(null)
        setStep('review')
    }

    // Only the payment provider's word counts: the page asks the database until it is paid or let go.
    useEffect(() => {
        if (step !== 'paying' || !payRef) return undefined
        let stopped = false
        const check = async () => {
            try {
                const s = await paymentState(payRef)
                if (stopped || !s) return
                if (s.state === 'paid') {
                    setPaid(true)
                    setStep('done')
                } else if (s.state === 'released' || s.state === 'refunding') {
                    setMinutes(null)
                    setBusy({})
                    setStep('time')
                    say(s.state === 'refunding'
                        ? 'Your payment arrived after the time was let go. It is being refunded in full.'
                        : 'The payment did not finish, so the time was let go. Pick a time again.', s.state === 'refunding' ? 'info' : 'warning')
                }
            } catch (err) {
                console.error('Payment check failed:', err)
            }
        }
        check()
        const timer = setInterval(check, 4000)
        let off = () => {}
        onAppReturn(check).then((stop) => { off = stop })
        return () => { stopped = true; clearInterval(timer); off() }
    }, [step, payRef])

    const failed = (err, fallback) => {
        console.error('Booking failed:', err)
        setContest(err?.hint === 'not_taking_you')
        if (TAKEN.includes(err?.code)) {
            setMinutes(null)
            setStep('time')
            say('That time was just taken. Pick another one.')
            fetchDay(dayKey)
        } else if (USER_ERRORS.includes(err?.code) && err.message) {
            say(err.message, 'danger')
        } else {
            say(fallback)
        }
    }

    const moveIt = async () => {
        setSending(true)
        setNotice('')
        try {
            if (mover) await mover({ dateKey: dayKey, minutes })
            else await rescheduleMyBooking({ id: move.id, dateKey: dayKey, minutes })
            setStep('done')
            onMoved?.()
        } catch (err) {
            failed(err, 'We could not move the booking. Try again.')
        } finally {
            setSending(false)
        }
    }

    const unchanged = was && dayKey === was.dateKey && minutes === was.minutes
    const titles = move ? MOVE_TITLES : rebook ? AGAIN_TITLES : TITLES
    const stamp = paid ? 'Paid' : auto ? 'Confirmed' : 'Requested'

    const close = () => {
        if (step === 'done') clearPending()
        onClose()
    }

    // sheetalert1: one pop-up at a time, just above the button the person pressed, until it is fixed,
    // acted on or put away. Fields to fix come first, then what the booking was told, then a time
    // that is no longer free, then a price that could not be checked.
    const FIELD_WORDS = { name: 'your name', email: 'your email', phone: 'your phone', address: 'the address', zone: 'your area' }
    const toFix = step === 'review' ? Object.keys(errors).filter((k) => errors[k]) : []
    const listWords = (words) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`)
    const contestAction = contest
        ? (user ? { label: 'Something wrong? Tell LocAppoint', onClick: () => navigate('/client/support') } : { label: 'Something wrong? Tell LocAppoint', href: 'mailto:hello@locappoint.com?subject=I%20cannot%20book%20a%20business' })
        : null
    let alert = null
    if (toFix.length) {
        alert = {
            key: `fix:${toFix.join()}`,
            tone: 'warning',
            title: toFix.length === 1 ? errors[toFix[0]] : `${toFix.length} things to fix: ${listWords(toFix.map((k) => FIELD_WORDS[k] || k))}`,
            action: { label: 'Show me', onClick: showFirstProblem },
        }
    } else if (notice && ['time', 'review', 'paying'].includes(step)) {
        const action = contestAction
            || (/free first calls?/i.test(notice) ? { label: 'Pick another service', onClick: close } : null)
            || (/Create a free account/.test(notice) ? { label: 'Create a free account', onClick: () => toAuth('signup') } : null)
            || (step === 'review' && /Pick (again|another)/.test(notice) ? { label: 'Pick another time', onClick: () => { setNotice(''); setMinutes(null); setStep('time') } } : null)
        alert = { key: `notice:${notice}`, tone: noticeTone, title: notice, action }
    } else if (clash) {
        alert = {
            key: `clash:${minutes}`,
            tone: 'warning',
            title: slotZone || tripMinutes
                ? `With the travel to ${slotZone || 'your address'}, ${clock(minutes)} no longer works for ${business.business_name}.`
                : `${clock(minutes)} is no longer free.`,
            action: { label: 'Pick another time', onClick: () => { setMinutes(null); setStep('time') } },
        }
    } else if (step === 'review' && !move && !owner && quote.state === 'error') {
        alert = { key: 'quote', tone: 'warning', title: 'We could not check how this booking is paid.', action: { label: 'Try again', onClick: () => setQuoteTry((n) => n + 1) } }
    }
    const pop = alert && alert.key !== hiddenAlert
        ? <PopAlert tone={alert.tone} title={alert.title} action={alert.action} onClose={() => setHiddenAlert(alert.key)} />
        : null

    let footer = null
    if (step === 'time') {
        footer = (
            <div className="lc-bk-foot">
                <p className="lc-bk-foot__sum">
                    <span className="lc-bk-foot__day">{dayShort(day)}</span>
                    {minutes === null
                        ? <span className="lc-bk-foot__hint">No time picked yet</span>
                        : <b>{clock(minutes)} to {clock(minutes + duration)}</b>}
                </p>
                <Button disabled={minutes === null || unchanged} onClick={() => { setNotice(''); setStep('review') }}>Continue</Button>
            </div>
        )
    } else if (step === 'review' && move) {
        footer = <Button full loading={sending} onClick={moveIt}>Move booking</Button>
    } else if (step === 'review' && owner) {
        footer = <Button full to="/portal/calendar">Open my calendar</Button>
    } else if (step === 'review') {
        footer = online
            ? <Button full loading={sending} icon={CreditCard} disabled={pickMode && !mode} onClick={confirm}>{`Pay ${payMoney(quote.data.total, quote.data.currency)}`}</Button>
            : <Button full loading={sending} disabled={quote.state !== 'ready' || (pickMode && !mode)} onClick={confirm}>Confirm booking</Button>
    } else if (step === 'paying') {
        footer = <Button full variant="quiet" onClick={letGo}>Cancel and let the time go</Button>
    } else {
        footer = (
            <div className="lc-bk-foot lc-bk-foot--gate">
                {!move && user && <Button variant="secondary" to="/client/appointments">My bookings</Button>}
                <Button onClick={close}>Done</Button>
            </div>
        )
    }
    if (pop) footer = <>{pop}{footer}</>

    const event = minutes === null ? null : {
        id: move?.id,
        title: `${service.service_name.trim()} at ${business.business_name}`,
        dateKey: dayKey,
        minutes,
        duration,
        timeZone,
        location: [business.address, business.city].filter(Boolean).join(', '),
        details: '',
    }

    return (
        <Sheet open onClose={close} title={step === 'done' && !move && auto ? 'Booking confirmed' : titles[step]} footer={footer} wide>
            {step === 'time' && (
                <>
                    <SheetHead business={business} service={service} duration={duration} currency={currency} priced={hasPrice(service.price)} linked={Boolean(rebook || move) && !owner} />
                    {maxPeople > 1 && (
                        <div className="lc-bk-extras lc-bk-people">
                            <span className="lc-bk-extras__label">How many people</span>
                            <ChipGroup label="How many people">
                                {Array.from({ length: maxPeople }, (_, i) => i + 1).map((n) => (
                                    <Chip key={n} selected={people === n} onClick={() => pickPeople(n)}>{n === 1 ? 'Just me' : String(n)}</Chip>
                                ))}
                            </ChipGroup>
                            {people > 1 && (
                                <span className="lc-bk-people__note">
                                    {`One after another, ${durationLabel(groupMinutes(baseService, people))} in all${baseService.price_per === 'person' ? ', priced per person' : ', one price for the group'}.`}
                                </span>
                            )}
                        </div>
                    )}
                    {!move && !owner && extras.length > 0 && people === 1 && (
                        <div className="lc-bk-extras">
                            <span className="lc-bk-extras__label">Add to it</span>
                            <ChipGroup label="Extras">
                                {extras.map((e) => (
                                    <Chip key={e.id} selected={addonIds.includes(e.id)} onClick={() => toggleExtra(e.id)}>
                                        {`+ ${e.service_name.trim()}`}
                                        <span className="lc-bk-extras__meta">{[durationLabel(Number(e.duration_minutes)), hasPrice(e.price) ? menuPrice(e.price, currency) : null].filter(Boolean).join(', ')}</span>
                                    </Chip>
                                ))}
                            </ChipGroup>
                        </div>
                    )}
                    {pickMode && <HowPick modes={modes} value={mode} onChange={pickHow} business={business} service={baseService} currency={currency} />}
                    {rebook && <RebookNote rebook={rebook} staffId={staffId} onStaff={pickStaff} picked={dayKey} usual={usual} />}
                    {(!pickMode || mode) && (
                        <>
                            <DayStrip days={days} selected={dayKey} onSelect={pickDay} duration={duration} nowMinutes={nowMinutes} usual={usual} />
                            <TimeGrid
                                state={entry?.state || 'loading'}
                                windows={windows}
                                selected={minutes}
                                onSelect={setMinutes}
                                onRetry={() => fetchDay(dayKey)}
                                next={next}
                                onNext={() => next && pickDay(next.key)}
                            />
                        </>
                    )}
                </>
            )}

            {step === 'review' && minutes !== null && (
                <>
                    <button type="button" className="lc-bk-back" onClick={() => setStep('time')}>
                        <ArrowLeft size={16} aria-hidden="true" />Change time
                    </button>
                    {pickMode && (mode
                        ? <HowLine mode={mode} business={business} service={baseService} currency={currency} onChange={() => setStep('time')} />
                        : <HowPick modes={modes} value={mode} onChange={pickHow} business={business} service={baseService} currency={currency} />)}
                    <BookingTicket business={business} service={service} dateKey={dayKey} minutes={minutes} pay={!owner} quote={online ? quote.data : movedPaid} paid={Boolean(movedPaid)} mode={mode} travel={travel} zone={move?.client_zone || visit.place?.zone || visit.zone} />
                    {mode === 'online' && yourTime({ dateKey: dayKey, minutes, timeZone }) && (
                        <p className="lc-fmt-zone">
                            <Globe2 size={15} aria-hidden="true" />
                            <span>{clock(minutes)} is {business.city || 'the business'} time. For you that is <b>{yourTime({ dateKey: dayKey, minutes, timeZone })}</b>.</span>
                        </p>
                    )}
                    {was ? (
                        <p className="lc-bk-was">
                            Instead of <b>{dayLabel({ date: parseDateKey(was.dateKey) })} at {clock(was.minutes)}</b>.
                            {auto ? ' It stays confirmed.' : ` ${business.business_name} will confirm the new time.`}
                        </p>
                    ) : owner ? (
                        <OwnerNote />
                    ) : (
                        <>
                        {mode === 'at_client' && (
                            <VisitAddress
                                value={visit}
                                zones={zones}
                                radius={radius}
                                search={search}
                                businessId={business.id}
                                onSearchOff={() => { setSearch('off'); setVisit((v) => ({ ...v, place: null })) }}
                                errors={errors}
                                business={business.business_name}
                                onChange={(patch) => { setVisit((v) => ({ ...v, ...patch })); setErrors({}) }}
                            />
                        )}
                        <BookingDetails
                            value={details}
                            errors={errors}
                            email={accountEmail}
                            onSignIn={user ? null : () => toAuth('signin')}
                            onChange={(patch) => { setDetails((d) => ({ ...d, ...patch })); setErrors({}) }}
                            whatsapp={waOffer}
                        />
                        </>
                    )}
                    {!move && !owner && online && (
                        <p className="lc-bk-policy">
                            <CalendarClock size={16} aria-hidden="true" />
                            <span>{policyLine({ policy: quote.data.policy, dateKey: dayKey, minutes, nowKey: zonedNow(timeZone).dateKey, nowMinutes })}</span>
                        </p>
                    )}
                    {movedPaid && move.policy && (
                        <p className="lc-bk-policy">
                            <CalendarClock size={16} aria-hidden="true" />
                            <span>Already paid, nothing more to pay. {policyLine({ policy: move.policy, dateKey: dayKey, minutes, nowKey: zonedNow(timeZone).dateKey, nowMinutes })}</span>
                        </p>
                    )}
                    {!move && !owner && online && user && quote.data?.provider === 'stripe' && (
                        <p className="lc-bk-paynote">On Stripe's page you can save your card, so paying here next time is one tap.</p>
                    )}
                    {!move && !owner && quote.state === 'ready' && !online && <p className="lc-bk-paynote">Booking is free. Nothing is charged online.</p>}
                    {/* ai1: a guest agrees here, as an account does at sign-up; links open apart so the booking stays. */}
                    {!move && !owner && !user && (
                        <p className="lc-bk-paynote lc-bk-terms">
                            By booking, you agree to our{' '}
                            <a href={`${appOrigin()}/terms`} target="_blank" rel="noopener noreferrer">Terms</a>{' '}and{' '}
                            <a href={`${appOrigin()}/privacy`} target="_blank" rel="noopener noreferrer">Privacy Policy</a>.
                        </p>
                    )}
                </>
            )}

            {step === 'paying' && (
                <div className="lc-bk-paying">
                    <span className="lc-bk-paying__ring" aria-hidden="true"><Clock size={24} /></span>
                    <p className="lc-bk-paying__title">Finish paying on {providerName(quote.data?.provider)}</p>
                    <p className="lc-bk-paying__text">
                        Your time is held for {quote.data?.hold_minutes || 35} minutes. This updates by itself the moment the payment arrives.
                    </p>
                    <div className="lc-bk-paying__actions">
                        <Button variant="secondary" loading={reopening} onClick={reopen}>Open the payment page again</Button>
                    </div>
                </div>
            )}

            {step === 'done' && minutes !== null && (
                <>
                    <BookingTicket business={business} service={service} dateKey={dayKey} minutes={minutes} stamp={stamp} stampTone={paid || auto ? 'stamp' : 'quiet'} landing pay={!owner} quote={paid ? quote.data : movedPaid} paid={paid || Boolean(movedPaid)} mode={mode} travel={travel} zone={move?.client_zone || visit.place?.zone || visit.zone} />
                    {paid && (
                        <p className="lc-bk-done">
                            <b>Paid {payMoney(quote.data?.total, quote.data?.currency)}.</b>
                            {auto ? '' : ' If they cannot take it, you get it all back.'}
                        </p>
                    )}
                    <p className="lc-bk-done">
                        {move
                            ? (auto ? 'Your booking is moved to the new time.' : `${business.business_name} will confirm the new time.`)
                            : user
                                ? (auto ? `You are booked in at ${business.business_name}. You can find it in My bookings.` : `${business.business_name} has your request and will confirm it. You can find it in My bookings.`)
                                : (auto ? `You are booked in at ${business.business_name}.` : `${business.business_name} has your request and will confirm it.`)}
                        {!move && !user && <> We sent the details to <b>{details.email.trim().toLowerCase()}</b>, with a link to change or cancel it.</>}
                        {!move && waAsked && <> WhatsApp news goes to <b>{details.phone}</b> too.</>}
                    </p>
                    {auto && event && <AddToCalendar booking={event} />}
                    {!move && !user && (
                        <p className="lc-bk-later">
                            No account needed. To see all your bookings in one place, <button type="button" className="lc-bk-link" onClick={() => navigate('/auth', { state: { tab: 'signup', userType: 'client', email: details.email.trim().toLowerCase() } })}>create a free account</button> with this email later.
                        </p>
                    )}
                </>
            )}
        </Sheet>
    )
}
