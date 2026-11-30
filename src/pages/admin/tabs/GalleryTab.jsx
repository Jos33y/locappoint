// Gallery review (adminfix1): a new business's first photos, photos clients reported, and what the checks
// stopped. Each photo gets one verdict covering everything the check looked at (fit to show, contact
// details, not safe, not sure), the text it read with any number or handle marked, and icon actions.
// Any photo opens full screen; arrows step through the whole queue, and you decide from there.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
    Check, CheckCheck, ChevronLeft, ChevronRight, ExternalLink, Maximize2, RotateCw, ShieldAlert, Trash2, X, ZoomIn, ZoomOut,
} from 'lucide-react'
import { approvePhoto, inboxLinks, keepReportedPhoto, loadAdminGallery, publicPhotoUrl, removePhoto } from '../../../services/gallery'
import { ago } from '../../../services/admin'
import '../../../styles/admin/gallery-review.css'
import { PopAbove, usePageAlert } from '../../../components/ui'

const VIEWS = [['first', 'First photos'], ['reported', 'Reported'], ['stopped', 'Stopped'], ['removed', 'Deleted by owners']]
const REASONS = [['contact', 'Contact details'], ['unsafe', 'Not safe'], ['not_theirs', 'Not their work'], ['quality', 'Poor quality']]
const REPORT_WORDS = { unsafe: 'not safe', contact: 'contact details', not_theirs: 'not their work' }
const STOP_WORDS = { contact: 'Contact details', unsafe: 'Not safe', not_theirs: 'Not their work', quality: 'Poor quality' }
const since = (iso) => { const w = ago(iso); return /^(Today|Yesterday)$/.test(w) ? w.toLowerCase() : w }
const typing = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))

// One verdict for the whole photo, worst first.
export const verdict = (p) => {
    const reports = (p.reports || []).length
    if (p.check_contact || p.reason === 'contact') return { tone: 'bad', word: 'Contact details', why: p.check_note || 'A number, email, handle or link is in the photo' }
    if (p.check_safe === 'no' || p.reason === 'unsafe') return { tone: 'bad', word: 'Not safe', why: p.check_note || '' }
    if (reports) return { tone: 'bad', word: reports === 1 ? 'Reported' : `Reported ${reports} times`, why: [...new Set(p.reports.map((r) => REPORT_WORDS[r.reason] || r.reason))].join(', ') }
    if (p.reason) return { tone: 'bad', word: STOP_WORDS[p.reason] || 'Stopped', why: p.check_note || '' }
    if (/short number/i.test(p.check_note || '')) return { tone: 'warn', word: 'A number to check', why: 'A short number is in the text; it may be a phone number' }
    if (p.check_safe !== 'yes') return { tone: 'warn', word: 'Not sure', why: p.check_note || 'The check gave no clear answer' }
    return { tone: 'good', word: 'Fit to show', why: '' }
}

// The text the check read, with anything that looks like a way to reach someone marked.
const MARK = /(https?:\/\/\S+|www\.\S+|\S+@\S+\.\S+|@[\w.]{3,}|\+?\d[\d\s().-]{5,}\d|\b[\w-]+\.(?:com|ng|pt|net|org|co)\b)/gi
const Marked = ({ text }) => {
    const parts = String(text || '').split(MARK)
    return <>{parts.map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))}</>
}

const ReadText = ({ text }) => {
    const [all, setAll] = useState(false)
    const long = String(text || '').length > 90
    if (!text) return <p className="gr-text is-none">No text in the photo</p>
    return (
        <div className="gr-text">
            <p dir="auto" className={all || !long ? '' : 'is-clamped'}><Marked text={text} /></p>
            {long && <button type="button" className="gr-more" onClick={() => setAll((v) => !v)} aria-expanded={all}>{all ? 'Show less' : 'Show all'}</button>}
        </div>
    )
}

