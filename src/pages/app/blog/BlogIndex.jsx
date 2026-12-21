import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import AppHeader from '../../../components/common/AppHeader'
import AppFooter from '../../../components/common/Appfooter'
import { POSTS } from '../../../content/blog'
import { BLOG } from '../../../content/site'
import { longDate } from '../../../content/markdown'
import usePageHead from './usePageHead'
import CityPattern from '../../../components/brand/CityPattern'
import Cta from '../home/Cta'
import LearnHero from '../learn/LearnHero'
import '../home/home-page.css'
import '../home/Features.css'
import '../learn/learn.css'
import './blog.css'

// content3: the newest post large, with its world and its figures; the others as cards under it.
const BlogIndex = () => {
    usePageHead(BLOG.seoTitle, BLOG.description)
    const [lead, ...rest] = POSTS
    return (
        <div className="lc-home lc-learn">
            <AppHeader />
            <main>
                <LearnHero id="lc-blog-title" title="Prices, no-shows" accent="and getting clients." lede={BLOG.lede} art={lead && <img className="lc-learn-hero__poster" src={lead.image} alt="" width="1200" height="630" />} />
                <section className="lc-home-section lc-learn-first" aria-label="Posts">
                    <div className="lc-home__wrap">
                        {lead && (
                            <article className="lc-blog-lead">
                                <Link to={lead.path} className="lc-blog-lead__link">
                                    <span className="lc-blog-lead__world" aria-hidden="true"><CityPattern world={lead.world} centred size={64} /></span>
                                    <span className="lc-blog-lead__words">
                                        <span className="lc-learn-card__meta">Checked {longDate(lead.checked)}<span aria-hidden="true"> · </span>{lead.minutes} min read</span>
                                        <h2 className="lc-blog-lead__title">{lead.title}</h2>
                                        <span className="lc-blog-lead__text">{lead.description}</span>
                                        {lead.figures.length > 0 && (
                                            <span className="lc-blog-lead__figures">
                                                {lead.figures.map((f) => <span key={f.value}><b>{f.value}</b>{f.label}</span>)}
                                            </span>
                                        )}
                                        <span className="lc-blog-lead__go">Read it<ArrowRight size={18} strokeWidth={2} aria-hidden="true" /></span>
                                    </span>
                                </Link>
                            </article>
                        )}
                        <ul className="lc-learn-grid lc-learn-grid--posts">
                            {rest.map((p) => (
                                <li key={p.slug} className="lc-feat__card lc-learn-card">
                                    <Link to={p.path} className="lc-learn-card__link">
                                        <span className="lc-learn-card__world" aria-hidden="true"><CityPattern world={p.world} centred size={44} /></span>
                                        <span className="lc-learn-card__meta">Checked {longDate(p.checked)}<span aria-hidden="true"> · </span>{p.minutes} min read</span>
                                        <h3 className="lc-learn-card__title">{p.title}</h3>
                                        <p className="lc-learn-card__text">{p.description}</p>
                                        {p.figures[0] && <p className="lc-learn-card__figure"><b>{p.figures[0].value}</b> {p.figures[0].label}</p>}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>
                </section>
                <Cta />
            </main>
            <AppFooter />
        </div>
    )
}

export default BlogIndex
