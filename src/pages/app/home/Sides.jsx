import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import Head from './Head'
import { Ring } from './Drawings'
import { SIDES } from './content'
import './Sides.css'

// The client's half: a column of times, one picked.
const Slots = () => (
    <svg className="lc-sides__art" viewBox="0 0 72 72" aria-hidden="true">
        <rect x="8" y="10" width="56" height="12" rx="4" className="lc-sides__slot" />
        <rect x="8" y="30" width="56" height="12" rx="4" className="lc-sides__slot is-picked" />
        <rect x="8" y="50" width="56" height="12" rx="4" className="lc-sides__slot" />
        <circle cx="56" cy="36" r="3" className="lc-sides__dot" />
    </svg>
)

const Half = ({ side, art }) => (
    <div className={`lc-sides__half is-${side}`}>
        {art}
        <h3 className="lc-sides__title">{SIDES[side].title}</h3>
        <ul className="lc-sides__lines">
            {SIDES[side].lines.map((line) => <li key={line}>{line}</li>)}
        </ul>
        <Link to={SIDES[side].to} className="lc-sides__go">
            {SIDES[side].cta}
            <ArrowRight size={18} strokeWidth={2} aria-hidden="true" />
        </Link>
    </div>
)

// One booking, both sides of it: a ticket with the client's half and the business's half, torn
// along the perforation, each half ending in its own page.
const Sides = () => (
    <section className="lc-home-section" aria-labelledby="lc-sides-title">
        <div className="lc-home__wrap">
            <Head id="lc-sides-title" title="One booking. Both sides of it." lede="Whichever side of the appointment you are on, LocAppoint was built for you." />
            <div className="lc-sides">
                <Half side="client" art={<Slots />} />
                <span className="lc-sides__tear" aria-hidden="true" />
                <Half side="business" art={<Ring size={72} className="lc-sides__art lc-sides__ring" />} />
            </div>
        </div>
    </section>
)

export default Sides
