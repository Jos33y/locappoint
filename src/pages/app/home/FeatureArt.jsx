import { PIN_BODY, PIN_RING } from '../../../components/common/PinMark'

// home4: one drawing per feature, in the house style: flat panels with 1px lines, ink bars for text,
// azure for the product, amber only where something is confirmed, the worlds' colours for real life
// (photos, places). Every drawing is 160 by 100. Keys match FEATURES and BEFORE in content.js.

const RAISED = 'var(--lc-raised)'
const LINE = 'var(--lc-line-strong)'
const INK2 = 'var(--lc-ink-2)'
const INK3 = 'var(--lc-ink-3)'
const INK4 = 'var(--lc-ink-4)'
const AZURE = 'var(--azure)'
const AMBER = 'var(--signal)'
const PAPER = 'var(--lc-paper)'
const PAPER_INK = 'var(--lc-paper-ink)'
const GREEN = 'var(--lc-success)'

const Panel = ({ x, y, w, h, r = 8, fill = RAISED, stroke = LINE }) => <rect x={x} y={y} width={w} height={h} rx={r} fill={fill} stroke={stroke} />
const Bar = ({ x, y, w, h = 4, fill = INK2 }) => <rect x={x} y={y} width={w} height={h} rx={h / 2} fill={fill} />
const Star = ({ x, y, s = 5, fill = AMBER }) => {
    const p = [...Array(10)].map((_, i) => {
        const r = i % 2 ? s * 0.45 : s
        const a = (Math.PI / 5) * i - Math.PI / 2
        return `${(x + r * Math.cos(a)).toFixed(2)},${(y + r * Math.sin(a)).toFixed(2)}`
    }).join(' ')
    return <polygon points={p} fill={fill} />
}
const Pin = ({ x, y, s = 0.12, fill = AZURE, head = AMBER }) => (
    <g transform={`translate(${x - 100 * s} ${y - 262 * s}) scale(${s})`}>
        <path d={PIN_RING} fill={fill} />
        <circle cx="100" cy="100" r="31" fill={head} />
        <path d={PIN_BODY} fill={fill} />
    </g>
)
const Check = ({ x, y, s = 1, stroke = GREEN }) => <path d={`M${x} ${y}l${3 * s} ${3 * s} ${6 * s}-${6 * s}`} fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />

// A photo: a world's colours as the scene, a soft hill and a sun, inside a white frame.
const Photo = ({ x, y, w, h, sky, land, sun, rot = 0 }) => (
    <g transform={`rotate(${rot} ${x + w / 2} ${y + h / 2})`}>
        <rect x={x} y={y} width={w} height={h} rx="4" fill={PAPER} />
        <rect x={x + 3} y={y + 3} width={w - 6} height={h - 6} rx="2" fill={sky} />
        <path d={`M${x + 3} ${y + h - 3} L${x + 3} ${y + h * 0.62} Q${x + w * 0.4} ${y + h * 0.38} ${x + w - 3} ${y + h * 0.66} L${x + w - 3} ${y + h - 3} Z`} fill={land} />
        <circle cx={x + w * 0.72} cy={y + h * 0.3} r={Math.min(w, h) * 0.1} fill={sun} />
    </g>
)

