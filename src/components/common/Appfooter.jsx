import { Link } from 'react-router-dom'
import PinMark from './PinMark'
import CityPattern from '../brand/CityPattern'
import { COUNTRY_WORLDS } from '../brand/worlds'
import '../../styles/app/footer.css'


// Dev preserves app mode through wordmark clicks. Prod relies on hostname.
const HOME_PATH = import.meta.env.DEV ? '/?app' : '/'
const SETUP = `https://wa.me/2348068007905?text=${encodeURIComponent('Hi, I want to set up my LocAppoint booking page.')}`

// home2: one column per side of a booking, then the company and the legal pages (doc 43). The strip
// on top is both countries in their eight worlds, Portugal first.
const COLUMNS = [
    { title: 'For clients', links: [['Explore free times', '/explore'], ['Get the app', '/app'], ['Guides', '/guides'], ['Help', '/help'], ['Contact us', '/contact']] },
    { title: 'For business', links: [['LocAppoint for business', '/for-business'], ['Pricing', '/pricing'], ['Set it up with us', SETUP], ['Business dashboard', '/portal'], ['Become a partner', '/partnership']] },
    { title: 'Company', links: [['About', '/about'], ['Blog', '/blog'], ['hello@locappoint.com', 'mailto:hello@locappoint.com'], ['+351 934 695 914', 'tel:+351934695914']] },
    { title: 'Legal', links: [['Privacy', '/privacy'], ['Terms', '/terms'], ['Cookies', '/legal/cookies'], ['Legal notice', '/legal/notice']] },
]

const Go = ([label, to]) => (to.startsWith('/')
    ? <Link to={to}>{label}</Link>
    : <a href={to} {...(to.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{label}</a>)

const AppFooter = () => {
    const year = new Date().getFullYear()

    return (
        <footer className="loca-app-footer" role="contentinfo">
            <div className="loca-app-footer__worlds" aria-hidden="true">
                {[...COUNTRY_WORLDS.PT, ...COUNTRY_WORLDS.NG].map((w) => <CityPattern key={w} world={w} centred size={28} />)}
            </div>
            <div className="container">

                <div className="loca-app-footer__grid">

                    <div className="loca-app-footer__brand-col">
                        <Link to={HOME_PATH} className="loca-app-footer__brand">
                            <PinMark className="loca-app-footer__mark" />
                            <span className="loca-app-footer__wm">
                                <span className="loca-app-footer__wm-loc">Loc</span>
                                <span className="loca-app-footer__wm-app">Appoint</span>
                            </span>
                        </Link>
                        <p className="loca-app-footer__desc">
                            Book appointments with local businesses, or take bookings without the messages. Live in Portugal and Nigeria.
                        </p>
                    </div>

                    {COLUMNS.map((col) => (
                        <nav className="loca-app-footer__col" key={col.title} aria-label={col.title}>
                            <h3 className="loca-app-footer__col-title">{col.title}</h3>
                            <ul className="loca-app-footer__list">
                                {col.links.map((l) => <li key={l[0]}>{Go(l)}</li>)}
                            </ul>
                        </nav>
                    ))}

                </div>

                <div className="loca-app-footer__bottom">
                    <span>© {year} Locappoint Technologies Ltd, RC 9267124</span>
                    <span className="loca-app-footer__sep" aria-hidden="true">·</span>
                    <span>A FlowleXx Group initiative</span>
                    <span className="loca-app-footer__sep" aria-hidden="true">·</span>
                    <span>Built by The Brick Dev Studios</span>
                </div>

            </div>
        </footer>
    )
}

export default AppFooter
