import { Link } from 'react-router-dom'
import LegalLayout from './LegalLayout'
import { LEGAL_ENTITY } from '../../../constants/legalEntity'

const StorageTable = ({ rows }) => (
    <div className="legal__table-wrap">
        <table className="legal__table">
            <thead>
                <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Type</th>
                    <th scope="col">Purpose</th>
                    <th scope="col">Kept for</th>
                </tr>
            </thead>
            <tbody>
                {rows.map((row) => (
                    <tr key={row.name}>
                        <td><code>{row.name}</code></td>
                        <td>{row.type}</td>
                        <td>{row.purpose}</td>
                        <td>{row.kept}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    </div>
)

const ESSENTIAL_APP = [
    { name: 'sb-[project]-auth-token', type: 'Local storage', purpose: 'Keeps you signed in', kept: 'Until you sign out' },
    { name: 'locappoint_next', type: 'Session storage', purpose: 'Remembers where you were going while you sign in with Google or Apple', kept: 'Until you are back, or you close the tab' },
    { name: 'pendingBooking', type: 'Session storage', purpose: 'Holds a booking you started while you sign in to finish it', kept: 'Until you close the tab' },
    { name: 'i18nextLng', type: 'Local storage', purpose: 'Remembers the language you chose', kept: 'Until you clear it' },
    { name: 'locappoint_mode', type: 'Local storage', purpose: 'Opens the side you used last: Booking or My business', kept: 'Until you clear it' },
    { name: 'locappoint_tour_done', type: 'Local storage', purpose: 'Remembers that you have seen the dashboard tour', kept: 'Until you clear it' },
    { name: 'locappoint_push_asked', type: 'Local storage', purpose: 'Remembers that we asked about notifications, so we ask once', kept: 'Until you clear it' },
    { name: 'locappoint_first_seen', type: 'Local storage', purpose: 'Remembers the day you first used LocAppoint in this browser, so we never ask about notifications on the first visit', kept: 'Until you clear it' },
    { name: 'firebase-messaging-database, firebase-installations-database', type: 'IndexedDB', purpose: 'Only once you turn on notifications in a browser: lets Google Firebase deliver them', kept: 'Until you turn notifications off or clear site data' },
    { name: 'locappoint_reloaded_at', type: 'Session storage', purpose: 'Reloads the page once after we release an update, and never twice in a row', kept: 'Until you close the tab' },
]

const sections = [
    {
        id: 'what',
        label: 'What this covers',
        body: (
            <>
                <p>Websites can store small pieces of information on your device, in cookies or in similar places such as your browser&apos;s local storage. The law treats them the same way. We use the word &ldquo;storage&rdquo; for all of them.</p>
                <p>We do not use advertising cookies, and we do not let other companies track you across sites.</p>
            </>
        ),
    },
    {
        id: 'main-site',
        label: 'locappoint.com',
        body: (
            <>
                <p>The main site uses essential storage only. It is needed for the site to work, so we do not ask for consent.</p>
                <StorageTable rows={ESSENTIAL_APP} />
                <p>If you choose to sign in with Google or Apple, you are taken to that provider, which applies its own cookie policy.</p>
            </>
        ),
    },
    {
        id: 'page-counts',
        label: 'Visit counts',
        body: (
            <>
                <p>Business pages count visits without cookies or any other storage on your device. Each open, booking started and time picked adds one to a daily total for that business, split only by source and by phone or computer.</p>
                <p>The public pages of locappoint.com are counted the same way: each page seen adds one to a daily total, by source, phone or computer, and country. Signed-in screens are not counted.</p>
                <p>Nothing is stored on your device and nothing identifies you, so there is nothing to consent to.</p>
            </>
        ),
    },
    {
        id: 'fonts',
        label: 'Fonts',
        body: (
            <p>Our fonts are served from our own servers, so loading a page does not send your IP address to a font provider.</p>
        ),
    },
    {
        id: 'choices',
        label: 'Clearing storage',
        body: (
            <>
                <p>You can clear stored data in your browser settings. If you clear essential storage, you will be signed out and your language choice will be reset.</p>
                <p>Questions: <a href={`mailto:${LEGAL_ENTITY.email}`}>{LEGAL_ENTITY.email}</a>. More about how we handle data is in our <Link to="/privacy">Privacy Policy</Link>.</p>
            </>
        ),
    },
]

const Cookies = () => (
    <LegalLayout
        title="Cookie Policy"
        lede="Every piece of information our sites store on your device, what it does, and how long it stays."
        sections={sections}
    />
)

export default Cookies
