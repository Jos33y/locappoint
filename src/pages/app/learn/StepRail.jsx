import { useEffect, useRef, useState } from 'react'

// content3: a guide's steps down a numbered line. On a laptop the real screen sits in a phone beside
// the words and changes as each step comes into view; on a phone each step shows its screen under it.
// The words are our own Markdown, escaped by content/markdown.js before they become HTML.
const StepRail = ({ steps, onClick }) => {
    const firstShot = steps.find((s) => s.image) || null
    const [active, setActive] = useState(0)
    const refs = useRef([])

    useEffect(() => {
        if (typeof IntersectionObserver === 'undefined') return undefined
        const seen = new IntersectionObserver((entries) => {
            const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
            if (hit) setActive(Number(hit.target.dataset.step))
        }, { rootMargin: '-35% 0px -55% 0px' })
        refs.current.forEach((el) => el && seen.observe(el))
        return () => seen.disconnect()
    }, [steps])

    // The screen for the step in view: its own, or the last one before it.
    const shotFor = (i) => {
        for (let n = i; n >= 0; n -= 1) if (steps[n]?.image) return steps[n]
        return firstShot
    }
    const shot = shotFor(active)

    return (
        <div className="lc-rail">
            <ol className="lc-rail__steps">
                {steps.map((s, i) => (
                    <li key={s.id} id={s.id} ref={(el) => { refs.current[i] = el }} data-step={i} className={`lc-rail__step${i === active ? ' is-active' : ''}`}>
                        <span className="lc-rail__num" aria-hidden="true">{i + 1}</span>
                        <div className="lc-rail__words">
                            <h3 className="lc-rail__name"><span className="sr-only">Step {i + 1}: </span>{s.name}</h3>
                            <div className="lc-post__body lc-rail__text" onClick={onClick} dangerouslySetInnerHTML={{ __html: s.html }} />
                            {s.image && (
                                <figure className="lc-rail__inline">
                                    <span className="lc-phone"><img src={s.image} alt={s.alt} width="390" height="700" loading="lazy" decoding="async" /></span>
                                    <figcaption>{s.alt}</figcaption>
                                </figure>
                            )}
                        </div>
                    </li>
                ))}
            </ol>
            {shot && (
                <figure className="lc-rail__stage" aria-hidden="true">
                    <span className="lc-phone lc-phone--stage">
                        {steps.filter((s) => s.image).map((s) => (
                            <img key={s.image + s.id} src={s.image} alt="" width="390" height="700" loading="lazy" decoding="async" className={s === shot ? 'is-shown' : ''} />
                        ))}
                    </span>
                    <figcaption>{shot.alt}</figcaption>
                </figure>
            )}
        </div>
    )
}

export default StepRail
