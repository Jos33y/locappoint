import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useSearchParams } from 'react-router-dom'
import { ArrowLeftRight, ChevronRight, CirclePlay, Clock, LifeBuoy, LogOut, Menu, Plus, Search, Settings, Share2 } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { loadBooking, loadWorkspace, pageStrength } from '../../services/business'
import { describeItem } from '../../services/inbox'
import { InboxProvider } from '../inbox/InboxContext'
import { InboxBell } from '../inbox/InboxBell'
import { WorkspaceContext } from './WorkspaceContext'
import { HELP_NAV, HUBS, NAV_ITEMS, hubFor, staffCanSee } from './nav'
import { useSupportUnread } from '../support/useSupportUnread'
import { BrandLoader, Mark, Ring, Wordmark } from './Brand'
import { BusinessMark } from '../brand/BusinessFace'
import { Button, Sheet } from '../ui'
import NewBookingSheet from './NewBookingSheet'
import BookingDetailSheet from './BookingDetailSheet'
import ShareLink from './ShareLink'
import PosterSheet from './PosterSheet'
import { pageUrl } from '../../services/links'
import Tour from './Tour'
import CommandPalette from './CommandPalette'
import PushSetup from '../common/PushSetup'
import AccountMenu from './AccountMenu'
import { useDaylight } from './useDaylight'
import '../../styles/business/shell.css'
import '../../styles/support.css'

// The floating + belongs where bookings are; on Page, Hours or Settings it only covers content.

const NavItem = ({ item, onClick, compact = false, count = 0 }) => {
    const Icon = item.icon
    return (
        <NavLink to={item.to} end={item.end} className="biz-navlink" onClick={onClick} data-tour={item.tour}>
            <Icon size={compact ? 20 : 18} aria-hidden="true" />
            <span className="biz-navlink__label">{item.label}</span>
            {item.planned && <span className="biz-soon">Soon</span>}
            {count > 0 && <span className="biz-navlink__count" aria-label={`${count} new ${count === 1 ? 'reply' : 'replies'}`}>{count}</span>}
        </NavLink>
    )
}

const ShellSkeleton = () => (
    <div className="biz-page" aria-hidden="true">
        <span className="lc-skel" style={{ width: 120, height: 16 }} />
        <span className="lc-skel" style={{ width: '55%', height: 40 }} />
        <span className="lc-skel" style={{ width: '100%', height: 72 }} />
        {[0, 1, 2].map((i) => <span key={i} className="lc-skel" style={{ width: '100%', height: 84 }} />)}
    </div>
)

// nav1: the tablet rail's order. Phone bar keeps its own (Today, Calendar, New booking, Clients, More).
const RAIL_ORDER = { '/portal': 1, '/portal/calendar': 2, '/portal/bookings': 3, '/portal/clients': 4 }

const TOUR_KEY = 'locappoint_tour_done'

const tourSeen = () => {
    try { return localStorage.getItem(TOUR_KEY) === '1' } catch { return true }
}

// nav1: the open hub lists its pages under it; the others stay one row.
const HubLink = ({ hub, active }) => {
    const Icon = hub.icon
    return (
        <>
            <Link
                to={hub.pages[0].to}
                className={`biz-navlink${active ? ' active is-open' : ''}`}
                aria-current={active ? 'true' : undefined}
                aria-expanded={active}
                data-tour={hub.tour}
            >
                <Icon size={18} aria-hidden="true" />
                <span className="biz-navlink__label">{hub.label}</span>
            </Link>
            {active && (
                <div className="biz-navsub" role="group" aria-label={hub.label}>
                    {hub.pages.map((page) => (
                        <NavLink key={page.to} to={page.to} className="biz-navsub__link">{page.name}</NavLink>
                    ))}
                </div>
            )}
        </>
    )
}

// nav1: Help is lit for Help and for Support, and carries Support's unread replies.
const HelpLink = ({ pathname, count, onClick, compact = false }) => {
    const Icon = HELP_NAV.icon
    const on = pathname === HELP_NAV.to || HELP_NAV.also.some((p) => pathname.startsWith(p))
    return (
        <Link to={HELP_NAV.to} className={`biz-navlink${on ? ' active' : ''}`} aria-current={on ? 'page' : undefined} onClick={onClick} data-tour={compact ? undefined : HELP_NAV.tour}>
            <Icon size={compact ? 20 : 18} aria-hidden="true" />
            <span className="biz-navlink__label">{HELP_NAV.label}</span>
            {count > 0 && <span className="biz-navlink__count" aria-label={`${count} new ${count === 1 ? 'reply' : 'replies'}`}>{count}</span>}
        </Link>
    )
}

