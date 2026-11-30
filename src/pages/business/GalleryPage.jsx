import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Check, GripVertical, ImagePlus, Info, Loader, RotateCw, ShieldAlert, Trash2 } from 'lucide-react'
import { useWorkspace } from '../../components/business/WorkspaceContext'
import { Button, PopAbove, Sheet } from '../../components/ui'
import {
    GALLERY_MAX,
    STOP_REASON,
    addGalleryPhoto,
    askPhotoReview,
    checkGalleryPhoto,
    deleteGalleryPhoto,
    loadMyGallery,
    orderGallery,
    prepareGalleryPhoto,
    setPhotoService,
} from '../../services/gallery'
import { USER_ERRORS } from '../../services/booking'
import '../../styles/business/work-gallery.css'
import HubTabs from '../../components/business/HubTabs'

// Dragging to reorder: a mouse drags once it moves a few pixels; a finger holds still for a moment
// first, so a swipe still scrolls the page. The keyboard picks a photo up with its handle.
const HOLD_MS = 350
const SLOP = 8
const scrollerOf = (el) => {
    for (let n = el?.parentElement; n; n = n.parentElement) {
        const o = getComputedStyle(n).overflowY
        if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight) return n
    }
    return document.scrollingElement
}

const failMessage = (err, fallback) => (USER_ERRORS.includes(err?.code) && err.message ? err.message : err?.message && !err?.code ? err.message : fallback)

// The label on a photo that is not on the page yet, or not shown. A live photo carries none.
const STATE_LABEL = { checking: 'Checking', review: 'In review', stopped: 'Not shown' }

// One service per photo, from the business's own list, or none. No captions: free text on a public
// photo is the easiest place to leave a number.
const ServicePick = ({ services, value, onPick, busy }) => (
    <fieldset className="lc-gal-pick" disabled={busy}>
        <legend className="lc-gal-pick__legend">Which service is this?</legend>
        <div className="lc-gal-pick__chips">
            {services.map((s) => (
                <button key={s.id} type="button" className={`lc-gal-chip${value === s.id ? ' is-on' : ''}`} aria-pressed={value === s.id} onClick={() => onPick(s.id)}>
                    {value === s.id && <Check size={14} aria-hidden="true" />}{s.service_name}
                </button>
            ))}
            <button type="button" className={`lc-gal-chip${!value ? ' is-on' : ''}`} aria-pressed={!value} onClick={() => onPick(null)}>
                {!value && <Check size={14} aria-hidden="true" />}No service
            </button>
        </div>
    </fieldset>
)

// Photos picked on the phone, made smaller, waiting for a service each before they upload.
const AddSheet = ({ open, picked, services, onClose, onAdd, adding, error, onError }) => {
    const [current, setCurrent] = useState(0)
    const [choice, setChoice] = useState({})
    useEffect(() => { setCurrent(0); setChoice({}) }, [picked])
    const ready = picked.filter((p) => p.prepared)
    const shown = picked[current]
    const count = ready.length
    return (
        <Sheet
            open={open}
            onClose={adding ? () => {} : onClose}
            title={count === 1 ? 'Add 1 photo' : `Add ${count} photos`}
            alert={error ? { tone: 'danger', title: error } : null}
            onAlertClose={onError}
            footer={(
                <div className="lc-gal-foot">
                    <Button variant="quiet" onClick={onClose} disabled={adding}>Cancel</Button>
                    <Button onClick={() => onAdd(ready.map((p) => ({ ...p, serviceId: choice[p.key] || null })))} loading={adding} disabled={!count}>
                        {adding ? 'Adding' : count === 1 ? 'Add 1 photo' : `Add ${count} photos`}
                    </Button>
                </div>
            )}
        >
            <div className="lc-gal-add">
                <div className="lc-gal-strip" role="group" aria-label="Photos to add">
                    {picked.map((p, i) => (
                        <button key={p.key} type="button" className={`lc-gal-strip__item${i === current ? ' is-on' : ''}${p.error ? ' is-bad' : ''}`} aria-pressed={i === current} aria-label={`Photo ${i + 1}${p.error ? ', cannot be added' : ''}`} onClick={() => setCurrent(i)}>
                            {p.prepared ? <img src={p.prepared.preview} alt="" width="88" height="88" /> : <span className="lc-gal-strip__wait" aria-hidden="true"><Loader size={16} /></span>}
                        </button>
                    ))}
                </div>
                {shown?.error ? (
                    <p className="lc-gal-note is-bad" role="alert">{shown.error}</p>
                ) : shown?.prepared ? (
                    services.length > 0 && <ServicePick services={services} value={choice[shown.key] || null} onPick={(id) => setChoice((c) => ({ ...c, [shown.key]: id }))} busy={adding} />
                ) : (
                    <p className="lc-gal-note">Getting the photo ready</p>
                )}
                <p className="lc-gal-note">Made smaller on your phone before upload. Each photo is checked for unsafe content and for phone numbers, emails or handles written in it.</p>
            </div>
        </Sheet>
    )
}

