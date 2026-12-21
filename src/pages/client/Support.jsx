import { Link } from 'react-router-dom'
import { SupportDesk } from '../../components/support/SupportDesk'
import '../../styles/support.css'

// Support for clients: every ticket and our replies, and a new one for anything not about a booking.
const ClientSupport = () => (
    <div className="biz-page lc-sup-page">
        <header className="biz-page__head">
            <div>
                <h1 className="biz-page__title">Support</h1>
                <p className="biz-page__sub">
                    Talk to a person at LocAppoint about a booking, a payment or your account.
                </p>
                {/* content2: the guides answer most questions before a ticket is needed. */}
                <p className="biz-page__sub">
                    Short answers in <Link to="/help">Help</Link>, and step by step in the <Link to="/guides">guides for clients</Link>.
                </p>
            </div>
        </header>
        <SupportDesk side="client" />
    </div>
)

export default ClientSupport