// nav1: More on a phone is one screen: icon tiles with short labels, full names for screen readers.
const Tile = ({ to, label, name, icon: Icon, onClick }) => (
    <NavLink to={to} className="biz-tile" aria-label={name || label} title={name || label} onClick={onClick}>
        <Icon size={22} aria-hidden="true" />
        <span className="biz-tile__label">{label}</span>
    </NavLink>
)

const StartRow = ({ strength }) => (
    <NavLink to="/portal/start" className="biz-navlink biz-startrow" data-tour="start">
        <Ring value={strength.value} size={18} stroke={2.5} label={`Setup ${strength.percent}% done`} />
        <span className="biz-navlink__label">Getting started</span>
        <span className="biz-startrow__pct biz-num">{strength.percent}%</span>
    </NavLink>
)

const StartCard = ({ strength, onClick }) => (
    <Link to="/portal/start" className="biz-strength" onClick={onClick}>
        <Ring value={strength.value} size={34} stroke={3.5} label={`Setup ${strength.percent}% done`} />
        <span className="biz-strength__text">
            <strong>Getting started <span className="biz-num">{strength.percent}%</span></strong>
            <small>{strength.next ? `Next: ${strength.next.label.toLowerCase()}` : 'Finish your page'}</small>
        </span>
    </Link>
)

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)

const TopClock = ({ timeZone = 'Europe/Lisbon' }) => {
    const [now, setNow] = useState(() => new Date())
    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 30000)
        return () => clearInterval(timer)
    }, [])
    const time = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now)
    const day = new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'long' }).format(now)
    const city = timeZone.split('/').pop().replace(/_/g, ' ')
    return (
        <span className="biz-clock">
            <Clock size={15} aria-hidden="true" />
            <span>{day}</span>
            <span className="biz-clock__time biz-num">{time}</span>
            <span className="biz-clock__zone">{city} time</span>
        </span>
    )
}