const ART = {
    gallery: () => (
        <>
            <Photo x={18} y={22} w={46} h={56} sky="var(--lc-porto-cobalt)" land="var(--lc-porto-porcelain)" sun="var(--lc-lisbon-eletrico)" rot={-8} />
            <Photo x={96} y={22} w={46} h={56} sky="var(--lc-lagos-lagoon)" land="var(--lc-lagos-sand)" sun="var(--lc-lagos-ember)" rot={8} />
            <Photo x={54} y={14} w={52} h={64} sky="var(--lc-lisbon-telha)" land="var(--lc-lisbon-fachada)" sun="var(--lc-lisbon-eletrico)" />
            {[0, 1, 2, 3].map((i) => <circle key={i} cx={68 + i * 8} cy={90} r="2" fill={i === 1 ? AZURE : INK4} />)}
        </>
    ),
    reviews: () => (
        <>
            <Panel x={20} y={14} w={120} h={34} />
            {[0, 1, 2, 3, 4].map((i) => <Star key={i} x={32 + i * 12} y={26} />)}
            <Bar x={28} y={36} w={84} fill={INK3} />
            <Panel x={36} y={56} w={104} h={30} fill="var(--lc-info-tint)" stroke="color-mix(in srgb, var(--azure) 50%, transparent)" />
            <Bar x={46} y={65} w={30} h={3} fill={AZURE} />
            <Bar x={46} y={73} w={70} fill={INK2} />
            <path d="M36 70 L28 70 L28 46" fill="none" stroke={LINE} strokeWidth="1.5" />
        </>
    ),
    badges: () => (
        <>
            <g transform="translate(36 22)">
                <circle cx="22" cy="22" r="22" fill="var(--lc-minho-gold)" />
                <circle cx="22" cy="22" r="16" fill="none" stroke="var(--lc-paper)" strokeWidth="1.5" strokeDasharray="2 3" />
                <Check x={15} y={22} s={1.3} stroke={PAPER_INK} />
            </g>
            <g transform="translate(82 22)">
                <circle cx="22" cy="22" r="22" fill="var(--lc-success-tint)" stroke={GREEN} strokeWidth="1.5" />
                <path d="M22 9 L33 14 V23 C33 30 28 35 22 37 C16 35 11 30 11 23 V14 Z" fill="none" stroke={GREEN} strokeWidth="2" strokeLinejoin="round" />
                <Check x={17} y={22} s={1} />
            </g>
            <Bar x={40} y={78} w={36} fill={INK2} />
            <Bar x={86} y={78} w={36} fill={INK2} />
        </>
    ),
    poster: () => (
        <>
            <Panel x={54} y={8} w={52} h={74} r={4} fill={PAPER} stroke="none" />
            <circle cx="80" cy="12" r="2.5" fill={INK3} />
            {[0, 1, 2, 3, 4, 5].flatMap((cx) => [0, 1, 2, 3, 4, 5].map((cy) => ((cx * 5 + cy * 3) % 4 !== 1 || ((cx === 0 || cx === 5) && (cy === 0 || cy === 5))) && (
                <rect key={`${cx}${cy}`} x={63 + cx * 5.6} y={20 + cy * 5.6} width="4.4" height="4.4" rx="0.8" fill={PAPER_INK} />
            )))}
            <rect x="62" y="60" width="36" height="7" rx="3.5" fill={AZURE} />
            <Bar x={66} y={72} w={28} h={3} fill="var(--lc-paper-ink-2)" />
            <Panel x={112} y={40} w={30} h={50} r={6} fill="var(--lc-card)" />
            <rect x="116" y="46" width="22" height="30" rx="2" fill="var(--lc-info-tint)" />
            <Pin x={127} y={70} s={0.07} />
            <path d="M106 62 Q 112 56 116 58" fill="none" stroke={AZURE} strokeWidth="1.5" strokeDasharray="2 3" />
        </>
    ),
    search: () => (
        <>
            <Panel x={10} y={14} w={140} h={22} r={11} />
            <circle cx="24" cy="25" r="4.5" fill="none" stroke={INK2} strokeWidth="1.6" />
            <path d="M27.4 28.4 30.5 31.5" stroke={INK2} strokeWidth="1.6" strokeLinecap="round" />
            <Bar x={36} y={23} w={22} fill="var(--lc-ink-1)" />
            <Bar x={62} y={23} w={26} fill={AZURE} />
            <Bar x={92} y={23} w={30} fill={AMBER} />
            {[0, 1, 2].map((i) => (
                <g key={i}>
                    <Panel x={10} y={44 + i * 18} w={140} h={14} r={5} fill={i === 0 ? 'var(--lc-info-tint)' : RAISED} stroke={i === 0 ? AZURE : LINE} />
                    <Bar x={18} y={49 + i * 18} w={20} fill="var(--lc-ink-1)" />
                    <Bar x={44} y={49 + i * 18} w={i === 0 ? 50 : 40} fill={INK3} />
                    <Bar x={124} y={49 + i * 18} w={18} fill={GREEN} />
                </g>
            ))}
        </>
    ),
    chat: () => (
        <>
            <Panel x={14} y={10} w={132} h={82} r={10} fill="var(--lc-card)" />
            <Bar x={24} y={20} w={46} fill="var(--lc-ink-1)" />
            <Bar x={24} y={28} w={30} h={3} fill={INK3} />
            <line x1="14" y1="38" x2="146" y2="38" stroke={LINE} />
            <path d="M24 46h58a5 5 0 0 1 5 5v6a5 5 0 0 1-5 5H32l-5 4v-4h-3a5 5 0 0 1-5-5v-6a5 5 0 0 1 5-5Z" fill={RAISED} stroke={LINE} />
            <Bar x={28} y={52} w={44} fill={INK2} />
            <path d="M80 66h52a5 5 0 0 1 5 5v6a5 5 0 0 1-5 5h-2v4l-5-4H80a5 5 0 0 1-5-5v-6a5 5 0 0 1 5-5Z" fill="var(--lc-info-tint)" stroke="color-mix(in srgb, var(--azure) 50%, transparent)" />
            <Bar x={84} y={72} w={34} fill="var(--lc-ink-1)" />
            <Check x={121} y={73} s={0.8} />
            <g transform="translate(118 17)">
                <rect width="20" height="14" rx="4" fill={RAISED} stroke={LINE} />
                <rect x="6" y="5" width="8" height="4" rx="1" fill="none" stroke={INK3} strokeWidth="1.2" />
                <path d="M8 5 V4 a2 2 0 0 1 4 0 v1" fill="none" stroke={INK3} strokeWidth="1.2" />
            </g>
        </>
    ),
    calls: () => (
        <>
            <Panel x={12} y={10} w={136} h={80} r={10} fill="var(--lc-well)" />
            <rect x="18" y="16" width="124" height="54" rx="6" fill="var(--lc-lagos-indigo)" />
            <circle cx="80" cy="38" r="11" fill="var(--lc-lagos-sand)" />
            <path d="M58 70 Q80 48 102 70 Z" fill="var(--lc-lagos-sand)" />
            <rect x="114" y="22" width="22" height="16" rx="3" fill="var(--lc-porto-porcelain)" />
            <circle cx="125" cy="28" r="3" fill="var(--lc-porto-cobalt)" />
            <path d="M118 38 Q125 31 132 38 Z" fill="var(--lc-porto-cobalt)" />
            <circle cx="62" cy="80" r="6" fill={RAISED} stroke={LINE} />
            <rect x="59.5" y="77" width="5" height="6" rx="2.5" fill={INK2} />
            <circle cx="80" cy="80" r="6" fill={RAISED} stroke={LINE} />
            <rect x="76.5" y="77.5" width="5" height="5" rx="1" fill={INK2} />
            <path d="M81.5 79 l2-1.2 v4.4 l-2-1.2 Z" fill={INK2} />
            <circle cx="98" cy="80" r="6" fill="var(--lc-danger)" />
            <path d="M94.5 80.5 q3.5-2.5 7 0" fill="none" stroke="var(--lc-on-accent)" strokeWidth="1.6" strokeLinecap="round" />
        </>
    ),
    travel: () => (
        <>
            <Panel x={10} y={8} w={140} h={84} r={10} fill="var(--lc-well)" stroke="var(--lc-line)" />
            <path d="M10 34 C 50 28, 80 44, 150 36 M 48 8 C 52 40, 42 66, 48 92 M 108 8 C 104 34, 118 62, 112 92 M 10 70 C 60 64, 96 74, 150 66" fill="none" stroke={LINE} strokeWidth="3" />
            <circle cx="44" cy="54" r="22" fill="color-mix(in srgb, var(--azure) 14%, transparent)" stroke={AZURE} strokeDasharray="3 3" />
            <circle cx="114" cy="50" r="18" fill="color-mix(in srgb, var(--azure) 14%, transparent)" stroke={AZURE} strokeDasharray="3 3" />
            <path d="M48 56 C 70 70, 92 66, 110 52" fill="none" stroke={AMBER} strokeWidth="2" strokeDasharray="1 4" strokeLinecap="round" />
            <Pin x={44} y={58} s={0.08} />
            <Pin x={114} y={54} s={0.08} fill={INK3} head={INK3} />
            <Panel x={64} y={74} w={32} h={12} r={6} fill={RAISED} />
            <Bar x={70} y={78} w={20} fill={INK2} />
        </>
    ),
    pay: () => (
        <>
            <Panel x={30} y={10} w={100} h={80} r={10} fill={PAPER} stroke="none" />
            <Bar x={42} y={22} w={40} fill={PAPER_INK} />
            <Bar x={110} y={22} w={10} fill={PAPER_INK} />
            <Bar x={42} y={32} w={30} h={3} fill="var(--lc-paper-ink-2)" />
            <Bar x={112} y={32} w={8} h={3} fill="var(--lc-paper-ink-2)" />
            <line x1="42" y1="42" x2="120" y2="42" stroke="var(--lc-paper-line)" strokeDasharray="3 3" />
            <Bar x={42} y={50} w={64} h={3} fill="var(--lc-paper-ink-2)" />
            <Bar x={42} y={56} w={50} h={3} fill="var(--lc-paper-ink-2)" />
            <rect x="42" y="66" width="78" height="14" rx="7" fill={AZURE} />
            <Bar x={66} y={71} w={30} fill="var(--lc-on-accent)" />
            <g transform="rotate(-8 112 18)">
                <rect x="96" y="6" width="40" height="15" rx="2" fill="none" stroke="var(--lc-stamp)" strokeWidth="2" />
                <Bar x={102} y={12} w={28} h={3} fill="var(--lc-stamp)" />
            </g>
        </>
    ),
    extras: () => (
        <>
            <Panel x={16} y={14} w={128} h={22} />
            <Bar x={26} y={23} w={50} fill="var(--lc-ink-1)" />
            <Bar x={120} y={23} w={16} fill={INK2} />
            {[0, 1].map((i) => (
                <g key={i}>
                    <Panel x={30} y={44 + i * 20} w={114} h={16} r={6} fill={i === 0 ? 'var(--lc-info-tint)' : RAISED} stroke={i === 0 ? AZURE : LINE} />
                    <rect x={36} y={49 + i * 20} width="7" height="7" rx="2" fill={i === 0 ? AZURE : 'none'} stroke={i === 0 ? AZURE : INK3} />
                    {i === 0 && <path d={`M37.5 ${52.5 + i * 20}l1.6 1.6 3-3`} fill="none" stroke="var(--lc-on-accent)" strokeWidth="1.4" strokeLinecap="round" />}
                    <Bar x={50} y={50 + i * 20} w={i === 0 ? 40 : 34} fill={INK2} />
                    <Bar x={122} y={50 + i * 20} w={14} fill={INK3} />
                </g>
            ))}
            <path d="M22 36 V 72 M22 52 H30 M22 72 H30" fill="none" stroke={LINE} strokeWidth="1.5" />
        </>
    ),
    ring: () => {
        const c = 50
        const r = 32
        const arc = (a0, a1) => {
            const p = (a) => [c + 30 + r * Math.sin(a * 2 * Math.PI), c - r * Math.cos(a * 2 * Math.PI)]
            const [x0, y0] = p(a0)
            const [x1, y1] = p(a1)
            return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${r} ${r} 0 ${a1 - a0 > 0.5 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`
        }
        return (
            <>
                <circle cx={c + 30} cy={c} r={r} fill="none" stroke="var(--lc-well)" strokeWidth="9" />
                {[[0.02, 0.16, AZURE], [0.19, 0.3, AZURE], [0.34, 0.47, 'color-mix(in srgb, var(--signal) 45%, var(--azure))'], [0.55, 0.72, 'color-mix(in srgb, var(--signal) 70%, var(--azure))'], [0.76, 0.9, AMBER]].map(([a, b, col]) => (
                    <path key={a} d={arc(a, b)} fill="none" stroke={col} strokeWidth="9" />
                ))}
                <text x={c + 30} y={c + 2} textAnchor="middle" fill="var(--lc-ink-1)" fontFamily="var(--lc-font-display)" fontSize="15" fontWeight="700">72%</text>
                <Bar x={c + 18} y={c + 8} w={24} h={3} fill={INK3} />
                <Panel x={124} y={30} w={28} h={40} r={6} />
                <Bar x={130} y={38} w={16} fill="var(--lc-ink-1)" />
                <Bar x={130} y={46} w={12} h={3} fill={INK3} />
                <Bar x={130} y={58} w={14} fill={AZURE} />
            </>
        )
    },
    calendar: () => (
        <>
            <Panel x={10} y={10} w={140} h={80} r={10} fill="var(--lc-card)" />
            {['M', 'T', 'W', 'T', 'F'].map((d, i) => <Bar key={i} x={24 + i * 25} y={18} w={12} h={3} fill={INK3} />)}
            <line x1="10" y1="28" x2="150" y2="28" stroke={LINE} />
            {[[0, 34, 14], [0, 56, 18], [1, 40, 20], [2, 34, 10], [2, 50, 26], [3, 62, 14], [4, 36, 22], [4, 66, 14]].map(([col, y, h]) => (
                <rect key={`${col}${y}`} x={17 + col * 25} y={y} width="22" height={h} rx="3" fill={col === 2 && y === 50 ? AZURE : 'color-mix(in srgb, var(--azure) 30%, var(--lc-raised))'} />
            ))}
            <path d="M78 76 C 92 86, 104 84, 108 78" fill="none" stroke={INK2} strokeWidth="1.5" strokeDasharray="2 3" />
            <rect x="92" y="62" width="22" height="12" rx="3" fill="none" stroke={AZURE} strokeDasharray="3 2" />
        </>
    ),
    team: () => (
        <>
            {[[34, 'var(--lc-porto-cobalt)', 'var(--lc-porto-porcelain)'], [80, 'var(--lc-lagos-ember)', 'var(--lc-lagos-sand)'], [126, 'var(--lc-lisbon-tejo)', 'var(--lc-lisbon-fachada)']].map(([x, bg, face], i) => (
                <g key={x}>
                    <circle cx={x} cy="34" r="18" fill={bg} />
                    <circle cx={x} cy="30" r="6.5" fill={face} />
                    <path d={`M${x - 11} 47 Q${x} 33 ${x + 11} 47 Z`} fill={face} />
                    <Panel x={x - 20} y={60} w={40} h={26} r={6} fill={i === 1 ? 'var(--lc-info-tint)' : RAISED} stroke={i === 1 ? AZURE : LINE} />
                    <Bar x={x - 14} y={66} w={22} fill="var(--lc-ink-1)" />
                    <Bar x={x - 14} y={74} w={28} h={3} fill={INK3} />
                </g>
            ))}
        </>
    ),
    app: () => (
        <>
            <rect x="54" y="6" width="52" height="90" rx="10" fill="var(--lc-well)" stroke={LINE} />
            <rect x="72" y="10" width="16" height="3" rx="1.5" fill={INK4} />
            <Panel x={24} y={22} w={112} h={30} r={8} />
            <rect x="32" y="30" width="14" height="14" rx="4" fill={AZURE} />
            <circle cx="39" cy="37" r="2.6" fill={AMBER} />
            <Bar x={52} y={30} w={40} fill="var(--lc-ink-1)" />
            <Bar x={52} y={38} w={64} h={3} fill={INK2} />
            <Bar x={118} y={30} w={10} h={3} fill={INK3} />
            <Panel x={62} y={60} w={36} h={10} r={3} fill={RAISED} />
            <Panel x={62} y={74} w={36} h={10} r={3} fill={RAISED} />
        </>
    ),
    reminders: () => (
        <>
            <Panel x={10} y={12} w={86} h={30} r={8} />
            <rect x="18" y="20" width="14" height="14" rx="4" fill={AZURE} />
            <circle cx="25" cy="27" r="2.6" fill={AMBER} />
            <Bar x={38} y={20} w={44} fill="var(--lc-ink-1)" />
            <Bar x={38} y={28} w={50} h={3} fill={INK2} />
            <Panel x={24} y={50} w={86} h={30} r={8} />
            <rect x="32" y="58" width="14" height="14" rx="4" fill={AZURE} />
            <circle cx="39" cy="65" r="2.6" fill={AMBER} />
            <Bar x={52} y={58} w={40} fill="var(--lc-ink-1)" />
            <Bar x={52} y={66} w={46} h={3} fill={INK2} />
            <g transform="translate(116 22)">
                <rect width="34" height="40" rx="5" fill={PAPER} />
                <rect width="34" height="11" rx="5" fill="var(--lc-danger)" />
                <rect y="6" width="34" height="5" fill="var(--lc-danger)" />
                <text x="17" y="31" textAnchor="middle" fill={PAPER_INK} fontFamily="var(--lc-font-display)" fontSize="15" fontWeight="700">14</text>
            </g>
        </>
    ),
    clients: () => (
        <>
            {[0, 1, 2].map((i) => (
                <g key={i}>
                    <Panel x={12} y={10 + i * 28} w={136} h={22} r={7} />
                    <circle cx={26} cy={21 + i * 28} r="7" fill={['var(--lc-porto-cobalt)', 'var(--lc-lagos-lagoon)', 'var(--lc-lisbon-telha)'][i]} />
                    <Bar x={40} y={15 + i * 28} w={[40, 32, 46][i]} fill="var(--lc-ink-1)" />
                    <Bar x={40} y={23 + i * 28} w={[30, 44, 26][i]} h={3} fill={INK3} />
                    {[0, 1, 2, 3, 4].map((d) => <circle key={d} cx={102 + d * 7} cy={21 + i * 28} r="2.4" fill={d < [5, 4, 2][i] ? GREEN : INK4} />)}
                </g>
            ))}
            <rect x="96" y="58" width="44" height="14" rx="7" fill="var(--lc-info-tint)" stroke={AZURE} />
            <Bar x={104} y={63} w={28} fill={AZURE} />
        </>
    ),
    rebook: () => (
        <>
            <Panel x={14} y={14} w={132} h={44} r={10} />
            <Bar x={26} y={24} w={20} h={3} fill={INK3} />
            <Bar x={26} y={32} w={56} fill="var(--lc-ink-1)" />
            <Bar x={26} y={42} w={40} h={3} fill={INK2} />
            <rect x="96" y="28" width="40" height="16" rx="8" fill={AZURE} />
            <path d="M106 36 a5 5 0 1 0 1.5 -3.6" fill="none" stroke="var(--lc-on-accent)" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M107 30 v3 h3" fill="none" stroke="var(--lc-on-accent)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            <Bar x={116} y={34} w={14} fill="var(--lc-on-accent)" />
            <path d="M116 46 C 112 62, 96 70, 84 72" fill="none" stroke={INK3} strokeWidth="1.5" strokeDasharray="2 3" />
            <g transform="rotate(-3 60 78)">
                <rect x="30" y="66" width="60" height="24" rx="4" fill={PAPER} />
                <Bar x={36} y={72} w={22} h={4} fill={PAPER_INK} />
                <Bar x={36} y={80} w={30} h={3} fill="var(--lc-paper-ink-2)" />
                <rect x="66" y="70" width="18" height="8" rx="1.5" fill="none" stroke="var(--lc-stamp)" strokeWidth="1.5" transform="rotate(-8 75 74)" />
            </g>
        </>
    ),
    insights: () => (
        <>
            <Panel x={10} y={10} w={140} h={80} r={10} fill="var(--lc-card)" />
            <Bar x={20} y={20} w={30} h={3} fill={INK3} />
            <text x="20" y="42" fill="var(--lc-ink-1)" fontFamily="var(--lc-font-mono)" fontSize="15" fontWeight="600">+18%</text>
            {[22, 30, 26, 40, 36, 50, 58].map((h, i) => (
                <rect key={i} x={20 + i * 12} y={84 - h * 0.6} width="8" height={h * 0.6} rx="2" fill={i === 6 ? AZURE : 'color-mix(in srgb, var(--azure) 35%, var(--lc-raised))'} />
            ))}
            <Panel x={106} y={20} w={36} h={22} r={6} fill="var(--lc-danger-tint)" stroke="none" />
            <Bar x={112} y={26} w={18} h={3} fill="var(--lc-danger)" />
            <Bar x={112} y={33} w={24} fill={INK2} />
            <Panel x={106} y={48} w={36} h={22} r={6} fill="var(--lc-success-tint)" stroke="none" />
            <Bar x={112} y={54} w={18} h={3} fill={GREEN} />
            <Bar x={112} y={61} w={24} fill={INK2} />
        </>
    ),
    invite: () => (
        <>
            {[0, 1, 2, 3, 4, 5].map((i) => (
                <g key={i}>
                    <rect x={16 + i * 22} y={78 - i * 11} width="18" height={10 + i * 11} rx="3" fill={i < 3 ? AZURE : RAISED} stroke={i < 3 ? 'none' : LINE} />
                    {i < 3 && <circle cx={25 + i * 22} cy={72 - i * 11} r="2.4" fill={AMBER} />}
                </g>
            ))}
            <Pin x={91} y={44} s={0.1} />
            <Panel x={112} y={12} w={36} h={20} r={10} />
            <Bar x={120} y={20} w={20} fill="var(--lc-ink-1)" />
        </>
    ),
}

export const FeatureArt = ({ name, className = '' }) => {
    const Draw = ART[name]
    return (
        <svg className={`lc-feat-art ${className}`.trim()} viewBox="0 0 160 100" aria-hidden="true">
            {Draw ? <Draw /> : null}
        </svg>
    )
}
