import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import AppHeader from '../../../components/common/AppHeader'
import AppFooter from '../../../components/common/Appfooter'
import { POSTS, postBySlug } from '../../../content/blog'
import { AUTHOR, ORIGIN, postPath } from '../../../content/site'
import { longDate } from '../../../content/markdown'
import usePageHead from './usePageHead'
import { Answer, Contents, Cover, copyMessage } from './PostParts'
import Cta from '../home/Cta'
import '../home/home-page.css'
import './blog.css'

// content1: one post. The words come from its Markdown file; the server sends the same HTML with the
// page for crawlers, so what search engines and AI tools read is what people read.
const BlogPost = () => {
    const { slug } = useParams()
    const navigate = useNavigate()
    const post = postBySlug(slug)
    usePageHead(post ? `${post.seoTitle} | LocAppoint` : null, post?.description)
    if (!post) return <Navigate to="/blog" replace />
    const more = POSTS.filter((p) => p.slug !== post.slug).slice(0, 3)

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
                    <nav className="lc-post__crumbs" aria-label="Breadcrumb">
                        <Link to="/blog">Blog</Link>
                    </nav>
                    <Cover world={post.world} />
                    <header className="lc-post__head">
                        <h1 className="lc-post__title">{post.title}</h1>
                        <p className="lc-post__lede">{post.lede}</p>
                        <p className="lc-post__byline">
                            <span className="lc-post__author">{AUTHOR.name}</span>
                            <span aria-hidden="true"> · </span>
                            <span>Checked <time dateTime={post.checked}>{longDate(post.checked)}</time></span>
                            <span aria-hidden="true"> · </span>
                            <span>{post.minutes} min read</span>
                        </p>
                    </header>
                    <Answer figures={post.figures} />

                    <div className="lc-post__grid">
                        <Contents toc={post.toc} />
                        {/* Our own Markdown, escaped by content/markdown.js before it becomes HTML. */}
                        <div className="lc-post__body" onClick={onBodyClick} dangerouslySetInnerHTML={{ __html: post.html }} />
                    </div>

                    <footer className="lc-post__foot">
                        <section className="lc-post__author-box" aria-label="About the author">
                            <p className="lc-post__author-name">{AUTHOR.name}</p>
                            <p className="lc-post__author-role">{AUTHOR.role}</p>
                            <p className="lc-post__author-bio">{AUTHOR.bio}</p>
                            <p className="lc-post__dates">First published {longDate(post.published)}. Figures checked {longDate(post.checked)}.</p>
                        </section>

                        {more.length > 0 && (
                            <section className="lc-post__more" aria-labelledby="more-title">
                                <h2 id="more-title" className="lc-post__more-title">More from the blog</h2>
                                <ul>
                                    {more.map((p) => <li key={p.slug}><Link to={postPath(p.slug)}>{p.title}</Link></li>)}
                                </ul>
                            </section>
                        )}
                    </footer>
                </article>
                <Cta />
            </main>
            <AppFooter />
        </div>
    )
}

export default BlogPost
