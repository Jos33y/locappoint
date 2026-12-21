import { Link, useNavigate } from 'react-router-dom'
import AppHeader from '../../../components/common/AppHeader'
import AppFooter from '../../../components/common/Appfooter'
import { AUTHOR, ORIGIN } from '../../../content/site'
import { longDate } from '../../../content/markdown'
import usePageHead from './usePageHead'
import { Answer, Contents, Cover, copyMessage } from './PostParts'
import Cta from '../home/Cta'
import '../home/home-page.css'
import './blog.css'

// content2: one long page from its Markdown file, the same for a blog post, a guide, Help and About.
// The server sends the same HTML with the page for crawlers, so what search engines and AI tools
// read is what people read.
//   crumb  where it sits: { label, to }
//   byline what goes under the lede, after the date
//   author the author box at the end (blog posts)
//   more   related pages: { title, items: [{ title, to }] }
//   renderBody  content3: draws the text itself (a guide's step rail), given the link handler
//   wide   content3: the text takes the full width, with no list of sections beside it
const Article = ({ doc, crumb, byline = [], author = false, more = null, cta = true, renderBody = null, wide = false }) => {
    const navigate = useNavigate()
    usePageHead(`${doc.seoTitle} | LocAppoint`, doc.description)

    // Links to our own pages inside the text stay in the app instead of reloading it; Copy copies.
    const onBodyClick = (e) => {
        const copy = e.target.closest('[data-copy]')
        if (copy) { copyMessage(copy); return }
        const a = e.target.closest('a')
        if (!a || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank') return
        const href = a.getAttribute('href') || ''
        if (href.startsWith(ORIGIN) && !href.endsWith('.md')) {
            e.preventDefault()
            navigate(href.slice(ORIGIN.length) || '/')
        }
    }

    return (
        <div className="lc-home lc-blog">
            <AppHeader />
            <main className="lc-blog__main">
                <article className="lc-home__wrap lc-post">
                    {crumb && (
                        <nav className="lc-post__crumbs" aria-label="Breadcrumb">
                            <Link to={crumb.to}>{crumb.label}</Link>
                        </nav>
                    )}
                    <Cover world={doc.world} />
                    <header className="lc-post__head">
                        <h1 className="lc-post__title">{doc.title}</h1>
                        <p className="lc-post__lede">{doc.lede}</p>
                        <p className="lc-post__byline">
                            {[...byline, <span key="checked">Checked <time dateTime={doc.checked}>{longDate(doc.checked)}</time></span>]
                                .flatMap((part, i) => (i ? [<span key={`dot${i}`} aria-hidden="true"> · </span>, part] : [part]))}
                        </p>
                    </header>
                    <Answer figures={doc.figures} />

                    <div className={`lc-post__grid${wide ? ' lc-post__grid--wide' : ''}`}>
                        {!wide && doc.toc.length > 1 && <Contents toc={doc.toc} />}
                        {/* Our own Markdown, escaped by content/markdown.js before it becomes HTML. */}
                        {renderBody ? <div className="lc-post__main">{renderBody(onBodyClick)}</div> : <div className="lc-post__body" onClick={onBodyClick} dangerouslySetInnerHTML={{ __html: doc.html }} />}
                    </div>

                    {(author || more?.items.length > 0) && (
                        <footer className="lc-post__foot">
                            {author && (
                                <section className="lc-post__author-box" aria-label="About the author">
                                    <p className="lc-post__author-name">{AUTHOR.name}</p>
                                    <p className="lc-post__author-role">{AUTHOR.role}</p>
                                    <p className="lc-post__author-bio">{AUTHOR.bio}</p>
                                    <p className="lc-post__dates">First published {longDate(doc.published)}. Figures checked {longDate(doc.checked)}.</p>
                                </section>
                            )}
                            {more?.items.length > 0 && (
                                <section className="lc-post__more" aria-labelledby="more-title">
                                    <h2 id="more-title" className="lc-post__more-title">{more.title}</h2>
                                    <ul>
                                        {more.items.map((m) => <li key={m.to}><Link to={m.to}>{m.title}</Link></li>)}
                                    </ul>
                                </section>
                            )}
                        </footer>
                    )}
                </article>
                {cta && <Cta />}
            </main>
            <AppFooter />
        </div>
    )
}

export default Article
