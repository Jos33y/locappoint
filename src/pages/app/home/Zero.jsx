import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import PinMark from '../../../components/common/PinMark'
import { ZERO } from './content'
import './Zero.css'

// The line people repeat: what marketplaces take from a new client, struck out, and our 0%, with the
// mark as its zero.
const Zero = () => (
    <section className="lc-home-section lc-zero" aria-labelledby="lc-zero-title">
        <div className="lc-home__wrap lc-zero__grid">
            <div className="lc-zero__figure">
                <ul className="lc-zero__rates" aria-label="What marketplaces take">
                    {ZERO.rates.map((r) => <li key={r}><s>{r}</s></li>)}
                </ul>
                <p className="lc-zero__big" aria-hidden="true">
                    <PinMark className="lc-zero__pin" />
                    <span>%</span>
                </p>
            </div>
            <div className="lc-zero__copy">
                <h2 className="lc-zero__title" id="lc-zero-title"><span className="sr-only">0% </span>{ZERO.title}</h2>
                <p className="lc-zero__text">{ZERO.text}</p>
                <Link to="/for-business#commission" className="lc-zero__link">
                    {ZERO.link}
                    <ArrowRight size={18} strokeWidth={2} aria-hidden="true" />
                </Link>
            </div>
        </div>
    </section>
)

export default Zero
