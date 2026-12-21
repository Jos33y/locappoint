import { Suspense, lazy } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AuthProvider } from './contexts/AuthContext'
import ProtectedRoute from './components/common/ProtectedRoute'
import ScrollToTop from './components/common/ScrollToTop'
import CanonicalSync from './components/common/CanonicalSync'
import SiteCount from './components/common/SiteCount'
import HomeRedirect from './components/common/HomeRedirect'
import { RouteBoundary } from './components/common/ErrorBoundary'
import { isNative } from './services/native'
import { PageAlertHost } from './components/ui/PageAlert'
import { useAuth } from './hooks/useAuth'

// Every screen loads on demand, so a client opening a business link from WhatsApp
// only downloads the public page, never the portal or the client area.
const AppHome = lazy(() => import('./pages/app/AppHome'))
const Businesses = lazy(() => import('./pages/app/Businesses'))
const ForBusiness = lazy(() => import('./pages/app/ForBusiness'))
const PricingPage = lazy(() => import('./pages/app/PricingPage'))
const PublicBusinessPage = lazy(() => import('./pages/app/PublicBusinessPage'))
const Contact = lazy(() => import('./pages/app/Contact'))
const Partnership = lazy(() => import('./pages/app/Partnership'))
const BlogIndex = lazy(() => import('./pages/app/blog/BlogIndex'))
// city1: the city and trade pages.
const PlaceRoute = lazy(() => import('./pages/app/places/PlaceRoute'))
const BlogPost = lazy(() => import('./pages/app/blog/BlogPost'))
const GuidesIndex = lazy(() => import('./pages/app/guides/GuidesIndex'))
const GuidePost = lazy(() => import('./pages/app/guides/GuidePost'))
const HelpPage = lazy(() => import('./pages/app/guides/HelpPage'))
const AboutPage = lazy(() => import('./pages/app/guides/AboutPage'))
const Privacy = lazy(() => import('./pages/app/legal/Privacy'))
const Terms = lazy(() => import('./pages/app/legal/Terms'))
const Cookies = lazy(() => import('./pages/app/legal/Cookies'))
const LegalNotice = lazy(() => import('./pages/app/legal/LegalNotice'))
const Dpa = lazy(() => import('./pages/app/legal/Dpa'))
const Subprocessors = lazy(() => import('./pages/app/legal/Subprocessors'))
const Ranking = lazy(() => import('./pages/app/legal/Ranking'))
const Policies = lazy(() => import('./pages/app/legal/Policies'))
const DeleteAccount = lazy(() => import('./pages/app/legal/DeleteAccount'))
const AdminPage = lazy(() => import('./pages/admin/AdminPage'))
const AuthPage = lazy(() => import('./pages/app/auth/AuthPage'))
const ForgotPassword = lazy(() => import('./pages/app/auth/ForgotPassword'))
const ResetPassword = lazy(() => import('./pages/app/auth/ResetPassword'))
const AuthConfirm = lazy(() => import('./pages/app/auth/AuthConfirm'))
const ManageBooking = lazy(() => import('./pages/app/ManageBooking'))
const CallRoom = lazy(() => import('./pages/app/CallRoom'))
const IncomingCall = lazy(() => import('./components/call/IncomingCall'))
const ChatRoom = lazy(() => import('./pages/app/ChatRoom'))
const Join = lazy(() => import('./pages/app/Join'))
const AppDownload = lazy(() => import('./pages/app/AppDownload'))
const PayoutsDone = lazy(() => import('./pages/app/PayoutsDone'))
const PayReturn = lazy(() => import('./pages/app/PayReturn'))
const ReceiptPage = lazy(() => import('./pages/app/ReceiptPage'))
const Invite = lazy(() => import('./pages/business/Invite'))

