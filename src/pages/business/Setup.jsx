import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Copy, Download, Eye, ImagePlus, MessageCircle, Share2 } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import {
    AffixInput, Button, Field, ImagePicker, Input, PhoneField, PhoneFrame, Picker, PopAlert, QrCode, Ring, Sheet, Status, Stepper, Textarea,
    fixSummary, showFirstProblem,
    downloadQr, useCountUp,
} from '../../components/ui'
import { Mark, Wordmark, AppLoader } from '../../components/business/Brand'
import { BusinessCover, BusinessMark } from '../../components/brand/BusinessFace'
import { AddressField } from '../../components/business/AddressField'
import { pageUrl, publicHost } from '../../services/links'
import { ServiceEditor, serviceFromRow, servicesValid } from '../../components/business/ServiceEditor'
import { HoursEditor } from '../../components/business/HoursEditor'
import { PublicPageView } from '../../components/business/PublicPageView'
import { useIsDesktop } from '../../components/business/useIsDesktop'
import { CATEGORIES, POPULAR_CATEGORIES, suggestionsFor } from '../../constants/categories'
import { POPULAR_COUNTRIES, timezoneForPlace } from '../../constants/locations'
import { countryAlone, countryLabel, currencyOf } from '../../constants/countries'
import { visitorCountry } from '../../services/demand'
import { LocationFields } from '../../components/business/LocationFields'
import { SetupPin } from '../../components/business/SetupPin'
import { pinShopHere } from '../../services/places'
import { pageStrength } from '../../services/business'
import { defaultWeek, hasOpenDay, rowsFromWeek, weekFromRows, weekProblems } from '../../services/hours'
import { MEDIA_SHAPES, prepareImage, removeBusinessImage, uploadBusinessImage } from '../../services/media'
import {
    createDraft, findOwnBusiness, goLive, loadSetup, saveDetails, saveHours, saveServices, setupError, slugFrom, updateBusiness,
} from '../../services/setup'
import { ABOUT_MAX, aboutExample, cityOf, detailProblems, detailsFromBusiness } from '../../services/businessDetails'
import { useSlugStatus } from '../../hooks/useSlugStatus'
import { countryOf, savedCountry } from '../../services/engine'
import { CityWall, ExamplePage, GoLiveCard, patternOf, worldOf } from './SetupScenes'
import { isNative, shareLink } from '../../services/native'
import { areaName } from '../../components/business/public/area'
import '../../styles/business/setup.css'

// What each step 1 box is called in a summed-up pop-up ("2 things to fix: business name and phone").
const SETUP_WORDS = { business_name: 'business name', slug: 'web address', category: 'type of business', categoryDetail: 'what kind of business', region: 'state or district', city: 'town', phone: 'phone' }

const STEPS = ['Your business', 'Services', 'Hours', 'Make it yours']

const emptyDetails = {
    business_name: '',
    slug: '',
    slugEdited: false,
    category: '',
    categoryDetail: '',
    country: 'PT',
    region: '',
    city: '',
    cityOther: '',
    neighbourhood: '',
    phone: '',
    phoneValid: false,
    phoneCountry: 'PT',
    whatsappSame: true,
}

// onboard1: only the country is filled in, from the header's country (or the time zone). The state or
// district and the town are the owner's to pick: a guess here put Enugu and Lisbon owners in Lagos and Porto.
const startDetails = () => {
    const iso = countryOf(savedCountry()).iso
    return { ...emptyDetails, country: iso, phoneCountry: iso }
}

const andList = (items) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : items[0] || '')

const SLUG_STATUS = {
    checking: { tone: 'neutral', word: 'Checking', text: 'Looking it up' },
    available: { tone: 'success', word: 'Available', text: 'This address is yours if you continue' },
    taken: { tone: 'danger', word: 'Taken', text: 'Try adding your area, like rossio-baixa' },
    error: { tone: 'warning', word: 'Not checked', text: 'We will check it when you continue' },
}

const WELCOME_STEPS = [
    ['Your business', 'Name, city and your own web address'],
    ['What you offer', 'Services, prices and how long each takes'],
    ['When you work', 'The hours clients can book you'],
]

