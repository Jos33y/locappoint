import { useState } from 'react'
import { Check, Copy, MessageCircle, QrCode, Share2 } from 'lucide-react'
import { pageUrl, publicHost } from '../../services/links'
import { isNative, shareLink } from '../../services/native'
import { Button } from '../ui'

// The booking link on one line, never broken in two, with copy and share beside it. On a narrow card
// the buttons drop under the link and share the width, so none runs out of its card.
// nav1: every place that shares the link offers the QR poster too, so it is never only in one page.
const ShareLink = ({ business, onPoster = null }) => {
    const [copied, setCopied] = useState(false)
    const link = pageUrl(business.slug)

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(link)
            setCopied(true)
            setTimeout(() => setCopied(false), 2000)
        } catch {
            setCopied(false)
        }
    }

    return (
        <div className="biz-share">
            <p className="biz-share__intro">Clients book you at</p>
            <div className="biz-share__row">
            <p className="biz-share__link" title={link}>
                <span className="biz-share__host">{publicHost()}/</span><span className="biz-share__slug">{business.slug}</span>
            </p>
            <div className="biz-share__actions">
                <Button variant="secondary" size="sm" icon={copied ? Check : Copy} onClick={copy}>
                    {copied ? 'Copied' : 'Copy link'}
                </Button>
                <Button
                    variant="secondary"
                    size="sm"
                    icon={MessageCircle}
                    href={`https://wa.me/?text=${encodeURIComponent(`Book with ${business.business_name}: ${pageUrl(business.slug, 'wa')}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    WhatsApp
                </Button>
                {onPoster && (
                    <Button variant="secondary" size="sm" icon={QrCode} onClick={onPoster} className="biz-share__poster">
                        QR poster
                    </Button>
                )}
                {isNative() && (
                    <Button variant="secondary" size="sm" icon={Share2} onClick={() => shareLink({ title: business.business_name, text: `Book with ${business.business_name}`, url: link }).catch(() => {})}>
                        More
                    </Button>
                )}
            </div>
            </div>
        </div>
    )
}

export default ShareLink