const BusinessShell = lazy(() => import('./components/business/BusinessShell'))
const Today = lazy(() => import('./pages/business/Today'))
const Calendar = lazy(() => import('./pages/business/Calendar'))
const Planned = lazy(() => import('./pages/business/Planned'))
const InboxPage = lazy(() => import('./components/inbox/InboxPage'))
const Insights = lazy(() => import('./pages/business/Insights'))
const Reviews = lazy(() => import('./pages/business/Reviews'))
const Clients = lazy(() => import('./pages/business/Clients'))
const Team = lazy(() => import('./pages/business/Team'))
const TeamJoin = lazy(() => import('./pages/app/TeamJoin'))
const UiGallery = lazy(() => import('./pages/business/UiGallery'))
const GettingStarted = lazy(() => import('./pages/business/GettingStarted'))
const Help = lazy(() => import('./pages/business/Help'))
const SupportPage = lazy(() => import('./pages/business/SupportPage'))
const Bookings = lazy(() => import('./pages/business/Bookings'))
const Channels = lazy(() => import('./pages/business/Channels'))
const Setup = lazy(() => import('./pages/business/Setup'))
const BusinessPage = lazy(() => import('./pages/business/BusinessPage'))
const ServicesPage = lazy(() => import('./pages/business/ServicesPage'))
const HoursPage = lazy(() => import('./pages/business/HoursPage'))
const SettingsPage = lazy(() => import('./pages/business/SettingsPage'))
const PaymentsPage = lazy(() => import('./pages/business/PaymentsPage'))
const Verified = lazy(() => import('./pages/business/Verified'))
const GalleryPage = lazy(() => import('./pages/business/GalleryPage'))

const ClientLayout = lazy(() => import('./pages/client/ClientLayout'))
const ClientHome = lazy(() => import('./pages/client/Home'))
const ClientSearch = lazy(() => import('./pages/client/Search'))
const ClientAppointments = lazy(() => import('./pages/client/MyAppointments'))
const ClientProfile = lazy(() => import('./pages/client/Profile'))
const ClientSupport = lazy(() => import('./pages/client/Support'))

// /businesses became /explore (home2): the words searched and the place in the page come along.
const ToExplore = () => {
    const { search, hash } = useLocation()
    return <Navigate to={`/explore${search}${hash}`} replace />
}

// ring1: a call through LocAppoint rings on any page for a signed-in person. Loaded only then.
const RingHost = () => {
    const { user } = useAuth()
    return user ? <Suspense fallback={null}><IncomingCall /></Suspense> : null
}

// Quiet placeholder while a screen downloads: holds the space, no spinner flash.
const Waiting = () => <div className="lc-route-wait" aria-busy="true" />

// Inside the portal and client area the shell stays put; only the page area waits.
const inShell = (element) => <RouteBoundary><Suspense fallback={<Waiting />}>{element}</Suspense></RouteBoundary>


