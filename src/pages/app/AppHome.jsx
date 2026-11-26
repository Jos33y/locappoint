import { Navigate, useLocation } from 'react-router-dom'
import AppHeader from '../../components/common/AppHeader'
import AppFooter from '../../components/common/Appfooter'
import Front from './home/Front'
import Sides from './home/Sides'
import FindYou from './home/FindYou'
import Zero from './home/Zero'
import Cities from './home/Cities'
import Doors from './home/Doors'
import './home/home-page.css'

// home2 (doc 43): the front page is for both sides of a booking, so nobody who lands here is lost.
// A client can search from the first screen; an owner sees clients are here too. Each side has its
// own page for the rest: Explore for clients, For business for owners.
const AppHome = () => {
    // Old links to the receipt on this page (/#pricing) now go to its own page.
    const { hash } = useLocation()
    if (hash === '#pricing') return <Navigate to="/pricing" replace />
    return (
        <div className="lc-home">
            <AppHeader />
            <main>
                <Front />
                <Sides />
                <FindYou title="Four ways in, one diary" lede="Clients reach a business the way they already like to. Every way lands in the same day, with the same reminders." />
                <Zero />
                <Cities />
                <Doors />
            </main>
            <AppFooter />
        </div>
    )
}

export default AppHome
