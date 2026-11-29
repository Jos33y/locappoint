import { useEffect, useState } from 'react'
import { UserPlus, X } from 'lucide-react'
import { Button, PopAbove } from '../ui'
import { callGuests, inviteGuest, removeGuest } from '../../services/calls'

const MAX = 2

// Who else is on the call, invited by email (call1c). The client and the business side can each
// invite, two guests at most; a guest gets their own link that opens the room and nothing else.
export const CallGuests = ({ who, canInvite = true }) => {
    const [guests, setGuests] = useState(null)
    const [adding, setAdding] = useState(false)
    const [email, setEmail] = useState('')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const key = who.token || who.appointmentId

    useEffect(() => {
        let cancelled = false
        callGuests(who).then((r) => { if (!cancelled) setGuests(r.guests || []) }).catch(() => { if (!cancelled) setGuests([]) })
        return () => { cancelled = true }
    }, [key]) // eslint-disable-line react-hooks/exhaustive-deps

    const send = async (event) => {
        event.preventDefault()
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('Check the email address'); return }
        setBusy(true)
        setError('')
        try {
            const r = await inviteGuest(who, email.trim())
            setGuests(r.guests || [])
            setEmail('')
            setAdding(false)
        } catch (err) {
            setError(err.message)
        } finally {
            setBusy(false)
        }
    }

    const drop = async (guest) => {
        setBusy(true)
        setError('')
        try {
            const r = await removeGuest(who, guest.id)
            setGuests(r.guests || [])
        } catch (err) {
            setError(err.message)
        } finally {
            setBusy(false)
        }
    }

    if (guests === null) return null
    const full = guests.length >= MAX

    return (
        <div className="lc-guests">
            {guests.length > 0 && (
                <ul className="lc-guests__list" aria-label="Invited to the call">
                    {guests.map((g) => (
                        <li key={g.id} className="lc-guests__row">
                            <span className="lc-guests__face" aria-hidden="true">{g.email[0].toUpperCase()}</span>
                            <span className="lc-guests__who">
                                <span className="lc-guests__email">{g.email}</span>
                                <span className="lc-guests__by">{g.joined ? 'Joined the call' : `Invited${g.by_name ? ` by ${g.by_name}` : ''}`}</span>
                            </span>
                            {canInvite && (
                                <button type="button" className="lc-guests__remove" disabled={busy} onClick={() => drop(g)} aria-label={`Remove ${g.email} from the call`}>
                                    <X size={16} aria-hidden="true" />
                                </button>
                            )}
                        </li>
                    ))}
                </ul>
            )}
            {canInvite && !adding && !full && (
                <button type="button" className="lc-guests__add" onClick={() => setAdding(true)}>
                    <UserPlus size={16} aria-hidden="true" />Invite someone by email
                </button>
            )}
            {canInvite && adding && (
                <form className="lc-guests__form" onSubmit={send} noValidate>
                    <label className="lc-guests__label" htmlFor={`guest-${key}`}>Their email. They get their own link to this call, and nothing else.</label>
                    <div className="lc-guests__field">
                        <input
                            id={`guest-${key}`}
                            className="lc-guests__input"
                            type="email"
                            inputMode="email"
                            autoComplete="off"
                            placeholder="name@example.com"
                            value={email}
                            onChange={(e) => { setEmail(e.target.value); setError('') }}
                            autoFocus
                        />
                        <PopAbove end alert={error ? { tone: 'danger', title: error } : null} onClose={() => setError('')}>
                            <Button type="submit" size="sm" loading={busy}>Invite</Button>
                        </PopAbove>
                    </div>
                    <button type="button" className="lc-guests__cancel" onClick={() => { setAdding(false); setEmail(''); setError('') }}>Cancel</button>
                </form>
            )}
            {full && canInvite && <p className="lc-guests__note">The call is full: 4 people at most.</p>}
        </div>
    )
}
