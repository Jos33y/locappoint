import { Check, House, Phone, Store, Video } from 'lucide-react'
import { menuPrice } from '../../../services/business'

// how1: in person, at the client's place or online, chosen by the client and never preset.
const voiceOnly = (service) => Array.isArray(service?.call_ways) && service.call_ways.length > 0 && !service.call_ways.includes('video')

export const howWords = (mode, business, service, currency) => {
    if (mode === 'online') {
        const voice = voiceOnly(service)
        return {
            Icon: voice ? Phone : Video,
            name: 'Online',
            line: service?.call_via === 'link' ? 'They send you a meeting link' : `${voice ? 'Voice' : 'Video'} call through LocAppoint`,
            short: `Online, ${voice ? 'voice' : 'video'} call`,
        }
    }
    if (mode === 'at_client') {
        const fee = Number(service?.travel_fee) || 0
        return {
            Icon: House,
            name: 'At your place',
            line: fee > 0 ? `They come to you. Travel fee ${menuPrice(fee, currency)}` : 'They come to you.',
            short: 'At your place',
        }
    }
    return {
        Icon: Store,
        name: `At ${business.business_name}`,
        line: [business.address?.trim(), business.city].filter(Boolean).join(', '),
        short: `At ${business.business_name}`,
    }
}

export const HowPick = ({ modes, value, onChange, business, service, currency }) => (
    <section className="lc-how" aria-labelledby="lc-how-title">
        <h3 id="lc-how-title" className="lc-how__title">How do you want it?</h3>
        <div className="lc-how__list" role="radiogroup" aria-labelledby="lc-how-title">
            {modes.map((m) => {
                const { Icon, name, line } = howWords(m, business, service, currency)
                const on = value === m
                return (
                    <button
                        key={m}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        className={`lc-how__opt${on ? ' is-on' : ''}`}
                        onClick={() => onChange(m)}
                    >
                        <span className="lc-how__icon"><Icon size={20} aria-hidden="true" /></span>
                        <span className="lc-how__text">
                            <span className="lc-how__name">{name}</span>
                            {line && <span className="lc-how__line">{line}</span>}
                        </span>
                        <span className="lc-how__tick" aria-hidden="true">{on && <Check size={16} strokeWidth={3} />}</span>
                    </button>
                )
            })}
        </div>
    </section>
)

export const HowLine = ({ mode, business, service, currency, onChange }) => {
    const { Icon, short } = howWords(mode, business, service, currency)
    return (
        <p className="lc-how-line">
            <Icon size={16} aria-hidden="true" />
            <b>{short}</b>
            <button type="button" className="lc-how-line__change" onClick={onChange}>Change</button>
        </p>
    )
}