const BusinessShell = () => {
    const { user, userProfile, business: ownedBusiness, signOut, setMode } = useAuth()
    const location = useLocation()
    const [params, setParams] = useSearchParams()
    const [workspace, setWorkspace] = useState(null)
    const [loadError, setLoadError] = useState('')
    const [bookingsVersion, setBookingsVersion] = useState(0)
    const [newBooking, setNewBooking] = useState(null)
    const [openBookingRow, setOpenBookingRow] = useState(null)
    const [moreOpen, setMoreOpen] = useState(false)
    const [shareOpen, setShareOpen] = useState(false)
    const [posterOpen, setPosterOpen] = useState(false)
    const [tourOpen, setTourOpen] = useState(false)
    const [cmdOpen, setCmdOpen] = useState(false)
    const [toast, setToast] = useState(null)
    const toastTimer = useRef(null)

    useEffect(() => { setMode('business') }, [setMode])

    const reloadWorkspace = useCallback(async () => {
        if (!ownedBusiness?.id || !ownedBusiness.launched_at) return
        try {
            setLoadError('')
            setWorkspace(await loadWorkspace(ownedBusiness.id))
        } catch (err) {
            console.error('Workspace load failed:', err)
            setLoadError('We could not load your business. Check your connection, then reload the page.')
        }
    }, [ownedBusiness?.id, ownedBusiness?.launched_at])

    useEffect(() => { reloadWorkspace() }, [reloadWorkspace])
    useEffect(() => () => clearTimeout(toastTimer.current), [])

    const notify = useCallback((message) => {
        clearTimeout(toastTimer.current)
        setToast({ message, key: Date.now() })
        toastTimer.current = setTimeout(() => setToast(null), 3200)
    }, [])

    const refreshBookings = useCallback(() => setBookingsVersion((v) => v + 1), [])
    const openNewBooking = useCallback((prefill = {}) => setNewBooking(prefill), [])
    const closeNewBooking = useCallback(() => setNewBooking(null), [])
    const openBooking = useCallback((booking) => setOpenBookingRow(booking), [])
    const openTour = useCallback(() => {
        setMoreOpen(false)
        setTourOpen(true)
    }, [])
    const closeTour = useCallback(() => {
        setTourOpen(false)
        try { localStorage.setItem(TOUR_KEY, '1') } catch { /* noop */ }
    }, [])

    const staffOnly = Boolean(ownedBusiness?.staff)
    // The glow at the top of every page follows the real sun over the shop; Today gets the full sky.
    const daylight = useDaylight(workspace?.business || ownedBusiness)
    const onToday = location.pathname === '/portal' || location.pathname === '/portal/'
    const supportUnread = useSupportUnread({ side: 'business', businessId: ownedBusiness?.id || null, enabled: Boolean(ownedBusiness?.launched_at) })

    useEffect(() => {
        if (!workspace || tourSeen() || staffOnly) return undefined
        const timer = setTimeout(() => setTourOpen(true), 900)
        return () => clearTimeout(timer)
    }, [workspace, staffOnly])
    const closeBooking = useCallback(() => setOpenBookingRow(null), [])

    // A new inbox item: the calendar reloads and a toast says what happened.
    const onArrive = useCallback((row) => {
        refreshBookings()
        const d = describeItem(row)
        notify(`${d.label}: ${d.title}, ${d.day} ${d.time}`)
    }, [refreshBookings, notify])

    // Links from emails and notifications carry ?booking=<id>. Open that booking, then drop the parameter.
    const bookingParam = params.get('booking')
    const businessId = workspace?.business?.id
    useEffect(() => {
        if (!bookingParam || !businessId) return undefined
        let cancelled = false
        loadBooking(businessId, bookingParam)
            .then((row) => {
                if (cancelled) return
                if (row) openBooking(row)
                else notify('That booking is no longer in your calendar')
            })
            .catch((err) => console.error('Booking link failed:', err))
            .finally(() => {
                if (!cancelled) setParams((prev) => { const next = new URLSearchParams(prev); next.delete('booking'); return next }, { replace: true })
            })
        return () => { cancelled = true }
    }, [bookingParam, businessId, openBooking, notify, setParams])

    const value = useMemo(() => {
        if (!workspace) return null
        const me = workspace.members.find((m) => m.user_id === user?.id) || null
        return {
            ...workspace,
            me,
            isOwner: me?.role === 'owner',
            bookableMembers: workspace.members.filter((m) => m.is_bookable),
            activeServices: workspace.services.filter((s) => s.is_active),
            strength: pageStrength(workspace),
            reloadWorkspace,
            bookingsVersion,
            refreshBookings,
            openNewBooking,
            openBooking,
            openTour,
            notify,
        }
    }, [workspace, user?.id, reloadWorkspace, bookingsVersion, refreshBookings, openNewBooking, openBooking, openTour, notify])

    const paletteActions = useMemo(() => [
        { label: 'New booking', icon: Plus, run: () => openNewBooking(), keywords: ['add', 'book', 'walk-in', 'phone call'] },
        { label: 'Share your booking link', icon: Share2, run: () => setShareOpen(true), keywords: ['link', 'whatsapp', 'copy'] },
        { label: 'Replay the tour', icon: CirclePlay, run: openTour, keywords: ['help', 'guide', 'how'] },
        { label: 'Switch to Booking', icon: ArrowLeftRight, to: '/client', keywords: ['client', 'book as a client'] },
    ], [openNewBooking, openTour])

    useEffect(() => {
        const onKey = (event) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
                event.preventDefault()
                setCmdOpen((open) => !open)
            }
        }
        document.addEventListener('keydown', onKey)
        return () => document.removeEventListener('keydown', onKey)
    }, [])

    if (!ownedBusiness?.launched_at) {
        if (location.pathname !== '/portal/setup') return <Navigate to="/portal/setup" replace />
        return <Outlet />
    }

    if (staffOnly && !staffCanSee(location.pathname)) return <Navigate to="/portal" replace />

    const business = value?.business || ownedBusiness
    const hubs = staffOnly ? [] : HUBS
    const tabs = NAV_ITEMS.filter((item) => item.tab)
    const offTab = NAV_ITEMS.filter((item) => !item.tab && (!staffOnly || staffCanSee(item.to)))
    const moreActive = !tabs.some((item) => (item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)))
    const strength = value?.strength
    const setupOpen = !staffOnly && Boolean(strength && strength.percent < 100)
    const hub = hubFor(location.pathname)
    const helpOpen = location.pathname.startsWith('/portal/help') || location.pathname.startsWith('/portal/support')
    // nav1: pages the tablet rail names itself. On a phone More is lit for them (they live in More);
    // on the rail they are lit where they are, so More is marked to stay dark there (CSS).
    const railNamed = Boolean(hub) || helpOpen || location.pathname.startsWith('/portal/bookings')

    return (
        <InboxProvider audience="business" onArrive={onArrive}>
            <div className="biz-shell">
                <aside className="biz-sidebar" aria-label="Business navigation">
                    <div className="biz-brand">
                        <Mark size={28} />
                        <Wordmark />
                    </div>

                    <Link to={staffOnly ? '/portal' : '/portal/page'} className="biz-bizcard">
                        <span className="biz-avatar biz-avatar--business biz-avatar--logo"><BusinessMark business={business} /></span>
                        <span className="biz-bizcard__text">
                            <strong>{business.business_name}</strong>
                            <small className={business.is_active === false ? 'is-paused' : ''}>
                                {staffOnly ? 'Your calendar' : business.is_active === false ? 'Bookings paused' : 'Taking bookings'}
                            </small>
                        </span>
                        {!staffOnly && <ChevronRight size={16} aria-hidden="true" className="biz-bizcard__chevron" />}
                    </Link>

                    <nav className="biz-sidebar__nav" aria-label="Main">
                        <div className="biz-navgroup">
                            {NAV_ITEMS.map((item) => <NavItem key={item.to} item={item} />)}
                        </div>
                        <div className="biz-navgroup">
                            {hubs.map((item) => <HubLink key={item.id} hub={item} active={item === hub} />)}
                        </div>
                        <div className="biz-navgroup biz-navgroup--support">
                            <HelpLink pathname={location.pathname} count={supportUnread} />
                        </div>
                    </nav>

                    <div className="biz-sidebar__foot">
                        {setupOpen && <StartRow strength={strength} />}
                        <AccountMenu name={userProfile?.full_name || ''} email={user?.email || ''} onSignOut={signOut} />
                    </div>
                </aside>

                <div className={`biz-main biz-main--${daylight.light}${onToday ? ' is-today' : ''}`}>
                    <div className="biz-ambient" aria-hidden="true" />
                    <header className="biz-topbar">
                        <span className="biz-topbar__brand">
                            <Mark size={26} />
                            <span className="biz-topbar__name">{business.business_name}</span>
                        </span>
                        <span className="biz-topbar__title"><TopClock timeZone={value?.business?.timezone} /></span>
                        <button type="button" className="biz-search" onClick={() => setCmdOpen(true)} aria-keyshortcuts={IS_MAC ? 'Meta+K' : 'Control+K'}>
                            <Search size={16} aria-hidden="true" />
                            <span>Search or jump to</span>
                            <kbd>{IS_MAC ? '⌘K' : 'Ctrl K'}</kbd>
                        </button>
                        <div className="biz-topbar__actions">
                            <InboxBell to="/portal/notifications" />
                            <button type="button" className="biz-iconbtn biz-topbar__share" onClick={() => setShareOpen(true)} aria-label="Share your booking link">
                                <Share2 size={18} aria-hidden="true" />
                            </button>
                            <Button size="sm" icon={Plus} className="biz-topbar__new" onClick={() => openNewBooking()} disabled={!value} data-tour="new">
                                New booking
                            </Button>
                        </div>
                    </header>

                    <main className="biz-content">
                        {loadError ? (
                            <div className="biz-state" role="alert">
                                <BrandLoader label="Could not load" />
                                <p>{loadError}</p>
                                <Button variant="secondary" onClick={reloadWorkspace}>Try again</Button>
                            </div>
                        ) : value ? (
                            <WorkspaceContext.Provider value={value}>
                                {/* craft3: each hub page draws its tabs under its own title (HubTabs). */}
                                <Outlet />
                            </WorkspaceContext.Provider>
                        ) : (
                            <ShellSkeleton />
                        )}
                    </main>
                </div>

                <nav className="biz-tabbar biz-tabbar--work" aria-label="Business">
                    {tabs.flatMap((item, i) => {
                        const Icon = item.icon
                        const link = (
                            <NavLink key={item.to} to={item.to} end={item.end} className="biz-tab" data-tour={item.tour} style={{ '--rail-order': RAIL_ORDER[item.to] }}>
                                <Icon size={22} aria-hidden="true" />
                                <span>{item.label}</span>
                            </NavLink>
                        )
                        // craft1 C1: New booking lives in the bar, in the middle, so nothing floats over the page.
                        if (i !== 2) return [link]
                        return [(
                            <button key="new" type="button" className="biz-tab biz-tab--new" onClick={() => openNewBooking()} disabled={!value} aria-label="New booking" title="New booking" data-tour="new">
                                <span className="biz-tab__plus"><Plus size={22} aria-hidden="true" /></span>
                            </button>
                        ), link]
                    })}
                    {/* nav1: on a tablet the rail has room for every place, so there is no More there. */}
                    {offTab.map((item) => {
                        const Icon = item.icon
                        return (
                            <NavLink key={item.to} to={item.to} className="biz-tab biz-tab--rail" style={{ '--rail-order': RAIL_ORDER[item.to] }}>
                                <Icon size={22} aria-hidden="true" />
                                <span>{item.label}</span>
                            </NavLink>
                        )
                    })}
                    {hubs.map((item, i) => {
                        const Icon = item.icon
                        return (
                            <Link key={item.id} to={item.pages[0].to} className={`biz-tab biz-tab--rail${item === hub ? ' active' : ''}`} aria-current={item === hub ? 'true' : undefined} aria-label={item.label} style={{ '--rail-order': 10 + i }}>
                                <Icon size={22} aria-hidden="true" />
                                <span>{item.short}</span>
                            </Link>
                        )
                    })}
                    <Link to="/portal/help" className={`biz-tab biz-tab--rail${helpOpen ? ' active' : ''}`} aria-current={helpOpen ? 'page' : undefined} style={{ '--rail-order': 20 }}>
                        <LifeBuoy size={22} aria-hidden="true" />
                        <span>Help</span>
                    </Link>
                    <button type="button" className={`biz-tab biz-tab--more${moreActive && !railNamed ? ' active' : ''}${moreActive && railNamed ? ' is-onrail' : ''}`} onClick={() => setMoreOpen(true)} aria-haspopup="dialog" data-tour="more">
                        <Menu size={22} aria-hidden="true" />
                        <span>More</span>
                    </button>
                </nav>

                <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="More">
                    <div className="biz-more">
                        {setupOpen && <StartCard strength={strength} onClick={() => setMoreOpen(false)} />}
                        {/* craft1: what runs the day but has no tab (Bookings) is one tap away on a phone too. */}
                        {offTab.length > 0 && (
                            <section className="biz-tiles" aria-label="Run the day">
                                <p className="biz-navgroup__label">Run the day</p>
                                <div className="biz-tiles__grid">
                                    {offTab.map((item) => <Tile key={item.to} to={item.to} label={item.label} icon={item.icon} onClick={() => setMoreOpen(false)} />)}
                                </div>
                            </section>
                        )}
                        {hubs.map((group) => (
                            <section key={group.id} className="biz-tiles" aria-label={group.label}>
                                <p className="biz-navgroup__label">{group.label}</p>
                                <div className="biz-tiles__grid">
                                    {group.pages.map((page) => <Tile key={page.to} to={page.to} label={page.label} name={page.name} icon={page.icon} onClick={() => setMoreOpen(false)} />)}
                                </div>
                            </section>
                        ))}
                        <div className="biz-navgroup biz-more__rows">
                            <HelpLink pathname={location.pathname} count={supportUnread} compact onClick={() => setMoreOpen(false)} />
                            <NavLink to="/portal/settings" className="biz-navlink" onClick={() => setMoreOpen(false)}>
                                <Settings size={20} aria-hidden="true" />
                                <span className="biz-navlink__label">Settings</span>
                            </NavLink>
                            <Link to="/client" className="biz-navlink" onClick={() => setMoreOpen(false)}>
                                <ArrowLeftRight size={20} aria-hidden="true" />
                                <span className="biz-navlink__label">Switch to Booking</span>
                            </Link>
                            <button type="button" className="biz-navlink" onClick={signOut}>
                                <LogOut size={20} aria-hidden="true" />
                                <span className="biz-navlink__label">Sign out</span>
                            </button>
                        </div>
                    </div>
                </Sheet>

                {value && (
                    <WorkspaceContext.Provider value={value}>
                        <Sheet open={shareOpen} onClose={() => setShareOpen(false)} title="Your booking link">
                            <ShareLink business={value.business} onPoster={() => { setShareOpen(false); setPosterOpen(true) }} />
                        </Sheet>
                        <PosterSheet open={posterOpen} onClose={() => setPosterOpen(false)} business={value.business} link={pageUrl(value.business.slug)} qrLink={pageUrl(value.business.slug, 'qr')} notify={value.notify} />
                        <NewBookingSheet open={Boolean(newBooking)} prefill={newBooking} onClose={closeNewBooking} />
                        <BookingDetailSheet booking={openBookingRow} onClose={closeBooking} />
                        <Tour open={tourOpen} onClose={closeTour} />
                        <PushSetup audience="business" hold={tourOpen || (!staffOnly && !tourSeen())} />
                        <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} actions={paletteActions} businessId={businessId} staff={staffOnly} />
                    </WorkspaceContext.Provider>
                )}

                <div className="biz-toast" role="status" aria-live="polite">
                    {toast && <span key={toast.key} className="biz-toast__msg">{toast.message}</span>}
                </div>
            </div>
        </InboxProvider>
    )
}

export default BusinessShell
