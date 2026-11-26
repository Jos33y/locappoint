import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import Head from './Head'
import { FeatureArt } from './FeatureArt'
import { BEFORE } from './content'
import './Features.css'

// The front page's word to clients: what every business page lets them check, and how they talk to
// the business once booked. The drawings are the feature wall's, shared.
const Before = () => (
    <section className="lc-home-section" aria-labelledby="lc-before-title">
        <div className="lc-home__wrap">
            <Head id="lc-before-title" title={BEFORE.title} lede={BEFORE.lede} />
            <ul className="lc-before">
                {BEFORE.items.map((f) => (
                    <li className="lc-feat__card" key={f.key}>
                        <span className="lc-feat__well"><FeatureArt name={f.key} /></span>
                        <h3 className="lc-before__title">{f.title}</h3>
                        <p>{f.text}</p>
                    </li>
                ))}
            </ul>
            <Link to="/explore" className="lc-before__link">
                Find a place and see for yourself
                <ArrowRight size={18} strokeWidth={2} aria-hidden="true" />
            </Link>
        </div>
    </section>
)

export default Before
