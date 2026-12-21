import AppHeader from '../../components/common/AppHeader'
import AppFooter from '../../components/common/Appfooter'
import Hero from './home/Hero'
import Problem from './home/Problem'
import HowItWorks from './home/HowItWorks'
import FindYou from './home/FindYou'
import Features from './home/Features'
import Commission from './home/Commission'
import Cities from './home/Cities'
import Pricing from './home/Pricing'
import Cta from './home/Cta'
import LearnSection from './learn/LearnSection'
import { useHashScroll } from './home/useHashScroll'
import './home/home-page.css'

// The owner's page (doc 43): the day you want, the mess you have, how it changes, where clients come
// from, everything you get, what commission costs elsewhere, your country, what it costs here, and the way in.
const ForBusiness = () => {
    useHashScroll()
    return (
        <div className="lc-home">
            <AppHeader />
            <main>
                <Hero />
                <Problem />
                <HowItWorks />
                <FindYou />
                <Features />
                <Commission />
                <Cities />
                <Pricing />
                {/* content3: four business guides, then all of them. */}
                <LearnSection audience="business" />
                <Cta />
            </main>
            <AppFooter />
        </div>
    )
}

export default ForBusiness
