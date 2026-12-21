// content3: the first screen of Guides, Help and the blog, in the home page's voice: the dawn glow,
// a big two-line title with its second line in amber, a lede, room for a search, and a drawing beside it.
const LearnHero = ({ id, title, accent, lede, art = null, children }) => (
    <section className="lc-learn-hero" aria-labelledby={id}>
        <div className="lc-learn-hero__glow" aria-hidden="true" />
        <div className={`lc-home__wrap lc-learn-hero__inner${art ? ' has-art' : ''}`}>
            <div className="lc-learn-hero__copy">
                <h1 className="lc-learn-hero__title" id={id}>
                    {title}{accent && <> <span>{accent}</span></>}
                </h1>
                {lede && <p className="lc-learn-hero__lede">{lede}</p>}
                {children}
            </div>
            {art && <div className="lc-learn-hero__art" aria-hidden="true">{art}</div>}
        </div>
    </section>
)

export default LearnHero
