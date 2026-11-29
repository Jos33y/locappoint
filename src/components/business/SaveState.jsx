import { useEffect, useState } from 'react'
import { Check, TriangleAlert } from 'lucide-react'
import { usePageAlert } from '../ui/PageAlert'
import { showFirstProblem } from '../ui/PopAlert'
import '../../styles/business/save-state.css'

const TEXT = {
    idle: 'Changes save as you go',
    saving: 'Saving',
    saved: 'All changes saved',
    error: 'Not saved',
}

// clean3b D1: the line in the header stays as the quiet status. When something did not save, or a
// marked field stops it saving, the same news rises at the bottom centre, where the person is working.
// showMe: where Show me goes when the problem is not a marked field (the week on Hours); that also
// pops the pop-up up as soon as the save is blocked.
const SaveState = ({ state, onRetry, blockedText = 'Fix the highlighted field to save it', showMe = '' }) => {
    // A blocked save only pops up once a field is actually marked, so nothing jumps up mid-typing.
    const [marked, setMarked] = useState(false)
    useEffect(() => {
        const now = state === 'blocked' && Boolean(showMe || document.querySelector('[aria-invalid="true"]'))
        if (now !== marked) setMarked(now)
    })
    // Autosave tries again by itself after a failure, so the pop-up stays through those tries and goes
    // only once something has saved: it never flickers on and off while the connection is down.
    const [failed, setFailed] = useState(false)
    useEffect(() => {
        if (state === 'error' && !failed) setFailed(true)
        if ((state === 'saved' || state === 'idle') && failed) setFailed(false)
    }, [state, failed])
    const scope = () => document.querySelector('.biz-content') || document
    const show = () => {
        if (scope().querySelector('[aria-invalid="true"]')) { showFirstProblem(scope()); return }
        const spot = showMe && document.querySelector(showMe)
        spot?.scrollIntoView({ block: 'center', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
        spot?.querySelector?.('button, input, select')?.focus({ preventScroll: true })
    }
    usePageAlert('autosave', state === 'error' || (failed && state === 'saving')
        ? { tone: 'danger', title: 'Not saved. Check your connection.', action: { label: 'Try again', onClick: onRetry } }
        : state === 'blocked' && marked
            ? { tone: 'warning', title: blockedText, action: { label: 'Show me', onClick: show } }
            : null)

    return (
        <p className={`biz-save is-${state}`} aria-live="polite">
            <span className="biz-save__mark" aria-hidden="true">
                {state === 'saved' && <Check size={14} />}
                {(state === 'blocked' || state === 'error') && <TriangleAlert size={14} />}
            </span>
            <span>{state === 'blocked' ? blockedText : TEXT[state]}</span>
            {state === 'error' && <button type="button" className="biz-save__retry" onClick={onRetry}>Try again</button>}
        </p>
    )
}

export default SaveState
