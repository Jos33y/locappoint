import { Link } from 'react-router-dom'
import LegalLayout from './LegalLayout'
import { LEGAL_ENTITY, orPending } from '../../../constants/legalEntity'

const sections = [
    {
        id: 'who-we-are',
        label: 'Who we are',
        body: (
            <>
                <p>LocAppoint is a booking platform for local service businesses. The operating company is <strong>{orPending(LEGAL_ENTITY.legalName)}</strong>. Full company details are on the <Link to="/legal/notice">Legal Notice</Link>.</p>
                <p>We have two roles, depending on the data:</p>
                <ul className="legal__list">
                    <li><strong>Controller</strong> for your account, your business profile, anything you send us through the contact form, and anything you sent through our former waitlist and partnership forms.</li>
                    <li><strong>Processor</strong> for the booking records a business keeps about its own clients. The business decides why that data is used; we handle it on its behalf under our <Link to="/legal/dpa">Data Processing Agreement</Link>.</li>
                </ul>
            </>
        ),
    },
    {
        id: 'what-we-collect',
        label: 'What we collect',
        body: (
            <>
                <ul className="legal__list">
                    <li><strong>Account.</strong> Name, email address, phone number, password (stored hashed by our authentication provider), account type (business or client) and preferred language. If you sign in with Google or Apple, we receive your name, email address and an account identifier from that provider.</li>
                    <li><strong>Business profile.</strong> Business name, public web address, category, city, address, description, services, prices, working hours and images you upload. This information is public on your business page. Your business phone, WhatsApp and email are not: they are never shown to clients, and we use them only to reach you about your bookings and your account.</li>
                    <li><strong>Bookings.</strong> The business, service, date and time, the client&apos;s name and contact details, and any notes added to the booking.</li>
                    <li><strong>Forms.</strong> Our former waitlist (closed November 2026): email address, whether you are a business or a client, business type, city and name if you gave them. Partnership application, from the same former site: name, email, phone, category, business name, city, country and your message. Contact form: name, email, phone if given, subject and message.</li>
                    <li><strong>Searches.</strong> When you search for a service on LocAppoint, on the website, in the app or on WhatsApp: the words, the city and area or a map point rounded to about 1 km, how many people, and how many results we found; your country, from our hosting provider's lookup of your connection or from your WhatsApp number's country code, and your device's time zone. If you are signed in, the search is linked to your account. No IP address or exact address is kept.</li>
                    <li><strong>Who reads it.</strong> When you search in your own words, Claude, from Anthropic, reads them to pick out the service, the day, the time and the place. Under its commercial terms, Anthropic does not use them to train its models.</li>
                    <li><strong>Tell me when.</strong> If you ask us to tell you when someone offers what you searched for, or when LocAppoint opens in your country: the email or WhatsApp number you give us, with that search.</li>
                    <li><strong>Server logs.</strong> Our hosting server records IP addresses and requests to keep the service secure and working.</li>
                    <li><strong>Business page counts.</strong> How many times each business page is opened, a booking is started and a time is picked, per day, by source (such as Instagram or a QR code) and by phone or computer. No identifier, cookie or IP address is kept, so a count cannot be traced back to you.</li>
                    <li><strong>Site visit counts.</strong> How many times each public page of locappoint.com is seen, per day, by where the visit came from (such as a search engine or WhatsApp), phone or computer, and country, and whether the visit went on to open a business page or book. Nothing is stored on your device. To count visitors per day we keep, for that day only, a one-way hash of your connection made with a key that is replaced every day and deleted the next night, so a visitor cannot be recognised from one day to the next. Signed-in screens are not counted.</li>
                    <li><strong>Abuse limits.</strong> To stop floods of fake bookings and form spam, we count requests per connection for up to 2 days. We store a one-way hash of the IP address, not the address itself.</li>
                    <li><strong>Calls and chat in a booking.</strong> The messages written in a booking&apos;s chat, who wrote them and when, and who has read them. Files shared in the chat (PDFs and photos), who shared them, and the result of our automatic check. For calls: that a call room was opened for the booking, and the email addresses of guests invited to it. Calls are never recorded; we do not keep what is said or shown, or who joined.</li>
                    <li><strong>Work gallery photos.</strong> Photos a business adds to show its work, the service each one shows, and the result of our automatic check: the text read in the photo and whether it is fit to show. If you report a photo, the reason you picked and, if you are signed in, your account.</li>
                    <li><strong>Browser notifications.</strong> If you turn notifications on in a browser, the browser gives us a delivery token from Google Firebase Cloud Messaging, which we keep until you turn notifications off, sign out, or the browser stops accepting them. No tracking or analytics comes with it.</li>
                    <li><strong>Crash reports.</strong> When the app fails on your device, it sends the error message, the page, the browser type and, if you are signed in, your account identifier, so we can fix it.</li>
                </ul>
            </>
        ),
    },
    {
        id: 'how-we-use',
        label: 'How we use it, and why we are allowed to',
        body: (
            <>
                <p>Each use has a legal basis under Article 6 of the GDPR:</p>
                <ul className="legal__list">
                    <li><strong>Running your account and bookings</strong>, including confirmations and reminders by email and on WhatsApp, and answering you when you book with us on WhatsApp. Basis: performing our contract with you.</li>
                    <li><strong>Publishing business pages.</strong> Basis: our contract with the business.</li>
                    <li><strong>Following up on waitlist and partnership applications.</strong> Basis: steps you asked us to take before a contract.</li>
                    <li><strong>Replying to contact messages.</strong> Basis: our legitimate interest in answering people who write to us.</li>
                    <li><strong>Search records</strong>, to see where people want LocAppoint and which businesses to bring on. Basis: our legitimate interest in growing the service where it is needed.</li>
                    <li><strong>Tell me when.</strong> Basis: your request.</li>
                    <li><strong>Reading a booking chat when a problem is reported</strong>, only if the person reporting chose to share it. Basis: our legitimate interest in settling disputes fairly and keeping people safe.</li>
                    <li><strong>Checking work gallery photos</strong> for unsafe content and for contact details written in them, before they are shown. Basis: our legitimate interest in keeping business pages safe and keeping contact inside bookings.</li>
                    <li><strong>Security, fraud and abuse prevention</strong>, including server logs. Basis: our legitimate interest in keeping the platform safe.</li>
                    <li><strong>Meeting legal duties</strong>, such as tax records once billing starts or lawful requests from authorities. Basis: legal obligation.</li>
                </ul>
                <p>We do not sell personal data, we do not show advertising, and we do not make decisions about you by automated means that have legal or similarly significant effects.</p>
            </>
        ),
    },
    {
        id: 'bookings',
        label: 'When you book a business',
        body: (
            <>
                <p>When you book an appointment, the business you book with receives your name and the booking details so it can provide the service. If you found the business through LocAppoint, your phone number and email stay private: the business reaches you through the booking&apos;s chat, and sees your number only if you choose to share it there. A business that books you in itself, for example when you call or walk in, already has the details you gave it. That business is responsible for how it uses what it receives. We keep and process the booking on its behalf.</p>
                <p>For questions about a specific booking, contact the business first. You can also write to us and we will pass your request on.</p>
            </>
        ),
    },
    {
        id: 'whatsapp',
        label: 'When you message us on WhatsApp',
        body: (
            <>
                <p>You can find and book businesses by sending a message to LocAppoint on WhatsApp. Businesses can also get their booking news there.</p>
                <ul className="legal__list">
                    <li><strong>What we receive.</strong> Your phone number, your WhatsApp profile name, the messages you send us and the booking details in the conversation, such as the service, the time and, for a visit at your place, the address you give. We do not see your contacts, your other chats or your status.</li>
                    <li><strong>Who handles it.</strong> Meta (WhatsApp) carries the messages between you and us. Our booking assistant reads your messages to answer and to suggest free times, using Anthropic&apos;s Claude. It books only after you say yes. Under its commercial terms, Anthropic does not use these messages to train its models. Both are listed on the <Link to="/legal/subprocessors">Sub-processors</Link> page.</li>
                    <li><strong>Why we are allowed to.</strong> To take and manage the booking you ask for (our contract with you) and to answer problems you report (our legitimate interest in helping you).</li>
                    <li><strong>How long we keep it.</strong> Messages are kept for 90 days, then deleted automatically every night. A booking you make stays with the business as any other booking does.</li>
                    <li><strong>Stopping.</strong> Send STOP and we send you nothing more on WhatsApp. Send START to turn it back on.</li>
                    <li><strong>Deleting it sooner.</strong> Write to <a href={`mailto:${LEGAL_ENTITY.email}?subject=${encodeURIComponent('Delete my WhatsApp data')}`}>{LEGAL_ENTITY.email}</a> with your WhatsApp number and we delete your messages and contact details within 30 days. <Link to="/legal/delete-account">More on deleting your data</Link>.</li>
                </ul>
            </>
        ),
    },
    {
        id: 'calls-and-chat',
        label: 'Calls and chat in a booking',
        body: (
            <>
                <p>A booking can have a call and a chat between the client and the business. Both belong to that one booking.</p>
                <ul className="legal__list">
                    <li><strong>Calls.</strong> Calls run through Cloudflare. They are never recorded, transcribed or summarised, and we keep no copy of what is said or shown. We keep only that a call room existed for the booking. Either side can invite guests by email, up to two per booking; a guest&apos;s email and link are kept so the invitation works.</li>
                    <li><strong>Calls for a visit.</strong> For a visit at the business or at your place, either of you can call the other through LocAppoint, audio only, from 2 hours before until 1 hour after, without either phone number. A call rings the other side in LocAppoint if they have it open, and with a notification on their phone or browser, and leaves a note in the booking chat that you called. We keep that a call rang, when, and whether it was answered, put off or missed; a missed call shows in the other side&apos;s notifications.</li>
                    <li><strong>Who can read the chat.</strong> The client, the business owner and the staff member assigned to the booking. Nobody at LocAppoint reads it, with one exception below.</li>
                    <li><strong>When Support can read it.</strong> Only when you report a problem from the chat and leave &quot;Let Support read this chat&quot; switched on. That permission covers that report only. Every time someone at LocAppoint opens the chat, we write down who and when.</li>
                    <li><strong>Contact details stay out.</strong> Before a message is sent, it is checked automatically for phone numbers, emails and links to other apps, and a message with them is not sent. This is a check by software; nobody reads your messages for it. Either of you can choose to share your own number in a booking; we record who shared it, and when. If someone presses Send on a message the check held back, we note that it happened: the booking, which side, what kind of detail (a number, an email, a handle or a link) and when, at most once a minute. We never keep the words. Our team uses these notes to see whether bookings are being taken off LocAppoint, and when a chat is shared with a report, Support sees the notes for that booking beside it.</li>
                    <li><strong>Files in the chat.</strong> Either of you can share PDFs and photos in the chat, up to 10 MB each and 20 for a booking. Each file is kept private and checked before the other side sees it: Claude, from Anthropic, reads the text in it and says whether it is fit to share, and our contact check runs on that text. A file with contact details, or one that is not fit to share, is not sent and is deleted at once; only the sender is told. Files are labelled with who shared them. A guest invited to the call can open the booking&apos;s files only while the call is on.</li>
                    <li><strong>Notifications.</strong> When a message arrives we may tell you by push notification, with the sender&apos;s name and the start of the message, or by email or WhatsApp, which say only that there is a new message, never what it says.</li>
                    <li><strong>How long we keep it.</strong> The chat closes 24 hours after the booked time ends and is deleted 90 days after it closes. The record of who read it goes with it. Files in the chat are deleted 90 days after the booking, or later only while a Support ticket about that booking is open; you can still open them until then, but nothing can be added once the chat has closed. Guest invitations are deleted 90 days after they were sent.</li>
                </ul>
            </>
        ),
    },
    {
        id: 'gallery',
        label: 'Work gallery photos',
        body: (
            <>
                <p>A business can show up to 12 photos of its work on its page.</p>
                <ul className="legal__list">
                    <li><strong>Checked before they are shown.</strong> Each photo is kept private until it passes an automatic check. Claude, from Anthropic, reads the text in the photo and says whether it is fit for a public page and whether it shows a way to reach the business; our own rules, the same as the booking chat, also look at that text for a phone number, an email or a social handle. If either finds contact details, or the photo is not safe, it is not shown, and the business is told why. Under its commercial terms, Anthropic does not use these photos to train its models.</li>
                    <li><strong>Seen by our team.</strong> A new business&apos;s first photos, a photo the check is unsure about, a photo the business asks us to look at again, and a photo someone reports are seen by our staff, who approve or stop it. Every decision is kept with who made it and when.</li>
                    <li><strong>Photos of people.</strong> A business may only add photos it has the right to show, of its own work, with the consent of anyone recognisable in them. A person in a photo can ask the business, or us, to take it down.</li>
                    <li><strong>How long we keep them.</strong> A photo stays while it is on the page. When the business deletes it, both copies are deleted at once, and our record of the check 90 days later.</li>
                </ul>
            </>
        ),
    },
    {
        id: 'sharing',
        label: 'Who we share data with',
        body: (
            <>
                <ul className="legal__list">
                    <li><strong>Service providers</strong> who host and run the platform for us. Each one is listed, with its purpose and location, on the <Link to="/legal/subprocessors">Sub-processors</Link> page.</li>
                    <li><strong>The businesses you book with</strong>, as described above.</li>
                    <li><strong>Sign-in providers</strong> (Google, Apple) when you choose to sign in with them.</li>
                    <li><strong>Authorities</strong> when the law requires it.</li>
                </ul>
            </>
        ),
    },
    {
        id: 'transfers',
        label: 'International transfers',
        body: (
            <p>Some providers process data outside the European Economic Area, for example in the United States. Where that happens we rely on an adequacy decision from the European Commission, such as the EU-US Data Privacy Framework where the provider is certified, or on the Commission&apos;s Standard Contractual Clauses. The location of each provider is on the <Link to="/legal/subprocessors">Sub-processors</Link> page.</p>
        ),
    },
    {
        id: 'retention',
        label: 'How long we keep data',
        body: (
            <ul className="legal__list">
                <li><strong>Accounts.</strong> While the account is open. You can delete it yourself in the app or on the website, and it is deleted straight away; <Link to="/legal/delete-account">how it works</Link>. Records the law requires us to keep longer, such as billing records (10 years under Portuguese tax law), are kept for that period.</li>
                <li><strong>Bookings.</strong> While the business account is open, or until the business deletes them.</li>
                <li><strong>Waitlist signups.</strong> 24 months from signup, unless you create an account.</li>
                <li><strong>Partnership and contact messages.</strong> 24 months from your last message.</li>
                <li><strong>Waitlist analytics.</strong> 13 months.</li>
                <li><strong>Searches.</strong> 13 months.</li>
                <li><strong>Tell me when.</strong> 24 months at most. Ask us at any time and we remove it.</li>
                <li><strong>WhatsApp messages.</strong> 90 days, then deleted automatically every night.</li>
                <li><strong>Booking chats.</strong> 90 days after the chat closes (it closes 24 hours after the booked time ends). The record of Support reads is deleted with the chat. Notes of messages the contact check held back: 12 months.</li>
                <li><strong>Files in booking chats.</strong> 90 days after the booking, unless a Support ticket about the booking is still open, then when it closes. A file the check did not send: at once.</li>
                <li><strong>Calls.</strong> Never recorded. That a call room existed: 90 days. Guest invitations: 90 days.</li>
                <li><strong>Work gallery photos.</strong> While they are on the page. A deleted photo&apos;s files at once; the record of its check after 90 days. Photo reports: 12 months after we act on them.</li>
                <li><strong>Email and notification records.</strong> Names and email addresses are removed after 90 days; we keep a note that the message was sent so it is never sent twice.</li>
                <li><strong>Crash reports.</strong> 60 days from the last time the error happened.</li>
                <li><strong>Abuse limit counts.</strong> 2 days.</li>
                <li><strong>Server logs.</strong> 90 days.</li>
            </ul>
        ),
    },
    {
        id: 'rights',
        label: 'Your rights',
        body: (
            <>
                <p>You can ask us to give you a copy of your data, correct it, delete it, restrict or object to how we use it, or send it to another service in a machine-readable format. Where we rely on consent, you can withdraw it at any time without affecting what happened before.</p>
                <p>Write to <a href={`mailto:${LEGAL_ENTITY.email}`}>{LEGAL_ENTITY.email}</a>. We reply within one month. We may ask you to confirm your identity first.</p>
            </>
        ),
    },
    {
        id: 'cookies',
        label: 'Cookies and device storage',
        body: (
            <p>LocAppoint uses essential storage only, for example to keep you signed in. The full list is in our <Link to="/legal/cookies">Cookie Policy</Link>.</p>
        ),
    },
    {
        id: 'security',
        label: 'Security',
        body: (
            <p>Data travels over encrypted connections. Access to the database is restricted by row-level security rules, so each account can reach only its own data, and staff access is limited to what the work needs. No system is perfectly secure; if a breach affects you, we will tell you as the law requires.</p>
        ),
    },
    {
        id: 'children',
        label: 'Children',
        body: (
            <p>LocAppoint is not directed at children under 16, and we do not knowingly collect their data. If you believe a child has given us personal data, contact us and we will delete it.</p>
        ),
    },
    {
        id: 'changes',
        label: 'Changes to this policy',
        body: (
            <p>The date at the top shows the latest version. For significant changes, we tell account holders by email or in the platform before the change takes effect.</p>
        ),
    },
    {
        id: 'complaints',
        label: 'Complaints',
        body: (
            <>
                <p>If you think we have handled your data wrongly, please tell us first so we can fix it. You also have the right to complain to the Portuguese data protection authority:</p>
                <p className="legal__address">
                    <strong>CNPD</strong> (Comissão Nacional de Proteção de Dados)<br />
                    Av. D. Carlos I, nº 134, 1º<br />
                    1200-651 Lisboa, Portugal<br />
                    <a href="https://www.cnpd.pt" target="_blank" rel="noopener noreferrer">cnpd.pt</a>
                </p>
            </>
        ),
    },
]

const Privacy = () => (
    <LegalLayout
        title="Privacy Policy"
        lede="What we collect, why, who sees it, and how to control it. Written to be read, not skimmed past."
        sections={sections}
    />
)

export default Privacy
