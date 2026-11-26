import { useCity } from '../../../hooks/useCity'
import Head from './Head'
import { Ring, SCENES } from './Drawings'
import { WAYS } from './content'
import './Ways.css'

// The front page's four ways in, each with its scene at full size, joining into one day.
const Ways = () => {
    const [city] = useCity()
    return (
        <section className="lc-home-section" aria-labelledby="lc-ways-title">
            <div className="lc-home__wrap">
                <Head id="lc-ways-title" title="Four ways in, one diary" lede="Clients reach a business the way they already like to. Every way lands in the same day, with the same reminders." />
                <ol className="lc-ways">
                    {WAYS.map((way) => {
                        const Scene = SCENES[way.key]
                        return (
                            <li className="lc-ways__card" key={way.key}>
                                <span className="lc-ways__scene"><Scene city={city.sample} /></span>
                                <h3 className="lc-ways__title">{way.title}</h3>
                                <p className="lc-ways__text">{way.text}</p>
                            </li>
                        )
                    })}
                </ol>
                {/* The four paths run down into the one day. */}
                <svg className="lc-ways__join" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
                    {[12.5, 37.5, 62.5, 87.5].map((x) => (
                        <path key={x} d={`M ${x} 0 C ${x} 22, 50 18, 50 40`} />
                    ))}
                </svg>
                <div className="lc-ways__day">
                    <Ring size={88} className="lc-ways__ring" />
                    <p>
                        <b>One day, every booking in it.</b>
                        <span>Whichever way a client comes in, the business sees it on the same ring, and the client gets the same reminders.</span>
                    </p>
                </div>
            </div>
        </section>
    )
}

export default Ways
