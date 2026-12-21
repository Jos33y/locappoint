import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import AppHeader from '../../../components/common/AppHeader'
import AppFooter from '../../../components/common/Appfooter'
import { GUIDES } from '../../../content/guides'
import { GUIDES_HOME } from '../../../content/site'
import { HELP } from '../../../content/pages'
import usePageHead from '../blog/usePageHead'
import { Ring } from '../home/Drawings'
import Cta from '../home/Cta'
import LearnHero from '../learn/LearnHero'
import { GuideCard } from '../learn/LearnSection'
import '../home/home-page.css'
import '../home/Sides.css'
import '../learn/learn.css'

// The client's half of the paper card, as on the front page: a column of times, one picked.
const Slots = () => (
    <svg className="lc-sides__art" viewBox="0 0 72 72" aria-hidden="true">
        <rect x="8" y="10" width="56" height="12" rx="4" className="lc-sides__slot" />
        <rect x="8" y="30" width="56" height="12" rx="4" className="lc-sides__slot is-picked" />
        <rect x="8" y="50" width="56" height="12" rx="4" className="lc-sides__slot" />
        <circle cx="56" cy="36" r="3" className="lc-sides__dot" />
    </svg>
)

// content3: the guides in the front page's language. The paper card holds both sides, each guide a
// line; under it each side's guides as drawn cards.
const GuidesIndex = () => {
    usePageHead(`${GUIDES_HOME.seoTitle} | LocAppoint`, GUIDES_HOME.description)
    const of = (audience) => GUIDES.filter((g) => g.audience === audience)
    const half = (group, art) => (
        <div className={`lc-sides__half is-${group.audience === 'client' ? 'client' : 'business'}`}>
            {art}
            <h2 className="lc-sides__title">{group.title}</h2>
            <ul className="lc-learn-index">
                {of(group.audience).map((g) => (
                    <li key={g.slug}><Link to={g.path}>{g.title}<span>{g.steps.length} steps</span></Link></li>
                ))}
            </ul>
        </div>
    )
    const clients = GUIDES_HOME.groups.find((g) => g.audience === 'client')
    const businesses = GUIDES_HOME.groups.find((g) => g.audience === 'business')
    return (
        <div className="lc-home lc-learn">
            <AppHeader />
            <main>
                <LearnHero id="lc-guides-title" title="Step by step." accent="With the real screens." lede={GUIDES_HOME.lede} art={<span className="lc-phone lc-learn-hero__phone"><img src="/guides/shots/setup-welcome.webp" alt="" width="390" height="700" /></span>} />
                <section className="lc-home-section lc-learn-first" aria-label="Every guide">
                    <div className="lc-home__wrap">
                        <div className="lc-sides">
                            {half(clients, <Slots />)}
                            <span className="lc-sides__tear" aria-hidden="true" />
                            {half(businesses, <Ring size={72} className="lc-sides__art lc-sides__ring" />)}
                        </div>
                    </div>
                </section>
                {[businesses, clients].map((group) => (
                    <section key={group.audience} id={group.audience} className="lc-home-section lc-learn-group" aria-labelledby={`lc-g-${group.audience}`}>
                        <div className="lc-home__wrap">
                            <header className="lc-learn-group__head">
                                <h2 id={`lc-g-${group.audience}`}>{group.title}</h2>
                                <p>{group.lede}</p>
                            </header>
                            <ul className={`lc-learn-grid${of(group.audience).length === 5 ? ' lc-learn-grid--five' : ''}`}>
                                {of(group.audience).map((g) => <GuideCard key={g.slug} guide={g} />)}
                            </ul>
                        </div>
                    </section>
                ))}
                <section className="lc-home-section" aria-label="More help">
                    <div className="lc-home__wrap">
                        <Link to="/help" className="lc-learn-strip">
                            <span><b>Looking for a short answer?</b> Help has {HELP.faq.length} of them, and a person when you need one.</span>
                            <ArrowRight size={18} strokeWidth={2} aria-hidden="true" />
                        </Link>
                    </div>
                </section>
                <Cta />
            </main>
            <AppFooter />
        </div>
    )
}

export default GuidesIndex
