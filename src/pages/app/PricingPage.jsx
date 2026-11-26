import AppHeader from '../../components/common/AppHeader'
import AppFooter from '../../components/common/Appfooter'
import Pricing from './home/Pricing'
import Commission from './home/Commission'
import Cta from './home/Cta'
import './home/home-page.css'

// Pricing on its own page: the receipt in the visitor's money, the sum against commission, the way in.
const PricingPage = () => (
    <div className="lc-home lc-home--page">
        <AppHeader />
        <main>
            <Pricing level={1} />
            <Commission />
            <Cta />
        </main>
        <AppFooter />
    </div>
)

export default PricingPage
