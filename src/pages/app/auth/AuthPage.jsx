import { useState, useEffect } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import { useAuth } from '../../../hooks/useAuth'
import { ArrowRight, MailCheck, CalendarCheck } from 'lucide-react'
import AuthShell from './AuthShell'
import PasswordInput from './PasswordInput'
import { Button, PopAbove } from '../../../components/ui'
import { isNative, platform } from '../../../services/native'
import { rememberNext } from '../../../services/nextPath'
import { useCity } from '../../../hooks/useCity'
import '../../../styles/auth/auth.css'

// Google is set up in Supabase. Apple waits for the Apple developer account; VITE_APPLE_SIGNIN=true turns it on.
const GOOGLE_READY = true
const APPLE_READY = import.meta.env.VITE_APPLE_SIGNIN === 'true'
const HOME_PATHS = ['/', '/?app']

const safePath = (path) =>
    typeof path === 'string' && path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/auth') && !HOME_PATHS.includes(path) ? path : null

const AUTH_ERRORS = {
    invalid_credentials: 'That email and password do not match. Check them, or use Forgot to reset your password.',
    user_already_exists: 'There is already an account with this email. Sign in instead.',
    email_exists: 'There is already an account with this email. Sign in instead.',
    weak_password: 'Choose a stronger password: at least 8 characters, not a common one.',
    over_email_send_rate_limit: 'Too many emails sent just now. Wait a minute and try again.',
    over_request_rate_limit: 'Too many attempts just now. Wait a minute and try again.',
    email_address_invalid: 'That email address does not look right.',
}

const authError = (err, fallback) => {
    if (err?.code && AUTH_ERRORS[err.code]) return AUTH_ERRORS[err.code]
    if (/invalid login credentials/i.test(err?.message || '')) return AUTH_ERRORS.invalid_credentials
    if (/already registered/i.test(err?.message || '')) return AUTH_ERRORS.user_already_exists
    return err?.message || fallback
}

const pathOf = (from) => (typeof from === 'string' ? from : from ? `${from.pathname || ''}${from.search || ''}` : null)

// The example number in the phone field follows the visitor's city.
const PHONE_EXAMPLE = { ng: '+234 803 123 4567', pt: '+351 912 345 678' }