const BookingApp = () => (
    <AuthProvider>
        <BrowserRouter>
            <ScrollToTop />
            <CanonicalSync />
            <SiteCount />
            <PageAlertHost />
            <RingHost />
            <RouteBoundary full>
            <Suspense fallback={<Waiting />}>
                <Routes>
                    {/* The apps skip the website's front page and open on the person's own home. */}
                    <Route path="/" element={isNative() ? <Navigate to="/me" replace /> : <AppHome />} />
                    <Route path="/about" element={<AboutPage />} />
                    <Route path="/explore" element={<Businesses />} />
                    {/* home2: the client's search is Explore; old links keep their words. */}
                    <Route path="/businesses" element={<ToExplore />} />
                    <Route path="/for-business" element={<ForBusiness />} />
                    <Route path="/pricing" element={<PricingPage />} />
                    <Route path="/contact" element={<Contact />} />
                    <Route path="/partnership" element={<Partnership />} />
                    <Route path="/blog" element={<BlogIndex />} />
                    <Route path="/blog/:slug" element={<BlogPost />} />
                    <Route path="/guides" element={<GuidesIndex />} />
                    <Route path="/guides/:slug" element={<GuidePost />} />
                    <Route path="/help" element={<HelpPage />} />
                    <Route path="/porto" element={<PlaceRoute />} />
                    <Route path="/porto/:trade" element={<PlaceRoute />} />
                    <Route path="/lisbon" element={<PlaceRoute />} />
                    <Route path="/lisbon/:trade" element={<PlaceRoute />} />
                    <Route path="/lagos" element={<PlaceRoute />} />
                    <Route path="/lagos/:trade" element={<PlaceRoute />} />
                    <Route path="/privacy" element={<Privacy />} />
                    <Route path="/terms" element={<Terms />} />
                    <Route path="/legal" element={<Navigate to="/legal/notice" replace />} />
                    <Route path="/legal/cookies" element={<Cookies />} />
                    <Route path="/legal/notice" element={<LegalNotice />} />
                    <Route path="/legal/dpa" element={<Dpa />} />
                    <Route path="/legal/subprocessors" element={<Subprocessors />} />
                    <Route path="/legal/ranking" element={<Ranking />} />
                    <Route path="/legal/policies" element={<Policies />} />
                    <Route path="/legal/delete-account" element={<DeleteAccount />} />
                    <Route path="/admin" element={<AdminPage />} />
                    <Route path="/auth" element={<AuthPage />} />
                    <Route path="/auth/confirm" element={<AuthConfirm />} />
                    <Route path="/b/:token" element={<ManageBooking />} />
                    <Route path="/b/:token/call" element={<CallRoom />} />
                    <Route path="/b/:token/chat" element={<ChatRoom guest />} />
                    <Route path="/join/:token" element={<CallRoom guest />} />
                    <Route path="/chat/:id" element={<ProtectedRoute><ChatRoom /></ProtectedRoute>} />
                    <Route path="/call/:id" element={<ProtectedRoute><CallRoom /></ProtectedRoute>} />
                    <Route path="/me" element={<HomeRedirect />} />
                    <Route path="/forgot-password" element={<ForgotPassword />} />
                    <Route path="/reset-password" element={<ResetPassword />} />
                    <Route path="/waitlist" element={<Navigate to="/auth?tab=signup&as=business" replace />} />
                    <Route path="/app" element={<AppDownload />} />
                    <Route path="/payouts/done" element={<PayoutsDone />} />
                    <Route path="/pay/return" element={<PayReturn />} />
                    <Route path="/r/:token" element={<ReceiptPage />} />

                    <Route
                        path="/portal"
                        element={
                            <ProtectedRoute>
                                <BusinessShell />
                            </ProtectedRoute>
                        }
                    >
                        <Route index element={inShell(<Today />)} />
                        <Route path="calendar" element={inShell(<Calendar />)} />
                        <Route path="bookings" element={inShell(<Bookings />)} />
                        <Route path="services" element={inShell(<ServicesPage />)} />
                        <Route path="hours" element={inShell(<HoursPage />)} />
                        <Route path="page" element={inShell(<BusinessPage />)} />
                        <Route path="gallery" element={inShell(<GalleryPage />)} />
                        <Route path="settings" element={inShell(<SettingsPage />)} />
                        <Route path="payments" element={inShell(<PaymentsPage />)} />
                        <Route path="verified" element={inShell(<Verified />)} />
                        <Route path="assistant" element={inShell(<Planned section="assistant" />)} />
                        <Route path="clients" element={inShell(<Clients />)} />
                        <Route path="team" element={inShell(<Team />)} />
                        <Route path="insights" element={inShell(<Insights />)} />
                        <Route path="notifications" element={inShell(<InboxPage audience="business" />)} />
                        <Route path="ui" element={inShell(<UiGallery />)} />
                        <Route path="start" element={inShell(<GettingStarted />)} />
                        <Route path="help" element={inShell(<Help />)} />
                        <Route path="support" element={inShell(<SupportPage />)} />
                        <Route path="channels" element={inShell(<Channels />)} />
                        <Route path="setup" element={inShell(<Setup />)} />
                        <Route path="reviews" element={inShell(<Reviews />)} />
                        <Route path="invite" element={inShell(<Invite />)} />
                        <Route path="appointments" element={<Navigate to="/portal/bookings" replace />} />
                        <Route path="availability" element={<Navigate to="/portal/hours" replace />} />
                        <Route path="profile" element={<Navigate to="/portal/page" replace />} />
                        <Route path="*" element={<Navigate to="/portal" replace />} />
                    </Route>

                    <Route
                        path="/client"
                        element={
                            <ProtectedRoute>
                                <ClientLayout />
                            </ProtectedRoute>
                        }
                    >
                        <Route index element={inShell(<ClientHome />)} />
                        <Route path="search" element={inShell(<ClientSearch />)} />
                        <Route path="appointments" element={inShell(<ClientAppointments />)} />
                        <Route path="profile" element={inShell(<ClientProfile />)} />
                        <Route path="support" element={inShell(<ClientSupport />)} />
                        <Route path="notifications" element={inShell(<InboxPage audience="client" />)} />
                    </Route>

                    {/* Last so explicit routes win over a matching slug. */}
                    <Route path="/join/:code" element={<Join />} />
                    <Route path="/team/:token" element={<TeamJoin />} />
                    <Route path="/:businessSlug" element={<PublicBusinessPage />} />

                    <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
            </Suspense>
            </RouteBoundary>
        </BrowserRouter>
    </AuthProvider>
)

export default BookingApp
