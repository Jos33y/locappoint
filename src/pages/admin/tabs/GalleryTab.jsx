import { useCallback, useEffect, useState } from 'react'
import { Check, ExternalLink, Images, RotateCw, ShieldAlert, Trash2 } from 'lucide-react'
import SectionHead from '../components/SectionHead'
import { approvePhoto, inboxLinks, keepReportedPhoto, loadAdminGallery, publicPhotoUrl, removePhoto } from '../../../services/gallery'
import { ago } from '../../../services/admin'
import '../../../styles/admin/gallery-review.css'

const VIEWS = [['first', 'First photos'], ['reported', 'Reported'], ['stopped', 'Stopped'], ['removed', 'Deleted by owners']]
const REASONS = [['contact', 'Contact details'], ['unsafe', 'Unsafe'], ['not_theirs', 'Not their work'], ['quality', 'Poor quality']]
const REPORT_WORDS = { unsafe: 'unsafe', contact: 'contact details', not_theirs: 'not their work' }
// "today", "yesterday", "3 days ago", inside a sentence.
const since = (iso) => { const w = ago(iso); return /^(Today|Yesterday)$/.test(w) ? w.toLowerCase() : w }
const STOP_WORDS = { contact: 'Contact details', unsafe: 'Unsafe', not_theirs: 'Not their work', quality: 'Poor quality' }

// What the check found, in a line each: the safety answer and what it read in the photo.
const CheckLines = ({ p }) => (
    <ul className="adm-gal__checks">
        {p.check_safe && (
            <li className={p.check_safe === 'yes' ? 'is-ok' : p.check_safe === 'no' ? 'is-bad' : 'is-warn'}>
                <i aria-hidden="true" />{p.check_safe === 'yes' ? 'Safe' : p.check_safe === 'no' ? 'Unsafe' : 'Not sure'}
            </li>
        )}
        <li className={p.check_text ? 'is-warn' : 'is-ok'}><i aria-hidden="true" />{p.check_text ? <>Text: <q>{p.check_text}</q></> : 'No text'}</li>
        {p.check_note && <li className="is-muted"><i aria-hidden="true" />{p.check_note}</li>}
        {p.asked_review && <li className="is-warn"><i aria-hidden="true" />Owner asked us to look again</li>}
        {(p.reports || []).length > 0 && <li className="is-bad"><i aria-hidden="true" />{p.reports.length === 1 ? 'Reported' : `Reported ${p.reports.length} times`}: {[...new Set(p.reports.map((r) => REPORT_WORDS[r.reason]))].join(', ')}</li>}
        {p.state === 'stopped' && p.reason && <li className="is-bad"><i aria-hidden="true" />Not shown: {STOP_WORDS[p.reason]}</li>}
    </ul>
)

const Photo = ({ p, url, view, busy, onApprove, onRemove, onKeep }) => {
    const [why, setWhy] = useState(false)
    return (
        <figure className="adm-gal__photo">
            <a className="adm-gal__img" href={url || undefined} target="_blank" rel="noopener noreferrer" aria-label="Open the full photo">
                {url ? <img src={url} alt="" width="184" height="184" loading="lazy" /> : <span>No picture</span>}
            </a>
            <figcaption>
                <span className="adm-gal__svc">{p.service_name || 'No service'}</span>
                <CheckLines p={p} />
            </figcaption>
            {view !== 'removed' && (why ? (
                <div className="adm-gal__why" role="group" aria-label="Why it is not shown">
                    {REASONS.map(([key, label]) => (
                        <button key={key} type="button" className="adm-gal__btn" disabled={busy} onClick={() => onRemove(p, key)}>{label}</button>
                    ))}
                    <button type="button" className="adm-gal__btn is-quiet" onClick={() => setWhy(false)}>Cancel</button>
                </div>
            ) : (
                <div className="adm-gal__acts">
                    {view === 'reported' ? (
                        <button type="button" className="adm-gal__btn" disabled={busy} onClick={() => onKeep(p)}><Check size={14} aria-hidden="true" />Keep</button>
                    ) : (
                        <button type="button" className="adm-gal__btn is-go" disabled={busy} onClick={() => onApprove(p)}><Check size={14} aria-hidden="true" />{p.state === 'stopped' ? 'Show it' : 'Approve'}</button>
                    )}
                    {p.state !== 'stopped' && <button type="button" className="adm-gal__btn is-bad" disabled={busy} onClick={() => setWhy(true)}><Trash2 size={14} aria-hidden="true" />Remove</button>}
                </div>
            ))}
        </figure>
    )
}

