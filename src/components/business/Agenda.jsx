import { useMemo } from 'react'
import { parseDateKey } from '../../services/dates'
import { breakLabel } from '../../services/hours'
import { callWayShort, isCallRoom, isFreeFirst } from '../../services/formats'
import { bookingStart, blockMinutes, durationLabel, minutesToLabel, serviceLabel, shortTime, windowsFor } from '../../services/business'

const Agenda = ({ dateKey, bookings, blocks, hours, staff, members, nowMinutes, past = false, onBook, onOpen, onConfirm, onBlock }) => {
    const weekday = parseDateKey(dateKey).getDay()
    const showStaff = !staff && members.length > 1

    const items = useMemo(() => {
        const rows = bookings
            .filter((b) => b.status !== 'cancelled')
            .map((b) => ({ kind: 'booking', start: bookingStart(b), end: bookingStart(b) + b.duration_minutes, booking: b }))

        const blockRows = blocks
            .filter((b) => !staff || !b.staff_id || b.staff_id === staff.id)
            .map((b) => {
                const [start, end] = blockMinutes(b, dateKey)
                return { kind: 'block', start, end, block: b }
            })
            .filter((b) => b.end > b.start)

        const gaps = []
        if (!past && (staff || members.length === 1)) {
            const busy = [...rows, ...blockRows]
                .filter((r) => r.kind === 'block' || ['pending', 'confirmed'].includes(r.booking.status))
                .map((r) => [r.start, r.end])
                .sort((a, b) => a[0] - b[0])
            const floor = nowMinutes != null ? Math.ceil(nowMinutes / 15) * 15 : 0
            windowsFor(hours, staff?.id || members[0]?.id, weekday).forEach(([open, close]) => {
                let cursor = Math.max(open, floor)
                busy.forEach(([from, to]) => {
                    if (to <= cursor || from >= close) return
                    if (from - cursor >= 15) gaps.push({ kind: 'gap', start: cursor, end: from })
                    cursor = Math.max(cursor, to)
                })
                if (close - cursor >= 15) gaps.push({ kind: 'gap', start: cursor, end: close })
            })
        }

        // Lunch and closing are part of the day too; without them the timeline jumps and just stops.
        const marks = []
        const wins = windowsFor(hours, staff?.id || members[0]?.id, weekday)
        if (!past && wins.length) {
            wins.slice(1).forEach((w, i) => marks.push({ kind: 'break', start: wins[i][1], end: w[0] }))
            const close = wins[wins.length - 1][1]
            marks.push({ kind: 'close', start: close, end: close })
        }

        const all = [...rows, ...blockRows, ...gaps, ...marks].sort((a, b) => a.start - b.start || (a.kind === 'gap') - (b.kind === 'gap'))
        if (nowMinutes != null) {
            const index = all.findIndex((r) => r.end > nowMinutes)
            all.splice(index === -1 ? all.length : index, 0, { kind: 'now', start: nowMinutes })
        }
        return all
    }, [bookings, blocks, hours, staff, members, weekday, dateKey, nowMinutes, past])

    const memberName = (id) => members.find((m) => m.id === id)?.display_name

    return (
        <ol className="biz-agenda">
            {items.map((item) => {
                if (item.kind === 'now') {
                    return (
                        <li key="now" className="biz-agenda__now" aria-label={`Now, ${minutesToLabel(item.start)}`}>
                            <span className="biz-num">{minutesToLabel(item.start)}</span>
                        </li>
                    )
                }

                if (item.kind === 'gap') {
                    return (
                        <li key={`gap-${item.start}`} className="biz-agenda__row biz-agenda__row--gap">
                            <span className="biz-agenda__time biz-num">{minutesToLabel(item.start)}</span>
                            <div className="biz-agenda__gap">
                                <span>
                                    Free until <span className="biz-num">{minutesToLabel(item.end)}</span>
                                    <span className="biz-agenda__len">{durationLabel(item.end - item.start)}</span>
                                </span>
                                <button
                                    type="button"
                                    className="biz-agenda__book"
                                    onClick={() => onBook(item.start, staff?.id || members[0]?.id)}
                                >
                                    Book
                                </button>
                            </div>
                        </li>
                    )
                }

                if (item.kind === 'break') {
                    return (
                        <li key={`break-${item.start}`} className="biz-agenda__row biz-agenda__row--mark">
                            <span className="biz-agenda__time biz-num">{minutesToLabel(item.start)}</span>
                            <div className="biz-agenda__mark">{breakLabel(item) === 'Lunch' ? 'Lunch break' : 'Break'} until <span className="biz-num">{minutesToLabel(item.end)}</span></div>
                        </li>
                    )
                }

                if (item.kind === 'close') {
                    return (
                        <li key="close" className="biz-agenda__row biz-agenda__row--mark">
                            <span className="biz-agenda__time biz-num">{minutesToLabel(item.start)}</span>
                            <div className="biz-agenda__mark">Closes</div>
                        </li>
                    )
                }

                if (item.kind === 'block') {
                    return (
                        <li key={`block-${item.block.id}`} className="biz-agenda__row">
                            <span className="biz-agenda__time biz-num">{minutesToLabel(item.start)}</span>
                            <button type="button" className="biz-agenda__block" onClick={() => onBlock?.(item.block)} disabled={!onBlock}>
                                {`Blocked until ${minutesToLabel(item.end)}${item.block.reason ? `, ${item.block.reason}` : ''}`}
                            </button>
                        </li>
                    )
                }

                const { booking } = item
                const done = past || (nowMinutes != null && item.end <= nowMinutes)
                return (
                    <li key={booking.id} id={`lc-agenda-${booking.id}`} className={`biz-agenda__row${done ? ' is-past' : ''}`}>
                        <span className="biz-agenda__time biz-num">
                            {shortTime(booking.appointment_time)}
                            <span className="biz-agenda__end">{minutesToLabel(item.end)}</span>
                        </span>
                        <div className={`biz-agenda__card biz-agenda__card--${booking.status}`}>
                            <button type="button" className="biz-agenda__open" onClick={() => onOpen(booking)}>
                                <span className="biz-agenda__who">{booking.client_name}</span>
                                <span className="biz-agenda__what">
                                    {serviceLabel(booking)}
                                    {isCallRoom(booking) ? `, ${callWayShort(booking)}` : ''}
                                    {showStaff && memberName(booking.staff_id) ? ` with ${memberName(booking.staff_id)}` : ''}
                                    {isFreeFirst(booking) && <span className="biz-agenda__free">Free</span>}
                                </span>
                                {booking.status !== 'confirmed' && (
                                    <span className={`biz-agenda__state biz-agenda__state--${booking.status}`}>
                                        {booking.status === 'pending' ? 'Needs confirming' : booking.status === 'completed' ? 'Completed' : 'No-show'}
                                    </span>
                                )}
                            </button>
                            {booking.status === 'pending' && (
                                <button type="button" className="biz-agenda__confirm" onClick={() => onConfirm(booking)}>
                                    Confirm
                                </button>
                            )}
                        </div>
                    </li>
                )
            })}
        </ol>
    )
}

export default Agenda