// Approve, remove (with the one reason the owner reads), or keep a reported photo.
const Actions = ({ p, view, busy, onApprove, onRemove, onKeep, big = false }) => {
    const [why, setWhy] = useState(false)
    const box = useRef(null)
    useEffect(() => {
        if (!why) return undefined
        const away = (e) => { if (!box.current?.contains(e.target)) setWhy(false) }
        const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setWhy(false) } }
        document.addEventListener('pointerdown', away)
        document.addEventListener('keydown', esc, true)
        setTimeout(() => box.current?.querySelector('.gr-menu button')?.focus(), 0)
        return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc, true) }
    }, [why])
    if (view === 'removed') return null
    const v = verdict(p)
    return (
        <div className={`gr-acts${big ? ' is-big' : ''}`} ref={box}>
            {view === 'reported' ? (
                <button type="button" className="al-ib is-go" disabled={busy} onClick={() => onKeep(p)} aria-label="Keep it on the page" data-tip="Keep it on the page"><Check size={16} aria-hidden="true" /></button>
            ) : (
                <button type="button" className="al-ib is-go" disabled={busy} onClick={() => onApprove(p)} aria-label={p.state === 'stopped' ? 'Show it after all' : 'Approve'} data-tip={p.state === 'stopped' ? 'Show it after all' : 'Approve'}><Check size={16} aria-hidden="true" /></button>
            )}
            {p.state !== 'stopped' && (
                <button type="button" className="al-ib is-bad" disabled={busy} onClick={() => setWhy((w) => !w)} aria-label="Remove" data-tip="Remove" aria-haspopup="menu" aria-expanded={why}><Trash2 size={16} aria-hidden="true" /></button>
            )}
            {why && (
                <span className="gr-menu" role="menu" aria-label="Why it is not shown">
                    <span className="gr-menu__head">The owner reads this</span>
                    {REASONS.map(([key, label]) => (
                        <button key={key} type="button" role="menuitem" className={v.tone === 'bad' && (key === p.reason || (key === 'contact' && p.check_contact)) ? 'is-suggested' : ''} disabled={busy} onClick={() => { setWhy(false); onRemove(p, key) }}>{label}</button>
                    ))}
                </span>
            )}
        </div>
    )
}

const Card = ({ p, url, onOpen, ...acts }) => {
    const v = verdict(p)
    return (
        <figure className={`gr-card is-${v.tone}`}>
            <button type="button" className="gr-card__img" onClick={onOpen} aria-label="Open the photo full screen">
                {url ? <img src={url} alt="" loading="lazy" /> : <span>No picture</span>}
                <span className="gr-card__zoom" aria-hidden="true"><Maximize2 size={14} /></span>
            </button>
            <figcaption>
                <span className={`gr-verdict is-${v.tone}`}><i aria-hidden="true" />{v.word}</span>
                {v.why && v.tone !== 'good' && <span className="gr-why">{v.why}</span>}
                <span className="gr-svc">{p.service_name || 'No service'}{p.asked_review ? ', owner asked us to look again' : ''}</span>
                <ReadText text={p.check_text} />
            </figcaption>
            <Actions p={p} {...acts} />
        </figure>
    )
}

