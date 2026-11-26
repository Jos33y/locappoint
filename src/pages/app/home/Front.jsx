import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Search } from 'lucide-react'
import { useCity } from '../../../hooks/useCity'
import CityPattern from '../../../components/brand/CityPattern'
import { COUNTRY_WORLDS } from '../../../components/brand/worlds'
import { Ring } from './Drawings'
import Ticket from './Ticket'
import { BOARD, CITY_SAMPLE, FRONT } from './content'
import { money } from './useSignUp'
import './Front.css'

// A time on the board in split-flap cells: each digit on its own flap, the colon between.
const Flaps = ({ time }) => (
    <span className="lc-front-flaps" aria-label={time}>
        {time.split('').map((ch, i) => (ch === ':'
            ? <span key={i} className="lc-front-flaps__colon" aria-hidden="true">:</span>
            : <span key={i} className="lc-front-flaps__cell" aria-hidden="true">{ch}</span>))}
    </span>
)

// The board of free times: how a search in the visitor's country reads, with the one that gets booked.
const Board = ({ city }) => {
    const rows = BOARD[city.sample] || BOARD.porto
    return (
        <figure className={`lc-front-board is-${city.code}`} aria-label={`A sample of free times in ${city.name}`}>
            <CityPattern world={city.world} centred size={28} className="lc-front-board__band" />
            <figcaption className="lc-front-board__head">
                <span className="lc-front-board__title">Free today</span>
                <span className="lc-front-board__where">{city.name}</span>
            </figcaption>
            <ol className="lc-front-board__rows">
                {rows.map(([time, service, area, price, state]) => (
                    <li key={time} className={`lc-front-board__row${state ? ' is-booked' : ''}`}>
                        <Flaps time={time} />
                        <span className="lc-front-board__what">
                            <b>{service}</b>
                            <span>{area}</span>
                        </span>
                        <span className="lc-front-board__price">{money(price, city.currency)}</span>
                        <span className="lc-front-board__state">{state ? 'Booked' : 'Free'}</span>
                    </li>
                ))}
            </ol>
            <p className="lc-front-board__foot">Tap a free time and it is yours</p>
        </figure>
    )
}

// The front page's first screen, for both sides of a booking: the line, a search for clients, a
// door for owners, and the board with the booking it makes kept as a ticket.
const Front = () => {
    const [city] = useCity()
    const navigate = useNavigate()
    const [text, setText] = useState('')
    const sample = CITY_SAMPLE[city.sample] || CITY_SAMPLE.porto
    const find = (e) => {
        e.preventDefault()
        const q = text.trim()
        navigate(q ? `/explore?q=${encodeURIComponent(q)}` : '/explore')
    }
    return (
        <section className="lc-front" aria-labelledby="lc-front-title">
            <div className="lc-front__glow" aria-hidden="true" />
            <div className="lc-home__wrap lc-front__grid">
                <div className="lc-front__copy">
                    <p className="lc-front__live">
                        <span className="lc-front__discs" aria-hidden="true">
                            <CityPattern world={COUNTRY_WORLDS.PT[0]} centred size={28} className="lc-front__disc" />
                            <CityPattern world={COUNTRY_WORLDS.NG[0]} centred size={28} className="lc-front__disc" />
                        </span>
                        Live in Portugal and Nigeria
                    </p>
                    <h1 className="lc-front__title" id="lc-front-title">
                        Free at 15:30. <span>Booked at 15:31.</span>
                    </h1>
                    <p className="lc-front__lede">{FRONT.lede}</p>

                    <form className="lc-front__ask" role="search" onSubmit={find}>
                        <label htmlFor="lc-front-q" className="sr-only">{FRONT.ask}</label>
                        <Search size={20} strokeWidth={2} className="lc-front__askicon" aria-hidden="true" />
                        <input
                            id="lc-front-q"
                            type="search"
                            enterKeyHint="search"
                            autoComplete="off"
                            placeholder={FRONT.hint}
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                        />
                        <button type="submit" className="lc-home-btn lc-home-btn--primary">{FRONT.find}</button>
                    </form>

                    <Link to="/for-business" className="lc-front__owner">
                        <Ring size={40} className="lc-front__ownerring" />
                        <span>
                            <span className="lc-front__ownerq">{FRONT.owner}</span>
                            <b>{FRONT.ownerLink}</b>
                        </span>
                        <ArrowRight size={18} strokeWidth={2} aria-hidden="true" className="lc-front__ownerarrow" />
                    </Link>
                </div>

                <div className={`lc-front__stage is-${city.code}${city.light ? ' is-light' : ''}`}>
                    <Board city={city} />
                    <Ticket city={city.sample} sample={sample} currency={city.currency} className="lc-front__ticket" />
                </div>
            </div>
        </section>
    )
}

export default Front
