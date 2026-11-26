import Head from './Head'
import { FeatureArt } from './FeatureArt'
import { FEATURES } from './content'
import './Features.css'

// Everything a business gets, by what it does for them: four groups, each feature with its drawing.
const Features = () => (
    <section className="lc-home-section" id="features" aria-labelledby="lc-feat-title">
        <div className="lc-home__wrap">
            <Head id="lc-feat-title" title="Everything you get" lede="All of it from the first day, free during the beta. No add-ons to buy and no plan to upgrade." big />
            {FEATURES.map((group) => (
                <div className="lc-feat" key={group.key} aria-labelledby={`lc-feat-${group.key}`}>
                    <header className="lc-feat__head">
                        <h3 id={`lc-feat-${group.key}`}>{group.title}</h3>
                        <p>{group.lede}</p>
                    </header>
                    <ul className="lc-feat__grid">
                        {group.items.map((f) => (
                            <li className="lc-feat__card" key={f.key}>
                                <span className="lc-feat__well"><FeatureArt name={f.key} /></span>
                                <h4>{f.title}</h4>
                                <p>{f.text}</p>
                            </li>
                        ))}
                    </ul>
                </div>
            ))}
        </div>
    </section>
)

export default Features
