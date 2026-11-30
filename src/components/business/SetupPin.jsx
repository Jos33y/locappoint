import { useState } from 'react'
import { LocateFixed, MapPin } from 'lucide-react'
import { hereNow } from '../../services/places'
import { Button } from '../ui'
import '../../styles/client/places.css'

// onboard1: where the business is on the map, during setup, before it is saved. Picking a suggested
// address pins it there (no cost, no Google); "I'm at the shop now" uses the phone's position, for an
// owner standing at the door. The spot is saved with the details when the owner continues.
// spot: { lat, lng, how: 'address' | 'here' | 'saved', address? } or null.
export const SetupPin = ({ spot, onSpot }) => {
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')

    const here = async () => {
        setBusy(true)
        setError('')
        try {
            const p = await hereNow()
            if (p.metres > 1000) throw new Error(`Your phone only knows where you are to about ${Math.round(p.metres / 100) / 10} km. Pick your address from the suggestions instead.`)
            onSpot({ lat: p.lat, lng: p.lng, how: 'here' })
        } catch (err) {
            setError(err.message)
        } finally {
            setBusy(false)
        }
    }

    if (spot) {
        const where = spot.how === 'address' && spot.address ? `On the map at ${spot.address}` : spot.how === 'here' ? 'On the map where you are now' : 'On the map'
        return (
            <div className="lc-place-picked lc-setup__picked" role="status">
                <MapPin size={16} aria-hidden="true" />
                <span className="lc-place-picked__text">{where}</span>
                <button type="button" className="lc-place-picked__change" onClick={() => onSpot(null)}>Change</button>
            </div>
        )
    }
    return (
        <div className="lc-setup__pin">
            <p className="lc-setup__pinnote">Pick your address from the suggestions to put you on the map, or, at the shop:</p>
            <Button variant="secondary" size="sm" icon={LocateFixed} loading={busy} onClick={here}>I'm at the shop now</Button>
            {error && <p className="biz-pin__error" role="alert">{error}</p>}
        </div>
    )
}
