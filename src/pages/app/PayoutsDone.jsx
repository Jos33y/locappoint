import PinMark from '../../components/common/PinMark'
import '../../styles/app/payouts-done.css'

// Where Stripe sends a provider who set up payouts from the app. The app checks again when they come back.
const PayoutsDone = () => {
    const expired = new URLSearchParams(window.location.search).has('expired')
    return (
        <main className="lc-paydone">
            <PinMark className="lc-paydone__mark" />
            <h1>{expired ? 'This link has expired' : 'Your details are with Stripe'}</h1>
            <p>
                {expired
                    ? 'Close this window and tap Continue to Stripe again in the LocAppoint app, under Your business, Payments.'
                    : 'Close this window to go back to the LocAppoint app. Payments, under Your business, shows when your payouts are on.'}
            </p>
        </main>
    )
}

export default PayoutsDone
