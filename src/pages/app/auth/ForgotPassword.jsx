// src/pages/app/auth/ForgotPassword.jsx
// Reset password flow. Uses AuthShell.

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../../hooks/useAuth'
import { ArrowLeft, MailCheck, ArrowRight } from 'lucide-react'
import AuthShell from './AuthShell'
import { Button, PopAbove, showFirstProblem } from '../../../components/ui'
import '../../../styles/auth/auth.css'


const ForgotPassword = () => {
    const [email, setEmail] = useState('')
    const [error, setError] = useState('')
    // clean3b F5: what the email box needs is amber with Show me; a failed send is red. Both above the button.
    const [field, setField] = useState(false)
    const [success, setSuccess] = useState(false)
    const [loading, setLoading] = useState(false)

    const { resetPassword } = useAuth()

    const handleSubmit = async (e) => {
        e.preventDefault()
        setError('')
        setField(false)
        setSuccess(false)

        if (!email.trim()) {
            setField(true)
            setError('Enter your email.')
            return
        }
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
        if (!emailRegex.test(email)) {
            setField(true)
            setError('Enter a valid email address.')
            return
        }

        setLoading(true)
        try {
            const { error: resetErr } = await resetPassword(email)
            if (resetErr) {
                setError(resetErr.message || 'Could not send reset link. Try again.')
                return
            }
            setSuccess(true)
        } catch (err) {
            setError(err.message || 'Something went wrong. Try again.')
        } finally {
            setLoading(false)
        }
    }

    return (
        <AuthShell
            scene="calm"
            brandTitle="Resetting takes a minute."
            brandSub="Enter your email below. We send a reset link straight to your inbox.">

            <Link to="/auth" className="auth-back auth-back--inline">
                <ArrowLeft size={14} strokeWidth={2} />
                <span>Back to sign in</span>
            </Link>

            {success ? (
                <div className="auth-success-state">
                    <div className="auth-success-state__ico" aria-hidden="true">
                        <MailCheck size={28} strokeWidth={1.8} />
                    </div>
                    <h1 className="auth-head__title">Check your inbox.</h1>
                    <p className="auth-head__sub">
                        We sent a password reset link to your email. The link expires in one hour.
                    </p>

                    <Button variant="secondary" size="lg" full className="auth-go" to="/auth" icon={ArrowLeft}>
                        Back to sign in
                    </Button>

                    <p className="auth-switch">
                        Didn&apos;t receive it?{' '}
                        <button
                            type="button"
                            className="auth-switch__link"
                            onClick={() => setSuccess(false)}>
                            Try a different email
                        </button>
                    </p>
                </div>
            ) : (
                <>
                    <div className="auth-head">
                        <h1 className="auth-head__title">Reset your password.</h1>
                        <p className="auth-head__sub">
                            Enter the email tied to your account. We send a reset link.
                        </p>
                    </div>

                    <form onSubmit={handleSubmit} className="auth-form" noValidate>
                        <div className="auth-field">
                            <label htmlFor="email">Email</label>
                            <input
                                type="email"
                                id="email"
                                name="email"
                                aria-invalid={(field && Boolean(error)) || undefined}
                                value={email}
                                onChange={(e) => {
                                    setEmail(e.target.value)
                                    if (error) setError('')
                                }}
                                placeholder="you@example.com"
                                required
                                autoFocus
                                autoComplete="email"
                            />
                        </div>

                        <PopAbove
                            alert={error ? { tone: field ? 'warning' : 'danger', title: error, action: field ? { label: 'Show me', onClick: () => showFirstProblem('.auth-form') } : null } : null}
                            onClose={() => setError('')}>
                            <Button type="submit" size="lg" full className="auth-go" loading={loading} iconRight={ArrowRight}>
                                Send reset link
                            </Button>
                        </PopAbove>
                    </form>

                    <p className="auth-switch">
                        Remembered it?{' '}
                        <Link to="/auth" className="auth-switch__link">Sign in</Link>
                    </p>
                </>
            )}

        </AuthShell>
    )
}

export default ForgotPassword
