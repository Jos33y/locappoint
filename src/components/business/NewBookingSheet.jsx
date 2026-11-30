import { Children, useEffect, useMemo, useRef, useState } from 'react'
import { Button, Sheet } from '../ui'
import { useEdgeFade } from '../ui/useEdgeFade'
import { useWorkspace } from './WorkspaceContext'
import { addBooking, addDays, durationLabel, formatDay, formatMoney, friendlyError, getSlots, shortTime, zonedNow } from '../../services/business'

const STRIP_DAYS = 14

const groupSlots = (slots) => {
    const groups = [
        { label: 'Morning', items: [] },
        { label: 'Afternoon', items: [] },
        { label: 'Evening', items: [] },
    ]
    slots.forEach((slot) => {
        const hour = Number(slot.slot_time.slice(0, 2))
        groups[hour < 12 ? 0 : hour < 17 ? 1 : 2].items.push(slot)
    })
    return groups.filter((g) => g.items.length > 0)
}

// clean3 F15: a day or time strip with more than it shows fades at that edge, as the filters do (clean2 C9).
const FadeStrip = ({ className, children, ...rest }) => {
    const box = useRef(null)
    useEdgeFade(box, [Children.count(children)])
    return <div ref={box} className={className} {...rest}>{children}</div>
}

