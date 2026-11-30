// AdminPage - Auth gate, data layer, layout assembly. Single source of truth for admin state.
// Section persisted in URL hash, such as /admin#bookings. Overview is default (no hash).

import { useState, useEffect, useCallback } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import LogoIcon from '../../components/LogoIcon'
import { supabase } from '../../config/supabase'
import { loadAdminTickets } from '../../services/admin'
import { loadAdminBlocks } from '../../services/clientBlocks'
import { loadAdminVerifications } from '../../services/verification'
import { loadAdminGallery } from '../../services/gallery'
import AdminShell from './AdminShell'
import AdminDash from './AdminDash'
import { ADMIN_SECTIONS as VALID_SECTIONS } from './adminNav'
import '../../styles/admin/admin.css'
import { PopAbove } from '../../components/ui'

const DEFAULT_SECTION = 'overview'

const getSectionFromHash = () => {
    if (typeof window === 'undefined') return DEFAULT_SECTION
    const h = (window.location.hash || '').slice(1).toLowerCase()
    return VALID_SECTIONS.includes(h) ? h : DEFAULT_SECTION
}

const writeSectionToHash = (section) => {
    if (typeof window === 'undefined') return
    const currentHash = window.location.hash.slice(1).toLowerCase()
    const url = `${window.location.pathname}${window.location.search}`
    if (section === DEFAULT_SECTION) {
        // Keep URL clean for default section
        if (currentHash) window.history.replaceState(null, '', url)
        return
    }
    if (currentHash !== section) {
        window.history.replaceState(null, '', `${url}#${section}`)
    }
}

