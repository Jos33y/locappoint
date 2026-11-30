import { Skeleton } from '../ui'
import { CallBrandBar } from './CallBrand'

const initials = (name) => String(name || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase()

// While the room is looked up: the lobby's own shape, so nothing jumps when it arrives.
export const LobbySkeleton = () => (
    <div className="lc-call" aria-busy="true">
        <CallBrandBar />
        <p className="lc-call__sr" role="status">Opening the room</p>
        <header className="lc-call__top" aria-hidden="true">
            <span className="lc-call__back"><Skeleton width={20} height={20} radius={6} /></span>
            <span className="lc-call__top-what lc-call__skel-lines">
                <Skeleton width="46%" height={14} />
                <Skeleton width="30%" height={12} />
            </span>
            <Skeleton width={56} height={28} radius={999} />
        </header>
        <main className="lc-call__lobby" aria-hidden="true">
            <div className="lc-call__preview lc-call__preview--skel"><Skeleton width={112} height={112} circle /></div>
            <div className="lc-call__side">
                <Skeleton height={52} radius={16} />
                <Skeleton width="52%" height={13} />
                <Skeleton height={62} radius={16} />
                <div className="lc-call__go">
                    <Skeleton height={52} radius={999} />
                </div>
            </div>
        </main>
    </div>
)

// Between Join now and the call: who you are about to see, while the camera and microphone start.
export const Connecting = ({ name }) => {
    const first = String(name || '').trim().split(/\s+/)[0]
    return (
        <div className="lc-call lc-call--connecting">
            <CallBrandBar />
            <main className="lc-call__connect" role="status">
                <span className="lc-call__connect-face" aria-hidden="true">
                    <span className="lc-call__connect-ring" />
                    {initials(name) || ''}
                </span>
                <h1 className="lc-call__notice-title">{first ? `Connecting you to ${first}` : 'Connecting you'}</h1>
                <p className="lc-call__notice-text">Allow your camera and microphone if your browser asks.</p>
            </main>
        </div>
    )
}
