import { useEffect, useState } from 'react'
import { useCity } from '../../../hooks/useCity'
import Head from './Head'
import { COMMISSION, COMMISSION_CHECKED } from './content'
import { money } from './useSignUp'
import './Commission.css'

const START = { EUR: 20, NGN: 15000 }
const STEP = { EUR: 1, NGN: 500 }

// What a marketplace's cut of new clients adds up to, from the owner's own price and how many new
// clients they see, against ours.
const Commission = () => {
    const [city] = useCity()
    const [price, setPrice] = useState(START[city.currency] || 20)
    const [clients, setClients] = useState(10)
    useEffect(() => { setPrice(START[city.currency] || 20) }, [city.currency])
    const each = Math.max(0, Number(price) || 0)
    const rows = COMMISSION.map((c) => ({ ...c, month: c.rate == null ? null : Math.round(each * clients * c.rate) }))
    const top = Math.max(1, ...rows.map((r) => r.month || 0))
    const year = Math.max(...rows.map((r) => r.month || 0)) * 12
    return (
        <section className="lc-home-section" id="commission" aria-labelledby="lc-cost-title">
            <div className="lc-home__wrap">
                <Head id="lc-cost-title" title="What a new client really costs" lede="Fresha, Booksy and Treatwell take a cut of a new client's first visit. Put in your own numbers." />
                <div className="lc-cost">
                    <div className="lc-cost__inputs">
                        <label className="lc-cost__field">
                            <span>Your usual price</span>
                            <span className="lc-cost__money">
                                <b aria-hidden="true">{money(0, city.currency).replace(/[\d\s.,]/g, '')}</b>
                                <input type="number" inputMode="numeric" min="0" step={STEP[city.currency] || 1} value={price} onChange={(e) => setPrice(e.target.value)} />
                            </span>
                        </label>
                        <label className="lc-cost__field">
                            <span>New clients a month <output>{clients}</output></span>
                            <input type="range" min="1" max="40" value={clients} onChange={(e) => setClients(Number(e.target.value))} />
                        </label>
                    </div>
                    <ul className="lc-cost__rows">
                        {rows.map((r) => (
                            <li key={r.key} className={`lc-cost__row${r.month == null ? ' is-unknown' : ''}`}>
                                <span className="lc-cost__label"><b>{r.name}</b><small>{r.what}</small></span>
                                {r.month != null && <span className="lc-cost__bar" aria-hidden="true"><i style={{ width: `${(r.month / top) * 100}%` }} /></span>}
                                <b className="lc-cost__sum">{r.month == null ? 'Not published' : <>{money(r.month, city.currency)}<small> a month</small></>}</b>
                            </li>
                        ))}
                        <li className="lc-cost__row is-ours">
                            <span className="lc-cost__label"><b>LocAppoint</b><small>No extra charge for new clients, and no subscription</small></span>
                            <span className="lc-cost__bar" aria-hidden="true"><i /></span>
                            <b className="lc-cost__sum">{money(0, city.currency)}<small> a month</small></b>
                        </li>
                    </ul>
                    <p className="lc-cost__note">
                        {`At Booksy's 30%, that is ${money(year, city.currency)} a year, taken from first visits alone. Here a new client costs the same as a regular: nothing during the beta, and later only a small fee on bookings clients pay online.`}
                    </p>
                    <p className="lc-cost__sources">
                        <span>{`Rates from each company's own pages, checked ${COMMISSION_CHECKED}. Minimum fees and caps change the sum for very cheap or very dear services.`}</span>
                        {COMMISSION.map((c) => <a key={c.key} href={c.source} target="_blank" rel="noopener noreferrer">{c.name}</a>)}
                    </p>
                </div>
            </div>
        </section>
    )
}

export default Commission
