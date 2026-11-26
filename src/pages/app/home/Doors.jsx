import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { useCity } from '../../../hooks/useCity'
import CityPattern from '../../../components/brand/CityPattern'
import { COUNTRY_WORLDS } from '../../../components/brand/worlds'
import { loadBookNumber } from '../../../services/whatsapp'
import Actions from './Actions'
import { ChatMark } from './Drawings'
import { DOORS } from './content'
import './Doors.css'

// One door: the country's world as the doorway, a sign on it with the words and the way in.
const Door = ({ world, title, text, children }) => (
    <div className="lc-doors__door">
        <CityPattern world={world} centred size={56} className="lc-doors__art" />
        <div className="lc-doors__sign">
            <h3 className="lc-doors__title">{title}</h3>
            <p className="lc-doors__text">{text}</p>
            {children}
        </div>
    </div>
)

// The way out of the front page: two arched doors in two of the country's worlds, one for each side.
// A client can also book by WhatsApp message once that number is on.
const Doors = () => {
    const [city] = useCity()
    const [wa, setWa] = useState(null)
    useEffect(() => {
        let gone = false
        loadBookNumber().then((n) => { if (!gone) setWa(n) })
        return () => { gone = true }
    }, [])
    const four = COUNTRY_WORLDS[city.iso] || COUNTRY_WORLDS.PT
    const next = four[(four.indexOf(city.world) + 1) % four.length]
    return (
        <section className="lc-doors" aria-labelledby="lc-doors-title">
            <h2 className="sr-only" id="lc-doors-title">{`Get started in ${city.name}`}</h2>
            <div className="lc-home__wrap lc-doors__grid">
                <Door world={city.world} title={DOORS.client.title} text={DOORS.client.text}>
                    <div className="lc-home-actions">
                        <Link to="/explore" className="lc-home-btn lc-home-btn--primary">
                            {DOORS.client.cta}
                            <ArrowRight size={18} strokeWidth={2} aria-hidden="true" />
                        </Link>
                        {wa && (
                            <a href={`https://wa.me/${String(wa).replace(/\D/g, '')}?text=${encodeURIComponent('Hi, I want to book')}`} target="_blank" rel="noopener noreferrer" className="lc-home-btn lc-home-btn--quiet">
                                <ChatMark />
                                {DOORS.client.chat}
                            </a>
                        )}
                    </div>
                </Door>
                <Door world={next} title={DOORS.business.title} text={DOORS.business.text}>
                    <Actions />
                </Door>
            </div>
        </section>
    )
}

export default Doors