// Gallery review: a new business's first photos, photos clients reported, and what the checks stopped.
const GalleryTab = ({ onCount }) => {
    const [view, setView] = useState('first')
    const [data, setData] = useState(null)
    const [links, setLinks] = useState({})
    const [error, setError] = useState('')
    const [busy, setBusy] = useState('')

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
            setError('Could not load the review queue. Run gallery1.sql if it has not been run.')
        }
    }, [view, onCount])

    useEffect(() => { load() }, [load])

    const act = async (id, fn) => {
        setBusy(id)
        setError('')
        try {
            await fn()
            await load()
        } catch (err) {
            setError(err.message || 'That did not work. Try again.')
        } finally {
            setBusy('')
        }
    }

    const urlOf = (p) => (p.public_path ? publicPhotoUrl(p.public_path) : links[p.inbox_path] || null)
    const counts = data?.counts || {}
    const groups = data?.groups || []

    return (
        <div className="tab-content adm-gal">
            <SectionHead
                icon={Images}
                title="Gallery review"
                meta={data?.last_decision ? `Last decision ${since(data.last_decision.at)} by ${data.last_decision.by || 'staff'}` : 'First photos of new businesses, and reported photos'}
                action={<button type="button" onClick={load} className="btn btn--secondary btn--sm"><RotateCw size={13} aria-hidden="true" /><span>Refresh</span></button>}
            />
            <div className="adm-gal__views" role="group" aria-label="Queue">
                {VIEWS.map(([key, label]) => (
                    <button key={key} type="button" className={view === key ? 'is-on' : ''} aria-pressed={view === key} onClick={() => setView(key)}>
                        {label}{counts[key] > 0 && <span className="biz-num">{counts[key]}</span>}
                    </button>
                ))}
            </div>
            {error && <p className="adm-gal__error" role="alert"><ShieldAlert size={14} aria-hidden="true" />{error}</p>}
            {!data && !error && <div className="adm-gal__skel" aria-hidden="true"><span /><span /></div>}
            {data && groups.length === 0 && (
                <p className="adm-gal__empty">{view === 'first' ? 'Nothing to review.' : view === 'reported' ? 'No reported photos.' : view === 'stopped' ? 'Nothing stopped in the last 30 days.' : 'No photos deleted in the last 30 days.'}</p>
            )}
            {groups.map((g) => (
                <section key={g.business_id} className="adm-gal__group" aria-label={g.name}>
                    <header className="adm-gal__head">
                        <div>
                            <h3>{g.name}</h3>
                            <p>{[g.city, g.launched_at ? `went live ${since(g.launched_at)}` : 'not live yet', g.trusted ? 'photos approved before' : 'first photos', `uploaded ${since(g.oldest)}`].filter(Boolean).join(' · ')}</p>
                        </div>
                        <div className="adm-gal__headacts">
                            {g.slug && <a className="adm-gal__btn is-quiet" href={`/${g.slug}`} target="_blank" rel="noopener noreferrer">Public page <ExternalLink size={13} aria-hidden="true" /></a>}
                            {view === 'first' && g.photos.length > 1 && (
                                <button type="button" className="adm-gal__btn" disabled={Boolean(busy)} onClick={() => act(g.business_id, async () => { for (const p of g.photos) await approvePhoto(p.id) })}>
                                    Approve all {g.photos.length}
                                </button>
                            )}
                        </div>
                    </header>
                    <div className="adm-gal__photos">
                        {g.photos.map((p) => (
                            <Photo
                                key={p.id}
                                p={p}
                                url={urlOf(p)}
                                view={view}
                                busy={Boolean(busy)}
                                onApprove={(x) => act(x.id, () => approvePhoto(x.id))}
                                onRemove={(x, reason) => act(x.id, () => removePhoto(x.id, reason))}
                                onKeep={(x) => act(x.id, () => keepReportedPhoto(x.id))}
                            />
                        ))}
                    </div>
                </section>
            ))}
            <p className="adm-gal__foot">Remove asks for one reason the owner reads. Every decision is kept with who made it and when. Once a business&apos;s first photo is approved, its new photos go live when they pass the checks.</p>
        </div>
    )
}

export default GalleryTab
