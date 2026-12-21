import { useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import CityPattern from '../../../components/brand/CityPattern'

// content1b: the pieces around a post's text.

// The post's world as a band across the top of the page, and as the square on each card in the list.
export const Cover = ({ world, kind = 'band' }) => (
    <div className={`lc-post-cover lc-post-cover--${kind}`} aria-hidden="true">
        <CityPattern world={world} centred size={kind === 'band' ? 56 : 48} />
    </div>
)

// The answer in figures, before the reading starts.
export const Answer = ({ figures }) => (figures.length ? (
    <section className="lc-post-answer" aria-label="The answer in figures">
        <dl className="lc-post-answer__list">
            {figures.map((f) => (
                <div key={f.value + f.label} className="lc-post-answer__item">
                    <dt className="lc-post-answer__value">{f.value}</dt>
                    <dd className="lc-post-answer__label">{f.label}</dd>
                </div>
            ))}
        </dl>
    </section>
) : null)

const WIDE = '(min-width: 1000px)'
const isWide = () => typeof window !== 'undefined' && window.matchMedia?.(WIDE).matches

// The sections: always open beside the text on a laptop, one line to open on a phone.
export const Contents = ({ toc }) => {
    const [wide, setWide] = useState(isWide)
    useEffect(() => {
        const mq = window.matchMedia?.(WIDE)
        if (!mq) return undefined
        const on = () => setWide(mq.matches)
        mq.addEventListener('change', on)
        return () => mq.removeEventListener('change', on)
    }, [])
    const list = <ol>{toc.map((t) => <li key={t.id}><a href={`#${t.id}`}>{t.label}</a></li>)}</ol>
    if (wide) {
        return (
            <nav className="lc-post__toc" aria-label="On this page">
                <p className="lc-post__toc-title">On this page</p>
                {list}
            </nav>
        )
    }
    return (
        <details className="lc-post__toc lc-post__toc--fold">
            <summary className="lc-post__toc-title">On this page<span className="lc-post__toc-count">{toc.length} sections<ChevronDown size={16} aria-hidden="true" /></span></summary>
            <nav aria-label="On this page">{list}</nav>
        </details>
    )
}

// A tap on Copy puts the message on the clipboard and says so for two seconds.
export const copyMessage = async (button) => {
    const text = button.closest('.lc-msg')?.querySelector('blockquote')?.innerText?.trim()
    if (!text) return
    try {
        await navigator.clipboard.writeText(text)
        button.textContent = 'Copied'
    } catch {
        button.textContent = 'Select and copy'
    }
    setTimeout(() => { button.textContent = 'Copy' }, 2000)
}
