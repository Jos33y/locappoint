// Support (admin2): an inbox, not a table. The queue on the left (money and safety first, then the
// longest wait), the ticket in the middle (the conversation, the booking chat when it was shared, and
// what was done), and everything to decide with on the right. Below 1200 px the details are a tab;
// below 1024 px the queue and the ticket take turns. J and K move through the queue, Ctrl Enter sends.
// The open ticket is in the address (?ticket=), so a link opens it.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
    ArrowLeft, Ban, CalendarCheck, ChevronDown, CircleCheck, CreditCard, ExternalLink, Flag, History, Landmark, Lock,
    MessageSquareReply, MessagesSquare, RotateCw, Search, ShieldAlert, ShieldCheck, Store, TriangleAlert, UserRound,
} from 'lucide-react'
import { usePaged } from './usePaged'
import {
    BOOKING_STATUS, TICKET_PRIORITY, TICKET_STATE, adminAskOther, adminPayoutDecide, adminRefund, adminReply, adminSetVisit, adminSuspend, adminUnsuspend,
    adminUpdateTicket, adminWarn, loadAdminTicket, loadAdminTickets, loadPayoutReview, loadTicketChat, loadTicketChatState, shortDate,
} from '../../../services/admin'
import { CATEGORY_LABEL } from '../../../constants/support'
import { businessBlockFlag } from '../../../services/clientBlocks'
import '../../../styles/admin/desk.css'
import { PopAbove, usePageAlert } from '../../../components/ui'
import { moneyFormat } from '../../../constants/countries'

const VIEWS = [['open', 'Open'], ['waiting', 'Waiting on them'], ['resolved', 'Resolved'], ['all', 'All']]
const ACTION_LABEL = {
    refund: 'Refund', no_show: 'Marked no-show', attended: 'Marked attended', warn: 'Warning', suspend: 'Paused business',
    unsuspend: 'Resumed business', ask_other: 'Asked the other side', status: 'Status', priority: 'Priority', outcome: 'Outcome', payout_name: 'Payout account',
}
const REFUND_REASON = {
    client_cancelled: 'Cancelled in time', client_late_cancel: 'Late cancel', business_cancelled: 'Business cancelled',
    declined: 'Declined', no_show: 'No-show rule', late_payment: 'Paid late', support: 'Support',
}
const KIND = { phone: 'a number', email: 'an email', handle: 'a handle', link: 'a link' }
const TONE = { danger: 'bad', warning: 'warn', info: 'info', success: 'good', muted: 'quiet' }

const stamp = (iso) => (iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')
const clock = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '')
const minsSince = (iso) => Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
const waited = (iso) => {
    const m = minsSince(iso)
    if (m < 60) return `${m} min`
    if (m < 24 * 60) return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 60)} h`
    const d = Math.floor(m / 1440)
    return `${d} ${d === 1 ? 'day' : 'days'}`
}
const cents = (value, currency = 'EUR') => {
    const n = Number(value)
    if (!Number.isFinite(n)) return ''
    const whole = moneyFormat(currency).resolvedOptions().maximumFractionDigits === 0 || currency === 'NGN'
    return moneyFormat(currency, { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(n)
}
const errorText = (err) => (err?.message && ['22023', '42501', 'P0002'].includes(err.code) ? err.message : 'That did not work. Try again.')
const first = (name) => String(name || '').split(' ')[0] || 'them'

const ticketFromUrl = () => new URLSearchParams(window.location.search).get('ticket')
const writeTicket = (id) => {
    const params = new URLSearchParams(window.location.search)
    if (id) params.set('ticket', id)
    else params.delete('ticket')
    const q = params.toString()
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${q ? `?${q}` : ''}${window.location.hash}`)
}

const useWide = (q) => {
    const get = () => typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(q).matches : true
    const [on, setOn] = useState(get)
    useEffect(() => {
        if (!window.matchMedia) return undefined
        const m = window.matchMedia(q)
        const f = () => setOn(m.matches)
        m.addEventListener?.('change', f)
        return () => m.removeEventListener?.('change', f)
    }, [q])
    return on
}

const typing = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))

// One status style everywhere: a dot and a word.
const Dot = ({ pair, children }) => <span className={`ad-dot is-${TONE[pair?.[1]] || 'quiet'}`}><i aria-hidden="true" />{children || pair?.[0]}</span>

