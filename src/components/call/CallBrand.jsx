// craft1: the brand on every call screen. Someone arriving from an email link sees whose room this is
// before anything else. full: the mark and the name, on the lobby and the notices; otherwise the mark
// alone, in the call's own head, never over the video.
export const CallBrand = ({ full = false }) => (
    <span className={`lc-callbrand${full ? ' is-full' : ''}`} role="img" aria-label="LocAppoint">
        <img src="/brand/loca-mark.svg" alt="" width={full ? 22 : 24} height={full ? 22 : 24} draggable="false" />
        {full && (
            <span className="lc-callbrand__word" aria-hidden="true">
                <span>Loc</span><span className="lc-callbrand__accent">Appoint</span>
            </span>
        )}
    </span>
)

// The strip at the top of a call screen that has no head of its own (notices, connecting, left, ended).
export const CallBrandBar = () => (
    <header className="lc-callbrand-bar"><CallBrand full /></header>
)