// Full screen: the photo as large as it goes, zoom to its real size, arrows through the whole queue.
const Viewer = ({ list, at, setAt, urlOf, onClose, view, busy, onApprove, onRemove, onKeep, failed = '', onFailedClose = null }) => {
    const [zoom, setZoom] = useState(false)
    const ref = useRef(null)
    const item = list[at]
    useEffect(() => {
        const from = document.activeElement
        ref.current?.focus()
        document.body.style.overflow = 'hidden'
        return () => { document.body.style.overflow = ''; from?.focus?.() }
    }, [])
    useEffect(() => { setZoom(false) }, [at])
    useEffect(() => {
        const key = (e) => {
            if (typing(e.target) || document.querySelector('.gr-menu')) return
            if (e.key === 'Escape') { e.preventDefault(); onClose() }
            else if (e.key === 'ArrowRight') { e.preventDefault(); setAt((i) => Math.min(list.length - 1, i + 1)) }
            else if (e.key === 'ArrowLeft') { e.preventDefault(); setAt((i) => Math.max(0, i - 1)) }
            else if (e.key.toLowerCase() === 'z') setZoom((z) => !z)
        }
        window.addEventListener('keydown', key)
        return () => window.removeEventListener('keydown', key)
    }, [list.length, onClose, setAt])
    if (!item) return null
    const { p, g } = item
    const v = verdict(p)
    const url = urlOf(p)
    return (
        <div className="gr-view" role="dialog" aria-modal="true" aria-label={`Photo ${at + 1} of ${list.length}, ${g.name}`} tabIndex={-1} ref={ref}>
            <div className={`gr-view__stage${zoom ? ' is-zoom' : ''}`}>
                {url ? <img src={url} alt="" onClick={() => setZoom((z) => !z)} /> : <span>No picture</span>}
                <button type="button" className="gr-view__nav is-prev" onClick={() => setAt((i) => Math.max(0, i - 1))} disabled={at === 0} aria-label="Previous photo"><ChevronLeft size={22} aria-hidden="true" /></button>
                <button type="button" className="gr-view__nav is-next" onClick={() => setAt((i) => Math.min(list.length - 1, i + 1))} disabled={at === list.length - 1} aria-label="Next photo"><ChevronRight size={22} aria-hidden="true" /></button>
            </div>
            <aside className="gr-view__side">
                <header className="gr-view__head">
                    <span>
                        <b>{g.name}</b>
                        <span className="gr-count">{at + 1} of {list.length}</span>
                    </span>
                    <span className="gr-view__tools">
                        <button type="button" className="al-ib" onClick={() => setZoom((z) => !z)} aria-label={zoom ? 'Fit to screen (Z)' : 'Real size (Z)'} data-tip={zoom ? 'Fit to screen (Z)' : 'Real size (Z)'} data-tip-pos="below">{zoom ? <ZoomOut size={16} aria-hidden="true" /> : <ZoomIn size={16} aria-hidden="true" />}</button>
                        <button type="button" className="al-ib" onClick={onClose} aria-label="Close (Esc)" data-tip="Close (Esc)" data-tip-pos="below"><X size={16} aria-hidden="true" /></button>
                    </span>
                </header>
                <div className="gr-dots" aria-hidden="true">{list.map((x, i) => <i key={x.p.id} className={`${i === at ? 'is-on' : ''} is-${verdict(x.p).tone}`} />)}</div>
                <span className={`gr-verdict is-${v.tone} is-big`}><i aria-hidden="true" />{v.word}</span>
                {v.why && v.tone !== 'good' && <p className="gr-why">{v.why}</p>}
                <dl className="gr-facts">
                    <dt>Service</dt><dd>{p.service_name || 'No service'}</dd>
                    <dt>Business</dt><dd>{g.city ? `${g.city}, ` : ''}{g.trusted ? 'photos approved before' : 'first photos'}</dd>
                    <dt>Uploaded</dt><dd>{since(p.created_at || g.oldest)}</dd>
                </dl>
                <div className="gr-view__text">
                    <h3>Text in the photo</h3>
                    {p.check_text ? <p dir="auto"><Marked text={p.check_text} /></p> : <p className="gr-text is-none">No text in the photo</p>}
                </div>
                {/* adminalert1: in the viewer a failed decision pops up just above its buttons. */}
                <PopAbove alert={failed ? { tone: 'danger', title: failed } : null} onClose={onFailedClose} className="gr-view__foot">
                    <Actions p={p} view={view} busy={busy} onApprove={onApprove} onRemove={onRemove} onKeep={onKeep} big />
                    {g.slug && <a className="al-ib" href={`/${g.slug}`} target="_blank" rel="noopener noreferrer" aria-label="Public page" data-tip="Public page"><ExternalLink size={16} aria-hidden="true" /></a>}
                </PopAbove>
            </aside>
        </div>
    )
}