const AdminPage = () => {
    // Auth
    const [isAuthenticated, setIsAuthenticated] = useState(false)
    const [sessionChecked, setSessionChecked] = useState(false)
    const [adminEmail, setAdminEmail] = useState('')
    const [adminName, setAdminName] = useState('')
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [showPassword, setShowPassword] = useState(false)
    const [authError, setAuthError] = useState('')
    const [authLoading, setAuthLoading] = useState(false)

    // Layout (section hash-synced)
    const [activeSection, setActiveSectionInternal] = useState(getSectionFromHash)

    const setActiveSection = useCallback((next) => {
        const normalized = (next || '').toLowerCase()
        if (!VALID_SECTIONS.includes(normalized)) return
        setActiveSectionInternal(normalized)
        writeSectionToHash(normalized)
    }, [])

    // Listen for browser back/forward and direct hash edits
    useEffect(() => {
        const onHashChange = () => setActiveSectionInternal(getSectionFromHash())
        window.addEventListener('hashchange', onHashChange)
        return () => window.removeEventListener('hashchange', onHashChange)
    }, [])

    // Counts for the sidebar
    const [supportOpen, setSupportOpen] = useState(0)
    const [blocksPending, setBlocksPending] = useState(0)
    const [toVerify, setToVerify] = useState(0)
    const [toReview, setToReview] = useState(0)

    // Open tickets for the sidebar. Quietly zero until support-desk.sql has been run.
    useEffect(() => {
        if (!isAuthenticated) return
        loadAdminTickets({ status: 'open', limit: 1 })
            .then((data) => setSupportOpen(Number(data?.counts?.open) || 0))
            .catch(() => setSupportOpen(0))
        loadAdminBlocks({ review: 'pending', limit: 1 })
            .then((data) => setBlocksPending(Number(data?.counts?.pending) || 0))
            .catch(() => setBlocksPending(0))
        loadAdminVerifications({ view: 'submitted', limit: 1 })
            .then((data) => setToVerify(Number(data?.counts?.submitted) || 0))
            .catch(() => setToVerify(0))
        // gallery1: first photos waiting for staff. Quietly zero until gallery1.sql has been run.
        loadAdminGallery('first')
            .then((data) => setToReview(Number(data?.counts?.first) || 0))
            .catch(() => setToReview(0))
    }, [isAuthenticated])

    // Session restore + initial loader dismissal
    useEffect(() => {
        const restoreSession = async () => {
            try {
                const { data: { session } } = await supabase.auth.getSession()

                if (!session) {
                    setSessionChecked(true)
                    return
                }

                const { data: profile, error } = await supabase
                    .from('users')
                    .select('is_admin, email, full_name')
                    .eq('id', session.user.id)
                    .single()

                if (error || !profile || !profile.is_admin) {
                    // Session exists but not an admin. Sign out, stay on login.
                    await supabase.auth.signOut()
                    setSessionChecked(true)
                    return
                }

                setIsAuthenticated(true)
                setAdminEmail(profile.email)
                setAdminName(profile.full_name || '')
                setSessionChecked(true)
            } catch (err) {
                console.error('Session restore failed:', err)
                setSessionChecked(true)
            }
        }
        restoreSession()

        const hideLoader = () => {
            const loader = document.getElementById('initial-loader')
            if (loader) {
                loader.classList.add('fade-out')
                setTimeout(() => loader.remove(), 400)
            }
        }
        const t = setTimeout(hideLoader, 500)
        return () => clearTimeout(t)
    }, [])

    // Auth
    const handleLogin = async (e) => {
        e.preventDefault()
        setAuthError('')
        setAuthLoading(true)

        try {
            // Step 1: Supabase email + password
            const { data, error: signInError } = await supabase.auth.signInWithPassword({
                email: email.trim().toLowerCase(),
                password
            })

            if (signInError) {
                throw new Error('Invalid email or password')
            }

            const { user, session } = data
            if (!session || !user) {
                throw new Error('Authentication failed')
            }

            // Step 2: Verify is_admin = true on the users row
            const { data: profile, error: profileError } = await supabase
                .from('users')
                .select('is_admin, email, full_name')
                .eq('id', user.id)
                .single()

            if (profileError || !profile) {
                await supabase.auth.signOut()
                throw new Error('Account not found')
            }

            if (!profile.is_admin) {
                await supabase.auth.signOut()
                throw new Error('This account does not have admin access')
            }

            setIsAuthenticated(true)
            setAdminEmail(profile.email)
            setAdminName(profile.full_name || '')
        } catch (err) {
            setAuthError(err.message || 'Authentication failed')
        } finally {
            setAuthLoading(false)
        }
    }

    const handleLogout = async () => {
        try {
            await supabase.auth.signOut()
        } catch (err) {
            console.error('Sign out error:', err)
        }
        setIsAuthenticated(false)
        setAdminEmail('')
        setEmail('')
        setPassword('')
    }

    // Initial session check
    if (!sessionChecked) {
        return (
            <div className="admin-login">
                <div className="admin-login__container">
                    <div className="admin-login__card">
                        <header className="admin-login__header">
                            <span className="admin-login__mark"><LogoIcon size={28} alt="" /><span>LocAppoint admin</span></span>
                            <h1>Checking your session</h1>
                            <p>One moment.</p>
                        </header>
                    </div>
                </div>
            </div>
        )
    }

    // Login screen
    if (!isAuthenticated) {
        return (
            <div className="admin-login">
                <div className="admin-login__container">
                    <div className="admin-login__card">
                        <header className="admin-login__header">
                            <span className="admin-login__mark"><LogoIcon size={28} alt="" /><span>LocAppoint admin</span></span>
                            <h1>Sign in</h1>
                            <p>For LocAppoint staff. Use your own account.</p>
                        </header>

                        <form onSubmit={handleLogin} className="admin-login__form" noValidate>
                            <div className="admin-login__field">
                                <label htmlFor="admin-email">
                                    Email
                                </label>
                                <input
                                    type="email"
                                    id="admin-email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="you@example.com"
                                    disabled={authLoading}
                                    autoComplete="email"
                                    required
                                />
                            </div>

                            <div className="admin-login__field">
                                <label htmlFor="admin-password">
                                    Password
                                </label>
                                <div className="admin-login__password-wrapper">
                                    <input
                                        type={showPassword ? 'text' : 'password'}
                                        id="admin-password"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        placeholder="password"
                                        disabled={authLoading}
                                        autoComplete="current-password"
                                        required
                                    />
                                    <button
                                        type="button"
                                        className="admin-login__toggle-password"
                                        onClick={() => setShowPassword(!showPassword)}
                                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                                    >
                                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                    </button>
                                </div>
                            </div>

                            {/* adminalert1: the answer sits just above the button pressed, like every other sign in. */}
                            <PopAbove alert={authError ? { tone: 'danger', title: authError } : null} onClose={() => setAuthError('')}>
                                <button type="submit" className="admin-login__submit" disabled={authLoading}>
                                    {authLoading ? 'Signing in' : 'Sign in'}
                                </button>
                            </PopAbove>
                        </form>

                        <a href="/" className="admin-login__back">
                            Back to locappoint.com
                        </a>
                    </div>
                </div>
            </div>
        )
    }

    // Authenticated layout
    return (
        <AdminShell
            activeSection={activeSection}
            setActiveSection={setActiveSection}
            counts={{ support: supportOpen, blocks: blocksPending, verification: toVerify, gallery: toReview }}
            adminEmail={adminEmail}
            adminName={adminName}
            onLogout={handleLogout}
        >
            <AdminDash
                activeSection={activeSection}
                setActiveSection={setActiveSection}
                onSupportCount={setSupportOpen}
                onBlocksCount={setBlocksPending}
                onVerifyCount={setToVerify}
                onGalleryCount={setToReview}
            />
        </AdminShell>
    )
}

export default AdminPage
