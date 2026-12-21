import CityPattern from '../../../components/brand/CityPattern'
import PinMark from '../../../components/common/PinMark'
import { postBySlug } from '../../../content/blog'
import { guideBySlug } from '../../../content/guides'
import { ABOUT, HELP } from '../../../content/pages'
import './og-card.css'

// content1b, content2: a page's link preview, 1200 by 630, the card WhatsApp, Google and X show when
// the link is shared. Not a route in the app: scripts/blog-og.mjs opens it in the test harness and
// saves the picture next to the page (public/blog/og, public/guides/og, public/og). Run it again
// when a title or its figures change.
const find = (kind, slug) => {
    if (kind === 'blog') return { doc: postBySlug(slug), label: 'Blog' }
    if (kind === 'guides') {
        const g = guideBySlug(slug)
        return g && {
            doc: g,
            label: g.audience === 'client' ? 'Guide for clients' : 'Guide for businesses',
            facts: [{ value: `${g.steps.length} steps`, label: 'with the real screens' }, { value: `About ${g.time}`, label: 'start to finish' }],
        }
    }
    const doc = { help: HELP, about: ABOUT }[slug]
    return doc && { doc, label: doc.title === 'Help' ? 'Help' : 'About', text: doc.lede }
}

const OgCard = ({ kind, slug }) => {
    const found = find(kind, slug)
    if (!found?.doc) return null
    const { doc, label, facts, text } = found
    const rows = facts || doc.figures.slice(0, 2)
    return (
        <div className="lc-og">
            <div className="lc-og__world" aria-hidden="true"><CityPattern world={doc.world} centred size={84} /></div>
            <div className="lc-og__words">
                <p className="lc-og__brand"><PinMark className="lc-og__mark" /><span>LocAppoint</span><span className="lc-og__sep">{label}</span></p>
                <h1 className="lc-og__title">{doc.title}</h1>
                {text && !rows.length ? <p className="lc-og__text">{text}</p> : (
                    <dl className="lc-og__figures">
                        {rows.map((f) => (
                            <div key={f.value}>
                                <dt>{f.value}</dt>
                                <dd>{f.label}</dd>
                            </div>
                        ))}
                    </dl>
                )}
            </div>
        </div>
    )
}

export default OgCard
