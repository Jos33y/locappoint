import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, RotateCw } from 'lucide-react'
import AppHeader from '../../../components/common/AppHeader'
import AppFooter from '../../../components/common/Appfooter'
import CityPattern from '../../../components/brand/CityPattern'
import { Button } from '../../../components/ui'
import { PlaceResult } from '../../../components/client/find/PlaceResult'
import { loadPlaces } from '../../../services/booking'
import { indexFromPlaces } from '../../../services/cityIndex'
import { CITY_PAGES } from '../../../constants/places'
import { POSTS } from '../../../content/blog'
import { useAuth } from '../../../hooks/useAuth'
import usePageHead from '../blog/usePageHead'
import LearnHero from '../learn/LearnHero'
import '../home/home-page.css'
import '../learn/learn.css'
import '../../../styles/client/find-page.css'
import '../../../styles/app/businesses.css'
import './places.css'

const SIGN_UP = { pathname: '/auth', state: { tab: 'signup', userType: 'business' } }
const START = { pathname: '/portal', state: null }
const placesText = (n) => (n === 1 ? '1 place taking bookings' : `${n} places taking bookings`)
// "Barbers in Lagos" as "Barbers" beside the city's name.
const tradeName = (cat, city) => cat.title.replace(` in ${city.name}`, '')

// city1: a city, or one trade in it. Published (three or more live businesses) or not, people who
// arrive see every place taking bookings; the server keeps the unpublished ones out of search.
const CityPage = ({ found }) => {
    const { city, category, key } = found
    const words = category || city
    const [state, setState] = useState({ status: 'loading', places: [] })
    const [attempt, setAttempt] = useState(0)
    const { user, hasBusiness } = useAuth()
    usePageHead(`${words.seoTitle} | LocAppoint`, words.description)

    useEffect(() => {
        let cancelled = false
        setState((s) => ({ ...s, status: 'loading' }))
        loadPlaces()
            .then((places) => { if (!cancelled) setState({ status: 'ready', places }) })
            .catch((err) => {
                console.error('City places failed:', err)
                if (!cancelled) setState({ status: 'error', places: [] })
            })
        return () => { cancelled = true }
    }, [attempt])

    const index = useMemo(() => indexFromPlaces(state.places), [state.places])
    const at = index[city.market]
    const here = category ? at.categories[key] : at
    const ids = useMemo(() => new Set(here.businesses.map((b) => b.id)), [here])
    const list = useMemo(() => state.places.filter((p) => ids.has(p.id)), [state.places, ids])
    const ready = state.status === 'ready'
    const trades = Object.entries(city.categories).filter(([k]) => at.categories[k].published)
    const others = CITY_PAGES.filter((c) => c !== city && index[c.market].published)
    const read = (category?.read || []).map((s) => POSTS.find((p) => p.slug === s)).filter(Boolean)
    const [ask, ...rest] = words.owner.split('? ')
    const join = user ? START : SIGN_UP

    return (
        <div className="lc-home lc-place">
            <AppHeader />
            <main>
                <nav className="lc-home__wrap lc-place__crumbs" aria-label="Where you are">
                    <Link to="/explore">Explore</Link>
                    {category && <Link to={city.path}>{city.name}</Link>}
                </nav>
                <LearnHero
                    id="lc-place-title"
                    title={words.title}
                    accent={category ? null : city.accent}
                    lede={words.lede}
                    art={<span className="lc-place__art"><CityPattern world={city.world} centred size={56} /></span>}
                >
                    {ready && <p className="lc-place__count">{placesText(list.length)}</p>}
                </LearnHero>

                <span className="lc-place__strap" aria-hidden="true"><CityPattern world={city.world} centred size={20} /></span>

                <div className="lc-home__wrap lc-place__body">
                    {trades.length > 0 && !category && (
                        <section className="lc-place__trades" aria-labelledby="lc-place-trades">
                            <h2 id="lc-place-trades">By trade</h2>
                            <ul>
                                {trades.map(([k, c]) => (
                                    <li key={k}><Link to={at.categories[k].path}><span>{tradeName(c, city)}</span><b>{at.categories[k].count}</b></Link></li>
                                ))}
                            </ul>
                        </section>
                    )}

                    <section className="lc-br-places" aria-labelledby="lc-place-list">
                        <div className="lc-br-places__head">
                            <h2 id="lc-place-list">{`Taking bookings in ${city.name}`}</h2>
                        </div>
                        {state.status === 'loading' && (
                            <ul className="lc-cl-results" aria-hidden="true">
                                {[0, 1, 2].map((i) => (
                                    <li key={i} className="lc-cl-result is-skeleton">
                                        <span className="lc-skel lc-place__skel-cover" />
                                        <span className="lc-cl-result__body">
                                            <span className="lc-skel lc-place__skel-line" />
                                            <span className="lc-skel lc-place__skel-line is-short" />
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {state.status === 'error' && (
                            <div className="lc-br-error" role="alert">
                                <p>We could not load the places. Check your connection and try again.</p>
                                <Button variant="secondary" icon={RotateCw} onClick={() => setAttempt((n) => n + 1)}>Try again</Button>
                            </div>
                        )}
                        {ready && list.length > 0 && (
                            <ul className="lc-cl-results">
                                {list.map((place) => <PlaceResult key={place.id} place={place} from={found.path} />)}
                            </ul>
                        )}
                        {ready && !here.published && (
                            <p className="lc-place__soon">{`More places are joining in ${city.name}. `}<Link to="/explore">See everything on Explore</Link>.</p>
                        )}
                    </section>

                    {category && (
                        <section className="lc-place__know" aria-labelledby="lc-place-know">
                            <h2 id="lc-place-know">Good to know</h2>
                            <ul>{category.points.map((x) => <li key={x}>{x}</li>)}</ul>
                        </section>
                    )}

                    {!category && (
                        <section className="lc-place__faq" aria-labelledby="lc-place-faq">
                            <h2 id="lc-place-faq">Questions people ask</h2>
                            <dl>
                                {city.faq.map(([q, a]) => (
                                    <div key={q}><dt>{q}</dt><dd>{a}</dd></div>
                                ))}
                            </dl>
                        </section>
                    )}

                    {!hasBusiness && (
                        <section className="lc-br-cta lc-place__owner" aria-labelledby="lc-place-owner">
                            <h2 id="lc-place-owner">{`${ask}?`}</h2>
                            <p>{rest.join('? ')}</p>
                            <div className="lc-br-cta__buttons">
                                <Button to={join.pathname} state={join.state} iconRight={ArrowRight}>Get your booking page</Button>
                                <Button to="/guides/set-up-your-booking-page" variant="secondary">How to set it up</Button>
                            </div>
                            <ul className="lc-place__reads">
                                <li><Link to="/guides/share-your-booking-link">Share your booking link and QR poster</Link></li>
                                {read.map((p) => <li key={p.slug}><Link to={p.path}>{p.title}</Link></li>)}
                            </ul>
                        </section>
                    )}

                    {(category || others.length > 0) && (
                        <nav className="lc-place__more" aria-label="More places">
                            {category && <Link to={city.path}>{`Everything in ${city.name}`}</Link>}
                            {others.map((c) => <Link key={c.market} to={c.path}>{c.name}</Link>)}
                        </nav>
                    )}
                </div>
            </main>
            <AppFooter />
        </div>
    )
}

export default CityPage
