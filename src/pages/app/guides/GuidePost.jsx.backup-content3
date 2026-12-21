import { Navigate, useParams } from 'react-router-dom'
import { GUIDES, guideBySlug } from '../../../content/guides'
import Article from '../blog/Article'

// content2: one guide. Its steps are numbered in the text; the others for the same people follow it.
const GuidePost = () => {
    const { slug } = useParams()
    const guide = guideBySlug(slug)
    if (!guide) return <Navigate to="/guides" replace />
    const same = GUIDES.filter((g) => g.audience === guide.audience && g.slug !== guide.slug)
    return (
        <Article
            key={guide.slug}
            doc={guide}
            crumb={{ label: guide.audience === 'client' ? 'Guides for clients' : 'Guides for businesses', to: '/guides' }}
            byline={[<span key="s">{guide.steps.length} steps</span>, <span key="t">About {guide.time}</span>]}
            more={{ title: guide.audience === 'client' ? 'More guides for clients' : 'More guides for businesses', items: same.map((g) => ({ title: g.title, to: g.path })) }}
            cta={guide.audience !== 'client'}
        />
    )
}

export default GuidePost
