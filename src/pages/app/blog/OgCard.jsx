import CityPattern from '../../../components/brand/CityPattern'
import PinMark from '../../../components/common/PinMark'
import { postBySlug } from '../../../content/blog'
import './og-card.css'

// content1b: a post's link preview, 1200 by 630, the card WhatsApp, Google and X show when the link is
// shared. Not a route in the app: scripts/blog-og.mjs opens it in the test harness and saves the picture
// to public/blog/og/<slug>.png. Run it again when a post's title or figures change.
const OgCard = ({ slug }) => {
    const post = postBySlug(slug)
    if (!post) return null
    return (
    <div className="lc-og">
        <div className="lc-og__world" aria-hidden="true"><CityPattern world={post.world} centred size={84} /></div>
        <div className="lc-og__words">
            <p className="lc-og__brand"><PinMark className="lc-og__mark" /><span>LocAppoint</span><span className="lc-og__sep">Blog</span></p>
            <h1 className="lc-og__title">{post.title}</h1>
            <dl className="lc-og__figures">
                {post.figures.slice(0, 2).map((f) => (
                    <div key={f.value}>
                        <dt>{f.value}</dt>
                        <dd>{f.label}</dd>
                    </div>
                ))}
            </dl>
        </div>
    </div>
    )
}

export default OgCard
