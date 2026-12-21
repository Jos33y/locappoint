import { Navigate, useLocation } from 'react-router-dom'
import { placePage } from '../../../constants/places'
import CityPage from './CityPage'

// city1: /lagos and /lagos/barbers. A trade we have no page for goes to the city.
const PlaceRoute = () => {
    const { pathname } = useLocation()
    const found = placePage(pathname)
    if (!found) return <Navigate to="/explore" replace />
    if (found.unknown) return <Navigate to={found.city.path} replace />
    return <CityPage key={found.path} found={found} />
}

export default PlaceRoute
