import SiteCount from '@src/components/common/SiteCount'
import { createRoot } from 'react-dom/client'
import { Suspense, lazy, useMemo, useState } from 'react'
import { MemoryRouter, Navigate, Routes, Route, useLocation, useParams } from 'react-router-dom'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import '@fontsource/jetbrains-mono/latin-500.css'
import '@fontsource/inter/latin-ext-400.css'
import '@fontsource/inter/latin-ext-500.css'
import '@fontsource/inter/latin-ext-600.css'
import '@src/styles/tokens.css'
import '@src/styles/foundation.css'
import '@src/styles/reset.css'
import '@src/styles/base.css'
import '@src/styles/utilities.css'
import '@src/styles/forms.css'
import '@src/styles/ui.css'
import { AuthContext } from '@src/context_definition/AuthContextDefinition'
import BusinessShell from '@src/components/business/BusinessShell'
import PushSetup from '@src/components/common/PushSetup'
import Today from '@src/pages/business/Today'
import Calendar from '@src/pages/business/Calendar'
import Planned from '@src/pages/business/Planned'
import GettingStarted from '@src/pages/business/GettingStarted'
import Help from '@src/pages/business/Help'
import SupportPage from '@src/pages/business/SupportPage'
import Bookings from '@src/pages/business/Bookings'
import Policies from '@src/pages/app/legal/Policies'
import ClientSupport from '@src/pages/client/Support'
import Channels from '@src/pages/business/Channels'

import BusinessPage from '@src/pages/business/BusinessPage'
import Setup from '@src/pages/business/Setup'
import ServicesPage from '@src/pages/business/ServicesPage'
import HoursPage from '@src/pages/business/HoursPage'
import SettingsPage from '@src/pages/business/SettingsPage'
import { PageAlertHost } from '@src/components/ui/PageAlert'
import IncomingCall from '@src/components/call/IncomingCall'
import InboxPage from '@src/components/inbox/InboxPage'
import Insights from '@src/pages/business/Insights'
import Reviews from '@src/pages/business/Reviews'
import Invite from '@src/pages/business/Invite'
import Clients from '@src/pages/business/Clients'
import Team from '@src/pages/business/Team'
import TeamJoin from '@src/pages/app/TeamJoin'
import ClientHome from '@src/pages/client/Home'
import ClientAppointments from '@src/pages/client/MyAppointments'
import ClientSearch from '@src/pages/client/Search'
import ClientProfile from '@src/pages/client/Profile'
import ManageBooking from '@src/pages/app/ManageBooking'
import CallRoom from '@src/pages/app/CallRoom'
import ChatRoom from '@src/pages/app/ChatRoom'
import PayReturn from '@src/pages/app/PayReturn'
import ReceiptPage from '@src/pages/app/ReceiptPage'
import PaymentsPage from '@src/pages/business/PaymentsPage'
import Verified from '@src/pages/business/Verified'
import GalleryPage from '@src/pages/business/GalleryPage'
import PublicBusinessPage from '@src/pages/app/PublicBusinessPage'
import { InboxProvider } from '@src/components/inbox/InboxContext'
import '@src/styles/client/client-shell.css'
import { DATA } from './fakeSupabase'
import { RouteBoundary } from '@src/components/common/ErrorBoundary'
import OfflineNotice from '@src/components/common/OfflineNotice'
import UpdateNotice from '@src/components/common/UpdateNotice'
import DeleteAccount from '@src/pages/app/legal/DeleteAccount'
import ErrorsTab from '@src/pages/admin/tabs/ErrorsTab'
import AdminDash from '@src/pages/admin/AdminDash'
import AdminShell from '@src/pages/admin/AdminShell'
import AppDownload from '@src/pages/app/AppDownload'
import AuthPage from '@src/pages/app/auth/AuthPage'
import ForgotPassword from '@src/pages/app/auth/ForgotPassword'
import ResetPassword from '@src/pages/app/auth/ResetPassword'
import { installErrorHandlers } from '@src/services/errors'
import QRCode from 'qrcode'
import '@src/styles/admin/admin.css'

