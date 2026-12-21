import { NEXT_FIX, NEXT_SWITCH, SLIP, UPDATED } from './content'

const count = (key, state) => SLIP.find((s) => s.key === key).lines.filter((l) => !state || l.state === state).length

const Hero = () => {
    const stats = [
        { label: 'Countries live', value: '2', of: 'of 2', note: 'Portugal and Nigeria, every state and district' },
        { label: 'Launch fixes done', value: String(count('code', 'done')), of: `of ${count('code')}`, note: NEXT_FIX },
        { label: 'Switch-ons done', value: String(count('switch', 'done')), of: `of ${count('switch')}`, note: NEXT_SWITCH },
    ]
    return (
        <section className="lc-st-hero reveal" aria-labelledby="lc-st-hero-title">
            <div className="lc-st-hero__glow" aria-hidden="true" />
            <p className="lc-st-hero__eyebrow">
                Status <span aria-hidden="true">/</span> updated <time className="js-relative" dateTime={UPDATED.iso}>{UPDATED.label}</time>
            </p>
            <h1 className="lc-st-hero__title" id="lc-st-hero-title">
                Two countries live. <em>The app stores are next.</em>
            </h1>
            <p className="lc-st-hero__lede">
                Businesses join anywhere in Portugal and Nigeria. Clients search from where they are, on the web and on WhatsApp, pay at the visit in Portugal and ahead in Nigeria, and owners run their day from the app. Calls and chat inside a booking are built, Google Maps billing is on, and the Android app is in internal testing on Google Play. Left before launch: a clean-up pass, a full test run, Google Play review and the App Store, the English copy, then Portuguese.
            </p>
            <dl className="lc-st-hero__stats">
                {stats.map((s) => (
                    <div className="lc-st-stat" key={s.label}>
                        <dt>{s.label}</dt>
                        <dd>
                            <b>{s.value}</b>
                            {s.of && <span className="lc-st-stat__of">{s.of}</span>}
                            <small>{s.note}</small>
                        </dd>
                    </div>
                ))}
            </dl>
        </section>
    )
}

export default Hero
