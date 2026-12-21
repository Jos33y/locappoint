import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { placeOf } from '../../../constants/places'
import { loadPlaceIndex } from '../../../services/cityIndex'
import './places.css'

// city1: under a business's page, where it sits (its city and trade pages, once published) and a few
// other places in the same trade, so people and search engines can move between them.
const PlaceLinks = ({ business }) => {
    const [at, setAt] = useState(null)
    useEffect(() => {
        let cancelled = false
        if (business?.is_demo) return undefined
        loadPlaceIndex()
            .then((index) => { if (!cancelled) setAt(placeOf(index, business)) })
            .catch(() => { /* the links are extra: the page works without them */ })
        return () => { cancelled = true }
    }, [business])
    if (!at) return null
    return (
        <nav className="lc-place-links" aria-label={`More in ${at.city.name}`}>
            <h2>{`More in ${at.city.name}`}</h2>
            <div className="lc-place-links__row">
                {at.category && <Link to={at.category.path}>{at.category.name}</Link>}
                <Link to={at.city.path}>{`Everything in ${at.city.name}`}</Link>
            </div>
            {at.others.length > 0 && (
                <ul className="lc-place-links__others">
                    {at.others.map((o) => <li key={o.path}><Link to={o.path}>{o.name}</Link></li>)}
                </ul>
            )}
        </nav>
    )
}

export default PlaceLinks
