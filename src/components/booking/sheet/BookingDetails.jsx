import { Field, Input, Switch, Textarea } from '../../ui'
import { PhoneField } from '../../ui/PhoneField'
import '../../../styles/client/booking-sheet.css'

// whatsapp: the sheet offers the same news on WhatsApp (waweb1); off unless the client turns it on.
export const BookingDetails = ({ value, errors, email, onSignIn, onChange, whatsapp = false }) => (
    <div className="lc-bk-details">
        {onSignIn && (
            <p className="lc-bk-details__who">
                No account needed. <button type="button" className="lc-bk-link" onClick={onSignIn}>Sign in</button> if you have one.
            </p>
        )}
        <Field label="Your name" error={errors.name}>
            <Input value={value.name} autoComplete="name" onChange={(e) => onChange({ name: e.target.value })} />
        </Field>
        {!email && (
            <Field label="Email" hint="For your confirmation, and a link to change or cancel" error={errors.email}>
                <Input type="email" inputMode="email" autoComplete="email" value={value.email} onChange={(e) => onChange({ email: e.target.value })} />
            </Field>
        )}
        <Field label="Phone" hint="So the business can reach you about this booking. Only they see it." error={errors.phone}>
            <PhoneField
                value={value.phone}
                country={value.country}
                popular={['PT', 'NG', 'GB', 'BR']}
                onCountryChange={(country) => onChange({ country })}
                onChange={({ e164, valid }) => onChange({ phone: e164, phoneValid: valid })}
            />
        </Field>
        {whatsapp && (
            <Switch
                checked={Boolean(value.wa)}
                onChange={(wa) => onChange({ wa })}
                label="Also send it to me on WhatsApp"
                description="The confirmation, any change and the reminders, to this number. Reply STOP any time to end them."
            />
        )}
        <Field label="Note for the business" optional>
            <Textarea value={value.notes} rows={2} maxLength={300} onChange={(e) => onChange({ notes: e.target.value })} />
        </Field>
        {email && <p className="lc-bk-details__email">Confirmation goes to <b>{email}</b></p>}
    </div>
)