const GalleryTab = ({ onCount }) => {
    const [view, setView] = useState('first')
    const [data, setData] = useState(null)
    const [links, setLinks] = useState({})
    const [error, setError] = useState('')
    const [busy, setBusy] = useState('')
    const [open, setOpen] = useState(null)

    const load = useCallback(async () => {
        setError('')
        try {
            const next = await loadAdminGallery(view)
            setData(next)
            onCount?.(Number(next?.counts?.first) || 0)
            const paths = (next?.groups || []).flatMap((g) => g.photos).filter((p) => !p.public_path && p.inbox_path).map((p) => p.inbox_path)
            setLinks(await inboxLinks(paths).catch(() => ({})))
        } catch (err) {
            console.error('Gallery review failed:', err)
            setError('We could not load the review queue. Try again in a moment.')
        }
    }, [view, onCount])

    useEffect(() => { load() }, [load])
    useEffect(() => { setOpen(null) }, [view])

    const groups = useMemo(() => data?.groups || [], [data])
    const list = useMemo(() => groups.flatMap((g) => g.photos.map((p) => ({ p, g }))), [groups])

    // adminalert1: a decision that fails is not a load failure; it answers the press, in the viewer
    // above its buttons, on the grid at the bottom centre.
    const [failed, setFailed] = useState('')
    usePageAlert('gr-act', failed && open == null ? { tone: 'danger', title: failed } : null)
    const act = async (id, fn) => {
        setBusy(id)
        setFailed('')
        try {
            await fn()
            await load()
        } catch (err) {
            setFailed(err.message || 'That did not work. Try again.')
        } finally {
            setBusy('')
        }
    }
    // In the viewer a decision moves on to the next photo, which takes the same place in the shorter list.
    useEffect(() => { if (open != null && open >= list.length) setOpen(list.length ? list.length - 1 : null) }, [list.length, open])

    const urlOf = (p) => (p.public_path ? publicPhotoUrl(p.public_path) : links[p.inbox_path] || null)
    const acts = {
        view,
        busy: Boolean(busy),
        onApprove: (x) => act(x.id, () => approvePhoto(x.id)),
        onRemove: (x, reason) => act(x.id, () => removePhoto(x.id, reason)),
        onKeep: (x) => act(x.id, () => keepReportedPhoto(x.id)),
    }
    const counts = data?.counts || {}

    return (
        <div className="gr">
            <header className="gr-head">
                <div>
                    <h2>Gallery review</h2>
                    <p>{data?.last_decision ? `Last decision ${since(data.last_decision.at)} by ${data.last_decision.by || 'staff'}` : 'First photos of new businesses, reported photos, and what the checks stopped'}</p>
                </div>
                <button type="button" className="al-ib" onClick={load} aria-label="Refresh" data-tip="Refresh" data-tip-pos="below"><RotateCw size={15} aria-hidden="true" /></button>
            </header>
            <div className="gr-views" role="group" aria-label="Queue">
                {VIEWS.map(([key, label]) => (
                    <button key={key} type="button" className={view === key ? 'is-on' : ''} aria-pressed={view === key} onClick={() => setView(key)}>
                        {label}{counts[key] > 0 && <span className="gr-views__n">{counts[key]}</span>}
                    </button>
                ))}
            </div>
            {error && <p className="gr-error" role="alert"><ShieldAlert size={14} aria-hidden="true" />{error}</p>}
            {!data && !error && <div className="gr-skel" aria-hidden="true">{[0, 1, 2, 3].map((i) => <span key={i} />)}</div>}
            {data && groups.length === 0 && (
                <p className="gr-empty"><Check size={18} aria-hidden="true" />{view === 'first' ? 'Nothing to review.' : view === 'reported' ? 'No reported photos.' : view === 'stopped' ? 'Nothing stopped in the last 30 days.' : 'No photos deleted in the last 30 days.'}</p>
            )}
            {groups.map((g) => {
                const fit = g.photos.filter((p) => verdict(p).tone === 'good')
                return (
                    <section key={g.business_id} className="gr-group" aria-label={g.name}>
                        <header className="gr-group__head">
                            <div>
                                <h3>{g.name}</h3>
                                <p>{[g.city, g.launched_at ? `went live ${since(g.launched_at)}` : 'not live yet', g.trusted ? 'photos approved before' : 'first photos', `uploaded ${since(g.oldest)}`].filter(Boolean).join(', ')}</p>
                            </div>
                            <span className="gr-group__tools">
                                {view === 'first' && fit.length > 1 && (
                                    <button type="button" className="al-ib is-go" disabled={Boolean(busy)} aria-label={`Approve the ${fit.length} fit to show`} data-tip={`Approve the ${fit.length} fit to show`}
                                        onClick={() => act(g.business_id, async () => { for (const p of fit) await approvePhoto(p.id) })}>
                                        <CheckCheck size={16} aria-hidden="true" />
                                    </button>
                                )}
                                {g.slug && <a className="al-ib" href={`/${g.slug}`} target="_blank" rel="noopener noreferrer" aria-label="Public page" data-tip="Public page"><ExternalLink size={15} aria-hidden="true" /></a>}
                            </span>
                        </header>
                        <div className="gr-grid">
                            {g.photos.map((p) => (
                                <Card key={p.id} p={p} url={urlOf(p)} onOpen={() => setOpen(list.findIndex((x) => x.p.id === p.id))} {...acts} />
                            ))}
                        </div>
                    </section>
                )
            })}
            <p className="gr-foot">Remove asks for one reason the owner reads. Every decision is kept with who made it and when. Once a business&apos;s first photo is approved, its new photos go live when they pass the checks; contact details in a photo always stop it.</p>
            {open != null && list[open] && (
                <Viewer list={list} at={open} setAt={setOpen} urlOf={urlOf} onClose={() => setOpen(null)} failed={failed} onFailedClose={() => setFailed('')} {...acts} />
            )}
        </div>
    )
}

export default GalleryTab
