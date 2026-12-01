import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowUp, Ban, CalendarClock, ChevronLeft, CircleX, Flag, Lock, MessageCircle, MoreHorizontal, Paperclip, Phone, ShieldCheck, Sparkles, Video, X } from 'lucide-react'
import { chatSource, shareChat, shareChatLink, shareNumber, shareNumberLink } from '../../services/chat'
import { Button, PopAlert, Sheet } from '../../components/ui'
import { showNumber } from '../../services/whatsapp'
import { ReportSheet } from '../../components/support/ReportSheet'
import { ClientBlockSheet } from '../../components/blocks/ClientBlockSheet'
import { CONTACT_NOTE, findContact, spotIntent } from '../../services/chatWords'
import { cancelByLink, cancelMyBooking, loadByLink, loadMyBookings, rescheduleByLink, rescheduleMyBooking } from '../../services/booking'
import { useAuth } from '../../hooks/useAuth'
import { CancelCard, MoveCard, OfferCard, OfferPicker } from '../../components/chat/ChatCards'
import { FileCard, FilePending } from '../../components/chat/ChatFile'
import { FILE_ACCEPT, FILE_LIMITS, prepareFile, sendFile } from '../../services/chatFiles'
import { callPath, callWindow, phaseOf, visitCallOpen } from '../../services/calls'
import { shortDay } from '../../services/inbox'
import { callWayShort } from '../../services/formats'
import '../../styles/app/chat.css'

