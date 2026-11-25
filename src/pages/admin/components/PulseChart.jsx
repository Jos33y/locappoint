// PulseChart (admin1): this period as a line, the period before as a dashed line under it. Point or
// use the arrow keys to read any day (or hour, for 24 hours) against the same one before.
import { useEffect, useMemo, useRef, useState } from 'react'

const niceMax = (n) => {
    if (n <= 4) return 4
    const step = 10 ** Math.floor(Math.log10(n))
    const top = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((m) => m * step >= n) || 10
    return Math.ceil(top * step)
}

const PulseChart = ({ series = [], hourly = false, timezone = 'Europe/Lisbon', label = 'Bookings made' }) => {
    const box = useRef(null)
    const [w, setW] = useState(640)
    const [at, setAt] = useState(null)

    useEffect(() => {
        const el = box.current
        if (!el || typeof ResizeObserver === 'undefined') return undefined
        const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e.contentRect.width))))
        ro.observe(el)
        return () => ro.disconnect()
    }, [])

    const h = w < 480 ? 150 : 200
    const L = 30
    const R = 8
    const T = 8
    const B = 22
    const iw = w - L - R
    const ih = h - T - B
    const n = series.length
    const max = niceMax(Math.max(1, ...series.map((s) => Math.max(s.cur, s.prev))))
    const x = (i) => L + (n > 1 ? (i * iw) / (n - 1) : iw / 2)
    const y = (v) => T + ih - (v / max) * ih

    const fmt = useMemo(() => new Intl.DateTimeFormat('en-GB', hourly
        ? { hour: '2-digit', minute: '2-digit', timeZone: timezone }
        : { day: 'numeric', month: 'short', timeZone: timezone }), [hourly, timezone])
    const long = useMemo(() => new Intl.DateTimeFormat('en-GB', hourly
        ? { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: timezone }
        : { weekday: 'short', day: 'numeric', month: 'short', timeZone: timezone }), [hourly, timezone])

    if (!n) return null
    const path = (key) => series.map((s, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(s[key]).toFixed(1)}`).join(' ')
    const ticks = [0, max / 2, max]
    const labels = [0, Math.round((n - 1) / 4), Math.round((n - 1) / 2), Math.round((3 * (n - 1)) / 4), n - 1]
        .filter((v, i, a) => a.indexOf(v) === i)
        .filter((i) => w >= 480 || i % Math.max(1, Math.round((n - 1) / 2)) === 0 || i === n - 1)

    const pick = (clientX) => {
        const r = box.current.getBoundingClientRect()
        const i = Math.round(((clientX - r.left - L) / iw) * (n - 1))
        setAt(Math.min(n - 1, Math.max(0, i)))
    }
    const key = (e) => {
        if (e.key === 'ArrowRight') { e.preventDefault(); setAt((i) => Math.min(n - 1, (i ?? n - 1) + 1)) }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); setAt((i) => Math.max(0, (i ?? n - 1) - 1)) }
        else if (e.key === 'Home') { e.preventDefault(); setAt(0) }
        else if (e.key === 'End') { e.preventDefault(); setAt(n - 1) }
        else if (e.key === 'Escape') setAt(null)
    }
    const total = (k) => series.reduce((s, p) => s + p[k], 0)
    const p = at == null ? null : series[at]
    const tipLeft = p ? Math.min(Math.max(x(at) - 80, 0), w - 160) : 0

    return (
        <div
            className="ap-chart"
            ref={box}
            tabIndex={0}
            role="group"
            aria-roledescription="chart"
            aria-label={`${label}: ${total('cur')} this period against ${total('prev')} the period before. Use the left and right arrows to read each ${hourly ? 'hour' : 'day'}.`}
            onPointerMove={(e) => pick(e.clientX)}
            onPointerDown={(e) => pick(e.clientX)}
            onPointerLeave={(e) => { if (e.pointerType === 'mouse') setAt(null) }}
            onKeyDown={key}
            onFocus={() => setAt((i) => i ?? n - 1)}
            onBlur={() => setAt(null)}
        >
            <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
                {ticks.map((t) => (
                    <g key={t}>
                        <line x1={L} x2={w - R} y1={y(t)} y2={y(t)} className="ap-chart__grid" />
                        <text x={L - 8} y={y(t) + 4} textAnchor="end" className="ap-chart__axis">{Math.round(t)}</text>
                    </g>
                ))}
                {labels.map((i) => (
                    <text key={i} x={x(i)} y={h - 5} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'} className="ap-chart__axis">
                        {fmt.format(new Date(series[i].at))}
                    </text>
                ))}
                <path d={path('prev')} className="ap-chart__prev" />
                <path d={path('cur')} className="ap-chart__cur" />
                {p ? (
                    <g>
                        <line x1={x(at)} x2={x(at)} y1={T} y2={T + ih} className="ap-chart__cross" />
                        <circle cx={x(at)} cy={y(p.prev)} r="3.5" className="ap-chart__dot-prev" />
                        <circle cx={x(at)} cy={y(p.cur)} r="4" className="ap-chart__dot" />
                    </g>
                ) : (
                    <circle cx={x(n - 1)} cy={y(series[n - 1].cur)} r="3.5" className="ap-chart__dot" />
                )}
            </svg>
            <div className={`ap-chart__tip${p ? ' is-on' : ''}`} style={{ left: tipLeft }} aria-live="polite">
                {p && (
                    <>
                        <span className="ap-chart__tip-when">{long.format(new Date(p.at))}</span>
                        <span className="ap-chart__tip-row"><i className="ap-key ap-key--cur" aria-hidden="true" />This period<b>{p.cur}</b></span>
                        <span className="ap-chart__tip-row"><i className="ap-key ap-key--prev" aria-hidden="true" />Before<b>{p.prev}</b></span>
                    </>
                )}
            </div>
        </div>
    )
}

export default PulseChart