const params = new URLSearchParams(window.location.search)
const start = params.get('path') || '/portal'
// shell=1 renders the client pages inside the real client shell (its top bar and phone tab bar).
const clientShell = params.get('shell') === '1'
if (params.get('logo') === '1') DATA.businesses[0].logo_url = '/brand/loca-app-icon.svg'
if (params.get('setup') === '1') DATA.businesses[0].launched_at = null
// A new owner on setup: signed in, no business anywhere yet.
if (params.get('newowner') === '1') DATA.businesses.length = 0
if (params.get('noservices') === '1') DATA.services.length = 0
// ownerfix1: ?longname=1, a long business name (with &email= for a long email), to check nothing ends in dots.
if (params.get('longname') === '1') {
  DATA.businesses[0].business_name = 'Trimline Grooming and Beard Studio Lekki'
}
if (params.get('nohours') === '1') DATA.availability.length = 0
if (params.get('lunch') === '1') DATA.availability.splice(0, DATA.availability.length, ...[1, 2, 3, 4, 5, 6].flatMap((d) => [['09:00:00', '13:00:00'], ['14:00:00', '19:00:00']].map(([s, e], i) => ({ id: `a${d}${i}`, business_id: 'b1', staff_id: null, day_of_week: d, start_time: s, end_time: e }))))
if (params.get('noinbox') === '1') DATA.inbox.length = 0
if (params.get('empty') === '1') Object.assign(DATA.businesses[0], { banner_url: null, logo_url: null, description: null, address: null, phone: null, whatsapp: null })
// The country every screen follows: Portugal unless ?country= (or an old ?city=) says otherwise,
// never the PC's own clock.
try {
  const asked = params.get('country') || { lagos: 'ng', porto: 'pt', lisbon: 'pt' }[params.get('city')] || 'pt'
  localStorage.setItem('lc.country', asked)
  localStorage.removeItem('lc.city')
} catch { /* noop */ }
try { if (params.get('tour') !== '1') localStorage.setItem('locappoint_tour_done', '1'); else localStorage.removeItem('locappoint_tour_done') } catch { /* noop */ }

window.__locaReportInDev = true
// traffic1: ?sitecount=1 lets the site's own counts run under the test browser.
if (params.get('sitecount') === '1') window.__countSite = true
// ?native=1 behaves like the phone apps; ?release=none or ?release=1 fakes the Android download note.
if (params.get('native')) window.__locaNative = params.get('native') === '1' ? true : params.get('native')
if (params.get('device')) window.__locaDevice = params.get('device')
// 1.0.8: ?phone=play or ?phone=site, with ,tecno for a phone that stops apps in the background.
if (params.get('phone')) {
  const [from, maker] = params.get('phone').split(',')
  window.__locaPhone = { installer: from === 'play' ? 'com.android.vending' : '', maker: maker || 'Google', brand: maker || 'google' }
}
// ?push=prompt|granted|denied stands in for the phone's notification permission; ?pushanswer= is what the person picks.
if (params.get('push')) {
  const handlers = {}
  let state = params.get('push')
  window.__pushCalls = []
  window.__locaPush = {
    checkPermissions: async () => ({ receive: state }),
    requestPermissions: async () => { window.__pushCalls.push('request'); state = params.get('pushanswer') || 'granted'; return { receive: state } },
    register: async () => { window.__pushCalls.push('register'); handlers.registration?.({ value: 'fake-fcm-token-0123456789abcdef' }) },
    createChannel: async (c) => { window.__pushCalls.push(`channel:${c.id}`) },
    addListener: async (name, fn) => { handlers[name] = fn; return { remove() {} } },
  }
  window.__pushTap = (link) => handlers.pushNotificationActionPerformed?.({ notification: { data: { link } } })
  try { if (params.get('asked') === '1') localStorage.setItem('locappoint_push_asked', '1'); else localStorage.removeItem('locappoint_push_asked') } catch { /* noop */ }
}
// ring1 part 2: the browser's notifications. Off unless asked for, so no test meets a real prompt.
// ?webpush=prompt|granted|denied stands in for a browser that can; ?webpush=ios for an iPhone browser
// not on the Home Screen; ?webanswer= is what the person picks; window.__webTap(link) is a tapped one.
{
  const asked = params.get('webpush')
  let state = asked === 'prompt' ? 'default' : asked
  window.__webCalls = []
  window.__locaWebPush = asked && asked !== 'ios'
    ? {
        supported: true,
        get permission() { return state },
        request: async () => { window.__webCalls.push('request'); state = params.get('webanswer') || 'granted'; return state },
        token: async () => { window.__webCalls.push('token'); return 'fake-web-token-0123456789abcdef' },
        listen: (fn) => { window.__webTap = fn },
      }
    : { supported: false, ios: asked === 'ios' }
  if (asked) {
    try {
      if (params.get('asked') === '1') localStorage.setItem('locappoint_push_asked', '1'); else localStorage.removeItem('locappoint_push_asked')
      if (params.get('firstday') === '1') localStorage.removeItem('locappoint_first_seen')
    } catch { /* noop */ }
  }
}
if (params.has('installed')) window.__locaAppVersion = params.get('installed')
if (params.has('release')) window.__locaRelease = params.get('release') === 'none' ? null : { version: '1.0.7', file: 'locappoint-1.0.7.apk', size: 6291456 }
window.__QRCode = QRCode
installErrorHandlers('app')

