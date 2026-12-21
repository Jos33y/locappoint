import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Mail, MessageSquare, Search } from 'lucide-react'
import AppHeader from '../../../components/common/AppHeader'
import AppFooter from '../../../components/common/Appfooter'
import { HELP } from '../../../content/pages'
import { GUIDES } from '../../../content/guides'
import { ORIGIN } from '../../../content/site'
import { helpGroupsOf } from '../../../content/markdown'
import { SUPPORT, deskHours, deskOf } from '../../../constants/support'
import { deskStatus } from '../../../services/support'
import { useCountry } from '../../../hooks/useCountry'
import { useAuth } from '../../../hooks/useAuth'
import usePageHead from '../blog/usePageHead'
import Cta from '../home/Cta'
import LearnHero from '../learn/LearnHero'
import LearnArt from '../learn/LearnArt'
import { GuideCard } from '../learn/LearnSection'
import '../home/home-page.css'
import '../learn/learn.css'
import '../blog/blog.css'

const GROUPS = helpGroupsOf(HELP.body)
const fold = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

// content3: Help in the front page's voice. A question box like the front page's search, answers that
// open in place, a person when you need one, and the guides under it.
const HelpPage = () => {
    usePageHead(`${HELP.seoTitle} | LocAppoint`, HELP.description)
    const [q, setQ] = useState('')
    const [open, setOpen] = useState(() => (typeof window !== 'undefined' ? window.location.hash.slice(1) : ''))
    const [country] = useCountry()
    const { user } = useAuth()
    const navigate = useNavigate()
    const desk = deskOf(country.iso)
    const status = deskStatus(new Date(), desk)

    const words = fold(q).split(/\s+/).filter((w) => w.length > 1)
    const shown = useMemo(() => (words.length
        ? GROUPS.map((g) => ({ ...g, items: g.items.filter((it) => words.every((w) => fold(`${it.q} ${it.text}`).includes(w))) })).filter((g) => g.items.length)
        : GROUPS), [q])
    const found = shown.reduce((n, g) => n + g.items.length, 0)

    // Links to our own pages inside an answer stay in the app.
    const onAnswerClick = (e) => {
        const a = e.target.closest('a')
        const href = a?.getAttribute('href') || ''
        if (a && href.startsWith(ORIGIN) && !e.metaKey && !e.ctrlKey) {
            e.preventDefault()
            navigate(href.slice(ORIGIN.length) || '/')
        }
    }

    return (
        <div className="lc-home lc-learn">
            <AppHeader />
            <main>
                <LearnHero id="lc-help-title" title="How can we help?" lede={HELP.lede} art={<span className="lc-feat__card lc-learn-hero__card"><span className="lc-feat__well"><LearnArt name="help" /></span><b>{HELP.faq.length} answers</b><span>and a person when you need one</span></span>}>
                    <form className="lc-learn-ask" role="search" onSubmit={(e) => e.preventDefault()}>
                        <label htmlFor="lc-help-q" className="sr-only">Type your question</label>
                        <Search size={20} strokeWidth={2} className="lc-learn-ask__icon" aria-hidden="true" />
                        <input id="lc-help-q" type="search" enterKeyHint="search" autoComplete="off" placeholder="Type your question, like refund or WhatsApp" value={q} onChange={(e) => setQ(e.target.value)} />
                    </form>
                    {words.length > 0 && <p className="lc-learn-ask__count" role="status">{found ? `${found} ${found === 1 ? 'answer' : 'answers'}` : 'No answer for that yet. Ask a person below.'}</p>}
                </LearnHero>

                <section className="lc-home-section lc-learn-first" aria-label="Answers">
                    <div className="lc-home__wrap lc-help-grid">
                        <div className="lc-help-answers">
                            {shown.map((g) => (
                                <section key={g.id} className="lc-help-group" aria-labelledby={`h-${g.id}`}>
                                    <h2 id={`h-${g.id}`} className="lc-help-group__title">{g.title}</h2>
                                    <div className="lc-help-list">
                                        {g.items.map((it) => (
                                            <details key={it.id} id={it.id} className="lc-help-item" open={open === it.id || (words.length > 0 && found <= 3)} onToggle={(e) => { if (e.currentTarget.open) setOpen(it.id) }}>
                                                <summary className="lc-help-item__q">{it.q}</summary>
                                                {/* Our own Markdown, escaped by content/markdown.js before it becomes HTML. */}
                                                <div className="lc-help-item__a lc-post__body" onClick={onAnswerClick} dangerouslySetInnerHTML={{ __html: it.html }} />
                                            </details>
                                        ))}
                                    </div>
                                </section>
                            ))}
                        </div>

                        <aside className={`lc-help-desk${status.open ? ' is-open' : ''}`} aria-labelledby="lc-desk-title">
                            <p className="lc-help-desk__state"><span className="lc-help-desk__dot" aria-hidden="true" />{status.open ? 'We are online' : 'We are away'}</p>
                            <h2 id="lc-desk-title" className="lc-help-desk__title">Talk to a person</h2>
                            <p className="lc-help-desk__line">{status.open ? 'A person at LocAppoint replies within one working day, usually sooner.' : `${status.text}. Write now and you are first in line.`}</p>
                            <p className="lc-help-desk__hours">{deskHours(desk)}</p>
                            <div className="lc-help-desk__actions">
                                <Link to={user ? '/client/support' : '/contact'} className="lc-home-btn lc-home-btn--primary"><MessageSquare size={18} aria-hidden="true" />{user ? 'Open Support' : 'Write to us'}</Link>
                                <a href={`mailto:${SUPPORT.email}`} className="lc-home-btn lc-home-btn--quiet"><Mail size={18} aria-hidden="true" />{SUPPORT.email}</a>
                            </div>
                            <p className="lc-help-desk__fine">A problem with one booking? Open it and tap Report a problem.</p>
                        </aside>
                    </div>
                </section>

                <section className="lc-home-section" aria-labelledby="lc-help-guides">
                    <div className="lc-home__wrap">
                        <header className="lc-learn-group__head">
                            <h2 id="lc-help-guides">Step by step</h2>
                            <p>Each guide takes a few minutes, with the real screens.</p>
                        </header>
                        <ul className="lc-learn-grid">
                            {GUIDES.filter((g) => ['book-a-service', 'move-or-cancel', 'set-up-your-booking-page', 'get-paid-with-paystack'].includes(g.slug)).map((g) => <GuideCard key={g.slug} guide={g} />)}
                        </ul>
                        <Link to="/guides" className="lc-learn-more">All {GUIDES.length} guides<ArrowRight size={18} strokeWidth={2} aria-hidden="true" /></Link>
                    </div>
                </section>
                <Cta />
            </main>
            <AppFooter />
        </div>
    )
}

export default HelpPage