const NewBookingSheet = ({ open, prefill, onClose }) => {
    const { business, bookableMembers, activeServices, me, isOwner, refreshBookings, notify } = useWorkspace()
    const [form, setForm] = useState(null)
    const [slots, setSlots] = useState([])
    const [slotsLoading, setSlotsLoading] = useState(false)
    const [otherTime, setOtherTime] = useState(false)
    const [otherDate, setOtherDate] = useState(false)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')
    // clean3b F7: our own checks, not the browser's bubble. missing: the box that needs filling.
    const [missing, setMissing] = useState('')
    const [dayNote, setDayNote] = useState('')
    const autoJumped = useRef(false)

    const today = zonedNow(business.timezone).dateKey
    const strip = useMemo(() => Array.from({ length: STRIP_DAYS }, (_, i) => addDays(today, i)), [today])

    const findNextFree = async (fromKey, serviceId, staffId) => {
        for (const dateKey of strip.filter((d) => d > fromKey)) {
            const rows = await getSlots({ businessId: business.id, serviceId, date: dateKey, staffId })
            if (rows.length) return dateKey
        }
        return null
    }

    useEffect(() => {
        if (!open) return
        const date = prefill?.date || today
        setForm({
            serviceId: prefill?.serviceId || activeServices[0]?.id || '',
            staffId: prefill?.staffId || (isOwner ? bookableMembers[0]?.id : me?.id) || '',
            date,
            time: prefill?.time || '',
            name: prefill?.name || '',
            phone: prefill?.phone || '',
            email: prefill?.email || '',
            notes: '',
        })
        setOtherDate(!strip.includes(date))
        setOtherTime(false)
        setError('')
        setDayNote('')
        autoJumped.current = false
    }, [open, prefill, activeServices, bookableMembers, isOwner, me, today, strip])

    useEffect(() => {
        if (!open || !form?.serviceId || !form?.staffId || !form?.date) return undefined
        let cancelled = false
        setSlotsLoading(true)
        getSlots({ businessId: business.id, serviceId: form.serviceId, date: form.date, staffId: form.staffId })
            .then((rows) => {
                if (cancelled) return
                setSlots(rows)
                if (!rows.length && !prefill?.date && !autoJumped.current && form.date === today) {
                    autoJumped.current = true
                    findNextFree(today, form.serviceId, form.staffId).then((next) => {
                        if (!next) return
                        setForm((current) => ({ ...current, date: next, time: '' }))
                        setDayNote(`Nothing free today, so here is ${formatDay(next, { weekday: 'long', day: 'numeric', month: 'long' })}, your next free day.`)
                    })
                }
                setForm((current) => {
                    if (!current?.time) return current
                    const wanted = current.time.length === 5 ? `${current.time}:00` : current.time
                    if (rows.some((r) => r.slot_time === wanted)) return { ...current, time: wanted }
                    setOtherTime(true)
                    return current
                })
            })
            .catch(() => { if (!cancelled) setSlots([]) })
            .finally(() => { if (!cancelled) setSlotsLoading(false) })
        return () => { cancelled = true }
    }, [open, business.id, form?.serviceId, form?.staffId, form?.date])

    if (!form) return null

    const set = (field, value) => {
        setForm((current) => ({ ...current, [field]: value }))
        // Filling the box the pop-up asked for puts the pop-up away.
        if (field === missing) { setError(''); setMissing('') }
    }

    const jumpToNextFree = async () => {
        const next = await findNextFree(form.date, form.serviceId, form.staffId)
        if (!next) {
            setDayNote('No free times in the next two weeks. Use a time outside opening hours.')
            return
        }
        setOtherDate(false)
        setForm((current) => ({ ...current, date: next, time: '' }))
        setDayNote(`Next free day: ${formatDay(next, { weekday: 'long', day: 'numeric', month: 'long' })}.`)
    }
    const update = (field) => (event) => set(field, event.target.value)
    // Now: this minute, down to the last five, as a time of its own (it may fall between free times).
    const nowTime = (() => {
        const m = Math.floor(zonedNow(business.timezone).minutes / 5) * 5
        return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
    })()
    const bookNow = () => {
        setOtherTime(true)
        set('time', nowTime)
    }
    const showMissing = () => {
        const spot = document.querySelector({ time: '.ui-sheet .biz-slotrow, .ui-sheet input[type="time"]', name: '.ui-sheet input[aria-label="Client name"]', date: '.ui-sheet .biz-days, .ui-sheet input[type="date"]' }[missing])
        spot?.scrollIntoView({ block: 'center', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
        ;(spot?.matches('input') ? spot : spot?.querySelector('button, input'))?.focus({ preventScroll: true })
    }
    const service = activeServices.find((s) => s.id === form.serviceId)

    const submit = async (event) => {
        event.preventDefault()
        const need = !form.time ? ['time', 'Pick a time.'] : !form.name.trim() ? ['name', 'Add the client\'s name.'] : !form.date ? ['date', 'Pick a day.'] : null
        if (need) {
            setMissing(need[0])
            setError(need[1])
            return
        }
        setMissing('')
        setSaving(true)
        setError('')
        try {
            await addBooking({
                businessId: business.id,
                serviceId: form.serviceId,
                staffId: form.staffId,
                date: form.date,
                time: form.time.length === 5 ? `${form.time}:00` : form.time,
                name: form.name,
                phone: form.phone,
                email: form.email,
                notes: form.notes,
            })
            refreshBookings()
            notify('Booking added')
            onClose()
        } catch (err) {
            setError(friendlyError(err))
        } finally {
            setSaving(false)
        }
    }

    if (activeServices.length === 0) {
        return (
            <Sheet open={open} onClose={onClose} title="New booking">
                <p className="biz-empty">Add a service first, then you can book it.</p>
            </Sheet>
        )
    }

    const dayLabel = (dateKey, index) => {
        if (index === 0) return 'Today'
        if (index === 1) return 'Tomorrow'
        return formatDay(dateKey, { weekday: 'short' })
    }

    return (
        <Sheet
            open={open}
            onClose={onClose}
            title="New booking"
            alert={error ? { tone: missing ? 'warning' : 'danger', title: error, action: missing ? { label: 'Show me', onClick: showMissing } : null } : null}
            onAlertClose={() => setError('')}
            footer={
                <Button type="submit" form="biz-new-booking" size="lg" full disabled={saving}>
                    {saving ? 'Adding' : form.time && service ? `Add booking at ${shortTime(form.time)}` : 'Add booking'}
                </Button>
            }
        >
            <form id="biz-new-booking" className="biz-form" onSubmit={submit} noValidate>
                <fieldset className="biz-field biz-client">
                    <legend className="biz-field__label">Client</legend>
                    {/* craft1: who first. The owner knows the name before the time, and it is the one box every booking needs. */}
                    <input className="biz-input" aria-label="Client name" placeholder="Name" value={form.name} onChange={update('name')} autoComplete="off" required maxLength={120} aria-invalid={(error && missing === 'name') || undefined} />
                    <div className="biz-field-row">
                        <input className="biz-input" aria-label="Phone, optional" placeholder="Phone (optional)" type="tel" inputMode="tel" value={form.phone} onChange={update('phone')} autoComplete="client-phone" />
                        <input className="biz-input" aria-label="Email, optional" placeholder="Email (optional)" type="email" value={form.email} onChange={update('email')} autoComplete="client-email" />
                    </div>
                    <textarea className="biz-input biz-input--area" aria-label="Notes, optional" placeholder="Notes (optional)" value={form.notes} onChange={update('notes')} maxLength={1000} rows={2} />
                </fieldset>

                <fieldset className="biz-field">
                    <legend className="biz-field__label">Service</legend>
                    {activeServices.length <= 6 ? (
                        <div className="biz-options" role="radiogroup" aria-label="Service">
                            {activeServices.map((s) => (
                                <button
                                    key={s.id}
                                    type="button"
                                    role="radio"
                                    aria-checked={form.serviceId === s.id}
                                    className={`biz-option${form.serviceId === s.id ? ' is-selected' : ''}`}
                                    onClick={() => set('serviceId', s.id)}
                                >
                                    <span className="biz-option__name">{s.service_name}</span>
                                    <span className="biz-option__meta">{durationLabel(s.duration_minutes)}, <span className="biz-num">{formatMoney(s.price, business.currency)}</span></span>
                                </button>
                            ))}
                        </div>
                    ) : (
                        <select className="biz-input" value={form.serviceId} onChange={update('serviceId')} required>
                            {activeServices.map((s) => (
                                <option key={s.id} value={s.id}>{s.service_name}, {durationLabel(s.duration_minutes)}</option>
                            ))}
                        </select>
                    )}
                </fieldset>

                {isOwner && bookableMembers.length > 1 && (
                    <fieldset className="biz-field">
                        <legend className="biz-field__label">With</legend>
                        <div className="biz-chips" role="radiogroup" aria-label="With">
                            {bookableMembers.map((m) => (
                                <button
                                    key={m.id}
                                    type="button"
                                    role="radio"
                                    aria-checked={form.staffId === m.id}
                                    className={`biz-chip${form.staffId === m.id ? ' is-selected' : ''}`}
                                    onClick={() => set('staffId', m.id)}
                                >
                                    {m.display_name}
                                </button>
                            ))}
                        </div>
                    </fieldset>
                )}

                <fieldset className="biz-field">
                    <legend className="biz-field__label">Day</legend>
                    {otherDate ? (
                        <input className="biz-input" type="date" value={form.date} onChange={update('date')} required />
                    ) : (
                        <FadeStrip className="biz-days" role="radiogroup" aria-label="Day">
                            {strip.map((dateKey, index) => (
                                <button
                                    key={dateKey}
                                    type="button"
                                    role="radio"
                                    aria-checked={form.date === dateKey}
                                    className={`biz-day${form.date === dateKey ? ' is-selected' : ''}`}
                                    onClick={() => { setDayNote(''); setForm((current) => ({ ...current, date: dateKey, time: '' })) }}
                                >
                                    <span className="biz-day__name">{dayLabel(dateKey, index)}</span>
                                    <span className="biz-day__num biz-num">{formatDay(dateKey, { day: 'numeric' })}</span>
                                </button>
                            ))}
                        </FadeStrip>
                    )}
                    <button type="button" className="biz-textbtn" onClick={() => setOtherDate((v) => !v)}>
                        {otherDate ? 'Show the next two weeks' : 'Another date'}
                    </button>
                    {dayNote && <p className="biz-note" role="status">{dayNote}</p>}
                </fieldset>

                <fieldset className="biz-field">
                    <legend className="biz-field__label">Time</legend>
                    {/* craft1: a walk-in is booked at the minute it happens. */}
                    {form.date === today && (
                        <button type="button" className={`biz-slot biz-slot--now${otherTime && form.time === nowTime ? ' is-selected' : ''}`} aria-pressed={otherTime && form.time === nowTime} onClick={bookNow}>
                            Now
                        </button>
                    )}
                    {otherTime ? (
                        <input className="biz-input" type="time" step="300" value={form.time.slice(0, 5)} onChange={update('time')} required />
                    ) : slotsLoading ? (
                        <p className="biz-hint">Finding free times</p>
                    ) : slots.length === 0 ? (
                        <p className="biz-hint">
                            No free times in opening hours on this day.{' '}
                            <button type="button" className="biz-textbtn biz-textbtn--inline" onClick={jumpToNextFree}>Find the next free day</button>
                        </p>
                    ) : (
                        <div className="biz-slotgroups" role="radiogroup" aria-label="Free times">
                            {groupSlots(slots).map((group) => (
                                <div key={group.label} className="biz-slotgroup">
                                    <span className="biz-slotgroup__label">{group.label}</span>
                                    <div className="biz-slotrow">
                                        {group.items.map((slot) => (
                                            <button
                                                key={slot.slot_time}
                                                type="button"
                                                role="radio"
                                                aria-checked={form.time === slot.slot_time}
                                                className={`biz-slot${form.time === slot.slot_time ? ' is-selected' : ''}`}
                                                onClick={() => set('time', slot.slot_time)}
                                            >
                                                {shortTime(slot.slot_time)}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                    <button
                        type="button"
                        className="biz-textbtn"
                        onClick={() => {
                            setOtherTime((v) => !v)
                            set('time', '')
                        }}
                    >
                        {otherTime ? 'Show free times' : 'A time outside opening hours'}
                    </button>
                </fieldset>


            </form>
        </Sheet>
    )
}

export default NewBookingSheet
