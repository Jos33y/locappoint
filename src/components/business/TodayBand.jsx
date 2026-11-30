import { Button } from '../ui'
import CityPattern from '../brand/CityPattern'
import { LIGHT_WORLDS, patternOf } from '../brand/world'

// The shop's door sign: paper on two strings from a nail, turned for the hour (Open, Opens 09:00,
// Full, Closed, Back soon). It repeats what the status says, so screen readers skip it.
const DoorSign = ({ word, sub }) => (
    <span className="biz-sign" aria-hidden="true">
        <span className="biz-sign__nail" />
        <svg className="biz-sign__strings" viewBox="0 0 96 22" focusable="false">
            <path d="M48 1 L14 21 M48 1 L82 21" />
        </svg>
        <span className="biz-sign__card">
            <span className="biz-sign__word">{word}</span>
            {sub && <span className="biz-sign__sub">{sub}</span>}
        </span>
    </span>
)

// The top of Today: the business's own world under the light of the hour, its door sign, and the
// day's state said once (status), with one line on what comes next. A button only when the owner
// has to act. The pattern is brand art; the words keep the core palette.
// shut: after closing the cover is shorter and quieter, since the next day's panel does the work.
export const TodayBand = ({ business, daylight, hello, date, status, line, sign, action, shut = false }) => {
    const world = patternOf(business)
    return (
        <header className={`biz-dayhead biz-band is-${daylight.light}${LIGHT_WORLDS.has(world) ? ' is-paper' : ''}${shut ? ' is-shut' : ''}`}>
            <span className="biz-band__world" aria-hidden="true"><CityPattern world={world} centred size={32} /></span>
            <span className="biz-band__veil" aria-hidden="true" />
            <span className="biz-band__sun" aria-hidden="true" />
            {sign && <DoorSign word={sign.word} sub={sign.sub} />}
            <div className="biz-band__words">
                <p className="biz-dayhead__hello">{hello}{date && <span className="biz-dayhead__date">{date}</span>}</p>
                <h1 className="biz-dayhead__status">{status}</h1>
                {/* craft1 C5: the line keeps its room while the day loads, so the band does not grow. */}
                <p className="biz-dayhead__line">{line || '\u00a0'}</p>
                {action && (
                    <div className="biz-band__actions">
                        <Button to={action.to}>{action.label}</Button>
                    </div>
                )}
            </div>
        </header>
    )
}
