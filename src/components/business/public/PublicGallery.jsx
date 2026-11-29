import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Flag, X } from 'lucide-react'
import { durationLabel, shownPrice } from '../../../services/business'
import { reportPhoto } from '../../../services/gallery'
import { PopAbove } from '../../ui/PopAlert'
import '../../../styles/public-gallery.css'

const FIRST = 6

const REPORTS = [
    ['unsafe', 'It is unsafe or offensive'],
    ['contact', 'It shows a phone number or a social handle'],
    ['not_theirs', 'It is not this business\'s work'],
]

// One photo full screen: swipe or arrow keys between photos, Escape closes. The service and its
// price sit at the foot with one action; a photo with no service has no foot row.
const Viewer = ({ photos, start, servicesById, currency, onBook, onClose, preview }) => {
    const [at, setAt] = useState(start)
    const [reporting, setReporting] = useState(false)
    const [reported, setReported] = useState({})
    const [error, setError] = useState('')
    const closeRef = useRef(null)
    const touch = useRef(null)
    const photo = photos[at]
    const service = photo?.service_id ? servicesById[photo.service_id] : null
    const go = (step) => { setReporting(false); setError(''); setAt((i) => (i + step + photos.length) % photos.length) }

    useEffect(() => {
        const before = document.activeElement
        closeRef.current?.focus()
        const { overflow } = document.body.style
        document.body.style.overflow = 'hidden'
        return () => { document.body.style.overflow = overflow; before?.focus?.() }
    }, [])

    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'Escape') onClose()
            else if (e.key === 'ArrowRight' && photos.length > 1) go(1)
            else if (e.key === 'ArrowLeft' && photos.length > 1) go(-1)
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [photos.length, onClose])

    const report = async (reason) => {
        setError('')
        try {
            await reportPhoto(photo.id, reason)
            setReported((r) => ({ ...r, [photo.id]: true }))
            setReporting(false)
        } catch {
            setError('That did not send. Try again.')
        }
    }

    const onTouchEnd = (e) => {
        const from = touch.current
        touch.current = null
        if (from == null || photos.length < 2) return
        const dx = e.changedTouches[0].clientX - from
        if (Math.abs(dx) > 48) go(dx < 0 ? 1 : -1)
    }

    // On the body, so no header or sticky bar on the page can sit over it.
    return createPortal(
        <div className="lc-view" role="dialog" aria-modal="true" aria-label={`Photo ${at + 1} of ${photos.length}`}>
            <div className="lc-view__top">
                <button ref={closeRef} type="button" className="lc-view__icon" aria-label="Close" onClick={onClose}><X size={22} aria-hidden="true" /></button>
                <span className="lc-view__count biz-num" aria-live="polite">{at + 1} of {photos.length}</span>
                {!preview && (reported[photo.id]
                    ? <span className="lc-view__done">Reported</span>
                    : <button type="button" className="lc-view__report" onClick={() => setReporting((r) => !r)} aria-expanded={reporting}><Flag size={16} aria-hidden="true" />Report</button>)}
            </div>

            <div className="lc-view__stage" onTouchStart={(e) => { touch.current = e.touches[0].clientX }} onTouchEnd={onTouchEnd}>
                {photos.length > 1 && <button type="button" className="lc-view__nav is-prev" aria-label="Previous photo" onClick={() => go(-1)}><ChevronLeft size={24} aria-hidden="true" /></button>}
                <img key={photo.id} src={photo.url} alt={service ? `${service.service_name}, past work` : 'Past work'} width={photo.width || undefined} height={photo.height || undefined} />
                {photos.length > 1 && <button type="button" className="lc-view__nav is-next" aria-label="Next photo" onClick={() => go(1)}><ChevronRight size={24} aria-hidden="true" /></button>}
            </div>

            {reporting && (
                <div className="lc-view__sheet" role="group" aria-label="What is wrong with this photo?">
                    <p className="lc-view__ask">What is wrong with this photo?</p>
                    {/* clean3b: a report that did not send says so above the reasons. */}
                    <PopAbove alert={error ? { tone: 'danger', title: error } : null}>
                        {REPORTS.map(([key, label]) => (
                            <button key={key} type="button" className="lc-view__reason" onClick={() => report(key)}>{label}</button>
                        ))}
                    </PopAbove>
                </div>
            )}

            {service && !reporting && (
                <div className="lc-view__foot">
                    <span className="lc-view__svc">
                        <span className="lc-view__name">{service.service_name}</span>
                        <span className="lc-view__meta">
                            {String(service.price ?? '').trim() !== '' && <span className="biz-num">{shownPrice(service.price, currency)}</span>}
                            {Number(service.duration_minutes) > 0 && <span>{durationLabel(Number(service.duration_minutes))}</span>}
                        </span>
                    </span>
                    {onBook && !preview && <button type="button" className="lc-view__book" onClick={() => { onClose(); onBook(service) }}>Book this</button>}
                </div>
            )}
        </div>,
        document.body
    )
}