// One photo, opened: where it stands, its service, its place in the order, and Delete.
const PhotoSheet = ({ photo, index, total, services, onClose, onChanged, onMove, onReplace, notify }) => {
    const [busy, setBusy] = useState('')
    const [error, setError] = useState('')
    // clean3b: which button failed decides where it says so: the footer (delete, replace) or the moves.
    const [failedAt, setFailedAt] = useState('')
    const [sure, setSure] = useState(false)
    useEffect(() => { setSure(false); setError('') }, [photo?.id])
    if (!photo) return <Sheet open={false} onClose={onClose} title="Photo" />

    const run = async (key, fn, done) => {
        setBusy(key)
        setFailedAt(key)
        setError('')
        try {
            await fn()
            done?.()
        } catch (err) {
            setError(failMessage(err, 'That did not work. Try again.'))
        } finally {
            setBusy('')
        }
    }

    const stopped = photo.state === 'stopped'
    return (
        <Sheet
            open={Boolean(photo)}
            onClose={onClose}
            title={photo.service_name || 'Photo'}
            subtitle={`${index + 1} of ${total}`}
            alert={error && ['delete', 'replace'].includes(failedAt) ? { tone: 'danger', title: error } : null}
            onAlertClose={() => setError('')}
            footer={(
                <div className="lc-gal-foot">
                    {sure ? (
                        <Button variant="destructive" icon={Trash2} loading={busy === 'delete'} onClick={() => run('delete', () => deleteGalleryPhoto(photo.id), () => { notify('Photo deleted'); onChanged(); onClose() })}>Delete for good</Button>
                    ) : (
                        <Button variant="quiet" className="lc-gal-danger" icon={Trash2} onClick={() => setSure(true)}>Delete</Button>
                    )}
                    {stopped && <Button onClick={() => run('replace', () => deleteGalleryPhoto(photo.id), () => { onChanged(); onClose(); onReplace() })} loading={busy === 'replace'}>Replace photo</Button>}
                </div>
            )}
        >
            <div className="lc-gal-one">
                <div className="lc-gal-one__frame">
                    {photo.url ? <img src={photo.url} alt={photo.service_name ? `Your photo of ${photo.service_name}` : 'Your photo'} width={photo.width || undefined} height={photo.height || undefined} /> : <span className="lc-gal-one__none">The picture is not available right now.</span>}
                </div>

                {photo.state === 'live' && <p className="lc-gal-state is-live"><Check size={16} aria-hidden="true" />On your page</p>}
                {photo.state === 'checking' && (
                    <div className="lc-gal-state">
                        <Loader size={16} aria-hidden="true" />
                        <span>Checking. It takes a few seconds and stays private until it passes.</span>
                        <Button variant="quiet" size="sm" icon={RotateCw} loading={busy === 'check'} onClick={() => run('check', () => checkGalleryPhoto(photo.id), onChanged)}>Check again</Button>
                    </div>
                )}
                {photo.state === 'review' && (
                    <p className="lc-gal-state"><Info size={16} aria-hidden="true" />{photo.asked_review ? 'Our team is looking at it. You will see the answer here.' : 'Waiting for our team, usually within a day. It goes on your page once they approve it.'}</p>
                )}
                {stopped && (
                    <div className="lc-gal-stop" role="status">
                        <p className="lc-gal-stop__head"><ShieldAlert size={16} aria-hidden="true" />Not on your page</p>
                        <p>{STOP_REASON[photo.reason] || STOP_REASON.unsafe}</p>
                        {photo.reason === 'contact' && <p className="lc-gal-stop__more">Crop the number out and add it again, or pick another photo.</p>}
                        {photo.asked_review
                            ? <p className="lc-gal-stop__more">You asked us to look again.</p>
                            : <button type="button" className="lc-gal-link" disabled={busy === 'ask'} onClick={() => run('ask', () => askPhotoReview(photo.id), () => { notify('Sent to our team'); onChanged() })}>Think we got it wrong? Ask us to look.</button>}
                    </div>
                )}

                {services.length > 0 && <ServicePick services={services} value={photo.service_id} busy={busy === 'service'} onPick={(id) => run('service', () => setPhotoService(photo.id, id), onChanged)} />}

                <PopAbove alert={error && !['delete', 'replace'].includes(failedAt) ? { tone: 'danger', title: error } : null} onClose={() => setError('')}>
                <div className="lc-gal-move" role="group" aria-label="Place on your page">
                    <Button variant="secondary" size="sm" icon={ArrowUp} disabled={index === 0 || Boolean(busy)} onClick={() => run('move', () => onMove(photo.id, -1))}>Move earlier</Button>
                    <Button variant="secondary" size="sm" icon={ArrowDown} disabled={index === total - 1 || Boolean(busy)} onClick={() => run('move', () => onMove(photo.id, 1))}>Move later</Button>
                </div>
                </PopAbove>
            </div>
        </Sheet>
    )
}