const AuthPage = () => {
    const location = useLocation()
    const navigate = useNavigate()

    const navState = location.state || {}
    const searchParams = new URLSearchParams(location.search)
    const isVerified = searchParams.get('verified') === 'true'
    const returnTo = safePath(navState.returnTo) || safePath(searchParams.get('next')) || safePath(pathOf(navState.from))
    const booking = navState.booking || null

    // Guests arrive from a booking or its email with their address, ready to make an account.
    const queryTab = ['signin', 'signup'].includes(searchParams.get('tab')) ? searchParams.get('tab') : null
    const startEmail = (navState.email || searchParams.get('email') || '').slice(0, 254)
    const [activeTab, setActiveTab] = useState(isVerified ? 'signin' : (navState.tab || queryTab || 'signin'))
    const queryType = searchParams.get('as') === 'business' ? 'business' : null
    // Nobody is asked whether they are a client or a business. Where they came from says it: the home
    // page, Browse's sign-up and ?as=business mean an owner; a booking, a team invite or anywhere else
    // means a client account, which can start a business from its menu at any time. The type is still
    // saved, because it picks the welcome email and the first screen after confirming.
    const fromPath = pathOf(navState.from)
    const ownerIntent = !booking && ((navState.userType || queryType) === 'business' || HOME_PATHS.includes(fromPath))
    const userType = ownerIntent ? 'business' : 'client'
    const [city] = useCity()
    const [formData, setFormData] = useState({
        email: startEmail,
        password: '',
        full_name: '',
        phone: '',
        confirmPassword: '',
    })
    const [error, setError] = useState('')
    // clean3b F5: a message rises above the button that was pressed (Sign in, Create account, or the
    // Google and Apple buttons), never at the top of the form. field: the box to mark and show.
    const [from, setFrom] = useState('form')
    const [field, setField] = useState('')
    const [tone, setTone] = useState('danger')
    const fail = (text, { at = 'form', box = '', kind = 'danger' } = {}) => { setError(text); setFrom(at); setField(box); setTone(kind) }
    const [message, setMessage] = useState(isVerified ? 'Email verified. Sign in to continue.' : '')
    const [loading, setLoading] = useState(false)
    const [unconfirmed, setUnconfirmed] = useState('')
    const [resending, setResending] = useState(false)

    const { user, signIn, signUp, signInWithGoogle, signInWithApple, resendConfirmation } = useAuth()

    // Already signed in: go where the link meant to take you instead of showing the form again.
    useEffect(() => {
        if (!user) return
        const wantsBusiness = ownerIntent && (navState.tab || queryTab) === 'signup'
        navigate(returnTo || (wantsBusiness ? '/portal' : '/me'), { replace: true })
    }, [user, returnTo, ownerIntent, navState.tab, queryTab, navigate])

    useEffect(() => {
        if (navState.tab) setActiveTab(navState.tab)
        if (isVerified) {
            setActiveTab('signin')
            setMessage('Email verified. Sign in to continue.')
        }
    }, [location.state, location.key, isVerified, navState.tab])

    const switchTab = (tab) => {
        setActiveTab(tab)
        setError('')
        setMessage('')
        setUnconfirmed('')
    }

    const resend = async () => {
        setResending(true)
        const { error: resendErr } = await resendConfirmation(unconfirmed)
        setResending(false)
        if (resendErr) {
            fail(resendErr.message || 'We could not send a new link. Try again in a minute.')
            return
        }
        setError('')
        setUnconfirmed('')
        setMessage(`New link sent to ${unconfirmed}. It can take a minute to arrive.`)
    }

    const handleInputChange = (e) => {
        setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }))
        if (error) setError('')
    }

    const validateForm = () => {
        // Checked in the order the boxes appear, so Show me goes to the first one on screen.
        const fix = (text, box) => { fail(text, { box, kind: 'warning' }); return false }
        if (activeTab === 'signup') {
            if (!formData.full_name.trim()) return fix('Enter your full name.', 'full_name')
            if (!formData.phone.trim()) return fix('Enter your phone number.', 'phone')
        }
        if (!formData.email.trim()) return fix('Enter your email.', 'email')
        if (!formData.password) return fix('Enter your password.', 'password')
        if (activeTab === 'signup') {
            if (formData.password.length < 8) return fix('Password must be at least 8 characters.', 'password')
            if (formData.password !== formData.confirmPassword) return fix('Passwords do not match.', 'confirmPassword')
        }
        return true
    }

    const handleSubmit = async (e) => {
        e.preventDefault()
        setError('')
        setMessage('')
        setUnconfirmed('')

        if (!validateForm()) return

        setLoading(true)

        try {
            if (activeTab === 'signin') {
                const { error: signinErr } = await signIn(formData.email, formData.password)
                if (signinErr) {
                    if (signinErr.code === 'email_not_confirmed' || /not confirmed/i.test(signinErr.message || '')) {
                        setUnconfirmed(formData.email.trim())
                        fail('Confirm your email first. Open the link we sent you, or get a new one.', { kind: 'warning' })
                        return
                    }
                    fail(authError(signinErr, 'Sign in failed. Check your email and password.'))
                    return
                }
                navigate(returnTo || '/me', { replace: true })
            } else {
                const { error: signupErr } = await signUp(formData.email, formData.password, {
                    full_name: formData.full_name,
                    phone: formData.phone,
                    user_type: userType,
                    next: returnTo,
                })
                if (signupErr) {
                    fail(authError(signupErr, 'Sign up failed. Try again.'))
                    return
                }
                const sentTo = formData.email.trim()
                setActiveTab('signin')
                setFormData({ email: sentTo, password: '', full_name: '', phone: '', confirmPassword: '' })
                setMessage(`Account created. We sent a link to ${sentTo}. Open it to confirm your email${booking ? ' and it brings you back to your booking' : ''}. Nothing there after a minute? Check spam, or sign in below and we send a new one.`)
            }
        } catch (err) {
            fail(err.message || 'Something went wrong. Try again.')
        } finally {
            setLoading(false)
        }
    }

    // Sign-in leaves the page for Google or Apple; where the person was going is kept for when they return.
    const keepGoing = () => rememberNext(returnTo || (activeTab === 'signup' && userType === 'business' ? '/portal' : null))

    const handleGoogleSignIn = async () => {
        setError('')
        setLoading(true)
        keepGoing()
        try {
            const { error: googleErr } = await signInWithGoogle()
            if (googleErr) {
                fail(googleErr.message || 'Google sign in failed.', { at: 'oauth' })
            }
        } catch (err) {
            fail(err.message || 'Something went wrong. Try again.', { at: 'oauth' })
        } finally {
            setLoading(false)
        }
    }

    const handleAppleSignIn = async () => {
        setError('')
        setLoading(true)
        keepGoing()
        try {
            const { error: appleErr } = await signInWithApple()
            if (appleErr) {
                fail(appleErr.message || 'Apple sign in failed.', { at: 'oauth' })
            }
        } catch (err) {
            fail(err.message || 'Something went wrong. Try again.', { at: 'oauth' })
        } finally {
            setLoading(false)
        }
    }

    // Apple devices see Apple first. macOS Safari and all iOS variants.
    const bad = (name) => (error && from === 'form' && field === name) || undefined
    const showBox = () => {
        const box = document.getElementById(field)
        box?.scrollIntoView({ block: 'center', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
        box?.focus({ preventScroll: true })
    }
    const arrival = isVerified && message.startsWith('Email verified')
    const formAlert = error && from === 'form'
        ? { tone, title: error, action: unconfirmed ? { label: resending ? 'Sending…' : `Send a new link to ${unconfirmed}`, onClick: resend } : field ? { label: 'Show me', onClick: showBox } : null }
        : message && !arrival ? { tone: 'info', title: message } : null

    const isApplePlatform = typeof navigator !== 'undefined' &&
        /iPad|iPhone|iPod|Macintosh/.test(navigator.userAgent)
    // Apple requires Sign in with Apple in any iPhone app that offers Google, so the iPhone app shows Google only alongside Apple.
    const showGoogle = GOOGLE_READY && !(isNative() && platform() === 'ios' && !APPLE_READY)

    const signin = activeTab === 'signin'

    const [headline, sub] = booking
        ? (signin ? ['Sign in to finish your booking', 'We take you straight back to confirm it.'] : ['Create your account to book', 'It takes a minute. We take you straight back to confirm.'])
        : signin
            ? ['Sign in to LocAppoint', 'Welcome back.']
            : ownerIntent
                ? ['Get found and booked in Portugal and Nigeria', 'Free during the beta. No card needed.']
                : ['Create your LocAppoint account', 'Book local businesses in a few taps. Set up your own business whenever you are ready.']

    // The side panel: the owner's day for owners, that day waiting for anyone signing in, the ticket for clients.
    const scene = booking ? 'ticket' : signin ? 'welcome' : ownerIntent ? 'owner' : 'ticket'
    const [brandTitle, brandSub] = {
        owner: ['This is where your day fills up.', 'Set your hours, share your link, and bookings arrive with reminders sent for you.'],
        welcome: ['Pick up where you left off.', 'Your bookings, reminders and hours in one place.'],
        ticket: ['Your next booking, without the phone calls.', 'See open times at local businesses near you, and pick one.'],
    }[scene]

    return (
        <AuthShell
            brandTitle={brandTitle}
            brandSub={brandSub}
            scene={scene}
            booking={booking}
            back={booking && returnTo ? { to: returnTo, label: `Back to ${booking.business}` } : null}>

            {booking && (
                <div className="auth-booking">
                    <span className="auth-booking__icon" aria-hidden="true"><CalendarCheck size={18} strokeWidth={2} /></span>
                    <div className="auth-booking__text">
                        <p className="auth-booking__label">Finishing your booking</p>
                        <p className="auth-booking__when">{booking.when}</p>
                        <p className="auth-booking__what"><b>{booking.service}</b> at {booking.business}</p>
                    </div>
                </div>
            )}

            <div className="auth-head">
                <h1 className="auth-head__title">{headline}</h1>
                <p className="auth-head__sub">{sub}</p>
            </div>

            <div className="auth-tabs" role="tablist">
                <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'signin'}
                    className={`auth-tab ${activeTab === 'signin' ? 'auth-tab--active' : ''}`}
                    onClick={() => switchTab('signin')}>
                    Sign in
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'signup'}
                    className={`auth-tab ${activeTab === 'signup' ? 'auth-tab--active' : ''}`}
                    onClick={() => switchTab('signup')}>
                    Sign up
                </button>
                <div className={`auth-tabs__indicator ${activeTab === 'signup' ? 'auth-tabs__indicator--right' : ''}`} aria-hidden="true"></div>
            </div>

            {/* Arriving from the confirmation link is news before anything is pressed, so it leads. */}
            {message && arrival && (
                <div className="auth-alerts">
                    <div className="auth-alert auth-alert--success" role="status">
                        <MailCheck size={14} strokeWidth={2.2} />
                        <span>{message}</span>
                    </div>
                </div>
            )}

            {/* Google first: one tap, no password, the fastest way to a live page. Email below. */}
            {(showGoogle || APPLE_READY) && (
                <>
                    <PopAbove alert={error && from === 'oauth' ? { tone, title: error } : null} onClose={() => setError('')}>
                    <div className={`auth-oauth-stack${isApplePlatform ? '' : ' is-google-first'}`}>
                        {APPLE_READY && (
                            <button type="button" onClick={handleAppleSignIn} className="auth-oauth auth-oauth--apple" disabled={loading}>
                                <AppleLogo />
                                <span>Continue with Apple</span>
                            </button>
                        )}
                        {showGoogle && (
                            <button type="button" onClick={handleGoogleSignIn} className="auth-oauth auth-oauth--google" disabled={loading}>
                                <GoogleG />
                                <span>Continue with Google</span>
                            </button>
                        )}
                    </div>
                    </PopAbove>

                    <div className="auth-divider">
                        <span>or with email</span>
                    </div>
                </>
            )}

            <form onSubmit={handleSubmit} className="auth-form" noValidate>

                {activeTab === 'signup' && (
                    <>
                        <div className="auth-field">
                            <label htmlFor="full_name">Full name</label>
                            <input
                                type="text"
                                id="full_name"
                                aria-invalid={bad('full_name')}
                                name="full_name"
                                value={formData.full_name}
                                onChange={handleInputChange}
                                placeholder="Your name"
                                required
                                autoComplete="name"
                            />
                        </div>
                        <div className="auth-field">
                            <label htmlFor="phone">Phone</label>
                            <input
                                type="tel"
                                id="phone"
                                aria-invalid={bad('phone')}
                                name="phone"
                                value={formData.phone}
                                onChange={handleInputChange}
                                placeholder={PHONE_EXAMPLE[city.code] || PHONE_EXAMPLE.pt}
                                required
                                autoComplete="tel"
                                inputMode="tel"
                                aria-describedby="phone-hint"
                            />
                            <span id="phone-hint" className="auth-field__hint">For booking updates. A business sees it only if you share it.</span>
                        </div>
                    </>
                )}

                <div className="auth-field">
                    <label htmlFor="email">Email</label>
                    <input
                        type="email"
                        id="email"
                        aria-invalid={bad('email')}
                        name="email"
                        value={formData.email}
                        onChange={handleInputChange}
                        placeholder="you@example.com"
                        required
                        autoComplete="email"
                    />
                </div>

                <div className="auth-field">
                    <label htmlFor="password">
                        <span>Password</span>
                        {activeTab === 'signin' && (
                            <Link to="/forgot-password" className="auth-field__aux">Forgot?</Link>
                        )}
                    </label>
                    <PasswordInput
                        id="password"
                        aria-invalid={bad('password')}
                        name="password"
                        value={formData.password}
                        onChange={handleInputChange}
                        placeholder={signin ? '' : 'At least 8 characters'}
                        required
                        autoComplete={activeTab === 'signin' ? 'current-password' : 'new-password'}
                    />
                </div>

                {activeTab === 'signup' && (
                    <div className="auth-field">
                        <label htmlFor="confirmPassword">Confirm password</label>
                        <PasswordInput
                            id="confirmPassword"
                            aria-invalid={bad('confirmPassword')}
                            name="confirmPassword"
                            value={formData.confirmPassword}
                            onChange={handleInputChange}
                            placeholder="Same as above"
                            required
                            autoComplete="new-password"
                        />
                    </div>
                )}

                <PopAbove alert={formAlert} onClose={() => { setError(''); setMessage(arrival ? message : '') }}>
                    <Button type="submit" size="lg" full className="auth-go" loading={loading} iconRight={ArrowRight}>
                        {activeTab === 'signin' ? 'Sign in' : 'Create account'}
                    </Button>
                </PopAbove>
            </form>

            <p className="auth-switch">
                {activeTab === 'signin' ? "Don't have an account?" : 'Already have an account?'}{' '}
                <button
                    type="button"
                    className="auth-switch__link"
                    onClick={() => switchTab(activeTab === 'signin' ? 'signup' : 'signin')}>
                    {activeTab === 'signin' ? 'Sign up' : 'Sign in'}
                </button>
            </p>

        </AuthShell>
    )
}


// Google brand colors used inside their own logo only.
// This is the standard exception, not part of the project palette.
const GoogleG = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
)

// Apple logo - white glyph for use on black button.
// Per Apple Human Interface Guidelines.
const AppleLogo = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path fill="currentColor" d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.76 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
    </svg>
)


export default AuthPage
