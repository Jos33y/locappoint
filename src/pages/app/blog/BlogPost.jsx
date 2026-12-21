import { Navigate, useParams } from 'react-router-dom'
import { POSTS, postBySlug } from '../../../content/blog'
import { AUTHOR } from '../../../content/site'
import Article from './Article'

// content1: one post, signed by its author, with three more posts at the end.
const BlogPost = () => {
    const { slug } = useParams()
    const post = postBySlug(slug)
    if (!post) return <Navigate to="/blog" replace />
    // content4: the posts on the same subject first, as the post names them, then the newest.
    const named = post.related.map((s) => POSTS.find((p) => p.slug === s)).filter(Boolean)
    const more = [...named, ...POSTS.filter((p) => p.slug !== post.slug && !named.includes(p))].slice(0, 3).map((p) => ({ title: p.title, to: p.path }))
    return (
        <Article
            key={post.slug}
            doc={post}
            crumb={{ label: 'Blog', to: '/blog' }}
            byline={[<span key="a" className="lc-post__author">{AUTHOR.name}</span>, <span key="m">{post.minutes} min read</span>]}
            author
            more={{ title: 'More from the blog', items: more }}
        />
    )
}

export default BlogPost