// The gallery, under the services. No section at all without a live photo, so nothing looks empty.
// Six photos, then the rest behind "+N more"; service filters only when two or more services have photos.
export const PublicGallery = ({ photos, services, currency, onBook, preview = false }) => {
    const servicesById = useMemo(() => Object.fromEntries((services || []).map((s) => [s.id, s])), [services])
    const usable = useMemo(() => (photos || []).filter((p) => p.url), [photos])
    const tagged = useMemo(() => {
        const counts = {}
        usable.forEach((p) => { if (p.service_id && servicesById[p.service_id]) counts[p.service_id] = (counts[p.service_id] || 0) + 1 })
        return Object.entries(counts).map(([id, n]) => ({ id, n, name: servicesById[id].service_name })).sort((a, b) => b.n - a.n)
    }, [usable, servicesById])
    const [filter, setFilter] = useState(null)
    const [all, setAll] = useState(false)
    const [open, setOpen] = useState(null)
    if (!usable.length) return null

    const shown = filter ? usable.filter((p) => p.service_id === filter) : usable
    const cut = !all && shown.length > FIRST ? FIRST - 1 : shown.length
    const more = shown.length - cut

    return (
        <section className="lc-pubgal" aria-labelledby="lc-pub-work">
            <div className="lc-pub__sechead">
                <h2 id="lc-pub-work" className="lc-pub__h2">Gallery</h2>
                <p className="biz-num">{usable.length === 1 ? '1 photo' : `${usable.length} photos`}</p>
            </div>
            {tagged.length >= 2 && (
                <div className="lc-pubgal__filters" role="group" aria-label="Show photos of">
                    <button type="button" className={`lc-pubgal__chip${!filter ? ' is-on' : ''}`} aria-pressed={!filter} onClick={() => { setFilter(null); setAll(false) }}>All</button>
                    {tagged.map((t) => (
                        <button key={t.id} type="button" className={`lc-pubgal__chip${filter === t.id ? ' is-on' : ''}`} aria-pressed={filter === t.id} onClick={() => { setFilter(t.id); setAll(false) }}>
                            {t.name}<span className="biz-num">{t.n}</span>
                        </button>
                    ))}
                </div>
            )}
            <ul className="lc-pubgal__grid">
                {shown.slice(0, cut).map((p, i) => {
                    const svc = p.service_id ? servicesById[p.service_id] : null
                    return (
                        <li key={p.id}>
                            <button type="button" className="lc-pubgal__tile" onClick={() => setOpen(i)} aria-label={`Open photo ${i + 1}${svc ? `, ${svc.service_name}` : ''}`}>
                                <img src={p.url} alt="" width="200" height="200" loading="lazy" />
                            </button>
                        </li>
                    )
                })}
                {more > 0 && (
                    <li>
                        <button type="button" className="lc-pubgal__tile lc-pubgal__more" onClick={() => setAll(true)} aria-label={`Show ${more} more photos`}>
                            <img src={shown[cut].url} alt="" width="200" height="200" loading="lazy" />
                            <span className="biz-num">+{more} more</span>
                        </button>
                    </li>
                )}
            </ul>
            {open != null && <Viewer photos={shown} start={open} servicesById={servicesById} currency={currency} onBook={onBook} onClose={() => setOpen(null)} preview={preview} />}
        </section>
    )
}
