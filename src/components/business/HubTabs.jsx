import { useLocation } from 'react-router-dom'
import HubNav from './HubNav'
import { hubFor } from './nav'

// craft3: a hub page's tabs sit under its title, so every owner page starts with its title at the same
// height. Each hub page draws this right after its header; it draws nothing on any other page.
const HubTabs = () => {
    const { pathname } = useLocation()
    const hub = hubFor(pathname)
    return hub ? <HubNav hub={hub} /> : null
}

export default HubTabs