// A screen that fails on purpose: ?chunk=1 fails the way a stale deploy does.
const Crash = () => {
  if (params.get('chunk') === '1') throw new Error('Failed to fetch dynamically imported module: /assets/Calendar-old.js')
  throw new Error('Test crash in a screen')
}
const fmtDate = (v) => new Date(v).toLocaleDateString('en-GB')
const fmtTime = (v) => new Date(v).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

// One admin section on its own, for tests: /admin-view/overview, /admin-view/bookings and so on.
const AdminView = () => {
  const { section } = useParams()
  const [active, setActive] = useState(section)
  return <div className="admin"><main className="admin__content"><AdminDash activeSection={active} setActiveSection={setActive} loading={false} formatDate={fmtDate} formatTime={fmtTime} /></main><span id="__admin" hidden>{active}</span></div>
}
// admin1: the whole admin frame, signed in as staff, for tests: /admin-shell/overview and so on.
const AdminShellView = () => {
  const { section } = useParams()
  const [active, setActive] = useState(section)
  return (
    <AdminShell activeSection={active} setActiveSection={setActive} counts={{ support: 3, gallery: 6, verification: 1, blocks: 0 }} adminEmail="joseey.john@locappoint.com" adminName={params.get('noname') === '1' ? '' : 'Joseey John'} onLogout={() => { window.__loggedOut = true }}>
      <AdminDash activeSection={active} setActiveSection={setActive} loading={false} formatDate={fmtDate} formatTime={fmtTime} />
      <span id="__admin" hidden>{active}</span>
    </AdminShell>
  )
}

const Where = () => { const l = useLocation(); window.__path = l.pathname; window.__search = l.search; return <span id="__path" hidden>{l.pathname}</span> }

