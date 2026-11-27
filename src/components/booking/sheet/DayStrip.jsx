import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { hasTimeLeft, monthShort } from '../../../services/booking'
import '../../../styles/client/booking-sheet.css'

const monthOf = (date) => date.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })

export const DayStrip = ({ days, selected, onSelect, duration, nowMinutes, usual = null }) => {
    const rowRef = useRef(null)
    const [shown, setShown] = useState(() => monthOf((days.find((d) => d.key === selected) || days[0]).date))
    const [edges, setEdges] = useState({ start: true, end: false })

    const measure = () => {
        const row = rowRef.current
        if (!row) return
        const left = row.getBoundingClientRect().left
        const first = [...row.children].find((chip) => chip.getBoundingClientRect().right > left + 24)
        const day = first && days.find((d) => d.key === first.dataset.key)
        if (day) setShown(monthOf(day.date))
        setEdges({ start: row.scrollLeft <= 2, end: row.scrollLeft + row.clientWidth >= row.scrollWidth - 2 })
    }

    useEffect(() => {
        rowRef.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
        const frame = requestAnimationFrame(measure)
        return () => cancelAnimationFrame(frame)
    }, [selected])

    // page1 (clean1 #6): the days are one stop on the keyboard; the arrows, Home and End move to the
    // next open day and pick it, so a keyboard reaches the times without tabbing through 24 days.
    const open = days.filter((d) => d.windows.length > 0 && hasTimeLeft(d, duration, nowMinutes)).map((d) => d.key)
    const onKey = (e) => {
        const at = open.indexOf(selected)
        const to = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: open.length - 1 }[e.key]
        if (to === undefined || !open.length) return
        e.preventDefault()
        const key = open[Math.max(0, Math.min(open.length - 1, to < 0 && at < 0 ? 0 : to))]
        onSelect(key)
        requestAnimationFrame(() => rowRef.current?.querySelector(`[data-key="${key}"]`)?.focus())
    }

    const page = (direction) => {
        const row = rowRef.current
        if (row) row.scrollBy({ left: direction * (row.clientWidth - 64), behavior: 'smooth' })
    }

    return (
        <div className="lc-bk-days">
            <div className="lc-bk-days__head">
                <p className="lc-bk-days__month">{shown}</p>
                <span className="lc-bk-days__nav">
                    <button type="button" className="lc-bk-days__arrow" aria-label="Earlier days" disabled={edges.start} onClick={() => page(-1)}>
                        <ChevronLeft size={18} aria-hidden="true" />
                    </button>
                    <button type="button" className="lc-bk-days__arrow" aria-label="Later days" disabled={edges.end} onClick={() => page(1)}>
                        <ChevronRight size={18} aria-hidden="true" />
                    </button>
                </span>
            </div>
            <div className={`lc-bk-days__row${edges.start ? '' : ' is-cut-start'}${edges.end ? '' : ' is-cut-end'}`} ref={rowRef} role="group" aria-label="Day" onScroll={measure}>
                {days.map((d, i) => {
                    const closed = d.windows.length === 0
                    const done = !closed && !hasTimeLeft(d, duration, nowMinutes)
                    return (
                        <button
                            key={d.key}
                            data-key={d.key}
                            type="button"
                            className={`lc-bk-day${closed ? ' is-closed' : ''}${d.today ? ' is-today' : ''}${d.key === usual && !closed && !done ? ' is-usual' : ''}`}
                            aria-pressed={d.key === selected}
                            disabled={closed || done}
                            tabIndex={d.key === (open.includes(selected) ? selected : open[0]) ? 0 : -1}
                            onKeyDown={onKey}
                            onClick={() => onSelect(d.key)}
                        >
                            <span className="lc-bk-day__wd">{d.today ? 'Today' : i === 1 ? 'Tomorrow' : d.date.toLocaleDateString('en-GB', { weekday: 'short' })}</span>
                            <span className="lc-bk-day__num">{d.date.getDate()}</span>
                            <span className="lc-bk-day__sub">{closed ? 'Closed' : done ? 'No times' : d.key === usual ? 'Usual' : monthShort(d.date)}</span>
                        </button>
                    )
                })}
            </div>
        </div>
    )
}
