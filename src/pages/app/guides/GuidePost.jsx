import { useMemo } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { GUIDES, guideBySlug } from '../../../content/guides'
import { guidePartsOf } from '../../../content/markdown'
import Article from '../blog/Article'
import StepRail from '../learn/StepRail'
import '../learn/learn.css'

// content2, content3: one guide. The short answer, then the steps down a numbered line beside the real
// screen, then what is left; the other guides for the same people follow it.
const GuidePost = () => {
    const { slug } = useParams()
    const guide = guideBySlug(slug)
    const parts = useMemo(() => (guide ? guidePartsOf(guide.body) : null), [guide])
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
            wide
            renderBody={(onClick) => (
                <>
                    <div className="lc-post__body" onClick={onClick} dangerouslySetInnerHTML={{ __html: parts.before }} />
                    {parts.steps.length > 0 && (
                        <section className="lc-guide-steps" aria-labelledby="steps">
                            <h2 id="steps" className="lc-guide-steps__title">Steps</h2>
                            <StepRail steps={parts.steps} onClick={onClick} />
                        </section>
                    )}
                    <div className="lc-post__body" onClick={onClick} dangerouslySetInnerHTML={{ __html: parts.after }} />
                </>
            )}
        />
    )
}

export default GuidePost