const GalleryPage = () => {
    const { business, activeServices, isOwner, notify } = useWorkspace()
    const services = useMemo(() => (activeServices || []).filter((s) => !s.is_addon), [activeServices])
    const [state, setState] = useState({ status: 'loading', data: null })
    const [openId, setOpenId] = useState(null)
    const [picked, setPicked] = useState([])
    const [adding, setAdding] = useState(false)
    const [addError, setAddError] = useState('')
    const fileRef = useRef(null)
    const gridRef = useRef(null)
    const press = useRef(null)
    const live = useRef(null)
    const hush = useRef(false)
    const [drag, setDrag] = useState(null)
    const [picked1, setPicked1] = useState(null)
    const [say, setSay] = useState('')
    const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches
    const retried = useRef(new Set())
    const polls = useRef(0)

    const load = useCallback(async () => {
        try {
            const data = await loadMyGallery(business.id)
            setState({ status: 'ready', data })
            return data
        } catch (err) {
            console.error('Gallery failed:', err)
            setState((s) => (s.data ? s : { status: 'error', data: null }))
            return null
        }
    }, [business.id])

    useEffect(() => { if (isOwner) load() }, [isOwner, load])

    const photos = state.data?.photos || []
    const max = state.data?.max || GALLERY_MAX
    const left = Math.max(0, max - photos.length)
    const checking = photos.some((p) => p.state === 'checking')

    // While a photo is being checked, look again every few seconds; a photo stuck in checking for over
    // a minute (the check failed or the app closed) is checked once more.
    useEffect(() => {
        if (!checking) { polls.current = 0; return undefined }
        photos.filter((p) => p.state === 'checking' && Date.now() - new Date(p.created_at).getTime() > 60000 && !retried.current.has(p.id)).forEach((p) => {
            retried.current.add(p.id)
            checkGalleryPhoto(p.id).catch(() => {}).finally(load)
        })
        if (polls.current > 40) return undefined
        const timer = setTimeout(() => { polls.current += 1; load() }, 4000)
        return () => clearTimeout(timer)
    }, [checking, photos, load])

    const pick = () => fileRef.current?.click()

    const onFiles = async (event) => {
        const files = [...(event.target.files || [])].slice(0, left)
        event.target.value = ''
        if (!files.length) return
        setAddError('')
        const list = files.map((f, i) => ({ key: `${Date.now()}-${i}`, file: f, prepared: null, error: '' }))
        setPicked(list)
        for (const item of list) {
            try {
                item.prepared = await prepareGalleryPhoto(item.file)
            } catch (err) {
                item.error = err.message
            }
            setPicked((now) => now.map((p) => (p.key === item.key ? { ...item } : p)))
        }
    }

    const closeAdd = () => {
        picked.forEach((p) => p.prepared && URL.revokeObjectURL(p.prepared.preview))
        setPicked([])
        setAddError('')
    }

    const add = async (ready) => {
        setAdding(true)
        setAddError('')
        const added = []
        try {
            for (const p of ready) added.push(await addGalleryPhoto(business.id, p.prepared, p.serviceId))
            closeAdd()
            notify(added.length === 1 ? 'Photo added. Checking it now.' : `${added.length} photos added. Checking them now.`)
        } catch (err) {
            setAddError(`${added.length ? `${added.length} added. ` : ''}${failMessage(err, 'The upload did not finish. Try again.')}`)
        } finally {
            setAdding(false)
            await load()
            // The checks run on their own; the gallery reloads as each one answers.
            added.forEach((photo) => checkGalleryPhoto(photo.id).catch(() => {}).finally(load))
        }
    }

    const move = async (id, step) => {
        const ids = photos.map((p) => p.id)
        const at = ids.indexOf(id)
        const to = at + step
        if (at < 0 || to < 0 || to >= ids.length) return
        ;[ids[at], ids[to]] = [ids[to], ids[at]]
        setState((s) => ({ ...s, data: { ...s.data, photos: ids.map((x) => photos.find((p) => p.id === x)) } }))
        await orderGallery(business.id, ids)
        await load()
    }

    // A new order goes on screen at once, then to the server; the gallery reloads either way.
    const save = async (order) => {
        if (order.join() === photos.map((p) => p.id).join()) return
        setState((s) => ({ ...s, data: { ...s.data, photos: order.map((id) => s.data.photos.find((p) => p.id === id)).filter(Boolean) } }))
        try {
            await orderGallery(business.id, order)
        } catch (err) {
            notify(failMessage(err, 'The new order did not save. Try again.'))
        }
        await load()
    }

    const nameOf = (id) => photos.find((p) => p.id === id)?.service_name || 'photo'

    const begin = (x, y) => {
        const { id, el, type } = press.current
        const box = el.getBoundingClientRect()
        live.current = { id, order: photos.map((p) => p.id) }
        setDrag({ id, order: live.current.order, x, y, dx: x - box.left, dy: y - box.top, w: box.width, url: photos.find((p) => p.id === id)?.url })
        setSay(`Moving ${nameOf(id)}. Let go where it should sit.`)
        document.body.classList.add('lc-dragging')
        if (type !== 'mouse') navigator.vibrate?.(10)
    }

    // The place under the finger: the nearest tile's centre.
    const follow = (x, y) => {
        const cur = live.current
        let best = -1
        let bestD = Infinity
        gridRef.current?.querySelectorAll('[data-photo]').forEach((t) => {
            const r = t.getBoundingClientRect()
            const d = (x - (r.left + r.width / 2)) ** 2 + (y - (r.top + r.height / 2)) ** 2
            if (d < bestD) { bestD = d; best = cur.order.indexOf(t.dataset.photo) }
        })
        if (best >= 0 && cur.order.indexOf(cur.id) !== best) {
            const order = cur.order.filter((id) => id !== cur.id)
            order.splice(best, 0, cur.id)
            cur.order = order
        }
        setDrag((d) => (d ? { ...d, order: cur.order, x, y } : d))
        const edge = 64
        if (y < edge || y > window.innerHeight - edge) scrollerOf(gridRef.current)?.scrollBy(0, y < edge ? -14 : 14)
    }

    const finish = (keep) => {
        const p = press.current
        if (p) {
            clearTimeout(p.timer)
            window.removeEventListener('pointermove', p.move)
            window.removeEventListener('pointerup', p.up)
            window.removeEventListener('pointercancel', p.cancel)
        }
        press.current = null
        const cur = live.current
        live.current = null
        document.body.classList.remove('lc-dragging')
        if (!cur) return
        // The click that ends a drag does not open the photo; a stray one later still does.
        hush.current = true
        setTimeout(() => { hush.current = false }, 300)
        setDrag(null)
        if (keep) {
            const at = cur.order.indexOf(cur.id)
            setSay(`${nameOf(cur.id)} is now place ${at + 1} of ${cur.order.length}.`)
            save(cur.order)
        } else {
            setSay('Move cancelled.')
        }
    }

    const down = (event, id) => {
        hush.current = false
        if (event.button !== 0 || photos.length < 2 || picked1) return
        const start = { id, el: event.currentTarget.closest('[data-photo]'), type: event.pointerType, x: event.clientX, y: event.clientY, pointer: event.pointerId }
        start.move = (e) => {
            if (e.pointerId !== start.pointer) return
            if (!live.current) {
                if (Math.hypot(e.clientX - start.x, e.clientY - start.y) <= SLOP) return
                if (start.type === 'mouse') begin(e.clientX, e.clientY)
                else { finish(false); return }
            }
            follow(e.clientX, e.clientY)
        }
        start.up = (e) => { if (e.pointerId === start.pointer) finish(true) }
        start.cancel = (e) => { if (e.pointerId === start.pointer) finish(false) }
        if (start.type !== 'mouse') start.timer = setTimeout(() => begin(start.x, start.y), HOLD_MS)
        press.current = start
        window.addEventListener('pointermove', start.move)
        window.addEventListener('pointerup', start.up)
        window.addEventListener('pointercancel', start.cancel)
    }

    // Once a finger is dragging, the page must not scroll under it.
    useEffect(() => {
        const grid = gridRef.current
        if (!grid) return undefined
        const stop = (e) => { if (live.current) e.preventDefault() }
        grid.addEventListener('touchmove', stop, { passive: false })
        return () => grid.removeEventListener('touchmove', stop)
    }, [state.status])
    useEffect(() => () => finish(false), []) // eslint-disable-line react-hooks/exhaustive-deps

    // The keyboard: the handle picks a photo up, the arrows move it (up and down a row), the handle
    // again drops it, Escape puts it back.
    const grip = (id) => {
        if (hush.current) { hush.current = false; return }
        if (!picked1) {
            setPicked1({ id, order: photos.map((p) => p.id) })
            setSay(`Picked up ${nameOf(id)}, place ${photos.findIndex((p) => p.id === id) + 1} of ${photos.length}. Use the arrow keys to move it, Enter to drop it, Escape to cancel.`)
            return
        }
        const at = picked1.order.indexOf(picked1.id)
        setPicked1(null)
        setSay(`${nameOf(picked1.id)} is now place ${at + 1} of ${picked1.order.length}.`)
        save(picked1.order)
    }
    const gripKey = (event) => {
        if (!picked1) return
        const cols = gridRef.current ? getComputedStyle(gridRef.current).gridTemplateColumns.split(' ').length : 1
        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols, Home: -Infinity, End: Infinity }[event.key]
        if (event.key === 'Escape') {
            event.preventDefault()
            setPicked1(null)
            setSay('Move cancelled.')
            return
        }
        if (step === undefined) return
        event.preventDefault()
        const order = picked1.order.filter((x) => x !== picked1.id)
        const to = Math.max(0, Math.min(order.length, picked1.order.indexOf(picked1.id) + step))
        order.splice(to, 0, picked1.id)
        setPicked1({ ...picked1, order })
        setSay(`Place ${to + 1} of ${order.length}.`)
    }
    // Tabbing away from a picked photo puts it back. A move drops focus for a moment too, so this
    // looks once the handle has had the chance to take it back.
    const pickedRef = useRef(null)
    pickedRef.current = picked1
    const leave = () => setTimeout(() => {
        const cur = pickedRef.current
        if (cur && document.activeElement?.dataset?.grip !== cur.id) { setPicked1(null); setSay('Move cancelled.') }
    }, 60)
    // Moving a node in the page drops its focus, so the picked handle takes it back.
    useEffect(() => {
        if (picked1) gridRef.current?.querySelector(`[data-grip="${picked1.id}"]`)?.focus()
    }, [picked1])

    if (!isOwner) {
        return (
            <div className="biz-page lc-gal">
                <h1 className="biz-page__title">Work gallery</h1>
                <HubTabs />
                <p className="lc-gal-note">The gallery is managed by the owner of {business.business_name}.</p>
            </div>
        )
    }

    const openIndex = photos.findIndex((p) => p.id === openId)
    const waiting = photos.some((p) => p.state === 'review' || p.state === 'checking')

    return (
        <div className="biz-page lc-gal">
            <header className="biz-page__head">
                <div>
                    <h1 className="biz-page__title">Work gallery</h1>
                    <p className="biz-page__sub">Show past work under your services. Clients tap a photo to see it full screen and book that service.</p>
                </div>
            </header>
            <HubTabs />

            {state.status === 'loading' && (
                <div className="lc-gal-grid" aria-hidden="true">
                    {[0, 1, 2, 3, 4, 5].map((i) => <span key={i} className="lc-skel lc-gal-skel" />)}
                </div>
            )}
            {state.status === 'error' && (
                <div className="lc-gal-error" role="alert">
                    <p>We could not load your gallery. Check your connection and try again.</p>
                    <Button variant="secondary" size="sm" icon={RotateCw} onClick={load}>Try again</Button>
                </div>
            )}

            {state.status === 'ready' && (
                <>
                    <div className="lc-gal-bar">
                        <span><b className="biz-num">{photos.length}</b> of <span className="biz-num">{max}</span></span>
                        {photos.length > 1 && <span className="lc-gal-bar__hint">{coarse ? 'Hold a photo, then drag it to a new place' : 'Drag a photo to a new place'}</span>}
                    </div>

                    {!state.data.trusted && (photos.length === 0 || waiting) && (
                        <p className="lc-gal-info"><Info size={16} aria-hidden="true" />Your first photos are seen by our team before they go on your page, usually within a day. After that, new photos show as soon as they pass the checks.</p>
                    )}

                    <p className="lc-gal-say" aria-live="assertive">{say}</p>
                    <ul className={`lc-gal-grid${drag ? ' is-dragging' : ''}`} ref={gridRef}>
                        {(drag?.order || picked1?.order || photos.map((p) => p.id)).map((id) => photos.find((p) => p.id === id)).filter(Boolean).map((p, i, all) => (
                            <li key={p.id} data-photo={p.id} className={`lc-gal-cell${drag?.id === p.id ? ' is-slot' : ''}${picked1?.id === p.id ? ' is-picked' : ''}`}>
                                <button
                                    type="button"
                                    className="lc-gal-tile"
                                    draggable={false}
                                    onPointerDown={(e) => down(e, p.id)}
                                    onContextMenu={(e) => { if (photos.length > 1) e.preventDefault() }}
                                    onClick={() => { if (hush.current) { hush.current = false; return } setOpenId(p.id) }}
                                    aria-label={`${p.service_name || 'Photo'}${STATE_LABEL[p.state] ? `, ${STATE_LABEL[p.state]}` : ', on your page'}`}
                                >
                                    <span className="lc-gal-tile__img">
                                        {p.url ? <img src={p.url} alt="" width="160" height="160" loading="lazy" draggable={false} /> : null}
                                        {STATE_LABEL[p.state] && <span className={`lc-gal-tag is-${p.state}`}>{p.state === 'checking' && <Loader size={12} aria-hidden="true" />}{STATE_LABEL[p.state]}</span>}
                                    </span>
                                    <span className="lc-gal-tile__name">{p.service_name || 'No service'}</span>
                                </button>
                                {all.length > 1 && (
                                    <button
                                        type="button"
                                        className="lc-gal-grip"
                                        data-grip={p.id}
                                        data-tip={picked1?.id === p.id ? 'Drop here' : 'Drag to move'}
                                        aria-pressed={picked1?.id === p.id}
                                        aria-label={`Move ${p.service_name || 'photo'}, place ${i + 1} of ${all.length}`}
                                        onPointerDown={(e) => down(e, p.id)}
                                        onClick={() => grip(p.id)}
                                        onKeyDown={gripKey}
                                        onBlur={leave}
                                    >
                                        <GripVertical size={16} aria-hidden="true" />
                                    </button>
                                )}
                            </li>
                        ))}
                        {left > 0 && (
                            <li>
                                <button type="button" className="lc-gal-tile lc-gal-tile--add" onClick={pick}>
                                    <span className="lc-gal-tile__img"><ImagePlus size={24} aria-hidden="true" /><span>Add photos</span></span>
                                    <span className="lc-gal-tile__name">{left === 1 ? '1 place left' : `${left} places left`}</span>
                                </button>
                            </li>
                        )}
                    </ul>

                    {photos.length === 0 && <p className="lc-gal-note">With no photos, your page shows no gallery at all, so nothing looks empty to clients.</p>}
                    {left === 0 && <p className="lc-gal-note">Your gallery is full. Delete a photo to add another.</p>}
                </>
            )}

            <input ref={fileRef} className="lc-gal-file" type="file" accept="image/*" multiple onChange={onFiles} tabIndex={-1} aria-hidden="true" />

            {drag && (
                <div className="lc-gal-ghost" style={{ left: drag.x - drag.dx, top: drag.y - drag.dy, width: drag.w }} aria-hidden="true">
                    {drag.url && <img src={drag.url} alt="" />}
                </div>
            )}

            <AddSheet open={picked.length > 0} picked={picked} services={services} onClose={closeAdd} onAdd={add} adding={adding} error={addError} onError={() => setAddError('')} />
            <PhotoSheet
                photo={openIndex >= 0 ? photos[openIndex] : null}
                index={openIndex}
                total={photos.length}
                services={services}
                onClose={() => setOpenId(null)}
                onChanged={load}
                onMove={move}
                onReplace={pick}
                notify={notify}
            />
        </div>
    )
}

export default GalleryPage
