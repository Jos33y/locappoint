// A section opens with what it is about, in words; no labels above titles.
// level: 1 when the section is the page itself (/pricing).
const Head = ({ id, title, lede, big = false, level = 2 }) => {
    const H = level === 1 ? 'h1' : 'h2'
    return (
        <header className={`lc-home-head${big ? ' is-big' : ''}`}>
            <H className="lc-home-head__title" id={id}>{title}</H>
            {lede && <p className="lc-home-head__lede">{lede}</p>}
        </header>
    )
}

export default Head