const Auth = ({ children }) => {
  const [mode, setMode] = useState('business')
  const value = useMemo(() => ({
    user: params.has('guest') ? null : { id: 'u1', email: params.get('email') || 'milesfarra@gmail.com' },
    userProfile: params.has('guest') ? null : { id: 'u1', email: params.get('email') || 'milesfarra@gmail.com', full_name: params.has('noname') ? '' : 'Miles Farra', created_at: params.get('newuser') === '1' ? new Date().toISOString() : '2026-03-14T10:00:00Z', ...(params.get('pushoff') === '1' ? { push_enabled: false } : {}) },
    business: params.has('nobiz') ? null : params.get('staff') === '1' ? { ...DATA.businesses[0], staff: true } : DATA.businesses[0],
    loading: false,
    mode, setMode,
    signOut: () => { window.__signedOut = true },
    refreshProfile: () => { window.__refreshed = (window.__refreshed || 0) + 1 },
    signInWithGoogle: async () => { window.__oauth = 'google'; return { data: {}, error: null } },
    signInWithApple: async () => { window.__oauth = 'apple'; return { data: {}, error: null } },
    signIn: async () => ({ data: null, error: null }),
    signUp: async (email, password, data) => { window.__signup = { email, data }; return { data: null, error: null } },
    resendConfirmation: async () => ({ error: null }),
  }), [mode])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// ?path=/ is the home page; lazy, so its stylesheets reach only that screen.
const AppHome = lazy(() => import('@src/pages/app/AppHome'))
const ForBusiness = lazy(() => import('@src/pages/app/ForBusiness'))
const PricingPage = lazy(() => import('@src/pages/app/PricingPage'))
const ToExplore = () => { const { search } = useLocation(); return <Navigate to={`/explore${search}`} replace /> }
const ClientLayout = lazy(() => import('@src/pages/client/ClientLayout'))
const Businesses = lazy(() => import('@src/pages/app/Businesses'))
const Contact = lazy(() => import('@src/pages/app/Contact'))
const Partnership = lazy(() => import('@src/pages/app/Partnership'))
const Privacy = lazy(() => import('@src/pages/app/legal/Privacy'))
const Terms = lazy(() => import('@src/pages/app/legal/Terms'))
const LegalNotice = lazy(() => import('@src/pages/app/legal/LegalNotice'))
const Subprocessors = lazy(() => import('@src/pages/app/legal/Subprocessors'))
const BlogIndex = lazy(() => import('@src/pages/app/blog/BlogIndex'))
const PlaceRoute = lazy(() => import('@src/pages/app/places/PlaceRoute'))
const BlogPost = lazy(() => import('@src/pages/app/blog/BlogPost'))
const OgCard = lazy(() => import('@src/pages/app/blog/OgCard'))
const GuidesIndex = lazy(() => import('@src/pages/app/guides/GuidesIndex'))
const GuidePost = lazy(() => import('@src/pages/app/guides/GuidePost'))
const HelpPage = lazy(() => import('@src/pages/app/guides/HelpPage'))
const AboutPage = lazy(() => import('@src/pages/app/guides/AboutPage'))
// content1b: a post's link preview card, for scripts/blog-og.mjs.
const OgRoute = () => {
    const { kind, slug } = useParams()
    return <Suspense fallback={null}><OgCard kind={kind} slug={slug} /></Suspense>
}

const App = () => (
  <Auth>
    <MemoryRouter initialEntries={[start]}>
      <Where />
      <SiteCount />
      <Routes>
        <Route path="/" element={<Suspense fallback={null}><AppHome /></Suspense>} />
        <Route path="/portal" element={<BusinessShell />}>
          <Route index element={<Today />} />
          <Route path="calendar" element={<Calendar />} />
          <Route path="bookings" element={<Bookings />} />
          <Route path="services" element={<ServicesPage />} />
          <Route path="page" element={<BusinessPage />} />
          <Route path="gallery" element={<GalleryPage />} />
          
          <Route path="hours" element={<HoursPage />} />
          
          <Route path="settings" element={<SettingsPage />} />
          <Route path="assistant" element={<Planned section="assistant" />} />
          <Route path="clients" element={<Clients />} />
          <Route path="team" element={<Team />} />
          <Route path="insights" element={<Insights />} />
          <Route path="notifications" element={<InboxPage audience="business" />} />
          <Route path="start" element={<GettingStarted />} />
          <Route path="help" element={<Help />} />
          <Route path="support" element={<SupportPage />} />
          <Route path="channels" element={<Channels />} />
          <Route path="reviews" element={<Reviews />} />
          <Route path="invite" element={<Invite />} />
          <Route path="payments" element={<PaymentsPage />} />
          <Route path="verified" element={<Verified />} />
          <Route path="setup" element={<Setup />} />
          <Route path="crash" element={<RouteBoundary><Crash /></RouteBoundary>} />
        </Route>
        {clientShell ? (
          <Route path="/client" element={<Suspense fallback={null}><ClientLayout /></Suspense>}>
            <Route index element={<ClientHome />} />
            <Route path="appointments" element={<ClientAppointments />} />
            <Route path="search" element={<ClientSearch />} />
            <Route path="profile" element={<ClientProfile />} />
          </Route>
        ) : (
          <>
            <Route path="/client" element={<><ClientHome /><PushSetup audience="client" /></>} />
            <Route path="/client/appointments" element={<ClientAppointments />} />
            <Route path="/client/search" element={<ClientSearch />} />
            <Route path="/client/profile" element={<ClientProfile />} />
          </>
        )}
        <Route path="/client/support" element={<ClientSupport />} />
        <Route path="/client/notifications" element={<InboxProvider audience="client"><InboxPage audience="client" /></InboxProvider>} />
        <Route path="/b/:token" element={<ManageBooking />} />
        <Route path="/b/:token/chat" element={<ChatRoom guest />} />
        <Route path="/b/:token/call" element={<CallRoom />} />
        <Route path="/join/:token" element={<CallRoom guest />} />
        <Route path="/call/:id" element={<CallRoom />} />
        <Route path="/chat/:id" element={<ChatRoom />} />
        <Route path="/pay/return" element={<PayReturn />} />
        <Route path="/r/:token" element={<ReceiptPage />} />
        <Route path="/team/:token" element={<TeamJoin />} />
        <Route path="/app" element={<AppDownload />} />
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/legal/delete-account" element={<DeleteAccount />} />
        <Route path="/admin-view/:section" element={<AdminView />} />
        <Route path="/admin-shell/:section" element={<AdminShellView />} />
        <Route path="/legal/policies" element={<Policies />} />
        <Route path="/explore" element={<Suspense fallback={null}><Businesses /></Suspense>} />
        <Route path="/businesses" element={<ToExplore />} />
        <Route path="/for-business" element={<Suspense fallback={null}><ForBusiness /></Suspense>} />
        <Route path="/pricing" element={<Suspense fallback={null}><PricingPage /></Suspense>} />
        <Route path="/contact" element={<Suspense fallback={null}><Contact /></Suspense>} />
        <Route path="/partnership" element={<Suspense fallback={null}><Partnership /></Suspense>} />
        <Route path="/privacy" element={<Suspense fallback={null}><Privacy /></Suspense>} />
        <Route path="/terms" element={<Suspense fallback={null}><Terms /></Suspense>} />
        <Route path="/legal/notice" element={<Suspense fallback={null}><LegalNotice /></Suspense>} />
        <Route path="/legal/subprocessors" element={<Suspense fallback={null}><Subprocessors /></Suspense>} />
        <Route path="/blog" element={<Suspense fallback={null}><BlogIndex /></Suspense>} />
        <Route path="/porto" element={<Suspense fallback={null}><PlaceRoute /></Suspense>} />
        <Route path="/porto/:trade" element={<Suspense fallback={null}><PlaceRoute /></Suspense>} />
        <Route path="/lisbon" element={<Suspense fallback={null}><PlaceRoute /></Suspense>} />
        <Route path="/lisbon/:trade" element={<Suspense fallback={null}><PlaceRoute /></Suspense>} />
        <Route path="/lagos" element={<Suspense fallback={null}><PlaceRoute /></Suspense>} />
        <Route path="/lagos/:trade" element={<Suspense fallback={null}><PlaceRoute /></Suspense>} />
        <Route path="/blog/:slug" element={<Suspense fallback={null}><BlogPost /></Suspense>} />
        <Route path="/og/:kind/:slug" element={<OgRoute />} />
        <Route path="/guides" element={<Suspense fallback={null}><GuidesIndex /></Suspense>} />
        <Route path="/guides/:slug" element={<Suspense fallback={null}><GuidePost /></Suspense>} />
        <Route path="/help" element={<Suspense fallback={null}><HelpPage /></Suspense>} />
        <Route path="/about" element={<Suspense fallback={null}><AboutPage /></Suspense>} />
        <Route path="/admin-errors" element={<div className="admin"><ErrorsTab /></div>} />
        <Route path="/:businessSlug" element={<PublicBusinessPage />} />
      </Routes>
      <OfflineNotice />
      <UpdateNotice />
      <PageAlertHost />
      <IncomingCall />
    </MemoryRouter>
  </Auth>
)

// ?status=1 shows the status page alone; lazy, so its stylesheet never reaches the other screens.
const StatusApp = lazy(() => import('@src/StatusApp'))
createRoot(document.getElementById('root')).render(params.get('status') === '1' ? <Suspense fallback={null}><StatusApp /></Suspense> : <App />)