const initials = (name) => String(name || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase()
const clockOf = (iso, timeZone) => new Date(iso).toLocaleTimeString('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const dayOf = (iso, timeZone) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(iso))
// callfix1: on a phone the chat follows the visible screen, so the composer stays on the keyboard
// or the bottom edge however the page was scrolled; iOS Safari otherwise lets it drift up.
const useVisibleHeight = (on = true) => {
    useEffect(() => {
        const vv = window.visualViewport
        if (!vv || !on) return undefined
        const root = document.documentElement
        const fit = () => {
            root.style.setProperty('--lc-chat-h', `${Math.round(vv.height)}px`)
            root.style.setProperty('--lc-chat-top', `${Math.round(vv.offsetTop)}px`)
        }
        fit()
        vv.addEventListener('resize', fit)
        vv.addEventListener('scroll', fit)
        return () => {
            vv.removeEventListener('resize', fit)
            vv.removeEventListener('scroll', fit)
            root.style.removeProperty('--lc-chat-h')
            root.style.removeProperty('--lc-chat-top')
        }
    }, [on])
}

const STATUS = { confirmed: 'Confirmed', completed: 'Done', no_show: 'No-show', pending: 'Waiting', cancelled: 'Cancelled' }

const Notice = ({ title, text, back, embedded = false }) => (
    <div className={`lc-chat lc-chat--notice${embedded ? ' lc-chat--embedded' : ''}`}>
        <main className="lc-chat__notice">
            <span className="lc-chat__notice-icon" aria-hidden="true"><MessageCircle size={26} /></span>
            <h1>{title}</h1>
            {text && <p>{text}</p>}
            {!embedded && <Link to={back} className="lc-chat__notice-back"><ChevronLeft size={18} aria-hidden="true" />Back</Link>}
        </main>
    </div>
)

// The chat for one booking: the other person, the booking, how long the chat stays open, the
// messages, and a way to write. Built around the booking, not an inbox. Signed in at /chat/:id, or a
// guest at /b/:token/chat (chat2b), where the link is the key and new messages are asked for.
// call2: also inside a call (embedded), for the booking the call is about: no header or booking card,
// a Close instead; onTheirs tells the call a message came in while the panel is shut.
const ChatRoom = ({ guest: guestRoute = false, embedded = false, appointmentId = null, linkToken = null, onClose = null, onTheirs = null }) => {
    const params = useParams()
    const routeId = embedded ? appointmentId : params.id
    const token = embedded ? linkToken : params.token
    const guest = embedded ? Boolean(linkToken) : guestRoute
    const src = useMemo(() => chatSource(guest ? { token } : { id: routeId }), [guest, token, routeId])
    const lastAt = useRef(null)
    const stopAt = useRef(0)
    const [info, setInfo] = useState(null)
    const [failure, setFailure] = useState('')
    const [messages, setMessages] = useState([])
    const [draft, setDraft] = useState('')
    const [sending, setSending] = useState(false)
    const [sendError, setSendError] = useState('')
    const [sharing, setSharing] = useState(false)
    const [shareError, setShareError] = useState('')
    const [now, setNow] = useState(() => Date.now())
    const [card, setCard] = useState(null)
    const [menu, setMenu] = useState(false)
    const [sheet, setSheet] = useState(null)
    const toolsRef = useRef(null)
    // call2: files on their way (uploading and checking), and those that were not sent, for the sender only.
    const [pending, setPending] = useState([])
    const [fileNote, setFileNote] = useState('')
    const pickRef = useRef(null)
    const theirsRef = useRef(onTheirs)
    theirsRef.current = onTheirs
    const [booking, setBooking] = useState(null)
    const { user } = useAuth()
    const listRef = useRef(null)
    useVisibleHeight(!embedded)
    const inputRef = useRef(null)

    const id = routeId || info?.appointment_id

    const load = useCallback(async () => {
        try {
            const next = await src.info()
            if (next?.error) { setFailure(next.error); return }
            setInfo(next)
            setMessages(await src.messages())
            src.read()
        } catch (err) {
            console.error('Chat failed:', err)
            setFailure('failed')
        }
    }, [src])

    useEffect(() => { lastAt.current = messages.length ? messages[messages.length - 1].created_at : null }, [messages])

    useEffect(() => { load() }, [load])

    // The menu closes on a tap elsewhere or Escape, as any menu does.
    useEffect(() => {
        if (!menu) return undefined
        const away = (e) => { if (!toolsRef.current?.contains(e.target)) setMenu(false) }
        const key = (e) => { if (e.key === 'Escape') setMenu(false) }
        document.addEventListener('pointerdown', away)
        document.addEventListener('keydown', key)
        return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', key) }
    }, [menu])

    useEffect(() => {
        if (!info) return undefined
        const stop = src.listen(info.appointment_id, (m) => {
            setMessages((list) => (list.some((x) => x.id === m.id) ? list : [...list, m]))
            if (m.side !== info.side) theirsRef.current?.(m)
            src.read()
        }, () => lastAt.current)
        return stop
    }, [src, info])

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 60000)
        return () => clearInterval(timer)
    }, [])

    useLayoutEffect(() => {
        const list = listRef.current
        if (list) list.scrollTop = list.scrollHeight
    }, [messages.length, card, pending.length])

    // chat1b: the client's own booking, with its policy and money, for the move and cancel cards.
    // A guest's comes from their link, as the manage page loads it.
    useEffect(() => {
        if (!card || info?.side !== 'client' || booking) return
        if (guest) { loadByLink(token).then(setBooking).catch(() => setBooking(null)); return }
        if (!user?.email) return
        loadMyBookings(user.email).then((rows) => setBooking(rows.find((r) => r.id === id) || null)).catch(() => setBooking(null))
    }, [card, info, booking, user, id, guest, token])
    const mover = guest ? ({ dateKey, minutes }) => rescheduleByLink({ token, dateKey, minutes }) : rescheduleMyBooking
    const canceller = guest ? () => cancelByLink(token) : cancelMyBooking

    const grouped = useMemo(() => {
        if (!info) return []
        const out = []
        let lastDay = ''
        messages.forEach((m, i) => {
            const day = dayOf(m.created_at, info.timezone)
            if (day !== lastDay) { out.push({ kind: 'day', key: `d-${day}`, day }); lastDay = day }
            const next = messages[i + 1]
            const tail = !next || next.side !== m.side || dayOf(next.created_at, info.timezone) !== day
                || new Date(next.created_at) - new Date(m.created_at) > 5 * 60000
            out.push({ kind: 'msg', key: m.id, m, tail })
        })
        return out
    }, [messages, info])

    const send = async (event) => {
        event?.preventDefault()
        const body = draft.trim()
        if (!body || sending) return
        const kind = findContact(body)
        if (kind) {
            // admin1: the message stays here; we only note that the filter held it back.
            if (Date.now() - stopAt.current > 60000) { stopAt.current = Date.now(); src.stop?.(kind) }
            return
        }
        setSending(true)
        setSendError('')
        try {
            const m = await src.send(body)
            setMessages((list) => (list.some((x) => x.id === m.id) ? list : [...list, m]))
            setDraft('')
            inputRef.current?.focus()
            // A wish to move or cancel gets its card at once; only the writer sees it.
            const wish = info.side === 'client' && info.status === 'confirmed' ? spotIntent(body) : null
            if (wish) setCard(wish)
        } catch (err) {
            setSendError(err?.message || 'We could not send it. Try again.')
        } finally {
            setSending(false)
        }
    }

    // call2: up to 5 files at a time, each made ready, uploaded and checked on its own, so one that is
    // not sent never holds back the rest. 20 a booking is the database's to count.
    const pickFiles = async (event) => {
        const chosen = [...(event.target.files || [])]
        event.target.value = ''
        if (!chosen.length) return
        setFileNote(chosen.length > FILE_LIMITS.perMessage ? `You can send ${FILE_LIMITS.perMessage} files at a time, so the first ${FILE_LIMITS.perMessage} are on their way.` : '')
        const who = guest ? { token } : { appointmentId: id }
        await Promise.all(chosen.slice(0, FILE_LIMITS.perMessage).map(async (file, i) => {
            const key = `${Date.now()}-${i}-${file.name}`
            setPending((list) => [...list, { key, name: file.name, state: 'sending' }])
            const done = (patch) => setPending((list) => list.map((x) => (x.key === key ? { ...x, ...patch } : x)))
            try {
                const ready = await prepareFile(file)
                done({ name: ready.name })
                const res = await sendFile(who, ready)
                if (res.state === 'sent' && res.message) {
                    setMessages((list) => (list.some((x) => x.id === res.message.id) ? list : [...list, res.message]))
                    setPending((list) => list.filter((x) => x.key !== key))
                } else {
                    done({ state: 'held', said: res.said || 'LocAppoint did not send this file.' })
                }
            } catch (err) {
                done({ state: 'failed', said: err.message || 'The file did not send. Try again.' })
            }
        }))
    }

    const keyDown = (event) => {
        if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && window.matchMedia('(hover: hover)').matches) send(event)
    }

    if (failure === 'not_yours') return <Notice embedded={embedded} title="This chat is for another booking" text="Open it from your own booking." back="/" />
    if (failure === 'not_found') return <Notice embedded={embedded} title="This link has expired" text="Open the chat from your latest booking email." back="/" />
    if (failure) return <Notice embedded={embedded} title="We could not open the chat" text="Check your connection and try again." back="/" />
    if (!info) {
        return (
            <div className={`lc-chat${embedded ? ' lc-chat--embedded' : ''}`} aria-busy="true">
                <div className="lc-chat__top"><span className="lc-chat__skel lc-chat__skel--face" /><span className="lc-chat__skel lc-chat__skel--line" /></div>
                <div className="lc-chat__skel lc-chat__skel--card" />
            </div>
        )
    }

    const mine = info.side
    const business = mine === 'business'
    // contact2a and 2b: either side may share its own number once, in a confirmed booking with an open chat;
    // for the business, only the owner.
    const canShare = info.open && info.status === 'confirmed' && !info.number_shared && Boolean(info.my_number) && (!business || info.is_owner)
    const other = business ? info.client_name : (info.staff_name || info.business_name)
    const otherSub = business ? 'Your client' : info.staff_name ? info.business_name : 'The business'
    const back = guest ? `/b/${token}` : business ? `/portal/calendar?booking=${id}` : `/client/appointments?booking=${id}`
    const closesAt = Date.parse(info.closes_at)
    const win = info.call_room ? callWindow({ appointment_date: info.date, appointment_time: info.time, duration_minutes: info.minutes }, info.timezone) : null
    const callOpen = win && ['soon', 'on', 'overtime'].includes(phaseOf(win, now)) && info.status === 'confirmed'
    // contact2d: a visit is called through LocAppoint, audio only, around the time of the visit.
    const visitCall = !info.call_room && visitCallOpen({ mode: info.mode, status: info.status, appointment_date: info.date, appointment_time: info.time, duration_minutes: info.minutes }, info.timezone, now)
    const endClock = (() => { const [h, m] = info.time.split(':').map(Number); const t = h * 60 + m + Number(info.minutes || 0); return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` })()
    const way = info.mode === 'online'
        ? (info.call_room ? `${callWayShort({ call_ways: info.call_ways })} call` : 'online')
        : info.mode === 'at_client' ? (business ? 'at the client\'s place' : 'at your place') : business ? 'in person' : `at ${info.business_name}`
    const left = Math.max(0, closesAt - now)
    const share = info.open ? Math.min(1, left / (24 * 3600000 + Number(info.minutes || 0) * 60000 + 3600000)) : 0
    const readers = business
        ? `Only you, ${String(info.client_name || 'the client').split(' ')[0]} and the owner can read it.`
        : `Only you and ${info.business_name} can read it.`

    return (
        <div className={`lc-chat${embedded ? ' lc-chat--embedded' : ''}`}>
            {embedded && (
                <header className="lc-chat__inhead">
                    <h2 className="lc-chat__inname">{`Chat with ${String(other).split(' ')[0]}`}</h2>
                    <button type="button" className="lc-chat__inclose" aria-label="Close the chat" onClick={onClose}><X size={20} aria-hidden="true" /></button>
                </header>
            )}
            {!embedded && (
                <>
                    <header className="lc-chat__top">
                        <Link to={back} className="lc-chat__back" aria-label="Back to the booking"><ChevronLeft size={20} aria-hidden="true" /></Link>
                        <span className="lc-chat__face" aria-hidden="true">{initials(other)}</span>
                        <div className="lc-chat__who">
                            <h1 className="lc-chat__name">{other}</h1>
                            <p className="lc-chat__sub">{otherSub}</p>
                        </div>
                        <div className="lc-chat__tools" ref={toolsRef}>
                            {callOpen && (
                                <Link to={guest ? callPath({ token }) : callPath({ appointmentId: id })} className="lc-chat__call" aria-label="Join the call"><Video size={20} aria-hidden="true" /></Link>
                            )}
                            {visitCall && (
                                <Link to={guest ? callPath({ token }) : callPath({ appointmentId: id })} className="lc-chat__call" aria-label={`Call ${String(other).split(' ')[0]} through LocAppoint`}><Phone size={20} aria-hidden="true" /></Link>
                            )}
                            <button type="button" className="lc-chat__more" aria-label="More" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
                                <MoreHorizontal size={20} aria-hidden="true" />
                            </button>
                            {menu && (
                                <ul className="lc-chat__menu" role="menu">
                                    <li role="none"><button type="button" role="menuitem" onClick={() => { setMenu(false); setSheet('report') }}><Flag size={16} aria-hidden="true" />Report a problem</button></li>
                                    {canShare && (
                                        <li role="none"><button type="button" role="menuitem" onClick={() => { setMenu(false); setShareError(''); setSheet('number') }}><Phone size={16} aria-hidden="true" />Share my number</button></li>
                                    )}
                                    {business && info.is_owner && !info.blocked && (
                                        <li role="none"><button type="button" role="menuitem" className="is-danger" onClick={() => { setMenu(false); setSheet('block') }}><Ban size={16} aria-hidden="true" />Block from booking online</button></li>
                                    )}
                                </ul>
                            )}
                        </div>
                    </header>

                    <section className="lc-chat__booking" aria-label="This chat's booking">
                        <p className="lc-chat__what">
                            <span className="lc-chat__svc">{info.service_name}{Number(info.people) > 1 ? `, for ${info.people} people` : ''}</span>
                            <span className="lc-chat__when">{shortDay(info.date)}, <span className="lc-chat__num">{info.time}</span> to <span className="lc-chat__num">{endClock}</span>, {way}</span>
                        </p>
                        <span className={`lc-chat__status is-${info.status}`}><span className="lc-chat__dot" aria-hidden="true" />{STATUS[info.status] || info.status}</span>
                        <Link to={back} className="lc-chat__open">Booking</Link>
                        {info.open && (
                            <div className="lc-chat__acts">
                                {!business && info.status === 'confirmed' && (
                                    <>
                                        <button type="button" className="lc-chat__act" onClick={() => setCard('move')}><CalendarClock size={14} aria-hidden="true" />Move</button>
                                        <button type="button" className="lc-chat__act is-danger" onClick={() => setCard('cancel')}><CircleX size={14} aria-hidden="true" />Cancel</button>
                                    </>
                                )}
                                {business && (
                                    <button type="button" className="lc-chat__act" onClick={() => setCard('offer')}><Sparkles size={14} aria-hidden="true" />Suggest a service</button>
                                )}
                            </div>
                        )}
                    </section>

                    <div className="lc-chat__window">
                        <span className="lc-chat__bar" aria-hidden="true"><span style={{ width: `${Math.round(share * 100)}%` }} /></span>
                        <p>
                            {business && info.blocked
                                ? <>You blocked {String(info.client_name || 'this client').split(' ')[0]} from booking online, so they can no longer write here. </>
                                : null}
                            {info.open
                                ? <>Open until {shortDay(dayOf(info.closes_at, info.timezone))}, <span className="lc-chat__num">{clockOf(info.closes_at, info.timezone)}</span>. {readers}</>
                                : info.state === 'not_confirmed' ? 'The chat opens once the booking is confirmed.'
                                    : info.state === 'cancelled' ? 'This booking was cancelled, so the chat is closed.'
                                        : 'This chat has closed. For anything else, write to us from the booking.'}
                        </p>
                    </div>

                    {guest && !info.has_account && info.open && (
                        <p className="lc-chat__upgrade">
                            <span>Keep this chat and hear about replies in the app.</span>
                            <Link to={`/auth?tab=signup${info.client_email ? `&email=${encodeURIComponent(info.client_email)}` : ''}&next=${encodeURIComponent(`/chat/${info.appointment_id}`)}`}>Create a free account</Link>
                        </p>
                    )}
                </>
            )}

            <main className="lc-chat__list" ref={listRef} aria-label="Messages" aria-live="polite">
                {grouped.length === 0 && !card && (
                    <p className="lc-chat__empty">
                        {info.open ? `Say hello to ${String(other).split(' ')[0]}. Questions, directions, anything about this booking.` : 'No messages.'}
                    </p>
                )}
                {grouped.map((item) => item.kind === 'day' ? (
                    <p key={item.key} className="lc-chat__day">{item.day === dayOf(new Date(now).toISOString(), info.timezone) ? 'Today' : shortDay(item.day)}</p>
                ) : item.m.kind === 'event' && item.m.payload?.event === 'number' ? (
                    <div key={item.key} className="lc-chat__number">
                        <Phone size={16} aria-hidden="true" />
                        <div className="lc-chat__numbertext">
                            <span>{item.m.side === mine ? 'You shared your number' : `${item.m.sender_name || other} shared their number`}</span>
                            <b className="lc-chat__num">{showNumber(item.m.payload.phone)}</b>
                        </div>
                        {item.m.side !== mine && (
                            <span className="lc-chat__numberacts">
                                <Button variant="secondary" size="sm" icon={Phone} href={`tel:${String(item.m.payload.phone).replace(/[^\d+]/g, '')}`}>Call</Button>
                                <Button variant="secondary" size="sm" icon={MessageCircle} href={`https://wa.me/${String(item.m.payload.phone).replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer">WhatsApp</Button>
                            </span>
                        )}
                    </div>
                ) : item.m.kind === 'event' ? (
                    <p key={item.key} className={`lc-chat__event is-${item.m.payload?.event || 'note'}`}>
                        {item.m.payload?.event === 'cancelled' ? <CircleX size={13} aria-hidden="true" /> : <CalendarClock size={13} aria-hidden="true" />}
                        {item.m.body} <span className="lc-chat__num">{clockOf(item.m.created_at, info.timezone)}</span>
                    </p>
                ) : item.m.kind === 'file' ? (
                    <FileCard key={item.key} m={item.m} mine={item.m.side === mine} who={guest ? { token } : { appointmentId: id }} otherName={other} />
                ) : item.m.kind === 'offer' ? (
                    <OfferCard key={item.key} m={item.m} info={info} mine={item.m.side === mine} />
                ) : (
                    <div key={item.key} className={`lc-chat__msg ${item.m.side === mine ? 'is-mine' : 'is-theirs'}${item.tail ? ' is-tail' : ''}`}>
                        {item.m.side !== mine && <span className="lc-chat__mface" aria-hidden="true">{item.tail ? initials(item.m.sender_name || other) : ''}</span>}
                        <div className="lc-chat__col">
                            <p className="lc-chat__bubble">
                                <span className="sr-only">{item.m.side === mine ? 'You' : item.m.sender_name || other}: </span>
                                {item.m.body}
                            </p>
                            {item.tail && <span className="lc-chat__time lc-chat__num">{clockOf(item.m.created_at, info.timezone)}</span>}
                        </div>
                    </div>
                ))}
                {pending.map((item) => <FilePending key={item.key} item={item} onDismiss={(key) => setPending((list) => list.filter((x) => x.key !== key))} />)}
                {card === 'move' && info.open && <MoveCard info={info} booking={booking} mover={mover} onClose={() => setCard(null)} />}
                {card === 'cancel' && info.open && <CancelCard info={info} booking={booking} canceller={canceller} onClose={() => setCard(null)} />}
                {card === 'offer' && info.open && business && (
                    <OfferPicker
                        info={info}
                        onClose={() => setCard(null)}
                        onSend={async (serviceId) => {
                            const m = await src.offer(serviceId)
                            setMessages((list) => (list.some((x) => x.id === m.id) ? list : [...list, m]))
                            setCard(null)
                        }}
                    />
                )}
            </main>

            {info.open ? (
                <form className="lc-chat__compose" onSubmit={send}>
                    {/* clean3b: a message that did not send rises above the box and Send. */}
                    {sendError && <PopAlert tone="danger" title={sendError} onClose={() => setSendError('')} />}
                    {!sendError && fileNote && (
                        <p className="lc-chat__guard" role="status"><Paperclip size={14} aria-hidden="true" />{fileNote}<button type="button" className="lc-chat__guardx" aria-label="Dismiss" onClick={() => setFileNote('')}><X size={14} aria-hidden="true" /></button></p>
                    )}
                    {!sendError && !fileNote && findContact(draft) && (
                        <p className="lc-chat__guard" role="status"><ShieldCheck size={14} aria-hidden="true" />{CONTACT_NOTE}{canShare ? ' To give your number, use Share my number in the menu.' : ''}</p>
                    )}
                    {/* call2: PDFs and photos, checked before the other side sees them. */}
                    <input ref={pickRef} type="file" accept={FILE_ACCEPT} multiple hidden onChange={pickFiles} />
                    <button type="button" className="lc-chat__attach" aria-label="Send a PDF or photo" onClick={() => pickRef.current?.click()}>
                        <Paperclip size={20} aria-hidden="true" />
                    </button>
                    <label className="sr-only" htmlFor="lc-chat-input">Message {String(other).split(' ')[0]}</label>
                    <textarea
                        id="lc-chat-input"
                        ref={inputRef}
                        className="lc-chat__input"
                        rows={1}
                        maxLength={2000}
                        placeholder={`Message ${String(other).split(' ')[0]}`}
                        value={draft}
                        onChange={(e) => { setDraft(e.target.value); setSendError('') }}
                        onKeyDown={keyDown}
                    />
                    <button type="submit" className="lc-chat__send" aria-label="Send" disabled={!draft.trim() || sending} aria-disabled={Boolean(findContact(draft)) || undefined}>
                        <ArrowUp size={20} aria-hidden="true" />
                    </button>
                </form>
            ) : (
                <p className="lc-chat__closed"><Lock size={14} aria-hidden="true" />{info.state === 'closed' ? 'Closed' : 'Not open'}. Messages and files are kept for 90 days, then deleted.</p>
            )}
            {sheet === 'number' && (
                <Sheet
                    open
                    onClose={() => setSheet(null)}
                    title={`Share your number with ${String(other).split(' ')[0]}?`}
                    alert={shareError ? { tone: 'danger', title: shareError } : null}
                    onAlertClose={() => setShareError('')}
                    footer={(
                        <div className="lc-chat__sheetacts">
                            <Button variant="quiet" onClick={() => setSheet(null)}>Cancel</Button>
                            <Button
                                icon={Phone}
                                loading={sharing}
                                onClick={async () => {
                                    setSharing(true)
                                    setShareError('')
                                    try {
                                        const m = await (guest ? shareNumberLink(token) : shareNumber(info.appointment_id))
                                        setMessages((list) => (list.some((x) => x.id === m.id) ? list : [...list, m]))
                                        setInfo((i) => ({ ...i, number_shared: true }))
                                        setSheet(null)
                                    } catch (err) {
                                        setShareError(err?.message || 'We could not share it. Try again.')
                                    } finally {
                                        setSharing(false)
                                    }
                                }}
                            >
                                Share number
                            </Button>
                        </div>
                    )}
                >
                    <div className="lc-chat__sharebody">
                        <p><b className="lc-chat__num">{showNumber(info.my_number)}</b> goes into this chat, for this booking only. {String(other).split(' ')[0]} can then call or message you on it.</p>
                        <p>It can&apos;t be taken back. You don&apos;t need to share it: the chat and the booking work without it.</p>
                    </div>
                </Sheet>
            )}
            {sheet === 'report' && (
                <ReportSheet
                    booking={{ id: info.appointment_id }}
                    side={info.side}
                    token={guest ? token : null}
                    businessId={business ? info.business_id : null}
                    title={`${info.service_name}, ${shortDay(info.date)} at ${info.time}`}
                    shareChat
                    onShare={(ticket) => (guest ? shareChatLink(token, ticket.id) : shareChat(ticket.id))}
                    onClose={() => setSheet(null)}
                />
            )}
            {sheet === 'block' && (
                <ClientBlockSheet
                    booking={{ id: info.appointment_id, client_name: info.client_name }}
                    onDone={() => load()}
                    onClose={() => setSheet(null)}
                />
            )}
        </div>
    )
}

export default ChatRoom
