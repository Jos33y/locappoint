import { Link } from 'react-router-dom'
import AppHeader from '../../../components/common/AppHeader'
import AppFooter from '../../../components/common/Appfooter'
import { GUIDES } from '../../../content/guides'
import { GUIDES_HOME } from '../../../content/site'
import usePageHead from '../blog/usePageHead'
import { Cover } from '../blog/PostParts'
import Cta from '../home/Cta'
import '../home/home-page.css'
import '../blog/blog.css'

// content2: every guide, businesses first, then clients, each with its world and how long it takes.
const GuidesIndex = () => {
    usePageHead(`${GUIDES_HOME.seoTitle} | LocAppoint`, GUIDES_HOME.description)
    return (
        <div className="lc-home lc-blog">
            <AppHeader />
            <main className="lc-blog__main">
                <div className="lc-home__wrap lc-blog__wrap">
                    <header className="lc-blog__head">
                        <h1 className="lc-blog__title">{GUIDES_HOME.title}</h1>
                        <p className="lc-blog__lede">{GUIDES_HOME.lede}</p>
                    </header>
                    {GUIDES_HOME.groups.map((group) => (
                        <section key={group.audience} className="lc-blog__group" aria-labelledby={`g-${group.audience}`}>
                            <h2 id={`g-${group.audience}`} className="lc-blog__group-title">{group.title}</h2>
                            <p className="lc-blog__group-lede">{group.lede}</p>
                            <ol className="lc-blog__list">
                                {GUIDES.filter((g) => g.audience === group.audience).map((g) => (
                                    <li key={g.slug} className="lc-blog__item">
                                        <Link to={g.path} className="lc-blog__card">
                                            <Cover world={g.world} kind="tile" />
                                            <div className="lc-blog__card-words">
                                                <h3 className="lc-blog__card-title">{g.title}</h3>
                                                <p className="lc-blog__card-text">{g.description}</p>
                                                <p className="lc-blog__card-meta">{g.steps.length} steps<span aria-hidden="true"> · </span>About {g.time}</p>
                                            </div>
                                        </Link>
                                    </li>
                                ))}
                            </ol>
                        </section>
                    ))}
                    <p className="lc-blog__after">Looking for a short answer? See <Link to="/help">Help</Link>.</p>
                </div>
                <Cta />
            </main>
            <AppFooter />
        </div>
    )
}

export default GuidesIndex