const Welcome = ({ onStart, onLater }) => (
    <section className="lc-setup__welcome" aria-labelledby="lc-setup-welcome">
        <h1 id="lc-setup-welcome" className="lc-setup__hero">Set up your booking page.</h1>
        <p className="lc-setup__lede lc-setup__lede--lg">
            <span>Add your services and hours. Clients book your open times.</span>
            <span>Free during the beta.</span>
        </p>
        <ol className="lc-setup__promise">
            {WELCOME_STEPS.map(([title, body], i) => (
                <li key={title}>
                    <span className="lc-setup__promisenum" aria-hidden="true">{i + 1}</span>
                    <span><strong>{title}</strong>{body}</span>
                </li>
            ))}
        </ol>
        <p className="lc-setup__then">Then photos and a few words about you, if you like.</p>
        <div className="lc-setup__welcomeactions">
            <Button size="lg" iconRight={ArrowRight} onClick={onStart}>Let's start</Button>
            <Button size="lg" variant="quiet" onClick={onLater}>Not now</Button>
        </div>
        <p className="lc-setup__fine">Your progress saves at every step. Nothing goes live until you say so.</p>
    </section>
)

const NUDGE = {
    logo: { label: 'Add a logo', text: 'A logo makes your page unmistakably yours.' },
    cover: { label: 'Add a cover photo', text: 'A photo of your space is the first thing clients look at.' },
}

const LiveScreen = ({ business, world, strength, onDone, finishing, media, onPickImage }) => {
    const link = pageUrl(business.slug)
    const [copied, setCopied] = useState(false)
    const percent = useCountUp(strength.percent)
    const canShare = isNative() || (typeof navigator !== 'undefined' && typeof navigator.share === 'function')
    const nudge = !business.logo_url ? 'logo' : !business.banner_url ? 'cover' : null
    const busy = nudge && media[nudge].busy
    const error = nudge && media[nudge].error

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(link)
            setCopied(true)
            setTimeout(() => setCopied(false), 2200)
        } catch {
            setCopied(false)
        }
    }

    const share = async () => {
        try { await shareLink({ title: business.business_name, text: `Book with ${business.business_name}`, url: link }) } catch { /* noop */ }
    }

    return (
        <section className="lc-live" aria-labelledby="lc-setup-live">
            <header className="lc-live__head">
                <h1 id="lc-setup-live" className="lc-setup__hero">You're live.</h1>
                <p className="lc-setup__lede">{business.business_name} is open for bookings. Share your page where clients already find you.</p>
            </header>

            <GoLiveCard business={business} world={world}>
                <a className="lc-live__url" href={link} target="_blank" rel="noopener noreferrer" aria-label={`Open your page, ${link}`}>
                    <span className="lc-live__host">{publicHost()}/</span>
                    {/* setup2: the arrow keeps to the end of the address, never alone on a line of its own. */}
                    <span className="lc-live__slug">{business.slug.slice(0, -3)}<span className="lc-live__tail">{business.slug.slice(-3)}<ArrowUpRight className="lc-live__open" size={20} aria-hidden="true" /></span></span>
                </a>
            </GoLiveCard>

            <div className="lc-live__actions">
                <Button icon={copied ? Check : Copy} onClick={copy}>{copied ? 'Copied' : 'Copy link'}</Button>
                <Button
                    variant="secondary"
                    icon={MessageCircle}
                    href={`https://wa.me/?text=${encodeURIComponent(`Book with ${business.business_name}: ${link}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    WhatsApp
                </Button>
                {canShare && <Button variant="secondary" icon={Share2} onClick={share}>Share</Button>}
            </div>

            <div className="lc-live__row">
                <span className="lc-live__sticker">
                    <QrCode value={pageUrl(business.slug, 'qr')} label={`QR code for ${link}`} size={64} />
                    <span className="lc-live__stickercap">Scan to book</span>
                </span>
                <span className="lc-live__rowtext">
                    <strong>Put it on the mirror</strong>
                    <span>Clients scan it and book the next visit before they leave.</span>
                </span>
                <Button variant="quiet" size="sm" icon={Download} onClick={() => downloadQr(pageUrl(business.slug, 'qr'), `${business.slug}-booking-qr.png`)}>Download</Button>
            </div>

            {strength.percent < 100 && (
                <div className="lc-live__row">
                    <Ring value={strength.value} size={52} stroke={4} label={`Page ${strength.percent}% complete`}>
                        <span className="lc-live__pct">{Math.round(percent)}<small>%</small></span>
                    </Ring>
                    <span className="lc-live__rowtext">
                        <strong>{nudge ? 'Finish your page' : 'Almost complete'}</strong>
                        <span>{error || (nudge ? NUDGE[nudge].text : `Add ${strength.missing.join(' and ').toLowerCase()} from your Business page.`)}</span>
                    </span>
                    {nudge && (
                        <label className={`ui-btn ui-btn--secondary ui-btn--sm lc-live__upload${busy ? ' is-busy' : ''}`}>
                            <span className="ui-btn__content"><ImagePlus size={16} aria-hidden="true" />{busy ? 'Saving' : NUDGE[nudge].label}</span>
                            <input
                                className="ui-visually-hidden"
                                type="file"
                                accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                                disabled={busy}
                                onChange={(e) => { const f = e.target.files?.[0]; if (f) onPickImage(nudge, f); e.target.value = '' }}
                            />
                        </label>
                    )}
                </div>
            )}

            <div className="lc-live__done">
                <Button variant="secondary" size="lg" iconRight={ArrowRight} loading={finishing} onClick={onDone}>Go to Today</Button>
            </div>
        </section>
    )
}

