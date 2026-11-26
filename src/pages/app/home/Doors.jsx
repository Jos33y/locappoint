import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { useCity } from '../../../hooks/useCity'
import CityPattern from '../../../components/brand/CityPattern'
import Actions from './Actions'
import { DOORS } from './content'
import './Doors.css'

// The way out of the front page: two arched doors in the country's world, one for each side.
const Doors = () => {
    const [city] = useCity()
    return (
        <section className={`lc-doors is-${city.code}${city.light ? ' is-light' : ''}`} aria-labelledby="lc-doors-title">
            <h2 className="sr-only" id="lc-doors-title">{`Get started in ${city.name}`}</h2>
            <div className="lc-home__wrap lc-doors__grid">
                <div className="lc-doors__door">
                    <CityPattern world={city.world} centred size={40} className="lc-doors__arch" />
                    <div className="lc-doors__body">
                        <h3 className="lc-doors__title">{DOORS.client.title}</h3>
                        <p className="lc-doors__text">{DOORS.client.text}</p>
                        <div className="lc-home-actions">
                            <Link to="/explore" className="lc-home-btn lc-home-btn--primary">
                                {DOORS.client.cta}
                                <ArrowRight size={18} strokeWidth={2} aria-hidden="true" />
                            </Link>
                        </div>
                    </div>
                </div>
                <div className="lc-doors__door">
                    <CityPattern world={city.world} centred size={40} className="lc-doors__arch" />
                    <div className="lc-doors__body">
                        <h3 className="lc-doors__title">{DOORS.business.title}</h3>
                        <p className="lc-doors__text">{DOORS.business.text}</p>
                        <Actions />
                    </div>
                </div>
            </div>
        </section>
    )
}

export default Doors
