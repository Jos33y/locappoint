import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import Head from '../home/Head'
import { FeatureArt } from '../home/FeatureArt'
import { Cover } from '../blog/PostParts'
import { POSTS } from '../../../content/blog'
import { GUIDES } from '../../../content/guides'
import LearnArt from './LearnArt'
import '../home/Features.css'
import '../blog/blog.css'
import './learn.css'

// content3: the way into Guides, Help and the blog from the front page, and into the business guides
// from For business. Drawn cards, as everywhere else on these pages.

const DOORS = [
    { key: 'guides', to: '/guides', title: 'Guides', text: 'Step by step, with the real screens: set up your page, take bookings, book and pay.' },
    { key: 'help', to: '/help', title: 'Help', text: 'Short answers on booking, changing, refunds and getting paid, and a person when you need one.' },
    { key: 'blog', to: '/blog', title: 'Blog', text: 'Prices, no-shows and getting clients, in euro and naira, every figure dated and sourced.' },
]

// The art each business guide is drawn with: the same drawings as its feature on For business.
const GUIDE_ART = {
    'set-up-your-booking-page': 'gallery',
    'services-and-prices': 'extras',
    'hours-and-closed-days': 'calendar',
    'share-your-booking-link': 'poster',
    'confirm-move-cancel': 'ring',
    'get-paid-with-paystack': 'pay',
    'calls-and-chat': 'calls',
    'turn-on-notifications': 'app',
    'book-a-service': 'search',
    'move-or-cancel': 'rebook',
    'pay-and-receipts': 'pay',
    'join-a-call': 'calls',
    'report-a-problem': 'badges',
}
export const guideArt = (slug) => GUIDE_ART[slug] || 'reminders'

export const GuideCard = ({ guide, as: Tag = 'li' }) => (
    <Tag className="lc-feat__card lc-learn-card">
        <Link to={guide.path} className="lc-learn-card__link">
            <span className="lc-feat__well"><FeatureArt name={guideArt(guide.slug)} /></span>
            <span className="lc-learn-card__meta">{guide.steps.length} steps<span aria-hidden="true"> · </span>About {guide.time}</span>
            <h3 className="lc-learn-card__title">{guide.title}</h3>
            <p className="lc-learn-card__text">{guide.description}</p>
        </Link>
    </Tag>
)

const LearnSection = ({ audience = null }) => {
    if (audience === 'business') {
        const list = GUIDES.filter((g) => g.audience === 'business').slice(0, 4)
        return (
            <section className="lc-home-section" aria-labelledby="lc-learn-biz">
                <div className="lc-home__wrap">
                    <Head id="lc-learn-biz" title="See it before you start" lede="Every step of running your day on LocAppoint, with the real screens. A few minutes each." />
                    <ul className="lc-learn-grid">
                        {list.map((g) => <GuideCard key={g.slug} guide={g} />)}
                    </ul>
                    <Link to="/guides" className="lc-learn-more">All guides for businesses<ArrowRight size={18} strokeWidth={2} aria-hidden="true" /></Link>
                </div>
            </section>
        )
    }
    const latest = POSTS.slice(0, 2)
    return (
        <section className="lc-home-section" aria-labelledby="lc-learn-title">
            <div className="lc-home__wrap">
                <Head id="lc-learn-title" title="Learn how it works" lede="For the person booking and the business taking the booking. Written by us, checked every quarter." />
                <ul className="lc-learn-doors">
                    {DOORS.map((d) => (
                        <li key={d.key} className="lc-feat__card lc-learn-card">
                            <Link to={d.to} className="lc-learn-card__link">
                                <span className="lc-feat__well"><LearnArt name={d.key} /></span>
                                <h3 className="lc-learn-card__title">{d.title}<ArrowRight size={18} strokeWidth={2} aria-hidden="true" /></h3>
                                <p className="lc-learn-card__text">{d.text}</p>
                            </Link>
                        </li>
                    ))}
                </ul>
                <div className="lc-learn-latest">
                    <p className="lc-learn-latest__label">New on the blog</p>
                    <ul>
                        {latest.map((p) => (
                            <li key={p.slug}>
                                <Link to={p.path} className="lc-learn-latest__row">
                                    <Cover world={p.world} kind="tile" />
                                    <span>
                                        <b>{p.title}</b>
                                        <span>{p.minutes} min read</span>
                                    </span>
                                    <ArrowRight size={18} strokeWidth={2} aria-hidden="true" />
                                </Link>
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
        </section>
    )
}

export default LearnSection
