import { useEffect, useState } from 'react'
import { Bot, Copy, Link2, MapPin, MessageCircle, QrCode as QrIcon } from 'lucide-react'
import { useWorkspace } from '../../components/business/WorkspaceContext'
import PosterSheet from '../../components/business/PosterSheet'
import { Button, Card, Stat, Status } from '../../components/ui'
import '../../styles/business/support.css'
import { pageUrl } from '../../services/links'
import { bookOnWhatsApp, loadBookNumber, showNumber } from '../../services/whatsapp'
import HubTabs from '../../components/business/HubTabs'

const Channels = () => {
    const { business, notify } = useWorkspace()
    const link = pageUrl(business.slug)
    const [poster, setPoster] = useState(false)
    // contact1: WhatsApp is live when LocAppoint's WhatsApp takes bookings (the same check as the
    // Book on WhatsApp button on business pages) and this business is taking bookings.
    const [waNumber, setWaNumber] = useState(null)
    useEffect(() => {
        let gone = false
        loadBookNumber().then((n) => { if (!gone) setWaNumber(n || null) })
        return () => { gone = true }
    }, [])
    const waLive = Boolean(waNumber) && business.is_active !== false
    const waLink = waLive ? bookOnWhatsApp(waNumber, business.business_name, business.slug) : null

    const copy = async (text = link) => {
        try {
            await navigator.clipboard.writeText(text)
            notify('Link copied')
        } catch {
            notify('Copy did not work. Select the link and copy it.')
        }
    }

    const channels = [
        {
            key: 'link',
            icon: Link2,
            name: 'Your booking link',
            body: 'Clients open your page, pick a service and a time, and book. Put it in your Instagram bio and WhatsApp status, and print the QR poster for the counter.',
            status: { tone: 'success', label: 'Live' },
            action: (
                <>
                    <Button variant="secondary" icon={Copy} onClick={() => copy()}>Copy link</Button>
                    <Button variant="secondary" icon={QrIcon} onClick={() => setPoster(true)}>QR poster</Button>
                </>
            ),
            detail: link.replace(/^https?:\/\//, ''),
        },
        {
            key: 'whatsapp',
            icon: MessageCircle,
            name: 'WhatsApp',
            body: waLive
                ? `Clients message LocAppoint on WhatsApp, say what they need and when, and our assistant books you. Your own number stays private.`
                : 'Clients will book by sending a message to LocAppoint on WhatsApp. No app, no form.',
            status: waLive ? { tone: 'success', label: 'Live' } : { tone: 'neutral', label: business.is_active === false ? 'Paused' : 'Planned' },
            action: waLive ? <Button variant="secondary" icon={Copy} onClick={() => copy(waLink)}>Copy WhatsApp link</Button> : null,
            detail: waLive ? `LocAppoint on WhatsApp, ${showNumber(waNumber)}` : null,
        },
        {
            key: 'google',
            icon: MapPin,
            name: 'Google Maps and Search',
            body: 'A Book button on your Google listing that opens your LocAppoint page.',
            status: { tone: 'neutral', label: 'Planned' },
        },
        {
            key: 'ai',
            icon: Bot,
            name: 'Claude, ChatGPT and Gemini',
            body: 'Clients will ask their AI assistant for a barber nearby on Saturday, and book you right there.',
            status: { tone: 'neutral', label: 'Planned' },
        },
    ]

    const live = channels.filter((c) => c.status.tone === 'success').length

    return (
        <div className="biz-page lc-channels">
            <header className="biz-page__head">
                <div>
                    {/* nav1: Channels is Share: the link, the poster, and every place clients can book you. */}
                    <h1 className="biz-page__title">Share</h1>
                    <p className="biz-page__sub">Your link, your QR poster, and everywhere clients can book you.</p>
                </div>
                <Stat label="Live now" value={`${live} of ${channels.length}`} size="sm" animate={false} />
            </header>
            <HubTabs />

            <div className="lc-channels__list">
                {channels.map(({ key, icon: Icon, name, body, status, action, detail }) => (
                    <Card key={key} variant={status.tone === 'success' ? 'raised' : 'flat'} padding="md" className="lc-channel">
                        <span className={`lc-channel__icon${status.tone === 'success' ? ' is-live' : ''}`}><Icon size={22} aria-hidden="true" /></span>
                        <div className="lc-channel__main">
                            <div className="lc-channel__head">
                                <h2 className="ui-heading">{name}</h2>
                                <Status tone={status.tone} size="sm">{status.label}</Status>
                            </div>
                            <p className="lc-channel__body">{body}</p>
                            {detail && <p className="lc-channel__detail">{detail}</p>}
                        </div>
                        {action && <div className="lc-channel__action">{action}</div>}
                    </Card>
                ))}
            </div>
            <PosterSheet open={poster} onClose={() => setPoster(false)} business={business} link={link} qrLink={pageUrl(business.slug, 'qr')} notify={notify} />
        </div>
    )
}

export default Channels