// One action, opened in place: a short form, then the call. Nothing happens on a single tap.
const ActionForm = ({ title, fields, submit, danger = false, onRun, onCancel }) => {
    const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f.name, f.initial ?? ''])))
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const go = async (event) => {
        event.preventDefault()
        setBusy(true)
        setError('')
        try {
            await onRun(values)
        } catch (err) {
            setError(errorText(err))
            setBusy(false)
        }
    }
    return (
        <form className="ad-form" onSubmit={go}>
            <p className="ad-form__title">{title}</p>
            {fields.map((f) => (
                <label key={f.name} className="ad-field">
                    <span>{f.label}</span>
                    {f.type === 'select' ? (
                        <select value={values[f.name]} onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}>
                            {f.options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                    ) : f.type === 'number' ? (
                        <input type="number" inputMode="decimal" step="0.01" min="0" max={f.max} value={values[f.name]} onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))} required />
                    ) : (
                        <textarea rows={3} value={values[f.name]} placeholder={f.placeholder} onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))} required={!f.optional} />
                    )}
                </label>
            ))}
            <PopAbove alert={error ? { tone: 'danger', title: error } : null} onClose={() => setError('')} end>
                <div className="ad-form__actions">
                    <button type="button" className="ui-btn ui-btn--dense ui-btn--secondary" onClick={onCancel} disabled={busy}>Cancel</button>
                    <button type="submit" className={`ui-btn ui-btn--dense ${danger ? 'ui-btn--destructive' : 'ui-btn--primary'}`} disabled={busy}>{busy ? 'Working' : submit}</button>
                </div>
            </PopAbove>
        </form>
    )
}

const Section = ({ title, icon: Icon, aside, children }) => (
    <section className="ad-props__sec">
        <h3 className="ad-props__h">{Icon && <Icon size={13} aria-hidden="true" />}<span>{title}</span>{aside}</h3>
        {children}
    </section>
)

const Facts = ({ rows }) => (
    <dl className="ad-kv">
        {rows.filter(Boolean).map(([k, v]) => (
            <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
        ))}
    </dl>
)

// The booking chat. Before reading: whether it was shared and who read it, from a call that logs
// nothing. Reading is one deliberate tap, logged on the server with the reader and the time.
const ChatPane = ({ id, other }) => {
    const [state, setState] = useState(null)
    const [chat, setChat] = useState({ status: 'idle' })
    useEffect(() => {
        let gone = false
        loadTicketChatState(id).then((s) => { if (!gone) setState(s) }).catch(() => { if (!gone) setState({ error: true }) })
        return () => { gone = true }
    }, [id])

    const read = async () => {
        setChat({ status: 'loading' })
        try {
            setChat({ status: 'ready', data: await loadTicketChat(id), at: new Date().toISOString() })
        } catch (err) {
            setChat({ status: 'error', error: errorText(err) })
        }
    }

    const lines = useMemo(() => {
        const d = chat.data
        if (!d?.shared) return []
        const all = [
            ...(d.messages || []).map((m) => ({ ...m, t: 'msg' })),
            ...(d.stops || []).map((s) => ({ ...s, t: 'stop' })),
        ]
        return all.sort((a, b) => new Date(a.at) - new Date(b.at))
    }, [chat.data])

    if (!state) return <div className="ad-pane"><p className="ad-quiet">Checking whether this chat was shared</p></div>
    if (state.error) return <div className="ad-pane"><p className="ad-error" role="alert">We could not check this chat. If admin2.sql has not been run yet, run it.</p></div>
    if (!state.booking) return <div className="ad-pane"><p className="ad-gate"><MessagesSquare size={18} aria-hidden="true" /><span>This ticket is not about a booking, so there is no chat.</span></p></div>
    if (!state.shared && chat.status !== 'ready') return <div className="ad-pane"><p className="ad-gate"><Lock size={18} aria-hidden="true" /><span><b>Private.</b> The reporter did not share this chat, so nobody here can read it.</span></p></div>

    const seen = new Map([...(state.reads || []), ...(chat.data?.reads || [])].map((r) => [`${r.by}|${r.at}`, r]))
    const earlier = [...seen.values()].filter((r) => !chat.at || new Date(r.at) < new Date(chat.at) - 5000).sort((a, b) => new Date(b.at) - new Date(a.at))
    return (
        <div className="ad-pane ad-pane--chat">
            <p className="ad-banner">
                <ShieldCheck size={14} aria-hidden="true" />
                <span>
                    Shared by the reporter{state.shared_at ? ` on ${stamp(state.shared_at)}` : ''}.
                    {chat.status === 'ready' ? ` You opened it at ${clock(chat.at)}, and that is logged.` : ' Opening it is logged with your name.'}
                    {earlier.length > 0 && ` Earlier: ${earlier.slice(0, 3).map((r) => `${r.by || 'staff'}, ${stamp(r.at)}`).join('; ')}${earlier.length > 3 ? ', and more' : ''}.`}
                </span>
            </p>
            {chat.status !== 'ready' ? (
                <div className="ad-gate ad-gate--read">
                    <MessagesSquare size={18} aria-hidden="true" />
                    <span>{state.messages} {state.messages === 1 ? 'message' : 'messages'} between {other} and the business.</span>
                    <PopAbove alert={chat.status === 'error' ? { tone: 'danger', title: chat.error } : null} onClose={() => setChat({ status: 'idle' })} end>
                        <button type="button" className="ui-btn ui-btn--dense ui-btn--primary" onClick={read} disabled={chat.status === 'loading'}>{chat.status === 'loading' ? 'Opening' : 'Read the chat'}</button>
                    </PopAbove>
                </div>
            ) : (
                <ol className="ad-thread ad-thread--chat">
                    {lines.length === 0 && <li className="ad-quiet">No messages.</li>}
                    {lines.map((m, i) => (
                        m.t === 'stop' ? (
                            <li key={`s${i}`} className="ad-event is-warn">Held back before sending, from the {m.side}: {KIND[m.kind] || m.kind}. <time dateTime={m.at}>{stamp(m.at)}</time></li>
                        ) : m.kind === 'event' ? (
                            <li key={`m${i}`} className="ad-event">{m.body} <time dateTime={m.at}>{stamp(m.at)}</time></li>
                        ) : (
                            <li key={`m${i}`} className={`ad-msg is-${m.side === 'client' ? 'them' : 'other'}`}>
                                <span className="ad-msg__who">{m.name || (m.side === 'client' ? 'Client' : 'Business')}, {m.side} <time dateTime={m.at}>{stamp(m.at)}</time></span>
                                <span className="ad-msg__body">{m.body}</span>
                            </li>
                        )
                    ))}
                </ol>
            )}
        </div>
    )
}

