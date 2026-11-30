import { Picker } from '../ui/Picker'
import CityPattern from '../brand/CityPattern'
import { COUNTRIES } from '../../services/engine'
import { COUNTRY_WORLDS } from '../brand/worlds'
import { useCountry } from '../../hooks/useCountry'
import '../../styles/app/city.css'

const OPTIONS = COUNTRIES.map((c) => ({ value: c.code, label: c.name }))

// The country every screen follows (doc 35, geo1), in the header of the site and the client app: a
// disc of one of the country's worlds, then its name. Remembered on this device; a first visit takes it
// from the phone's clock, and a city picked before carries over to its country. No flags (doc 30).
// compact (craft1, the client app): the disc alone, 44px, the name in its label and tooltip. Alone it
// stands for the country, so it keeps one world per country instead of rotating with the page.
const CountrySwitch = ({ className = '', compact = false }) => {
    const [country, pick] = useCountry()
    const world = compact ? (COUNTRY_WORLDS[country.iso] || COUNTRY_WORLDS.PT)[0] : country.world
    return (
        <div className={`lc-city lc-country${compact ? ' is-compact' : ''}${className ? ` ${className}` : ''}`} title={compact ? `Country: ${country.name}` : undefined}>
            <span className="lc-city__pin lc-country__disc" aria-hidden="true"><CityPattern world={world} centred size={10} /></span>
            <Picker value={country.code} onChange={pick} options={OPTIONS} title="Country" size="sm" compact={compact} />
        </div>
    )
}

export default CountrySwitch
