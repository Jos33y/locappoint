import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Search } from 'lucide-react'
import { useCity } from '../../../hooks/useCity'
import CityPattern from '../../../components/brand/CityPattern'
import { COUNTRY_WORLDS } from '../../../components/brand/worlds'
import { loadBoard, bookingLink } from '../../../services/engine'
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

// board1: real free times once there are enough of them (five, one per live business), each opening
// that booking; until then the sample, under a header that claims no day, each row a search on
// Explore for that service. Nothing on the board is ever invented and presented as live.
export const REAL_ROWS = 5

const rowsOf = (city, live) => {
    if (live.length >= REAL_ROWS) {
        return {
            real: true,
            title: live.every((r) => r.today) ? 'Free today' : 'Next free times',
            rows: live.map((r) => ({
                key: `${r.slug}${r.date}${r.time}`,
                time: r.time,
                service: r.service_name,
                area: r.today ? r.area : `${r.area}, tomorrow`,
                price: r.price != null ? money(Number(r.price), r.currency || city.currency) : '',
                to: bookingLink({ slug: r.slug, service_id: r.service_id, date: r.date, time: r.time, mode: r.mode === 'online' ? 'online' : '' }),
                label: `${r.service_name} at ${r.business_name}, ${r.today ? 'today' : 'tomorrow'} at ${r.time}`,
            })),
        }
    }
    return {
        real: false,
        title: 'Free times near you',
        rows: (BOARD[city.sample] || BOARD.porto).map(([time, service, area, price, state]) => ({
            key: time,
            time,
            service,
            area,
            price: money(price, city.currency),
            booked: Boolean(state),
            to: `/explore?q=${encodeURIComponent(service)}`,
            label: `Find ${service} on Explore`,
        })),
    }
}

// The board of free times: what a search in the visitor's country looks like, each row a way in.
const Board = ({ city, live }) => {
    const { real, title, rows } = rowsOf(city, live)
    return (
        <figure className={`lc-front-board is-${city.code}${real ? ' is-real' : ''}`} aria-label={`${title}, ${city.name}`}>
            <CityPattern world={city.world} centred size={28} className="lc-front-board__band" />
            <figcaption className="lc-front-board__head">
                <span className="lc-front-board__title">{title}</span>
                <span className="lc-front-board__where">{city.name}</span>
            </figcaption>
            <ol className="lc-front-board__rows">
                {rows.map((row) => (
                    <li key={row.key}>
                        <Link to={row.to} className={`lc-front-board__row${row.booked ? ' is-booked' : ''}`} aria-label={row.label}>
                            <Flaps time={row.time} />
                            <span className="lc-front-board__what">
                                <b>{row.service}</b>
                                <span>{row.area}</span>
                            </span>
                            <span className="lc-front-board__price">{row.price}</span>
                            <span className="lc-front-board__state">{row.booked ? 'Booked' : 'Free'}</span>
                        </Link>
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
    const [live, setLive] = useState([])
    useEffect(() => {
        let gone = false
        setLive([])
        loadBoard(city.code).then((rows) => { if (!gone) setLive(rows) }).catch(() => {})
        return () => { gone = true }
    }, [city.code])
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
                            <CityPattern world={COUNTRY_WORLDS.PT[0]} centred size={40} className="lc-front__disc" />
                            <CityPattern world={COUNTRY_WORLDS.NG[0]} centred size={40} className="lc-front__disc" />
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
                    <Board city={city} live={live} />
                    <Ticket city={city.sample} sample={sample} currency={city.currency} className="lc-front__ticket" />
                </div>
            </div>
        </section>
    )
}

export default Front