const Ticket = ({ id, onBack, onChanged, wide }) => {
    const [data, setData] = useState(null)
    const [error, setError] = useState('')
    const [tab, setTab] = useState('talk')
    const [body, setBody] = useState('')
    const [note, setNote] = useState(false)
    const [after, setAfter] = useState('waiting')
    const [sending, setSending] = useState(false)
    const [sendError, setSendError] = useState('')
    const [setError_, setSetError] = useState('')
    usePageAlert('ad-ticket-set', setError_ ? { tone: 'danger', title: setError_ } : null)
    const [action, setAction] = useState('')
    const [blocks, setBlocks] = useState(null)
    const [payout, setPayout] = useState(null)
    const [reads, setReads] = useState([])
    const listRef = useRef(null)

    const load = useCallback(async () => {
        setError('')
        try {
            setData(await loadAdminTicket(id))
            setPayout(await loadPayoutReview(id).catch(() => null))
            loadTicketChatState(id).then((s) => setReads(s?.reads || [])).catch(() => {})
        } catch (err) {
            console.error('Ticket failed:', err)
            setError('We could not load this ticket. Try again in a moment.')
        }
    }, [id])

    useEffect(() => { load() }, [load])
    useEffect(() => { if (wide && tab === 'details') setTab('talk') }, [wide, tab])
    useEffect(() => { if (tab === 'talk' && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight }, [data, tab])

    const bizId = data?.business?.id
    useEffect(() => {
        if (!bizId) return undefined
        let cancelled = false
        businessBlockFlag(bizId).then((f) => { if (!cancelled) setBlocks(f) }).catch(() => {})
        return () => { cancelled = true }
    }, [bizId])

    const done = (next) => {
        setData(next)
        if (payout?.status === 'pending') loadPayoutReview(id).then(setPayout).catch(() => {})
        setAction('')
        onChanged()
    }

    const send = async (event) => {
        event?.preventDefault()
        if (!body.trim() || sending) return
        setSending(true)
        setSendError('')
        try {
            done(await adminReply({ id, body: body.trim(), note, status: note ? null : after }))
            setBody('')
        } catch (err) {
            setSendError(errorText(err))
        } finally {
            setSending(false)
        }
    }

    if (error) return <div className="ad-ticket"><div className="ad-pane"><button type="button" className="ad-back" onClick={onBack}><ArrowLeft size={16} aria-hidden="true" />Queue</button><p className="ad-error" role="alert">{error}</p><button type="button" className="ui-btn ui-btn--dense ui-btn--secondary" onClick={load}>Try again</button></div></div>
    if (!data) return <div className="ad-ticket" aria-busy="true"><div className="ad-pane"><div className="ad-skel ad-skel--head" /><div className="ad-skel ad-skel--msg" /><div className="ad-skel ad-skel--msg is-right" /><div className="ad-skel ad-skel--msg" /></div></div>

    const t = data.ticket
    const b = data.booking
    const pay = data.payment
    const biz = data.business
    const left = pay ? Math.max(0, Number(pay.amount) - Number(pay.refunded) - Number(pay.pending_refunds)) : 0
    const supportRefunded = pay?.refunds?.some((r) => r.reason === 'support')
    // adminalert1: a status, owner or priority change is not the reply; its failure shows bottom centre.
    const set = (patch) => { setSetError(''); return adminUpdateTicket({ id, ...patch }).then(done).catch((err) => setSetError(errorText(err))) }
    const who = data.reporter.name || 'Guest'

    const ACTIONS = {
        refund: {
            title: `Refund the client, from ${cents(left, pay?.currency)} still unrefunded.`, submit: 'Send refund', danger: true,
            fields: [{ name: 'amount', label: `Amount (${pay?.currency || 'EUR'})`, type: 'number', max: left, initial: String(left) }, { name: 'detail', label: 'Why (staff only)', optional: true }],
            run: (v) => adminRefund({ id, amount: Number(v.amount), detail: v.detail }),
        },
        no_show: {
            title: 'Mark this visit as a no-show. The written no-show rule applies to the money.', submit: 'Mark no-show', danger: true,
            fields: [{ name: 'detail', label: 'Why (staff only)', optional: true }], run: (v) => adminSetVisit({ id, status: 'no_show', detail: v.detail }),
        },
        attended: {
            title: 'Mark this visit as attended. Refunds already sent are not taken back.', submit: 'Mark attended',
            fields: [{ name: 'detail', label: 'Why (staff only)', optional: true }], run: (v) => adminSetVisit({ id, status: 'completed', detail: v.detail }),
        },
        warn: {
            title: 'Send a written warning. It is emailed, kept on record and counted.', submit: 'Send warning', danger: true,
            fields: [
                { name: 'target', label: 'To', type: 'select', options: [...(b || t.side === 'client' ? [['client', 'The client']] : []), ...(biz ? [['business', 'The business']] : [])], initial: b || t.side === 'client' ? 'client' : 'business' },
                { name: 'message', label: 'What they will read', placeholder: 'What was wrong, and what happens if it happens again.' },
            ],
            run: (v) => adminWarn({ id, target: v.target, message: v.message }),
        },
        suspend: {
            title: `Pause bookings for ${biz?.name}. The page stays up; the owner is told why on a ticket and cannot switch it back on.`, submit: 'Pause business', danger: true,
            fields: [{ name: 'reason', label: 'Reason the owner reads', placeholder: 'Two reports of charging outside LocAppoint this week.' }], run: (v) => adminSuspend({ id, reason: v.reason }),
        },
        unsuspend: {
            title: `Turn bookings back on for ${biz?.name}. The owner is told.`, submit: 'Resume business',
            fields: [{ name: 'detail', label: 'Why (staff only)', optional: true }], run: (v) => adminUnsuspend({ id, detail: v.detail }),
        },
        payout_ok: {
            title: `Approve ${payout?.account_name} (${payout?.bank_name || 'bank'}, ending ${payout?.account_last4}) for ${biz?.name}'s payouts. Only this account; the owner is told to save it again.`, submit: 'Approve account',
            fields: [{ name: 'detail', label: 'Added to the reply', optional: true, placeholder: 'We matched it to your CAC certificate.' }], run: (v) => adminPayoutDecide({ id, approve: true, detail: v.detail }),
        },
        payout_no: {
            title: `Decline ${payout?.account_name}. The owner is told payouts go to an account in their name or the business's name.`, submit: 'Decline account', danger: true,
            fields: [{ name: 'detail', label: 'Added to the reply', optional: true }], run: (v) => adminPayoutDecide({ id, approve: false, detail: v.detail }),
        },
        ask: {
            title: `Ask the ${t.side === 'client' ? 'business' : 'client'} for their side, in a linked ticket.`, submit: 'Send question',
            fields: [{ name: 'message', label: 'Your question', placeholder: 'The client says... What happened on your side?' }], run: (v) => adminAskOther({ id, message: v.message }),
        },
    }
    const open = ACTIONS[action]
    const buttons = [
        payout?.status === 'pending' && ['payout_ok', Landmark, 'Approve payout account', 'ui-btn--primary'],
        payout?.status === 'pending' && ['payout_no', Ban, 'Decline payout account'],
        (b || (t.side === 'client' && biz)) && ['ask', MessageSquareReply, `Ask the ${t.side === 'client' ? 'business' : 'client'}`],
        (b || biz || t.side === 'client') && ['warn', TriangleAlert, 'Warn'],
        pay && left > 0 && !supportRefunded && ['refund', CreditCard, 'Refund'],
        b?.started && ['confirmed', 'completed'].includes(b.status) && ['no_show', Ban, 'Mark no-show'],
        b?.started && b.status === 'no_show' && ['attended', CircleCheck, 'Mark attended'],
        biz && !biz.suspended_at && ['suspend', ShieldAlert, 'Pause the business', 'ui-btn--destructive'],
        biz?.suspended_at && ['unsuspend', Store, 'Resume the business'],
    ].filter(Boolean)

    const props = (
        <div className="ad-props__in">
            <Section title="Ticket" icon={Flag}>
                <div className="ad-controls">
                    <label><span>State</span>
                        <span className="ad-select"><select value={t.status} onChange={(e) => set({ status: e.target.value })}>{Object.entries(TICKET_STATE).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}</select><ChevronDown size={14} aria-hidden="true" /></span>
                    </label>
                    <label><span>Priority</span>
                        <span className="ad-select"><select value={t.priority} onChange={(e) => set({ priority: Number(e.target.value) })}>{Object.entries(TICKET_PRIORITY).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}</select><ChevronDown size={14} aria-hidden="true" /></span>
                    </label>
                    <label><span>Outcome</span>
                        <span className="ad-select"><select value={t.outcome || ''} onChange={(e) => set({ outcome: e.target.value })}><option value="">Not decided</option><option value="upheld">Upheld</option><option value="not_upheld">Not upheld</option></select><ChevronDown size={14} aria-hidden="true" /></span>
                    </label>
                </div>
                <Facts rows={[['Opened', stamp(t.created_at)], ['About', CATEGORY_LABEL[t.category] || t.category]]} />
            </Section>

            <Section title="Actions" icon={ShieldAlert}>
                {open ? (
                    <ActionForm key={action} {...open} onRun={async (v) => done(await open.run(v))} onCancel={() => setAction('')} />
                ) : (
                    <div className="ad-actions">
                        {buttons.map(([key, Icon, label, tone]) => (
                            <button key={key} type="button" className={`ui-btn ui-btn--dense ${tone || 'ui-btn--secondary'} ad-actrow`} onClick={() => setAction(key)}><Icon size={14} aria-hidden="true" /><span>{label}</span></button>
                        ))}
                        {buttons.length === 0 && <p className="ad-quiet">Nothing to do here beyond replying.</p>}
                        {supportRefunded && <p className="ad-quiet">A support refund was already made on this payment.</p>}
                    </div>
                )}
            </Section>

            {payout && (
                <Section title="Payout account" icon={Landmark} aside={<Dot pair={{ pending: ['Waiting', 'warning'], approved: ['Approved', 'success'], declined: ['Declined', 'danger'] }[payout.status]} />}>
                    <Facts rows={[['Bank says', payout.account_name], ['Account', `${payout.bank_name || 'Bank'}, ending ${payout.account_last4}`], ['Owner', payout.owner_name || 'No name given'], ['Business', payout.business_name], payout.decided_at && ['Decided', `${payout.decided_by || 'Support'}, ${stamp(payout.decided_at)}`]]} />
                    {payout.status === 'pending' && <p className="ad-quiet">Check the name against their CAC certificate or business registration first. Approval covers this one account.</p>}
                </Section>
            )}

            {b && (
                <Section title="Booking" icon={CalendarCheck} aside={<Dot pair={BOOKING_STATUS[b.status]} />}>
                    <Facts rows={[
                        ['When', `${shortDate(b.date)}, ${b.time}`],
                        ['Service', `${b.service || 'Removed'}${Number(b.people) > 1 ? `, ${b.people} people` : ''}`],
                        b.staff && ['With', b.staff],
                        ['Where', b.mode === 'at_client' ? 'At the client' : b.mode === 'online' ? 'Online' : 'At the business'],
                        ['Client', `${b.client_name}${b.has_account ? '' : ', guest'}`],
                        b.client_phone && ['Phone', <a key="p" href={`tel:${b.client_phone}`} className="ad-plain">{b.client_phone}</a>],
                        b.client_email && ['Email', <a key="e" href={`mailto:${b.client_email}`} className="ad-plain">{b.client_email}</a>],
                        ['Price', b.price != null ? `${cents(b.price, b.currency)}, ${b.payment_status === 'at_visit' ? 'at the visit' : b.payment_status}` : 'None'],
                        b.cancelled_by && ['Cancelled', `by ${b.cancelled_by}, ${stamp(b.cancelled_at)}`],
                        ['Booked', stamp(b.created_at)],
                        ['Reports', b.report_open ? 'Still open, 48 hours' : 'Closed'],
                    ]} />
                </Section>
            )}

            {pay && (
                <Section title="Money" icon={CreditCard} aside={<span className="ad-props__meta">{pay.provider}</span>}>
                    <Facts rows={[
                        ['Paid', `${cents(pay.amount, pay.currency)}${pay.method ? `, ${pay.method}` : ''}`],
                        ['Refunded', cents(pay.refunded, pay.currency)],
                        Number(pay.pending_refunds) > 0 && ['On its way', cents(pay.pending_refunds, pay.currency)],
                        ...pay.refunds.map((r) => [`${REFUND_REASON[r.reason] || r.reason}, ${stamp(r.at)}`, `${cents(r.amount, pay.currency)}, ${r.status}`]),
                    ]} />
                </Section>
            )}

            <Section title="Who wrote" icon={UserRound}>
                <Facts rows={[
                    ['Name', `${who}${data.reporter.has_account ? '' : ', guest'}`],
                    data.reporter.email && ['Email', <a key="e" href={`mailto:${data.reporter.email}`} className="ad-plain">{data.reporter.email}</a>],
                    ['Tickets', String(data.reporter.tickets)],
                    ['Upheld', data.reporter.upheld + data.reporter.not_upheld ? `${data.reporter.upheld} of ${data.reporter.upheld + data.reporter.not_upheld} decided` : 'None decided yet'],
                ]} />
            </Section>

            {biz && (
                <Section title={biz.name} icon={Store} aside={biz.suspended_at ? <Dot pair={['Paused by us', 'danger']} /> : !biz.is_active ? <Dot pair={['Paused by owner', 'muted']} /> : null}>
                    {(biz.reports_against > 1 || biz.warnings > 0) && (
                        <p className="ad-flag"><TriangleAlert size={13} aria-hidden="true" />{biz.reports_against} {biz.reports_against === 1 ? 'report' : 'reports'} against them, {biz.upheld_against} upheld, {biz.warnings} {biz.warnings === 1 ? 'warning' : 'warnings'} on file</p>
                    )}
                    <Facts rows={[
                        biz.suspended_reason && ['Paused', biz.suspended_reason],
                        biz.owner_email && ['Owner', <a key="o" href={`mailto:${biz.owner_email}`} className="ad-plain">{biz.owner_email}</a>],
                        ['Bookings, 90 days', String(biz.bookings_90d)],
                        ['They cancelled', String(biz.cancelled_by_business_90d)],
                        ['No-shows marked', String(biz.no_shows_marked_90d)],
                        blocks && ['Blocks, 30 days', `${blocks.recent}, ${blocks.active} active${blocks.flagged ? ', flagged' : ''}`],
                    ]} />
                    {biz.slug && <a className="ad-link" href={`/${biz.slug}`} target="_blank" rel="noopener noreferrer">Open their page<ExternalLink size={12} aria-hidden="true" /></a>}
                </Section>
            )}

            {data.client && (
                <Section title="Client history" icon={History}>
                    <Facts rows={[['Bookings', String(data.client.bookings)], ['No-shows', String(data.client.no_shows)], ['Late cancels', String(data.client.late_cancels)], ['Warnings', String(data.client.warnings)]]} />
                </Section>
            )}
        </div>
    )

    const tabs = [['talk', 'Conversation', data.messages.length], ['chat', b ? (wide ? 'Booking chat' : 'Chat') : null], ['activity', 'Activity', data.actions.length || null], ['details', wide ? null : 'Details']].filter(([, label]) => label)

    return (
        <div className="ad-ticket">
            <header className="ad-ticket__head">
                <button type="button" className="ad-back" onClick={onBack} aria-label="Back to the queue"><ArrowLeft size={18} aria-hidden="true" /></button>
                <div className="ad-ticket__titles">
                    <p className="ad-ticket__ref"><span className="ad-ref">#{t.number}</span><span>from {who}, {t.side}</span>{biz?.name && <span>{biz.name}</span>}<Dot pair={TICKET_PRIORITY[t.priority]} /></p>
                    <h2 className="ad-ticket__title">{t.subject}</h2>
                    {(t.parent_id || t.children.length > 0) && (
                        <p className="ad-ticket__links">
                            {t.parent_id && <a className="ad-link" href={`?ticket=${t.parent_id}#support`}>Original report</a>}
                            {t.children.map((c) => <a key={c.id} className="ad-link" href={`?ticket=${c.id}#support`}>#{c.number}, {c.side} side, {TICKET_STATE[c.status]?.[0]}</a>)}
                        </p>
                    )}
                </div>
            </header>
            <div className="ad-tabs" role="tablist" aria-label="Ticket">
                {tabs.map(([key, label, n]) => (
                    <button key={key} type="button" role="tab" id={`ad-tab-${key}`} aria-controls={`ad-panel-${key}`} aria-selected={tab === key} className={tab === key ? 'is-on' : ''} onClick={() => setTab(key)}>
                        {label}{n ? <span className="ad-tabs__n">{n}</span> : null}
                    </button>
                ))}
            </div>

            <div className="ad-ticket__body">
                {tab === 'talk' && (
                    <div className="ad-pane ad-pane--talk" role="tabpanel" id="ad-panel-talk" aria-labelledby="ad-tab-talk">
                        <ol className="ad-thread" ref={listRef}>
                            {data.messages.map((m) => (
                                m.role === 'system' ? (
                                    <li key={m.id} className="ad-event">{m.body} <time dateTime={m.at}>{stamp(m.at)}</time></li>
                                ) : (
                                    <li key={m.id} className={`ad-msg is-${m.role === 'admin' ? 'us' : m.role === 'note' ? 'note' : 'them'}`}>
                                        <span className="ad-msg__who">{m.role === 'note' ? `Note, staff only, ${m.author || 'staff'}` : m.role === 'admin' ? `${m.author || 'Support'}, support` : m.author || who} <time dateTime={m.at}>{stamp(m.at)}</time></span>
                                        <span className="ad-msg__body">{m.body}</span>
                                    </li>
                                )
                            ))}
                        </ol>
                        <form className={`ad-reply${note ? ' is-note' : ''}`} onSubmit={send}>
                            <label htmlFor="ad-reply-text" className="ad-reply__label">{note ? 'Note, only staff see it' : `Reply to ${first(who)}, by email, in the bell and by push`}</label>
                            <textarea
                                id="ad-reply-text"
                                rows={3}
                                value={body}
                                onChange={(e) => setBody(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send(e) }}
                                placeholder={note ? 'What the next person should know.' : 'Write a reply.'}
                            />
                            <PopAbove alert={sendError ? { tone: 'danger', title: sendError } : null} onClose={() => setSendError('')} end>
                            <div className="ad-reply__bar">
                                <button type="button" className="ui-btn ui-btn--dense ui-btn--quiet" aria-pressed={note} onClick={() => setNote((v) => !v)}>{note ? 'Reply instead' : 'Note instead'}</button>
                                {!note && (
                                    <label className="ad-reply__then"><span>then</span>
                                        <span className="ad-select"><select value={after} onChange={(e) => setAfter(e.target.value)}><option value="waiting">Waiting on them</option><option value="resolved">Resolved</option><option value="open">Keep open</option></select><ChevronDown size={14} aria-hidden="true" /></span>
                                    </label>
                                )}
                                <button type="submit" className="ui-btn ui-btn--dense ui-btn--primary" disabled={sending || !body.trim()}>
                                    <span>{sending ? 'Sending' : note ? 'Save note' : 'Send'}</span><kbd className="admin-kbd ad-kbd">Ctrl Enter</kbd>
                                </button>
                            </div>
                            </PopAbove>
                        </form>
                    </div>
                )}
                {tab === 'chat' && b && <div role="tabpanel" id="ad-panel-chat" aria-labelledby="ad-tab-chat" className="ad-tabpanel"><ChatPane id={id} other={b.client_name || who} /></div>}
                {tab === 'activity' && (
                    <div className="ad-pane" role="tabpanel" id="ad-panel-activity" aria-labelledby="ad-tab-activity">
                        <ol className="ad-log">
                            <li><b>Opened</b><span>by {who}, {t.side}, about {String(CATEGORY_LABEL[t.category] || t.category).toLowerCase()}</span><time dateTime={t.created_at}>{stamp(t.created_at)}</time></li>
                            {data.actions.map((a, i) => (
                                <li key={i}><b>{ACTION_LABEL[a.action] || a.action}{a.amount != null ? `, ${a.amount}` : ''}</b>{a.detail && <span>{a.detail}</span>}<time dateTime={a.at}>{a.by || 'Staff'}, {stamp(a.at)}</time></li>
                            ))}
                            {reads.map((r, i) => (
                                <li key={`r${i}`} className="is-read"><b>Booking chat read</b><span>Logged because the chat is private to the booking.</span><time dateTime={r.at}>{r.by || 'Staff'}, {stamp(r.at)}</time></li>
                            ))}
                        </ol>
                        {data.actions.length === 0 && reads.length === 0 && <p className="ad-quiet">Nothing done yet besides the conversation.</p>}
                    </div>
                )}
                {tab === 'details' && !wide && <div role="tabpanel" id="ad-panel-details" aria-labelledby="ad-tab-details" className="ad-props ad-props--tab">{props}</div>}
                {wide && <aside className="ad-props" aria-label="Ticket details">{props}</aside>}
            </div>
        </div>
    )
}

// The queue: money and safety first, then the longest wait. Open one to answer and act.
const SupportTab = ({ onCount }) => {
    const [view, setView] = useState('open')
    const [openId, setOpenId] = useState(ticketFromUrl)
    const wide = useWide('(min-width: 1200px)')
    const split = useWide('(min-width: 1024px)')
    const { data, error, query, setQuery, page, pages, setPage, reload } = usePaged((args) => loadAdminTickets({ ...args, status: view }), [view])
    const rows = useMemo(() => data?.rows || [], [data])

    useEffect(() => { setPage(0) }, [view, setPage])
    useEffect(() => { if (data?.counts) onCount?.(data.counts.open) }, [data, onCount])
    // On a wide screen the first ticket is open from the start; the address only changes when you pick.
    useEffect(() => { if (split && !openId && rows[0]) setOpenId(rows[0].id) }, [split, openId, rows])

    const open = useCallback((id) => { writeTicket(id); setOpenId(id) }, [])
    const back = () => { writeTicket(null); setOpenId(null); reload() }

    useEffect(() => {
        const onKey = (e) => {
            if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || document.querySelector('.admin-cmd')) return
            const k = e.key.toLowerCase()
            if (k !== 'j' && k !== 'k') return
            if (!rows.length) return
            e.preventDefault()
            const i = rows.findIndex((r) => r.id === openId)
            const next = k === 'j' ? Math.min(rows.length - 1, i + 1) : Math.max(0, i - 1)
            open(rows[i < 0 ? 0 : next].id)
            document.querySelector(`[data-ticket="${rows[i < 0 ? 0 : next].id}"]`)?.scrollIntoView({ block: 'nearest' })
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [rows, openId, open])

    const counts = data?.counts || {}
    return (
        <div className={`ad${openId ? ' has-open' : ''}`}>
            <section className="ad-queue" aria-label="Tickets">
                <header className="ad-queue__head">
                    <div className="ad-queue__title">
                        <h2>Support</h2>
                        <span>{data ? `${counts.open || 0} open${counts.urgent ? `, ${counts.urgent} money or safety` : ''}` : ''}</span>
                        <button type="button" className="ad-icon" onClick={reload} aria-label="Refresh the queue" data-tip="Refresh" data-tip-pos="below"><RotateCw size={14} aria-hidden="true" /></button>
                    </div>
                    <div className="ad-views" role="group" aria-label="Show">
                        {VIEWS.map(([key, label]) => (
                            <button key={key} type="button" aria-pressed={view === key} className={view === key ? 'is-on' : ''} onClick={() => setView(key)}>
                                {label}{counts[key] != null && <span className="ad-views__n">{counts[key]}</span>}
                            </button>
                        ))}
                    </div>
                    <label className="ad-search">
                        <Search size={14} aria-hidden="true" />
                        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Number, name, email or business" aria-label="Search tickets" />
                    </label>
                </header>

                {error && <p className="ad-error ad-pad" role="alert">We could not load the queue. Try again in a moment.</p>}
                {!data && !error && <ul className="ad-list" aria-hidden="true">{[0, 1, 2, 3].map((i) => <li key={i} className="ad-skel ad-skel--row" />)}</ul>}
                {data && rows.length === 0 && !error && (
                    <p className="ad-clear"><CircleCheck size={18} aria-hidden="true" /><span>{view === 'open' ? <><b>Nothing waiting on us.</b> New tickets appear here.</> : 'No tickets here.'}</span></p>
                )}
                {rows.length > 0 && (
                    <ul className="ad-list">
                        {rows.map((r) => {
                            const theirTurn = r.last_from !== 'admin' && r.status === 'open'
                            const m = minsSince(r.last_message_at)
                            const late = r.status === 'open' && theirTurn ? (m > 240 ? 'is-bad' : m > 60 ? 'is-warn' : '') : ''
                            return (
                                <li key={r.id}>
                                    <button type="button" data-ticket={r.id} className={`ad-item${r.id === openId ? ' is-on' : ''}${theirTurn ? ' is-theirs' : ''}`} aria-current={r.id === openId ? 'true' : undefined} onClick={() => open(r.id)}>
                                        <span className="ad-item__top">
                                            <span className="ad-ref">#{r.number}</span>
                                            {theirTurn && <i className="ad-item__turn" aria-label="Waiting on us" />}
                                            {r.priority === 1 && <Dot pair={TICKET_PRIORITY[1]} />}
                                            <span className={`ad-item__age ${late}`}>{waited(r.last_message_at)}</span>
                                        </span>
                                        <span className="ad-item__subject">{r.subject}</span>
                                        <span className="ad-item__who">{r.who}{r.guest ? ', guest' : ''}, {r.side}{r.business_name ? `, ${r.business_name}` : ''}{r.from_us ? ', we asked' : ''}</span>
                                        {r.status !== 'open' && <span className="ad-item__state"><Dot pair={TICKET_STATE[r.status]} />{r.outcome && <span>{r.outcome === 'upheld' ? 'Upheld' : 'Not upheld'}</span>}</span>}
                                    </button>
                                </li>
                            )
                        })}
                    </ul>
                )}
                <footer className="ad-queue__foot">
                    {pages > 1 && (
                        <span className="ad-pager">
                            <button type="button" className="ui-btn ui-btn--dense ui-btn--secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Newer</button>
                            <span>{page + 1} of {pages}</span>
                            <button type="button" className="ui-btn ui-btn--dense ui-btn--secondary" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Older</button>
                        </span>
                    )}
                    <span className="ad-queue__keys">Money and safety first, then the longest wait. <kbd className="admin-kbd">J</kbd> <kbd className="admin-kbd">K</kbd> to move.</span>
                </footer>
            </section>

            <div className="ad-main">
                {openId ? (
                    <Ticket key={openId} id={openId} onBack={back} onChanged={reload} wide={wide} />
                ) : (
                    <p className="ad-clear ad-main__empty"><MessagesSquare size={18} aria-hidden="true" /><span>Pick a ticket to read it.</span></p>
                )}
            </div>
        </div>
    )
}

export default SupportTab
