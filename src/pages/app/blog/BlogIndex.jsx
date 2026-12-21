import { Link } from 'react-router-dom'
import AppHeader from '../../../components/common/AppHeader'
import AppFooter from '../../../components/common/Appfooter'
import { POSTS } from '../../../content/blog'
import { BLOG, postPath } from '../../../content/site'
import { longDate } from '../../../content/markdown'
import usePageHead from './usePageHead'
import { Cover } from './PostParts'
import Cta from '../home/Cta'
import '../home/home-page.css'
import './blog.css'

// content1: every post, one row each, the answer in its lede.
const BlogIndex = () => {
    usePageHead(BLOG.seoTitle, BLOG.description)
    return (
        <div className="lc-home lc-blog">
            <AppHeader />
            <main className="lc-blog__main">
                <div className="lc-home__wrap lc-blog__wrap">
                    <header className="lc-blog__head">
                        <h1 className="lc-blog__title">{BLOG.title}</h1>
                        <p className="lc-blog__lede">{BLOG.lede}</p>
                    </header>
                    <ol className="lc-blog__list">
                        {POSTS.map((p) => (
                            <li key={p.slug} className="lc-blog__item">
                                <Link to={postPath(p.slug)} className="lc-blog__card">
                                    <Cover world={p.world} kind="tile" />
                                    <div className="lc-blog__card-words">
                                        <h2 className="lc-blog__card-title">{p.title}</h2>
                                        <p className="lc-blog__card-text">{p.description}</p>
                                        <p className="lc-blog__card-meta">Checked {longDate(p.checked)}<span aria-hidden="true"> · </span>{p.minutes} min read</p>
                                    </div>
                                </Link>
                            </li>
                        ))}
                    </ol>
                </div>
                <Cta />
            </main>
            <AppFooter />
        </div>
    )
}

export default BlogIndex
