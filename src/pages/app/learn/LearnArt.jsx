// content3: the drawings for Guides, Help and the blog, in the same hand as the home page's features
// (FeatureArt): raised panels, ink bars, azure for what you tap, amber for what is done.

const RAISED = 'var(--lc-raised)'
const LINE = 'var(--lc-line-strong)'
const INK2 = 'var(--lc-ink-2)'
const INK3 = 'var(--lc-ink-3)'
const INK4 = 'var(--lc-ink-4)'
const AZURE = 'var(--azure)'
const AMBER = 'var(--signal)'
const CANVAS = 'var(--lc-canvas)'

const Bar = ({ x, y, w, h = 4, fill = INK2 }) => <rect x={x} y={y} width={w} height={h} rx={h / 2} fill={fill} />

const ART = {
    // A phone with three numbered steps, the second one being done.
    guides: () => (
        <>
            <rect x="52" y="6" width="56" height="88" rx="10" fill={RAISED} stroke={LINE} />
            <rect x="72" y="11" width="16" height="3" rx="1.5" fill={INK4} />
            {[0, 1, 2].map((i) => (
                <g key={i}>
                    <circle cx="64" cy={30 + i * 22} r="6" fill={i === 1 ? AZURE : CANVAS} stroke={i === 1 ? AZURE : LINE} />
                    <text x="64" y={33 + i * 22} textAnchor="middle" fontSize="8" fontWeight="600" fill={i === 1 ? CANVAS : INK2} fontFamily="Inter, sans-serif">{i + 1}</text>
                    <Bar x={74} y={26 + i * 22} w={i === 1 ? 26 : 22} fill={i === 1 ? INK2 : INK3} />
                    <Bar x={74} y={33 + i * 22} w={16} h={3} fill={INK4} />
                </g>
            ))}
            <path d="M64 36v10M64 58v10" stroke={LINE} strokeWidth="1.5" />
            <circle cx="118" cy="22" r="9" fill={AMBER} />
            <path d="M114 22l3 3 5-6" fill="none" stroke={CANVAS} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </>
    ),
    // A question, and the answer coming back.
    help: () => (
        <>
            <rect x="18" y="14" width="78" height="30" rx="12" fill={RAISED} stroke={LINE} />
            <text x="32" y="35" fontSize="16" fontWeight="700" fill={AZURE} fontFamily="Inter, sans-serif">?</text>
            <Bar x={46} y={24} w={40} fill={INK2} />
            <Bar x={46} y={32} w={28} h={3} fill={INK3} />
            <rect x="62" y="52" width="80" height="36" rx="12" fill={AZURE} />
            <Bar x={74} y={62} w={56} fill="var(--lc-on-accent)" />
            <Bar x={74} y={70} w={44} h={3} fill="var(--lc-on-accent)" />
            <Bar x={74} y={77} w={30} h={3} fill="var(--lc-on-accent)" />
            <circle cx="40" cy="70" r="10" fill={CANVAS} stroke={LINE} />
            <circle cx="40" cy="67" r="3" fill={INK3} />
            <path d="M34 76a6 5 0 0 1 12 0" fill={INK3} />
        </>
    ),
    // A post: the title, a figure in naira and a small table.
    blog: () => (
        <>
            <rect x="34" y="8" width="92" height="84" rx="8" fill={RAISED} stroke={LINE} />
            <rect x="34" y="8" width="92" height="12" rx="8" fill="var(--lc-lagos-indigo)" />
            <circle cx="44" cy="14" r="2" fill="var(--lc-lagos-ember)" />
            <circle cx="54" cy="14" r="2" fill="var(--lc-lagos-sand)" />
            <Bar x={44} y={28} w={58} h={5} fill={INK2} />
            <text x="44" y="52" fontSize="15" fontWeight="700" fill={AMBER} fontFamily="Inter, sans-serif">₦2,500</text>
            {[0, 1, 2].map((i) => (
                <g key={i}>
                    <rect x="44" y={60 + i * 9} width="72" height="7" rx="2" fill={i === 0 ? 'var(--lc-well)' : 'none'} stroke={LINE} strokeWidth="0.8" />
                    <Bar x={48} y={62 + i * 9} w={20} h={3} fill={INK3} />
                    <Bar x={92} y={62 + i * 9} w={18} h={3} fill={i === 0 ? INK3 : INK2} />
                </g>
            ))}
        </>
    ),
}

const LearnArt = ({ name, className = '' }) => {
    const Draw = ART[name]
    return (
        <svg className={`lc-feat-art ${className}`.trim()} viewBox="0 0 160 100" aria-hidden="true">
            {Draw ? <Draw /> : null}
        </svg>
    )
}

export default LearnArt