const Setup = () => {
    const { user, business: owned, refreshProfile } = useAuth()
    const navigate = useNavigate()
    const isDesktop = useIsDesktop()
    const headingRef = useRef(null)

    const [phase, setPhase] = useState(owned || user ? 'loading' : 'welcome')
    const [business, setBusiness] = useState(null)
    const [details, setDetails] = useState(startDetails)
    const [services, setServices] = useState([])
    const [savedServiceIds, setSavedServiceIds] = useState([])
    const [week, setWeek] = useState(defaultWeek)
    const [hourRows, setHourRows] = useState([])
    const [extras, setExtras] = useState({ description: '', address: '' })
    const [spot, setSpot] = useState(null)
    const aboutRef = useRef(null)
    const [media, setMedia] = useState({ logo: { busy: false, error: '' }, cover: { busy: false, error: '' } })
    const [showErrors, setShowErrors] = useState(false)
    const [saving, setSaving] = useState(false)
    const [formError, setFormError] = useState('')
    const [previewOpen, setPreviewOpen] = useState(false)
    const [finishing, setFinishing] = useState(false)

    const slugState = useSlugStatus(details.slug, business?.slug)

    // africa1: an owner opening setup from one of the twenty African countries starts on it. Portugal
    // and Nigeria still come from the header. Only before anything is saved or picked.
    const countryPicked = useRef(false)
    useEffect(() => {
        if (owned) return undefined
        let cancelled = false
        visitorCountry().then((iso) => {
            if (cancelled || countryPicked.current || !countryAlone(iso)) return
            setDetails((d) => (d.region || d.city || d.phone ? d : { ...d, country: iso, phoneCountry: iso }))
        })
        return () => { cancelled = true }
    }, [owned])

    const lookedUp = useRef(null)
    useEffect(() => {
        const id = user?.id
        if (owned || !id || lookedUp.current === id) return
        lookedUp.current = id
        const toWelcome = () => setPhase((p) => (p === 'loading' ? 'welcome' : p))
        findOwnBusiness(id)
            .then((found) => (found ? refreshProfile?.() : toWelcome()))
            .catch((err) => {
                console.error('Setup lookup failed:', err)
                toWelcome()
            })
    }, [owned, user?.id, refreshProfile])

    useEffect(() => {
        if (!owned || owned.launched_at) return undefined
        let cancelled = false
        loadSetup(owned.id)
            .then((data) => {
                if (cancelled) return
                setBusiness(data.business)
                setDetails(detailsFromBusiness(data.business))
                setServices(data.services.map(serviceFromRow))
                setSavedServiceIds(data.services.map((s) => s.id))
                setHourRows(data.hours)
                const loadedWeek = weekFromRows(data.hours)
                if (hasOpenDay(loadedWeek)) setWeek(loadedWeek)
                setExtras({ description: data.business.description || '', address: data.business.address || '' })
                if (Number.isFinite(data.business.lat) && Number.isFinite(data.business.lng)) setSpot({ lat: data.business.lat, lng: data.business.lng, how: 'saved', address: data.business.address || '' })
                if (data.services.length === 0) setPhase(1)
                else if (!hasOpenDay(loadedWeek)) setPhase(2)
                else setPhase(3)
            })
            .catch((err) => {
                console.error('Setup load failed:', err)
                if (!cancelled) setPhase('failed')
            })
        return () => { cancelled = true }
    }, [owned])

    useEffect(() => {
        if (typeof phase === 'number') headingRef.current?.focus({ preventScroll: true })
    }, [phase])

    const setDetail = (patch) => setDetails((d) => {
        const next = { ...d, ...patch }
        if ('business_name' in patch && !d.slugEdited) next.slug = slugFrom(patch.business_name)
        return next
    })

    // onboard1: a business whose services all happen at the client's place or online has no door to show.
    const visitsOnly = services.length > 0 && services.every((sv) => Array.isArray(sv.modes) && sv.modes.length > 0 && !sv.modes.includes('at_business'))

    const draftBusiness = useMemo(() => ({
        ...(business || {}),
        business_name: details.business_name,
        slug: details.slug,
        category: details.category,
        category_detail: details.category === 'other' ? details.categoryDetail.trim() : null,
        city: cityOf(details),
        neighbourhood: details.neighbourhood,
        country: details.country,
        // setup2: the preview keeps the business's own clock (a Lagos owner's page reads Lagos time).
        timezone: timezoneForPlace(details.country, cityOf(details)),
        currency: currencyOf(details.country),
        phone: details.phone,
        whatsapp: details.phone,
        description: extras.description,
        address: extras.address,
    }), [business, details, extras])

    useEffect(() => {
        const el = aboutRef.current
        if (!el) return
        el.style.height = 'auto'
        el.style.height = `${el.scrollHeight + 2}px`
    }, [extras.description, phase])

    const strength = useMemo(() => {
        const s = pageStrength({ business: draftBusiness, services, hours: rowsFromWeek(week) })
        const missing = []
        if (!draftBusiness.description?.trim()) missing.push('A description')
        if (!draftBusiness.address?.trim()) missing.push('Your address')
        if (!draftBusiness.logo_url) missing.push('A logo')
        if (!draftBusiness.banner_url) missing.push('A cover photo')
        return { ...s, missing }
    }, [draftBusiness, services, week])

    const go = (next) => {
        setShowErrors(false)
        setFormError('')
        setPhase(next)
        window.scrollTo({ top: 0 })
    }

    const run = async (task) => {
        setSaving(true)
        setFormError('')
        try {
            await task()
        } catch (err) {
            console.error('Setup save failed:', err)
            const { field, message } = setupError(err)
            if (field === 'slug') {
                setShowErrors(true)
                setDetails((d) => ({ ...d, slugEdited: true }))
            }
            setFormError(message)
        } finally {
            setSaving(false)
        }
    }

    const submitDetails = () => {
        const problems = detailProblems(details, slugState)
        if (Object.keys(problems).length > 0) { setShowErrors(true); return }
        const payload = { ...details, city: cityOf(details), address: extras.address }
        run(async () => {
            const saved = business ? await saveDetails(business.id, payload) : await createDraft(user.id, payload)
            // onboard1: the spot picked on this step goes on the map with the details. A pin that does
            // not save never stops setup; the Business page can set it again.
            if (spot && spot.how !== 'saved') {
                try {
                    await pinShopHere({ businessId: saved.id, lat: spot.lat, lng: spot.lng })
                    setSpot({ ...spot, how: 'saved' })
                } catch (err) {
                    console.warn('Pin not saved:', err.message)
                }
            }
            setBusiness(saved)
            if (!business) refreshProfile?.()
            go(1)
        })
    }

    const submitServices = () => {
        if (!servicesValid(services, currencyOf(details.country))) { setShowErrors(true); return }
        run(async () => {
            const saved = await saveServices(business.id, services, savedServiceIds)
            setServices(saved.map((s) => ({ ...s, key: s.key })))
            setSavedServiceIds(saved.map((s) => s.id))
            go(2)
        })
    }

    const submitHours = () => {
        if (!hasOpenDay(week) || weekProblems(week).some(Boolean)) { setShowErrors(true); return }
        run(async () => {
            setHourRows(await saveHours(business.id, week, hourRows))
            go(3)
        })
    }

    const submitLaunch = () => {
        run(async () => {
            await updateBusiness(business.id, {
                description: extras.description.trim() || null,
                address: extras.address.trim() || null,
            })
            setBusiness(await goLive(business.id))
            setPhase('live')
            window.scrollTo({ top: 0 })
        })
    }

    const pickImage = useCallback(async (shape, file) => {
        setMedia((m) => ({ ...m, [shape]: { busy: true, error: '' } }))
        try {
            const blob = await prepareImage(file, shape)
            const column = MEDIA_SHAPES[shape].column
            const url = await uploadBusinessImage(business.id, shape, blob, business[column])
            setBusiness(await updateBusiness(business.id, { [column]: url }))
            setMedia((m) => ({ ...m, [shape]: { busy: false, error: '' } }))
        } catch (err) {
            console.error('Photo upload failed:', err)
            const message = err?.message && !err.statusCode ? err.message : 'That photo did not upload. Try again.'
            setMedia((m) => ({ ...m, [shape]: { busy: false, error: message } }))
        }
    }, [business])

    const removeImage = useCallback(async (shape) => {
        const column = MEDIA_SHAPES[shape].column
        setMedia((m) => ({ ...m, [shape]: { busy: true, error: '' } }))
        try {
            await removeBusinessImage(business.id, business[column])
            setBusiness(await updateBusiness(business.id, { [column]: null }))
            setMedia((m) => ({ ...m, [shape]: { busy: false, error: '' } }))
        } catch (err) {
            console.error('Photo remove failed:', err)
            setMedia((m) => ({ ...m, [shape]: { busy: false, error: 'We could not remove that photo. Try again.' } }))
        }
    }, [business])

    const finish = async () => {
        setFinishing(true)
        await refreshProfile()
        navigate('/portal', { replace: true })
    }

    if (owned?.launched_at && phase !== 'live') return <Navigate to="/portal" replace />
    if (phase === 'loading') return <AppLoader />

    const submit = [submitDetails, submitServices, submitHours, submitLaunch][phase]
    const showIn = () => showFirstProblem('.lc-setup__form')
    const problems = showErrors && phase === 0 ? detailProblems(details, slugState) : {}
    const footAlert = (() => {
        if (formError) {
            const slug = /address|link/i.test(formError) && phase === 0
            return { tone: slug ? 'warning' : 'danger', title: formError, action: slug ? { label: 'Show me', onClick: showIn } : { label: 'Try again', onClick: submit } }
        }
        if (!showErrors) return null
        if (phase === 0) {
            const order = ['business_name', 'slug', 'category', 'categoryDetail', 'region', 'city', 'phone']
            const inOrder = Object.fromEntries(order.filter((k) => problems[k]).map((k) => [k, problems[k]]).concat(Object.entries(problems).filter(([k]) => !order.includes(k))))
            return fixSummary(inOrder, SETUP_WORDS, '.lc-setup__form')
        }
        if (phase === 1) {
            if (services.length === 0) return { tone: 'warning', title: 'Add at least one service.', action: { label: 'Add a service', onClick: () => document.querySelector('.lc-setup__form .biz-svc__addrow')?.click() } }
            return { tone: 'warning', title: 'Finish the highlighted service.', action: { label: 'Show me', onClick: showIn } }
        }
        if (phase === 2) {
            if (!hasOpenDay(week)) return { tone: 'warning', title: 'Open at least one day so clients can book.', action: { label: 'Show me', onClick: () => document.querySelector('.lc-setup__form .biz-sched')?.scrollIntoView({ block: 'center' }) } }
            return { tone: 'warning', title: 'Fix the highlighted hours.', action: { label: 'Show me', onClick: showIn } }
        }
        return null
    })()
    const slugInfo = SLUG_STATUS[slugState]
    const preview = <PublicPageView business={draftBusiness} services={services} week={week} preview />
    const inSteps = typeof phase === 'number'
    const staged = inSteps || phase === 'welcome' || phase === 'live'
    // The city behind the phone: the visitor's on welcome, then the one the business is in.
    const world = phase === 'welcome' ? worldOf() : worldOf(phase === 'live' ? business : { city: cityOf(details), country: details.country })

    return (
        <div className={`lc-setup${staged ? '' : ' lc-setup--solo'}${inSteps ? ' lc-setup--steps' : ''}`}>

            <div className="lc-setup__work">
                <header className="lc-setup__top">
                    <span className="lc-setup__brand"><Mark size={26} /><Wordmark /></span>
                    {typeof phase === 'number' && <div className="lc-setup__stepper"><Stepper steps={STEPS} current={phase} /></div>}
                    {inSteps && (
                        <span className="lc-setup__topactions">
                            {!isDesktop && (
                                // setup2: two quiet actions side by side, Preview marked by its colour, not by a box.
                                <Button variant="quiet" size="sm" icon={Eye} className="lc-setup__preview" onClick={() => setPreviewOpen(true)}>Preview</Button>
                            )}
                            <Button variant="quiet" size="sm" to="/client">Finish later</Button>
                        </span>
                    )}
                </header>

                {phase === 'welcome' && <Welcome onStart={() => go(0)} onLater={() => navigate('/client')} />}
                {phase === 'welcome' && !isDesktop && (
                    <div className="lc-setup__showcase">
                        <CityWall world={world} />
                        <ExamplePage world={world} />
                    </div>
                )}

                {phase === 'failed' && (
                    <section className="lc-setup__welcome">
                        <h1 className="lc-setup__hero">We could not load your setup.</h1>
                        <p className="lc-setup__lede">Check your connection, then reload the page. Everything you saved is safe.</p>
                        <div className="lc-setup__welcomeactions"><Button onClick={() => window.location.reload()}>Reload</Button></div>
                    </section>
                )}

                {phase === 'live' && <LiveScreen business={business} world={world} strength={strength} onDone={finish} finishing={finishing} media={media} onPickImage={pickImage} />}

                {typeof phase === 'number' && (
                    <form
                        className="lc-setup__form"
                        noValidate
                        onSubmit={(event) => { event.preventDefault(); submit() }}
                    >
                        <div className="lc-setup__intro">
                            <h1 ref={headingRef} tabIndex={-1} className="lc-setup__title">
                                {['Tell us about your business', 'What do you offer?', 'When can clients book?', 'Make it yours'][phase]}
                            </h1>
                            <p className="lc-setup__lede">
                                {[
                                    'This is the first thing clients see.',
                                    'Add at least one service. You can change prices and add more later.',
                                    'Set your usual week. You can change it any time.',
                                    'Photos and a few words help clients choose you. All optional.',
                                ][phase]}
                            </p>
                        </div>

                        {phase === 0 && (
                            <div className="lc-setup__fields">
                                <Field label="Business name" error={problems.business_name}>
                                    <Input
                                        value={details.business_name}
                                        onChange={(e) => setDetail({ business_name: e.target.value })}
                                        placeholder={details.country === 'PT' ? 'Barbearia do Rossio' : details.country === 'NG' ? 'Adaeze Hair Studio' : 'Your business name'}
                                        maxLength={80}
                                        autoComplete="organization"
                                    />
                                </Field>

                                <Field
                                    label="Your web address"
                                    error={problems.slug}
                                    hint={slugInfo ? undefined : 'Letters, numbers and hyphens'}
                                >
                                    <AffixInput
                                        prefix={`${publicHost()}/`}
                                        mono
                                        value={details.slug}
                                        onChange={(e) => setDetail({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 60), slugEdited: true })}
                                        placeholder={details.country === 'PT' ? 'barbearia-do-rossio' : details.country === 'NG' ? 'adaeze-hair-studio' : 'your-business-name'}
                                        autoComplete="off"
                                        autoCapitalize="none"
                                        spellCheck={false}
                                    />
                                </Field>
                                <p className="lc-setup__slugstatus" aria-live="polite">
                                    {!problems.slug && slugInfo && (
                                        <>
                                            <Status tone={slugInfo.tone} size="sm">{slugInfo.word}</Status>
                                            <span>{slugInfo.text}</span>
                                        </>
                                    )}
                                </p>

                                <Field label="Type of business" error={problems.category}>
                                    <Picker
                                        value={details.category}
                                        onChange={(category) => setDetail({ category })}
                                        options={CATEGORIES}
                                        popular={POPULAR_CATEGORIES}
                                        searchable
                                        title="Type of business"
                                        searchPlaceholder="Search, like barber or pilates"
                                        emptyText="Nothing matches. Choose Something else at the end."
                                    />
                                </Field>
                                {details.category === 'other' && (
                                    <Field label="What kind of business?" error={problems.categoryDetail} hint="Shown on your page, like Surf school">
                                        <Input
                                            value={details.categoryDetail}
                                            onChange={(e) => setDetail({ categoryDetail: e.target.value })}
                                            maxLength={60}
                                            autoComplete="off"
                                        />
                                    </Field>
                                )}

                                <LocationFields
                                    value={details}
                                    onChange={setDetail}
                                    problems={problems}
                                    pairClass="lc-setup__pair"
                                    onCountry={(country) => { countryPicked.current = true; if (!details.phone) setDetail({ phoneCountry: country }) }}
                                />

                                {/* onboard1: where clients find you, with the place it gives on the map, right under the town. */}
                                <Field
                                    label="Street address"
                                    optional
                                    hint={visitsOnly ? 'Only for working out travel. Your page does not show it.' : 'Clients coming to you get directions to it.'}
                                >
                                    <AddressField
                                        value={extras.address}
                                        onChange={(address) => { setExtras((x) => ({ ...x, address })); if (spot?.how === 'address') setSpot(null) }}
                                        onPick={(picked) => setSpot({ ...picked, how: 'address' })}
                                        country={details.country}
                                        city={cityOf(details)}
                                        placeholder={details.country === 'PT' ? 'Rua dos Anjos 42' : details.country === 'NG' ? '12 Admiralty Way' : 'Street and number'}
                                    />
                                </Field>
                                <SetupPin spot={spot} onSpot={setSpot} />

                                <Field label="Business phone" error={problems.phone} hint="So we can reach you about bookings. Never shown to clients">
                                    <PhoneField
                                        value={details.phone}
                                        country={details.phoneCountry}
                                        popular={POPULAR_COUNTRIES}
                                        onCountryChange={(phoneCountry) => setDetail({ phoneCountry })}
                                        onChange={({ e164, valid }) => setDetail({ phone: e164, phoneValid: valid })}
                                        placeholder={details.phoneCountry === 'NG' ? '801 234 5678' : details.phoneCountry === 'PT' ? '912 345 678' : ''}
                                    />
                                </Field>
                            </div>
                        )}

                        {phase === 1 && (
                            <ServiceEditor
                                services={services}
                                onChange={setServices}
                                suggestions={suggestionsFor(details.category)}
                                showErrors={showErrors}
                                currency={currencyOf(details.country)}
                            />
                        )}

                        {phase === 2 && (
                            <>
                                <HoursEditor week={week} onChange={setWeek} weekAt="bottom" />
                            </>
                        )}

                        {phase === 3 && (
                            <div className="lc-setup__fields">
                                <div className="lc-setup__media">
                                    <ImagePicker
                                        shape="logo"
                                        label="Logo"
                                        hint="Square works best. Until then, your tile shows."
                                        value={business?.logo_url}
                                        fallback={<BusinessMark business={{ ...draftBusiness, logo_url: null }} />}
                                        busy={media.logo.busy}
                                        error={media.logo.error}
                                        onPick={(file) => pickImage('logo', file)}
                                        onRemove={() => removeImage('logo')}
                                    />
                                    <ImagePicker
                                        shape="cover"
                                        label="Cover photo"
                                        hint="Your chair, your shop front or your best work. Wide photos work best. Tap or drop a photo."
                                        value={business?.banner_url}
                                        fallback={<BusinessCover business={{ ...draftBusiness, banner_url: null }} />}
                                        busy={media.cover.busy}
                                        error={media.cover.error}
                                        onPick={(file) => pickImage('cover', file)}
                                        onRemove={() => removeImage('cover')}
                                    />
                                </div>
                                <Field
                                    label="About you"
                                    optional
                                    hint={extras.description.length > ABOUT_MAX * 0.8
                                        ? `${ABOUT_MAX - extras.description.length} characters left`
                                        : 'Two lines on what makes you worth the visit'}
                                >
                                    <Textarea
                                        ref={aboutRef}
                                        className="ui-input ui-input--area lc-setup__about"
                                        rows={2}
                                        value={extras.description}
                                        onChange={(e) => setExtras((x) => ({ ...x, description: e.target.value }))}
                                        maxLength={ABOUT_MAX}
                                        placeholder={aboutExample(details.category, areaName(details.neighbourhood) || cityOf(details) || (countryAlone(details.country) ? countryLabel(details.country) : ''))}
                                    />
                                </Field>
                                <div className="lc-setup__golive">
                                    <p className="lc-setup__golivelink">
                                        Your page goes live at <strong>{publicHost()}/{details.slug}</strong>
                                    </p>
                                    <p className="lc-setup__golivenote">
                                        {strength.missing.length
                                            ? `Still worth adding: ${andList(strength.missing.map((m) => m.replace(/^(A|An|Your) /, (w) => w.toLowerCase())))}.`
                                            : 'Everything is in place.'}
                                    </p>
                                </div>
                            </div>
                        )}

                        <footer className="lc-setup__foot">
                            {/* clean3 F1 and F6: every problem with this step rises above Continue, one at a time;
                                field problems summed up with Show me, a failed save in red with Try again. */}
                            {footAlert && <PopAlert {...footAlert} onClose={() => { setShowErrors(false); setFormError('') }} />}
                            {phase > 0 || !business ? (
                                <Button variant="quiet" icon={ArrowLeft} onClick={() => go(phase === 0 ? 'welcome' : phase - 1)} disabled={saving}>
                                    Back
                                </Button>
                            ) : <span />}
                            <span className="lc-setup__footright">
                                <Button type="submit" loading={saving} iconRight={phase === 3 ? undefined : ArrowRight}>
                                    {phase === 3 ? 'Go live' : 'Continue'}
                                </Button>
                            </span>
                        </footer>
                    </form>
                )}
            </div>

            {isDesktop && staged && (
                <aside className="lc-setup__stage" aria-label={phase === 'welcome' ? 'Example booking page' : 'Your page on a phone'}>
                    <CityWall world={phase === 'live' ? patternOf(business) : world} />
                    {phase !== 'welcome' && <div className="lc-setup__stagehead">
                        {inSteps && (
                            <>
                                <span className="lc-setup__stagelabel"><span className="lc-setup__pulse" aria-hidden="true" />Live preview</span>
                                <span className="lc-setup__strength">
                                    <Ring value={strength.value} size={30} stroke={3.5} label={`Page ${strength.percent}% complete`} />
                                    <span><strong className="lc-setup__num">{strength.percent}%</strong> page strength</span>
                                </span>
                            </>
                        )}
                        {phase === 'live' && (
                            <span className="lc-setup__stagelabel"><span className="lc-setup__pulse" aria-hidden="true" />Your page is live</span>
                        )}
                    </div>}
                    {phase === 'welcome' ? <ExamplePage world={world} /> : <PhoneFrame label="Your page on a phone">{preview}</PhoneFrame>}
                </aside>
            )}

            <Sheet open={previewOpen && !isDesktop} onClose={() => setPreviewOpen(false)} title="Your page" wide>
                <div className="lc-setup__sheetpreview">{preview}</div>
            </Sheet>
        </div>
    )
}

export default Setup
