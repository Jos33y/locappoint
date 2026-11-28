import { useLayoutEffect, useRef } from 'react'
import { useEdgeFade } from './useEdgeFade'

export const Segmented = ({ options, value, onChange, label }) => {
    const refs = useRef([])
    const box = useRef(null)
    const index = options.findIndex((o) => o.value === value)
    useEdgeFade(box, [options.length])
    // When the options scroll sideways, the picked one is brought into view (clean2 V2).
    useLayoutEffect(() => {
        const el = box.current
        const picked = refs.current[index]
        if (!el || !picked || el.scrollWidth <= el.clientWidth) return
        const b = el.getBoundingClientRect()
        const a = picked.getBoundingClientRect()
        if (a.left < b.left || a.right > b.right) el.scrollLeft += (a.left + a.width / 2) - (b.left + b.width / 2)
    }, [index])

    const onKeyDown = (event) => {
        if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
        event.preventDefault()
        const next = (index + (event.key === 'ArrowRight' ? 1 : -1) + options.length) % options.length
        onChange(options[next].value)
        refs.current[next]?.focus()
    }

    return (
        <div ref={box} className="ui-seg" role="radiogroup" aria-label={label} onKeyDown={onKeyDown}>
            {options.map((option, i) => (
                <button
                    key={option.value}
                    ref={(el) => { refs.current[i] = el }}
                    type="button"
                    role="radio"
                    aria-checked={option.value === value}
                    tabIndex={option.value === value ? 0 : -1}
                    className={`ui-seg__btn${option.value === value ? ' is-selected' : ''}`}
                    onClick={() => onChange(option.value)}
                >
                    {option.label}
                </button>
            ))}
        </div>
    )
}
